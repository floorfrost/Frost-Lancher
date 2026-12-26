import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, ref, type Ref } from 'vue'
import type { FrostLaunchPartnerServersPayload } from '@xmcl/runtime-api'

const mockState = vi.hoisted(() => ({
  appsCount: 1,
  firestoreDocs: new Map<string, Record<string, unknown>>(),
  firestoreSnapshots: [] as Array<(snap: { exists: () => boolean; data: () => Record<string, unknown> }) => void>,
  firestoreSetDocShouldFail: false,
  firestoreSetDocShouldHang: false,
  rtdbWrites: [] as Array<{ path: string; value: unknown }>,
  rtdbReadValue: undefined as unknown,
  storage: new Map<string, string>(),
}))

const mockFrostUser: Ref<{ uid: string; email?: string | null } | null> = ref(null)

vi.mock('firebase/app', () => ({
  getApps: () => Array.from({ length: mockState.appsCount }, (_, i) => ({ name: `app-${i}` })),
}))

vi.mock('firebase/database', () => ({
  get: vi.fn(async () => ({
    exists: () => mockState.rtdbReadValue !== undefined,
    val: () => mockState.rtdbReadValue,
  })),
  ref: vi.fn((_db: unknown, path: string) => ({ path })),
  set: vi.fn(async (target: { path: string }, value: unknown) => {
    mockState.rtdbWrites.push({ path: target.path, value })
  }),
}))

vi.mock('firebase/firestore', () => ({
  doc: vi.fn((_db: unknown, collectionName: string, docId: string) => ({
    key: `${collectionName}/${docId}`,
    collectionName,
    docId,
  })),
  getDoc: vi.fn(async (target: { key: string }) => ({
    exists: () => mockState.firestoreDocs.has(target.key),
    data: () => mockState.firestoreDocs.get(target.key) ?? {},
  })),
  onSnapshot: vi.fn((_target: unknown, onNext: (snap: { exists: () => boolean; data: () => Record<string, unknown> }) => void) => {
    mockState.firestoreSnapshots.push(onNext)
    return () => {}
  }),
  setDoc: vi.fn(async (target: { key: string }, data: Record<string, unknown>) => {
    if (mockState.firestoreSetDocShouldFail) {
      throw new Error('offline')
    }
    if (mockState.firestoreSetDocShouldHang) {
      return new Promise<void>(() => {})
    }
    mockState.firestoreDocs.set(target.key, data)
  }),
}))

