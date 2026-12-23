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
  onDisconnect,
  onValue,
  ref as dbRef,
  serverTimestamp,
  update as dbUpdate,
  type Database,
  type Unsubscribe,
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

export function getFrostRealtimeDb(): Database {
  if (!firebaseRtdb) {
    firebaseRtdb = getDatabase(getFrostFirebaseApp(), firebaseConfig.databaseURL)
  }
  return firebaseRtdb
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

export function deriveFrostFriendCode(uid: string): string {
  return uid.slice(0, 8).toUpperCase()
}

export async function syncFrostUserDirectory(user: User | null): Promise<void> {
  if (!user?.uid) return
  try {
    const rtdb = getFrostRealtimeDb()
    const fallbackName = user.email?.split('@')[0]?.trim() || 'Player'
    const displayName = user.displayName?.trim() || fallbackName
    const email = user.email?.trim() || ''
    await dbUpdate(dbRef(rtdb, `frostUsers/${user.uid}`), {
      uid: user.uid,
      displayName,
      displayNameLower: displayName.toLowerCase(),
      email,
      emailLower: email.toLowerCase(),
      friendCode: deriveFrostFriendCode(user.uid),
      photoURL: user.photoURL || '',
      updatedAt: Date.now(),
    })
  } catch {
    // Non-fatal if offline or Realtime Database rules disallow profile directory writes
  }
}

const frostUser = ref<User | null>(null)
const frostAuthReady = ref(false)
let authListenerInitialized = false
let activePresenceUid = ''
let unsubPresenceConnected: Unsubscribe | undefined
let removePresenceUnload: (() => void) | undefined
let cancelPendingDisconnect: (() => Promise<void>) | undefined

async function markFrostPresenceOffline(uid: string, cancelDisconnect = false): Promise<void> {
  if (!uid) return
  try {
    const rtdb = getFrostRealtimeDb()
    const userRef = dbRef(rtdb, `frostUsers/${uid}`)
    if (cancelDisconnect && cancelPendingDisconnect) {
      const cancel = cancelPendingDisconnect
      cancelPendingDisconnect = undefined
      await cancel()
    }
    await dbUpdate(userRef, {
      online: false,
      lastSeen: serverTimestamp(),
    })
  } catch {
    // Non-fatal if offline or database rules disallow presence updates
  }
}

function stopFrostPresence(markOffline = false): void {
  const prevUid = activePresenceUid
  activePresenceUid = ''
  unsubPresenceConnected?.()
  unsubPresenceConnected = undefined
  removePresenceUnload?.()
  removePresenceUnload = undefined
  if (markOffline && prevUid) {
    void markFrostPresenceOffline(prevUid, true)
  } else {
    cancelPendingDisconnect = undefined
  }
}

function startFrostPresence(user: User): void {
  if (!user?.uid) return
  if (activePresenceUid === user.uid && unsubPresenceConnected) return
  const switchingUser = Boolean(activePresenceUid && activePresenceUid !== user.uid)
  stopFrostPresence(switchingUser)

  const uid = user.uid
  activePresenceUid = uid
  try {
    const rtdb = getFrostRealtimeDb()
    const userRef = dbRef(rtdb, `frostUsers/${uid}`)
    const connectedRef = dbRef(rtdb, '.info/connected')

    unsubPresenceConnected = onValue(connectedRef, async (snapshot) => {
      if (snapshot.val() !== true || activePresenceUid !== uid) return
      try {
        const od = onDisconnect(userRef)
        cancelPendingDisconnect = () => od.cancel().catch(() => {})
        await od.update({
          online: false,
          lastSeen: serverTimestamp(),
        })
        if (activePresenceUid !== uid) return
        await dbUpdate(userRef, {
          online: true,
          lastSeen: serverTimestamp(),
        })
      } catch {
        // Non-fatal if offline or database rules disallow presence updates
      }
    })

    if (typeof window !== 'undefined') {
      const handleUnload = () => {
        if (activePresenceUid !== uid) return
        void dbUpdate(userRef, {
          online: false,
          lastSeen: serverTimestamp(),
        }).catch(() => {})
      }
      window.addEventListener('beforeunload', handleUnload)
      removePresenceUnload = () => {
        window.removeEventListener('beforeunload', handleUnload)
      }
    }
  } catch {
    // Non-fatal if Realtime Database is unavailable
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
      void syncFrostUserDirectory(user)
      startFrostPresence(user)
    } else {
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
      void syncFrostUserDirectory(getFrostFirebaseAuth().currentUser ?? cred.user)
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
    await markFrostPresenceOffline(uid, true)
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
