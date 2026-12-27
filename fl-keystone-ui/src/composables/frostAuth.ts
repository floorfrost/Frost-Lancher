import { initializeApp, getApps, type FirebaseApp } from 'firebase/app'
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  updateProfile,
  signOut,
  type Auth,
  type User,
} from 'firebase/auth'
import {
  getDatabase,
  goOffline,
  goOnline,
  type Database,
} from 'firebase/database'
import type { Firestore } from 'firebase/firestore'
import { computed, ref, readonly, triggerRef } from 'vue'
import type { UserProfile } from '@xmcl/runtime-api'

const firebaseConfig = {
  apiKey: 'AIzaSyDg0bYoCJJpg7rnPHp_TTgHixK6xAJLLGE',
  authDomain: 'frost-lancher.firebaseapp.com',
  databaseURL: 'https://frost-lancher-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'frost-lancher',
  storageBucket: 'frost-lancher.firebasestorage.app',
  messagingSenderId: '597839121026',
  appId: '1:597839121026:web:30dba3e10f49606466429b',
}

export const FROST_PROFILE_MIGRATION_V1_KEY = 'frost_auth_profile_reset_v1'
export const FROST_AUTH_RELOGIN_V2_KEY = 'frost_auth_relogin_v2'
export const FROST_ADMIN_EMAILS = ['floorfrost@gmail.com'] as const

export function isFrostAdminEmail(email: string | null | undefined): boolean {
  const normalized = email?.trim().toLowerCase()
  return Boolean(normalized && (FROST_ADMIN_EMAILS as readonly string[]).includes(normalized))
}

let firebaseApp: FirebaseApp | undefined
let firebaseAuth: Auth | undefined
let firebaseDb: Firestore | undefined
let firebaseRtdb: Database | undefined

export function getFrostFirebaseApp(): FirebaseApp {
  if (!firebaseApp) {
    firebaseApp = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig)
  }
  return firebaseApp
}

const activeRtdbConsumers = new Set<string>()

export function getFrostRealtimeDb(): Database {
  if (!firebaseRtdb) {
    firebaseRtdb = getDatabase(getFrostFirebaseApp(), firebaseConfig.databaseURL)
  }
  return firebaseRtdb
}

/**
 * Acquire a ref-counted Firebase Realtime Database session (used strictly by Minecraft Together
 * and one-time legacy migration) so idle launcher instances do not occupy Spark RTDB sockets.
 */
export function acquireFrostRealtimeDb(consumerId: string): Database {
  const rtdb = getFrostRealtimeDb()
  const wasIdle = activeRtdbConsumers.size === 0
  activeRtdbConsumers.add(consumerId)
  if (wasIdle) {
    try {
      goOnline(rtdb)
    } catch {
      // Ignore if database already online or in test environment
    }
  }
  return rtdb
}

/**
 * Release an active RTDB consumer; closes the underlying WebSocket once no consumer remains.
 */
export function releaseFrostRealtimeDb(consumerId: string): void {
  if (!activeRtdbConsumers.delete(consumerId)) return
  if (activeRtdbConsumers.size === 0 && firebaseRtdb) {
    try {
      goOffline(firebaseRtdb)
    } catch {
      // Ignore offline transition errors on teardown
    }
  }
}

export async function getFrostFirestoreDb(): Promise<Firestore> {
  if (!firebaseDb) {
    const app = getFrostFirebaseApp()
    const { getFirestore, initializeFirestore } = await import('firebase/firestore')
    try {
      firebaseDb = initializeFirestore(app, {
        experimentalAutoDetectLongPolling: true,
      })
    } catch {
      firebaseDb = getFirestore(app)
    }
  }
  return firebaseDb
}

function getFrostFirebaseAuth(): Auth {
  if (!firebaseAuth) {
    firebaseAuth = getAuth(getFrostFirebaseApp())
  }
  return firebaseAuth
}

export const FROST_USERS_FIRESTORE_COLLECTION = 'frostUsers'
export const FROST_RTDB_URL = firebaseConfig.databaseURL.replace(/\/+$/, '')
export const FROST_PRESENCE_HEARTBEAT_MS = 4 * 60_000
export const FROST_PRESENCE_FOCUS_THROTTLE_MS = 60_000

export function deriveFrostFriendCode(uid: string): string {
  return uid.slice(0, 8).toUpperCase()
}

export async function getFrostIdToken(forceRefresh = false): Promise<string> {
  const user = frostUser.value ?? getFrostFirebaseAuth().currentUser
  if (!user) return ''
  try {
    const token = await user.getIdToken(forceRefresh)
    if (token) latestPresenceToken = token
    return token
  } catch {
    return ''
  }
}

export interface RtdbRestOptions {
  method?: 'GET' | 'PUT' | 'PATCH' | 'POST' | 'DELETE'
  body?: unknown
  timeoutMs?: number
  idToken?: string
  keepalive?: boolean
}

