export const multiplayerFirebaseRelayChannels = {
  ready: 'multiplayer-firebase-relay:ready',
  enableHost: 'multiplayer-firebase-relay:enable-host',
  disableHost: 'multiplayer-firebase-relay:disable-host',
  enableGuest: 'multiplayer-firebase-relay:enable-guest',
  disableGuest: 'multiplayer-firebase-relay:disable-guest',
  getStatus: 'multiplayer-firebase-relay:get-status',
  statusEvent: 'multiplayer-firebase-relay:status-event',
  rendererCommand: 'multiplayer-firebase-relay:renderer-command',
  rendererEvent: 'multiplayer-firebase-relay:renderer-event',
} as const

export type FirebaseRelayMode = 'none' | 'host' | 'guest'
export type FirebaseRelayState = 'idle' | 'starting' | 'ready' | 'active' | 'error'

export interface FirebaseRelayStatus {
  mode: FirebaseRelayMode
  status: FirebaseRelayState
  roomId: string
  hostPeerId: string
  targetPort: number
  localPort: number
  motd: string
  activeStreams: number
  error?: string
}

export interface FirebaseRelayEnableHostOptions {
  roomId: string
  hostPeerId: string
  allowedPorts: number[]
}

export interface FirebaseRelayEnableGuestOptions {
  roomId: string
  hostPeerId: string
  selfPeerId: string
  targetPort: number
  motd?: string
}

export type FirebaseRelayDirection = 'c2s' | 's2c'

export interface FirebaseRelayFrame {
  s: number
  d?: string
  eof?: boolean
  err?: string
}

export type FirebaseRelayRendererCommand =
  | { type: 'watch-requests'; roomId: string }
  | { type: 'unwatch-room'; roomId: string; cleanupRoom?: boolean }
  | { type: 'open-stream'; roomId: string; streamId: string; fromPeerId: string; port: number }
  | { type: 'watch-stream'; roomId: string; streamId: string; direction: FirebaseRelayDirection }
  | {
      type: 'push-frame'
      roomId: string
      streamId: string
      direction: FirebaseRelayDirection
      frame: FirebaseRelayFrame
    }
  | { type: 'close-stream'; roomId: string; streamId: string; removeData?: boolean }

export type FirebaseRelayRendererEvent =
  | {
      type: 'request-open'
      roomId: string
      streamId: string
      fromPeerId: string
      port: number
    }
  | {
      type: 'stream-frame'
      roomId: string
      streamId: string
      direction: FirebaseRelayDirection
      frame: FirebaseRelayFrame
    }
  | {
      type: 'error'
      roomId?: string
      streamId?: string
      error: string
    }

export interface MultiplayerFirebaseRelayBridge {
  setReady(ready: boolean): void
  onCommand(listener: (command: FirebaseRelayRendererCommand) => void): () => void
  emitEvent(event: FirebaseRelayRendererEvent): void
  enableHost(options: FirebaseRelayEnableHostOptions): Promise<FirebaseRelayStatus>
  disableHost(): Promise<FirebaseRelayStatus>
  enableGuest(options: FirebaseRelayEnableGuestOptions): Promise<FirebaseRelayStatus>
  disableGuest(): Promise<FirebaseRelayStatus>
  getStatus(): Promise<FirebaseRelayStatus>
  onStatus(listener: (status: FirebaseRelayStatus) => void): () => void
}
