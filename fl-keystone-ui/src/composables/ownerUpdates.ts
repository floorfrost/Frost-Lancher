import { getApps } from 'firebase/app'
import {
  get as dbGet,
  ref as dbRef,
  remove as dbRemove,
  set as dbSet,
} from 'firebase/database'
import type { Unsubscribe as FirestoreUnsubscribe } from 'firebase/firestore'
import { computed, readonly, ref, watch } from 'vue'
import type { DialogKey } from './dialog'
import {
  acquireFrostRealtimeDb,
  getFrostFirestoreDb,
  isFrostAdminEmail,
  releaseFrostRealtimeDb,
  useFrostAuth,
} from './frostAuth'
import {
  FROST_FIRESTORE_WRITE_TIMEOUT_MS,
  isPermissionDeniedError,
  resolveFirestoreActionError,
  withFirestoreTimeout,
} from './frostFirestoreSync'

export const ShareOwnerUpdateDialogKey: DialogKey<void> = 'share-owner-update'

export interface FrostOwnerUpdate {
  id: string
  title: string
  description: string
  imageUrl?: string
  authorName: string
  authorEmail: string
  authorUid: string
  createdAt: number
  expiresAt: number
}

export interface PublishOwnerUpdateInput {
  title: string
  description: string
  imageUrl?: string
}

export const OWNER_UPDATES_RTDB_LATEST_PATH = 'ownerUpdates/latest'
export const OWNER_UPDATES_RTDB_HISTORY_PATH = 'ownerUpdates/history'
export const OWNER_UPDATES_FIRESTORE_COLLECTION = 'ownerUpdates'
export const OWNER_UPDATES_FIRESTORE_LATEST_DOC = 'latest'
export const OWNER_UPDATES_FIRESTORE_PARTNER_SERVERS_DOC = 'partnerServers'
export const OWNER_UPDATE_SEEN_STORAGE_PREFIX = 'frost_owner_update_seen_v1'
export const OWNER_UPDATE_TTL_MS = 7 * 24 * 60 * 60 * 1000
export const MAX_OWNER_UPDATE_IMAGE_CHARS = 900_000

const ALLOWED_IMAGE_URL_RE = /^(https?:\/\/|data:image\/(?:png|jpe?g|webp|gif|bmp|avif);base64,)/i

/** Validate that an owner update image URL uses HTTP(S) or an inline raster image data URL. */
export function isValidOwnerUpdateImageUrl(url: string | undefined): boolean {
  const trimmed = url?.trim()
  if (!trimmed) return true
  if (trimmed.length > MAX_OWNER_UPDATE_IMAGE_CHARS) return false
  return ALLOWED_IMAGE_URL_RE.test(trimmed)
}

/** Normalize raw Firebase data into a validated `FrostOwnerUpdate`, or return undefined if incomplete. */
export function normalizeOwnerUpdate(raw: unknown, fallbackId = ''): FrostOwnerUpdate | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const record = raw as Record<string, unknown>
  const title = typeof record.title === 'string' ? record.title.trim() : ''
  const description = typeof record.description === 'string' ? record.description.trim() : ''
  if (!title || !description) return undefined

  const createdAt = typeof record.createdAt === 'number' && Number.isFinite(record.createdAt)
    ? record.createdAt
    : 0
  const expiresAt = typeof record.expiresAt === 'number' && Number.isFinite(record.expiresAt)
    ? record.expiresAt
    : (createdAt > 0 ? createdAt + OWNER_UPDATE_TTL_MS : 0)
  const id = (typeof record.id === 'string' ? record.id.trim() : '') || fallbackId || (createdAt ? `update-${createdAt}` : '')
  if (!id) return undefined

  const rawImage = typeof record.imageUrl === 'string' ? record.imageUrl.trim() : ''
  const imageUrl = rawImage && isValidOwnerUpdateImageUrl(rawImage) ? rawImage : undefined
  const authorName = typeof record.authorName === 'string' && record.authorName.trim()
    ? record.authorName.trim()
    : 'Floor Frost'
  const authorEmail = typeof record.authorEmail === 'string' ? record.authorEmail.trim() : ''
  const authorUid = typeof record.authorUid === 'string' ? record.authorUid.trim() : ''

  return {
    id,
    title,
    description,
    ...(imageUrl ? { imageUrl } : {}),
    authorName,
    authorEmail,
    authorUid,
    createdAt,
    expiresAt,
  }
}

