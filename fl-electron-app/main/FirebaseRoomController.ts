import { randomUUID } from 'crypto'
import type { IpcMain, WebContents } from 'electron'
import type { MultiplayerRoomAdmission } from '@xmcl/runtime-api'
import type { MultiplayerRoomSocket, TogetherRoomApi } from '@xmcl/multiplayer-core/room'
import {
  multiplayerFirebaseRoomChannels,
  type FirebaseRoomRequestPayload,
  type FirebaseRoomResponse,
  type FirebaseRoomSocketEvent,
} from '../multiplayerFirebaseRoom'

const requestTimeoutMs = 15_000

export class FirebaseRoomController {
  private owner: WebContents | undefined
  private hostReady = false
  private readonly readyWaiters = new Set<() => void>()
  private readonly pending = new Map<
    string,
    {
      resolve(value: unknown): void
      reject(error: Error): void
      timer: ReturnType<typeof setTimeout>
    }
  >()
  private readonly sockets = new Map<string, VirtualRoomSocket>()

  constructor(ipc: IpcMain) {
    ipc.on(multiplayerFirebaseRoomChannels.ready, ({ sender }, ready: unknown) => {
      if (this.owner?.id !== sender.id) return
      this.hostReady = Boolean(ready)
      if (this.hostReady) {
        for (const resolve of this.readyWaiters) resolve()
        this.readyWaiters.clear()
      }
    })

    ipc.on(multiplayerFirebaseRoomChannels.response, ({ sender }, payload: FirebaseRoomResponse) => {
      if (this.owner?.id !== sender.id || !payload?.requestId) return
      const entry = this.pending.get(payload.requestId)
      if (!entry) return
      this.pending.delete(payload.requestId)
      clearTimeout(entry.timer)
      if (payload.ok) entry.resolve(payload.value)
      else entry.reject(new Error(payload.error || 'firebase_room_request_failed'))
    })

    ipc.on(multiplayerFirebaseRoomChannels.socketEvent, ({ sender }, event: FirebaseRoomSocketEvent) => {
      if (this.owner?.id !== sender.id || !event?.socketId) return
      const socket = this.sockets.get(event.socketId)
      if (!socket) return
      socket.handleEvent(event)
      if (event.type === 'close') {
        this.sockets.delete(event.socketId)
      }
    })
  }

  attach(webContents: WebContents) {
    if (this.owner && this.owner.id !== webContents.id) {
      this.resetAll(new Error('firebase_room_owner_changed'))
    }
    this.owner = webContents
  }

  detach(webContentsId: number) {
    if (this.owner?.id !== webContentsId) return
    this.owner = undefined
    this.hostReady = false
    this.resetAll(new Error('firebase_room_renderer_detached'))
  }

  isAttached() {
    return !!this.owner && !this.owner.isDestroyed()
  }

  isAvailable() {
    return this.isAttached() && this.hostReady
  }

  async waitUntilReady(timeoutMs = 3_000): Promise<boolean> {
    if (this.isAvailable()) return true
    if (!this.isAttached()) return false
    return await new Promise<boolean>((resolve) => {
      const onReady = () => {
        clearTimeout(timer)
        resolve(this.isAvailable())
      }
      const timer = setTimeout(() => {
        this.readyWaiters.delete(onReady)
        resolve(this.isAvailable())
      }, timeoutMs)
      this.readyWaiters.add(onReady)
    })
  }

  private resetAll(error: Error) {
    for (const [id, entry] of this.pending) {
      this.pending.delete(id)
      clearTimeout(entry.timer)
      entry.reject(error)
    }
    for (const [id, socket] of this.sockets) {
      this.sockets.delete(id)
      socket.forceClose(1006, error.message)
    }
  }