export async function rtdbRestJson<T = unknown>(
  path: string,
  options: RtdbRestOptions = {},
): Promise<T | null> {
  if (typeof fetch !== 'function') {
    throw new Error('Fetch API is unavailable in this environment.')
  }
  const raw = path.replace(/^\/+/, '')
  const qIndex = raw.indexOf('?')
  const nodePath = (qIndex >= 0 ? raw.slice(0, qIndex) : raw).replace(/\.json$/, '')
  const existingQuery = qIndex >= 0 ? raw.slice(qIndex + 1) : ''
  const explicitToken = options.idToken
  let token = explicitToken ?? (await getFrostIdToken(false))

  const attempt = async (authToken: string): Promise<Response> => {
    const queryParts: string[] = []
    if (existingQuery) queryParts.push(existingQuery)
    if (authToken) queryParts.push(`auth=${encodeURIComponent(authToken)}`)
    const queryString = queryParts.length > 0 ? `?${queryParts.join('&')}` : ''
    const url = `${FROST_RTDB_URL}/${nodePath}.json${queryString}`
    const controller =
      typeof AbortController !== 'undefined' && !options.keepalive ? new AbortController() : undefined
    const timer =
      controller && options.timeoutMs !== 0
        ? setTimeout(() => controller.abort(), options.timeoutMs ?? 8_000)
        : undefined
    try {
      const hasBody = options.body !== undefined
      return await fetch(url, {
        method: options.method ?? 'GET',
        keepalive: options.keepalive,
        signal: controller?.signal,
        headers: hasBody ? { 'Content-Type': 'application/json' } : undefined,
        body: hasBody ? JSON.stringify(options.body) : undefined,
      })
    } finally {
      if (timer !== undefined) clearTimeout(timer)
    }
  }

  let res = await attempt(token)
  if ((res.status === 401 || res.status === 403) && !explicitToken) {
    const refreshed = await getFrostIdToken(true)
    if (refreshed && refreshed !== token) {
      token = refreshed
      res = await attempt(token)
    }
  }
  if (!res.ok) {
    throw new Error(`RTDB ${options.method ?? 'GET'} ${nodePath} failed (${res.status})`)
  }
  const text = await res.text()
  if (!text || text === 'null') return null
  return JSON.parse(text) as T
}

export function buildRtdbOfflinePatchRequest(
  uid: string,
  idToken: string,
  lastSeen = Date.now(),
): {
  url: string
  init: RequestInit
} {
  const encodedUid = encodeURIComponent(uid)
  const url = `${FROST_RTDB_URL}/frostUsers/${encodedUid}.json?auth=${encodeURIComponent(idToken)}`
  return {
    url,
    init: {
      method: 'PATCH',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        online: false,
        lastSeen: Math.trunc(lastSeen),
      }),
    },
  }
}

export function buildFirestoreOfflinePatchRequest(
  uid: string,
  idToken: string,
  lastSeen = Date.now(),
): {
  url: string
  init: RequestInit
} {
  const encodedUid = encodeURIComponent(uid)
  const url =
    `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}` +
    `/databases/(default)/documents/${FROST_USERS_FIRESTORE_COLLECTION}/${encodedUid}` +
    '?updateMask.fieldPaths=online&updateMask.fieldPaths=lastSeen'
  return {
    url,
    init: {
      method: 'PATCH',
      keepalive: true,
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        fields: {
          online: { booleanValue: false },
          lastSeen: { integerValue: String(Math.trunc(lastSeen)) },
        },
      }),
    },
  }
}

export async function syncFrostUserDirectory(
  user: User | null,
  presencePatch?: { online?: boolean; lastSeen?: number },
): Promise<void> {
  if (!user?.uid || typeof fetch !== 'function') return
  try {
    const idToken = await user.getIdToken()
    if (idToken) latestPresenceToken = idToken
    const fallbackName = user.email?.split('@')[0]?.trim() || 'Player'
    const displayName = user.displayName?.trim() || fallbackName
    const email = user.email?.trim() || ''
    const now = Date.now()
    await rtdbRestJson(`frostUsers/${encodeURIComponent(user.uid)}`, {
      method: 'PATCH',
      idToken,
      body: {
        uid: user.uid,
        displayName,
        displayNameLower: displayName.toLowerCase(),
        email,
        emailLower: email.toLowerCase(),
        friendCode: deriveFrostFriendCode(user.uid),
        photoURL: user.photoURL || '',
        updatedAt: now,
        ...(presencePatch?.online !== undefined ? { online: presencePatch.online } : {}),
        ...(presencePatch?.lastSeen !== undefined ? { lastSeen: presencePatch.lastSeen } : {}),
      },
    })
  } catch {
    // Non-fatal if offline or RTDB rules disallow profile directory writes
  }
}

