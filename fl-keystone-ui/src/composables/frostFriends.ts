import {
  get as dbGet,
  onValue,
  ref as dbRef,
  remove as dbRemove,
  runTransaction,
  set as dbSet,
  update as dbUpdate,
  type Unsubscribe,
} from 'firebase/database'
import type { Unsubscribe as FirestoreUnsubscribe } from 'firebase/firestore'
import { computed, readonly, ref, watch } from 'vue'
import {
  FROST_USERS_FIRESTORE_COLLECTION,
  acquireFrostRealtimeDb,
  deriveFrostFriendCode,
  getFrostFirestoreDb,
  releaseFrostRealtimeDb,
  useFrostAuth,
} from './frostAuth'
import {
  FROST_FIRESTORE_WRITE_TIMEOUT_MS,
  formatFirestorePermissionHint,
  migrateLegacyRtdbSocialData,
  peekCachedFirestoreDiagnostic,
  resolveFirestoreActionError,
  withFirestoreTimeout,
} from './frostFirestoreSync'

export const FROST_FRIEND_REQUESTS_FIRESTORE_COLLECTION = 'friendRequests'
export const FROST_ONLINE_STALE_MS = 10 * 60_000
const FIRESTORE_IN_CHUNK_SIZE = 30
const PRESENCE_STALE_TICK_MS = 60_000

let firestoreModulePromise: Promise<typeof import('firebase/firestore')> | undefined

function loadFirestore() {
  if (!firestoreModulePromise) {
    firestoreModulePromise = import('firebase/firestore')
  }
  return firestoreModulePromise
}

export function normalizeFrostTimestamp(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (value && typeof value === 'object' && 'toMillis' in value && typeof (value as { toMillis?: unknown }).toMillis === 'function') {
    const ms = (value as { toMillis: () => number }).toMillis()
    return Number.isFinite(ms) ? ms : undefined
  }
  return undefined
}

export interface FrostUserProfile {
  uid: string
  displayName: string
  displayNameLower: string
  email: string
  emailLower: string
  friendCode: string
  photoURL?: string
  updatedAt: number
  online?: boolean
  lastSeen?: number
}

export type FrostFriendRequestStatus = 'pending' | 'accepted'

export interface FrostFriendRelation {
  id: string
  participants: string[]
  fromUid: string
  fromName: string
  fromEmail: string
  fromCode: string
  toUid: string
  toName: string
  toEmail: string
  toCode: string
  status: FrostFriendRequestStatus
  createdAt: number
  updatedAt: number
}

export interface FrostFriendSummary {
  requestId: string
  uid: string
  displayName: string
  email: string
  friendCode: string
  online: boolean
  lastSeen?: number
}

export interface FrostHostedServerInfo {
  motd: string
  instanceName?: string
  software?: string
  mcVersion?: string
  port?: number
  directAddress?: string
  lanAddress?: string
  active: boolean
  ready?: boolean
  status?: string
  updatedAt: number
}

export interface FrostGroupInvite {
  roomId: string
  name: string
  hostUid: string
  hostName: string
  status: 'open' | 'waiting-master' | 'closed'
  maxPeers: number
  hostedServer?: FrostHostedServerInfo | null
  updatedAt: number
}

export function getFriendPairId(uidA: string, uidB: string): string {
  return [uidA, uidB].sort().join('__')
}