  private request<T>(payload: FirebaseRoomRequestPayload): Promise<T> {
    const owner = this.owner
    if (!owner || owner.isDestroyed() || !this.hostReady) {
      return Promise.reject(new Error('firebase_room_unavailable'))
    }
    const requestId = randomUUID()
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!this.pending.delete(requestId)) return
        reject(new Error('firebase_room_timeout'))
      }, requestTimeoutMs)
      this.pending.set(requestId, {
        resolve: resolve as (value: unknown) => void,
        reject,
        timer,
      })
      owner.send(multiplayerFirebaseRoomChannels.request, {
        requestId,
        ...payload,
      })
    })
  }

  createRoomApi(fallbackGetIceServerCredential: () => Promise<import('@xmcl/runtime-api').MultiplayerIceServerCredential>): TogetherRoomApi {
    return {
      createRoom: async (displayName, maxPeers) => {
        await this.waitUntilReady()
        return this.request<MultiplayerRoomAdmission>({
          type: 'create-room',
          displayName,
          maxPeers,
        })
      },
      joinRoom: async (roomId, displayName, createIfMissing) => {
        await this.waitUntilReady()
        return this.request<MultiplayerRoomAdmission>({
          type: 'join-room',
          roomId,
          displayName,
          createIfMissing,
        })
      },
      closeRoom: async (roomId) => {
        if (!this.isAvailable()) return
        await this.request<void>({
          type: 'close-room',
          roomId,
        })
      },
      getIceServerCredential: fallbackGetIceServerCredential,
    }
  }

  createRoomSocket = (url: string): MultiplayerRoomSocket => {
    const socketId = randomUUID()
    const socket = new VirtualRoomSocket(
      socketId,
      (data) => {
        void this.request<void>({ type: 'socket-send', socketId, data }).catch(() => {
          socket.forceClose(1006, 'firebase_room_send_failed')
        })
      },
      (code, reason) => {
        this.sockets.delete(socketId)
        if (this.isAvailable()) {
          void this.request<void>({ type: 'socket-close', socketId, code, reason }).catch(() => {})
        }
      },
    )
    this.sockets.set(socketId, socket)
    void this.request<void>({ type: 'socket-open', socketId, url }).catch((error) => {
      this.sockets.delete(socketId)
      socket.handleEvent({
        socketId,
        type: 'error',
        error: error instanceof Error ? error.message : String(error),
      })
      socket.handleEvent({
        socketId,
        type: 'close',
        code: 1006,
        reason: error instanceof Error ? error.message : String(error),
      })
    })
    return socket
  }
}

class VirtualRoomSocket implements MultiplayerRoomSocket {
  readyState = 0
  onopen: ((event: Event) => void) | null = null
  onmessage: ((event: MessageEvent) => void) | null = null
  onerror: ((event: Event) => void) | null = null
  onclose: ((event: CloseEvent) => void) | null = null

  constructor(
    readonly id: string,
    private readonly onSend: (message: string) => void,
    private readonly onCloseRequested: (code?: number, reason?: string) => void,
  ) {}

  send(message: string): void {
    if (this.readyState !== 1) {
      throw new Error('multiplayer_room_socket_unavailable')
    }
    this.onSend(message)
  }

  close(code = 1000, reason = ''): void {
    if (this.readyState >= 2) return
    this.readyState = 3
    this.onCloseRequested(code, reason)
    this.onclose?.({ code, reason } as CloseEvent)
  }

  forceClose(code: number, reason: string): void {
    if (this.readyState === 3) return
    this.readyState = 3
    this.onclose?.({ code, reason } as CloseEvent)
  }

  handleEvent(event: FirebaseRoomSocketEvent): void {
    if (this.readyState === 3) return
    if (event.type === 'open') {
      this.readyState = 1
      this.onopen?.({} as Event)
    } else if (event.type === 'message') {
      this.onmessage?.({ data: event.data } as MessageEvent)
    } else if (event.type === 'error') {
      this.onerror?.({} as Event)
    } else if (event.type === 'close') {
      this.readyState = 3
      this.onclose?.({ code: event.code, reason: event.reason } as CloseEvent)
    }
  }
}
