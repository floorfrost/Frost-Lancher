import { describe, expect, it, vi } from 'vitest'

const mockState = vi.hoisted(() => ({
  resolveSrv: vi.fn(),
  queryStatus: vi.fn(),
}))

vi.mock('dns/promises', () => ({
  resolveSrv: mockState.resolveSrv,
}))

vi.mock('@xmcl/client', () => ({
  queryStatus: mockState.queryStatus,
}))

vi.mock('~/app', () => ({
  LauncherAppKey: Symbol('LauncherAppKey'),
  Inject: () => () => {},
  LauncherApp: class {},
}))

vi.mock('~/service', () => ({
  ExposeServiceKey: () => () => {},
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

const { ServerStatusService } = await import('./ServerStatusService')

function createService() {
  return new ServerStatusService({} as any)
}

describe('ServerStatusService', () => {
  it('resolves SRV records for both undefined port and explicit default port 25565', async () => {
    mockState.resolveSrv.mockReset()
    mockState.queryStatus.mockReset()
    mockState.resolveSrv.mockResolvedValue([
      { name: 'backup.zenithhost.online', port: 19135, priority: 5, weight: 1 },
      { name: 'paid1.zenithhost.online.', port: 19134, priority: 0, weight: 10 },
    ])
    mockState.queryStatus.mockResolvedValue({
      version: { name: 'Paper 1.21.11', protocol: 774 },
      players: { max: 203, online: 12 },
      description: 'Hunter MC',
      favicon: '',
      ping: 42,
    })

    const service = createService()

    mockState.resolveSrv.mockClear()
    mockState.queryStatus.mockClear()
    const withUndefinedPort = await service.pingServer({ host: 'play.huntermc.online' })
    expect(mockState.resolveSrv).toHaveBeenCalledWith('_minecraft._tcp.play.huntermc.online')
    expect(mockState.queryStatus).toHaveBeenCalledWith(
      { host: 'paid1.zenithhost.online', port: 19134 },
      { protocol: undefined },
    )
    expect(withUndefinedPort.ping).toBe(42)

    mockState.resolveSrv.mockClear()
    mockState.queryStatus.mockClear()
    const withDefaultPort = await service.pingServer({ host: 'play.huntermc.online', port: 25565 })
    expect(mockState.resolveSrv).toHaveBeenCalledWith('_minecraft._tcp.play.huntermc.online')
    expect(mockState.queryStatus).toHaveBeenCalledWith(
      { host: 'paid1.zenithhost.online', port: 19134 },
      { protocol: undefined },
    )
    expect(withDefaultPort.players.online).toBe(12)
  })

  it('skips SRV lookup for explicit non-default ports and IP literals, and falls back on SRV failure', async () => {
    mockState.resolveSrv.mockReset()
    mockState.queryStatus.mockReset()
    mockState.resolveSrv.mockRejectedValue(new Error('ENODATA'))
    mockState.queryStatus.mockResolvedValue({
      version: { name: '1.21.11', protocol: 774 },
      players: { max: 20, online: 1 },
      description: 'Direct',
      favicon: '',
      ping: 15,
    })

    const service = createService()

    await service.pingServer({ host: 'dark.mcwrite.net', port: 20024 })
    expect(mockState.resolveSrv).not.toHaveBeenCalled()
    expect(mockState.queryStatus).toHaveBeenCalledWith(
      { host: 'dark.mcwrite.net', port: 20024 },
      { protocol: undefined },
    )

    mockState.queryStatus.mockClear()
    await service.pingServer({ host: '127.0.0.1', port: 25565 })
    expect(mockState.resolveSrv).not.toHaveBeenCalled()
    expect(mockState.queryStatus).toHaveBeenCalledWith(
      { host: '127.0.0.1', port: 25565 },
      { protocol: undefined },
    )

    mockState.queryStatus.mockClear()
    await service.pingServer({ host: 'play.no-srv.example', port: 25565 })
    expect(mockState.resolveSrv).toHaveBeenCalledWith('_minecraft._tcp.play.no-srv.example')
    expect(mockState.queryStatus).toHaveBeenCalledWith(
      { host: 'play.no-srv.example', port: 25565 },
      { protocol: undefined },
    )
  })
})
