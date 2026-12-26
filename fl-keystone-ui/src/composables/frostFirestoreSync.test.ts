import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getApps: vi.fn(() => [{ options: { projectId: 'frost-lancher', apiKey: 'test-api-key' } }]),
  acquireFrostRealtimeDb: vi.fn(() => ({})),
  releaseFrostRealtimeDb: vi.fn(),
  getFrostFirestoreDb: vi.fn(async () => ({})),
  rtdbGet: vi.fn(),
}))

vi.mock('firebase/app', () => ({
  getApps: mocks.getApps,
}))

vi.mock('firebase/database', () => ({
  get: mocks.rtdbGet,
  ref: (_db: unknown, path: string) => ({ path }),
}))

vi.mock('./frostAuth', () => ({
  FROST_USERS_FIRESTORE_COLLECTION: 'frostUsers',
  acquireFrostRealtimeDb: mocks.acquireFrostRealtimeDb,
  releaseFrostRealtimeDb: mocks.releaseFrostRealtimeDb,
  getFrostFirestoreDb: mocks.getFrostFirestoreDb,
  deriveFrostFriendCode: (uid: string) => uid.slice(0, 8).toUpperCase(),
}))

import {
  clearFirestoreDiagnosticCache,
  isFirestoreUnavailableError,
  isPermissionDeniedError,
  migrateLegacyRtdbSocialData,
  probeFirestoreServiceDiagnostic,
  resolveFirestoreActionError,
  withFirestoreTimeout,
} from './frostFirestoreSync'

describe('frostFirestoreSync', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    vi.clearAllMocks()
    clearFirestoreDiagnosticCache()
    mocks.getApps.mockReturnValue([{ options: { projectId: 'frost-lancher', apiKey: 'test-api-key' } }])
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem('frost_firestore_social_v1:uid-1')
    }
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('rejects hanging promises after timeout via withFirestoreTimeout', async () => {
    await expect(
      withFirestoreTimeout(new Promise(() => {}), 15, 'Timed out waiting for Firestore.'),
    ).rejects.toThrow('Timed out waiting for Firestore.')
  })

  it('detects disabled Cloud Firestore API (403 ACCESS_DENIED on service) distinctly from rule denials', async () => {
    globalThis.fetch = vi.fn(async () => ({
      ok: false,
      status: 403,
      text: async () => JSON.stringify({
        error: {
          code: 403,
          message: 'Permission denied on the service.',
          status: 'PERMISSION_DENIED',
          details: [{ reason: 'ACCESS_DENIED', metadata: { service: 'firestore.googleapis.com' } }],
        },
      }),
    })) as unknown as typeof fetch

    const diag = await probeFirestoreServiceDiagnostic()
    expect(diag).toContain('Cloud Firestore API is not enabled')
    expect(diag).toContain('frost-lancher')

    const msg = await resolveFirestoreActionError('frostUsers', {
      code: 'unavailable',
      message: 'Failed to get document because the client is offline.',
    })
    expect(msg).toContain('Enable Cloud Firestore in Firebase Console')
  })

  it('reports security rules hint when Firestore service itself is enabled', async () => {
    globalThis.fetch = vi.fn(async () => ({
      ok: false,
      status: 403,
      text: async () => JSON.stringify({
        error: {
          code: 403,
          message: 'Missing or insufficient permissions.',
          status: 'PERMISSION_DENIED',
        },
      }),
    })) as unknown as typeof fetch

    expect(await probeFirestoreServiceDiagnostic()).toBeUndefined()
    const msg = await resolveFirestoreActionError('friendRequests', {
      code: 'permission-denied',
      message: 'Missing or insufficient permissions.',
    })
    expect(msg).toContain('Update Firestore Security Rules in Firebase Console')
  })

  it('detects missing (default) Firestore database on 404 response', async () => {
    globalThis.fetch = vi.fn(async () => ({
      ok: false,
      status: 404,
      text: async () => JSON.stringify({
        error: { code: 404, message: 'The database (default) does not exist for project frost-lancher.' },
      }),
    })) as unknown as typeof fetch

    const diag = await probeFirestoreServiceDiagnostic()
    expect(diag).toContain('has not been created yet')
  })

  it('skips RTDB acquisition in migrateLegacyRtdbSocialData when Firestore service is disabled', async () => {
    globalThis.fetch = vi.fn(async () => ({
      ok: false,
      status: 403,
      text: async () => 'Permission denied on the service. firestore.googleapis.com ACCESS_DENIED',
    })) as unknown as typeof fetch

    const result = await migrateLegacyRtdbSocialData('uid-1')
    expect(result).toContain('Cloud Firestore API is not enabled')
    expect(mocks.acquireFrostRealtimeDb).not.toHaveBeenCalled()
    expect(mocks.rtdbGet).not.toHaveBeenCalled()
  })

  it('classifies permission and unavailable Firestore error shapes cleanly', () => {
    expect(isPermissionDeniedError({ code: 'permission-denied' })).toBe(true)
    expect(isFirestoreUnavailableError({ code: 'unavailable', message: 'client is offline' })).toBe(true)
  })
})
