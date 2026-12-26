import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

const mocks = vi.hoisted(() => {
  const frostUser = { value: null as { uid: string; email: string; displayName?: string } | null }
  const rtdbSet = vi.fn(async () => {})
  const rtdbGet = vi.fn(async (_ref?: { path?: string }) => ({ val: () => null as unknown }))
  const rtdbRemove = vi.fn(async (_ref?: { path?: string }) => {})
  const firestoreSetDoc = vi.fn(async () => {})
  const firestoreDeleteDoc = vi.fn(async () => {})
  const firestoreGetDoc = vi.fn(async () => ({ exists: () => false as boolean, data: () => undefined as unknown }))
  const firestoreGetDocs = vi.fn(async () => ({ docs: [] as Array<{ id: string; data: () => unknown }> }))
  const firestoreOnSnapshot = vi.fn((_ref?: unknown, _cb?: (snap: { exists: () => boolean; data: () => unknown }) => void) => vi.fn())
  const acquireFrostRealtimeDb = vi.fn(() => ({}))
  const releaseFrostRealtimeDb = vi.fn()
  return {
    frostUser,
    rtdbSet,
    rtdbGet,
    rtdbRemove,
    firestoreSetDoc,
    firestoreDeleteDoc,
    firestoreGetDoc,
    firestoreGetDocs,
    firestoreOnSnapshot,
    acquireFrostRealtimeDb,
    releaseFrostRealtimeDb,
  }
})

vi.mock('firebase/app', () => ({
  getApps: () => [{}],
}))

vi.mock('firebase/database', () => ({
  ref: (_db: unknown, path: string) => ({ path }),
  get: mocks.rtdbGet,
  remove: mocks.rtdbRemove,
  set: mocks.rtdbSet,
}))

vi.mock('firebase/firestore', () => ({
  collection: (_db: unknown, col: string) => ({ col }),
  doc: (_db: unknown, col: string, id: string) => ({ col, id }),
  deleteDoc: mocks.firestoreDeleteDoc,
  getDoc: mocks.firestoreGetDoc,
  getDocs: mocks.firestoreGetDocs,
  setDoc: mocks.firestoreSetDoc,
  onSnapshot: mocks.firestoreOnSnapshot,
}))

vi.mock('./frostAuth', async () => {
  const userRef = ref(mocks.frostUser.value)
  return {
    FROST_ADMIN_EMAILS: ['floorfrost@gmail.com'],
    isFrostAdminEmail: (email: string | null | undefined) =>
      email?.trim().toLowerCase() === 'floorfrost@gmail.com',
    getFrostRealtimeDb: () => ({}),
    acquireFrostRealtimeDb: mocks.acquireFrostRealtimeDb,
    releaseFrostRealtimeDb: mocks.releaseFrostRealtimeDb,
    getFrostFirestoreDb: () => ({}),
    useFrostAuth: () => ({
      frostUser: userRef,
      isAdmin: {
        get value() {
          return userRef.value?.email?.trim().toLowerCase() === 'floorfrost@gmail.com'
        },
      },
      __setUser: (next: { uid: string; email: string; displayName?: string } | null) => {
        userRef.value = next
      },
    }),
  }
})

import { useFrostAuth } from './frostAuth'
import {
  MAX_OWNER_UPDATE_IMAGE_CHARS,
  OWNER_UPDATE_TTL_MS,
  isOwnerUpdateExpired,
  isValidOwnerUpdateImageUrl,
  normalizeOwnerUpdate,
  readSeenOwnerUpdateId,
  shouldShowOwnerUpdatePopup,
  useOwnerUpdates,
  writeSeenOwnerUpdateId,
} from './ownerUpdates'

function makeMemoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
  }
}

