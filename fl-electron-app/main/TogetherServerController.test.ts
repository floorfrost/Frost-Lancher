import { mkdtempSync, rmSync } from 'fs'
import { createServer } from 'net'
import { EventEmitter } from 'events'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  shell: { openPath: vi.fn() },
}))
vi.mock('@xmcl/nat-api', () => ({
  createUpnpClient: vi.fn(),
}))
vi.mock('@xmcl/runtime/java', () => ({
  JavaService: Symbol('JavaService'),
}))
vi.mock('@xmcl/runtime/peer', () => ({
  PeerService: Symbol('PeerService'),
}))

const {
  TogetherServerController,
  extractPaperV3Versions,
  getRequiredJavaMajor,
  sanitizeServerProfileId,
  selectPaperV3Build,
} = await import('./TogetherServerController')

describe('TogetherServerController helpers', () => {
  it('extracts stable Paper v3 versions and selects stable build first', () => {
    expect(
      extractPaperV3Versions({
        versions: {
          '1.21': ['1.21.4', '1.21.5-rc1', '1.21.3'],
        },
      }),
    ).toEqual(['1.21.4', '1.21.3'])

    expect(
      selectPaperV3Build([
        { id: 10, channel: 'EXPERIMENTAL', downloads: { 'server:default': { name: 'a.jar', url: 'https://a' } } },
        { id: 12, channel: 'STABLE', downloads: { 'server:default': { name: 'b.jar', url: 'https://b' } } },
      ]),
    ).toEqual({ id: 12, name: 'b.jar', url: 'https://b' })
  })

  it('sanitizes server profile IDs without collisions and resolves required Java versions', () => {
    expect(sanitizeServerProfileId('My SMP!!', new Set(['my-smp']))).toBe('my-smp-2')
    expect(getRequiredJavaMajor('1.20.4')).toBe(17)
    expect(getRequiredJavaMajor('1.21.4')).toBe(21)
    expect(getRequiredJavaMajor('26.3')).toBe(25)
  })
})

describe('TogetherServerController readiness gating', () => {
  const cleanups: Array<() => Promise<void> | void> = []

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()?.()
    }
  })

  it('waits until the TCP port accepts connections before exposing port and marking running', async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'fl-together-srv-'))
    cleanups.push(() => rmSync(tempDir, { recursive: true, force: true }))

    const exposePort = vi.fn(async () => {})
    const unexposePort = vi.fn(async () => {})
    const ipc = { handle: vi.fn() }
    const app = {
      appDataPath: tempDir,
      registry: {
        get: vi.fn(async () => ({ exposePort, unexposePort })),
      },
    }
    const ctrl = new TogetherServerController(ipc as any, app as any)
    ;(ctrl as any).loaded = true

    const server = createServer()
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
    const openPort = (server.address() as { port: number }).port
    cleanups.push(() => new Promise<void>((r) => server.close(() => r())))

    const fakeChild = new EventEmitter() as any
    fakeChild.pid = 999999
    fakeChild.kill = vi.fn()
    fakeChild.stdin = {
      write: vi.fn(() => {
        fakeChild.emit('exit', 0, null)
      }),
    }
    ;(ctrl as any).proc = fakeChild
    ;(ctrl as any).config.port = openPort
    ;(ctrl as any).status = 'starting'
    ;(ctrl as any).startReadinessProbe(fakeChild, openPort)

    expect(exposePort).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(exposePort).toHaveBeenCalledWith(openPort, 0), { timeout: 3_000 })
    expect((ctrl as any).status).toBe('running')

    ;(ctrl as any).proc = undefined
    await ctrl.dispose()
  })
})
