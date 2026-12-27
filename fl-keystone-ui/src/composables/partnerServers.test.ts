import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref, type Ref } from 'vue'
import type { FrostLaunchPartnerServersPayload } from '@xmcl/runtime-api'

const mockState = vi.hoisted(() => ({
  remoteState: undefined as Record<string, unknown> | undefined,
  putCalls: [] as Array<Record<string, unknown>>,
  putShouldFail: false,
  storage: new Map<string, string>(),
}))

const mockFrostUser: Ref<{ uid: string; email?: string | null } | null> = ref(null)

const cfApiJsonMock = vi.hoisted(() =>
  vi.fn(async (path: string, options?: { method?: string; body?: Record<string, unknown> }) => {
    const method = options?.method ?? 'GET'
    if (path === '/api/partner-servers' && method === 'PUT') {
      if (mockState.putShouldFail) {
        throw new Error('Cloudflare Worker write failed')
      }
      const payload = (options?.body ?? {}) as Record<string, unknown>
      mockState.putCalls.push(payload)
      mockState.remoteState = payload
      return payload
    }
    if (path === '/api/partner-servers' && method === 'GET') {
      return mockState.remoteState ?? null
    }
    return null
  }),
)

vi.mock('./frostCloudflare', () => ({
  cfApiJson: cfApiJsonMock,
}))

vi.mock('./frostAuth', () => ({
  isFrostAdminEmail: vi.fn((email?: string | null) => (email ?? '').trim().toLowerCase() === 'floorfrost@gmail.com'),
  useFrostAuth: vi.fn(() => ({
    frostUser: mockFrostUser,
    isAdmin: computed(() => (mockFrostUser.value?.email ?? '').trim().toLowerCase() === 'floorfrost@gmail.com'),
  })),
}))

import {
  buildPartnerServersLaunchPayload,
  decodeFirestorePartnerServersDocument,
  DEFAULT_PARTNER_SERVERS,
  formatPartnerServerAddress,
  normalizePartnerServersPayload,
  parsePartnerServerAddress,
  PARTNER_SERVERS_STORAGE_KEY,
  registerPartnerServersRuntimeSync,
  resetPartnerServersForTesting,
  usePartnerServers,
} from './partnerServers'

