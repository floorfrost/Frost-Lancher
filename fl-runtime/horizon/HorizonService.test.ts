import { EventEmitter } from 'events'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const childMock = vi.hoisted(() => {
  const spawn = vi.fn()
  const execFile = vi.fn()
  return { spawn, execFile }
})

vi.mock('child_process', async (importOriginal) => {
  const actual = await importOriginal<typeof import('child_process')>()
  return {
    ...actual,
    spawn: childMock.spawn,
    execFile: childMock.execFile,
  }
})

vi.mock('~/app', () => ({
  Inject: () => () => {},
  LauncherAppKey: Symbol('LauncherAppKey'),
  kGameDataPath: Symbol('kGameDataPath'),
  LauncherApp: class {},
}))

vi.mock('~/infra', () => ({
  kTasks: Symbol('kTasks'),
}))

vi.mock('~/install', () => ({
  VersionInstallService: class {},
}))

vi.mock('~/java', () => ({
  JavaService: class {},
}))

vi.mock('~/network', () => ({
  kDownloadOptions: Symbol('kDownloadOptions'),
}))

vi.mock('~/user', () => ({
  UserService: class {},
  kUserTokenStorage: Symbol('kUserTokenStorage'),
}))

vi.mock('~/util/taskHelper', () => ({
  getTracker: vi.fn(),
}))

vi.mock('~/service', () => {
  const { EventEmitter: EE } = require('events')
  return {
    ExposeServiceKey: () => () => {},
    AbstractService: class extends EE {
      app: any
      constructor(app: any) {
        super()
        this.app = app
      }
      log = vi.fn()
      warn = vi.fn()
      error = vi.fn()
    },
  }
})

import { HorizonService } from './HorizonService'

class FakeChildProcess extends EventEmitter {
  pid: number
  stdin = {
    write: vi.fn(),
    end: vi.fn(),
  }
  stdout = new EventEmitter()
  stderr = new EventEmitter()
  kill = vi.fn(() => {
    this.emit('close', 0)
    return true
  })

  constructor(pid: number) {
    super()
    this.pid = pid
  }
}

describe('HorizonService process tracking', () => {
  let rootDir: string

  beforeEach(() => {
    vi.clearAllMocks()
    rootDir = mkdtempSync(join(tmpdir(), 'xmcl-horizon-test-'))
    const buildDir = join(rootDir, 'horizon', 'builds', 'nightly')
    const preparedDir = join(rootDir, 'horizon', 'prepared', 'nightly')
    mkdirSync(buildDir, { recursive: true })
    mkdirSync(preparedDir, { recursive: true })
    const isWin = process.platform === 'win32'
    writeFileSync(join(buildDir, isWin ? 'horizon-client.exe' : 'horizon-client'), '')
    writeFileSync(join(buildDir, isWin ? 'horizon-prepare.exe' : 'horizon-prepare'), '')
    writeFileSync(
      join(buildDir, 'horizon-build-meta.json'),
      JSON.stringify({
        tag: 'nightly',
        horizonVersion: '0.1.0',
        minecraftVersion: '26.4.1',
        javaMajor: 25,
      }),
    )

    childMock.execFile.mockImplementation((_file: string, args: string[], _opts: unknown, cb: (err: Error | null, stdout: string, stderr: string) => void) => {
      if (args.includes('--launch-api')) {
        cb(null, JSON.stringify({ horizon: '0.1.0', launch_api: '1', minecraft: '26.4.1', options: [] }), '')
      } else {
        cb(null, '', '')
      }
      return {} as any
    })
  })

  afterEach(() => {
    rmSync(rootDir, { recursive: true, force: true })
  })

  it('emits horizon-start/horizon-exit and tracks running PIDs until process exit or kill', async () => {
    const fakeProc = new FakeChildProcess(54321)
    childMock.spawn.mockReturnValue(fakeProc as any)

    const app = {
      platform: { os: process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'osx' : 'linux', arch: 'x64' },
    } as any

    const service = new HorizonService(
      app,
      { create: vi.fn() } as any,
      (...parts: string[]) => join(rootDir, ...parts),
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    )

    const onStart = vi.fn()
    const onExit = vi.fn()
    service.on('horizon-start', onStart)
    service.on('horizon-exit', onExit)

    const instancePath = join(rootDir, 'instances', 'horizon-1')
    const launchRes = await service.launch({
      instancePath,
      tag: 'nightly',
      session: { name: 'Player', uuid: '00000000000000000000000000000000', access_token: 'token', user_type: 'msa' },
    })

    expect(launchRes).toEqual({ pid: 54321 })
    expect(onStart).toHaveBeenCalledWith({ instancePath, pid: 54321 })
    expect(service.getProcesses()).toEqual([54321])
    await expect(service.getRunningProcesses()).resolves.toEqual([{ instancePath, pid: 54321 }])
    await expect(service.isRunning(instancePath)).resolves.toBe(true)

    fakeProc.emit('close', 0)

    expect(onExit).toHaveBeenCalledWith(expect.objectContaining({ instancePath, pid: 54321, code: 0 }))
    expect(service.getProcesses()).toEqual([])
    await expect(service.getRunningProcesses()).resolves.toEqual([])
    await expect(service.isRunning(instancePath)).resolves.toBe(false)
  })
})