vi.mock('./frostAuth', () => ({
  acquireFrostRealtimeDb: vi.fn(() => ({})),
  getFrostFirebaseApp: vi.fn(() => ({
    options: { projectId: 'frost-test-project', apiKey: 'test-key' },
  })),
  getFrostFirestoreDb: vi.fn(async () => ({})),
  isFrostAdminEmail: vi.fn((email?: string | null) => (email ?? '').trim().toLowerCase() === 'floorfrost@gmail.com'),
  releaseFrostRealtimeDb: vi.fn(),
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
  PARTNER_SERVERS_FIRESTORE_COLLECTION,
  PARTNER_SERVERS_FIRESTORE_DOC,
  PARTNER_SERVERS_RTDB_PATH,
  PARTNER_SERVERS_STORAGE_KEY,
  registerPartnerServersRuntimeSync,
  resetPartnerServersForTesting,
  usePartnerServers,
} from './partnerServers'

describe('partnerServers', () => {
  beforeEach(() => {
    mockState.appsCount = 1
    mockState.firestoreDocs.clear()
    mockState.firestoreSnapshots = []
    mockState.firestoreSetDocShouldFail = false
    mockState.firestoreSetDocShouldHang = false
    mockState.rtdbWrites = []
    mockState.rtdbReadValue = undefined
    mockState.storage.clear()
    mockFrostUser.value = null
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

  it('blocks non-admin writes and allows admin add/pause/remove with Firestore, RTDB, localStorage, and runtime sync', async () => {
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

    // Verify persistence targets
    const docKey = `${PARTNER_SERVERS_FIRESTORE_COLLECTION}/${PARTNER_SERVERS_FIRESTORE_DOC}`
    expect(mockState.firestoreDocs.has(docKey)).toBe(true)
    expect(mockState.rtdbWrites.some((w) => w.path === PARTNER_SERVERS_RTDB_PATH)).toBe(true)
    expect(mockState.storage.get(PARTNER_SERVERS_STORAGE_KEY)).toBeTruthy()
    expect(syncedPayloads.length).toBeGreaterThanOrEqual(3)
    expect(syncedPayloads.at(-1)?.servers.map((s) => s.id)).toEqual(['darksmp'])
  })

  it('falls back to RTDB when Firestore write fails and applies remote snapshot updates', async () => {
    const syncedPayloads: FrostLaunchPartnerServersPayload[] = []
    registerPartnerServersRuntimeSync((payload) => {
      syncedPayloads.push(payload)
    })

    mockFrostUser.value = { uid: 'admin-1', email: 'floorfrost@gmail.com' }
    const { addPartnerServer, partnerServers } = usePartnerServers()

    mockState.firestoreSetDocShouldFail = true
    await addPartnerServer({ name: 'RTDB Partner', address: 'rtdb.example.net' })
    expect(partnerServers.value.map((s) => s.host)).toContain('rtdb.example.net')
    expect(mockState.rtdbWrites.some((w) => w.path === PARTNER_SERVERS_RTDB_PATH)).toBe(true)

    // Allow async subscription listener setup
    await new Promise((r) => setTimeout(r, 0))
    expect(mockState.firestoreSnapshots.length).toBeGreaterThan(0)

    mockState.firestoreSnapshots[0]({
      exists: () => true,
      data: () => ({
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
      }),
    })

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

  it('completes IP edits via RTDB without waiting for hanging Firestore and picks newest updatedAt across sources', async () => {
    mockFrostUser.value = { uid: 'admin-1', email: 'floorfrost@gmail.com' }
    const { savePartnerServersList, refreshRemotePartnerServers, partnerServers } = usePartnerServers()

    mockState.firestoreSetDocShouldHang = true
    await savePartnerServersList([
      {
        ...partnerServers.value[0],
        host: 'rtdb-fast.darksmp.net',
        port: 25580,
      },
    ])

    expect(partnerServers.value[0]).toMatchObject({
      id: 'darksmp',
      host: 'rtdb-fast.darksmp.net',
      port: 25580,
    })
    expect(mockState.rtdbWrites.at(-1)?.path).toBe(PARTNER_SERVERS_RTDB_PATH)

    // Simulate stale Firestore SDK + 403 Firestore REST + newer RTDB payload
    const baseTime = Date.now() + 50_000
    const docKey = `${PARTNER_SERVERS_FIRESTORE_COLLECTION}/${PARTNER_SERVERS_FIRESTORE_DOC}`
    mockState.firestoreDocs.set(docKey, {
      configured: true,
      updatedAt: baseTime,
      servers: [
        {
          id: 'darksmp',
          name: 'Dark SMP',
          host: 'stale-firestore.example.net',
          port: 25565,
          enabled: true,
        },
      ],
    })
    mockState.rtdbReadValue = {
      configured: true,
      updatedAt: baseTime + 5_000,
      servers: [
        {
          id: 'darksmp',
          name: 'Dark SMP',
          host: 'newest-rtdb.darksmp.net',
          port: 25599,
          enabled: true,
        },
      ],
    }

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL) => {
        const url = String(input)
        if (url.includes('firestore.googleapis.com')) {
          return { ok: false, status: 403, json: async () => ({}) } as Response
        }
        return {
          ok: true,
          status: 200,
          json: async () => mockState.rtdbReadValue,
        } as Response
      }),
    )

    await refreshRemotePartnerServers()
    expect(partnerServers.value).toHaveLength(1)
    expect(partnerServers.value[0]).toMatchObject({
      id: 'darksmp',
      host: 'newest-rtdb.darksmp.net',
      port: 25599,
    })
  })
})