/** Check whether an owner update has passed its 7-day validity window. */
export function isOwnerUpdateExpired(
  update: FrostOwnerUpdate | undefined,
  now = Date.now(),
): boolean {
  if (!update) return false
  const expiresAt = update.expiresAt > 0
    ? update.expiresAt
    : (update.createdAt > 0 ? update.createdAt + OWNER_UPDATE_TTL_MS : 0)
  if (!expiresAt) return false
  return now >= expiresAt
}

export function getOwnerUpdateSeenStorageKey(uid?: string): string {
  return `${OWNER_UPDATE_SEEN_STORAGE_PREFIX}:${uid?.trim() || 'guest'}`
}

export function readSeenOwnerUpdateId(
  uid?: string,
  storage: Pick<Storage, 'getItem'> | undefined = typeof window !== 'undefined' ? window.localStorage : undefined,
): string | null {
  if (!storage) return null
  try {
    return storage.getItem(getOwnerUpdateSeenStorageKey(uid))
  } catch {
    return null
  }
}

export function writeSeenOwnerUpdateId(
  updateId: string,
  uid?: string,
  storage: Pick<Storage, 'setItem'> | undefined = typeof window !== 'undefined' ? window.localStorage : undefined,
): void {
  if (!storage || !updateId) return
  try {
    storage.setItem(getOwnerUpdateSeenStorageKey(uid), updateId)
  } catch {
    // Ignore storage quota errors
  }
}

/** Decide whether the latest owner update popup should be shown to the current user. */
export function shouldShowOwnerUpdatePopup(
  update: FrostOwnerUpdate | undefined,
  seenUpdateId: string | null,
  now = Date.now(),
): boolean {
  if (!update) return false
  if (isOwnerUpdateExpired(update, now)) return false
  return update.id !== seenUpdateId
}

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '')
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read image file.'))
    reader.readAsDataURL(file)
  })
}

/**
 * Convert a selected image file into a compact data URL suitable for Firebase RTDB/Firestore.
 * Small images and GIFs are preserved directly when within size limits; larger images are scaled down cleanly.
 */
export async function compressOwnerUpdateImageFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please select a valid image file (PNG, JPG, WebP, or GIF).')
  }
  const rawDataUrl = await readFileAsDataUrl(file)
  if (
    rawDataUrl.length <= 350_000 ||
    file.type === 'image/gif'
  ) {
    if (rawDataUrl.length > MAX_OWNER_UPDATE_IMAGE_CHARS) {
      throw new Error('Image file is too large. Please pick a smaller image or paste an image URL.')
    }
    return rawDataUrl
  }

  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const maxWidth = 1280
      const maxHeight = 720
      const scale = Math.min(1, maxWidth / Math.max(1, img.width), maxHeight / Math.max(1, img.height))
      const width = Math.max(1, Math.round(img.width * scale))
      const height = Math.max(1, Math.round(img.height * scale))
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('Could not process the selected image.'))
        return
      }
      ctx.drawImage(img, 0, 0, width, height)
      const webp = canvas.toDataURL('image/webp', 0.84)
      const result = webp.startsWith('data:image/webp') && webp.length <= MAX_OWNER_UPDATE_IMAGE_CHARS
        ? webp
        : canvas.toDataURL('image/jpeg', 0.82)
      if (result.length > MAX_OWNER_UPDATE_IMAGE_CHARS) {
        reject(new Error('Image is still too large after compression. Please use a smaller image or URL.'))
        return
      }
      resolve(result)
    }
    img.onerror = () => reject(new Error('Failed to load selected image.'))
    img.src = rawDataUrl
  })
}

const latestUpdate = ref<FrostOwnerUpdate | undefined>(undefined)
const seenUpdateId = ref<string | null>(null)
const publishing = ref(false)
const publishError = ref('')

let watcherInitialized = false
let unsubFirestore: FirestoreUnsubscribe | undefined
let subscriptionEpoch = 0
let expiryTimer: ReturnType<typeof setTimeout> | undefined
const cleaningIds = new Set<string>()

function loadFirestore() {
  return import('firebase/firestore')
}

