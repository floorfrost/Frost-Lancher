import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { compileTemplate, parse } from '@vue/compiler-sfc'

const mockState = vi.hoisted(() => {
  const auth = { currentUser: null as any }
  return {
    auth,
    authListener: undefined as ((user: any) => void) | undefined,
    createUserWithEmailAndPassword: vi.fn(),
    signInWithEmailAndPassword: vi.fn(),
    sendEmailVerification: vi.fn(),
    updateProfile: vi.fn(),
    signOut: vi.fn(),
  }
})

vi.mock('firebase/app', () => ({
  getApps: () => [{ name: '[DEFAULT]' }],
  initializeApp: vi.fn(() => ({ name: '[DEFAULT]' })),
}))

vi.mock('firebase/database', () => ({
  getDatabase: vi.fn(() => ({})),
  goOffline: vi.fn(),
  goOnline: vi.fn(),
}))

vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => mockState.auth),
  onAuthStateChanged: vi.fn((_auth, cb) => {
    mockState.authListener = cb
    return () => {}
  }),
  signInWithEmailAndPassword: (...args: any[]) => mockState.signInWithEmailAndPassword(...args),
  createUserWithEmailAndPassword: (...args: any[]) => mockState.createUserWithEmailAndPassword(...args),
  sendEmailVerification: (...args: any[]) => mockState.sendEmailVerification(...args),
  signInWithPopup: vi.fn(),
  GoogleAuthProvider: class {},
  updateProfile: (...args: any[]) => mockState.updateProfile(...args),
  signOut: (...args: any[]) => mockState.signOut(...args),
}))

import { FROST_AUTH_RELOGIN_V2_KEY, useFrostAuth } from './frostAuth'

function makeFirebaseUser(overrides: Partial<any> = {}) {
  const user: any = {
    uid: 'user-verify-1',
    email: 'newplayer@example.com',
    displayName: 'NewPlayer',
    emailVerified: false,
    providerData: [{ providerId: 'password' }],
    reload: vi.fn(async () => {}),
    getIdToken: vi.fn(async () => 'id-tok-1'),
    ...overrides,
  }
  return user
}

describe('frostAuth email verification flow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockState.auth.currentUser = null
    const storageMap = new Map<string, string>([[FROST_AUTH_RELOGIN_V2_KEY, '1']])
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => storageMap.get(k) ?? null,
        setItem: (k: string, v: string) => { storageMap.set(k, v) },
        removeItem: (k: string) => { storageMap.delete(k) },
      },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })
    vi.stubGlobal('document', {
      visibilityState: 'visible',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })
  })

  it('compiles AppFrostAuthGate with verification screen controls', () => {
    const sfc = readFileSync(new URL('../components/AppFrostAuthGate.vue', import.meta.url), 'utf8')
    const { descriptor } = parse(sfc, { filename: 'AppFrostAuthGate.vue' })
    const compiled = compileTemplate({
      source: descriptor.template!.content,
      filename: 'AppFrostAuthGate.vue',
      id: 'app-frost-auth-gate-test',
    })
    expect(compiled.errors).toEqual([])
    expect(descriptor.template!.content).toContain('data-testid="frost-verify-screen"')
    expect(descriptor.template!.content).toContain('data-testid="frost-verify-continue"')
    expect(descriptor.template!.content).toContain('data-testid="frost-verify-resend"')
    expect(descriptor.template!.content).toContain('data-testid="frost-verify-back"')
  })

  it('blocks direct launcher access on sign-up until verification link is clicked', async () => {
    const createdUser = makeFirebaseUser()
    mockState.createUserWithEmailAndPassword.mockImplementation(async () => {
      mockState.auth.currentUser = createdUser
      mockState.authListener?.(createdUser)
      return { user: createdUser }
    })
    mockState.updateProfile.mockResolvedValue(undefined)
    mockState.sendEmailVerification.mockResolvedValue(undefined)
    mockState.signOut.mockImplementation(async () => {
      mockState.auth.currentUser = null
    })

    const auth = useFrostAuth()
    const ok = await auth.registerWithEmail('newplayer@example.com', 'secret123', 'NewPlayer')
    expect(ok).toBe(true)
    expect(mockState.sendEmailVerification).toHaveBeenCalledTimes(1)
    expect(auth.frostUser.value).toBeNull()
    expect(auth.pendingVerificationUser.value?.email).toBe('newplayer@example.com')

    // Manual check while still unverified keeps gate active
    expect(await auth.checkEmailVerification()).toBe(false)
    expect(auth.frostUser.value).toBeNull()

    // Simulate user clicking link in inbox, then refreshing
    createdUser.reload.mockImplementation(async () => {
      createdUser.emailVerified = true
    })
    expect(await auth.checkEmailVerification()).toBe(true)
    expect(auth.pendingVerificationUser.value).toBeNull()
    expect(auth.frostUser.value?.uid).toBe('user-verify-1')

    await auth.cancelPendingVerification()
  })

  it('keeps unverified email/password sign-in on verification screen and supports cancel', async () => {
    const unverifiedUser = makeFirebaseUser({ uid: 'user-verify-2', email: 'pending@example.com' })
    mockState.signInWithEmailAndPassword.mockImplementation(async () => {
      mockState.auth.currentUser = unverifiedUser
      return { user: unverifiedUser }
    })
    mockState.sendEmailVerification.mockResolvedValue(undefined)
    mockState.signOut.mockImplementation(async () => {
      mockState.auth.currentUser = null
    })

    const auth = useFrostAuth()
    const loggedIn = await auth.signInWithEmail('pending@example.com', 'secret123')
    expect(loggedIn).toBe(false)
    expect(auth.frostUser.value).toBeNull()
    expect(auth.pendingVerificationUser.value?.email).toBe('pending@example.com')
    expect(mockState.sendEmailVerification).toHaveBeenCalledTimes(1)

    // Resend immediately inside cooldown returns false without double-sending
    expect(await auth.resendVerificationEmail()).toBe(false)
    expect(mockState.sendEmailVerification).toHaveBeenCalledTimes(1)

    await auth.cancelPendingVerification()
    expect(auth.pendingVerificationUser.value).toBeNull()
    expect(mockState.signOut).toHaveBeenCalledTimes(1)
  })
})
