import { mkdtemp, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createFrostPresenceTracker,
  FROST_COLLAB_CONFIG_FILE,
  loadFrostPresenceConfig,
  normalizeApiBaseUrl,
  resolveFrostPlayerIdentity,
  signFrostPayload,
} from './frostPresence'

describe('pluginFrostPresence', () => {
  const tempDirs: string[] = []

  afterEach(async () => {
    vi.useRealTimers()
    await Promise.all(tempDirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
  })

  it('normalizes valid http/https URLs and rejects invalid ones', () => {
    expect(normalizeApiBaseUrl('https://verify.example.com///')).toBe('https://verify.example.com')
    expect(normalizeApiBaseUrl('http://127.0.0.1:3080/')).toBe('http://127.0.0.1:3080')
    expect(normalizeApiBaseUrl('ftp://invalid.example.com')).toBe('')
    expect(normalizeApiBaseUrl('not a url')).toBe('')
    expect(normalizeApiBaseUrl('')).toBe('')
  })

  it('resolves identity from selectedProfile and falls back to username', () => {
    const withProfile = resolveFrostPlayerIdentity({
      id: 'user-1',
      username: 'fallbackName',
      selectedProfile: 'uuid-123',
      profiles: {
        'uuid-123': { id: 'uuid-123', name: 'FrostPlayer' } as any,
      },
      authority: 'https://authserver.example',
      avatar: '',
    } as any)
    expect(withProfile).toEqual({ username: 'FrostPlayer', uuid: 'uuid-123' })

    const fallbackOnly = resolveFrostPlayerIdentity({
      id: 'user-2',
      username: 'OfflineHero',
      selectedProfile: '',
      profiles: {},
    } as any)
    expect(fallbackOnly).toEqual({ username: 'OfflineHero', uuid: '' })
  })

  it('loads config from file and lets env vars override it', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'frost-presence-'))
    tempDirs.push(dir)
    await writeFile(join(dir, FROST_COLLAB_CONFIG_FILE), JSON.stringify({
      apiUrl: 'https://file.example.com/',
      clientSecret: 'file-secret',
      heartbeatIntervalMs: 30_000,
    }))

    const fromFile = await loadFrostPresenceConfig(dir, {})
    expect(fromFile).toEqual({
      enabled: true,
      apiUrl: 'https://file.example.com',
      clientSecret: 'file-secret',
      heartbeatIntervalMs: 30_000,
    })

    const fromEnv = await loadFrostPresenceConfig(dir, {
      FROST_VERIFY_API_URL: 'https://env.example.com/',
      FROST_CLIENT_SIGNING_KEY: 'env-secret',
      FROST_HEARTBEAT_INTERVAL_MS: '60000',
    })
    expect(fromEnv).toEqual({
      enabled: true,
      apiUrl: 'https://env.example.com',
      clientSecret: 'env-secret',
      heartbeatIntervalMs: 60_000,
    })

    const emptyDir = await mkdtemp(join(tmpdir(), 'frost-presence-default-'))
    tempDirs.push(emptyDir)
    const fromDefaults = await loadFrostPresenceConfig(emptyDir, {})
    expect(fromDefaults.enabled).toBe(true)
    expect(fromDefaults.apiUrl).toBe('https://frost-collab.vercel.app')
    expect(fromDefaults.clientSecret).toBe('')
  })

  it('sends signed heartbeat on start, renews periodically, and deletes on exit', async () => {
    vi.useFakeTimers()
    const calls: Array<{ url: string; method: string; headers: Record<string, string>; body: string }> = []
    const fetchFn = vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({
        url,
        method: init?.method || 'GET',
        headers: (init?.headers || {}) as Record<string, string>,
        body: String(init?.body || ''),
      })
      return new Response(JSON.stringify({ ok: true }), { status: 200 })
    })

    const tracker = createFrostPresenceTracker({
      appVersion: '0.76.0',
      fetchFn,
      getConfig: async () => ({
        enabled: true,
        apiUrl: 'https://verify.example.com',
        clientSecret: 'super-secret',
        heartbeatIntervalMs: 10_000,
      }),
      logger: { log: vi.fn(), warn: vi.fn() },
      nowFn: () => 1_700_000_000_000,
      nonceFn: () => 'nonce-1',
    })

    await tracker.onStart({
      launchId: 'launch-1',
      side: 'client',
      minecraft: '26.3',
      user: {
        selectedProfile: 'p1',
        profiles: { p1: { id: 'p1', name: 'AaravFrost' } as any },
      } as any,
    })

    expect(calls).toHaveLength(1)
    expect(calls[0].method).toBe('POST')
    expect(calls[0].url).toBe('https://verify.example.com/api/heartbeat')
    const expectedSig = signFrostPayload(calls[0].body, 'super-secret', '1700000000000', 'nonce-1')
    expect(calls[0].headers['x-frost-signature']).toBe(expectedSig)
    expect(tracker.activeCount).toBe(1)

    await vi.advanceTimersByTimeAsync(10_000)
    expect(calls).toHaveLength(2)
    expect(calls[1].method).toBe('POST')

    await tracker.onExit('launch-1')
    expect(calls).toHaveLength(3)
    expect(calls[2].method).toBe('DELETE')
    expect(tracker.activeCount).toBe(0)
  })

  it('skips server launches and gracefully handles fetch errors', async () => {
    const warn = vi.fn()
    const fetchFn = vi.fn(async () => {
      throw new Error('network down')
    })
    const tracker = createFrostPresenceTracker({
      appVersion: '0.76.0',
      fetchFn,
      getConfig: async () => ({
        enabled: true,
        apiUrl: 'https://verify.example.com',
        clientSecret: 'secret',
        heartbeatIntervalMs: 45_000,
      }),
      logger: { log: vi.fn(), warn },
    })

    await tracker.onStart({
      launchId: 'srv-1',
      side: 'server',
      user: { username: 'Admin', selectedProfile: '', profiles: {} } as any,
    })
    expect(fetchFn).not.toHaveBeenCalled()

    await tracker.onStart({
      launchId: 'cli-1',
      side: 'client',
      user: { username: 'Player1', selectedProfile: '', profiles: {} } as any,
    })
    expect(fetchFn).toHaveBeenCalledTimes(1)
    expect(warn).toHaveBeenCalledTimes(1)
    await tracker.dispose()
  })
})
