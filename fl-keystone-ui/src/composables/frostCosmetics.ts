import { getApps } from 'firebase/app'
import type { Firestore } from 'firebase/firestore'
import { computed, readonly, ref, watch } from 'vue'
import { getFrostFirestoreDb, useFrostAuth } from './frostAuth'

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
 * localhost, or relative paths) into portable data URLs so remote players can fetch them from Firestore.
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

function loadFirestore() {
  return import('firebase/firestore')
}

async function getFrostFirestore(): Promise<Firestore | undefined> {
  if (getApps().length === 0) return undefined
  return getFrostFirestoreDb()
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
    const db = await getFrostFirestore()
    if (!db) {
      syncStatus.value = 'offline'
      return
    }
    syncStatus.value = 'syncing'
    syncError.value = ''
    try {
      const { collection, getDocs, limit, orderBy, query } = await loadFirestore()
      const skinsSnap = await getDocs(query(collection(db, 'communitySkins'), orderBy('createdAt', 'desc'), limit(50)))
      sharedSkins.value = skinsSnap.docs.map((d) => d.data() as SavedSkinItem)
      syncStatus.value = 'synced'
    } catch (e) {
      syncStatus.value = 'offline'
      syncError.value = e instanceof Error ? e.message : 'Could not load shared wardrobe from Firebase.'
    }
  }

  async function loadUserWardrobe(uid: string) {
    const db = await getFrostFirestore()
    if (!db) return
    try {
      const { collection, doc, getDoc, getDocs, limit, orderBy, query } = await loadFirestore()
      const [wardrobeSnap, capesSnap] = await Promise.all([
        getDoc(doc(db, 'users', uid, 'wardrobe', 'data')),
        getDocs(query(collection(db, 'users', uid, 'customCapes'), orderBy('createdAt', 'desc'), limit(50))),
      ])
      userRemoteCapes.value = capesSnap.docs
        .map((d) => d.data() as SavedCapeItem)
        .filter((c) => Boolean(c && c.id && c.url && !c.builtIn))
      if (wardrobeSnap.exists()) {
        const data = wardrobeSnap.data() as Partial<WardrobeState>
        const remote: WardrobeState = {
          equippedCapeId: typeof data.equippedCapeId === 'string' ? data.equippedCapeId : undefined,
          equippedSkinId: typeof data.equippedSkinId === 'string' ? data.equippedSkinId : undefined,
        }
        wardrobe.value = remote
        writeCachedWardrobe(remote)
      }
    } catch (e) {
      syncError.value = e instanceof Error ? e.message : 'Could not load equipped items from Firebase.'
    }
  }

  async function persistWardrobe(next: WardrobeState) {
    wardrobe.value = next
    writeCachedWardrobe(next)
    const uid = frostUser.value?.uid
    if (!uid) return
    const db = await getFrostFirestore()
    if (!db) {
      syncStatus.value = 'offline'
      return
    }
    syncStatus.value = 'syncing'
    syncError.value = ''
    try {
      const { doc, setDoc } = await loadFirestore()
      await setDoc(
        doc(db, 'users', uid, 'wardrobe', 'data'),
        {
          equippedCapeId: next.equippedCapeId ?? null,
          equippedSkinId: next.equippedSkinId ?? null,
          updatedAt: Date.now(),
        },
        { merge: true },
      )
      syncStatus.value = 'synced'
    } catch (e) {
      syncStatus.value = 'offline'
      syncError.value = e instanceof Error ? e.message : 'Failed to save to Firebase.'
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
    }
    const db = await getFrostFirestore()
    if (db && uid) {
      syncStatus.value = 'syncing'
      syncError.value = ''
      try {
        const { doc, setDoc } = await loadFirestore()
        await setDoc(doc(db, 'users', uid, 'customCapes', id), item)
        syncStatus.value = 'synced'
      } catch (e) {
        syncStatus.value = 'offline'
        syncError.value = e instanceof Error ? e.message : 'Failed to upload cape to Firebase.'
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
    const db = await getFrostFirestore()
    if (db && uid) {
      syncStatus.value = 'syncing'
      syncError.value = ''
      try {
        const { deleteDoc, doc } = await loadFirestore()
        await deleteDoc(doc(db, 'users', uid, 'customCapes', capeId))
        syncStatus.value = 'synced'
      } catch (e) {
        syncStatus.value = 'idle'
        syncError.value = e instanceof Error ? e.message : 'Failed to remove cape from Firebase.'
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
    const db = await getFrostFirestore()
    if (db && frostUser.value?.uid) {
      syncStatus.value = 'syncing'
      syncError.value = ''
      try {
        const { doc, setDoc } = await loadFirestore()
        await setDoc(doc(db, 'communitySkins', id), entry)
        syncStatus.value = 'synced'
      } catch (e) {
        syncStatus.value = 'offline'
        syncError.value = e instanceof Error ? e.message : 'Failed to save skin to Firebase.'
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
    if (!cleanName) return
    const db = await getFrostFirestore()
    if (!db || !frostUser.value?.uid) return
    try {
      const { doc, setDoc } = await loadFirestore()
      const [portableSkin, portableCape] = await Promise.all([
        toPortableSkinUrl(skinUrl),
        toPortableSkinUrl(capeUrlOverride ?? activeCapeUrl.value),
      ])
      await setDoc(
        doc(db, 'playerCosmetics', cleanName.toLowerCase()),
        {
          username: cleanName,
          skinUrl: portableSkin || null,
          slim,
          capeUrl: portableCape || null,
          updatedAt: Date.now(),
        },
        { merge: true },
      )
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
