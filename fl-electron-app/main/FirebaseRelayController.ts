import { randomUUID } from 'crypto'
import { createServer, connect, type Server, type Socket } from 'net'
import type { IpcMain, WebContents } from 'electron'
import {
  multiplayerFirebaseRelayChannels,
  type FirebaseRelayDirection,
  type FirebaseRelayEnableGuestOptions,
  type FirebaseRelayEnableHostOptions,
  type FirebaseRelayFrame,
  type FirebaseRelayRendererCommand,
  type FirebaseRelayRendererEvent,
  type FirebaseRelayStatus,
} from '../multiplayerFirebaseRelay'

const MAX_CHUNK_BYTES = 24_576
const FLUSH_INTERVAL_MS = 8
const STREAM_CLEANUP_DELAY_MS = 2_000
const MAX_PORT_RETRIES = 32

export interface TcpTransport {
  connect(port: number, host: string): Socket
  createServer(onConnection: (socket: Socket) => void): Server
}

const defaultTcpTransport: TcpTransport = {
  connect: (port, host) => connect({ port, host }),
  createServer: (onConnection) => createServer(onConnection),
}

/**
 * Coalesces small TCP writes into <= 24 KB base64 frames with strict sequential numbering.
 */
export class RelayChunkBatcher {
  private seq = 0
  private pending: Buffer[] = []
  private pendingBytes = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  private closed = false

  constructor(private readonly emitFrame: (frame: FirebaseRelayFrame) => void) {}

  push(data: Buffer): void {
    if (this.closed || data.length === 0) return
    let offset = 0
    while (offset < data.length) {
      const remainingSpace = MAX_CHUNK_BYTES - this.pendingBytes
      const slice = data.subarray(offset, offset + remainingSpace)
      this.pending.push(slice)
      this.pendingBytes += slice.length
      offset += slice.length
      if (this.pendingBytes >= MAX_CHUNK_BYTES) {
        this.flush()
      }
    }
    if (this.pendingBytes > 0 && !this.timer) {
      this.timer = setTimeout(() => {
        this.timer = undefined
        this.flush()
      }, FLUSH_INTERVAL_MS)
    }
  }

  flush(): void {
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = undefined
    }
    if (this.pending.length === 0) return
    const combined = this.pending.length === 1 ? this.pending[0] : Buffer.concat(this.pending)
    this.pending = []
    this.pendingBytes = 0
    this.emitFrame({ s: this.seq++, d: combined.toString('base64') })
  }

  end(error?: string): void {
    if (this.closed) return
    this.flush()
    this.closed = true
    this.emitFrame({
      s: this.seq++,
      eof: true,
      ...(error ? { err: error } : {}),
    })
  }

  dispose(): void {
    this.closed = true
    if (this.timer) {
      clearTimeout(this.timer)
      this.timer = undefined
    }
    this.pending = []
    this.pendingBytes = 0
  }
}

/**
 * Buffers out-of-order RTDB frames by sequence number and feeds contiguous TCP bytes to a socket.
 */
export class OrderedFrameAssembler {
  private expectedSeq = 0
  private readonly buffer = new Map<number, FirebaseRelayFrame>()
  private ended = false

  constructor(
    private readonly onData: (chunk: Buffer) => void,
    private readonly onEnd: (error?: string) => void,
  ) {}

  accept(frame: FirebaseRelayFrame): void {
    if (this.ended || !Number.isInteger(frame.s) || frame.s < this.expectedSeq) return
    this.buffer.set(frame.s, frame)
    while (!this.ended) {
      const next = this.buffer.get(this.expectedSeq)
      if (!next) break
      this.buffer.delete(this.expectedSeq)
      this.expectedSeq++
      if (next.d) {
        this.onData(Buffer.from(next.d, 'base64'))
      }
      if (next.eof || next.err) {
        this.ended = true
        this.buffer.clear()
        this.onEnd(next.err)
      }
    }
  }

  clear(): void {
    this.ended = true
    this.buffer.clear()
  }
}

interface ActiveRelayStream {
  streamId: string
  roomId: string
  outboundDirection: FirebaseRelayDirection
  socket: Socket
  batcher: RelayChunkBatcher
  assembler: OrderedFrameAssembler
  closed: boolean
}

function emptyStatus(): FirebaseRelayStatus {
  return {
    mode: 'none',
    status: 'idle',
    roomId: '',
    hostPeerId: '',
    targetPort: 0,
    localPort: 0,
    motd: '',
    activeStreams: 0,
  }
}