export function normalizeFriendSearchCode(rawQuery: string): string {
  return rawQuery.trim().replace(/^[#@]+/, '').replace(/[\s-]+/g, '').toUpperCase()
}

export function filterFrostUserProfiles(
  raw: Record<string, FrostUserProfile> | null | undefined,
  myUid: string,
  rawQuery: string,
  directoryByUid: Record<string, FrostUserProfile> = {},
): FrostUserProfile[] {
  const q = rawQuery.trim()
  if (!raw || !q) return []

  const lower = q.toLowerCase()
  const normalizedCode = normalizeFriendSearchCode(q)
  const ranked: Array<{ rank: number; online: boolean; profile: FrostUserProfile }> = []

  for (const rawProfile of Object.values(raw)) {
    if (!rawProfile?.uid || rawProfile.uid === myUid) continue
    const live = directoryByUid[rawProfile.uid]
    const merged: FrostUserProfile = {
      ...rawProfile,
      ...live,
      friendCode: live?.friendCode || rawProfile.friendCode || deriveFrostFriendCode(rawProfile.uid),
    }

    const effectiveCode = merged.friendCode.toUpperCase()
    const codeExact = Boolean(normalizedCode) && effectiveCode === normalizedCode
    const codePrefix = normalizedCode.length >= 4 && effectiveCode.startsWith(normalizedCode)
    const emailMatch = (merged.emailLower || merged.email?.toLowerCase() || '') === lower
    const nameMatch = (merged.displayNameLower || merged.displayName?.toLowerCase() || '').includes(lower)

    if (!codeExact && !codePrefix && !emailMatch && !nameMatch) continue

    const rank = codeExact ? 0 : emailMatch ? 1 : codePrefix ? 2 : 3
    ranked.push({
      rank,
      online: isFrostUserOnline(merged),
      profile: merged,
    })
  }

  ranked.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank
    if (a.online !== b.online) return a.online ? -1 : 1
    return (a.profile.displayName || '').localeCompare(b.profile.displayName || '')
  })

  return ranked.slice(0, 15).map((item) => item.profile)
}

export function isFrostUserOnline(
  profile?: Pick<FrostUserProfile, 'online' | 'lastSeen'> | null,
  now?: number,
): boolean {
  if (profile?.online !== true) return false
  if (now !== undefined && typeof profile.lastSeen === 'number' && Number.isFinite(profile.lastSeen)) {
    return now - profile.lastSeen <= FROST_ONLINE_STALE_MS
  }
  return true
}

export function sortUserProfilesOnlineFirst(
  profiles: FrostUserProfile[],
  directoryByUid: Record<string, FrostUserProfile> = {},
  now?: number,
): FrostUserProfile[] {
  return profiles
    .map((profile) => {
      const live = directoryByUid[profile.uid]
      return live ? { ...profile, ...live } : profile
    })
    .sort((a, b) => {
      const onlineA = isFrostUserOnline(a, now)
      const onlineB = isFrostUserOnline(b, now)
      if (onlineA !== onlineB) return onlineA ? -1 : 1
      return a.displayName.localeCompare(b.displayName)
    })
}

export function classifyFriendRelations(
  relations: FrostFriendRelation[],
  myUid: string,
  directoryByUid: Record<string, Pick<FrostUserProfile, 'displayName' | 'online' | 'lastSeen'>> = {},
  now?: number,
): {
  friends: FrostFriendSummary[]
  incomingRequests: FrostFriendRelation[]
  outgoingRequests: FrostFriendRelation[]
} {
  const friends: FrostFriendSummary[] = []
  const incomingRequests: FrostFriendRelation[] = []
  const outgoingRequests: FrostFriendRelation[] = []

  for (const relation of relations) {
    if (relation.status === 'accepted') {
      const isFromMe = relation.fromUid === myUid
      const friendUid = isFromMe ? relation.toUid : relation.fromUid
      const liveProfile = directoryByUid[friendUid]
      const friendName = liveProfile?.displayName || (isFromMe ? relation.toName : relation.fromName)
      const friendEmail = isFromMe ? relation.toEmail : relation.fromEmail
      const friendCode = isFromMe
        ? (relation.toCode || deriveFrostFriendCode(friendUid))
        : (relation.fromCode || deriveFrostFriendCode(friendUid))
      const summary: FrostFriendSummary = {
        requestId: relation.id,
        uid: friendUid,
        displayName: friendName || friendEmail || friendCode,
        email: friendEmail,
        friendCode,
        online: isFrostUserOnline(liveProfile, now),
        ...(typeof liveProfile?.lastSeen === 'number' ? { lastSeen: liveProfile.lastSeen } : {}),
      }
      friends.push(summary)
    } else if (relation.status === 'pending') {
      if (relation.toUid === myUid) {
        incomingRequests.push(relation)
      } else if (relation.fromUid === myUid) {
        outgoingRequests.push(relation)
      }
    }
  }

  friends.sort((a, b) => {
    if (a.online !== b.online) return a.online ? -1 : 1
    return a.displayName.localeCompare(b.displayName)
  })
  incomingRequests.sort((a, b) => b.updatedAt - a.updatedAt)
  outgoingRequests.sort((a, b) => b.updatedAt - a.updatedAt)

  return { friends, incomingRequests, outgoingRequests }
}

