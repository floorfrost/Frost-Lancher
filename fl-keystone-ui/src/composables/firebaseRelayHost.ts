import {
  onChildAdded,
  onDisconnect,
  push,
  ref as dbRef,
  remove,
  set,
  update,
  type Unsubscribe,
} from 'firebase/database'
import { computed, onScopeDispose, readonly, ref, watch, type Ref } from 'vue'
import type { Peer } from '@xmcl/runtime-api'
import type {
  FirebaseRelayDirection,
  FirebaseRelayFrame,
  FirebaseRelayRendererCommand,
  FirebaseRelayStatus,
} from '../../../fl-electron-app/multiplayerFirebaseRelay'
import { acquireFrostRealtimeDb, getFrostRealtimeDb, releaseFrostRealtimeDb } from './frostAuth'
import { acquireTogetherRoomsSync, releaseTogetherRoomsSync, useFrostFriends } from './frostFriends'

const RELAY_FALLBACK_DELAY_MS = 5_000
const DELETE_FLUSH_MS = 250
const DELETE_BATCH_MAX = 24

const DEFAULT_RELAY_STATUS: FirebaseRelayStatus = {
  mode: 'none',
  status: 'idle',
  roomId: '',
  hostPeerId: '',
  targetPort: 0,
  localPort: 0,
  motd: '',
  activeStreams: 0,
}

const relayStatus = ref<FirebaseRelayStatus>({ ...DEFAULT_RELAY_STATUS })

export function useFirebaseRelayState() {
  return readonly(relayStatus)
}

export function computeRelayFallbackDelayMs(params: {
  hasDirectWebRtcLan: boolean
  hostedServerActive: boolean
  hostedServerReady: boolean
  hostConnectionState: string
}): number | undefined {
  if (!params.hostedServerActive || !params.hostedServerReady || params.hasDirectWebRtcLan) {
    return undefined
  }
  if (params.hostConnectionState === 'failed' || params.hostConnectionState === 'disconnected') {
    return 0
  }
  return RELAY_FALLBACK_DELAY_MS
}

