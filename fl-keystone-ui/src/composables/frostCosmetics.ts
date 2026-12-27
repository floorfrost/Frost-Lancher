import { computed, readonly, ref, watch } from 'vue'
import { useFrostAuth } from './frostAuth'
import { cfApiJson } from './frostCloudflare'

export interface SavedCapeItem {
  id: string
  name: string
  url: string
  animated?: boolean
  builtIn?: boolean
  accent?: string
  secondary?: string
  uploadedBy?: string
  uploadedByUid?: string
  createdAt?: number
}

export interface SavedSkinItem {
  id: string
  name: string
  url: string
  slim: boolean
  uploadedBy?: string
  uploadedByUid?: string
  createdAt: number
}

export interface WardrobeState {
  equippedCapeId?: string
  equippedSkinId?: string
}

export type CosmeticSyncStatus = 'idle' | 'syncing' | 'synced' | 'offline'

export const FROST_WARDROBE_STORAGE_KEY = 'frost_wardrobe_v3'
export const FROST_CUSTOM_CAPES_STORAGE_KEY = 'frost_custom_capes_v2'

export const BUILTIN_CAPES: SavedCapeItem[] = []

export function isAnimatedCapeUrl(url: string | undefined): boolean {
  if (!url) return false
  return url.startsWith('data:image/gif') || /\.gif(\?|$)/i.test(url)
}

/**
 * Returns the texture URL for a saved cape item.
 */
export function getBuiltInCapeTextureUrl(item: SavedCapeItem): string | undefined {
  return item.url || undefined
}

export function toggleCapeSelection(currentCapeId: string | undefined, capeId: string): string | undefined {
  return currentCapeId === capeId ? undefined : capeId
}

/**
 * Converts local launcher media/asset URLs (http://launcher/..., http://xmcl.runtime/...,
 * localhost, or relative paths) into portable data URLs so remote players can fetch them from Cloudflare.
 */
export async function toPortableSkinUrl(url: string | undefined): Promise<string | undefined> {
  if (!url) return undefined
  if (url.startsWith('data:image/')) return url
  const isLocalAsset =
    url.startsWith('http://launcher/') ||
    url.startsWith('http://xmcl.runtime/') ||
    url.startsWith('http://localhost:') ||
    url.startsWith('http://127.0.0.1:') ||
    url.startsWith('/')
  if (isLocalAsset) {
    try {
      const res = await fetch(url)
      if (!res.ok) return undefined
      const blob = await res.blob()
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(blob)
      })
    } catch {
      return undefined
    }
  }
  return url
}

function readCachedWardrobe(): WardrobeState {
  if (typeof window === 'undefined') return {}
  try {
    const raw = window.localStorage.getItem(FROST_WARDROBE_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Partial<WardrobeState>
    return {
      equippedCapeId: typeof parsed.equippedCapeId === 'string' ? parsed.equippedCapeId : undefined,
      equippedSkinId: typeof parsed.equippedSkinId === 'string' ? parsed.equippedSkinId : undefined,
    }
  } catch {
    return {}
  }
}

function writeCachedWardrobe(value: WardrobeState) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(FROST_WARDROBE_STORAGE_KEY, JSON.stringify(value))
}

function readCachedCustomCapes(): SavedCapeItem[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(FROST_CUSTOM_CAPES_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((c): c is SavedCapeItem => Boolean(c && typeof c.id === 'string' && typeof c.url === 'string' && c.url && !c.builtIn))
  } catch {
    return []
  }
}

function writeCachedCustomCapes(items: SavedCapeItem[]) {
  if (typeof window === 'undefined') return
  window.localStorage.setItem(FROST_CUSTOM_CAPES_STORAGE_KEY, JSON.stringify(items))
}

const wardrobe = ref<WardrobeState>(readCachedWardrobe())
const localCapes = ref<SavedCapeItem[]>(readCachedCustomCapes())
const userRemoteCapes = ref<SavedCapeItem[]>([])
const sharedSkins = ref<SavedSkinItem[]>([])
const syncStatus = ref<CosmeticSyncStatus>('idle')
const syncError = ref('')
let watcherInitialized = false