export class FirebaseRelayController {
  private owner: WebContents | undefined
  private hostReady = false
  private status: FirebaseRelayStatus = emptyStatus()
  private hostConfig: FirebaseRelayEnableHostOptions | undefined
  private guestConfig: FirebaseRelayEnableGuestOptions | undefined
  private guestServer: Server | undefined
  private readonly streams = new Map<string, ActiveRelayStream>()

  constructor(
    ipc?: IpcMain,
    private readonly tcp: TcpTransport = defaultTcpTransport,
  ) {
    if (!ipc) return
    ipc.on(multiplayerFirebaseRelayChannels.ready, ({ sender }, ready: unknown) => {
      if (this.owner?.id !== sender.id) return
      this.hostReady = Boolean(ready)
      if (this.hostReady && this.hostConfig) {
        this.sendCommand({ type: 'watch-requests', roomId: this.hostConfig.roomId })
      }
    })
    ipc.handle(multiplayerFirebaseRelayChannels.enableHost, (_, opts: FirebaseRelayEnableHostOptions) =>
      this.enableHost(opts),
    )
    ipc.handle(multiplayerFirebaseRelayChannels.disableHost, () => this.disableHost())
    ipc.handle(multiplayerFirebaseRelayChannels.enableGuest, (_, opts: FirebaseRelayEnableGuestOptions) =>
      this.enableGuest(opts),
    )
    ipc.handle(multiplayerFirebaseRelayChannels.disableGuest, () => this.disableGuest())
    ipc.handle(multiplayerFirebaseRelayChannels.getStatus, () => this.getStatus())
    ipc.on(multiplayerFirebaseRelayChannels.rendererEvent, ({ sender }, event: FirebaseRelayRendererEvent) => {
      if (this.owner?.id !== sender.id || !event) return
      this.handleRendererEvent(event)
    })
  }

  attach(webContents: WebContents): void {
    if (this.owner && this.owner.id !== webContents.id) {
      this.resetAll()
    }
    this.owner = webContents
  }

  detach(webContentsId: number): void {
    if (this.owner?.id !== webContentsId) return
    this.owner = undefined
    this.hostReady = false
    this.resetAll()
  }

  getStatus(): FirebaseRelayStatus {
    return { ...this.status, activeStreams: this.streams.size }
  }

  async enableHost(options: FirebaseRelayEnableHostOptions): Promise<FirebaseRelayStatus> {
    const cleanPorts = Array.from(
      new Set(options.allowedPorts.filter((p) => Number.isInteger(p) && p > 0 && p <= 65535)),
    )
    const roomChanged = this.hostConfig && this.hostConfig.roomId !== options.roomId
    if (this.guestConfig || this.guestServer) {
      await this.disableGuest()
    }
    if (roomChanged && this.hostConfig) {
      this.closeStreamsForRoom(this.hostConfig.roomId)
      this.sendCommand({ type: 'unwatch-room', roomId: this.hostConfig.roomId, cleanupRoom: true })
    }
    this.hostConfig = {
      roomId: options.roomId,
      hostPeerId: options.hostPeerId,
      allowedPorts: cleanPorts,
    }
    this.sendCommand({ type: 'watch-requests', roomId: options.roomId })
    this.setStatus({
      mode: 'host',
      status: cleanPorts.length > 0 ? 'ready' : 'idle',
      roomId: options.roomId,
      hostPeerId: options.hostPeerId,
      targetPort: cleanPorts[0] ?? 0,
      localPort: cleanPorts[0] ?? 0,
      motd: '',
      activeStreams: this.streams.size,
      error: undefined,
    })
    return this.getStatus()
  }

  async disableHost(): Promise<FirebaseRelayStatus> {
    const prev = this.hostConfig
    this.hostConfig = undefined
    if (prev) {
      this.closeStreamsForRoom(prev.roomId)
      this.sendCommand({ type: 'unwatch-room', roomId: prev.roomId, cleanupRoom: true })
    }
    if (this.status.mode === 'host') {
      this.setStatus(emptyStatus())
    }
    return this.getStatus()
  }

