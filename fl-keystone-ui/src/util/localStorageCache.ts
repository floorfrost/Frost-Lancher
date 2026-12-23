import { SWRVCache } from 'swrv'
import { ICacheItem } from 'swrv/dist/cache'

interface CacheEntry {
  data: any
  createdAt: number
  expiresAt: number | null
}

const MAX_LOCAL_STORAGE_ENTRY_CHARS = 128 * 1024
const MAX_MEMORY_CACHE_ENTRIES = 24

function isCacheItemExpired(entry: Partial<ICacheItem<any>> & { createdAt?: number; expiresAt?: number | null }, defaultTtl: number, now: number): boolean {
  if (typeof entry.expiresAt === 'number' && entry.expiresAt < now) return true
  if (typeof entry.createdAt === 'number' && entry.createdAt + defaultTtl < now) return true
  return false
}

export class LocalStroageCache extends SWRVCache<any> {
  #callbackId: number | undefined
  #lastTTLCheck: number | undefined
  #memoryCache = new Map<string, ICacheItem<any>>()

  private touchMemoryEntry(fullKey: string, item: ICacheItem<any>) {
    if (this.#memoryCache.has(fullKey)) {
      this.#memoryCache.delete(fullKey)
    }
    this.#memoryCache.set(fullKey, item)
    while (this.#memoryCache.size > MAX_MEMORY_CACHE_ENTRIES) {
      const oldestKey = this.#memoryCache.keys().next().value
      if (oldestKey === undefined) break
      this.#memoryCache.delete(oldestKey)
    }
  }

  constructor(private prefix: string, protected ttl = 24 * 60 * 60 * 1000 * 7 /* 7days */) {
    super()
  }

  checkTTL() {
    if (this.#callbackId) { return }
    if (this.#lastTTLCheck && Date.now() - this.#lastTTLCheck < (1000 * 60 * 5) /* 5mins */) { return }
    // iterate all items in localStorage and find the cache entry and check if the entry is expired
    this.#callbackId = requestIdleCallback(() => {
      const now = Date.now()
      const expired = [] as string[]
      for (const [key, item] of this.#memoryCache.entries()) {
        if (isCacheItemExpired(item, this.ttl, now)) {
          this.#memoryCache.delete(key)
        }
      }
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i)
        if (key && key.startsWith(this.prefix)) {
          const cached = localStorage.getItem(key)
          if (cached) {
            if (cached.length > MAX_LOCAL_STORAGE_ENTRY_CHARS) {
              expired.push(key)
              continue
            }
            try {
              const entry = JSON.parse(cached)
              if (isCacheItemExpired(entry, this.ttl, now)) {
                expired.push(key)
              }
            } catch {
              expired.push(key)
            }
          }
        }
      }
      for (const key of expired) {
        localStorage.removeItem(key)
      }
      console.debug(`[LocalStorageCache] Cleaned ${expired.length} expired cache.`)
      this.#callbackId = undefined
      this.#lastTTLCheck = now
    })
  }

  get(k: string): ICacheItem<any> {
    this.checkTTL()
    const _key = this.serializeKey(k)
    const fullKey = this.prefix + _key
    const memEntry = this.#memoryCache.get(fullKey)
    if (memEntry) {
      if (isCacheItemExpired(memEntry, this.ttl, Date.now())) {
        this.#memoryCache.delete(fullKey)
      } else {
        this.touchMemoryEntry(fullKey, memEntry)
        return memEntry
      }
    }
    const cached = localStorage.getItem(fullKey)
    if (cached) {
      try {
        const entry = JSON.parse(cached)
        if (isCacheItemExpired(entry, this.ttl, Date.now())) {
          localStorage.removeItem(fullKey)
          return undefined as any
        }
        return entry
      } catch {
        localStorage.removeItem(fullKey)
      }
    }
    return undefined as any
  }

  set(k: string, v: any, ttl: number): void {
    this.checkTTL()
    const _key = this.serializeKey(k)
    const fullKey = this.prefix + _key
    const timeToLive = ttl || this.ttl
    const now = Date.now()
    const item = {
      data: v,
      createdAt: now,
      expiresAt: timeToLive ? now + timeToLive : null,
    }
    const serialized = JSON.stringify(item)
    if (serialized.length > MAX_LOCAL_STORAGE_ENTRY_CHARS) {
      this.touchMemoryEntry(fullKey, item as any)
      localStorage.removeItem(fullKey)
      return
    }
    this.#memoryCache.delete(fullKey)
    try {
      localStorage.setItem(fullKey, serialized)
    } catch {
      this.touchMemoryEntry(fullKey, item as any)
    }
  }

  delete(serializedKey: string): void {
    this.checkTTL()
    const fullKey = this.prefix + serializedKey
    this.#memoryCache.delete(fullKey)
    localStorage.removeItem(fullKey)
  }
}
