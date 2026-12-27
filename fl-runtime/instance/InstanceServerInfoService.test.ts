import { mkdtemp, rm } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, describe, expect, it, vi } from 'vitest'

const mockState = vi.hoisted(() => ({
  push: vi.fn(),
}))

vi.mock('~/infra/restoreGate', () => ({
  getRestoreGate: () => ({ guardMethods: () => {} }),
}))

vi.mock('~/app', () => ({
  LauncherAppKey: Symbol('LauncherAppKey'),
  kGameDataPath: Symbol('kGameDataPath'),
  Inject: () => () => {},
}))

const FakeServiceStateManager = class {}

vi.mock('~/service', () => ({
  ExposeServiceKey: () => () => {},
  ServiceStateManager: FakeServiceStateManager,
  AbstractService: class {
    app: any
    constructor(app: any) {
      this.app = app
    }
    log = () => {}
    warn = () => {}
    error = () => {}
  },
}))

const { InstanceServerInfoService } = await import('./InstanceServerInfoService')

function createService(rootDir: string) {
  const state = {
    instanceServerInfos: mockState.push,
  }
  const stateManager = {
    get: vi.fn(() => state),
    registerOrGet: vi.fn(),
  }
  const app = {
    appDataPath: rootDir,
    registry: {
      get: vi.fn(async (token: unknown) => {
        if (token === FakeServiceStateManager) return stateManager
        return undefined
      }),
    },
  } as any
  return new InstanceServerInfoService(app, (...parts: string[]) => join(rootDir, ...parts))
}

describe('InstanceServerInfoService', () => {
  const tempDirs: string[] = []

  afterEach(async () => {
    mockState.push.mockReset()
    await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
  })

  it('deduplicates servers added with the same host and port and removes case-insensitively', async () => {
    const root = await mkdtemp(join(tmpdir(), 'xmcl-server-info-'))
    tempDirs.push(root)
    const instancePath = join(root, 'instances', 'Frost Client')
    const service = createService(root)

    await service.addServer({
      instancePath,
      name: 'Hunter Mc',
      host: 'play.huntermc.online',
      port: 25565,
    })
    await service.addServer({
      instancePath,
      name: 'Hunter Official',
      host: 'PLAY.HUNTERMC.ONLINE',
      port: 25565,
    })
    await service.addServer({
      instancePath,
      name: 'Dark SMP',
      host: 'dark.mcwrite.net',
      port: 20024,
    })

    const lastAdded = mockState.push.mock.calls.at(-1)?.[0] as Array<{ name: string; ip: string }>
    expect(lastAdded).toHaveLength(2)
    expect(lastAdded[0]).toMatchObject({ name: 'Hunter Official', ip: 'PLAY.HUNTERMC.ONLINE' })
    expect(lastAdded[1]).toMatchObject({ name: 'Dark SMP', ip: 'dark.mcwrite.net:20024' })

    await service.removeServer({
      instancePath,
      host: 'play.huntermc.online',
      port: 25565,
    })

    const afterRemove = mockState.push.mock.calls.at(-1)?.[0] as Array<{ name: string; ip: string }>
    expect(afterRemove).toHaveLength(1)
    expect(afterRemove[0]).toMatchObject({ name: 'Dark SMP', ip: 'dark.mcwrite.net:20024' })
  })
})
