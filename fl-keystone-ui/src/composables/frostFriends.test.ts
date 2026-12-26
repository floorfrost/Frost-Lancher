import { describe, expect, it } from 'vitest'
import { deriveFrostFriendCode } from './frostAuth'
import {
  FROST_ONLINE_STALE_MS,
  classifyFriendRelations,
  classifyTogetherRooms,
  filterFrostUserProfiles,
  getFriendPairId,
  isFrostUserOnline,
  normalizeFriendSearchCode,
  sortUserProfilesOnlineFirst,
  type FrostFriendRelation,
  type FrostUserProfile,
} from './frostFriends'
import {
  createUuid,
  generateFirebaseRoomCode,
  normalizeFirebaseRoomId,
  shouldReclaimRoomMaster,
} from './firebaseRoomHost'
import { computeRelayFallbackDelayMs } from './firebaseRelayHost'

describe('frostFriends helpers', () => {
  it('generates deterministic pair ids regardless of argument order', () => {
    expect(getFriendPairId('uid-b', 'uid-a')).toBe('uid-a__uid-b')
    expect(getFriendPairId('uid-a', 'uid-b')).toBe('uid-a__uid-b')
  })

  it('derives an 8-char uppercase friend code from uid', () => {
    expect(deriveFrostFriendCode('abcd1234efgh')).toBe('ABCD1234')
  })

  it('classifies accepted friends, incoming requests, and outgoing requests', () => {
    const relations: FrostFriendRelation[] = [
      {
        id: 'me__alice',
        participants: ['alice', 'me'],
        fromUid: 'me',
        fromName: 'Me',
        fromEmail: 'me@test.com',
        fromCode: 'ME000001',
        toUid: 'alice',
        toName: 'Alice',
        toEmail: 'alice@test.com',
        toCode: 'ALICE001',
        status: 'accepted',
        createdAt: 1,
        updatedAt: 10,
      },
      {
        id: 'bob__me',
        participants: ['bob', 'me'],
        fromUid: 'bob',
        fromName: 'Bob',
        fromEmail: 'bob@test.com',
        fromCode: 'BOB00001',
        toUid: 'me',
        toName: 'Me',
        toEmail: 'me@test.com',
        toCode: 'ME000001',
        status: 'pending',
        createdAt: 2,
        updatedAt: 20,
      },
      {
        id: 'charlie__me',
        participants: ['charlie', 'me'],
        fromUid: 'me',
        fromName: 'Me',
        fromEmail: 'me@test.com',
        fromCode: 'ME000001',
        toUid: 'charlie',
        toName: 'Charlie',
        toEmail: 'charlie@test.com',
        toCode: 'CHARLIE1',
        status: 'pending',
        createdAt: 3,
        updatedAt: 30,
      },
    ]

    const result = classifyFriendRelations(relations, 'me')
    expect(result.friends).toEqual([
      {
        requestId: 'me__alice',
        uid: 'alice',
        displayName: 'Alice',
        email: 'alice@test.com',
        friendCode: 'ALICE001',
        online: false,
      },
    ])
    expect(result.incomingRequests.map((r) => r.fromUid)).toEqual(['bob'])
    expect(result.outgoingRequests.map((r) => r.toUid)).toEqual(['charlie'])
  })

  it('generates and normalizes Firebase room codes cleanly', () => {
    const code = generateFirebaseRoomCode()
    expect(code).toMatch(/^[A-Z2-9]{6}$/)
    expect(normalizeFirebaseRoomId('  room/123?abc  ')).toBe('room-123-abc')
  })

  it('generates valid RFC4122 v4 UUIDs even when crypto.randomUUID is unavailable', () => {
    expect(createUuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i)
  })

  it('keeps owned groups visible even when closed while showing only active friend invites', () => {
    const result = classifyTogetherRooms(
      {
        OWN1: {
          name: 'Frost SMP',
          hostUid: 'me',
          hostName: 'Me',
          status: 'closed',
          updatedAt: 20,
        },
        OWN2: {
          name: 'Build World',
          hostUid: 'me',
          hostName: 'Me',
          status: 'open',
          updatedAt: 30,
        },
        FRIEND_OPEN: {
          name: 'Friends Realm',
          hostUid: 'alice',
          hostName: 'Alice',
          status: 'open',
          invitedUids: { me: true },
          updatedAt: 25,
        },
        FRIEND_CLOSED: {
          name: 'Old Realm',
          hostUid: 'alice',
          hostName: 'Alice',
          status: 'closed',
          invitedUids: { me: true },
          updatedAt: 40,
        },
      },
      'me',
    )

    expect(result.myGroups.map((g) => g.roomId)).toEqual(['OWN2', 'OWN1'])
    expect(result.groupInvites.map((g) => g.roomId)).toEqual(['FRIEND_OPEN'])
  })

  it('reclaims master role for original creator or orphaned rooms, not when another active master exists', () => {
    expect(shouldReclaimRoomMaster({
      existingMasterPeerId: 'dead-peer-1',
      existingHostUid: 'creator-uid',
      accountUid: 'creator-uid',
      activeOtherPeerIds: [],
    })).toBe(true)

    expect(shouldReclaimRoomMaster({
      existingMasterPeerId: 'stale-peer',
      existingHostUid: 'alice-uid',
      accountUid: 'bob-uid',
      activeOtherPeerIds: ['other-guest'],
    })).toBe(true)

    expect(shouldReclaimRoomMaster({
      existingMasterPeerId: 'live-alice-peer',
      existingHostUid: 'alice-uid',
      accountUid: 'bob-uid',
      activeOtherPeerIds: ['live-alice-peer'],
    })).toBe(false)
  })

  it('computes Firebase Relay fallback delay correctly from WebRTC & server states', () => {
    expect(computeRelayFallbackDelayMs({
      hasDirectWebRtcLan: true,
      hostedServerActive: true,
      hostedServerReady: true,
      hostConnectionState: 'connected',
    })).toBeUndefined()

    expect(computeRelayFallbackDelayMs({
      hasDirectWebRtcLan: false,
      hostedServerActive: true,
      hostedServerReady: false,
      hostConnectionState: 'connecting',
    })).toBeUndefined()

    expect(computeRelayFallbackDelayMs({
      hasDirectWebRtcLan: false,
      hostedServerActive: true,
      hostedServerReady: true,
      hostConnectionState: 'failed',
    })).toBe(0)

    expect(computeRelayFallbackDelayMs({
      hasDirectWebRtcLan: false,
      hostedServerActive: true,
      hostedServerReady: true,
      hostConnectionState: 'connecting',
    })).toBe(5_000)
  })

  it('sorts online friends before offline friends while preserving alphabetical order within each state', () => {
    const relations: FrostFriendRelation[] = [
      {
        id: 'alice__me',
        participants: ['alice', 'me'],
        fromUid: 'me',
        fromName: 'Me',
        fromEmail: 'me@test.com',
        fromCode: 'ME000001',
        toUid: 'alice',
        toName: 'Alice',
        toEmail: 'alice@test.com',
        toCode: 'ALICE001',
        status: 'accepted',
        createdAt: 1,
        updatedAt: 1,
      },
      {
        id: 'bob__me',
        participants: ['bob', 'me'],
        fromUid: 'bob',
        fromName: 'Bob',
        fromEmail: 'bob@test.com',
        fromCode: 'BOB00001',
        toUid: 'me',
        toName: 'Me',
        toEmail: 'me@test.com',
        toCode: 'ME000001',
        status: 'accepted',
        createdAt: 2,
        updatedAt: 2,
      },
      {
        id: 'me__zara',
        participants: ['me', 'zara'],
        fromUid: 'me',
        fromName: 'Me',
        fromEmail: 'me@test.com',
        fromCode: 'ME000001',
        toUid: 'zara',
        toName: 'Zara',
        toEmail: 'zara@test.com',
        toCode: 'ZARA0001',
        status: 'accepted',
        createdAt: 3,
        updatedAt: 3,
      },
    ]

    const result = classifyFriendRelations(relations, 'me', {
      alice: { displayName: 'Alice', online: false, lastSeen: 100 },
      bob: { displayName: 'Bob', online: true, lastSeen: 300 },
      zara: { displayName: 'Zara', online: true, lastSeen: 200 },
    })

    expect(result.friends.map((f) => `${f.displayName}:${f.online ? 'on' : 'off'}`)).toEqual([
      'Bob:on',
      'Zara:on',
      'Alice:off',
    ])
  })

  it('merges live presence onto search results and places online users at the top', () => {
    const makeProfile = (uid: string, displayName: string, online?: boolean): FrostUserProfile => ({
      uid,
      displayName,
      displayNameLower: displayName.toLowerCase(),
      email: `${uid}@test.com`,
      emailLower: `${uid}@test.com`,
      friendCode: uid.toUpperCase(),
      updatedAt: 1,
      online,
    })

    const initial = [
      makeProfile('alice', 'Alice', false),
      makeProfile('zara', 'Zara', false),
    ]
    const liveDirectory: Record<string, FrostUserProfile> = {
      zara: makeProfile('zara', 'Zara', true),
    }

    const sorted = sortUserProfilesOnlineFirst(initial, liveDirectory)
    expect(sorted.map((p) => `${p.uid}:${p.online === true}`)).toEqual([
      'zara:true',
      'alice:false',
    ])
  })

  it('normalizes friend codes and matches exact Friend Code profiles first even when friendCode field is omitted', () => {
    expect(normalizeFriendSearchCode(' #ab-cd 1234 ')).toBe('ABCD1234')

    const directory: Record<string, FrostUserProfile> = {
      me000001xyz: {
        uid: 'me000001xyz',
        displayName: 'Me',
        displayNameLower: 'me',
        email: 'me@test.com',
        emailLower: 'me@test.com',
        friendCode: 'ME000001',
        updatedAt: 1,
      },
      abcd1234rest: {
        uid: 'abcd1234rest',
        displayName: 'Code Match User',
        displayNameLower: 'code match user',
        email: 'code@test.com',
        emailLower: 'code@test.com',
        friendCode: '',
        updatedAt: 2,
        online: false,
      },
      otheruser: {
        uid: 'otheruser',
        displayName: 'ABCD1234 Fan',
        displayNameLower: 'abcd1234 fan',
        email: 'fan@test.com',
        emailLower: 'fan@test.com',
        friendCode: 'OTHER001',
        updatedAt: 3,
        online: true,
      },
    }

    const byHashCode = filterFrostUserProfiles(directory, 'me000001xyz', '#abcd1234')
    expect(byHashCode.map((p) => p.uid)).toEqual(['abcd1234rest'])
    expect(byHashCode[0]?.friendCode).toBe('ABCD1234')

    const byPlainQuery = filterFrostUserProfiles(directory, 'me000001xyz', 'abcd1234')
    expect(byPlainQuery.map((p) => p.uid)).toEqual(['abcd1234rest', 'otheruser'])

    const selfCheck = filterFrostUserProfiles(directory, 'me000001xyz', 'ME000001')
    expect(selfCheck).toEqual([])
  })

  it('expires stale Firestore online presence automatically after the heartbeat timeout', () => {
    const now = 1_735_000_000_000
    expect(isFrostUserOnline({ online: true, lastSeen: now - 60_000 }, now)).toBe(true)
    expect(isFrostUserOnline({ online: true, lastSeen: now - FROST_ONLINE_STALE_MS }, now)).toBe(true)
    expect(isFrostUserOnline({ online: true, lastSeen: now - FROST_ONLINE_STALE_MS - 1 }, now)).toBe(false)
    expect(isFrostUserOnline({ online: false, lastSeen: now }, now)).toBe(false)
  })
})
