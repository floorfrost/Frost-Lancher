import { describe, expect, it } from 'vitest'
import {
  computeUnreadDmCounts,
  extractFriendUidFromChatMembers,
  formatIstResetCountdown,
  getDmChatKey,
  getLatestIstMidnightMs,
  getNextIstMidnightMs,
  isDmConversationUnread,
  isDmMessageExpiredForIstDay,
  parseDmMessages,
} from './frostDirectMessages'

describe('frostDirectMessages helpers', () => {
  it('builds deterministic dm chat keys regardless of uid order', () => {
    expect(getDmChatKey('uid-b', 'uid-a')).toBe('dm__uid-a__uid-b')
    expect(getDmChatKey('uid-a', 'uid-b')).toBe('dm__uid-a__uid-b')
  })

  it('parses valid messages in chronological order and skips invalid entries', () => {
    const parsed = parseDmMessages({
      m2: { sender: 'uid-b', content: 'Ready for Bedwars?', sentAt: 200 },
      empty: { sender: 'uid-a', content: '   ', sentAt: 150 },
      invalid: null,
      m1: { sender: 'uid-a', content: 'Hey!', sentAt: 100 },
    })

    expect(parsed).toEqual([
      { id: 'm1', sender: 'uid-a', content: 'Hey!', sentAt: 100 },
      { id: 'm2', sender: 'uid-b', content: 'Ready for Bedwars?', sentAt: 200 },
    ])
  })

  it('detects unread DM state per friend and total unread count', () => {
    const friends = [{ uid: 'alice' }, { uid: 'bob' }, { uid: 'charlie' }]
    const metas = {
      alice: {
        kind: 'dm' as const,
        lastMessage: { sender: 'alice', content: 'Join me', sentAt: 500 },
        readAt: { me: 300 },
      },
      bob: {
        kind: 'dm' as const,
        lastMessage: { sender: 'me', content: 'Brb', sentAt: 600 },
        readAt: { me: 200 },
      },
      charlie: {
        kind: 'dm' as const,
        lastMessage: { sender: 'charlie', content: 'GG', sentAt: 400 },
        readAt: { me: 400 },
      },
    }

    expect(isDmConversationUnread(metas.alice, 'me')).toBe(true)
    expect(isDmConversationUnread(metas.bob, 'me')).toBe(false)
    expect(isDmConversationUnread(metas.charlie, 'me')).toBe(false)
    expect(computeUnreadDmCounts(friends, metas, 'me')).toEqual({
      unreadByUid: { alice: true, bob: false, charlie: false },
      totalUnread: 1,
    })
  })

  it('extracts friend uids from Firestore member arrays, legacy RTDB maps, and dm chat keys', () => {
    expect(extractFriendUidFromChatMembers(['bob', 'me'], 'me')).toBe('bob')
    expect(extractFriendUidFromChatMembers({ me: true, alice: true }, 'me')).toBe('alice')
    expect(extractFriendUidFromChatMembers(undefined, 'me', 'dm__charlie__me')).toBe('charlie')
  })

  it('expires DM messages at 12:00 AM IST (+05:30) and formats countdown consistently', () => {
    // 2026-12-25T18:30:00Z == 2026-12-26 00:00:00 IST
    const dec26MidnightIst = Date.UTC(2026, 11, 25, 18, 30, 0)
    const dec26Morning1030Ist = dec26MidnightIst + 10 * 3600 * 1000 + 30 * 60 * 1000

    expect(getLatestIstMidnightMs(dec26Morning1030Ist)).toBe(dec26MidnightIst)
    expect(getNextIstMidnightMs(dec26Morning1030Ist)).toBe(dec26MidnightIst + 24 * 3600 * 1000)
    expect(formatIstResetCountdown(dec26Morning1030Ist)).toBe('13h 30m 00s')

    expect(isDmMessageExpiredForIstDay(dec26MidnightIst - 1000, dec26Morning1030Ist)).toBe(true)
    expect(isDmMessageExpiredForIstDay(dec26MidnightIst, dec26Morning1030Ist)).toBe(false)

    const cutoff = getLatestIstMidnightMs(dec26Morning1030Ist)
    const filtered = parseDmMessages(
      {
        oldMsg: { sender: 'uid-a', content: 'Yesterday', sentAt: dec26MidnightIst - 5000 },
        todayMsg: { sender: 'uid-b', content: 'Today', sentAt: dec26MidnightIst + 5000 },
      },
      cutoff,
    )
    expect(filtered.map((m) => m.id)).toEqual(['todayMsg'])

    expect(
      isDmConversationUnread(
        {
          kind: 'dm',
          lastMessage: { sender: 'alice', content: 'Old hi', sentAt: dec26MidnightIst - 1 },
          readAt: {},
        },
        'me',
        cutoff,
      ),
    ).toBe(false)
  })
})