const frostUser = ref<User | null>(null)
const frostAuthReady = ref(false)
let authListenerInitialized = false
let activePresenceUid = ''
let latestPresenceToken = ''
let lastPresenceWriteAt = 0
let presenceHeartbeatTimer: ReturnType<typeof setInterval> | undefined
let removePresenceListeners: (() => void) | undefined

async function refreshPresenceToken(user: User): Promise<void> {
  try {
    latestPresenceToken = await user.getIdToken()
  } catch {
    // Non-fatal if token refresh fails offline
  }
}

async function writeFrostPresence(uid: string, online: boolean): Promise<void> {
  if (!uid || typeof fetch !== 'function') return
  const now = Date.now()
  lastPresenceWriteAt = now
  const fallbackToken = frostUser.value ? undefined : latestPresenceToken || undefined
  await rtdbRestJson(`frostUsers/${encodeURIComponent(uid)}`, {
    method: 'PATCH',
    idToken: fallbackToken,
    body: {
      uid,
      online,
      lastSeen: now,
    },
  })
}

function sendKeepaliveOffline(uid: string): void {
  if (!uid || !latestPresenceToken || typeof fetch !== 'function') return
  const req = buildRtdbOfflinePatchRequest(uid, latestPresenceToken, Date.now())
  void fetch(req.url, req.init).catch(() => {})
}

async function markFrostPresenceOffline(uid: string): Promise<void> {
  if (!uid) return
  try {
    await Promise.race([
      writeFrostPresence(uid, false),
      new Promise<void>((resolve) => {
        setTimeout(resolve, 2_500)
      }),
    ])
  } catch {
    // Non-fatal if offline or RTDB rules disallow presence updates
  }
}

function stopFrostPresence(markOffline = false): void {
  const prevUid = activePresenceUid
  activePresenceUid = ''
  if (presenceHeartbeatTimer !== undefined) {
    clearInterval(presenceHeartbeatTimer)
    presenceHeartbeatTimer = undefined
  }
  removePresenceListeners?.()
  removePresenceListeners = undefined
  if (markOffline && prevUid) {
    void markFrostPresenceOffline(prevUid)
  }
}

function startFrostPresence(user: User): void {
  if (!user?.uid) return
  if (activePresenceUid === user.uid && presenceHeartbeatTimer !== undefined) return
  const switchingUser = Boolean(activePresenceUid && activePresenceUid !== user.uid)
  stopFrostPresence(switchingUser)

  const uid = user.uid
  activePresenceUid = uid
  void refreshPresenceToken(user)

  presenceHeartbeatTimer = setInterval(() => {
    if (activePresenceUid !== uid) return
    void refreshPresenceToken(user)
    void writeFrostPresence(uid, true).catch(() => {})
  }, FROST_PRESENCE_HEARTBEAT_MS)

  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    const handleVisibilityChange = () => {
      if (activePresenceUid !== uid || document.visibilityState !== 'visible') return
      if (Date.now() - lastPresenceWriteAt < FROST_PRESENCE_FOCUS_THROTTLE_MS) return
      void refreshPresenceToken(user)
      void writeFrostPresence(uid, true).catch(() => {})
    }
    const handleUnload = () => {
      if (activePresenceUid !== uid) return
      sendKeepaliveOffline(uid)
      void markFrostPresenceOffline(uid)
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('pagehide', handleUnload)
    window.addEventListener('beforeunload', handleUnload)
    removePresenceListeners = () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('pagehide', handleUnload)
      window.removeEventListener('beforeunload', handleUnload)
    }
  }
}

function ensureAuthListener() {
  if (authListenerInitialized) return
  authListenerInitialized = true
  const auth = getFrostFirebaseAuth()
  onAuthStateChanged(auth, (user) => {
    if (user && typeof window !== 'undefined' && window.localStorage.getItem(FROST_AUTH_RELOGIN_V2_KEY) !== '1') {
      window.localStorage.setItem(FROST_AUTH_RELOGIN_V2_KEY, '1')
      stopFrostPresence(false)
      void signOut(auth)
      frostUser.value = null
      frostAuthReady.value = true
      return
    }
    if (typeof window !== 'undefined' && window.localStorage.getItem(FROST_AUTH_RELOGIN_V2_KEY) !== '1') {
      window.localStorage.setItem(FROST_AUTH_RELOGIN_V2_KEY, '1')
    }
    frostUser.value = user
    frostAuthReady.value = true
    if (user) {
      lastPresenceWriteAt = Date.now()
      void syncFrostUserDirectory(user, { online: true, lastSeen: lastPresenceWriteAt })
      startFrostPresence(user)
    } else {
      latestPresenceToken = ''
      stopFrostPresence(false)
    }
  })
}

/**
 * Pure check for whether the one-time profile reset migration for the
 * Frost Launcher login update should run.
 */
