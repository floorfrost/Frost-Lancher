import {
  get,
  onValue,
  ref as dbRef,
  remove,
  runTransaction,
  set,
  update,
  type Unsubscribe,
} from 'firebase/database'
import { computed, readonly, ref, watch } from 'vue'
import { deriveFrostFriendCode, getFrostRealtimeDb, useFrostAuth } from './frostAuth'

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

export function isFrostUserOnline(profile?: Pick<FrostUserProfile, 'online'> | null): boolean {
  return profile?.online === true
}

export function sortUserProfilesOnlineFirst(
  profiles: FrostUserProfile[],
  directoryByUid: Record<string, FrostUserProfile> = {},
): FrostUserProfile[] {
  return profiles
    .map((profile) => {
      const live = directoryByUid[profile.uid]
      return live ? { ...profile, ...live } : profile
    })
    .sort((a, b) => {
      const onlineA = isFrostUserOnline(a)
      const onlineB = isFrostUserOnline(b)
      if (onlineA !== onlineB) return onlineA ? -1 : 1
      return a.displayName.localeCompare(b.displayName)
    })
}

export function classifyFriendRelations(
  relations: FrostFriendRelation[],
  myUid: string,
  directoryByUid: Record<string, Pick<FrostUserProfile, 'displayName' | 'online' | 'lastSeen'>> = {},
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
        online: liveProfile?.online === true,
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

let watcherStarted = false
let unsubRelations: Unsubscribe | undefined
let unsubInvites: Unsubscribe | undefined
let unsubDirectory: Unsubscribe | undefined

function stopListeners() {
  unsubRelations?.()
  unsubRelations = undefined
  unsubInvites?.()
  unsubInvites = undefined
  unsubDirectory?.()
  unsubDirectory = undefined
  rawRelations.value = []
  usersById.value = {}
  myGroups.value = []
  groupInvites.value = []
  roomsById.value = {}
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

  if (!watcherStarted) {
    watcherStarted = true
    watch(
      frostUser,
      (user) => {
        stopListeners()
        friendsError.value = ''
        if (!user?.uid) return
        try {
          const rtdb = getFrostRealtimeDb()
          unsubRelations = onValue(
            dbRef(rtdb, 'friendRequests'),
            (snapshot) => {
              const raw = snapshot.val() as Record<string, Omit<FrostFriendRelation, 'id'>> | null
              if (!raw) {
                rawRelations.value = []
                return
              }
              const list: FrostFriendRelation[] = []
              for (const [id, entry] of Object.entries(raw)) {
                if (!entry) continue
                const participants = Array.isArray(entry.participants)
                  ? entry.participants
                  : [entry.fromUid, entry.toUid].filter(Boolean)
                if (!participants.includes(user.uid) && entry.fromUid !== user.uid && entry.toUid !== user.uid) {
                  continue
                }
                list.push({
                  ...entry,
                  participants,
                  id,
                })
              }
              rawRelations.value = list
            },
            (err) => {
              friendsError.value = err.message || 'Could not sync friends from Firebase.'
            },
          )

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

          unsubDirectory = onValue(
            dbRef(rtdb, 'frostUsers'),
            (snapshot) => {
              const raw = snapshot.val() as Record<string, FrostUserProfile> | null
              usersById.value = raw && typeof raw === 'object' ? raw : {}
            },
            () => {
              // Non-fatal if presence directory read fails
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
      ? classifyFriendRelations(rawRelations.value, myUid.value, usersById.value)
      : { friends: [], incomingRequests: [], outgoingRequests: [] },
  )

  const friends = computed(() => classified.value.friends)
  const onlineFriendsCount = computed(() => friends.value.filter((f) => f.online).length)
  const liveSearchResults = computed(() => sortUserProfilesOnlineFirst(searchResults.value, usersById.value))
  const incomingRequests = computed(() => classified.value.incomingRequests)
  const outgoingRequests = computed(() => classified.value.outgoingRequests)

  function isUserOnline(uid: string): boolean {
    return isFrostUserOnline(usersById.value[uid])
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
      const rtdb = getFrostRealtimeDb()
      const lower = q.toLowerCase()
      const upper = q.toUpperCase()
      const snapshot = await get(dbRef(rtdb, 'frostUsers'))
      const raw = snapshot.val() as Record<string, FrostUserProfile> | null
      if (!raw) {
        searchResults.value = []
        return []
      }
      const matches: FrostUserProfile[] = []
      for (const profile of Object.values(raw)) {
        if (!profile?.uid || profile.uid === myUid.value) continue
        const nameMatch = (profile.displayNameLower || profile.displayName?.toLowerCase() || '').includes(lower)
        const emailMatch = (profile.emailLower || profile.email?.toLowerCase() || '') === lower
        const codeMatch = (profile.friendCode || '').toUpperCase() === upper
        if (nameMatch || emailMatch || codeMatch) {
          matches.push(profile)
        }
      }
      const results = sortUserProfilesOnlineFirst(matches, usersById.value).slice(0, 15)
      searchResults.value = results
      return results
    } catch (err) {
      friendsError.value = err instanceof Error ? err.message : 'Failed to search users.'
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
      const rtdb = getFrostRealtimeDb()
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
      await set(dbRef(rtdb, `friendRequests/${pairId}`), relation)
    } catch (err) {
      friendsError.value = err instanceof Error ? err.message : 'Failed to send friend request.'
      throw err
    } finally {
      friendsBusy.value = false
    }
  }

  async function acceptFriendRequest(requestId: string): Promise<void> {
    friendsBusy.value = true
    friendsError.value = ''
    try {
      const rtdb = getFrostRealtimeDb()
      await update(dbRef(rtdb, `friendRequests/${requestId}`), {
        status: 'accepted',
        updatedAt: Date.now(),
      })
    } catch (err) {
      friendsError.value = err instanceof Error ? err.message : 'Failed to accept friend request.'
      throw err
    } finally {
      friendsBusy.value = false
    }
  }

  async function removeFriendOrRequest(requestId: string): Promise<void> {
    friendsBusy.value = true
    friendsError.value = ''
    try {
      const rtdb = getFrostRealtimeDb()
      await remove(dbRef(rtdb, `friendRequests/${requestId}`))
    } catch (err) {
      friendsError.value = err instanceof Error ? err.message : 'Failed to update friend list.'
      throw err
    } finally {
      friendsBusy.value = false
    }
  }

  async function inviteFriendToGroup(roomId: string, friendUid: string, groupName?: string): Promise<void> {
    const user = frostUser.value
    if (!user?.uid || !roomId) return
    friendsError.value = ''
    try {
      const rtdb = getFrostRealtimeDb()
      const hostName = user.displayName?.trim() || user.email?.split('@')[0] || 'Player'
      await update(dbRef(rtdb, `togetherRooms/${roomId}`), {
        ...(groupName?.trim() ? { name: groupName.trim() } : {}),
        hostUid: user.uid,
        hostName,
        updatedAt: Date.now(),
      })
      await set(dbRef(rtdb, `togetherRooms/${roomId}/invitedUids/${friendUid}`), true)
    } catch (err) {
      friendsError.value = err instanceof Error ? err.message : 'Failed to invite friend to group.'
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
      const rtdb = getFrostRealtimeDb()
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
    }
  }

  async function deleteSavedGroup(roomId: string): Promise<void> {
    if (!roomId) return
    friendsBusy.value = true
    friendsError.value = ''
    try {
      const rtdb = getFrostRealtimeDb()
      await remove(dbRef(rtdb, `togetherRooms/${roomId}`))
      await remove(dbRef(rtdb, `togetherRoomMembers/${roomId}`)).catch(() => {})
      await remove(dbRef(rtdb, `togetherRoomSignals/${roomId}`)).catch(() => {})
    } catch (err) {
      friendsError.value = err instanceof Error ? err.message : 'Failed to delete saved group.'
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
