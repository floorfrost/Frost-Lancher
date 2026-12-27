import { initializeApp, getApps, type FirebaseApp } from 'firebase/app'
import {
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  verifyPasswordResetCode,
  confirmPasswordReset,
  parseActionCodeURL,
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
import {
  buildCloudflareOfflinePresenceRequest,
  cfApiJson,
  registerFrostCloudflareTokenProvider,
  sendFrostCloudflareUserPresence,
  startFrostCloudflareUserSocket,
  stopFrostCloudflareUserSocket,
} from './frostCloudflare'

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
export const FROST_VERIFICATION_RESEND_COOLDOWN_MS = 60_000
export const FROST_PASSWORD_RESET_COOLDOWN_MS = 60_000
export const FROST_EMAIL_VERIFICATION_ENFORCED_SINCE_MS = Date.UTC(2026, 11, 27, 7, 15, 0)
export const FROST_PENDING_VERIFICATION_UIDS_KEY = 'frost_pending_verification_uids'

function readPendingVerificationUids(): Set<string> {
  if (typeof window === 'undefined') return new Set()
  try {
    const raw = window.localStorage.getItem(FROST_PENDING_VERIFICATION_UIDS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? new Set(parsed.filter((v): v is string => typeof v === 'string')) : new Set()
  } catch {
    return new Set()
  }
}

function markPendingVerificationUid(uid: string, pending: boolean): void {
  if (typeof window === 'undefined' || !uid) return
  try {
    const uids = readPendingVerificationUids()
    if (pending) {
      uids.add(uid)
    } else {
      uids.delete(uid)
    }
    window.localStorage.setItem(FROST_PENDING_VERIFICATION_UIDS_KEY, JSON.stringify([...uids]))
  } catch {
    // Ignore storage write errors
  }
}

export function requiresEmailVerification(
  user: Pick<User, 'email' | 'emailVerified' | 'providerData'> & { uid?: string; metadata?: Pick<User['metadata'], 'creationTime'> } | null | undefined,
): boolean {
  if (!user) return false
  if (user.emailVerified) return false
  const providers = Array.isArray(user.providerData) ? user.providerData : []
  const usesPasswordProvider =
    providers.some((provider) => provider?.providerId === 'password') ||
    (providers.length === 0 && Boolean(user.email))
  if (!usesPasswordProvider) return false
  if (user.uid && readPendingVerificationUids().has(user.uid)) return true
  const creationMs = user.metadata?.creationTime ? Date.parse(user.metadata.creationTime) : Number.NaN
  if (Number.isFinite(creationMs) && creationMs < FROST_EMAIL_VERIFICATION_ENFORCED_SINCE_MS) {
    return false
  }
  return true
}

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

export { buildCloudflareOfflinePresenceRequest }

const FROST_CF_USER_MIGRATION_PREFIX = 'frost_cf_user_migrated_v1:'

async function runOneTimeCloudflareUserMigration(user: User, idToken: string): Promise<void> {
  if (!user?.uid || !idToken || typeof window === 'undefined') return
  const migKey = `${FROST_CF_USER_MIGRATION_PREFIX}${user.uid}`
  try {
    if (window.localStorage.getItem(migKey) === '1') return
  } catch {
    return
  }

  try {
    const rawCapesJson = window.localStorage.getItem('frost_custom_capes_v2')
    const rawWardrobeJson = window.localStorage.getItem('frost_wardrobe_v3')
    const localCapes = rawCapesJson ? (JSON.parse(rawCapesJson) as Array<Record<string, unknown>>) : []
    const localWardrobe = rawWardrobeJson ? (JSON.parse(rawWardrobeJson) as Record<string, unknown>) : undefined

    const relationsRes = await rtdbRestJson<Record<string, Record<string, unknown>>>('friendRequests', {
      idToken,
      timeoutMs: 4_000,
    }).catch(() => undefined)
    const userRelations = relationsRes && typeof relationsRes === 'object'
      ? Object.entries(relationsRes)
          .filter(([, r]) => r && (r.fromUid === user.uid || r.toUid === user.uid))
          .map(([id, r]) => ({ id, ...r }))
      : []

    if (
      (Array.isArray(localCapes) && localCapes.length > 0) ||
      localWardrobe?.equippedCapeId ||
      localWardrobe?.equippedSkinId ||
      userRelations.length > 0
    ) {
      await cfApiJson('/api/migrate/import', {
        method: 'POST',
        idToken,
        body: {
          ...(localWardrobe ? { wardrobe: localWardrobe } : {}),
          ...(Array.isArray(localCapes) && localCapes.length > 0 ? { customCapes: localCapes } : {}),
          ...(userRelations.length > 0 ? { relations: userRelations } : {}),
        },
        timeoutMs: 8_000,
      })
    }
    window.localStorage.setItem(migKey, '1')
  } catch {
    // Non-fatal: retry automatically on next sign-in if offline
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
    await cfApiJson('/api/users/sync', {
      method: 'POST',
      idToken,
      body: {
        displayName,
        email,
        photoURL: user.photoURL || '',
        online: presencePatch?.online ?? true,
        lastSeen: presencePatch?.lastSeen ?? now,
      },
      timeoutMs: 8_000,
    })
    void runOneTimeCloudflareUserMigration(user, idToken)
  } catch {
    // Non-fatal if offline or Cloudflare API unreachable
  }
}

const frostUser = ref<User | null>(null)
const pendingVerificationUser = ref<User | null>(null)
const verificationMessage = ref('')
const verificationCooldownUntil = ref(0)
const passwordResetCooldownUntil = ref(0)
const frostAuthReady = ref(false)
let authListenerInitialized = false
let activePresenceUid = ''
let latestPresenceToken = ''
let lastPresenceWriteAt = 0
let presenceHeartbeatTimer: ReturnType<typeof setInterval> | undefined
let removePresenceListeners: (() => void) | undefined
const lastVerificationSentAtByUid = new Map<string, number>()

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
  if (sendFrostCloudflareUserPresence(online)) return
  const fallbackToken = frostUser.value ? undefined : latestPresenceToken || undefined
  await cfApiJson('/api/users/presence', {
    method: 'POST',
    idToken: fallbackToken,
    body: { online },
    timeoutMs: 6_000,
  })
}

function sendKeepaliveOffline(uid: string): void {
  if (!uid || !latestPresenceToken || typeof fetch !== 'function') return
  const req = buildCloudflareOfflinePresenceRequest(latestPresenceToken)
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
  stopFrostCloudflareUserSocket()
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
  registerFrostCloudflareTokenProvider((forceRefresh) => getFrostIdToken(Boolean(forceRefresh)))
  void refreshPresenceToken(user)
  startFrostCloudflareUserSocket(uid)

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

function applyAuthenticatedUser(user: User | null): void {
  if (user && requiresEmailVerification(user)) {
    pendingVerificationUser.value = user
    frostUser.value = null
    latestPresenceToken = ''
    stopFrostPresence(false)
    frostAuthReady.value = true
    return
  }
  pendingVerificationUser.value = null
  verificationMessage.value = ''
  frostUser.value = user
  frostAuthReady.value = true
  if (user) {
    if (user.uid) markPendingVerificationUid(user.uid, false)
    lastPresenceWriteAt = Date.now()
    void syncFrostUserDirectory(user, { online: true, lastSeen: lastPresenceWriteAt })
    startFrostPresence(user)
  } else {
    latestPresenceToken = ''
    stopFrostPresence(false)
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
      pendingVerificationUser.value = null
      frostUser.value = null
      frostAuthReady.value = true
      return
    }
    if (typeof window !== 'undefined' && window.localStorage.getItem(FROST_AUTH_RELOGIN_V2_KEY) !== '1') {
      window.localStorage.setItem(FROST_AUTH_RELOGIN_V2_KEY, '1')
    }
    applyAuthenticatedUser(user)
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
 * Extracts a Firebase password-reset oobCode from a full email action URL,
 * query string, or raw code input. Rejects non-reset action links such as
 * email-verification URLs.
 */
export function parsePasswordResetCode(input: string): string {
  const trimmed = input.trim()
  if (!trimmed) return ''
  try {
    const parsed = parseActionCodeURL(trimmed)
    if (parsed?.code) {
      return !parsed.operation || parsed.operation === 'PASSWORD_RESET' ? parsed.code : ''
    }
  } catch {
    // Fall back to manual URL/query parsing below
  }
  if (/^https?:\/\//i.test(trimmed) || trimmed.includes('oobCode=')) {
    try {
      const url = /^https?:\/\//i.test(trimmed)
        ? new URL(trimmed)
        : new URL(trimmed.startsWith('?') ? `https://example.invalid/${trimmed}` : `https://example.invalid/?${trimmed}`)
      const mode = url.searchParams.get('mode')
      if (mode && mode !== 'resetPassword') return ''
      return url.searchParams.get('oobCode')?.trim() ?? ''
    } catch {
      const match = /[?&]oobCode=([^&#]+)/i.exec(trimmed)
      return match ? decodeURIComponent(match[1]).trim() : ''
    }
  }
  if (/\s/.test(trimmed)) return ''
  return trimmed
}

/**
 * Validates a new password and confirmation pair for password reset/change flows.
 */
export function validateNewPasswordPair(newPassword: string, confirmPassword: string): string {
  if (!newPassword) return 'Please enter a new password.'
  if (newPassword.length < 6) return 'Password should be at least 6 characters.'
  if (newPassword !== confirmPassword) return 'Passwords do not match.'
  return ''
}

/**
 * Maps Firebase Auth error codes to user-friendly messages.
 */
export function formatFirebaseAuthError(error: unknown, context: 'auth' | 'reset' = 'auth'): string {
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code ?? '')
    : ''
  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.'
    case 'auth/missing-email':
      return 'Please enter your email address.'
    case 'auth/user-disabled':
      return 'This Frost account has been disabled.'
    case 'auth/user-not-found':
      return context === 'reset'
        ? 'No Frost account was found with that email address.'
        : 'Incorrect email or password.'
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password.'
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.'
    case 'auth/weak-password':
      return 'Password should be at least 6 characters.'
    case 'auth/expired-action-code':
      return 'This verification link or code has expired. Please request a new one.'
    case 'auth/invalid-action-code':
      return 'Invalid or already used verification link or code. Please request a new email.'
    case 'auth/requires-recent-login':
      return 'Please verify with an email link before changing your password.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.'
    case 'auth/network-request-failed':
      return 'Network error. Check your internet connection and try again.'
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing.'
    case 'auth/operation-not-allowed':
      return 'This sign-in method is not enabled in Firebase Console yet.'
    case 'auth/user-token-expired':
      return 'Session expired. Please sign in again.'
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
  registerFrostCloudflareTokenProvider((forceRefresh) => getFrostIdToken(Boolean(forceRefresh)))
  ensureAuthListener()
  const loading = ref(false)
  const checkingVerification = ref(false)
  const error = ref('')

  async function dispatchVerificationEmail(user: User, isInitialSignup: boolean): Promise<boolean> {
    const emailLabel = user.email?.trim() || 'your email'
    await sendEmailVerification(user)
    const sentAt = Date.now()
    lastVerificationSentAtByUid.set(user.uid, sentAt)
    verificationCooldownUntil.value = sentAt + FROST_VERIFICATION_RESEND_COOLDOWN_MS
    verificationMessage.value = isInitialSignup
      ? `Verification link sent to ${emailLabel}. Open the link in your inbox (or Spam folder), then click "I've Verified — Continue".`
      : `Verification link sent to ${emailLabel}. Click the link in your inbox, then press "I've Verified — Continue".`
    return true
  }

  async function signInWithEmail(email: string, password: string): Promise<boolean> {
    loading.value = true
    error.value = ''
    verificationMessage.value = ''
    try {
      const auth = getFrostFirebaseAuth()
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password)
      const signedIn = auth.currentUser ?? cred.user
      applyAuthenticatedUser(signedIn)
      if (requiresEmailVerification(signedIn)) {
        const lastSent = lastVerificationSentAtByUid.get(signedIn.uid) ?? 0
        if (Date.now() - lastSent >= FROST_VERIFICATION_RESEND_COOLDOWN_MS) {
          try {
            await dispatchVerificationEmail(signedIn, false)
          } catch (sendErr) {
            error.value = formatFirebaseAuthError(sendErr)
          }
        } else {
          verificationCooldownUntil.value = Math.max(
            verificationCooldownUntil.value,
            lastSent + FROST_VERIFICATION_RESEND_COOLDOWN_MS,
          )
          verificationMessage.value = `Please verify ${signedIn.email || email.trim()} using the link already sent to your inbox.`
        }
        return false
      }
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
    verificationMessage.value = ''
    try {
      const auth = getFrostFirebaseAuth()
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password)
      const trimmedName = displayName?.trim()
      if (trimmedName) {
        await updateProfile(cred.user, { displayName: trimmedName })
        await cred.user.reload().catch(() => {})
      }
      const created = auth.currentUser ?? cred.user
      if (!created.emailVerified) {
        markPendingVerificationUid(created.uid, true)
      }
      applyAuthenticatedUser(created)
      if (requiresEmailVerification(created)) {
        try {
          await dispatchVerificationEmail(created, true)
        } catch (sendErr) {
          error.value = formatFirebaseAuthError(sendErr)
        }
      }
      return true
    } catch (e) {
      error.value = formatFirebaseAuthError(e)
      return false
    } finally {
      loading.value = false
    }
  }

  async function sendVerificationForCurrentUser(): Promise<boolean> {
    const auth = getFrostFirebaseAuth()
    const user = pendingVerificationUser.value ?? auth.currentUser ?? frostUser.value
    if (!user) {
      error.value = 'No signed-in account found.'
      return false
    }
    if (user.emailVerified) {
      applyAuthenticatedUser(user)
      triggerRef(frostUser)
      return true
    }
    if (Date.now() < verificationCooldownUntil.value) {
      return false
    }
    loading.value = true
    error.value = ''
    try {
      return await dispatchVerificationEmail(user, false)
    } catch (e) {
      error.value = formatFirebaseAuthError(e)
      return false
    } finally {
      loading.value = false
    }
  }

  async function resendVerificationEmail(): Promise<boolean> {
    const auth = getFrostFirebaseAuth()
    const user = pendingVerificationUser.value ?? auth.currentUser
    if (!user) {
      error.value = 'No pending account found. Please sign in or create an account again.'
      return false
    }
    return sendVerificationForCurrentUser()
  }

  async function checkEmailVerification(options: { silent?: boolean } = {}): Promise<boolean> {
    const auth = getFrostFirebaseAuth()
    const user = pendingVerificationUser.value ?? auth.currentUser ?? frostUser.value
    if (!user) return false
    const wasPending = Boolean(pendingVerificationUser.value)
    if (!options.silent) {
      checkingVerification.value = true
      error.value = ''
    }
    try {
      await user.reload()
      const refreshed = auth.currentUser ?? user
      if (refreshed.emailVerified || !requiresEmailVerification(refreshed)) {
        await refreshed.getIdToken(true).catch(() => '')
        applyAuthenticatedUser(refreshed)
        triggerRef(frostUser)
        return true
      }
      if (wasPending) {
        pendingVerificationUser.value = refreshed
      }
      if (!options.silent) {
        verificationMessage.value = `Email is not verified yet for ${refreshed.email || 'this account'}. Open the verification link from your inbox (check Spam too) and try again.`
      }
      return false
    } catch (e) {
      if (!options.silent) {
        error.value = formatFirebaseAuthError(e)
      }
      return false
    } finally {
      if (!options.silent) {
        checkingVerification.value = false
      }
    }
  }

  async function cancelPendingVerification(): Promise<void> {
    pendingVerificationUser.value = null
    verificationMessage.value = ''
    error.value = ''
    verificationCooldownUntil.value = 0
    await signOut(getFrostFirebaseAuth()).catch(() => {})
  }

  async function signInWithGoogle(): Promise<boolean> {
    loading.value = true
    error.value = ''
    verificationMessage.value = ''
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

  async function sendPasswordResetVerificationEmail(email: string): Promise<boolean> {
    const normalizedEmail = email.trim()
    if (!normalizedEmail) {
      error.value = 'Please enter your email address.'
      return false
    }
    if (Date.now() < passwordResetCooldownUntil.value) {
      return false
    }
    loading.value = true
    error.value = ''
    try {
      await sendPasswordResetEmail(getFrostFirebaseAuth(), normalizedEmail)
      passwordResetCooldownUntil.value = Date.now() + FROST_PASSWORD_RESET_COOLDOWN_MS
      return true
    } catch (e) {
      error.value = formatFirebaseAuthError(e, 'reset')
      return false
    } finally {
      loading.value = false
    }
  }

  async function verifyPasswordResetLinkOrCode(
    linkOrCode: string,
    expectedEmail?: string,
  ): Promise<{ code: string; email: string } | null> {
    const code = parsePasswordResetCode(linkOrCode)
    if (!code) {
      error.value = 'Please paste a valid verification link or code from your email.'
      return null
    }
    loading.value = true
    error.value = ''
    try {
      const verifiedEmail = await verifyPasswordResetCode(getFrostFirebaseAuth(), code)
      const expected = expectedEmail?.trim().toLowerCase()
      const actual = verifiedEmail?.trim().toLowerCase()
      if (expected && actual && actual !== expected) {
        error.value = 'This verification link belongs to a different email address.'
        return null
      }
      return {
        code,
        email: verifiedEmail?.trim() || expectedEmail?.trim() || '',
      }
    } catch (e) {
      error.value = formatFirebaseAuthError(e, 'reset')
      return null
    } finally {
      loading.value = false
    }
  }

  async function completePasswordReset(
    linkOrCode: string,
    newPassword: string,
    options: { expectedEmail?: string; refreshSignedInSession?: boolean } = {},
  ): Promise<boolean> {
    const code = parsePasswordResetCode(linkOrCode)
    if (!code) {
      error.value = 'Please verify using the link from your email first.'
      return false
    }
    if (!newPassword || newPassword.length < 6) {
      error.value = 'Password should be at least 6 characters.'
      return false
    }
    loading.value = true
    error.value = ''
    try {
      const auth = getFrostFirebaseAuth()
      await confirmPasswordReset(auth, code, newPassword)
      if (options.refreshSignedInSession && auth.currentUser) {
        const sessionEmail = (options.expectedEmail || auth.currentUser.email || '').trim()
        if (sessionEmail) {
          await signInWithEmailAndPassword(auth, sessionEmail, newPassword).catch(() => {})
        }
      }
      return true
    } catch (e) {
      error.value = formatFirebaseAuthError(e, 'reset')
      return false
    } finally {
      loading.value = false
    }
  }

  async function signOutFrost(): Promise<void> {
    const uid = frostUser.value?.uid || activePresenceUid
    pendingVerificationUser.value = null
    verificationMessage.value = ''
    verificationCooldownUntil.value = 0
    passwordResetCooldownUntil.value = 0
    stopFrostPresence(false)
    await markFrostPresenceOffline(uid)
    latestPresenceToken = ''
    await signOut(getFrostFirebaseAuth())
  }

  const isAdmin = computed(() => isFrostAdminEmail(frostUser.value?.email))

  return {
    frostUser: readonly(frostUser),
    pendingVerificationUser: readonly(pendingVerificationUser),
    verificationMessage: readonly(verificationMessage),
    verificationCooldownUntil: readonly(verificationCooldownUntil),
    passwordResetCooldownUntil: readonly(passwordResetCooldownUntil),
    frostAuthReady: readonly(frostAuthReady),
    isAdmin,
    loading,
    checkingVerification,
    error,
    signInWithEmail,
    registerWithEmail,
    sendVerificationForCurrentUser,
    resendVerificationEmail,
    checkEmailVerification,
    cancelPendingVerification,
    sendPasswordResetVerificationEmail,
    verifyPasswordResetLinkOrCode,
    completePasswordReset,
    signInWithGoogle,
    signOutFrost,
  }
}
