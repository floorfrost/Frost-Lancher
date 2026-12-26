import { getApps } from 'firebase/app'
import { get as dbGet, ref as dbRef, remove as dbRemove, update as dbUpdate } from 'firebase/database'
import {
  FROST_USERS_FIRESTORE_COLLECTION,
  acquireFrostRealtimeDb,
  deriveFrostFriendCode,
  getFrostFirestoreDb,
  releaseFrostRealtimeDb,
} from './frostAuth'

const FIRESTORE_SOCIAL_MIGRATION_PREFIX = 'frost_firestore_social_v1:'
const LEGACY_DM_MIGRATION_LIMIT = 50
const FIRESTORE_DIAGNOSTIC_TTL_MS = 20_000
export const FROST_FIRESTORE_WRITE_TIMEOUT_MS = 8_000
export const FROST_IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000
export const FROST_ONE_DAY_MS = 24 * 60 * 60 * 1000
export const FROST_CHAT_RESET_LABEL = '12:00 AM IST'

/** Epoch ms of the most recent 00:00:00 IST (UTC+05:30) reset boundary at or before `now`. */
export function getLatestIstMidnightMs(now = Date.now()): number {
  const shifted = now + FROST_IST_OFFSET_MS
  return Math.floor(shifted / FROST_ONE_DAY_MS) * FROST_ONE_DAY_MS - FROST_IST_OFFSET_MS
}

/** Epoch ms of the upcoming 00:00:00 IST (UTC+05:30) reset boundary strictly after `now`. */
export function getNextIstMidnightMs(now = Date.now()): number {
  return getLatestIstMidnightMs(now) + FROST_ONE_DAY_MS
}

/** True when a message timestamp belongs to an earlier IST day and should be deleted. */
export function isDmMessageExpiredForIstDay(sentAt: number, now = Date.now()): boolean {
  return !Number.isFinite(sentAt) || sentAt <= 0 || sentAt < getLatestIstMidnightMs(now)
}

