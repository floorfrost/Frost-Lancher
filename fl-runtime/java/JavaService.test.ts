import { JavaState } from '@xmcl/runtime-api'
import { resolveJava, scanLocalJava } from '@xmcl/installer'
import { stat } from 'fs-extra'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('~/app', () => ({
  Inject: () => () => {},
  LauncherAppKey: Symbol('LauncherAppKey'),
  kGameDataPath: Symbol('kGameDataPath'),
}))
vi.mock('~/service', () => ({
  ExposeServiceKey: () => () => {},
  Singleton: () => () => {},
  StatefulService: class {},
  ServiceStateManager: class {},
}))
vi.mock('~/java', () => ({
  JavaValidation: { Okay: 0, NotExisted: 1, NoPermission: 2 },
  detectExecutableLibc: vi.fn(),
  getJavaExeFilePath: vi.fn(),
  validateJavaPath: vi.fn(),
}))
vi.mock('@xmcl/installer', () => ({
  resolveJava: vi.fn(),
  scanLocalJava: vi.fn(),
  parseJavaVersion: vi.fn(),
  detectLibc: vi.fn(),
}))
vi.mock('fs-extra', () => ({
  stat: vi.fn(async () => ({ ino: 1 })),
  readFile: vi.fn(),
  readJson: vi.fn(),
  writeJson: vi.fn(),
}))
vi.mock('../util/fs', () => ({ readdirIfPresent: vi.fn(async () => []) }))
vi.mock('./detectJVMArch', () => ({
  ensureClass: vi.fn(),
  getJavaArch: vi.fn(async () => 'x64'),
}))
vi.mock('./zulu', () => ({ setupZuluCache: vi.fn() }))
vi.mock('./javaPaths', () => ({
  getAdoptiumJavaPaths: vi.fn(async () => [
    'C:\\Program Files\\Eclipse Adoptium\\jdk-17.0.20.101-hotspot\\bin\\java.exe',
  ]),
  getMojangJavaPaths: vi.fn(async () => []),
  getOrcaleJavaPaths: vi.fn(async () => []),
  getOpenJdkPaths: vi.fn(async () => []),
  getZuluJdkPath: vi.fn(async () => []),
  getJavaPathsLinux: vi.fn(async () => []),
  getJavaPathsLinuxSDK: vi.fn(async () => []),
  getJavaPathsOSX: vi.fn(async () => []),
}))

import { JavaValidation, validateJavaPath } from '~/java'
import { getJavaArch } from './detectJVMArch'

const { JavaService } = await import('./JavaService')

describe('JavaService discovery', () => {
  const java17 = {
    path: 'C:\\Program Files\\Eclipse Adoptium\\jdk-17.0.20.101-hotspot\\bin\\java.exe',
    version: '17.0.20', majorVersion: 17,
  }
  const cached = { path: 'C:\\custom-java\\bin\\java.exe', version: '25', majorVersion: 25, valid: true }
  let service: InstanceType<typeof JavaService>

  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(scanLocalJava).mockResolvedValue([java17])
    vi.mocked(resolveJava).mockResolvedValue(cached)
    vi.mocked(validateJavaPath).mockResolvedValue(JavaValidation.Okay)
    vi.mocked(getJavaArch).mockResolvedValue('x64')
    vi.mocked(stat).mockResolvedValue({ ino: 1 } as any)
    service = Object.assign(Object.create(JavaService.prototype), {
      state: new JavaState(),
      verifiedStats: new Map(),
      app: { platform: { os: 'windows' } },
      getPath: () => 'C:\\xmcl\\jre',
      log: vi.fn(),
    })
  })

  it.each([false, true])('discovers Adoptium while preserving cached custom Java (force=%s)', async force => {
    service.state.javaUpdate(cached)
    await service.refreshLocalJava(force)
    expect(scanLocalJava).toHaveBeenCalledWith([java17.path])
    expect(service.state.all).toEqual([
      expect.objectContaining(cached),
      { ...java17, valid: true, arch: 'x64' },
    ])
    expect(resolveJava).toHaveBeenCalledTimes(force ? 0 : 1)
  })

  it('discovers Adoptium without an existing Java cache', async () => {
    await service.refreshLocalJava()
    expect(service.state.all).toEqual([{ ...java17, valid: true, arch: 'x64' }])
  })

  it('skips spawning java -version and getJavaArch when cached binary fingerprint matches', async () => {
    vi.mocked(stat).mockResolvedValue({ ino: 1, mtimeMs: 1000, size: 50000 } as any)
    const first = await service.resolveJava(cached.path)
    expect(first).toEqual(expect.objectContaining({ path: cached.path, version: cached.version }))
    expect(resolveJava).toHaveBeenCalledTimes(1)
    expect(getJavaArch).toHaveBeenCalledTimes(1)

    const second = await service.resolveJava(cached.path)
    expect(second).toEqual(expect.objectContaining({ path: cached.path, valid: true, arch: 'x64' }))
    expect(resolveJava).toHaveBeenCalledTimes(1)
    expect(getJavaArch).toHaveBeenCalledTimes(1)

    // Binary changed on disk -> re-resolves
    vi.mocked(stat).mockResolvedValue({ ino: 1, mtimeMs: 2000, size: 50000 } as any)
    await service.resolveJava(cached.path)
    expect(resolveJava).toHaveBeenCalledTimes(2)
    expect(getJavaArch).toHaveBeenCalledTimes(2)
  })
})