const rawRelations = ref<FrostFriendRelation[]>([])
const usersById = ref<Record<string, FrostUserProfile>>({})
const myGroups = ref<FrostGroupInvite[]>([])
const groupInvites = ref<FrostGroupInvite[]>([])
const roomsById = ref<Record<string, FrostGroupInvite>>({})
const searchResults = ref<FrostUserProfile[]>([])
const searching = ref(false)
const friendsBusy = ref(false)
const friendsError = ref('')
const presenceNow = ref(Date.now())

let watcherStarted = false
let staleTickerTimer: ReturnType<typeof setInterval> | undefined
let friendSyncEpoch = 0
let unsubRelations: FirestoreUnsubscribe | undefined
const unsubFriendProfiles: FirestoreUnsubscribe[] = []
let unsubInvites: Unsubscribe | undefined
const togetherRoomsConsumers = new Set<string>()
const togetherRoomsEnabled = computed(() => togetherRoomsConsumers.size > 0)

function stopFriendProfileListeners() {
  while (unsubFriendProfiles.length > 0) {
    unsubFriendProfiles.pop()?.()
  }
}

function stopTogetherRoomsListener() {
  unsubInvites?.()
  unsubInvites = undefined
  myGroups.value = []
  groupInvites.value = []
  roomsById.value = {}
}

function stopListeners() {
  friendSyncEpoch += 1
  unsubRelations?.()
  unsubRelations = undefined
  stopFriendProfileListeners()
  stopTogetherRoomsListener()
  rawRelations.value = []
  usersById.value = {}
}

export function acquireTogetherRoomsSync(consumerId: string): void {
  togetherRoomsConsumers.add(consumerId)
}

export function releaseTogetherRoomsSync(consumerId: string): void {
  togetherRoomsConsumers.delete(consumerId)
}

function normalizeFirestoreUserProfile(uid: string, raw: Record<string, unknown>): FrostUserProfile {
  const email = typeof raw.email === 'string' ? raw.email : ''
  const displayName = (typeof raw.displayName === 'string' && raw.displayName) || email.split('@')[0] || 'Player'
  return {
    uid: (typeof raw.uid === 'string' && raw.uid) || uid,
    displayName,
    displayNameLower: (typeof raw.displayNameLower === 'string' && raw.displayNameLower) || displayName.toLowerCase(),
    email,
    emailLower: (typeof raw.emailLower === 'string' && raw.emailLower) || email.toLowerCase(),
    friendCode: (typeof raw.friendCode === 'string' && raw.friendCode) || deriveFrostFriendCode(uid),
    ...(typeof raw.photoURL === 'string' && raw.photoURL ? { photoURL: raw.photoURL } : {}),
    updatedAt: normalizeFrostTimestamp(raw.updatedAt) ?? 0,
    online: raw.online === true,
    ...(normalizeFrostTimestamp(raw.lastSeen) !== undefined ? { lastSeen: normalizeFrostTimestamp(raw.lastSeen) } : {}),
  }
}

function isUserInvited(invitedUids: unknown, uid: string): boolean {
  if (Array.isArray(invitedUids)) return invitedUids.includes(uid)
  if (invitedUids && typeof invitedUids === 'object') {
    return Boolean((invitedUids as Record<string, unknown>)[uid])
  }
  return false
}

