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
    sendPasswordResetEmail: vi.fn(),
    verifyPasswordResetCode: vi.fn(),
    confirmPasswordReset: vi.fn(),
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
  sendPasswordResetEmail: (...args: any[]) => mockState.sendPasswordResetEmail(...args),
  verifyPasswordResetCode: (...args: any[]) => mockState.verifyPasswordResetCode(...args),
  confirmPasswordReset: (...args: any[]) => mockState.confirmPasswordReset(...args),
  parseActionCodeURL: (url: string) => {
    try {
      const parsed = new URL(url)
      const code = parsed.searchParams.get('oobCode')
      const mode = parsed.searchParams.get('mode')
      if (!code) return null
      return {
        code,
        operation: mode === 'resetPassword' ? 'PASSWORD_RESET' : mode === 'verifyEmail' ? 'VERIFY_EMAIL' : mode,
      }
    } catch {
      return null
    }
  },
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

  it('compiles AppFrostAuthGate and FrostChangePasswordDialog with forgot/change password controls', () => {
    const gateSfc = readFileSync(new URL('../components/AppFrostAuthGate.vue', import.meta.url), 'utf8')
    const gateParsed = parse(gateSfc, { filename: 'AppFrostAuthGate.vue' })
    const gateCompiled = compileTemplate({
      source: gateParsed.descriptor.template!.content,
      filename: 'AppFrostAuthGate.vue',
      id: 'app-frost-auth-gate-test',
    })
    expect(gateCompiled.errors).toEqual([])
    expect(gateParsed.descriptor.template!.content).toContain('data-testid="frost-verify-screen"')
    expect(gateParsed.descriptor.template!.content).toContain('data-testid="frost-verify-continue"')
    expect(gateParsed.descriptor.template!.content).toContain('data-testid="frost-verify-resend"')
    expect(gateParsed.descriptor.template!.content).toContain('data-testid="frost-verify-back"')
    expect(gateParsed.descriptor.template!.content).toContain('data-testid="frost-auth-forgot-password"')
    expect(gateParsed.descriptor.template!.content).toContain('data-testid="frost-forgot-screen"')
    expect(gateParsed.descriptor.template!.content).toContain('data-testid="frost-forgot-email"')
    expect(gateParsed.descriptor.template!.content).toContain('data-testid="frost-forgot-send"')
    expect(gateParsed.descriptor.template!.content).toContain('data-testid="frost-forgot-sent"')
    expect(gateParsed.descriptor.template!.content).not.toContain('data-testid="frost-forgot-code"')
    expect(gateParsed.descriptor.template!.content).not.toContain('data-testid="frost-forgot-new-password"')

    const changePwSfc = readFileSync(new URL('../components/FrostChangePasswordDialog.vue', import.meta.url), 'utf8')
    const changePwParsed = parse(changePwSfc, { filename: 'FrostChangePasswordDialog.vue' })
    const changePwCompiled = compileTemplate({
      source: changePwParsed.descriptor.template!.content,
      filename: 'FrostChangePasswordDialog.vue',
      id: 'frost-change-password-dialog-test',
    })
    expect(changePwCompiled.errors).toEqual([])
    expect(changePwParsed.descriptor.template!.content).toContain('data-testid="frost-change-password-dialog"')
    expect(changePwParsed.descriptor.template!.content).toContain('data-testid="frost-change-pw-send"')
    expect(changePwParsed.descriptor.template!.content).toContain('data-testid="frost-change-pw-sent"')
    expect(changePwParsed.descriptor.template!.content).toContain('data-testid="frost-change-pw-done"')
    expect(changePwParsed.descriptor.template!.content).not.toContain('data-testid="frost-change-pw-code"')
    expect(changePwParsed.descriptor.template!.content).not.toContain('data-testid="frost-change-pw-new"')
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

  it('sends password reset verification link, enforces cooldown, verifies code, and updates password', async () => {
    const signedInUser = makeFirebaseUser({
      uid: 'user-pw-1',
      email: 'player@example.com',
      emailVerified: true,
    })
    mockState.auth.currentUser = signedInUser
    mockState.sendPasswordResetEmail.mockResolvedValue(undefined)
    mockState.verifyPasswordResetCode.mockResolvedValue('player@example.com')
    mockState.confirmPasswordReset.mockResolvedValue(undefined)
    mockState.signInWithEmailAndPassword.mockResolvedValue({ user: signedInUser })

    const auth = useFrostAuth()

    // Empty email fails cleanly
    expect(await auth.sendPasswordResetVerificationEmail('  ')).toBe(false)
    expect(auth.error.value).toBe('Please enter your email address.')

    // Sends link and activates cooldown
    expect(await auth.sendPasswordResetVerificationEmail('player@example.com')).toBe(true)
    expect(mockState.sendPasswordResetEmail).toHaveBeenCalledWith(mockState.auth, 'player@example.com')
    expect(await auth.sendPasswordResetVerificationEmail('player@example.com')).toBe(false)
    expect(mockState.sendPasswordResetEmail).toHaveBeenCalledTimes(1)

    // Rejects mismatched email when expectedEmail is specified
    const mismatch = await auth.verifyPasswordResetLinkOrCode(
      'https://frost-lancher.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=CODE_OK',
      'someone-else@example.com',
    )
    expect(mismatch).toBeNull()
    expect(auth.error.value).toBe('This verification link belongs to a different email address.')

    // Verifies valid Firebase reset URL for expected email
    const verified = await auth.verifyPasswordResetLinkOrCode(
      'https://frost-lancher.firebaseapp.com/__/auth/action?mode=resetPassword&oobCode=CODE_OK',
      'player@example.com',
    )
    expect(verified).toEqual({ code: 'CODE_OK', email: 'player@example.com' })

    // Completes reset and refreshes signed-in session
    const completed = await auth.completePasswordReset(verified!.code, 'newPass123', {
      expectedEmail: verified!.email,
      refreshSignedInSession: true,
    })
    expect(completed).toBe(true)
    expect(mockState.confirmPasswordReset).toHaveBeenCalledWith(mockState.auth, 'CODE_OK', 'newPass123')
    expect(mockState.signInWithEmailAndPassword).toHaveBeenCalledWith(mockState.auth, 'player@example.com', 'newPass123')

    await auth.signOutFrost()
  })
})
