import { describe, expect, it, vi } from 'vitest'
import type { UserProfile } from '@xmcl/runtime-api'
import {
  FROST_ADMIN_EMAILS,
  FROST_PROFILE_MIGRATION_V1_KEY,
  buildFirestoreOfflinePatchRequest,
  buildRtdbOfflinePatchRequest,
  formatFirebaseAuthError,
  isFrostAdminEmail,
  requiresEmailVerification,
  runOneTimeProfileResetMigration,
  shouldRunOneTimeProfileReset,
} from './frostAuth'

function makeMemoryStorage(initial: Record<string, string> = {}) {
  const map = new Map<string, string>(Object.entries(initial))
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
    removeItem: (key: string) => {
      map.delete(key)
    },
  }
}

function makeUser(id: string): UserProfile {
  return {
    id,
    username: `user-${id}`,
    authority: 'offline',
    selectedProfile: '',
    profiles: {},
    expiredAt: 0,
    invalidated: false,
  }
}

describe('frostAuth helpers', () => {
  it('checks whether one-time profile reset should run', () => {
    expect(shouldRunOneTimeProfileReset(null)).toBe(true)
    expect(shouldRunOneTimeProfileReset('0')).toBe(true)
    expect(shouldRunOneTimeProfileReset('1')).toBe(false)
  })

  it('clears existing profiles once and skips on subsequent startups', async () => {
    const storage = makeMemoryStorage({ selectedUserId: 'u1' })
    const removeUser = vi.fn(async () => {})
    const existing = [makeUser('u1'), makeUser('u2')]

    const ranFirst = await runOneTimeProfileResetMigration(existing, removeUser, storage)
    expect(ranFirst).toBe(true)
    expect(removeUser).toHaveBeenCalledTimes(2)
    expect(storage.getItem('selectedUserId')).toBeNull()
    expect(storage.getItem(FROST_PROFILE_MIGRATION_V1_KEY)).toBe('1')

    const ranSecond = await runOneTimeProfileResetMigration([makeUser('u3')], removeUser, storage)
    expect(ranSecond).toBe(false)
    expect(removeUser).toHaveBeenCalledTimes(2)
  })

  it('formats common Firebase Auth error codes', () => {
    expect(formatFirebaseAuthError({ code: 'auth/invalid-credential' })).toBe('Incorrect email or password.')
    expect(formatFirebaseAuthError({ code: 'auth/email-already-in-use' })).toBe('An account with this email already exists.')
    expect(formatFirebaseAuthError({ code: 'auth/weak-password' })).toBe('Password should be at least 6 characters.')
  })

  it('recognizes only floorfrost@gmail.com as Frost admin', () => {
    expect(FROST_ADMIN_EMAILS).toEqual(['floorfrost@gmail.com'])
    expect(isFrostAdminEmail('floorfrost@gmail.com')).toBe(true)
    expect(isFrostAdminEmail('  FloorFrost@Gmail.COM ')).toBe(true)
    expect(isFrostAdminEmail('other@gmail.com')).toBe(false)
    expect(isFrostAdminEmail('')).toBe(false)
    expect(isFrostAdminEmail(null)).toBe(false)
    expect(isFrostAdminEmail(undefined)).toBe(false)
  })

  it('builds a keepalive Firestore REST PATCH payload for instant offline status on exit', () => {
    const req = buildFirestoreOfflinePatchRequest('uid/123', 'tok-abc', 1_735_000_123_456)
    expect(req.url).toBe(
      'https://firestore.googleapis.com/v1/projects/frost-lancher/databases/(default)/documents/frostUsers/uid%2F123?updateMask.fieldPaths=online&updateMask.fieldPaths=lastSeen',
    )
    expect(req.init.method).toBe('PATCH')
    expect(req.init.keepalive).toBe(true)
    expect(req.init.headers).toEqual({
      Authorization: 'Bearer tok-abc',
      'Content-Type': 'application/json',
    })
    expect(JSON.parse(String(req.init.body))).toEqual({
      fields: {
        online: { booleanValue: false },
        lastSeen: { integerValue: '1735000123456' },
      },
    })
  })

  it('builds a keepalive RTDB REST PATCH payload for instant offline status on exit', () => {
    const req = buildRtdbOfflinePatchRequest('uid/123', 'tok-abc', 1_735_000_123_456)
    expect(req.url).toBe(
      'https://frost-lancher-default-rtdb.asia-southeast1.firebasedatabase.app/frostUsers/uid%2F123.json?auth=tok-abc',
    )
    expect(req.init.method).toBe('PATCH')
    expect(req.init.keepalive).toBe(true)
    expect(req.init.headers).toEqual({
      'Content-Type': 'application/json',
    })
    expect(JSON.parse(String(req.init.body))).toEqual({
      online: false,
      lastSeen: 1735000123456,
    })
  })

  it('requires email verification for new email/password accounts while sparing pre-rollout legacy accounts', () => {
    expect(requiresEmailVerification(null)).toBe(false)
    expect(requiresEmailVerification(undefined)).toBe(false)
    expect(requiresEmailVerification({
      email: 'player@example.com',
      emailVerified: false,
      providerData: [{ providerId: 'password' }] as any,
    })).toBe(true)
    expect(requiresEmailVerification({
      email: 'player@example.com',
      emailVerified: false,
      providerData: [] as any,
      metadata: { creationTime: '2026-12-27T08:00:00.000Z' },
    })).toBe(true)
    expect(requiresEmailVerification({
      email: 'legacy@example.com',
      emailVerified: false,
      providerData: [{ providerId: 'password' }] as any,
      metadata: { creationTime: '2026-12-07T05:25:47.758Z' },
    })).toBe(false)
    expect(requiresEmailVerification({
      email: 'player@example.com',
      emailVerified: true,
      providerData: [{ providerId: 'password' }] as any,
    })).toBe(false)
    expect(requiresEmailVerification({
      email: 'player@gmail.com',
      emailVerified: false,
      providerData: [{ providerId: 'google.com' }] as any,
    })).toBe(false)
  })
})