export type RawTogetherRoomRecord = Partial<FrostGroupInvite> & {
  status?: string
  invitedUids?: unknown
}

/** Split Firebase `togetherRooms` into owned saved groups (including offline/closed ones) and active friend invites. */
export function classifyTogetherRooms(
  raw: Record<string, RawTogetherRoomRecord> | null | undefined,
  myUid: string,
): {
  myGroups: FrostGroupInvite[]
  groupInvites: FrostGroupInvite[]
  roomsById: Record<string, FrostGroupInvite>
} {
  if (!raw || !myUid) {
    return { myGroups: [], groupInvites: [], roomsById: {} }
  }
  const owned: FrostGroupInvite[] = []
  const invites: FrostGroupInvite[] = []
  const byId: Record<string, FrostGroupInvite> = {}

  for (const [roomId, data] of Object.entries(raw)) {
    if (!data) continue
    const summary: FrostGroupInvite = {
      roomId,
      name: data.name || `Group ${roomId}`,
      hostUid: data.hostUid || '',
      hostName: data.hostName || 'Friend',
      status: (data.status as FrostGroupInvite['status']) || 'open',
      maxPeers: typeof data.maxPeers === 'number' ? data.maxPeers : 8,
      hostedServer: data.hostedServer ?? null,
      updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : 0,
    }
    byId[roomId] = summary
    if (summary.hostUid === myUid) {
      owned.push(summary)
    } else if (summary.status !== 'closed' && isUserInvited(data.invitedUids, myUid)) {
      invites.push(summary)
    }
  }

  owned.sort((a, b) => b.updatedAt - a.updatedAt)
  invites.sort((a, b) => b.updatedAt - a.updatedAt)
  return { myGroups: owned, groupInvites: invites, roomsById: byId }
}