  async enableGuest(options: FirebaseRelayEnableGuestOptions): Promise<FirebaseRelayStatus> {
    if (this.hostConfig) {
      await this.disableHost()
    }
    if (
      this.guestServer &&
      this.guestConfig?.roomId === options.roomId &&
      this.guestConfig?.targetPort === options.targetPort &&
      this.status.localPort > 0
    ) {
      this.guestConfig = options
      if (options.motd && options.motd !== this.status.motd) {
        this.setStatus({ ...this.status, motd: options.motd })
      }
      return this.getStatus()
    }

    await this.closeGuestServer()
    this.guestConfig = options
    this.setStatus({
      mode: 'guest',
      status: 'starting',
      roomId: options.roomId,
      hostPeerId: options.hostPeerId,
      targetPort: options.targetPort,
      localPort: 0,
      motd: options.motd || 'Minecraft Server',
      activeStreams: this.streams.size,
      error: undefined,
    })

    try {
      const { server, port } = await this.listenLoopback(options.targetPort, (socket) => {
        this.acceptGuestSocket(socket, options)
      })
      if (this.guestConfig !== options) {
        server.close()
        return this.getStatus()
      }
      this.guestServer = server
      this.setStatus({
        mode: 'guest',
        status: 'ready',
        roomId: options.roomId,
        hostPeerId: options.hostPeerId,
        targetPort: options.targetPort,
        localPort: port,
        motd: options.motd || 'Minecraft Server',
        activeStreams: this.streams.size,
        error: undefined,
      })
    } catch (error) {
      this.setStatus({
        mode: 'guest',
        status: 'error',
        roomId: options.roomId,
        hostPeerId: options.hostPeerId,
        targetPort: options.targetPort,
        localPort: 0,
        motd: options.motd || 'Minecraft Server',
        activeStreams: this.streams.size,
        error: error instanceof Error ? error.message : String(error),
      })
    }
    return this.getStatus()
  }

  async disableGuest(): Promise<FirebaseRelayStatus> {
    this.guestConfig = undefined
    await this.closeGuestServer()
    if (this.status.mode === 'guest') {
      this.setStatus(emptyStatus())
    }
    return this.getStatus()
  }

  handleRendererEvent(event: FirebaseRelayRendererEvent): void {
    if (event.type === 'request-open') {
      this.handleHostOpenRequest(event)
      return
    }
    if (event.type === 'stream-frame') {
      const stream = this.streams.get(event.streamId)
      if (!stream || stream.closed || stream.roomId !== event.roomId) return
      stream.assembler.accept(event.frame)
      return
    }
    if (event.type === 'error') {
      if (event.streamId) {
        const stream = this.streams.get(event.streamId)
        if (stream) {
          this.teardownStream(stream, false, event.error)
        }
      } else if (this.status.mode !== 'none') {
        this.setStatus({
          ...this.status,
          status: 'error',
          error: event.error,
        })
      }
    }
  }

  private acceptGuestSocket(socket: Socket, config: FirebaseRelayEnableGuestOptions): void {
    if (!this.owner || this.owner.isDestroyed() || !this.hostReady) {
      socket.destroy()
      return
    }
    const streamId = randomUUID().replaceAll('-', '').slice(0, 16)
    const stream = this.createStream({
      streamId,
      roomId: config.roomId,
      outboundDirection: 'c2s',
      socket,
    })
    this.sendCommand({
      type: 'open-stream',
      roomId: config.roomId,
      streamId,
      fromPeerId: config.selfPeerId,
      port: config.targetPort,
    })
    this.updateStreamCountState()
    if (!stream.closed) {
      socket.resume()
    }
  }

  private handleHostOpenRequest(event: Extract<FirebaseRelayRendererEvent, { type: 'request-open' }>): void {
    const cfg = this.hostConfig
    if (!cfg || cfg.roomId !== event.roomId) return
    if (this.streams.has(event.streamId)) return
    const targetPort = cfg.allowedPorts.includes(event.port) ? event.port : cfg.allowedPorts[0]
    if (!targetPort) {
      this.sendCommand({
        type: 'push-frame',
        roomId: event.roomId,
        streamId: event.streamId,
        direction: 's2c',
        frame: { s: 0, eof: true, err: 'Server port is not active yet.' },
      })
      return
    }

    const socket = this.tcp.connect(targetPort, '127.0.0.1')
    this.createStream({
      streamId: event.streamId,
      roomId: event.roomId,
      outboundDirection: 's2c',
      socket,
    })
    this.sendCommand({
      type: 'watch-stream',
      roomId: event.roomId,
      streamId: event.streamId,
      direction: 'c2s',
    })
    this.updateStreamCountState()
  }

