import { getAuth } from 'firebase/auth'
import { onScopeDispose } from 'vue'
import type { MultiplayerRoomAdmission } from '@xmcl/runtime-api'
import { getFrostFirebaseApp } from './frostAuth'
import {
  cfApiJson,
  emitTogetherRoomRelayEvent,
  flushTogetherRoomRelayQueue,
  registerTogetherRoomSocket,
  unregisterTogetherRoomSocket,
  type FrostRoomRelayIncomingEvent,
} from './frostCloudflare'
import type { FirebaseRoomRequest } from '../../../fl-electron-app/multiplayerFirebaseRoom'

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

interface PendingGroupSetup {
  name?: string
  invitedUids?: string[]
}

let nextGroupSetup: PendingGroupSetup | undefined
let nextJoinCreateIfMissing: boolean | undefined

export function setNextFirebaseGroupSetup(setup?: PendingGroupSetup) {
  nextGroupSetup = setup
}

export function setNextFirebaseJoinCreateIfMissing(allow?: boolean) {
  nextJoinCreateIfMissing = allow
}

export function createUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function generateFirebaseRoomCode(length = 6): string {
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  let code = ''
  for (let i = 0; i < length; i++) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length]
  }
  return code
}

export function normalizeFirebaseRoomId(raw: string): string {
  return raw.trim().replace(/[/\\#?.[\]$]+/g, '-')
}

/** Decide whether a joining account should claim master role in an existing Firebase room. */
export function shouldReclaimRoomMaster(params: {
  existingMasterPeerId?: string
  existingHostUid?: string
  accountUid: string
  activeOtherPeerIds: string[]
}): boolean {
  const { existingMasterPeerId, existingHostUid, accountUid, activeOtherPeerIds } = params
  if (!existingMasterPeerId) return true
  if (existingHostUid && existingHostUid === accountUid) return true
  return !activeOtherPeerIds.includes(existingMasterPeerId)
}

interface ActiveVirtualSocket {
  socketId: string
  roomId: string
  selfPeerId: string
  masterPeerId: string
  ws: WebSocket
  pingTimer?: ReturnType<typeof setInterval>
  closed: boolean
}

function sanitizeWsCloseCode(code?: number): number {
  if (typeof code === 'number' && (code === 1000 || (code >= 3000 && code <= 4999))) {
    return code
  }
  return 1000
}

export function useFirebaseRoomHost() {
  if (typeof multiplayerFirebaseRoom === 'undefined') {
    return
  }

  const sockets = new Map<string, ActiveVirtualSocket>()
  const ownedRoomIds = new Set<string>()

  const getCurrentAccount = () => {
    const app = getFrostFirebaseApp()
    const user = getAuth(app).currentUser
    if (!user?.uid) {
      throw new Error('Sign in with your Frost account to use Frost Together groups.')
    }
    return {
      uid: user.uid,
      displayName: user.displayName?.trim() || user.email?.split('@')[0] || 'Player',
    }
  }

  async function createRoom(displayName: string, maxPeers: number): Promise<MultiplayerRoomAdmission> {
    const account = getCurrentAccount()
    const setup = nextGroupSetup
    nextGroupSetup = undefined

    const resolvedName = setup?.name?.trim() || `${displayName || account.displayName}'s Group`
    const res = await cfApiJson<{ admission: MultiplayerRoomAdmission }>('/api/rooms', {
      method: 'POST',
      body: {
        displayName: displayName || account.displayName,
        maxPeers,
        name: resolvedName,
        ...(setup?.invitedUids && setup.invitedUids.length > 0 ? { invitedUids: setup.invitedUids } : {}),
      },
    })
    ownedRoomIds.add(res.admission.roomId)
    return res.admission
  }

  async function joinRoom(
    rawRoomId: string,
    displayName: string,
    createIfMissing: boolean,
  ): Promise<MultiplayerRoomAdmission> {
    const account = getCurrentAccount()
    const roomId = normalizeFirebaseRoomId(rawRoomId)
    const allowCreate = nextJoinCreateIfMissing !== undefined ? nextJoinCreateIfMissing : createIfMissing
    nextJoinCreateIfMissing = undefined
    if (!roomId) throw new Error('multiplayer_room_id_required')

    const res = await cfApiJson<{ admission: MultiplayerRoomAdmission }>(
      `/api/rooms/${encodeURIComponent(roomId)}/join`,
      {
        method: 'POST',
        body: {
          displayName: displayName || account.displayName,
          createIfMissing: allowCreate,
        },
      },
    )
    if (res.admission.role === 'master') {
      ownedRoomIds.add(res.admission.roomId)
    }
    return res.admission
  }

  async function closeRoom(rawRoomId: string): Promise<void> {
    const roomId = normalizeFirebaseRoomId(rawRoomId)
    if (!roomId) return
    ownedRoomIds.delete(roomId)
    await cfApiJson(`/api/rooms/${encodeURIComponent(roomId)}/close`, {
      method: 'POST',
    }).catch(() => {})
  }

  function closeVirtualSocket(socketId: string, code = 1000, reason = 'Closed', notifyMain = false) {
    const session = sockets.get(socketId)
    if (!session || session.closed) return
    session.closed = true
    sockets.delete(socketId)
    if (session.pingTimer !== undefined) {
      clearInterval(session.pingTimer)
      session.pingTimer = undefined
    }
    unregisterTogetherRoomSocket(session.roomId, session.ws)

    try {
      if (session.ws.readyState === WebSocket.OPEN || session.ws.readyState === WebSocket.CONNECTING) {
        session.ws.close(sanitizeWsCloseCode(code), reason.slice(0, 120))
      }
    } catch {}

    if (notifyMain) {
      multiplayerFirebaseRoom?.emitSocketEvent({
        socketId,
        type: 'close',
        code,
        reason,
      })
    }
  }

  async function openVirtualSocket(socketId: string, rawUrl: string): Promise<void> {
    const parsed = new URL(rawUrl)
    const roomMatch = /\/ws\/room\/([^/?#]+)/i.exec(parsed.pathname)
    const parts = parsed.pathname.split('/').filter(Boolean)
    const roomId = decodeURIComponent(roomMatch?.[1] || parts[parts.length - 1] || '')
    const selfPeerId = parsed.searchParams.get('peerId') || parsed.searchParams.get('ticket') || ''
    if (!roomId || !selfPeerId) {
      throw new Error('multiplayer_room_invalid_socket_url')
    }

    const ws = new WebSocket(rawUrl)
    const session: ActiveVirtualSocket = {
      socketId,
      roomId,
      selfPeerId,
      masterPeerId: '',
      ws,
      closed: false,
    }
    sockets.set(socketId, session)

    ws.onopen = () => {
      if (session.closed) {
        try { ws.close(1000, 'Closed') } catch {}
        return
      }
      registerTogetherRoomSocket(roomId, ws)
      flushTogetherRoomRelayQueue(roomId, ws)
      multiplayerFirebaseRoom?.emitSocketEvent({ socketId, type: 'open' })
      session.pingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: 'ping' }))
          } catch {}
        }
      }, 30_000)
    }

    ws.onmessage = (evt) => {
      if (session.closed || typeof evt.data !== 'string') return
      let parsedMsg: Record<string, unknown>
      try {
        parsedMsg = JSON.parse(evt.data) as Record<string, unknown>
      } catch {
        return
      }
      const msgType = typeof parsedMsg.type === 'string' ? parsedMsg.type : ''
      if (!msgType || msgType === 'pong') return

      if (msgType === 'relay-request-open' || msgType === 'relay-stream-frame') {
        emitTogetherRoomRelayEvent(parsedMsg as unknown as FrostRoomRelayIncomingEvent)
        return
      }

      if (msgType === 'room-state' && typeof parsedMsg.masterPeerId === 'string') {
        session.masterPeerId = parsedMsg.masterPeerId
      }

      multiplayerFirebaseRoom?.emitSocketEvent({
        socketId,
        type: 'message',
        data: evt.data,
      })

      if (msgType === 'room-state' && parsedMsg.status === 'closed') {
        closeVirtualSocket(socketId, 4000, 'Room closed', true)
      }
    }

    ws.onerror = () => {
      if (session.closed) return
      multiplayerFirebaseRoom?.emitSocketEvent({
        socketId,
        type: 'error',
        error: 'Together room WebSocket error',
      })
    }

    ws.onclose = (evt) => {
      if (session.closed) return
      closeVirtualSocket(socketId, evt.code || 1000, evt.reason || 'Closed', true)
    }
  }

  async function handleSocketSend(socketId: string, raw: string): Promise<void> {
    const session = sockets.get(socketId)
    if (!session || session.closed || session.ws.readyState !== WebSocket.OPEN) {
      throw new Error('multiplayer_room_socket_unavailable')
    }
    session.ws.send(raw)
  }

  const disposeListener = multiplayerFirebaseRoom.onRequest((req: FirebaseRoomRequest) => {
    const run = async () => {
      switch (req.type) {
        case 'create-room':
          return await createRoom(req.displayName, req.maxPeers)
        case 'join-room':
          return await joinRoom(req.roomId, req.displayName, req.createIfMissing)
        case 'close-room':
          await closeRoom(req.roomId)
          return undefined
        case 'socket-open':
          await openVirtualSocket(req.socketId, req.url)
          return undefined
        case 'socket-send':
          await handleSocketSend(req.socketId, req.data)
          return undefined
        case 'socket-close':
          closeVirtualSocket(req.socketId, req.code ?? 1000, req.reason ?? '', false)
          return undefined
      }
    }

    void run().then(
      (value) => {
        multiplayerFirebaseRoom?.sendResponse({
          requestId: req.requestId,
          ok: true,
          value,
        })
      },
      (error) => {
        multiplayerFirebaseRoom?.sendResponse({
          requestId: req.requestId,
          ok: false,
          error: error instanceof Error ? error.message : String(error),
        })
      },
    )
  })

  const cleanupOwnedRoomsOnUnload = () => {
    if (ownedRoomIds.size === 0) return
    for (const roomId of Array.from(ownedRoomIds)) {
      ownedRoomIds.delete(roomId)
      void cfApiJson(`/api/rooms/${encodeURIComponent(roomId)}/close`, {
        method: 'POST',
        keepalive: true,
      }).catch(() => {})
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('beforeunload', cleanupOwnedRoomsOnUnload)
  }

  multiplayerFirebaseRoom.setReady(true)

  onScopeDispose(() => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', cleanupOwnedRoomsOnUnload)
    }
    cleanupOwnedRoomsOnUnload()
    multiplayerFirebaseRoom?.setReady(false)
    disposeListener()
    for (const socketId of Array.from(sockets.keys())) {
      closeVirtualSocket(socketId, 1001, 'Renderer disposed', false)
    }
  })
}
