import { connect, createServer } from 'net'
import { EventEmitter } from 'events'
import { afterEach, describe, expect, it } from 'vitest'
import {
  FirebaseRelayController,
  OrderedFrameAssembler,
  RelayChunkBatcher,
} from './FirebaseRelayController'
import {
  multiplayerFirebaseRelayChannels,
  type FirebaseRelayFrame,
  type FirebaseRelayRendererCommand,
  type FirebaseRelayRendererEvent,
} from '../multiplayerFirebaseRelay'

class FakeWebContents extends EventEmitter {
  readonly sent: Array<{ channel: string; payload: unknown }> = []
  constructor(readonly id: number) {
    super()
  }
  isDestroyed() {
    return false
  }
  send(channel: string, payload: unknown) {
    this.sent.push({ channel, payload })
  }
}

class FakeIpcMain extends EventEmitter {
  readonly handlers = new Map<string, (...args: any[]) => unknown>()
  handle(channel: string, handler: (...args: any[]) => unknown) {
    this.handlers.set(channel, handler)
  }
}

describe('RelayChunkBatcher & OrderedFrameAssembler', () => {
  it('splits large buffers into <=24KB chunks and reassembles out-of-order frames accurately', () => {
    const emitted: FirebaseRelayFrame[] = []
    const batcher = new RelayChunkBatcher((frame) => emitted.push(frame))
    const large = Buffer.alloc(60_000, 0x41)
    for (let i = 0; i < large.length; i++) large[i] = i % 251

    batcher.push(large)
    batcher.end()

    expect(emitted.length).toBeGreaterThanOrEqual(4)
    expect(emitted.map((f) => f.s)).toEqual(emitted.map((_, i) => i))

    const received: Buffer[] = []
    let ended = false
    const assembler = new OrderedFrameAssembler(
      (chunk) => received.push(chunk),
      () => {
        ended = true
      },
    )

    // Deliver reversed out-of-order frames; assembler must hold until seq 0 arrives
    for (const frame of [...emitted].reverse()) {
      assembler.accept(frame)
    }

    expect(ended).toBe(true)
    expect(Buffer.concat(received).equals(large)).toBe(true)
  })
})

describe('FirebaseRelayController end-to-end TCP relay', () => {
  const cleanups: Array<() => Promise<void> | void> = []

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.()
    }
  })

  it('bridges real TCP sockets between guest and host over relay frames', async () => {
    const mcEchoServer = createServer((conn) => {
      conn.on('data', (chunk) => {
        conn.write(Buffer.concat([Buffer.from('MC_RELAY_ACK:'), chunk]))
      })
    })
    await new Promise<void>((resolve) => mcEchoServer.listen(0, '127.0.0.1', resolve))
    cleanups.push(() => new Promise<void>((r) => mcEchoServer.close(() => r())))
    const targetPort = (mcEchoServer.address() as { port: number }).port

    const hostIpc = new FakeIpcMain()
    const guestIpc = new FakeIpcMain()
    const hostController = new FirebaseRelayController(hostIpc as any)
    const guestController = new FirebaseRelayController(guestIpc as any)
    cleanups.push(() => hostController.dispose())
    cleanups.push(() => guestController.dispose())

    const hostWeb = new FakeWebContents(1)
    const guestWeb = new FakeWebContents(2)
    hostController.attach(hostWeb as any)
    guestController.attach(guestWeb as any)
    hostIpc.emit(multiplayerFirebaseRelayChannels.ready, { sender: hostWeb }, true)
    guestIpc.emit(multiplayerFirebaseRelayChannels.ready, { sender: guestWeb }, true)

    // Wire virtual RTDB relay bus between host & guest renderers
    const handleBus = (senderRole: 'host' | 'guest', cmd: FirebaseRelayRendererCommand) => {
      if (cmd.type === 'open-stream') {
        queueMicrotask(() => {
          const ev: FirebaseRelayRendererEvent = {
            type: 'request-open',
            roomId: cmd.roomId,
            streamId: cmd.streamId,
            fromPeerId: cmd.fromPeerId,
            port: cmd.port,
          }
          hostIpc.emit(multiplayerFirebaseRelayChannels.rendererEvent, { sender: hostWeb }, ev)
        })
      } else if (cmd.type === 'push-frame') {
        const destIpc = senderRole === 'host' ? guestIpc : hostIpc
        const destWeb = senderRole === 'host' ? guestWeb : hostWeb
        queueMicrotask(() => {
          const ev: FirebaseRelayRendererEvent = {
            type: 'stream-frame',
            roomId: cmd.roomId,
            streamId: cmd.streamId,
            direction: cmd.direction,
            frame: cmd.frame,
          }
          destIpc.emit(multiplayerFirebaseRelayChannels.rendererEvent, { sender: destWeb }, ev)
        })
      }
    }

    const pump = () => {
      for (const item of hostWeb.sent.splice(0)) {
        if (item.channel === multiplayerFirebaseRelayChannels.rendererCommand) {
          handleBus('host', item.payload as FirebaseRelayRendererCommand)
        }
      }
      for (const item of guestWeb.sent.splice(0)) {
        if (item.channel === multiplayerFirebaseRelayChannels.rendererCommand) {
          handleBus('guest', item.payload as FirebaseRelayRendererCommand)
        }
      }
    }

    const poller = setInterval(pump, 5)
    cleanups.push(() => clearInterval(poller))

    await hostController.enableHost({
      roomId: 'TESTRM',
      hostPeerId: 'host-peer',
      allowedPorts: [targetPort],
    })
    const guestStatus = await guestController.enableGuest({
      roomId: 'TESTRM',
      hostPeerId: 'host-peer',
      selfPeerId: 'guest-peer',
      targetPort,
      motd: 'Relay Paper Server',
    })

    expect(guestStatus.status).toBe('ready')
    expect(guestStatus.localPort).toBeGreaterThan(0)

    const client = connect({ host: '127.0.0.1', port: guestStatus.localPort })
    cleanups.push(() => {
      client.destroy()
    })
    const payload = await new Promise<string>((resolve, reject) => {
      client.once('connect', () => {
        client.write('MINECRAFT_LOGIN_TEST')
      })
      client.once('data', (buf) => resolve(buf.toString('utf8')))
      client.once('error', reject)
    })

    expect(payload).toBe('MC_RELAY_ACK:MINECRAFT_LOGIN_TEST')
  })
})