export function useFrostFriends() {
  const { frostUser } = useFrostAuth()

  async function syncFriendProfileListeners(friendUids: string[], epoch: number) {
    stopFriendProfileListeners()
    const uniqueUids = Array.from(new Set(friendUids.filter(Boolean)))
    if (uniqueUids.length === 0) return

    try {
      const [db, { collection, onSnapshot, query, where }] = await Promise.all([
        getFrostFirestoreDb(),
        loadFirestore(),
      ])
      if (epoch !== friendSyncEpoch) return

      for (let i = 0; i < uniqueUids.length; i += FIRESTORE_IN_CHUNK_SIZE) {
        const chunk = uniqueUids.slice(i, i + FIRESTORE_IN_CHUNK_SIZE)
        const unsub = onSnapshot(
          query(collection(db, FROST_USERS_FIRESTORE_COLLECTION), where('uid', 'in', chunk)),
          (snap) => {
            if (epoch !== friendSyncEpoch) return
            const next = { ...usersById.value }
            for (const docSnap of snap.docs) {
              const data = docSnap.data() as Record<string, unknown>
              const profile = normalizeFirestoreUserProfile(docSnap.id, data)
              next[profile.uid] = profile
            }
            usersById.value = next
          },
          () => {
            // Non-fatal if friend profile lookup fails offline
          },
        )
        unsubFriendProfiles.push(unsub)
      }
    } catch {
      // Non-fatal if Firestore unavailable
    }
  }

  if (!watcherStarted) {
    watcherStarted = true
    if (typeof window !== 'undefined' && staleTickerTimer === undefined) {
      staleTickerTimer = setInterval(() => {
        presenceNow.value = Date.now()
      }, PRESENCE_STALE_TICK_MS)
    }

    watch(
      frostUser,
      (user) => {
        stopListeners()
        friendsError.value = ''
        if (!user?.uid) return
        const epoch = friendSyncEpoch

        void migrateLegacyRtdbSocialData(user.uid).then((diag) => {
          if (diag && epoch === friendSyncEpoch && !friendsError.value) {
            friendsError.value = diag
          }
        })

        void Promise.all([getFrostFirestoreDb(), loadFirestore()])
          .then(([db, { collection, onSnapshot, query, where }]) => {
            if (epoch !== friendSyncEpoch) return
            unsubRelations = onSnapshot(
              query(
                collection(db, FROST_FRIEND_REQUESTS_FIRESTORE_COLLECTION),
                where('participants', 'array-contains', user.uid),
              ),
              (snapshot) => {
                if (epoch !== friendSyncEpoch) return
                const list: FrostFriendRelation[] = []
                for (const docSnap of snapshot.docs) {
                  const entry = docSnap.data() as Partial<FrostFriendRelation> | undefined
                  if (!entry || !entry.fromUid || !entry.toUid) continue
                  const participants = Array.isArray(entry.participants)
                    ? entry.participants
                    : [entry.fromUid, entry.toUid].filter(Boolean)
                  if (!participants.includes(user.uid) && entry.fromUid !== user.uid && entry.toUid !== user.uid) {
                    continue
                  }
                  list.push({
                    id: docSnap.id,
                    participants,
                    fromUid: entry.fromUid,
                    fromName: entry.fromName || 'Player',
                    fromEmail: entry.fromEmail || '',
                    fromCode: entry.fromCode || deriveFrostFriendCode(entry.fromUid),
                    toUid: entry.toUid,
                    toName: entry.toName || 'Player',
                    toEmail: entry.toEmail || '',
                    toCode: entry.toCode || deriveFrostFriendCode(entry.toUid),
                    status: entry.status === 'accepted' ? 'accepted' : 'pending',
                    createdAt: normalizeFrostTimestamp(entry.createdAt) ?? 0,
                    updatedAt: normalizeFrostTimestamp(entry.updatedAt) ?? 0,
                  })
                }
                rawRelations.value = list
              },
              (err) => {
                friendsError.value = formatFirestorePermissionHint('friendRequests', err)
              },
            )
          })
          .catch((err) => {
            friendsError.value = formatFirestorePermissionHint('friendRequests', err)
          })
      },
      { immediate: true },
    )

    watch(
      [frostUser, togetherRoomsEnabled] as const,
      ([user, enabled], prev) => {
        const wasEnabled = prev?.[1] ?? false
        stopTogetherRoomsListener()
        if (wasEnabled && !enabled) {
          releaseFrostRealtimeDb('together-rooms')
        }
        if (!user?.uid || !enabled) return
        try {
          const rtdb = acquireFrostRealtimeDb('together-rooms')
          unsubInvites = onValue(
            dbRef(rtdb, 'togetherRooms'),
            (snapshot) => {
              const raw = snapshot.val() as Record<string, RawTogetherRoomRecord> | null
              const parsed = classifyTogetherRooms(raw, user.uid)
              myGroups.value = parsed.myGroups
              groupInvites.value = parsed.groupInvites
              roomsById.value = parsed.roomsById
            },
            (err) => {
              friendsError.value = err.message || 'Could not sync group invites from Firebase.'
            },
          )
        } catch (err) {
          friendsError.value = err instanceof Error ? err.message : 'Firebase unavailable.'
        }
      },
      { immediate: true },
    )
  }

  const myUid = computed(() => frostUser.value?.uid || '')
  const myFriendCode = computed(() => (myUid.value ? deriveFrostFriendCode(myUid.value) : ''))

  const acceptedFriendUidsKey = computed(() => {
    if (!myUid.value) return ''
    const ids = new Set<string>()
    for (const rel of rawRelations.value) {
      if (rel.status !== 'accepted') continue
      const peerUid = rel.fromUid === myUid.value ? rel.toUid : rel.fromUid
      if (peerUid) ids.add(peerUid)
    }
    return Array.from(ids).sort().join(',')
  })

  watch(
    acceptedFriendUidsKey,
    (key) => {
      if (!myUid.value || !key) {
        stopFriendProfileListeners()
        return
      }
      void syncFriendProfileListeners(key.split(','), friendSyncEpoch)
    },
    { immediate: true },
  )

  const classified = computed(() =>
    myUid.value
      ? classifyFriendRelations(rawRelations.value, myUid.value, usersById.value, presenceNow.value)
      : { friends: [], incomingRequests: [], outgoingRequests: [] },
  )

  const friends = computed(() => classified.value.friends)
  const onlineFriendsCount = computed(() => friends.value.filter((f) => f.online).length)
  const liveSearchResults = computed(() => sortUserProfilesOnlineFirst(searchResults.value, usersById.value, presenceNow.value))
  const incomingRequests = computed(() => classified.value.incomingRequests)
  const outgoingRequests = computed(() => classified.value.outgoingRequests)

  function isUserOnline(uid: string): boolean {
    return isFrostUserOnline(usersById.value[uid], presenceNow.value)
  }

  function getRelationWith(targetUid: string): FrostFriendRelation | undefined {
    const pairId = myUid.value ? getFriendPairId(myUid.value, targetUid) : ''
    return rawRelations.value.find((r) => r.id === pairId)
  }

  async function searchUsers(rawQuery: string): Promise<FrostUserProfile[]> {
    const q = rawQuery.trim()
    friendsError.value = ''
    if (!q) {
      searchResults.value = []
      return []
    }
    if (!myUid.value) {
      friendsError.value = 'Please sign in with your Frost account to search friends.'
      return []
    }
    const cachedServiceIssue = peekCachedFirestoreDiagnostic()
    if (cachedServiceIssue) {
      friendsError.value = cachedServiceIssue
      searchResults.value = []
      return []
    }
    searching.value = true
    try {
      const [db, { collection, endAt, getDocs, getDocsFromServer, limit, orderBy, query, startAt, where }] = await Promise.all([
        getFrostFirestoreDb(),
        loadFirestore(),
      ])
      const readDocs = getDocsFromServer ?? getDocs
      const usersCol = collection(db, FROST_USERS_FIRESTORE_COLLECTION)
      const lower = q.toLowerCase()
      const normalizedCode = normalizeFriendSearchCode(q)
      const queryList = []

      if (normalizedCode) {
        queryList.push(
          withFirestoreTimeout(
            readDocs(query(usersCol, where('friendCode', '==', normalizedCode), limit(10))),
            FROST_FIRESTORE_WRITE_TIMEOUT_MS,
            'Timed out searching players in Cloud Firestore.',
          ),
        )
        if (normalizedCode.length >= 4 && normalizedCode.length < 8) {
          queryList.push(
            withFirestoreTimeout(
              readDocs(query(usersCol, orderBy('friendCode'), startAt(normalizedCode), endAt(`${normalizedCode}\uf8ff`), limit(10))),
              FROST_FIRESTORE_WRITE_TIMEOUT_MS,
              'Timed out searching players in Cloud Firestore.',
            ),
          )
        }
      }
      if (lower.includes('@')) {
        queryList.push(
          withFirestoreTimeout(
            readDocs(query(usersCol, where('emailLower', '==', lower), limit(10))),
            FROST_FIRESTORE_WRITE_TIMEOUT_MS,
            'Timed out searching players in Cloud Firestore.',
          ),
        )
      }
      queryList.push(
        withFirestoreTimeout(
          readDocs(query(usersCol, orderBy('displayNameLower'), startAt(lower), endAt(`${lower}\uf8ff`), limit(15))),
          FROST_FIRESTORE_WRITE_TIMEOUT_MS,
          'Timed out searching players in Cloud Firestore.',
        ),
      )

      const settled = await Promise.allSettled(queryList)
      const rawMap: Record<string, FrostUserProfile> = {}
      let anySucceeded = false
      let firstError: unknown

      for (const item of settled) {
        if (item.status === 'fulfilled') {
          anySucceeded = true
          for (const docSnap of item.value.docs) {
            const profile = normalizeFirestoreUserProfile(docSnap.id, docSnap.data() as Record<string, unknown>)
            rawMap[profile.uid] = profile
          }
        } else if (!firstError) {
          firstError = item.reason
        }
      }

      if (!anySucceeded && firstError) {
        throw firstError
      }

      if (Object.keys(rawMap).length > 0) {
        usersById.value = {
          ...usersById.value,
          ...rawMap,
        }
      }
      const results = filterFrostUserProfiles(rawMap, myUid.value, q, usersById.value)
      searchResults.value = results
      return results
    } catch (err) {
      friendsError.value = await resolveFirestoreActionError('frostUsers', err)
      return []
    } finally {
      searching.value = false
    }
  }

  async function sendFriendRequest(target: FrostUserProfile): Promise<void> {
    const user = frostUser.value
    if (!user?.uid) throw new Error('Sign in with your Frost account first.')
    if (target.uid === user.uid) return
    friendsBusy.value = true
    friendsError.value = ''
    try {
      const existing = getRelationWith(target.uid)
      if (existing?.status === 'accepted') return
      if (existing?.status === 'pending' && existing.toUid === user.uid) {
        await acceptFriendRequest(existing.id)
        return
      }
      const [db, { doc, setDoc }] = await Promise.all([getFrostFirestoreDb(), loadFirestore()])
      const pairId = getFriendPairId(user.uid, target.uid)
      const now = Date.now()
      const myName = user.displayName?.trim() || user.email?.split('@')[0] || 'Player'
      const myEmail = user.email?.trim() || ''
      const relation: Omit<FrostFriendRelation, 'id'> = {
        participants: [user.uid, target.uid].sort(),
        fromUid: user.uid,
        fromName: myName,
        fromEmail: myEmail,
        fromCode: deriveFrostFriendCode(user.uid),
        toUid: target.uid,
        toName: target.displayName || target.email || target.friendCode,
        toEmail: target.email || '',
        toCode: target.friendCode || deriveFrostFriendCode(target.uid),
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      }
      await withFirestoreTimeout(
        setDoc(doc(db, FROST_FRIEND_REQUESTS_FIRESTORE_COLLECTION, pairId), relation),
        FROST_FIRESTORE_WRITE_TIMEOUT_MS,
        'Timed out sending friend request to Cloud Firestore.',
      )
    } catch (err) {
      const message = await resolveFirestoreActionError('friendRequests', err)
      friendsError.value = message
      throw new Error(message)
    } finally {
      friendsBusy.value = false
    }
  }

  async function acceptFriendRequest(requestId: string): Promise<void> {
    friendsBusy.value = true
    friendsError.value = ''
    try {
      const [db, { doc, updateDoc }] = await Promise.all([getFrostFirestoreDb(), loadFirestore()])
      await withFirestoreTimeout(
        updateDoc(doc(db, FROST_FRIEND_REQUESTS_FIRESTORE_COLLECTION, requestId), {
          status: 'accepted',
          updatedAt: Date.now(),
        }),
        FROST_FIRESTORE_WRITE_TIMEOUT_MS,
        'Timed out accepting friend request in Cloud Firestore.',
      )
    } catch (err) {
      const message = await resolveFirestoreActionError('friendRequests', err)
      friendsError.value = message
      throw new Error(message)
    } finally {
      friendsBusy.value = false
    }
  }

  async function removeFriendOrRequest(requestId: string): Promise<void> {
    friendsBusy.value = true
    friendsError.value = ''
    try {
      const [db, { deleteDoc, doc }] = await Promise.all([getFrostFirestoreDb(), loadFirestore()])
      await withFirestoreTimeout(
        deleteDoc(doc(db, FROST_FRIEND_REQUESTS_FIRESTORE_COLLECTION, requestId)),
        FROST_FIRESTORE_WRITE_TIMEOUT_MS,
        'Timed out removing friend request in Cloud Firestore.',
      )
    } catch (err) {
      const message = await resolveFirestoreActionError('friendRequests', err)
      friendsError.value = message
      throw new Error(message)
    } finally {
      friendsBusy.value = false
    }
  }

  async function inviteFriendToGroup(roomId: string, friendUid: string, groupName?: string): Promise<void> {
    const user = frostUser.value
    if (!user?.uid || !roomId) return
    friendsError.value = ''
    const consumerId = `invite-group:${roomId}`
    try {
      const rtdb = acquireFrostRealtimeDb(consumerId)
      const hostName = user.displayName?.trim() || user.email?.split('@')[0] || 'Player'
      await dbUpdate(dbRef(rtdb, `togetherRooms/${roomId}`), {
        ...(groupName?.trim() ? { name: groupName.trim() } : {}),
        hostUid: user.uid,
        hostName,
        updatedAt: Date.now(),
      })
      await dbSet(dbRef(rtdb, `togetherRooms/${roomId}/invitedUids/${friendUid}`), true)
    } catch (err) {
      friendsError.value = err instanceof Error ? err.message : 'Failed to invite friend to group.'
      throw err
    } finally {
      releaseFrostRealtimeDb(consumerId)
    }
  }

  async function updateGroupMetadata(
    roomId: string,
    patch: {
      name?: string
      hostedServer?: FrostHostedServerInfo | null
    },
  ): Promise<void> {
    if (!roomId) return
    const consumerId = `group-meta:${roomId}`
    try {
      const rtdb = acquireFrostRealtimeDb(consumerId)
      // Use a transaction so stale metadata syncs cannot recreate a room that was already deleted on leave.
      await runTransaction(
        dbRef(rtdb, `togetherRooms/${roomId}`),
        (current) => {
          if (!current || typeof current !== 'object') return
          const next: Record<string, unknown> = {
            ...(current as Record<string, unknown>),
            updatedAt: Date.now(),
          }
          if (patch.name !== undefined) {
            next.name = patch.name
          }
          if (patch.hostedServer === null) {
            delete next.hostedServer
          } else if (patch.hostedServer !== undefined) {
            next.hostedServer = patch.hostedServer
          }
          return next
        },
        { applyLocally: false },
      )
    } catch {
      // Non-fatal UI metadata sync
    } finally {
      releaseFrostRealtimeDb(consumerId)
    }
  }

  async function deleteSavedGroup(roomId: string): Promise<void> {
    if (!roomId) return
    friendsBusy.value = true
    friendsError.value = ''
    const consumerId = `delete-group:${roomId}`
    try {
      const rtdb = acquireFrostRealtimeDb(consumerId)
      await dbRemove(dbRef(rtdb, `togetherRooms/${roomId}`))
      await dbRemove(dbRef(rtdb, `togetherRoomMembers/${roomId}`)).catch(() => {})
      await dbRemove(dbRef(rtdb, `togetherRoomSignals/${roomId}`)).catch(() => {})
    } catch (err) {
      friendsError.value = err instanceof Error ? err.message : 'Failed to delete saved group.'
      throw err
    } finally {
      releaseFrostRealtimeDb(consumerId)
      friendsBusy.value = false
    }
  }

  return {
    myUid,
    myFriendCode,
    friends,
    onlineFriendsCount,
    incomingRequests,
    outgoingRequests,
    myGroups: readonly(myGroups),
    groupInvites: readonly(groupInvites),
    roomsById: readonly(roomsById),
    searchResults: liveSearchResults,
    searching: readonly(searching),
    friendsBusy: readonly(friendsBusy),
    friendsError,
    isUserOnline,
    getRelationWith,
    searchUsers,
    sendFriendRequest,
    acceptFriendRequest,
    removeFriendOrRequest,
    inviteFriendToGroup,
    updateGroupMetadata,
    deleteSavedGroup,
  }
}
