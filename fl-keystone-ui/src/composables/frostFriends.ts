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
import { computed, readonly, ref, watch } from 'vue'
import {
  acquireFrostRealtimeDb,
  deriveFrostFriendCode,
  releaseFrostRealtimeDb,
  rtdbRestJson,
  useFrostAuth,
} from './frostAuth'
import { useFriendsDrawer } from './friendsDrawer'

export const FROST_FRIEND_REQUESTS_FIRESTORE_COLLECTION = 'friendRequests'
export const FROST_ONLINE_STALE_MS = 10 * 60_000
const PRESENCE_STALE_TICK_MS = 60_000
const FRIENDS_IDLE_POLL_MS = 30_000

function formatRtdbActionError(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) return err.message
  return fallback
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
let socialPollTimer: ReturnType<typeof setInterval> | undefined
let friendSyncEpoch = 0
let unsubRelations: Unsubscribe | undefined
let unsubUsersDirectory: Unsubscribe | undefined
let unsubInvites: Unsubscribe | undefined
const togetherRoomsConsumers = new Set<string>()
const togetherRoomsEnabled = computed(() => togetherRoomsConsumers.size > 0)

function stopSocialListeners(clearState = false) {
  friendSyncEpoch += 1
  unsubRelations?.()
  unsubRelations = undefined
  unsubUsersDirectory?.()
  unsubUsersDirectory = undefined
  if (socialPollTimer !== undefined) {
    clearInterval(socialPollTimer)
    socialPollTimer = undefined
  }
  releaseFrostRealtimeDb('friends-drawer-social')
  if (clearState) {
    rawRelations.value = []
    usersById.value = {}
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
  stopSocialListeners(true)
  stopTogetherRoomsListener()
}

export function acquireTogetherRoomsSync(consumerId: string): void {
  togetherRoomsConsumers.add(consumerId)
}

export function releaseTogetherRoomsSync(consumerId: string): void {
  togetherRoomsConsumers.delete(consumerId)
}

function normalizeRtdbUserProfile(uid: string, raw: Record<string, unknown>): FrostUserProfile {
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

function normalizeRtdbRelations(
  myUid: string,
  rawMap: Record<string, unknown> | null,
): FrostFriendRelation[] {
  if (!rawMap || typeof rawMap !== 'object') return []
  const list: FrostFriendRelation[] = []
  for (const [pairId, val] of Object.entries(rawMap)) {
    if (!val || typeof val !== 'object') continue
    const entry = val as Partial<FrostFriendRelation>
    if (!entry.fromUid || !entry.toUid) continue
    const participants = Array.isArray(entry.participants)
      ? entry.participants
      : [entry.fromUid, entry.toUid].filter(Boolean)
    if (!participants.includes(myUid) && entry.fromUid !== myUid && entry.toUid !== myUid) {
      continue
    }
    list.push({
      id: pairId,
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
  return list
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
  const { isOpen: friendsDrawerOpen } = useFriendsDrawer()

  async function refreshFriendsRestSnapshot(uid: string, epoch: number): Promise<void> {
    if (!uid) return
    try {
      const relMap = await rtdbRestJson<Record<string, unknown>>('friendRequests')
      if (epoch !== friendSyncEpoch) return
      const relations = normalizeRtdbRelations(uid, relMap)
      rawRelations.value = relations
      friendsError.value = ''

      const acceptedFriendUids = Array.from(
        new Set(
          relations
            .filter((rel) => rel.status === 'accepted')
            .map((rel) => (rel.fromUid === uid ? rel.toUid : rel.fromUid))
            .filter(Boolean),
        ),
      )
      if (acceptedFriendUids.length === 0) return
      const profileResults = await Promise.allSettled(
        acceptedFriendUids.map(async (friendUid) => {
          const raw = await rtdbRestJson<Record<string, unknown>>(`frostUsers/${encodeURIComponent(friendUid)}`)
          return raw ? normalizeRtdbUserProfile(friendUid, raw) : undefined
        }),
      )
      if (epoch !== friendSyncEpoch) return
      const next = { ...usersById.value }
      let changed = false
      for (const result of profileResults) {
        if (result.status === 'fulfilled' && result.value) {
          next[result.value.uid] = result.value
          changed = true
        }
      }
      if (changed) {
        usersById.value = next
      }
    } catch (err) {
      if (epoch === friendSyncEpoch) {
        friendsError.value = formatRtdbActionError(err, 'Could not sync friends from Firebase RTDB.')
      }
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
      [frostUser, friendsDrawerOpen] as const,
      ([user, drawerOpen]) => {
        stopSocialListeners(!user?.uid)
        friendsError.value = ''
        if (!user?.uid) return
        const uid = user.uid
        const epoch = friendSyncEpoch

        if (drawerOpen) {
          try {
            const rtdb = acquireFrostRealtimeDb('friends-drawer-social')
            unsubRelations = onValue(
              dbRef(rtdb, 'friendRequests'),
              (snapshot) => {
                if (epoch !== friendSyncEpoch) return
                const raw = snapshot.val() as Record<string, unknown> | null
                rawRelations.value = normalizeRtdbRelations(uid, raw)
                friendsError.value = ''
              },
              (err) => {
                if (epoch === friendSyncEpoch) {
                  friendsError.value = formatRtdbActionError(err, 'Could not sync friends from Firebase RTDB.')
                }
              },
            )
            unsubUsersDirectory = onValue(
              dbRef(rtdb, 'frostUsers'),
              (snapshot) => {
                if (epoch !== friendSyncEpoch) return
                const raw = snapshot.val() as Record<string, unknown> | null
                if (!raw || typeof raw !== 'object') return
                const next: Record<string, FrostUserProfile> = { ...usersById.value }
                for (const [entryUid, val] of Object.entries(raw)) {
                  if (!val || typeof val !== 'object') continue
                  const profile = normalizeRtdbUserProfile(entryUid, val as Record<string, unknown>)
                  next[profile.uid] = profile
                }
                usersById.value = next
              },
              () => {
                // Non-fatal if profile directory listener fails
              },
            )
          } catch (err) {
            friendsError.value = formatRtdbActionError(err, 'Firebase RTDB unavailable.')
          }
          return
        }

        void refreshFriendsRestSnapshot(uid, epoch)
        if (typeof window !== 'undefined') {
          socialPollTimer = setInterval(() => {
            if (epoch === friendSyncEpoch) {
              void refreshFriendsRestSnapshot(uid, epoch)
            }
          }, FRIENDS_IDLE_POLL_MS)
        }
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
    searching.value = true
    try {
      const rawUsers = await rtdbRestJson<Record<string, unknown>>('frostUsers')
      const rawMap: Record<string, FrostUserProfile> = {}
      if (rawUsers && typeof rawUsers === 'object') {
        for (const [uid, val] of Object.entries(rawUsers)) {
          if (!val || typeof val !== 'object') continue
          const profile = normalizeRtdbUserProfile(uid, val as Record<string, unknown>)
          rawMap[profile.uid] = profile
        }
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
      friendsError.value = formatRtdbActionError(err, 'Failed to search Frost players.')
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
      await rtdbRestJson(`friendRequests/${encodeURIComponent(pairId)}`, {
        method: 'PUT',
        body: relation,
      })
      const created: FrostFriendRelation = { id: pairId, ...relation }
      rawRelations.value = [
        ...rawRelations.value.filter((item) => item.id !== pairId),
        created,
      ]
    } catch (err) {
      const message = formatRtdbActionError(err, 'Failed to send friend request.')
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
      const updatedAt = Date.now()
      await rtdbRestJson(`friendRequests/${encodeURIComponent(requestId)}`, {
        method: 'PATCH',
        body: {
          status: 'accepted',
          updatedAt,
        },
      })
      rawRelations.value = rawRelations.value.map((item) =>
        item.id === requestId ? { ...item, status: 'accepted', updatedAt } : item,
      )
    } catch (err) {
      const message = formatRtdbActionError(err, 'Failed to accept friend request.')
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
      await rtdbRestJson(`friendRequests/${encodeURIComponent(requestId)}`, {
        method: 'DELETE',
      })
      rawRelations.value = rawRelations.value.filter((item) => item.id !== requestId)
    } catch (err) {
      const message = formatRtdbActionError(err, 'Failed to remove friend.')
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