/** Formats remaining time until next 12:00 AM IST as `HHh MMm SSs`. */
export function formatIstResetCountdown(now = Date.now()): string {
  const remainingMs = Math.max(0, getNextIstMidnightMs(now) - now)
  const totalSeconds = Math.ceil(remainingMs / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`
}

const activeMigrations = new Map<string, Promise<string | undefined>>()
let cachedDiagnostic: { at: number; message: string | undefined } | undefined
let activeDiagnosticProbe: Promise<string | undefined> | undefined

function loadFirestore() {
  return import('firebase/firestore')
}

function getMigrationStorageKey(uid: string): string {
  return `${FIRESTORE_SOCIAL_MIGRATION_PREFIX}${uid}`
}

/** Reject a hanging Firestore promise (e.g. queued offline write) once timeoutMs elapses. */
export function withFirestoreTimeout<T>(
  promise: Promise<T>,
  timeoutMs = FROST_FIRESTORE_WRITE_TIMEOUT_MS,
  message = 'Cloud Firestore request timed out.',
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), timeoutMs)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (err) => {
        clearTimeout(timer)
        reject(err)
      },
    )
  })
}

export function isPermissionDeniedError(error: unknown): boolean {
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code ?? '').toLowerCase()
    : ''
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase()
  return (
    code.includes('permission-denied') ||
    msg.includes('permission_denied') ||
    msg.includes('permission denied') ||
    msg.includes('missing or insufficient permissions')
  )
}

export function isFirestoreUnavailableError(error: unknown): boolean {
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code?: unknown }).code ?? '').toLowerCase()
    : ''
  const msg = (error instanceof Error ? error.message : String(error)).toLowerCase()
  return (
    code.includes('unavailable') ||
    code.includes('failed-precondition') ||
    code.includes('deadline-exceeded') ||
    msg.includes('client is offline') ||
    msg.includes('failed to get document') ||
    msg.includes('timed out') ||
    msg.includes('permission denied on the service') ||
    msg.includes('service_disabled')
  )
}

export function formatFirestorePermissionHint(area: string, error: unknown): string {
  if (isPermissionDeniedError(error)) {
    return `Cloud Firestore permission denied for ${area}. Update Firestore Security Rules in Firebase Console to allow authenticated access.`
  }
  return error instanceof Error ? error.message : `Failed to access ${area}.`
}

export function clearFirestoreDiagnosticCache(): void {
  cachedDiagnostic = undefined
  activeDiagnosticProbe = undefined
}

export function peekCachedFirestoreDiagnostic(): string | undefined {
  if (cachedDiagnostic && Date.now() - cachedDiagnostic.at < FIRESTORE_DIAGNOSTIC_TTL_MS) {
    return cachedDiagnostic.message
  }
  return undefined
}

/**
 * Inspect whether Cloud Firestore is enabled and initialized for the active Firebase project.
 * Returns a specific setup diagnostic string when disabled/uncreated, or undefined if healthy / rules-only.
 */
export async function probeFirestoreServiceDiagnostic(forceRefresh = false): Promise<string | undefined> {
  if (!forceRefresh && cachedDiagnostic && Date.now() - cachedDiagnostic.at < FIRESTORE_DIAGNOSTIC_TTL_MS) {
    return cachedDiagnostic.message
  }
  if (activeDiagnosticProbe) return activeDiagnosticProbe

  activeDiagnosticProbe = (async () => {
    if (typeof fetch !== 'function' || getApps().length === 0) return undefined
    const opts = getApps()[0]?.options as { projectId?: string; apiKey?: string } | undefined
    const projectId = typeof opts?.projectId === 'string' ? opts.projectId.trim() : ''
    if (!projectId) return undefined

    const keyQuery = typeof opts?.apiKey === 'string' && opts.apiKey.trim()
      ? `?key=${encodeURIComponent(opts.apiKey.trim())}`
      : ''
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/ownerUpdates/latest${keyQuery}`
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : undefined
    const abortTimer = controller ? setTimeout(() => controller.abort(), 4_000) : undefined
    try {
      const response = await fetch(url, {
        cache: 'no-store',
        ...(controller ? { signal: controller.signal } : {}),
      })
      if (response.ok) {
        cachedDiagnostic = { at: Date.now(), message: undefined }
        return undefined
      }
      const body = (await response.text().catch(() => '')).toLowerCase()
      let diagnostic: string | undefined
      if (
        body.includes('permission denied on the service') ||
        body.includes('service_disabled') ||
        (body.includes('access_denied') && body.includes('firestore.googleapis.com')) ||
        body.includes('api has not been used')
      ) {
        diagnostic = `Cloud Firestore API is not enabled for Firebase project "${projectId}". Enable Cloud Firestore in Firebase Console (Build -> Firestore Database -> Create database) and publish Security Rules.`
      } else if (response.status === 404 || body.includes('does not exist')) {
        diagnostic = `Cloud Firestore database "(default)" has not been created yet in Firebase Console for project "${projectId}". Open Build -> Firestore Database -> Create database.`
      }
      cachedDiagnostic = { at: Date.now(), message: diagnostic }
      return diagnostic
    } catch {
      return undefined
    } finally {
      if (abortTimer !== undefined) clearTimeout(abortTimer)
      activeDiagnosticProbe = undefined
    }
  })()

  return activeDiagnosticProbe
}

export async function resolveFirestoreActionError(area: string, error: unknown): Promise<string> {
  if (isFirestoreUnavailableError(error) || isPermissionDeniedError(error)) {
    const serviceDiagnostic = await probeFirestoreServiceDiagnostic()
    if (serviceDiagnostic) {
      return serviceDiagnostic
    }
  }
  return formatFirestorePermissionHint(area, error)
}