function clearExpiryTimer() {
  if (expiryTimer !== undefined) {
    clearTimeout(expiryTimer)
    expiryTimer = undefined
  }
}

function stopSubscriptions() {
  subscriptionEpoch += 1
  clearExpiryTimer()
  unsubFirestore?.()
  unsubFirestore = undefined
}

async function deleteExpiredOwnerUpdate(expired: FrostOwnerUpdate): Promise<void> {
  if (!expired.id || cleaningIds.has(expired.id)) return
  cleaningIds.add(expired.id)
  try {
    if (latestUpdate.value?.id === expired.id) {
      latestUpdate.value = undefined
    }
    if (getApps().length === 0) return

    try {
      const [db, { deleteDoc, doc, getDoc }] = await Promise.all([getFrostFirestoreDb(), loadFirestore()])
      const latestSnap = await withFirestoreTimeout(
        getDoc(doc(db, OWNER_UPDATES_FIRESTORE_COLLECTION, OWNER_UPDATES_FIRESTORE_LATEST_DOC)),
        FROST_FIRESTORE_WRITE_TIMEOUT_MS,
        'Timed out reading latest owner update.',
      ).catch(() => undefined)
      const latestDocData = latestSnap?.exists() ? normalizeOwnerUpdate(latestSnap.data()) : undefined
      if (!latestDocData || latestDocData.id === expired.id || isOwnerUpdateExpired(latestDocData)) {
        await withFirestoreTimeout(
          deleteDoc(doc(db, OWNER_UPDATES_FIRESTORE_COLLECTION, OWNER_UPDATES_FIRESTORE_LATEST_DOC)),
          FROST_FIRESTORE_WRITE_TIMEOUT_MS,
          'Timed out deleting expired owner update.',
        ).catch(() => {})
      }
      await withFirestoreTimeout(
        deleteDoc(doc(db, OWNER_UPDATES_FIRESTORE_COLLECTION, expired.id)),
        FROST_FIRESTORE_WRITE_TIMEOUT_MS,
        'Timed out deleting expired owner update history.',
      ).catch(() => {})
    } catch {
      // Non-fatal if Firestore unavailable
    }

    if (isFrostAdminEmail(useFrostAuth().frostUser.value?.email)) {
      const consumerId = `owner-update-cleanup:${expired.id}`
      try {
        const rtdb = acquireFrostRealtimeDb(consumerId)
        const currentLatestSnap = await dbGet(dbRef(rtdb, OWNER_UPDATES_RTDB_LATEST_PATH)).catch(() => undefined)
        const currentLatest = normalizeOwnerUpdate(currentLatestSnap?.val())
        if (!currentLatest || currentLatest.id === expired.id || isOwnerUpdateExpired(currentLatest)) {
          await dbRemove(dbRef(rtdb, OWNER_UPDATES_RTDB_LATEST_PATH)).catch(() => {})
        }
        await dbRemove(dbRef(rtdb, `${OWNER_UPDATES_RTDB_HISTORY_PATH}/${expired.id}`)).catch(() => {})
      } catch {
        // Non-fatal if RTDB path is restricted or offline
      } finally {
        releaseFrostRealtimeDb(consumerId)
      }
    }
  } finally {
    cleaningIds.delete(expired.id)
  }
}

async function pruneExpiredOwnerUpdateHistory(): Promise<void> {
  if (getApps().length === 0) return
  try {
    const [db, { collection, deleteDoc, doc, getDocs }] = await Promise.all([getFrostFirestoreDb(), loadFirestore()])
    const snap = await getDocs(collection(db, OWNER_UPDATES_FIRESTORE_COLLECTION)).catch(() => undefined)
    if (!snap) return

    const now = Date.now()
    const deletes: Promise<unknown>[] = []
    for (const entry of snap.docs) {
      if (entry.id === OWNER_UPDATES_FIRESTORE_LATEST_DOC || entry.id === OWNER_UPDATES_FIRESTORE_PARTNER_SERVERS_DOC) continue
      const item = normalizeOwnerUpdate(entry.data(), entry.id)
      if (!item || isOwnerUpdateExpired(item, now)) {
        deletes.push(deleteDoc(doc(db, OWNER_UPDATES_FIRESTORE_COLLECTION, entry.id)).catch(() => {}))
      }
    }
    if (deletes.length > 0) {
      await Promise.all(deletes)
    }
  } catch {
    // Non-fatal if history cleanup is restricted or offline
  }
}