  private createStream(params: {
    streamId: string
    roomId: string
    outboundDirection: FirebaseRelayDirection
    socket: Socket
  }): ActiveRelayStream {
    const { streamId, roomId, outboundDirection, socket } = params
    const batcher = new RelayChunkBatcher((frame) => {
      this.sendCommand({
        type: 'push-frame',
        roomId,
        streamId,
        direction: outboundDirection,
        frame,
      })
    })
    const stream: ActiveRelayStream = {
      streamId,
      roomId,
      outboundDirection,
      socket,
      batcher,
      assembler: new OrderedFrameAssembler(
        (chunk) => {
          if (!stream.closed && !socket.destroyed) {
            socket.write(chunk)
          }
        },
        (error) => {
          if (stream.closed) return
          if (error) {
            socket.destroy(new Error(error))
          } else {
            socket.end()
          }
        },
      ),
      closed: false,
    }
    this.streams.set(streamId, stream)

    socket.on('data', (chunk) => {
      if (!stream.closed) {
        batcher.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
      }
    })
    socket.on('end', () => {
      if (!stream.closed) batcher.end()
    })
    socket.on('error', (err) => {
      this.teardownStream(stream, true, err.message)
    })
    socket.on('close', () => {
      this.teardownStream(stream, true)
    })
    return stream
  }

  private teardownStream(stream: ActiveRelayStream, sendEof: boolean, error?: string): void {
    if (stream.closed) return
    stream.closed = true
    this.streams.delete(stream.streamId)
    if (sendEof) {
      stream.batcher.end(error)
    } else {
      stream.batcher.dispose()
    }
    stream.assembler.clear()
    if (!stream.socket.destroyed) {
      stream.socket.destroy()
    }
    setTimeout(() => {
      this.sendCommand({
        type: 'close-stream',
        roomId: stream.roomId,
        streamId: stream.streamId,
        removeData: true,
      })
    }, STREAM_CLEANUP_DELAY_MS)
    this.updateStreamCountState()
  }

  private closeStreamsForRoom(roomId: string): void {
    for (const stream of Array.from(this.streams.values())) {
      if (stream.roomId === roomId) {
        this.teardownStream(stream, true)
      }
    }
  }

  private async closeGuestServer(): Promise<void> {
    if (this.guestConfig) {
      this.closeStreamsForRoom(this.guestConfig.roomId)
    }
    const srv = this.guestServer
    this.guestServer = undefined
    if (!srv) return
    await new Promise<void>((resolve) => {
      srv.close(() => resolve())
    })
  }

  private listenLoopback(
    requestedPort: number,
    onConnection: (socket: Socket) => void,
  ): Promise<{ server: Server; port: number }> {
    return new Promise((resolve, reject) => {
      let port = requestedPort > 0 && requestedPort <= 65535 ? requestedPort : 25565
      let retries = 0
      const server = this.tcp.createServer((socket) => {
        socket.pause()
        onConnection(socket)
      })
      const onError = (err: NodeJS.ErrnoException) => {
        if (err.code === 'EADDRINUSE' && retries < MAX_PORT_RETRIES) {
          retries++
          port = port + 1 <= 65535 ? port + 1 : 25566 + retries
          server.listen(port, '127.0.0.1')
          return
        }
        server.removeListener('listening', onListening)
        reject(err)
      }
      const onListening = () => {
        server.removeListener('error', onError)
        const addr = server.address()
        const actualPort = addr && typeof addr === 'object' ? addr.port : port
        resolve({ server, port: actualPort })
      }
      server.on('error', onError)
      server.once('listening', onListening)
      server.listen(port, '127.0.0.1')
    })
  }

  private updateStreamCountState(): void {
    if (this.status.mode === 'none') return
    const nextState =
      this.streams.size > 0
        ? 'active'
        : this.status.status === 'active'
          ? 'ready'
          : this.status.status
    this.setStatus({
      ...this.status,
      status: nextState,
      activeStreams: this.streams.size,
    })
  }

  private setStatus(next: FirebaseRelayStatus): void {
    this.status = next
    if (this.owner && !this.owner.isDestroyed()) {
      this.owner.send(multiplayerFirebaseRelayChannels.statusEvent, this.getStatus())
    }
  }

  private sendCommand(command: FirebaseRelayRendererCommand): void {
    if (this.owner && !this.owner.isDestroyed() && this.hostReady) {
      this.owner.send(multiplayerFirebaseRelayChannels.rendererCommand, command)
    }
  }

  private resetAll(): void {
    const prevHostRoom = this.hostConfig?.roomId
    this.hostConfig = undefined
    this.guestConfig = undefined
    for (const stream of Array.from(this.streams.values())) {
      stream.closed = true
      stream.batcher.dispose()
      stream.assembler.clear()
      if (!stream.socket.destroyed) stream.socket.destroy()
    }
    this.streams.clear()
    if (this.guestServer) {
      try {
        this.guestServer.close()
      } catch {}
      this.guestServer = undefined
    }
    if (prevHostRoom) {
      this.sendCommand({ type: 'unwatch-room', roomId: prevHostRoom, cleanupRoom: true })
    }
    this.status = emptyStatus()
  }

  dispose(): Promise<void> {
    this.resetAll()
    return Promise.resolve()
  }
}