export function useFirebaseRelayHost() {
  if (typeof multiplayerFirebaseRelay === 'undefined') {
    return
  }

  const requestUnsubs = new Map<string, Unsubscribe>()
  const streamUnsubs = new Map<string, () => void>()
  const activeTunnelRooms = new Set<string>()
  const activeGuestStreamRooms = new Map<string, string>()

  function updateRelayRtdbLease() {
    if (
      requestUnsubs.size > 0 ||
      streamUnsubs.size > 0 ||
      activeTunnelRooms.size > 0 ||
      activeGuestStreamRooms.size > 0
    ) {
      acquireFrostRealtimeDb('firebase-relay-host')
    } else {
      releaseFrostRealtimeDb('firebase-relay-host')
    }
  }

  function stopStreamWatch(streamKey: string) {
    const dispose = streamUnsubs.get(streamKey)
    if (dispose) {
      streamUnsubs.delete(streamKey)
      dispose()
    }
  }

  function watchStream(roomId: string, streamId: string, direction: FirebaseRelayDirection) {
    const streamKey = `${roomId}:${streamId}:${direction}`
    if (streamUnsubs.has(streamKey)) return
    const rtdb = getFrostRealtimeDb()
    const dirRef = dbRef(rtdb, `togetherRoomTunnels/${roomId}/streams/${streamId}/${direction}`)
    let pendingDelete: Record<string, null> = {}
    let pendingCount = 0
    let flushTimer: ReturnType<typeof setTimeout> | undefined

    const flushDeletes = () => {
      if (flushTimer) {
        clearTimeout(flushTimer)
        flushTimer = undefined
      }
      if (pendingCount === 0) return
      const batch = pendingDelete
      pendingDelete = {}
      pendingCount = 0
      void update(dirRef, batch).catch(() => {})
    }

    const unsub = onChildAdded(
      dirRef,
      (snap) => {
        const frame = snap.val() as FirebaseRelayFrame | null
        if (!frame || typeof frame.s !== 'number') return
        multiplayerFirebaseRelay?.emitEvent({
          type: 'stream-frame',
          roomId,
          streamId,
          direction,
          frame,
        })
        if (snap.key) {
          pendingDelete[snap.key] = null
          pendingCount++
          if (pendingCount >= DELETE_BATCH_MAX) {
            flushDeletes()
          } else if (!flushTimer) {
            flushTimer = setTimeout(flushDeletes, DELETE_FLUSH_MS)
          }
        }
      },
      (err) => {
        multiplayerFirebaseRelay?.emitEvent({
          type: 'error',
          roomId,
          streamId,
          error: err.message,
        })
      },
    )

    streamUnsubs.set(streamKey, () => {
      unsub()
      if (flushTimer) {
        clearTimeout(flushTimer)
        flushTimer = undefined
      }
      pendingDelete = {}
      pendingCount = 0
    })
  }

  function handleCommand(cmd: FirebaseRelayRendererCommand) {
    const rtdb = acquireFrostRealtimeDb('firebase-relay-host')

    if (cmd.type === 'watch-requests') {
      if (requestUnsubs.has(cmd.roomId)) return
      activeTunnelRooms.add(cmd.roomId)
      const roomTunnelRef = dbRef(rtdb, `togetherRoomTunnels/${cmd.roomId}`)
      void onDisconnect(roomTunnelRef).remove().catch(() => {})
      const reqRef = dbRef(rtdb, `togetherRoomTunnels/${cmd.roomId}/requests`)
      const unsub = onChildAdded(
        reqRef,
        (snap) => {
          const val = snap.val() as {
            streamId?: string
            fromPeerId?: string
            port?: number
            state?: string
          } | null
          if (!val || val.state !== 'open' || !val.streamId || !val.port) return
          multiplayerFirebaseRelay?.emitEvent({
            type: 'request-open',
            roomId: cmd.roomId,
            streamId: val.streamId,
            fromPeerId: val.fromPeerId || '',
            port: val.port,
          })
          if (snap.key) {
            void remove(dbRef(rtdb, `togetherRoomTunnels/${cmd.roomId}/requests/${snap.key}`)).catch(() => {})
          }
        },
        (err) => {
          multiplayerFirebaseRelay?.emitEvent({
            type: 'error',
            roomId: cmd.roomId,
            error: err.message,
          })
        },
      )
      requestUnsubs.set(cmd.roomId, unsub)
      updateRelayRtdbLease()
      return
    }

    if (cmd.type === 'unwatch-room') {
      const reqUnsub = requestUnsubs.get(cmd.roomId)
      if (reqUnsub) {
        requestUnsubs.delete(cmd.roomId)
        reqUnsub()
      }
      for (const key of Array.from(streamUnsubs.keys())) {
        if (key.startsWith(`${cmd.roomId}:`)) stopStreamWatch(key)
      }
      activeTunnelRooms.delete(cmd.roomId)
      if (cmd.cleanupRoom) {
        void onDisconnect(dbRef(rtdb, `togetherRoomTunnels/${cmd.roomId}`)).cancel().catch(() => {})
        void remove(dbRef(rtdb, `togetherRoomTunnels/${cmd.roomId}`)).catch(() => {})
      }
      updateRelayRtdbLease()
      return
    }

    if (cmd.type === 'open-stream') {
      activeGuestStreamRooms.set(cmd.streamId, cmd.roomId)
      const streamRoot = dbRef(rtdb, `togetherRoomTunnels/${cmd.roomId}/streams/${cmd.streamId}`)
      const reqItemRef = dbRef(rtdb, `togetherRoomTunnels/${cmd.roomId}/requests/${cmd.streamId}`)
      void onDisconnect(streamRoot).remove().catch(() => {})
      void onDisconnect(reqItemRef).remove().catch(() => {})
      watchStream(cmd.roomId, cmd.streamId, 's2c')
      updateRelayRtdbLease()
      void set(reqItemRef, {
        streamId: cmd.streamId,
        fromPeerId: cmd.fromPeerId,
        port: cmd.port,
        state: 'open',
        createdAt: Date.now(),
      }).catch((err) => {
        multiplayerFirebaseRelay?.emitEvent({
          type: 'error',
          roomId: cmd.roomId,
          streamId: cmd.streamId,
          error: err instanceof Error ? err.message : String(err),
        })
      })
      return
    }

    if (cmd.type === 'watch-stream') {
      watchStream(cmd.roomId, cmd.streamId, cmd.direction)
      updateRelayRtdbLease()
      return
    }

    if (cmd.type === 'push-frame') {
      const dirRef = dbRef(
        rtdb,
        `togetherRoomTunnels/${cmd.roomId}/streams/${cmd.streamId}/${cmd.direction}`,
      )
      void push(dirRef, cmd.frame).catch((err) => {
        multiplayerFirebaseRelay?.emitEvent({
          type: 'error',
          roomId: cmd.roomId,
          streamId: cmd.streamId,
          error: err instanceof Error ? err.message : String(err),
        })
      })
      return
    }

    if (cmd.type === 'close-stream') {
      stopStreamWatch(`${cmd.roomId}:${cmd.streamId}:c2s`)
      stopStreamWatch(`${cmd.roomId}:${cmd.streamId}:s2c`)
      activeGuestStreamRooms.delete(cmd.streamId)
      if (cmd.removeData) {
        void onDisconnect(dbRef(rtdb, `togetherRoomTunnels/${cmd.roomId}/streams/${cmd.streamId}`)).cancel().catch(() => {})
        void onDisconnect(dbRef(rtdb, `togetherRoomTunnels/${cmd.roomId}/requests/${cmd.streamId}`)).cancel().catch(() => {})
        void remove(dbRef(rtdb, `togetherRoomTunnels/${cmd.roomId}/streams/${cmd.streamId}`)).catch(() => {})
        void remove(dbRef(rtdb, `togetherRoomTunnels/${cmd.roomId}/requests/${cmd.streamId}`)).catch(() => {})
      }
      updateRelayRtdbLease()
    }
  }

  void multiplayerFirebaseRelay.getStatus().then((s) => {
    relayStatus.value = s
  }).catch(() => {})

  const disposeStatus = multiplayerFirebaseRelay.onStatus((s) => {
    relayStatus.value = s
  })
  const disposeCommands = multiplayerFirebaseRelay.onCommand(handleCommand)

  const cleanupOnUnload = () => {
    if (activeTunnelRooms.size === 0 && activeGuestStreamRooms.size === 0) return
    try {
      const rtdb = getFrostRealtimeDb()
      for (const roomId of activeTunnelRooms) {
        void remove(dbRef(rtdb, `togetherRoomTunnels/${roomId}`)).catch(() => {})
      }
      for (const [streamId, roomId] of activeGuestStreamRooms) {
        void remove(dbRef(rtdb, `togetherRoomTunnels/${roomId}/streams/${streamId}`)).catch(() => {})
        void remove(dbRef(rtdb, `togetherRoomTunnels/${roomId}/requests/${streamId}`)).catch(() => {})
      }
    } catch {}
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', cleanupOnUnload)
  }

  multiplayerFirebaseRelay.setReady(true)

  onScopeDispose(() => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', cleanupOnUnload)
    }
    cleanupOnUnload()
    multiplayerFirebaseRelay?.setReady(false)
    disposeStatus()
    disposeCommands()
    for (const unsub of requestUnsubs.values()) unsub()
    requestUnsubs.clear()
    for (const key of Array.from(streamUnsubs.keys())) stopStreamWatch(key)
    releaseFrostRealtimeDb('firebase-relay-host')
  })
}

