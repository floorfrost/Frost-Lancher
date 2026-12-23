import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { LocalStroageCache } from './localStorageCache'

function createMemoryStorage() {
  const store = new Map<string, string>()
  return {
    get length() {
      return store.size
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null
    },
    setItem(key: string, value: string) {
      store.set(key, value)
    },
    removeItem(key: string) {
      store.delete(key)
    },
    clear() {
      store.clear()
    },
  }
}

describe('LocalStroageCache', () => {
  const originalLocalStorage = globalThis.localStorage
  const originalRequestIdleCallback = globalThis.requestIdleCallback

  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage())
    vi.stubGlobal('requestIdleCallback', (cb: IdleRequestCallback) => {
      cb({ didTimeout: false, timeRemaining: () => 50 })
      return 1
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    if (originalLocalStorage !== undefined) {
      globalThis.localStorage = originalLocalStorage
    }
    if (originalRequestIdleCallback !== undefined) {
      globalThis.requestIdleCallback = originalRequestIdleCallback
    }
  })

  test('persists compact entries in localStorage and retrieves them', () => {
    const cache = new LocalStroageCache('test:')
    cache.set('small', { hello: 'world' }, 60_000)

    const raw = localStorage.getItem('test:small')
    expect(raw).toBeTruthy()
    expect(cache.get('small')?.data).toEqual({ hello: 'world' })
  })

  test('keeps oversized entries (>128 KB) out of localStorage in bounded in-memory LRU', () => {
    const cache = new LocalStroageCache('test:')
    const big = 'x'.repeat(140 * 1024)
    cache.set('huge', big, 60_000)

    expect(localStorage.getItem('test:huge')).toBeNull()
    expect(cache.get('huge')?.data).toBe(big)

    for (let i = 0; i < 25; i++) {
      cache.set(`huge-${i}`, big, 60_000)
    }
    // Evicted oldest oversized item after 24-entry cap
    expect(cache.get('huge')).toBeUndefined()
    expect(cache.get('huge-24')?.data).toBe(big)
  })

  test('prunes oversized and expired pre-existing entries on checkTTL without dropping valid no-ttl entries', () => {
    const now = Date.now()
    localStorage.setItem(
      'modrinth:oversized',
      JSON.stringify({ data: 'y'.repeat(140 * 1024), createdAt: now, expiresAt: now + 60_000 }),
    )
    localStorage.setItem(
      'modrinth:expired',
      JSON.stringify({ data: 'old', createdAt: now - 10_000, expiresAt: now - 1 }),
    )
    localStorage.setItem(
      'modrinth:valid',
      JSON.stringify({ data: 'fresh', createdAt: now, expiresAt: null }),
    )

    const cache = new LocalStroageCache('modrinth:')
    expect(cache.get('valid')?.data).toBe('fresh')
    expect(localStorage.getItem('modrinth:oversized')).toBeNull()
    expect(localStorage.getItem('modrinth:expired')).toBeNull()
    expect(localStorage.getItem('modrinth:valid')).toBeTruthy()
  })
})