export function useFrostCosmetics() {
  const { frostUser } = useFrostAuth()

  async function refreshSharedCatalog() {
    syncStatus.value = 'syncing'
    syncError.value = ''
    try {
      const res = await cfApiJson<{ skins?: SavedSkinItem[] }>('/api/community-skins', { auth: false })
      sharedSkins.value = Array.isArray(res.skins) ? res.skins : []
      syncStatus.value = 'synced'
    } catch (e) {
      syncStatus.value = 'offline'
      syncError.value = e instanceof Error ? e.message : 'Could not load shared wardrobe from Cloudflare.'
    }
  }

  async function loadUserWardrobe(uid: string) {
    if (!uid) return
    try {
      const res = await cfApiJson<{
        wardrobe?: WardrobeState
        customCapes?: SavedCapeItem[]
      }>('/api/wardrobe')
      if (Array.isArray(res.customCapes)) {
        userRemoteCapes.value = res.customCapes.filter((c) => Boolean(c && c.id && c.url && !c.builtIn))
      }
      if (res.wardrobe && (res.wardrobe.equippedCapeId || res.wardrobe.equippedSkinId)) {
        const remote: WardrobeState = {
          equippedCapeId: typeof res.wardrobe.equippedCapeId === 'string' ? res.wardrobe.equippedCapeId : undefined,
          equippedSkinId: typeof res.wardrobe.equippedSkinId === 'string' ? res.wardrobe.equippedSkinId : undefined,
        }
        wardrobe.value = remote
        writeCachedWardrobe(remote)
      }
    } catch (e) {
      syncError.value = e instanceof Error ? e.message : 'Could not load equipped items from Cloudflare.'
    }
  }

  async function persistWardrobe(next: WardrobeState) {
    wardrobe.value = next
    writeCachedWardrobe(next)
    const uid = frostUser.value?.uid
    if (!uid) return
    syncStatus.value = 'syncing'
    syncError.value = ''
    try {
      await cfApiJson('/api/wardrobe', {
        method: 'PUT',
        body: {
          equippedCapeId: next.equippedCapeId ?? null,
          equippedSkinId: next.equippedSkinId ?? null,
        },
      })
      syncStatus.value = 'synced'
    } catch (e) {
      syncStatus.value = 'offline'
      syncError.value = e instanceof Error ? e.message : 'Failed to save wardrobe to Cloudflare.'
    }
  }

  if (!watcherInitialized) {
    watcherInitialized = true
    watch(
      frostUser,
      (user) => {
        if (user?.uid) {
          void Promise.all([refreshSharedCatalog(), loadUserWardrobe(user.uid)])
        } else {
          userRemoteCapes.value = []
          syncStatus.value = 'idle'
        }
      },
      { immediate: true },
    )
  }

  const allCapes = computed<SavedCapeItem[]>(() => {
    const merged = new Map<string, SavedCapeItem>()
    for (const c of userRemoteCapes.value) {
      if (!c.builtIn && c.url) merged.set(c.id, c)
    }
    for (const c of localCapes.value) {
      if (!c.builtIn && c.url && !merged.has(c.id)) merged.set(c.id, c)
    }
    return [...merged.values()]
  })

  const activeCapeUrl = computed(() => {
    const id = wardrobe.value.equippedCapeId
    if (!id) return undefined
    const item = allCapes.value.find((c) => c.id === id)
    if (!item) return undefined
    return getBuiltInCapeTextureUrl(item)
  })

  async function toggleCape(capeId: string) {
    const nextId = toggleCapeSelection(wardrobe.value.equippedCapeId, capeId)
    await persistWardrobe({
      ...wardrobe.value,
      equippedCapeId: nextId,
    })
  }

  async function clearEquippedCape() {
    if (!wardrobe.value.equippedCapeId) return
    await persistWardrobe({
      ...wardrobe.value,
      equippedCapeId: undefined,
    })
  }

  async function addCustomCape(name: string, dataUrl: string, equipNow = true) {
    const uid = frostUser.value?.uid
    const id = `cape-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const item: SavedCapeItem = {
      id,
      name: name.trim() || 'Custom Cape',
      url: dataUrl,
      animated: isAnimatedCapeUrl(dataUrl),
      builtIn: false,
      uploadedBy: frostUser.value?.displayName || frostUser.value?.email || 'Player',
      uploadedByUid: uid,
      createdAt: Date.now(),
    }
    localCapes.value = [item, ...localCapes.value]
    writeCachedCustomCapes(localCapes.value)
    if (uid) {
      userRemoteCapes.value = [item, ...userRemoteCapes.value]
      syncStatus.value = 'syncing'
      syncError.value = ''
      try {
        await cfApiJson('/api/capes', {
          method: 'POST',
          body: item,
        })
        syncStatus.value = 'synced'
      } catch (e) {
        syncStatus.value = 'offline'
        syncError.value = e instanceof Error ? e.message : 'Failed to upload cape to Cloudflare.'
      }
    }
    if (equipNow) {
      await persistWardrobe({
        ...wardrobe.value,
        equippedCapeId: id,
      })
    }
  }

  async function removeCustomCape(capeId: string) {
    const uid = frostUser.value?.uid
    if (uid) {
      syncStatus.value = 'syncing'
      syncError.value = ''
      try {
        await cfApiJson(`/api/capes/${encodeURIComponent(capeId)}`, {
          method: 'DELETE',
        })
        syncStatus.value = 'synced'
      } catch (e) {
        syncStatus.value = 'idle'
        syncError.value = e instanceof Error ? e.message : 'Failed to remove cape from Cloudflare.'
        return
      }
    }
    userRemoteCapes.value = userRemoteCapes.value.filter((c) => c.id !== capeId)
    localCapes.value = localCapes.value.filter((c) => c.id !== capeId)
    writeCachedCustomCapes(localCapes.value)
    if (wardrobe.value.equippedCapeId === capeId) {
      await persistWardrobe({
        ...wardrobe.value,
        equippedCapeId: undefined,
      })
    }
  }

  async function saveSkinToServer(skin: Omit<SavedSkinItem, 'createdAt' | 'uploadedBy'>, equipped = false) {
    const id = skin.id || `skin-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    const portableUrl = (await toPortableSkinUrl(skin.url)) || skin.url
    const entry: SavedSkinItem = {
      id,
      name: skin.name.trim() || 'Custom Skin',
      url: portableUrl,
      slim: skin.slim,
      uploadedBy: frostUser.value?.displayName || frostUser.value?.email || 'Player',
      uploadedByUid: frostUser.value?.uid,
      createdAt: Date.now(),
    }
    sharedSkins.value = [entry, ...sharedSkins.value.filter((s) => s.id !== id)]
    if (frostUser.value?.uid) {
      syncStatus.value = 'syncing'
      syncError.value = ''
      try {
        await cfApiJson('/api/community-skins', {
          method: 'POST',
          body: entry,
        })
        syncStatus.value = 'synced'
      } catch (e) {
        syncStatus.value = 'offline'
        syncError.value = e instanceof Error ? e.message : 'Failed to save skin to Cloudflare.'
      }
    }
    if (equipped) {
      await persistWardrobe({
        ...wardrobe.value,
        equippedSkinId: id,
      })
    }
  }

  async function publishPlayerCosmetics(username: string, skinUrl?: string, slim = false, capeUrlOverride?: string) {
    const cleanName = username.trim()
    if (!cleanName || !frostUser.value?.uid) return
    try {
      const [portableSkin, portableCape] = await Promise.all([
        toPortableSkinUrl(skinUrl),
        toPortableSkinUrl(capeUrlOverride ?? activeCapeUrl.value),
      ])
      await cfApiJson(`/api/player-cosmetics/${encodeURIComponent(cleanName.toLowerCase())}`, {
        method: 'PUT',
        body: {
          username: cleanName,
          skinUrl: portableSkin || null,
          slim,
          capeUrl: portableCape || null,
        },
      })
    } catch (e) {
      syncError.value = e instanceof Error ? e.message : 'Failed to publish player cosmetics.'
    }
  }

  return {
    wardrobe: readonly(wardrobe),
    allCapes,
    sharedSkins: readonly(sharedSkins),
    activeCapeUrl,
    syncStatus: readonly(syncStatus),
    syncError: readonly(syncError),
    refreshSharedCatalog,
    toggleCape,
    clearEquippedCape,
    addCustomCape,
    removeCustomCape,
    saveSkinToServer,
    publishPlayerCosmetics,
  }
}