describe('ownerUpdates helpers', () => {
  it('validates allowed image URLs and rejects unsafe or oversized inputs', () => {
    expect(isValidOwnerUpdateImageUrl(undefined)).toBe(true)
    expect(isValidOwnerUpdateImageUrl('')).toBe(true)
    expect(isValidOwnerUpdateImageUrl('https://example.com/banner.png')).toBe(true)
    expect(isValidOwnerUpdateImageUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(true)
    expect(isValidOwnerUpdateImageUrl('javascript:alert(1)')).toBe(false)
    expect(isValidOwnerUpdateImageUrl('ftp://example.com/a.png')).toBe(false)
    expect(isValidOwnerUpdateImageUrl(`data:image/png;base64,${'A'.repeat(MAX_OWNER_UPDATE_IMAGE_CHARS)}`)).toBe(false)
  })

  it('normalizes raw records and drops invalid fields', () => {
    expect(normalizeOwnerUpdate(null)).toBeUndefined()
    expect(normalizeOwnerUpdate({ title: 'Only title' })).toBeUndefined()
    expect(normalizeOwnerUpdate({
      id: 'u-1',
      title: '  New Event  ',
      description: '  Join tonight! ',
      imageUrl: 'javascript:bad()',
      createdAt: 1700000000000,
    })).toEqual({
      id: 'u-1',
      title: 'New Event',
      description: 'Join tonight!',
      authorName: 'Floor Frost',
      authorEmail: '',
      authorUid: '',
      createdAt: 1700000000000,
      expiresAt: 1700000000000 + OWNER_UPDATE_TTL_MS,
    })
  })

  it('tracks seen update IDs per user and shows popup only within 7-day validity for unseen updates', () => {
    const storage = makeMemoryStorage()
    const createdAt = 1_700_000_000_000
    const update = {
      id: 'upd-100',
      title: 'Big Update',
      description: 'Details here',
      authorName: 'Floor Frost',
      authorEmail: 'floorfrost@gmail.com',
      authorUid: 'admin-1',
      createdAt,
      expiresAt: createdAt + OWNER_UPDATE_TTL_MS,
    }

    const day3 = createdAt + 3 * 24 * 60 * 60 * 1000
    const day7 = createdAt + OWNER_UPDATE_TTL_MS
    expect(isOwnerUpdateExpired(update, day3)).toBe(false)
    expect(isOwnerUpdateExpired(update, day7)).toBe(true)

    expect(shouldShowOwnerUpdatePopup(update, readSeenOwnerUpdateId('user-1', storage), day3)).toBe(true)
    writeSeenOwnerUpdateId('upd-100', 'user-1', storage)
    expect(shouldShowOwnerUpdatePopup(update, readSeenOwnerUpdateId('user-1', storage), day3)).toBe(false)
    expect(shouldShowOwnerUpdatePopup(update, readSeenOwnerUpdateId('user-2', storage), day3)).toBe(true)
    expect(shouldShowOwnerUpdatePopup(update, readSeenOwnerUpdateId('user-2', storage), day7)).toBe(false)
  })
})

describe('useOwnerUpdates composable', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    const auth = useFrostAuth() as any
    auth.__setUser(null)
  })

  it('blocks non-admin users from publishing updates', async () => {
    const auth = useFrostAuth() as any
    auth.__setUser({ uid: 'user-2', email: 'player@gmail.com', displayName: 'Player' })

    const { publishUpdate } = useOwnerUpdates()
    await expect(publishUpdate({ title: 'Hi', description: 'Test' })).rejects.toThrow('floorfrost@gmail.com')
    expect(mocks.rtdbSet).not.toHaveBeenCalled()
    expect(mocks.firestoreSetDoc).not.toHaveBeenCalled()
  })

  it('allows floorfrost@gmail.com to publish updates to Firestore and mirrors asynchronously to RTDB', async () => {
    const auth = useFrostAuth() as any
    auth.__setUser({ uid: 'admin-uid', email: 'floorfrost@gmail.com', displayName: 'Floor Frost' })
    mocks.rtdbSet.mockRejectedValueOnce(new Error('PERMISSION_DENIED'))

    const { publishUpdate, activePopupUpdate, popupVisible, dismissPopup } = useOwnerUpdates()
    const created = await publishUpdate({
      title: 'Frost v0.79 Released',
      description: 'Check out the new Horizon fix!',
      imageUrl: 'https://example.com/update.png',
    })

    expect(created.title).toBe('Frost v0.79 Released')
    expect(created.imageUrl).toBe('https://example.com/update.png')
    expect(mocks.firestoreSetDoc).toHaveBeenCalled()
    expect(mocks.releaseFrostRealtimeDb).toHaveBeenCalledWith(`owner-update-publish:${created.id}`)
    expect(activePopupUpdate.value?.id).toBe(created.id)
    expect(popupVisible.value).toBe(true)

    dismissPopup()
    expect(popupVisible.value).toBe(false)
    expect(activePopupUpdate.value).toBeUndefined()
  })

  it('resolves immediately when Firestore succeeds even if RTDB hangs indefinitely, without opening RTDB for regular listeners', async () => {
    const auth = useFrostAuth() as any
    auth.__setUser({ uid: 'admin-uid', email: 'floorfrost@gmail.com', displayName: 'Floor Frost' })
    mocks.firestoreSetDoc.mockResolvedValue(undefined)
    mocks.rtdbSet.mockImplementationOnce(() => new Promise(() => {}))

    const { publishUpdate, publishing, activePopupUpdate } = useOwnerUpdates()
    const created = await publishUpdate({
      title: 'Fast Firestore Update',
      description: 'Should not hang waiting on RTDB.',
    })

    expect(created.title).toBe('Fast Firestore Update')
    expect(publishing.value).toBe(false)
    expect(activePopupUpdate.value?.id).toBe(created.id)
    expect(created.expiresAt - created.createdAt).toBe(OWNER_UPDATE_TTL_MS)
  })

  it('auto-deletes expired updates (> 7 days) from Firestore without opening RTDB for regular users', async () => {
    const expiredCreatedAt = Date.now() - OWNER_UPDATE_TTL_MS - 10_000
    const expiredPayload = {
      id: 'upd-expired',
      title: 'Old Announcement',
      description: 'Expired last week',
      authorName: 'Floor Frost',
      authorEmail: 'floorfrost@gmail.com',
      authorUid: 'admin-uid',
      createdAt: expiredCreatedAt,
      expiresAt: expiredCreatedAt + OWNER_UPDATE_TTL_MS,
    }
    mocks.firestoreGetDoc.mockResolvedValueOnce({
      exists: () => true,
      data: () => expiredPayload,
    })

    let fsCallback: ((snap: { exists: () => boolean; data: () => unknown }) => void) | undefined
    mocks.firestoreOnSnapshot.mockImplementationOnce((_ref, cb) => {
      fsCallback = cb
      return vi.fn()
    })

    const auth = useFrostAuth() as any
    useOwnerUpdates()
    auth.__setUser({ uid: 'user-3', email: 'returning@gmail.com', displayName: 'Returning Player' })

    await vi.waitFor(() => {
      expect(fsCallback).toBeDefined()
    })
    fsCallback?.({ exists: () => true, data: () => expiredPayload })
    await vi.waitFor(() => {
      expect(mocks.firestoreDeleteDoc).toHaveBeenCalled()
    })

    const { activePopupUpdate, popupVisible } = useOwnerUpdates()
    expect(activePopupUpdate.value).toBeUndefined()
    expect(popupVisible.value).toBe(false)
    expect(mocks.acquireFrostRealtimeDb).not.toHaveBeenCalled()
  })
})