function scheduleExpiryCleanup(update: FrostOwnerUpdate) {
  clearExpiryTimer()
  const now = Date.now()
  if (isOwnerUpdateExpired(update, now)) {
    void deleteExpiredOwnerUpdate(update)
    return
  }
  const expiresAt = update.expiresAt > 0 ? update.expiresAt : update.createdAt + OWNER_UPDATE_TTL_MS
  const remainingMs = Math.max(0, expiresAt - now)
  // 7 days (604,800,000 ms) fits safely inside JS 32-bit signed setTimeout delay.
  expiryTimer = setTimeout(() => {
    if (latestUpdate.value?.id === update.id && isOwnerUpdateExpired(latestUpdate.value)) {
      latestUpdate.value = undefined
      void deleteExpiredOwnerUpdate(update)
    }
  }, remainingMs + 50)
}

function applyIncomingUpdate(candidate: FrostOwnerUpdate | undefined) {
  if (!candidate) return
  if (isOwnerUpdateExpired(candidate)) {
    if (!latestUpdate.value || latestUpdate.value.id === candidate.id || candidate.createdAt >= latestUpdate.value.createdAt) {
      latestUpdate.value = undefined
      clearExpiryTimer()
    }
    void deleteExpiredOwnerUpdate(candidate)
    return
  }
  if (
    latestUpdate.value?.id === candidate.id &&
    latestUpdate.value?.createdAt === candidate.createdAt
  ) {
    scheduleExpiryCleanup(candidate)
    return
  }
  if (!latestUpdate.value || candidate.createdAt >= latestUpdate.value.createdAt) {
    latestUpdate.value = candidate
    scheduleExpiryCleanup(candidate)
  }
}

// Shared timeout and permission helpers imported from ./frostFirestoreSync.