export interface PeerRelayContext {
  group: Ref<string | undefined>
  groupRole: Ref<string>
  groupSelfPeerId: Ref<string>
  groupMasterPeerId: Ref<string>
  exposedPorts: Ref<number[]>
  otherExposedPorts: Ref<Array<{ port: number }>>
  connections: Ref<Peer[]>
}

export function useFirebaseRelayCoordinator(peerState: PeerRelayContext) {
  if (typeof multiplayerFirebaseRelay === 'undefined') return

  const { roomsById } = useFrostFriends()
  const serverRunning = ref(false)
  const serverPort = ref(0)
  let unsubServerState: (() => void) | undefined

  if (typeof togetherServer !== 'undefined') {
    void togetherServer.getState().then((s) => {
      serverRunning.value = s.status === 'running'
      serverPort.value = s.port
    }).catch(() => {})
    unsubServerState = togetherServer.onState((s) => {
      serverRunning.value = s.status === 'running'
      serverPort.value = s.port
    })
  }

  let fallbackTimer: ReturnType<typeof setTimeout> | undefined
  const clearFallbackTimer = () => {
    if (fallbackTimer) {
      clearTimeout(fallbackTimer)
      fallbackTimer = undefined
    }
  }

  const hostConnectionState = computed(() => {
    const masterId = peerState.groupMasterPeerId.value
    const conn =
      peerState.connections.value.find((c) => c.remoteId === masterId) ??
      peerState.connections.value[0]
    return conn?.connectionState ?? ''
  })

  watch(
    [
      peerState.group,
      peerState.groupRole,
      peerState.groupSelfPeerId,
      peerState.exposedPorts,
      serverRunning,
      serverPort,
    ],
    ([roomId, role, selfPeerId, exposed, srvRunning, srvPort]) => {
      if (!roomId || role !== 'master') {
        if (relayStatus.value.mode === 'host') {
          void multiplayerFirebaseRelay?.disableHost().catch(() => {})
        }
        return
      }
      const allowedPorts = Array.from(
        new Set([
          ...exposed,
          ...(srvRunning && srvPort > 0 ? [srvPort] : []),
        ]),
      )
      if (allowedPorts.length === 0) {
        if (relayStatus.value.mode === 'host') {
          void multiplayerFirebaseRelay?.disableHost().catch(() => {})
        }
        return
      }
      void multiplayerFirebaseRelay?.enableHost({
        roomId,
        hostPeerId: selfPeerId,
        allowedPorts,
      }).catch(() => {})
    },
    { immediate: true, deep: true },
  )

  watch(
    [
      peerState.group,
      peerState.groupRole,
      peerState.groupSelfPeerId,
      peerState.groupMasterPeerId,
      peerState.otherExposedPorts,
      hostConnectionState,
      roomsById,
    ],
    ([roomId, role, selfPeerId, masterPeerId, otherPorts, connState, rooms]) => {
      clearFallbackTimer()
      if (!roomId || role !== 'member') {
        if (relayStatus.value.mode === 'guest') {
          void multiplayerFirebaseRelay?.disableGuest().catch(() => {})
        }
        return
      }
      const hosted = rooms[roomId]?.hostedServer
      const hasDirectWebRtcLan = otherPorts.length > 0
      const targetPort = hosted?.port && hosted.port > 0 ? hosted.port : 25565
      const readyFlag = hosted?.ready !== undefined ? hosted.ready : hosted?.status !== 'starting'
      const delay = computeRelayFallbackDelayMs({
        hasDirectWebRtcLan,
        hostedServerActive: Boolean(hosted?.active),
        hostedServerReady: Boolean(hosted?.active && readyFlag),
        hostConnectionState: connState,
      })

      if (delay === undefined) {
        if (hasDirectWebRtcLan && relayStatus.value.mode === 'guest' && relayStatus.value.activeStreams === 0) {
          void multiplayerFirebaseRelay?.disableGuest().catch(() => {})
        } else if (!hosted?.active && relayStatus.value.mode === 'guest') {
          void multiplayerFirebaseRelay?.disableGuest().catch(() => {})
        }
        return
      }

      const startGuest = () => {
        if (
          peerState.group.value !== roomId ||
          peerState.groupRole.value !== 'member' ||
          peerState.otherExposedPorts.value.length > 0
        ) {
          return
        }
        void multiplayerFirebaseRelay?.enableGuest({
          roomId,
          hostPeerId: masterPeerId,
          selfPeerId,
          targetPort,
          motd: hosted?.motd || 'Minecraft Server',
        }).catch(() => {})
      }

      if (delay === 0) {
        startGuest()
      } else {
        fallbackTimer = setTimeout(startGuest, delay)
      }
    },
    { immediate: true, deep: true },
  )

  watch(
    () => peerState.group.value,
    (roomId) => {
      if (roomId) {
        acquireTogetherRoomsSync('together-group')
      } else {
        releaseTogetherRoomsSync('together-group')
      }
    },
    { immediate: true },
  )

  onScopeDispose(() => {
    releaseTogetherRoomsSync('together-group')
    clearFallbackTimer()
    unsubServerState?.()
  })
}
