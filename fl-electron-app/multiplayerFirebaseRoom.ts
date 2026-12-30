import type { MultiplayerRoomAdmission } from '@xmcl/runtime-api'

export const multiplayerFirebaseRoomChannels = {
  ready: 'multiplayer-firebase-room:ready',
  request: 'multiplayer-firebase-room:request',
  response: 'multiplayer-firebase-room:response',
  socketEvent: 'multiplayer-firebase-room:socket-event',
} as const

export type FirebaseRoomRequestPayload =
  | { type: 'create-room'; displayName: string; maxPeers: number }
  | { type: 'join-room'; roomId: string; displayName: string; createIfMissing: boolean }
  | { type: 'close-room'; roomId: string }
  | { type: 'socket-open'; socketId: string; url: string }
  | { type: 'socket-send'; socketId: string; data: string }
  | { type: 'socket-close'; socketId: string; code?: number; reason?: string }

export type FirebaseRoomRequest = FirebaseRoomRequestPayload & {
  requestId: string
}

export type FirebaseRoomResponse =
  | { requestId: string; ok: true; value?: MultiplayerRoomAdmission | void }
  | { requestId: string; ok: false; error: string }

export type FirebaseRoomSocketEvent =
  | { socketId: string; type: 'open' }
  | { socketId: string; type: 'message'; data: string }
  | { socketId: string; type: 'error'; error?: string }
  | { socketId: string; type: 'close'; code: number; reason: string }

export interface MultiplayerFirebaseRoomBridge {
  setReady(ready: boolean): void
  onRequest(listener: (request: FirebaseRoomRequest) => void): () => void
  sendResponse(response: FirebaseRoomResponse): void
  emitSocketEvent(event: FirebaseRoomSocketEvent): void
}

/** Determine whether a room WebSocket URL should be bridged via the renderer room host. */
export function isManagedFirebaseRoomSocketUrl(rawUrl: string): boolean {
  if (rawUrl.startsWith('wss://firebase-room.local/')) return true
  try {
    const parsed = new URL(rawUrl)
    return (
      (parsed.protocol === 'ws:' || parsed.protocol === 'wss:') &&
      /\/ws\/room\/[^/]+/i.test(parsed.pathname)
    )
  } catch {
    return false
  }
}
