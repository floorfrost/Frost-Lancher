import { EventEmitter } from 'events'
import os from 'os'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  execFile: vi.fn<(
    file: string,
    args: string[],
    options: { windowsHide: boolean },
    callback: (error: Error | null, stdout: string, stderr: string) => void,
  ) => void>(),
  setPriority: vi.fn(),
}))

vi.mock('child_process', () => ({ execFile: mocks.execFile }))
vi.mock('os', async (importOriginal) => {
  const actual = await importOriginal<typeof import('os')>()
  return {
    ...actual,
    default: {
      ...actual,
      setPriority: mocks.setPriority,
    },
    setPriority: mocks.setPriority,
  }
})
vi.mock('@xmcl/runtime/launch', () => ({ LaunchService: class {} }))
vi.mock('~/settings', () => ({ kSettings: 'kSettings' }))

const { pluginPowerMonitor } = await import('./pluginPowerMonitor')

class FakeLaunchService extends EventEmitter {
  middlewares: any[] = []
  registerMiddleware(middleware: any) {
    this.middlewares.push(middleware)
  }
}

function createFakeApp(options?: {
  osName?: string
  gpus?: Array<{ vendorId: number }>
  gpuReject?: boolean
  enableDedicatedGPUOptimization?: boolean
}) {
  const launchService = new FakeLaunchService()
  const settings = { enableDedicatedGPUOptimization: options?.enableDedicatedGPUOptimization ?? true }
  const log = vi.fn()
  const warn = vi.fn()
  const error = vi.fn()
  const app = {
    platform: { os: options?.osName ?? 'windows' },
    getLogger: () => ({ log, warn, error }),
    registry: {
      get: vi.fn(async (key: unknown) => (key === 'kSettings' ? settings : launchService)),
    },
    host: {
      getGPUInfo: vi.fn(async () => {
        if (options?.gpuReject) throw new Error('GPU probe failed')
        return { gpuDevice: options?.gpus ?? [] }
      }),
    },
  }
  return { app: app as any, launchService, settings, log, warn, error }
}

describe('pluginPowerMonitor', () => {
  const originalE2e = process.env.XMCL_E2E
  const originalNoLaunch = process.env.XMCL_E2E_NO_LAUNCH

  beforeEach(() => {
    vi.clearAllMocks()
    delete process.env.XMCL_E2E
    delete process.env.XMCL_E2E_NO_LAUNCH
  })

  afterEach(() => {
    if (originalE2e === undefined) delete process.env.XMCL_E2E
    else process.env.XMCL_E2E = originalE2e
    if (originalNoLaunch === undefined) delete process.env.XMCL_E2E_NO_LAUNCH
    else process.env.XMCL_E2E_NO_LAUNCH = originalNoLaunch
  })

  it('does nothing on non-windows platforms', async () => {
    const { app } = createFakeApp({ osName: 'linux' })
    await pluginPowerMonitor(app, {} as any)
    expect(app.host.getGPUInfo).not.toHaveBeenCalled()
    expect(mocks.setPriority).not.toHaveBeenCalled()
  })

  it('boosts Windows client JVM priority without mutating server or launcher priority', async () => {
    const { app, launchService } = createFakeApp({ gpus: [{ vendorId: 4318 }] })
    await pluginPowerMonitor(app, {} as any)

    launchService.emit('minecraft-start', { pid: 4242, side: 'client' })
    expect(mocks.setPriority).toHaveBeenCalledTimes(1)
    expect(mocks.setPriority).toHaveBeenCalledWith(4242, os.constants.priority.PRIORITY_ABOVE_NORMAL)

    launchService.emit('minecraft-start', { pid: 9999, side: 'server' })
    expect(mocks.setPriority).toHaveBeenCalledTimes(1)

    process.env.XMCL_E2E = '1'
    launchService.emit('minecraft-start', { pid: 1234, side: 'client' })
    expect(mocks.setPriority).toHaveBeenCalledTimes(1)
  })

  it('handles getGPUInfo rejection without rejecting plugin initialization', async () => {
    const { app } = createFakeApp({ gpuReject: true })
    await expect(pluginPowerMonitor(app, {} as any)).resolves.toBeUndefined()
  })

  it('sets HKCU GPU preference to High Performance for client javaPath on dual-GPU Windows', async () => {
    mocks.execFile.mockImplementation((file, args, _opts, cb) => {
      if (args[0] === 'query') {
        cb(new Error('not found'), '', 'ERROR: The system was unable to find the specified registry key or value.')
      } else {
        cb(null, 'The operation completed successfully.', '')
      }
    })

    const { app, launchService } = createFakeApp({
      gpus: [{ vendorId: 32902 }, { vendorId: 4318 }],
    })
    await pluginPowerMonitor(app, {} as any)
    await Promise.resolve()

    expect(launchService.middlewares).toHaveLength(1)
    const middleware = launchService.middlewares[0]

    await middleware.onBeforeLaunch({}, { side: 'server', options: { javaPath: 'C:\\Java\\bin\\javaw.exe' } })
    expect(mocks.execFile).not.toHaveBeenCalled()

    await middleware.onBeforeLaunch({}, { side: 'client', options: { javaPath: 'C:\\Java\\bin\\javaw.exe' } })
    expect(mocks.execFile).toHaveBeenCalledTimes(2)
    expect(mocks.execFile.mock.calls[1][0]).toBe('reg')
    expect(mocks.execFile.mock.calls[1][1]).toContain('GpuPreference=2;')

    // Subsequent launches with the same verified javaPath reuse the cache
    await middleware.onBeforeLaunch({}, { side: 'client', options: { javaPath: 'C:\\Java\\bin\\javaw.exe' } })
    expect(mocks.execFile).toHaveBeenCalledTimes(2)
  })
})
