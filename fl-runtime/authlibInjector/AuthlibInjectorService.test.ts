import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  stat: vi.fn(),
  readFile: vi.fn(),
  writeFile: vi.fn(),
  validateSha256: vi.fn(),
  download: vi.fn(),
}))

vi.mock('fs-extra', () => ({
  stat: state.stat,
  readFile: state.readFile,
  writeFile: state.writeFile,
}))
vi.mock('../util/fs', () => ({
  validateSha256: state.validateSha256,
}))
vi.mock('@xmcl/file-transfer', () => ({
  download: state.download,
  ProgressTrackerSingle: class {},
}))
vi.mock('@xmcl/installer', () => ({
  Tracker: class {},
  onDownloadSingle: vi.fn(),
}))
vi.mock('~/util/taskHelper', () => ({
  getTracker: vi.fn(),
}))
vi.mock('~/app', () => ({
  Inject: () => () => {},
  LauncherAppKey: Symbol('LauncherAppKey'),
  kGameDataPath: Symbol('kGameDataPath'),
}))
vi.mock('~/infra', () => ({
  GFW: class {},
  kGFW: Symbol('kGFW'),
  kTasks: Symbol('kTasks'),
}))
vi.mock('~/network', () => ({
  kDownloadOptions: Symbol('kDownloadOptions'),
}))
vi.mock('~/service', () => ({
  AbstractService: class {
    log = vi.fn()
    constructor(public app: any) {}
  },
  ExposeServiceKey: () => () => {},
  Lock: () => () => {},
}))
vi.mock('~/settings', () => ({
  getApiSets: vi.fn(() => []),
  kSettings: Symbol('kSettings'),
  shouldOverrideApiSet: vi.fn(() => false),
}))

const { AuthlibInjectorService } = await import('./AuthlibInjectorService')

describe('AuthlibInjectorService cache behavior', () => {
  const fetchMock = vi.fn()
  let service: InstanceType<typeof AuthlibInjectorService>

  beforeEach(() => {
    vi.clearAllMocks()
    service = new AuthlibInjectorService(
      { fetch: fetchMock, registry: { get: vi.fn(async () => ({})) } } as any,
      {} as any,
      ((...args: string[]) => ['C:/xmcl', ...args].join('/')) as any,
      {} as any,
      { inside: false } as any,
    )
  })

  it('returns fresh local authlib-injector JAR immediately without fetching', async () => {
    state.stat.mockResolvedValue({ mtimeMs: Date.now() - 60_000 })
    state.readFile.mockResolvedValue(JSON.stringify({
      version: '1.2.5',
      checksums: { sha256: 'abc123' },
      download_url: 'https://authlib-injector.yushi.moe/artifact/53/authlib-injector-1.2.5.jar',
    }))
    state.validateSha256.mockResolvedValue(true)

    const result = await service.getOrInstallAuthlibInjector()

    expect(result).toContain('authlibinjector-1.2.5.jar')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('falls back to valid stale local JAR when metadata fetch fails', async () => {
    state.stat.mockResolvedValue({ mtimeMs: Date.now() - 48 * 60 * 60 * 1000 })
    state.readFile.mockResolvedValue(JSON.stringify({
      version: '1.2.5',
      checksums: { sha256: 'abc123' },
      download_url: 'https://authlib-injector.yushi.moe/artifact/53/authlib-injector-1.2.5.jar',
    }))
    state.validateSha256.mockResolvedValue(true)
    fetchMock.mockRejectedValue(new Error('network timeout'))

    const result = await service.getOrInstallAuthlibInjector()

    expect(result).toContain('authlibinjector-1.2.5.jar')
    expect(fetchMock).toHaveBeenCalledOnce()
  })
})
