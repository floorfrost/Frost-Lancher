import { describe, expect, it } from 'vitest'
import { deriveFrostFriendCode } from './frostAuth'
import {
  classifyFriendRelations,
  classifyTogetherRooms,
  getFriendPairId,
  type FrostFriendRelation,
} from './frostFriends'
import {
  createUuid,
  generateFirebaseRoomCode,
  normalizeFirebaseRoomId,
  shouldReclaimRoomMaster,
} from './firebaseRoomHost'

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
})
