import { getAuth } from 'firebase/auth'
import {
  get,
  onChildAdded,
  onDisconnect,
  onValue,
  push,
  ref as dbRef,
  remove,
  set,
  update,
  type Unsubscribe,
} from 'firebase/database'
import { onScopeDispose } from 'vue'
import type { MultiplayerRoomAdmission, MultiplayerRoomMember } from '@xmcl/runtime-api'
import {
  acquireFrostRealtimeDb,
  getFrostFirebaseApp,
  getFrostRealtimeDb,
  releaseFrostRealtimeDb,
} from './frostAuth'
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

function formatRealtimeRoomError(error: unknown): Error {
  const message = error instanceof Error ? error.message : String(error)
  if (message.toLowerCase().includes('permission_denied') || message.toLowerCase().includes('permission denied')) {
    return new Error(
      'Firebase Realtime Database permission denied. Check your Realtime Database rules in Firebase Console.',
    )
  }
  return error instanceof Error ? error : new Error(message)
}

interface ActiveVirtualSocket {
  socketId: string
  roomId: string
  selfPeerId: string
  masterPeerId: string
  revision: number
  roomLoaded: boolean
  membersLoaded: boolean
  roomStatus: 'open' | 'waiting-master' | 'closed'
  maxPeers: number
  members: MultiplayerRoomMember[]
  unsubs: Unsubscribe[]
  closed: boolean
}