function normalizeUserRecord(uid: string, raw: Record<string, unknown>) {
  const email = typeof raw.email === 'string' ? raw.email.trim() : ''
  const fallbackName = email.split('@')[0]?.trim() || 'Player'
  const displayName = (typeof raw.displayName === 'string' && raw.displayName.trim()) || fallbackName
  return {
    uid,
    displayName,
    displayNameLower: (typeof raw.displayNameLower === 'string' && raw.displayNameLower.trim()) || displayName.toLowerCase(),
    email,
    emailLower: (typeof raw.emailLower === 'string' && raw.emailLower.trim()) || email.toLowerCase(),
    friendCode: (typeof raw.friendCode === 'string' && raw.friendCode.trim()) || deriveFrostFriendCode(uid),
    photoURL: typeof raw.photoURL === 'string' ? raw.photoURL : '',
    updatedAt: typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : Date.now(),
    online: raw.online === true,
    ...(typeof raw.lastSeen === 'number' && Number.isFinite(raw.lastSeen) ? { lastSeen: raw.lastSeen } : {}),
  }
}

function extractChatMemberUids(chatKey: string, meta: Record<string, unknown> | null | undefined, uid: string): string[] {
  const rawMembers = meta?.members
  if (Array.isArray(rawMembers)) {
    const valid = rawMembers.filter((m): m is string => typeof m === 'string' && Boolean(m))
    if (valid.length >= 2) return Array.from(new Set(valid)).sort()
  } else if (rawMembers && typeof rawMembers === 'object') {
    const keys = Object.keys(rawMembers).filter((k) => Boolean((rawMembers as Record<string, unknown>)[k]))
    if (keys.length >= 2) return keys.sort()
  }
  if (chatKey.startsWith('dm__')) {
    const parts = chatKey.slice(4).split('__').filter(Boolean)
    if (parts.length === 2) return parts.sort()
  }
  return [uid]
}

/**
 * One-time per-user backfill of legacy RTDB friends, profiles, and recent DM history
 * into Cloud Firestore, immediately releasing RTDB afterwards so normal launches use 0 RTDB sockets.
 */