describe('partnerServers', () => {
  beforeEach(() => {
    mockState.remoteState = undefined
    mockState.putCalls = []
    mockState.putShouldFail = false
    mockState.storage.clear()
    mockFrostUser.value = null
    cfApiJsonMock.mockClear()
    vi.unstubAllGlobals()

    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (key: string) => mockState.storage.get(key) ?? null,
          setItem: (key: string, value: string) => {
            mockState.storage.set(key, value)
          },
          removeItem: (key: string) => {
            mockState.storage.delete(key)
          },
        },
      },
    })

    resetPartnerServersForTesting()
  })

  it('seeds Dark SMP (dark.mcwrite.net:20024) as the default partner server', () => {
    expect(DEFAULT_PARTNER_SERVERS).toHaveLength(1)
    expect(DEFAULT_PARTNER_SERVERS[0]).toMatchObject({
      id: 'darksmp',
      name: 'Dark SMP',
      host: 'dark.mcwrite.net',
      port: 20024,
      enabled: true,
    })

    const { partnerServers, activePartnerServers } = usePartnerServers()
    expect(partnerServers.value).toHaveLength(1)
    expect(activePartnerServers.value[0]?.host).toBe('dark.mcwrite.net')
    expect(activePartnerServers.value[0]?.port).toBe(20024)
  })

  it('parses and formats Minecraft server addresses cleanly', () => {
    expect(parsePartnerServerAddress('dark.mcwrite.net:20024')).toEqual({ host: 'dark.mcwrite.net', port: 20024 })
    expect(parsePartnerServerAddress('play.example.com : 25565')).toEqual({ host: 'play.example.com', port: 25565 })
    expect(parsePartnerServerAddress('  dark.mcwrite.net : 20024  ')).toEqual({ host: 'dark.mcwrite.net', port: 20024 })
    expect(parsePartnerServerAddress('minecraft://play.example.com')).toEqual({ host: 'play.example.com', port: 25565 })
    expect(parsePartnerServerAddress('[2001:db8::1]:25575')).toEqual({ host: '2001:db8::1', port: 25575 })
    expect(parsePartnerServerAddress('2001:db8::1')).toEqual({ host: '2001:db8::1', port: 25565 })

    expect(parsePartnerServerAddress('')).toBeUndefined()
    expect(parsePartnerServerAddress('play.example.com/path')).toBeUndefined()
    expect(parsePartnerServerAddress('play.example.com:99999')).toBeUndefined()
    expect(parsePartnerServerAddress('play.example.com:abc')).toBeUndefined()

    expect(formatPartnerServerAddress({ host: 'dark.mcwrite.net', port: 20024 })).toBe('dark.mcwrite.net:20024')
    expect(formatPartnerServerAddress({ host: 'play.example.com', port: 25565 })).toBe('play.example.com')
    expect(formatPartnerServerAddress({ host: '2001:db8::1', port: 25575 })).toBe('[2001:db8::1]:25575')
  })

  it('decodes Firestore REST documents and filters disabled servers from launch payload', () => {
    const decoded = decodeFirestorePartnerServersDocument({
      fields: {
        configured: { booleanValue: true },
        updatedAt: { integerValue: '1700000005000' },
        servers: {
          arrayValue: {
            values: [
              {
                mapValue: {
                  fields: {
                    id: { stringValue: 'darksmp' },
                    name: { stringValue: 'Dark SMP' },
                    host: { stringValue: 'dark.mcwrite.net' },
                    port: { integerValue: '20024' },
                    enabled: { booleanValue: true },
                  },
                },
              },
              {
                mapValue: {
                  fields: {
                    id: { stringValue: 'paused' },
                    name: { stringValue: 'Paused SMP' },
                    host: { stringValue: 'paused.example.net' },
                    port: { integerValue: '25565' },
                    enabled: { booleanValue: false },
                  },
                },
              },
              {
                mapValue: {
                  fields: {
                    id: { stringValue: 'dup' },
                    name: { stringValue: 'Duplicate Dark SMP' },
                    host: { stringValue: 'DARK.MCWRITE.NET' },
                    port: { integerValue: '20024' },
                    enabled: { booleanValue: true },
                  },
                },
              },
            ],
          },
        },
      },
    })

    expect(decoded).toBeDefined()
    expect(decoded!.servers).toHaveLength(2)
    expect(decoded!.servers.map((s) => s.id)).toEqual(['darksmp', 'paused'])

    const launchPayload = buildPartnerServersLaunchPayload(decoded)
    expect(launchPayload.configured).toBe(true)
    expect(launchPayload.servers).toHaveLength(1)
    expect(launchPayload.servers[0]).toMatchObject({
      id: 'darksmp',
      name: 'Dark SMP',
      host: 'dark.mcwrite.net',
      port: 20024,
    })

    const normalized = normalizePartnerServersPayload({ servers: [] })
    expect(normalized?.servers).toEqual([])
  })

  it('blocks non-admin writes and allows admin add/pause/remove with Cloudflare Worker, localStorage, and runtime sync', async () => {
    const syncedPayloads: FrostLaunchPartnerServersPayload[] = []
    registerPartnerServersRuntimeSync((payload) => {
      syncedPayloads.push(payload)
    })

    mockFrostUser.value = { uid: 'user-1', email: 'player@example.com' }
    const { isAdmin, addPartnerServer, savePartnerServersList, partnerServers, activePartnerServers, saveError } =
      usePartnerServers()

    expect(isAdmin.value).toBe(false)
    await expect(addPartnerServer({ name: 'Test SMP', address: 'play.test.net' })).rejects.toThrow(/admin/i)
    expect(saveError.value).toMatch(/admin/i)

    mockFrostUser.value = { uid: 'admin-1', email: 'floorfrost@gmail.com' }
    expect(isAdmin.value).toBe(true)

    await addPartnerServer({ name: 'Second Partner', address: 'play.second.net:25566' })
    expect(partnerServers.value.map((s) => s.name)).toEqual(['Dark SMP', 'Second Partner'])
    expect(activePartnerServers.value.map((s) => s.name)).toEqual(['Dark SMP', 'Second Partner'])

    // Duplicate IP must fail cleanly
    await expect(addPartnerServer({ name: 'Dup', address: 'dark.mcwrite.net:20024' })).rejects.toThrow(/already exists/i)

    // Pause one server and keep the other
    const withPaused = partnerServers.value.map((s) =>
      s.id === 'second-partner' ? { ...s, enabled: false } : s,
    )
    await savePartnerServersList(withPaused)
    expect(partnerServers.value).toHaveLength(2)
    expect(activePartnerServers.value.map((s) => s.id)).toEqual(['darksmp'])

    // Remove the paused server completely
    await savePartnerServersList(partnerServers.value.filter((s) => s.id !== 'second-partner'))
    expect(partnerServers.value.map((s) => s.id)).toEqual(['darksmp'])

    // Verify Cloudflare Worker PUT, localStorage cache, and runtime sync
    expect(mockState.putCalls.length).toBe(3)
    expect(cfApiJsonMock).toHaveBeenCalledWith('/api/partner-servers', expect.objectContaining({ method: 'PUT' }))
    expect(mockState.storage.get(PARTNER_SERVERS_STORAGE_KEY)).toBeTruthy()
    expect(syncedPayloads.length).toBeGreaterThanOrEqual(3)
    expect(syncedPayloads.at(-1)?.servers.map((s) => s.id)).toEqual(['darksmp'])
  })

  it('preserves previous state when Cloudflare PUT fails and applies remote updates on refresh', async () => {
    const syncedPayloads: FrostLaunchPartnerServersPayload[] = []
    registerPartnerServersRuntimeSync((payload) => {
      syncedPayloads.push(payload)
    })

    mockFrostUser.value = { uid: 'admin-1', email: 'floorfrost@gmail.com' }
    const { addPartnerServer, refreshRemotePartnerServers, partnerServers, saveError } = usePartnerServers()

    mockState.putShouldFail = true
    await expect(addPartnerServer({ name: 'Fail Partner', address: 'fail.example.net' })).rejects.toThrow(
      'Cloudflare Worker write failed',
    )
    expect(saveError.value).toContain('Cloudflare Worker write failed')
    expect(partnerServers.value.map((s) => s.id)).toEqual(['darksmp'])

    mockState.remoteState = {
      configured: true,
      updatedAt: Date.now() + 10_000,
      servers: [
        {
          id: 'darksmp',
          name: 'Dark SMP',
          host: 'dark.mcwrite.net',
          port: 20024,
          enabled: true,
        },
        {
          id: 'remote-smp',
          name: 'Remote SMP',
          host: 'remote.example.net',
          port: 25570,
          enabled: true,
        },
      ],
    }

    await refreshRemotePartnerServers()
    expect(partnerServers.value.map((s) => s.id)).toEqual(['darksmp', 'remote-smp'])
    expect(syncedPayloads.at(-1)?.servers.map((s) => s.id)).toEqual(['darksmp', 'remote-smp'])
  })

  it('updates an existing partner server IP and description when addPartnerServer receives a matching name', async () => {
    const syncedPayloads: FrostLaunchPartnerServersPayload[] = []
    registerPartnerServersRuntimeSync((payload) => {
      syncedPayloads.push(payload)
    })

    mockFrostUser.value = { uid: 'admin-1', email: 'floorfrost@gmail.com' }
    const { addPartnerServer, partnerServers, activePartnerServers } = usePartnerServers()
    const initialUpdatedAt = partnerServers.value[0].updatedAt ?? 0

    await addPartnerServer({
      name: 'dark smp',
      address: 'play.newdarksmp.net : 25577',
      description: 'Updated Dark SMP hub',
    })

    expect(partnerServers.value).toHaveLength(1)
    expect(partnerServers.value[0]).toMatchObject({
      id: 'darksmp',
      name: 'dark smp',
      host: 'play.newdarksmp.net',
      port: 25577,
      description: 'Updated Dark SMP hub',
    })
    expect(activePartnerServers.value[0]).toMatchObject({
      id: 'darksmp',
      host: 'play.newdarksmp.net',
      port: 25577,
    })
    expect((partnerServers.value[0].updatedAt ?? 0) >= initialUpdatedAt).toBe(true)
    expect(syncedPayloads.at(-1)?.servers[0]).toMatchObject({
      id: 'darksmp',
      host: 'play.newdarksmp.net',
      port: 25577,
    })

    await addPartnerServer({ name: 'Hunter Mc', address: 'play.huntermc.online:25565' })
    await expect(
      addPartnerServer({ name: 'Dark SMP', address: 'play.huntermc.online:25565' }),
    ).rejects.toThrow(/already exists/i)
  })

  it('applies newer IP edits from Cloudflare Worker on refresh without reading Firebase directly', async () => {
    mockFrostUser.value = { uid: 'admin-1', email: 'floorfrost@gmail.com' }
    const { savePartnerServersList, refreshRemotePartnerServers, partnerServers } = usePartnerServers()

    await savePartnerServersList([
      {
        ...partnerServers.value[0],
        host: 'cf-saved.darksmp.net',
        port: 25580,
      },
    ])

    expect(partnerServers.value[0]).toMatchObject({
      id: 'darksmp',
      host: 'cf-saved.darksmp.net',
      port: 25580,
    })

    const baseTime = Date.now() + 50_000
    mockState.remoteState = {
      configured: true,
      updatedAt: baseTime,
      servers: [
        {
          id: 'darksmp',
          name: 'Dark SMP',
          host: 'newest-cf.darksmp.net',
          port: 25599,
          enabled: true,
        },
      ],
    }

    await refreshRemotePartnerServers()
    expect(partnerServers.value).toHaveLength(1)
    expect(partnerServers.value[0]).toMatchObject({
      id: 'darksmp',
      host: 'newest-cf.darksmp.net',
      port: 25599,
    })
  })
})