export function useFirebaseRoomHost() {
  if (typeof multiplayerFirebaseRoom === 'undefined') {
    return
  }

  const sockets = new Map<string, ActiveVirtualSocket>()
  const ownedRoomIds = new Set<string>()
  let roomOpReleaseTimer: ReturnType<typeof setTimeout> | undefined

  function retainRoomOpLease(): void {
    if (roomOpReleaseTimer !== undefined) {
      clearTimeout(roomOpReleaseTimer)
      roomOpReleaseTimer = undefined
    }
    acquireFrostRealtimeDb('firebase-room-op')
  }

  function scheduleRoomOpRelease(): void {
    if (roomOpReleaseTimer !== undefined) {
      clearTimeout(roomOpReleaseTimer)
    }
    roomOpReleaseTimer = setTimeout(() => {
      roomOpReleaseTimer = undefined
      releaseFrostRealtimeDb('firebase-room-op')
    }, 1_500)
  }

  function updateRoomSocketsRtdbLease(): void {
    if (sockets.size > 0) {
      acquireFrostRealtimeDb('firebase-room-sockets')
    } else {
      releaseFrostRealtimeDb('firebase-room-sockets')
    }
  }

  function armMasterDisconnectDelete(rtdb: ReturnType<typeof getFrostRealtimeDb>, roomId: string) {
    ownedRoomIds.add(roomId)
    void onDisconnect(dbRef(rtdb, `togetherRooms/${roomId}`)).remove().catch(() => {})
    void onDisconnect(dbRef(rtdb, `togetherRoomMembers/${roomId}`)).remove().catch(() => {})
    void onDisconnect(dbRef(rtdb, `togetherRoomSignals/${roomId}`)).remove().catch(() => {})
  }

  function disarmMasterDisconnectDelete(rtdb: ReturnType<typeof getFrostRealtimeDb>, roomId: string) {
    ownedRoomIds.delete(roomId)
    void onDisconnect(dbRef(rtdb, `togetherRooms/${roomId}`)).cancel().catch(() => {})
    void onDisconnect(dbRef(rtdb, `togetherRoomMembers/${roomId}`)).cancel().catch(() => {})
    void onDisconnect(dbRef(rtdb, `togetherRoomSignals/${roomId}`)).cancel().catch(() => {})
  }

  const getCurrentAccount = () => {
    const app = getFrostFirebaseApp()
    const user = getAuth(app).currentUser
    if (!user?.uid) {
      throw new Error('Sign in with your Frost account to use Firebase Together groups.')
    }
    return {
      uid: user.uid,
      displayName: user.displayName?.trim() || user.email?.split('@')[0] || 'Player',
    }
  }

  function toInvitedMap(uids?: string[]): Record<string, boolean> {
    const map: Record<string, boolean> = {}
    for (const uid of uids ?? []) {
      if (uid) map[uid] = true
    }
    return map
  }

  async function createRoom(displayName: string, maxPeers: number): Promise<MultiplayerRoomAdmission> {
    retainRoomOpLease()
    const rtdb = getFrostRealtimeDb()
    const account = getCurrentAccount()
    const setup = nextGroupSetup
    nextGroupSetup = undefined

    const roomId = generateFirebaseRoomCode()
    const peerId = createUuid()
    const roomSessionId = createUuid()
    const now = Date.now()
    const resolvedName = setup?.name?.trim() || `${displayName || account.displayName}'s Group`

    try {
      await set(dbRef(rtdb, `togetherRooms/${roomId}`), {
        roomId,
        roomSessionId,
        name: resolvedName,
        hostUid: account.uid,
        hostName: account.displayName,
        masterPeerId: peerId,
        status: 'open',
        maxPeers,
        revision: 1,
        invitedUids: toInvitedMap(setup?.invitedUids),
        hostedServer: null,
        createdAt: now,
        updatedAt: now,
      })

      await remove(dbRef(rtdb, `togetherRoomMembers/${roomId}`)).catch(() => {})
      await remove(dbRef(rtdb, `togetherRoomSignals/${roomId}`)).catch(() => {})

      const memberRef = dbRef(rtdb, `togetherRoomMembers/${roomId}/${peerId}`)
      void onDisconnect(memberRef).remove().catch(() => {})
      armMasterDisconnectDelete(rtdb, roomId)
      await set(memberRef, {
        peerId,
        accountId: account.uid,
        displayName: displayName || account.displayName,
        status: 'connected',
        joinedAt: now,
        updatedAt: now,
      })
    } catch (error) {
      scheduleRoomOpRelease()
      throw formatRealtimeRoomError(error)
    }

    scheduleRoomOpRelease()
    return {
      roomId,
      roomSessionId,
      socketUrl: `wss://firebase-room.local/rooms/${encodeURIComponent(roomId)}`,
      ticket: peerId,
      peerId,
      expiresAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
      role: 'master',
      maxPeers,
    }
  }

  async function joinRoom(
    rawRoomId: string,
    displayName: string,
    createIfMissing: boolean,
  ): Promise<MultiplayerRoomAdmission> {
    retainRoomOpLease()
    const rtdb = getFrostRealtimeDb()
    const account = getCurrentAccount()
    const roomId = normalizeFirebaseRoomId(rawRoomId)
    const allowCreate = nextJoinCreateIfMissing !== undefined ? nextJoinCreateIfMissing : createIfMissing
    nextJoinCreateIfMissing = undefined
    if (!roomId) throw new Error('multiplayer_room_id_required')

    const roomRef = dbRef(rtdb, `togetherRooms/${roomId}`)
    let roomSnap
    try {
      roomSnap = await get(roomRef)
    } catch (error) {
      scheduleRoomOpRelease()
      throw formatRealtimeRoomError(error)
    }
    const now = Date.now()
    const existingRoom = roomSnap.val() as {
      roomSessionId?: string
      name?: string
      hostUid?: string
      hostName?: string
      masterPeerId?: string
      maxPeers?: number
      status?: string
      revision?: number
      invitedUids?: Record<string, boolean>
      createdAt?: number
    } | null

    if (!existingRoom || existingRoom.status === 'closed') {
      if (existingRoom?.status === 'closed' && existingRoom.hostUid && existingRoom.hostUid !== account.uid) {
        throw new Error('This group has been closed by the host.')
      }
      if (!allowCreate && !existingRoom) {
        throw new Error(`Group "${roomId}" was not found. Check the Group Code or leave the code blank to create a new group.`)
      }
      if (!allowCreate) {
        throw new Error('multiplayer_room_not_found')
      }
      const peerId = createUuid()
      const roomSessionId = createUuid()
      const maxPeers = typeof existingRoom?.maxPeers === 'number' ? existingRoom.maxPeers : 8
      const nextRevision = (typeof existingRoom?.revision === 'number' ? existingRoom.revision : 0) + 1
      const preservedHostUid = existingRoom?.hostUid || account.uid
      const preservedHostName = existingRoom?.hostUid && existingRoom.hostUid !== account.uid
        ? (existingRoom.hostName || account.displayName)
        : account.displayName
      const preservedName = existingRoom?.name || roomId
      const preservedInvited = existingRoom?.invitedUids && typeof existingRoom.invitedUids === 'object'
        ? existingRoom.invitedUids
        : {}
      const preservedCreatedAt = typeof existingRoom?.createdAt === 'number' ? existingRoom.createdAt : now
      try {
        await set(roomRef, {
          roomId,
          roomSessionId,
          name: preservedName,
          hostUid: preservedHostUid,
          hostName: preservedHostName,
          masterPeerId: peerId,
          status: 'open',
          maxPeers,
          revision: nextRevision,
          invitedUids: preservedInvited,
          hostedServer: null,
          createdAt: preservedCreatedAt,
          updatedAt: now,
        })
        await remove(dbRef(rtdb, `togetherRoomMembers/${roomId}`)).catch(() => {})
        await remove(dbRef(rtdb, `togetherRoomSignals/${roomId}`)).catch(() => {})

        const memberRef = dbRef(rtdb, `togetherRoomMembers/${roomId}/${peerId}`)
        void onDisconnect(memberRef).remove().catch(() => {})
        armMasterDisconnectDelete(rtdb, roomId)
        await set(memberRef, {
          peerId,
          accountId: account.uid,
          displayName: displayName || account.displayName,
          status: 'connected',
          joinedAt: now,
          updatedAt: now,
        })
      } catch (error) {
        throw formatRealtimeRoomError(error)
      }
      return {
        roomId,
        roomSessionId,
        socketUrl: `wss://firebase-room.local/rooms/${encodeURIComponent(roomId)}`,
        ticket: peerId,
        peerId,
        expiresAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
        role: 'master',
        maxPeers,
      }
    }

    const maxPeers = typeof existingRoom.maxPeers === 'number' ? existingRoom.maxPeers : 8
    try {
      const membersSnap = await get(dbRef(rtdb, `togetherRoomMembers/${roomId}`))
      const rawMembers = (membersSnap.val() as Record<string, MultiplayerRoomMember> | null) ?? {}
      const memberEntries = Object.entries(rawMembers)
      const activeOthers = memberEntries.filter(([, m]) => m?.accountId !== account.uid)
      if (activeOthers.length >= maxPeers) {
        throw new Error('multiplayer_room_full')
      }

      await Promise.all(
        memberEntries
          .filter(([, m]) => m?.accountId === account.uid)
          .flatMap(([oldPeerId]) => [
            remove(dbRef(rtdb, `togetherRoomMembers/${roomId}/${oldPeerId}`)).catch(() => {}),
            remove(dbRef(rtdb, `togetherRoomSignals/${roomId}/${oldPeerId}`)).catch(() => {}),
          ]),
      )

      const peerId = createUuid()
      const isMaster = shouldReclaimRoomMaster({
        existingMasterPeerId: existingRoom.masterPeerId,
        existingHostUid: existingRoom.hostUid,
        accountUid: account.uid,
        activeOtherPeerIds: activeOthers.map(([id]) => id),
      })
      const nextRevision = (typeof existingRoom.revision === 'number' ? existingRoom.revision : 1) + 1
      await update(roomRef, {
        ...(isMaster
          ? {
              masterPeerId: peerId,
              hostUid: account.uid,
              hostName: account.displayName,
              status: 'open',
            }
          : {}),
        revision: nextRevision,
        updatedAt: now,
      })

      const memberRef = dbRef(rtdb, `togetherRoomMembers/${roomId}/${peerId}`)
      void onDisconnect(memberRef).remove().catch(() => {})
      if (isMaster) {
        armMasterDisconnectDelete(rtdb, roomId)
      }
      await set(memberRef, {
        peerId,
        accountId: account.uid,
        displayName: displayName || account.displayName,
        status: isMaster ? 'connected' : 'negotiating',
        joinedAt: now,
        updatedAt: now,
      })

      return {
        roomId,
        roomSessionId: existingRoom.roomSessionId,
        socketUrl: `wss://firebase-room.local/rooms/${encodeURIComponent(roomId)}`,
        ticket: peerId,
        peerId,
        expiresAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
        role: isMaster ? 'master' : 'member',
        maxPeers,
      }
    } catch (error) {
      scheduleRoomOpRelease()
      throw formatRealtimeRoomError(error)
    } finally {
      scheduleRoomOpRelease()
    }
  }

  async function closeRoom(rawRoomId: string): Promise<void> {
    retainRoomOpLease()
    const rtdb = getFrostRealtimeDb()
    const roomId = normalizeFirebaseRoomId(rawRoomId)
    if (!roomId) {
      scheduleRoomOpRelease()
      return
    }
    try {
      disarmMasterDisconnectDelete(rtdb, roomId)
      await remove(dbRef(rtdb, `togetherRooms/${roomId}`)).catch(() => {})
      await remove(dbRef(rtdb, `togetherRoomMembers/${roomId}`)).catch(() => {})
      await remove(dbRef(rtdb, `togetherRoomSignals/${roomId}`)).catch(() => {})
      await remove(dbRef(rtdb, `togetherRoomTunnels/${roomId}`)).catch(() => {})
    } finally {
      scheduleRoomOpRelease()
    }
  }

  function emitRoomState(session: ActiveVirtualSocket) {
    if (session.closed || !session.roomLoaded || !session.membersLoaded) return
    session.revision += 1
    multiplayerFirebaseRoom?.emitSocketEvent({
      socketId: session.socketId,
      type: 'message',
      data: JSON.stringify({
        type: 'room-state',
        selfPeerId: session.selfPeerId,
        masterPeerId: session.masterPeerId,
        members: session.members,
        status: session.roomStatus,
        maxPeers: session.maxPeers,
        revision: session.revision,
      }),
    })
  }

  function closeVirtualSocket(socketId: string, code = 1000, reason = 'Closed', notifyMain = false) {
    const session = sockets.get(socketId)
    if (!session || session.closed) return
    session.closed = true
    sockets.delete(socketId)
    for (const unsub of session.unsubs) unsub()
    session.unsubs = []

    try {
      const rtdb = getFrostRealtimeDb()
      void remove(dbRef(rtdb, `togetherRoomMembers/${session.roomId}/${session.selfPeerId}`)).catch(() => {})
      void remove(dbRef(rtdb, `togetherRoomSignals/${session.roomId}/${session.selfPeerId}`)).catch(() => {})
    } catch {}

    if (notifyMain) {
      multiplayerFirebaseRoom?.emitSocketEvent({
        socketId,
        type: 'close',
        code,
        reason,
      })
    }
    updateRoomSocketsRtdbLease()
  }

  async function openVirtualSocket(socketId: string, rawUrl: string): Promise<void> {
    const parsed = new URL(rawUrl)
    const parts = parsed.pathname.split('/').filter(Boolean)
    const roomId = decodeURIComponent(parts[parts.length - 1] || '')
    const selfPeerId = parsed.searchParams.get('ticket') || ''
    if (!roomId || !selfPeerId) {
      throw new Error('multiplayer_room_invalid_socket_url')
    }

    const rtdb = acquireFrostRealtimeDb('firebase-room-sockets')
    const session: ActiveVirtualSocket = {
      socketId,
      roomId,
      selfPeerId,
      masterPeerId: '',
      revision: 0,
      roomLoaded: false,
      membersLoaded: false,
      roomStatus: 'open',
      maxPeers: 8,
      members: [],
      unsubs: [],
      closed: false,
    }
    sockets.set(socketId, session)

    let opened = false
    const ensureOpen = () => {
      if (opened || session.closed) return
      opened = true
      multiplayerFirebaseRoom?.emitSocketEvent({ socketId, type: 'open' })
    }

    const unsubRoom = onValue(
      dbRef(rtdb, `togetherRooms/${roomId}`),
      (snap) => {
        if (session.closed) return
        const data = snap.val() as {
          masterPeerId?: string
          status?: 'open' | 'waiting-master' | 'closed'
          maxPeers?: number
          revision?: number
        } | null
        if (!data) {
          session.roomStatus = 'closed'
          session.roomLoaded = true
          ensureOpen()
          emitRoomState(session)
          closeVirtualSocket(socketId, 4000, 'Room closed', true)
          return
        }
        session.masterPeerId = data.masterPeerId || ''
        session.roomStatus = data.status || 'open'
        session.maxPeers = typeof data.maxPeers === 'number' ? data.maxPeers : 8
        if (typeof data.revision === 'number' && data.revision > session.revision) {
          session.revision = data.revision
        }
        session.roomLoaded = true
        ensureOpen()
        emitRoomState(session)
        if (session.roomStatus === 'closed') {
          closeVirtualSocket(socketId, 4000, 'Room closed', true)
        }
      },
      (err) => {
        if (session.closed) return
        multiplayerFirebaseRoom?.emitSocketEvent({
          socketId,
          type: 'error',
          error: err.message,
        })
        closeVirtualSocket(socketId, 1006, err.message, true)
      },
    )

    const unsubMembers = onValue(
      dbRef(rtdb, `togetherRoomMembers/${roomId}`),
      (snap) => {
        if (session.closed) return
        const raw = (snap.val() as Record<string, MultiplayerRoomMember> | null) ?? {}
        session.members = Object.values(raw)
          .filter((m) => !!m?.peerId)
          .sort((a, b) => a.joinedAt - b.joinedAt)
        session.membersLoaded = true
        ensureOpen()
        emitRoomState(session)
      },
      (err) => {
        if (session.closed) return
        multiplayerFirebaseRoom?.emitSocketEvent({
          socketId,
          type: 'error',
          error: err.message,
        })
      },
    )

    const seenSignals = new Set<string>()
    const unsubSignals = onChildAdded(
      dbRef(rtdb, `togetherRoomSignals/${roomId}/${selfPeerId}`),
      (snap) => {
        if (session.closed || !snap.key) return
        if (seenSignals.has(snap.key)) return
        seenSignals.add(snap.key)
        const data = snap.val() as {
          sender?: string
          payload?: unknown
        } | null
        if (data && typeof data.sender === 'string' && data.payload) {
          multiplayerFirebaseRoom?.emitSocketEvent({
            socketId,
            type: 'message',
            data: JSON.stringify({
              type: 'signal',
              sender: data.sender,
              payload: data.payload,
            }),
          })
        }
        void remove(snap.ref).catch(() => {})
      },
    )

    session.unsubs.push(unsubRoom, unsubMembers, unsubSignals)
  }

  async function handleSocketSend(socketId: string, raw: string): Promise<void> {
    const session = sockets.get(socketId)
    if (!session || session.closed) throw new Error('multiplayer_room_socket_unavailable')
    const rtdb = getFrostRealtimeDb()
    const message = JSON.parse(raw) as Record<string, unknown>

    if (message.type === 'signal') {
      const receiver = typeof message.receiver === 'string' && message.receiver
        ? message.receiver
        : session.masterPeerId
      if (!receiver || !message.payload) return
      const inboxRef = dbRef(rtdb, `togetherRoomSignals/${session.roomId}/${receiver}`)
      await push(inboxRef, {
        sender: session.selfPeerId,
        payload: message.payload,
        createdAt: Date.now(),
      })
      return
    }

    if (message.type === 'rtc-state' && (message.state === 'connected' || message.state === 'negotiating')) {
      await update(dbRef(rtdb, `togetherRoomMembers/${session.roomId}/${session.selfPeerId}`), {
        status: message.state,
        updatedAt: Date.now(),
      }).catch(() => {})
      return
    }

    if (message.type === 'remove-member' && typeof message.peerId === 'string') {
      await remove(dbRef(rtdb, `togetherRoomMembers/${session.roomId}/${message.peerId}`)).catch(() => {})
      return
    }

    if (message.type === 'transfer-master' && typeof message.peerId === 'string') {
      disarmMasterDisconnectDelete(rtdb, session.roomId)
      await update(dbRef(rtdb, `togetherRooms/${session.roomId}`), {
        masterPeerId: message.peerId,
        updatedAt: Date.now(),
      })
    }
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
    try {
      const rtdb = getFrostRealtimeDb()
      for (const roomId of Array.from(ownedRoomIds)) {
        ownedRoomIds.delete(roomId)
        void remove(dbRef(rtdb, `togetherRooms/${roomId}`)).catch(() => {})
        void remove(dbRef(rtdb, `togetherRoomMembers/${roomId}`)).catch(() => {})
        void remove(dbRef(rtdb, `togetherRoomSignals/${roomId}`)).catch(() => {})
        void remove(dbRef(rtdb, `togetherRoomTunnels/${roomId}`)).catch(() => {})
      }
    } catch {}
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
    if (roomOpReleaseTimer !== undefined) {
      clearTimeout(roomOpReleaseTimer)
      roomOpReleaseTimer = undefined
    }
    releaseFrostRealtimeDb('firebase-room-op')
    releaseFrostRealtimeDb('firebase-room-sockets')
  })
}