export function useOwnerUpdates() {
  const { frostUser, isAdmin } = useFrostAuth()

  if (!watcherInitialized) {
    watcherInitialized = true
    watch(
      frostUser,
      (user) => {
        stopSubscriptions()
        publishError.value = ''
        if (!user?.uid) {
          latestUpdate.value = undefined
          seenUpdateId.value = null
          return
        }

        seenUpdateId.value = readSeenOwnerUpdateId(user.uid)

        if (getApps().length === 0) return

        if (isFrostAdminEmail(user.email)) {
          void pruneExpiredOwnerUpdateHistory()
        }

        const epoch = subscriptionEpoch
        void Promise.all([getFrostFirestoreDb(), loadFirestore()])
          .then(([db, { doc, onSnapshot }]) => {
            if (epoch !== subscriptionEpoch) return
            unsubFirestore = onSnapshot(
              doc(db, OWNER_UPDATES_FIRESTORE_COLLECTION, OWNER_UPDATES_FIRESTORE_LATEST_DOC),
              (snap) => {
                if (!snap.exists()) return
                applyIncomingUpdate(normalizeOwnerUpdate(snap.data()))
              },
              () => {
                // Non-fatal if Firestore collection is restricted or offline
              },
            )
          })
          .catch(() => {
            // Non-fatal if Firestore unavailable
          })
      },
      { immediate: true },
    )
  }

  const activePopupUpdate = computed(() =>
    frostUser.value &&
    !publishing.value &&
    shouldShowOwnerUpdatePopup(latestUpdate.value, seenUpdateId.value)
      ? latestUpdate.value
      : undefined,
  )

  const popupVisible = computed({
    get: () => Boolean(activePopupUpdate.value),
    set: (next: boolean) => {
      if (!next) {
        dismissPopup()
      }
    },
  })

  function dismissPopup() {
    const current = latestUpdate.value
    const uid = frostUser.value?.uid
    if (!current || !uid) return
    seenUpdateId.value = current.id
    writeSeenOwnerUpdateId(current.id, uid)
  }

  async function publishUpdate(input: PublishOwnerUpdateInput): Promise<FrostOwnerUpdate> {
    const user = frostUser.value
    if (!user?.uid || !isFrostAdminEmail(user.email)) {
      const err = new Error('Only the Frost Launcher admin (floorfrost@gmail.com) can share updates.')
      publishError.value = err.message
      throw err
    }

    const title = input.title.trim()
    const description = input.description.trim()
    const imageUrl = input.imageUrl?.trim() || undefined

    if (!title) {
      const err = new Error('Please enter an update title.')
      publishError.value = err.message
      throw err
    }
    if (!description) {
      const err = new Error('Please enter an update description.')
      publishError.value = err.message
      throw err
    }
    if (imageUrl && !isValidOwnerUpdateImageUrl(imageUrl)) {
      const err = new Error('Please enter a valid http(s) image URL or upload an image file under 900 KB.')
      publishError.value = err.message
      throw err
    }

    const createdAt = Date.now()
    const expiresAt = createdAt + OWNER_UPDATE_TTL_MS
    const id = `update-${createdAt}-${Math.random().toString(36).slice(2, 7)}`
    const payload: FrostOwnerUpdate = {
      id,
      title,
      description,
      ...(imageUrl ? { imageUrl } : {}),
      authorName: user.displayName?.trim() || 'Floor Frost',
      authorEmail: user.email?.trim() || 'floorfrost@gmail.com',
      authorUid: user.uid,
      createdAt,
      expiresAt,
    }

    publishing.value = true
    publishError.value = ''
    const previousLatest = latestUpdate.value
    try {
      let rtdbError: unknown
      let firestoreError: unknown
      let savedSomewhere = false

      const firestoreWrite = (async () => {
        const [db, { doc, setDoc }] = await Promise.all([getFrostFirestoreDb(), loadFirestore()])
        await setDoc(doc(db, OWNER_UPDATES_FIRESTORE_COLLECTION, OWNER_UPDATES_FIRESTORE_LATEST_DOC), payload)
        await setDoc(doc(db, OWNER_UPDATES_FIRESTORE_COLLECTION, id), payload).catch(() => {})
      })()

      const rtdbWrite = (async () => {
        const consumerId = `owner-update-publish:${id}`
        const rtdb = acquireFrostRealtimeDb(consumerId)
        try {
          await dbSet(dbRef(rtdb, OWNER_UPDATES_RTDB_LATEST_PATH), payload)
          await dbSet(dbRef(rtdb, `${OWNER_UPDATES_RTDB_HISTORY_PATH}/${id}`), payload).catch(() => {})
        } finally {
          releaseFrostRealtimeDb(consumerId)
        }
      })()

      // Prevent unhandled rejections if mirrored asynchronously or during fallback.
      rtdbWrite.catch(() => {})

      try {
        await withFirestoreTimeout(firestoreWrite, FROST_FIRESTORE_WRITE_TIMEOUT_MS, 'Timed out writing owner update to Cloud Firestore.')
        savedSomewhere = true
      } catch (e) {
        firestoreError = e
      }

      if (!savedSomewhere) {
        try {
          await withFirestoreTimeout(rtdbWrite, FROST_FIRESTORE_WRITE_TIMEOUT_MS, 'Timed out writing owner update to Firebase Realtime Database.')
          savedSomewhere = true
        } catch (e) {
          rtdbError = e
        }
      }

      if (!savedSomewhere) {
        latestUpdate.value = previousLatest
        const err = firestoreError || rtdbError
        const diagnostic = await resolveFirestoreActionError('ownerUpdates', err)
        if (diagnostic && diagnostic !== (err instanceof Error ? err.message : '')) {
          throw new Error(diagnostic)
        }
        if (isPermissionDeniedError(err)) {
          throw new Error(
            'Firebase permission denied on ownerUpdates. Allow read/write on ownerUpdates (write restricted to floorfrost@gmail.com) in Firebase Console.',
          )
        }
        throw err instanceof Error ? err : new Error('Failed to publish owner update.')
      }

      latestUpdate.value = payload
      scheduleExpiryCleanup(payload)
      void pruneExpiredOwnerUpdateHistory()
      return payload
    } catch (e) {
      publishError.value = e instanceof Error ? e.message : 'Failed to publish update.'
      throw e
    } finally {
      publishing.value = false
    }
  }

  return {
    isAdmin,
    latestUpdate: readonly(latestUpdate),
    activePopupUpdate,
    popupVisible,
    publishing: readonly(publishing),
    publishError: readonly(publishError),
    publishUpdate,
    dismissPopup,
  }
}