export async function migrateLegacyRtdbSocialData(uid: string): Promise<string | undefined> {
  if (!uid) return undefined
  if (typeof window !== 'undefined' && window.localStorage.getItem(getMigrationStorageKey(uid)) === '1') {
    return undefined
  }
  const existing = activeMigrations.get(uid)
  if (existing) return existing

  const task = (async (): Promise<string | undefined> => {
    const serviceDiagnostic = await probeFirestoreServiceDiagnostic()
    if (serviceDiagnostic) {
      activeMigrations.delete(uid)
      return serviceDiagnostic
    }

    const consumerId = `rtdb-firestore-migration:${uid}`
    const rtdb = acquireFrostRealtimeDb(consumerId)
    let hadFailure = false
    const writeWithGuard = async (promise: Promise<void>) => {
      try {
        await withFirestoreTimeout(promise, FROST_FIRESTORE_WRITE_TIMEOUT_MS, 'Timed out migrating record to Cloud Firestore.')
      } catch (err) {
        hadFailure = true
        if (isPermissionDeniedError(err) || isFirestoreUnavailableError(err)) {
          return
        }
      }
    }

    try {
      const [db, { collection, doc, getDoc, getDocs, limit, query, setDoc }] = await Promise.all([
        getFrostFirestoreDb(),
        loadFirestore(),
      ])

      const [selfSnap, relationsSnap, userChatsSnap] = await Promise.all([
        withFirestoreTimeout(dbGet(dbRef(rtdb, `frostUsers/${uid}`)), 6_000, 'RTDB timeout').catch(() => undefined),
        withFirestoreTimeout(dbGet(dbRef(rtdb, 'friendRequests')), 6_000, 'RTDB timeout').catch(() => undefined),
        withFirestoreTimeout(dbGet(dbRef(rtdb, `frostUserChats/${uid}`)), 6_000, 'RTDB timeout').catch(() => undefined),
      ])

      if (selfSnap?.exists()) {
        const selfVal = selfSnap.val() as Record<string, unknown> | null
        if (selfVal && typeof selfVal === 'object') {
          await writeWithGuard(
            setDoc(doc(db, FROST_USERS_FIRESTORE_COLLECTION, uid), normalizeUserRecord(uid, selfVal), { merge: true }),
          )
        }
      }

      if (!hadFailure) {
        const rawRelations = relationsSnap?.val() as Record<string, Record<string, unknown>> | null | undefined
        if (rawRelations && typeof rawRelations === 'object') {
          const relatedFriendUids = new Set<string>()
          for (const [pairId, entry] of Object.entries(rawRelations)) {
            if (!entry || typeof entry !== 'object') continue
            const fromUid = typeof entry.fromUid === 'string' ? entry.fromUid : ''
            const toUid = typeof entry.toUid === 'string' ? entry.toUid : ''
            const rawParts = Array.isArray(entry.participants)
              ? entry.participants.filter((p): p is string => typeof p === 'string' && Boolean(p))
              : [fromUid, toUid].filter(Boolean)
            if (!rawParts.includes(uid) && fromUid !== uid && toUid !== uid) continue

            const targetDocRef = doc(db, 'friendRequests', pairId)
            const fsRelSnap = await withFirestoreTimeout(getDoc(targetDocRef), 6_000, 'Firestore timeout').catch(() => undefined)
            if (!fsRelSnap?.exists()) {
              await writeWithGuard(
                setDoc(
                  targetDocRef,
                  {
                    ...entry,
                    participants: Array.from(new Set(rawParts)).sort(),
                  },
                  { merge: true },
                ),
              )
            }
            for (const participantUid of rawParts) {
              if (participantUid && participantUid !== uid) {
                relatedFriendUids.add(participantUid)
              }
            }
          }

          await Promise.all(
            Array.from(relatedFriendUids).map(async (friendUid) => {
              const fsUserRef = doc(db, FROST_USERS_FIRESTORE_COLLECTION, friendUid)
              const fsUserSnap = await withFirestoreTimeout(getDoc(fsUserRef), 6_000, 'Firestore timeout').catch(() => undefined)
              if (fsUserSnap?.exists()) return
              const rtdbFriendSnap = await withFirestoreTimeout(dbGet(dbRef(rtdb, `frostUsers/${friendUid}`)), 6_000, 'RTDB timeout').catch(() => undefined)
              const rtdbFriendVal = rtdbFriendSnap?.val() as Record<string, unknown> | null | undefined
              if (rtdbFriendVal && typeof rtdbFriendVal === 'object') {
                await writeWithGuard(
                  setDoc(fsUserRef, normalizeUserRecord(friendUid, rtdbFriendVal), { merge: true }),
                )
              }
            }),
          )
        }
      }

      if (!hadFailure) {
        const rawUserChats = userChatsSnap?.val() as Record<string, unknown> | null | undefined
        if (rawUserChats && typeof rawUserChats === 'object') {
          const chatKeys = Object.entries(rawUserChats)
            .filter(([, active]) => Boolean(active))
            .map(([chatKey]) => chatKey)

          await Promise.all(
            chatKeys.map(async (chatKey) => {
              const chatDocRef = doc(db, 'frostChats', chatKey)
              const [rtdbMetaSnap, rtdbMsgSnap, fsExistingMsgsSnap] = await Promise.all([
                withFirestoreTimeout(dbGet(dbRef(rtdb, `frostChats/${chatKey}/meta`)), 6_000, 'RTDB timeout').catch(() => undefined),
                withFirestoreTimeout(dbGet(dbRef(rtdb, `frostChats/${chatKey}/messages`)), 6_000, 'RTDB timeout').catch(() => undefined),
                withFirestoreTimeout(getDocs(query(collection(db, 'frostChats', chatKey, 'messages'), limit(1))), 6_000, 'Firestore timeout').catch(() => undefined),
              ])

              const rawMeta = rtdbMetaSnap?.val() as Record<string, unknown> | null | undefined
              const members = extractChatMemberUids(chatKey, rawMeta, uid)
              const nowMs = Date.now()
              const cutoffMs = getLatestIstMidnightMs(nowMs)
              const rawLast = rawMeta?.lastMessage as Record<string, unknown> | null | undefined
              const lastSentAt = typeof rawLast?.sentAt === 'number' ? rawLast.sentAt : 0
              const lastMessageActive = rawLast && !isDmMessageExpiredForIstDay(lastSentAt, nowMs) ? rawLast : undefined

              if (rawMeta && typeof rawMeta === 'object') {
                await writeWithGuard(
                  setDoc(
                    chatDocRef,
                    {
                      kind: rawMeta.kind === 'group' ? 'group' : 'dm',
                      members,
                      createdAt: typeof rawMeta.createdAt === 'number' ? rawMeta.createdAt : nowMs,
                      ...(lastMessageActive ? { lastMessage: lastMessageActive } : {}),
                      ...(rawMeta.readAt && typeof rawMeta.readAt === 'object' ? { readAt: rawMeta.readAt } : {}),
                    },
                    { merge: true },
                  ),
                )
              }

              const rawMsgs = rtdbMsgSnap?.val() as Record<string, Record<string, unknown> | null> | null | undefined
              if (!rawMsgs || typeof rawMsgs !== 'object') return

              const expiredRtdbIds: string[] = []
              const activeEntries: Array<[string, Record<string, unknown>]> = []
              for (const [msgId, msg] of Object.entries(rawMsgs)) {
                if (!msg || typeof msg.sender !== 'string' || typeof msg.content !== 'string') continue
                const sentAt = typeof msg.sentAt === 'number' ? msg.sentAt : 0
                if (sentAt <= 0 || sentAt < cutoffMs) {
                  expiredRtdbIds.push(msgId)
                } else {
                  activeEntries.push([msgId, msg])
                }
              }

              // Scrub any expired legacy RTDB chat messages so old chats don't remain in RTDB storage either.
              if (expiredRtdbIds.length > 0) {
                if (activeEntries.length === 0) {
                  await dbRemove(dbRef(rtdb, `frostChats/${chatKey}/messages`)).catch(() => {})
                  await dbRemove(dbRef(rtdb, `frostChats/${chatKey}/meta/lastMessage`)).catch(() => {})
                } else {
                  const updates: Record<string, null> = {}
                  for (const id of expiredRtdbIds) updates[id] = null
                  await dbUpdate(dbRef(rtdb, `frostChats/${chatKey}/messages`), updates).catch(() => {})
                }
              } else if (rawLast && !lastMessageActive) {
                await dbRemove(dbRef(rtdb, `frostChats/${chatKey}/meta/lastMessage`)).catch(() => {})
              }

              if (fsExistingMsgsSnap && !fsExistingMsgsSnap.empty) return

              const entries = activeEntries
                .sort(([, a], [, b]) => {
                  const ta = typeof a.sentAt === 'number' ? a.sentAt : 0
                  const tb = typeof b.sentAt === 'number' ? b.sentAt : 0
                  return ta - tb
                })
                .slice(-LEGACY_DM_MIGRATION_LIMIT)

              await Promise.all(
                entries.map(async ([msgId, msg]) => {
                  await writeWithGuard(
                    setDoc(
                      doc(db, 'frostChats', chatKey, 'messages', msgId),
                      {
                        sender: msg.sender,
                        content: msg.content,
                        sentAt: typeof msg.sentAt === 'number' ? msg.sentAt : 0,
                        ...(typeof msg.editedAt === 'number' ? { editedAt: msg.editedAt } : {}),
                      },
                      { merge: true },
                    ),
                  )
                }),
              )
            }),
          )
        }
      }

      if (!hadFailure && typeof window !== 'undefined') {
        window.localStorage.setItem(getMigrationStorageKey(uid), '1')
      }
      return hadFailure ? await probeFirestoreServiceDiagnostic() : undefined
    } catch (err) {
      return resolveFirestoreActionError('frostUsers', err)
    } finally {
      releaseFrostRealtimeDb(consumerId)
      activeMigrations.delete(uid)
    }
  })()

  activeMigrations.set(uid, task)
  return task
}
