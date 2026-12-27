import { computed, onScopeDispose, readonly, ref, watch, type Ref } from 'vue'
import type { Peer } from '@xmcl/runtime-api'
import type {
  FirebaseRelayRendererCommand,
  FirebaseRelayStatus,
} from '../../../fl-electron-app/multiplayerFirebaseRelay'
import { onTogetherRoomRelayEvent, sendTogetherRoomRelayMessage } from './frostCloudflare'
import { acquireTogetherRoomsSync, releaseTogetherRoomsSync, useFrostFriends } from './frostFriends'

const RELAY_FALLBACK_DELAY_MS = 5_000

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

  const watchedRooms = new Set<string>()
  const watchedStreams = new Set<string>()
  const activeGuestStreamRooms = new Map<string, string>()

  const disposeRelayEvents = onTogetherRoomRelayEvent((evt) => {
    if (evt.type === 'relay-request-open') {
      if (!watchedRooms.has(evt.roomId) || !evt.streamId || !evt.port) return
      multiplayerFirebaseRelay?.emitEvent({
        type: 'request-open',
        roomId: evt.roomId,
        streamId: evt.streamId,
        fromPeerId: evt.fromPeerId || '',
        port: evt.port,
      })
      return
    }
    if (evt.type === 'relay-stream-frame' && evt.direction && evt.frame) {
      const streamKey = `${evt.roomId}:${evt.streamId}:${evt.direction}`
      if (!watchedStreams.has(streamKey)) return
      multiplayerFirebaseRelay?.emitEvent({
        type: 'stream-frame',
        roomId: evt.roomId,
        streamId: evt.streamId,
        direction: evt.direction,
        frame: evt.frame,
      })
    }
  })

  function handleCommand(cmd: FirebaseRelayRendererCommand) {
    if (cmd.type === 'watch-requests') {
      watchedRooms.add(cmd.roomId)
      sendTogetherRoomRelayMessage(cmd.roomId, {
        type: 'relay-watch-requests',
      })
      return
    }

    if (cmd.type === 'unwatch-room') {
      watchedRooms.delete(cmd.roomId)
      for (const key of Array.from(watchedStreams)) {
        if (key.startsWith(`${cmd.roomId}:`)) {
          watchedStreams.delete(key)
        }
      }
      for (const [streamId, roomId] of Array.from(activeGuestStreamRooms.entries())) {
        if (roomId === cmd.roomId) {
          activeGuestStreamRooms.delete(streamId)
        }
      }
      return
    }

    if (cmd.type === 'open-stream') {
      activeGuestStreamRooms.set(cmd.streamId, cmd.roomId)
      watchedStreams.add(`${cmd.roomId}:${cmd.streamId}:s2c`)
      sendTogetherRoomRelayMessage(cmd.roomId, {
        type: 'relay-open-stream',
        streamId: cmd.streamId,
        fromPeerId: cmd.fromPeerId,
        port: cmd.port,
      })
      return
    }

    if (cmd.type === 'watch-stream') {
      watchedStreams.add(`${cmd.roomId}:${cmd.streamId}:${cmd.direction}`)
      return
    }

    if (cmd.type === 'push-frame') {
      sendTogetherRoomRelayMessage(cmd.roomId, {
        type: 'relay-frame',
        streamId: cmd.streamId,
        direction: cmd.direction,
        frame: cmd.frame,
      })
      return
    }

    if (cmd.type === 'close-stream') {
      watchedStreams.delete(`${cmd.roomId}:${cmd.streamId}:c2s`)
      watchedStreams.delete(`${cmd.roomId}:${cmd.streamId}:s2c`)
      activeGuestStreamRooms.delete(cmd.streamId)
      if (cmd.removeData) {
        sendTogetherRoomRelayMessage(cmd.roomId, {
          type: 'relay-close-stream',
          streamId: cmd.streamId,
        })
      }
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
    for (const [streamId, roomId] of activeGuestStreamRooms) {
      sendTogetherRoomRelayMessage(roomId, {
        type: 'relay-close-stream',
        streamId,
      })
    }
    activeGuestStreamRooms.clear()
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
    disposeRelayEvents()
    disposeStatus()
    disposeCommands()
    watchedRooms.clear()
    watchedStreams.clear()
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