export function shouldRunOneTimeProfileReset(flagValue: string | null): boolean {
  return flagValue !== '1'
}

/**
 * Maps Firebase Auth error codes to user-friendly messages.
 */
export function formatFirebaseAuthError(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code ?? '')
    : ''
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.'
    case 'auth/user-disabled':
      return 'This Frost account has been disabled.'
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password.'
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.'
    case 'auth/weak-password':
      return 'Password should be at least 6 characters.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.'
    case 'auth/network-request-failed':
      return 'Network error. Check your internet connection and try again.'
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing.'
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled in Firebase Console yet.'
    default:
      if (error instanceof Error && error.message) return error.message
      return 'Authentication failed. Please try again.'
  }
}

/**
 * Runs the one-time profile reset for existing users upgrading to the
 * Frost Launcher login update. Keeps game instances intact and only clears
 * previously saved user profiles once.
 */
export async function runOneTimeProfileResetMigration(
  existingUsers: UserProfile[],
  removeUser: (user: UserProfile) => Promise<void>,
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = window.localStorage,
): Promise<boolean> {
  if (!shouldRunOneTimeProfileReset(storage.getItem(FROST_PROFILE_MIGRATION_V1_KEY))) {
    return false
  }
  for (const profile of existingUsers) {
    await removeUser(profile)
  }
  storage.removeItem('selectedUserId')
  storage.setItem(FROST_PROFILE_MIGRATION_V1_KEY, '1')
  return true
}

export interface FrostAuthHandoff {
  uid: string
  email: string
  displayName: string
  idToken: string
  refreshToken: string
  expiresAtMs: number
}

export async function getFrostAuthHandoff(): Promise<FrostAuthHandoff | undefined> {
  const user = frostUser.value ?? getFrostFirebaseAuth().currentUser
  if (!user?.uid || !user.refreshToken) return undefined
  try {
    const tokenResult = await user.getIdTokenResult()
    const parsedExp = tokenResult.expirationTime ? Date.parse(tokenResult.expirationTime) : NaN
    const expiresAtMs = Number.isFinite(parsedExp) ? parsedExp : Date.now() + 50 * 60_000
    const email = user.email?.trim() || ''
    const displayName = user.displayName?.trim() || email.split('@')[0]?.trim() || 'Player'
    return {
      uid: user.uid,
      email,
      displayName,
      idToken: tokenResult.token,
      refreshToken: user.refreshToken,
      expiresAtMs,
    }
  } catch {
    return undefined
  }
}

export function useFrostAuth() {
  ensureAuthListener()
  const loading = ref(false)
  const error = ref('')

  async function signInWithEmail(email: string, password: string): Promise<boolean> {
    loading.value = true
    error.value = ''
    try {
      await signInWithEmailAndPassword(getFrostFirebaseAuth(), email.trim(), password)
      return true
    } catch (e) {
      error.value = formatFirebaseAuthError(e)
      return false
    } finally {
      loading.value = false
    }
  }

  async function registerWithEmail(email: string, password: string, displayName?: string): Promise<boolean> {
    loading.value = true
    error.value = ''
    try {
      const cred = await createUserWithEmailAndPassword(getFrostFirebaseAuth(), email.trim(), password)
      const trimmedName = displayName?.trim()
      if (trimmedName) {
        await updateProfile(cred.user, { displayName: trimmedName })
        await cred.user.reload().catch(() => {})
        frostUser.value = getFrostFirebaseAuth().currentUser ?? cred.user
        triggerRef(frostUser)
      }
      void syncFrostUserDirectory(getFrostFirebaseAuth().currentUser ?? cred.user, {
        online: true,
        lastSeen: Date.now(),
      })
      return true
    } catch (e) {
      error.value = formatFirebaseAuthError(e)
      return false
    } finally {
      loading.value = false
    }
  }

  async function signInWithGoogle(): Promise<boolean> {
    loading.value = true
    error.value = ''
    try {
      const provider = new GoogleAuthProvider()
      await signInWithPopup(getFrostFirebaseAuth(), provider)
      return true
    } catch (e) {
      error.value = formatFirebaseAuthError(e)
      return false
    } finally {
      loading.value = false
    }
  }

  async function signOutFrost(): Promise<void> {
    const uid = frostUser.value?.uid || activePresenceUid
    stopFrostPresence(false)
    await markFrostPresenceOffline(uid)
    latestPresenceToken = ''
    await signOut(getFrostFirebaseAuth())
  }

  const isAdmin = computed(() => isFrostAdminEmail(frostUser.value?.email))

  return {
    frostUser: readonly(frostUser),
    frostAuthReady: readonly(frostAuthReady),
    isAdmin,
    loading,
    error,
    signInWithEmail,
    registerWithEmail,
    signInWithGoogle,
    signOutFrost,
  }
}
