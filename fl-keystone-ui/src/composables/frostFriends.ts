import { computed, readonly, ref, watch } from 'vue'
import { deriveFrostFriendCode, useFrostAuth } from './frostAuth'
import { cfApiJson, onFrostCloudflareUserEvent } from './frostCloudflare'
import { useFriendsDrawer } from './friendsDrawer'

export const FROST_FRIEND_REQUESTS_FIRESTORE_COLLECTION = 'friendRequests'
export const FROST_ONLINE_STALE_MS = 10 * 60_000
const PRESENCE_STALE_TICK_MS = 60_000
const FRIENDS_POLL_MS = 45_000

function formatCfActionError(err: unknown, fallback: string): string {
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
let roomsPollTimer: ReturnType<typeof setInterval> | undefined
let unsubUserHub: (() => void) | undefined
let friendSyncEpoch = 0
let roomsSyncEpoch = 0
const togetherRoomsConsumers = new Set<string>()
const togetherRoomsEnabled = computed(() => togetherRoomsConsumers.size > 0)

function stopSocialListeners(clearState = false) {
  friendSyncEpoch += 1
  if (socialPollTimer !== undefined) {
    clearInterval(socialPollTimer)
    socialPollTimer = undefined
  }
  if (clearState) {
    rawRelations.value = []
    usersById.value = {}
  }
}

function stopTogetherRoomsListener() {
  roomsSyncEpoch += 1
  if (roomsPollTimer !== undefined) {
    clearInterval(roomsPollTimer)
    roomsPollTimer = undefined
  }
  myGroups.value = []
  groupInvites.value = []
  roomsById.value = {}
}

export function acquireTogetherRoomsSync(consumerId: string): void {
  togetherRoomsConsumers.add(consumerId)
}

export function releaseTogetherRoomsSync(consumerId: string): void {
  togetherRoomsConsumers.delete(consumerId)
}

export type RawTogetherRoomRecord = Partial<FrostGroupInvite> & {
  status?: string
  invitedUids?: unknown
}

function isUserInvited(invitedUids: unknown, uid: string): boolean {
  if (Array.isArray(invitedUids)) return invitedUids.includes(uid)
  if (invitedUids && typeof invitedUids === 'object') {
    return Boolean((invitedUids as Record<string, unknown>)[uid])
  }
  return false
}

/** Split Together rooms into owned saved groups (including offline/closed ones) and active friend invites. */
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

  async function refreshFriendsSnapshot(uid: string, epoch: number): Promise<void> {
    if (!uid) return
    try {
      const res = await cfApiJson<{
        relations?: FrostFriendRelation[]
        profiles?: Record<string, FrostUserProfile>
      }>('/api/friends')
      if (epoch !== friendSyncEpoch) return
      rawRelations.value = Array.isArray(res.relations) ? res.relations : []
      if (res.profiles && typeof res.profiles === 'object') {
        usersById.value = {
          ...usersById.value,
          ...res.profiles,
        }
      }
      friendsError.value = ''
    } catch (err) {
      if (epoch === friendSyncEpoch) {
        friendsError.value = formatCfActionError(err, 'Could not sync friends from Cloudflare.')
      }
    }
  }

  async function refreshTogetherRoomsSnapshot(uid: string, epoch: number): Promise<void> {
    if (!uid) return
    try {
      const res = await cfApiJson<{ rooms?: RawTogetherRoomRecord[] }>('/api/rooms')
      if (epoch !== roomsSyncEpoch) return
      const map: Record<string, RawTogetherRoomRecord> = {}
      for (const item of res.rooms || []) {
        if (item?.roomId) map[item.roomId] = item
      }
      const parsed = classifyTogetherRooms(map, uid)
      myGroups.value = parsed.myGroups
      groupInvites.value = parsed.groupInvites
      roomsById.value = parsed.roomsById
    } catch (err) {
      if (epoch === roomsSyncEpoch) {
        friendsError.value = formatCfActionError(err, 'Could not sync group invites from Cloudflare.')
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

    unsubUserHub = onFrostCloudflareUserEvent((event) => {
      const currentUid = frostUser.value?.uid
      if (!currentUid) return
      if (event.type === 'presence' && typeof event.uid === 'string' && event.uid) {
        const existing = usersById.value[event.uid]
        if (existing) {
          usersById.value = {
            ...usersById.value,
            [event.uid]: {
              ...existing,
              online: Boolean(event.online),
              lastSeen: typeof event.lastSeen === 'number' ? event.lastSeen : Date.now(),
            },
          }
        }
        return
      }
      if (event.type === 'friends:changed') {
        void refreshFriendsSnapshot(currentUid, friendSyncEpoch)
        return
      }
      if (event.type === 'rooms:changed' && togetherRoomsEnabled.value) {
        void refreshTogetherRoomsSnapshot(currentUid, roomsSyncEpoch)
      }
    })

    watch(
      [frostUser, friendsDrawerOpen] as const,
      ([user, drawerOpen]) => {
        stopSocialListeners(!user?.uid)
        friendsError.value = ''
        if (!user?.uid) return
        const uid = user.uid
        const epoch = friendSyncEpoch

        void refreshFriendsSnapshot(uid, epoch)
        const intervalMs = drawerOpen ? 20_000 : FRIENDS_POLL_MS
        if (typeof window !== 'undefined') {
          socialPollTimer = setInterval(() => {
            if (epoch === friendSyncEpoch) {
              void refreshFriendsSnapshot(uid, epoch)
            }
          }, intervalMs)
        }
      },
      { immediate: true },
    )

    watch(
      [frostUser, togetherRoomsEnabled] as const,
      ([user, enabled]) => {
        stopTogetherRoomsListener()
        if (!user?.uid || !enabled) return
        const uid = user.uid
        const epoch = roomsSyncEpoch
        void refreshTogetherRoomsSnapshot(uid, epoch)
        if (typeof window !== 'undefined') {
          roomsPollTimer = setInterval(() => {
            if (epoch === roomsSyncEpoch) {
              void refreshTogetherRoomsSnapshot(uid, epoch)
            }
          }, 15_000)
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
      const res = await cfApiJson<{ users?: FrostUserProfile[] }>(
        `/api/users/search?q=${encodeURIComponent(q)}`,
      )
      const list = Array.isArray(res.users) ? res.users : []
      if (list.length > 0) {
        const next = { ...usersById.value }
        for (const p of list) {
          next[p.uid] = p
        }
        usersById.value = next
      }
      searchResults.value = list
      return list
    } catch (err) {
      friendsError.value = formatCfActionError(err, 'Failed to search Frost players.')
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
      const res = await cfApiJson<{ relation: FrostFriendRelation }>('/api/friends/request', {
        method: 'POST',
        body: {
          targetUid: target.uid,
          toName: target.displayName || target.email || target.friendCode,
          toEmail: target.email || '',
          toCode: target.friendCode || deriveFrostFriendCode(target.uid),
        },
      })
      if (res.relation) {
        rawRelations.value = [
          ...rawRelations.value.filter((item) => item.id !== res.relation.id),
          res.relation,
        ]
      }
    } catch (err) {
      const message = formatCfActionError(err, 'Failed to send friend request.')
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
      const res = await cfApiJson<{ relation: FrostFriendRelation }>(
        `/api/friends/${encodeURIComponent(requestId)}/accept`,
        { method: 'POST' },
      )
      const updatedAt = res.relation?.updatedAt ?? Date.now()
      rawRelations.value = rawRelations.value.map((item) =>
        item.id === requestId ? { ...item, status: 'accepted', updatedAt } : item,
      )
    } catch (err) {
      const message = formatCfActionError(err, 'Failed to accept friend request.')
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
      await cfApiJson(`/api/friends/${encodeURIComponent(requestId)}`, {
        method: 'DELETE',
      })
      rawRelations.value = rawRelations.value.filter((item) => item.id !== requestId)
    } catch (err) {
      const message = formatCfActionError(err, 'Failed to remove friend.')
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
    try {
      await cfApiJson(`/api/rooms/${encodeURIComponent(roomId)}/invite`, {
        method: 'POST',
        body: {
          friendUid,
          ...(groupName?.trim() ? { name: groupName.trim() } : {}),
        },
      })
    } catch (err) {
      friendsError.value = formatCfActionError(err, 'Failed to invite friend to group.')
      throw err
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
    try {
      await cfApiJson(`/api/rooms/${encodeURIComponent(roomId)}`, {
        method: 'PATCH',
        body: patch,
      })
    } catch {
      // Non-fatal UI metadata sync
    }
  }

  async function deleteSavedGroup(roomId: string): Promise<void> {
    if (!roomId) return
    friendsBusy.value = true
    friendsError.value = ''
    try {
      await cfApiJson(`/api/rooms/${encodeURIComponent(roomId)}`, {
        method: 'DELETE',
      })
      myGroups.value = myGroups.value.filter((g) => g.roomId !== roomId)
      const nextMap = { ...roomsById.value }
      delete nextMap[roomId]
      roomsById.value = nextMap
    } catch (err) {
      friendsError.value = formatCfActionError(err, 'Failed to delete saved group.')
      throw err
    } finally {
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

export function __cleanupFriendsListenersForHmr(): void {
  stopSocialListeners(true)
  stopTogetherRoomsListener()
  unsubUserHub?.()
  unsubUserHub = undefined
}
