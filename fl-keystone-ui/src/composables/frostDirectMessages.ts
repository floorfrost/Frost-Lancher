import {
  limitToLast,
  onValue,
  orderByChild,
  query as dbQuery,
  ref as dbRef,
  type Unsubscribe,
} from 'firebase/database'
import { computed, readonly, ref, watch, type Ref } from 'vue'
import { useFriendsDrawer } from './friendsDrawer'
import {
  acquireFrostRealtimeDb,
  releaseFrostRealtimeDb,
  rtdbRestJson,
  useFrostAuth,
} from './frostAuth'
import { type FrostFriendSummary, normalizeFrostTimestamp } from './frostFriends'
import {
  FROST_CHAT_RESET_LABEL,
  formatIstResetCountdown,
  getLatestIstMidnightMs,
  getNextIstMidnightMs,
  isDmMessageExpiredForIstDay,
} from './frostFirestoreSync'

export {
  FROST_CHAT_RESET_LABEL,
  formatIstResetCountdown,
  getLatestIstMidnightMs,
  getNextIstMidnightMs,
  isDmMessageExpiredForIstDay,
}

export const FROST_CHATS_FIRESTORE_COLLECTION = 'frostChats'
export const FROST_DM_MESSAGE_LIMIT = 50
const DM_IDLE_POLL_MS = 15_000

function formatDmRtdbError(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) return err.message
  return fallback
}

export interface FrostDirectMessage {
  id: string
  sender: string
  content: string
  sentAt: number
  editedAt?: number
}

export interface FrostChatLastMessage {
  sender: string
  content: string
  sentAt: number
}

export interface FrostChatMeta {
  kind?: 'dm' | 'group'
  members?: Record<string, boolean> | string[]
  createdAt?: number
  lastMessage?: FrostChatLastMessage | null
  readAt?: Record<string, number>
}

export function extractFriendUidFromChatMembers(
  members: Record<string, boolean> | string[] | undefined,
  myUid: string,
  chatKey = '',
): string {
  if (Array.isArray(members)) {
    const other = members.find((uid) => typeof uid === 'string' && uid && uid !== myUid)
    if (other) return other
  } else if (members && typeof members === 'object') {
    const other = Object.entries(members).find(([uid, active]) => Boolean(active) && uid !== myUid)?.[0]
    if (other) return other
  }
  if (chatKey.startsWith('dm__')) {
    const parts = chatKey.slice(4).split('__').filter(Boolean)
    return parts.find((uid) => uid !== myUid) || ''
  }
  return ''
}

export function getDmChatKey(uidA: string, uidB: string): string {
  return `dm__${[uidA, uidB].sort().join('__')}`
}

export function parseDmMessages(
  raw: Record<string, Partial<FrostDirectMessage> | null> | null | undefined,
  cutoffMs?: number,
): FrostDirectMessage[] {
  if (!raw || typeof raw !== 'object') return []
  const list: FrostDirectMessage[] = []

  for (const [id, entry] of Object.entries(raw)) {
    if (!entry || typeof entry.sender !== 'string' || typeof entry.content !== 'string') continue
    const content = entry.content.trim()
    if (!content) continue
    const sentAt = normalizeFrostTimestamp(entry.sentAt) ?? 0
    if (cutoffMs !== undefined && (sentAt <= 0 || sentAt < cutoffMs)) continue
    const editedAt = normalizeFrostTimestamp(entry.editedAt)
    list.push({
      id,
      sender: entry.sender,
      content: entry.content,
      sentAt,
      ...(editedAt !== undefined ? { editedAt } : {}),
    })
  }

  list.sort((a, b) => {
    if (a.sentAt !== b.sentAt) return a.sentAt - b.sentAt
    return a.id.localeCompare(b.id)
  })
  return list
}

export function isDmConversationUnread(
  meta: FrostChatMeta | null | undefined,
  myUid: string,
  cutoffMs?: number,
): boolean {
  if (!myUid || !meta?.lastMessage) return false
  if (!meta.lastMessage.sender || meta.lastMessage.sender === myUid) return false
  const sentAt = typeof meta.lastMessage.sentAt === 'number' ? meta.lastMessage.sentAt : 0
  if (sentAt <= 0) return false
  if (cutoffMs !== undefined && sentAt < cutoffMs) return false
  const lastRead = typeof meta.readAt?.[myUid] === 'number' ? meta.readAt[myUid] : 0
  return sentAt > lastRead
}

export function computeUnreadDmCounts(
  friends: ReadonlyArray<Pick<FrostFriendSummary, 'uid'>>,
  metaByFriendUid: Record<string, FrostChatMeta | undefined>,
  myUid: string,
  cutoffMs?: number,
): { unreadByUid: Record<string, boolean>; totalUnread: number } {
  const unreadByUid: Record<string, boolean> = {}
  let totalUnread = 0
  for (const friend of friends) {
    const unread = isDmConversationUnread(metaByFriendUid[friend.uid], myUid, cutoffMs)
    unreadByUid[friend.uid] = unread
    if (unread) totalUnread += 1
  }
  return { unreadByUid, totalUnread }
}

const activeFriendUid = ref('')
const messagesByFriendUid = ref<Record<string, FrostDirectMessage[]>>({})
const metaByFriendUid = ref<Record<string, FrostChatMeta>>({})
const dmSending = ref(false)
const dmError = ref('')
const istResetCountdown = ref(formatIstResetCountdown())

let initialized = false
let metaEpoch = 0
let msgEpoch = 0
let unsubUserChats: Unsubscribe | undefined
const perChatMetaUnsubs = new Map<string, Unsubscribe>()
let metaIdlePollTimer: ReturnType<typeof setInterval> | undefined
let activeMsgUnsub: Unsubscribe | undefined
let activeSubscribedChatKey = ''
let prunedCycleKey = ''
let midnightResetTimer: ReturnType<typeof setTimeout> | undefined
let countdownIntervalTimer: ReturnType<typeof setInterval> | undefined
const activePruneKeys = new Set<string>()
const probedDmChatKeys = new Set<string>()

function stopMetaListeners(clearState = false) {
  metaEpoch += 1
  unsubUserChats?.()
  unsubUserChats = undefined
  for (const unsub of perChatMetaUnsubs.values()) {
    unsub()
  }
  perChatMetaUnsubs.clear()
  if (metaIdlePollTimer !== undefined) {
    clearInterval(metaIdlePollTimer)
    metaIdlePollTimer = undefined
  }
  releaseFrostRealtimeDb('friends-drawer-dm')
  if (clearState) {
    metaByFriendUid.value = {}
    probedDmChatKeys.clear()
  }
}

function stopActiveMessageListener() {
  msgEpoch += 1
  activeMsgUnsub?.()
  activeMsgUnsub = undefined
  activeSubscribedChatKey = ''
  releaseFrostRealtimeDb('friends-drawer-dm-active')
}

function normalizeRtdbChatMeta(
  chatKey: string,
  currentUid: string,
  raw: Record<string, unknown>,
  nowMs: number,
): { friendUid: string; meta: FrostChatMeta; lastExpired: boolean } | undefined {
  const rawMembers = raw.members as FrostChatMeta['members']
  const friendUid = extractFriendUidFromChatMembers(rawMembers, currentUid, chatKey)
  if (!friendUid) return undefined
  const rawLast = raw.lastMessage as Record<string, unknown> | null | undefined
  const rawLastSentAt = rawLast && typeof rawLast === 'object' ? normalizeFrostTimestamp(rawLast.sentAt) ?? 0 : 0
  const lastExpired = Boolean(rawLast && typeof rawLast === 'object' && isDmMessageExpiredForIstDay(rawLastSentAt, nowMs))
  const rawReadAt = raw.readAt as Record<string, unknown> | undefined
  const normalizedReadAt: Record<string, number> = {}
  if (rawReadAt && typeof rawReadAt === 'object') {
    for (const [k, v] of Object.entries(rawReadAt)) {
      const ts = normalizeFrostTimestamp(v)
      if (ts !== undefined) normalizedReadAt[k] = ts
    }
  }
  return {
    friendUid,
    lastExpired,
    meta: {
      kind: raw.kind === 'group' ? 'group' : 'dm',
      members: rawMembers,
      createdAt: normalizeFrostTimestamp(raw.createdAt) ?? 0,
      lastMessage: rawLast && typeof rawLast === 'object' && !lastExpired
        ? {
            sender: typeof rawLast.sender === 'string' ? rawLast.sender : '',
            content: typeof rawLast.content === 'string' ? rawLast.content : '',
            sentAt: rawLastSentAt,
          }
        : null,
      readAt: normalizedReadAt,
    },
  }
}

export function useFrostDirectMessages(friends: Ref<readonly FrostFriendSummary[]>) {
  const { frostUser } = useFrostAuth()
  const { isOpen: friendsDrawerOpen } = useFriendsDrawer()
  const myUid = computed(() => frostUser.value?.uid || '')

  async function markConversationRead(friendUid: string): Promise<void> {
    const uid = myUid.value
    if (!uid || !friendUid) return
    const chatKey = getDmChatKey(uid, friendUid)
    const now = Date.now()
    const existing = metaByFriendUid.value[friendUid]
    if (existing) {
      metaByFriendUid.value = {
        ...metaByFriendUid.value,
        [friendUid]: {
          ...existing,
          readAt: {
            ...existing.readAt,
            [uid]: now,
          },
        },
      }
    }
    try {
      await rtdbRestJson(`frostChats/${encodeURIComponent(chatKey)}/meta/readAt`, {
        method: 'PATCH',
        body: {
          [uid]: now,
        },
      })
    } catch {
      // Non-fatal if chat does not exist yet
    }
  }

  function clearMidnightResetTimer() {
    if (midnightResetTimer !== undefined) {
      clearTimeout(midnightResetTimer)
      midnightResetTimer = undefined
    }
  }

  function stopCountdownTimer() {
    if (countdownIntervalTimer !== undefined) {
      clearInterval(countdownIntervalTimer)
      countdownIntervalTimer = undefined
    }
  }

  async function pruneExpiredMessagesInChatKey(
    chatKey: string,
    cutoffMs: number,
    clearLastMessageIfStale: boolean,
    extraExpiredIds: string[] = [],
  ): Promise<void> {
    if (!chatKey) return
    const lockKey = `${chatKey}:${cutoffMs}`
    if (activePruneKeys.has(lockKey)) return
    activePruneKeys.add(lockKey)
    try {
      const rawMessages = await rtdbRestJson<Record<string, Partial<FrostDirectMessage>>>(
        `frostChats/${encodeURIComponent(chatKey)}/messages`,
      ).catch(() => undefined)

      const idsToDelete = new Set<string>(extraExpiredIds)
      let allExpired = Boolean(rawMessages)
      if (rawMessages && typeof rawMessages === 'object') {
        const entries = Object.entries(rawMessages)
        if (entries.length === 0) allExpired = false
        for (const [msgId, entry] of entries) {
          const sentAt = entry ? normalizeFrostTimestamp(entry.sentAt) ?? 0 : 0
          if (sentAt < cutoffMs) {
            idsToDelete.add(msgId)
          } else {
            allExpired = false
          }
        }
      } else {
        allExpired = false
      }

      if (allExpired && idsToDelete.size > 0) {
        await rtdbRestJson(`frostChats/${encodeURIComponent(chatKey)}/messages`, {
          method: 'DELETE',
        }).catch(() => {})
      } else if (idsToDelete.size > 0) {
        await Promise.all(
          Array.from(idsToDelete).map((msgId) =>
            rtdbRestJson(
              `frostChats/${encodeURIComponent(chatKey)}/messages/${encodeURIComponent(msgId)}`,
              { method: 'DELETE' },
            ).catch(() => {}),
          ),
        )
      }

      if (clearLastMessageIfStale) {
        await rtdbRestJson(`frostChats/${encodeURIComponent(chatKey)}/meta/lastMessage`, {
          method: 'DELETE',
        }).catch(() => {})
      }
    } finally {
      activePruneKeys.delete(lockKey)
    }
  }

  function applyLocalIstMidnightCleanup(cutoffMs: number) {
    const nextMessages: Record<string, FrostDirectMessage[]> = {}
    for (const [fUid, msgs] of Object.entries(messagesByFriendUid.value)) {
      nextMessages[fUid] = msgs.filter((m) => m.sentAt >= cutoffMs)
    }
    messagesByFriendUid.value = nextMessages

    const nextMetas: Record<string, FrostChatMeta> = {}
    for (const [fUid, meta] of Object.entries(metaByFriendUid.value)) {
      const lastAt = typeof meta.lastMessage?.sentAt === 'number' ? meta.lastMessage.sentAt : 0
      nextMetas[fUid] = meta.lastMessage && lastAt < cutoffMs
        ? { ...meta, lastMessage: null }
        : meta
    }
    metaByFriendUid.value = nextMetas
  }

  async function pruneAllActiveChatsForCutoff(uid: string, cutoffMs: number): Promise<void> {
    if (!uid) return
    const entries = Object.entries(metaByFriendUid.value)
    await Promise.all(
      entries.map(([friendUid, meta]) => {
        const lastAt = typeof meta.lastMessage?.sentAt === 'number' ? meta.lastMessage.sentAt : 0
        const isLastStale = Boolean(meta.lastMessage) && lastAt < cutoffMs
        return pruneExpiredMessagesInChatKey(getDmChatKey(uid, friendUid), cutoffMs, isLastStale)
      }),
    )
  }

  function scheduleNextMidnightReset() {
    clearMidnightResetTimer()
    const uid = myUid.value
    if (!uid) return
    const now = Date.now()
    const nextResetAt = getNextIstMidnightMs(now)
    const delayMs = Math.min(0x7fffffff, Math.max(500, nextResetAt - now))
    midnightResetTimer = setTimeout(() => {
      const fireNow = Date.now()
      const currentUid = myUid.value
      if (currentUid && fireNow >= nextResetAt - 1000) {
        const cutoffMs = getLatestIstMidnightMs(fireNow)
        prunedCycleKey = `${currentUid}:${cutoffMs}`
        applyLocalIstMidnightCleanup(cutoffMs)
        istResetCountdown.value = formatIstResetCountdown(fireNow)
        void pruneAllActiveChatsForCutoff(currentUid, cutoffMs)
      }
      scheduleNextMidnightReset()
    }, delayMs)
  }

  async function discoverMissingFriendDmChats(currentUid: string, existingKeys: Set<string>, epoch: number): Promise<void> {
    const missing = friends.value
      .map((friend) => getDmChatKey(currentUid, friend.uid))
      .filter((chatKey) => !existingKeys.has(chatKey) && !probedDmChatKeys.has(chatKey))
    if (missing.length === 0) return

    for (const chatKey of missing) {
      probedDmChatKeys.add(chatKey)
    }

    await Promise.all(
      missing.map(async (chatKey) => {
        try {
          const metaRaw = await rtdbRestJson<Record<string, unknown>>(`frostChats/${encodeURIComponent(chatKey)}/meta`)
          if (epoch !== metaEpoch || !metaRaw || typeof metaRaw !== 'object') return
          await rtdbRestJson(`frostUserChats/${encodeURIComponent(currentUid)}/${encodeURIComponent(chatKey)}`, {
            method: 'PUT',
            body: true,
          }).catch(() => {})
          const nowMs = Date.now()
          const cutoffMs = getLatestIstMidnightMs(nowMs)
          const parsed = normalizeRtdbChatMeta(chatKey, currentUid, metaRaw, nowMs)
          if (!parsed) return
          metaByFriendUid.value = {
            ...metaByFriendUid.value,
            [parsed.friendUid]: parsed.meta,
          }
          if (parsed.lastExpired) {
            void pruneExpiredMessagesInChatKey(chatKey, cutoffMs, true)
          }
        } catch {
          // Chat does not exist yet
        }
      }),
    )
  }

  async function refreshMetaRestSnapshot(currentUid: string, epoch: number): Promise<void> {
    if (!currentUid) return
    try {
      const userChatsRaw = await rtdbRestJson<Record<string, unknown>>(`frostUserChats/${encodeURIComponent(currentUid)}`)
      if (epoch !== metaEpoch) return
      const keySet = new Set<string>()
      if (userChatsRaw && typeof userChatsRaw === 'object') {
        for (const [chatKey, active] of Object.entries(userChatsRaw)) {
          if (active && chatKey) keySet.add(chatKey)
        }
      }
      for (const friend of friends.value) {
        const dmKey = getDmChatKey(currentUid, friend.uid)
        if (!keySet.has(dmKey) && !probedDmChatKeys.has(dmKey)) {
          keySet.add(dmKey)
          probedDmChatKeys.add(dmKey)
        }
      }
      if (keySet.size === 0) return

      const nowMs = Date.now()
      const cutoffMs = getLatestIstMidnightMs(nowMs)
      const cycleKey = `${currentUid}:${cutoffMs}`
      const runCycleSweep = prunedCycleKey !== cycleKey
      if (runCycleSweep) {
        prunedCycleKey = cycleKey
      }

      const settled = await Promise.allSettled(
        Array.from(keySet).map(async (chatKey) => {
          const raw = await rtdbRestJson<Record<string, unknown>>(`frostChats/${encodeURIComponent(chatKey)}/meta`)
          return { chatKey, raw }
        }),
      )
      if (epoch !== metaEpoch) return

      const next: Record<string, FrostChatMeta> = { ...metaByFriendUid.value }
      for (const item of settled) {
        if (item.status !== 'fulfilled' || !item.value.raw || typeof item.value.raw !== 'object') continue
        const { chatKey, raw } = item.value
        if (!userChatsRaw || !userChatsRaw[chatKey]) {
          void rtdbRestJson(`frostUserChats/${encodeURIComponent(currentUid)}/${encodeURIComponent(chatKey)}`, {
            method: 'PUT',
            body: true,
          }).catch(() => {})
        }
        const parsed = normalizeRtdbChatMeta(chatKey, currentUid, raw, nowMs)
        if (!parsed) continue
        next[parsed.friendUid] = parsed.meta
        if (runCycleSweep || parsed.lastExpired) {
          void pruneExpiredMessagesInChatKey(chatKey, cutoffMs, parsed.lastExpired)
        }
      }
      metaByFriendUid.value = next
    } catch (err) {
      if (epoch === metaEpoch && !dmError.value) {
        dmError.value = formatDmRtdbError(err, 'Could not sync messages from Firebase RTDB.')
      }
    }
  }

  function syncMetaListeners(currentUid: string, drawerOpen: boolean) {
    stopMetaListeners(!currentUid)
    if (!currentUid) return
    const epoch = metaEpoch

    if (!drawerOpen) {
      void refreshMetaRestSnapshot(currentUid, epoch)
      if (typeof window !== 'undefined') {
        metaIdlePollTimer = setInterval(() => {
          if (epoch === metaEpoch) {
            void refreshMetaRestSnapshot(currentUid, epoch)
          }
        }, DM_IDLE_POLL_MS)
      }
      return
    }

    try {
      const rtdb = acquireFrostRealtimeDb('friends-drawer-dm')
      unsubUserChats = onValue(
        dbRef(rtdb, `frostUserChats/${currentUid}`),
        (snapshot) => {
          if (epoch !== metaEpoch) return
          const rawKeys = snapshot.val() as Record<string, unknown> | null
          const activeKeys = new Set<string>()
          if (rawKeys && typeof rawKeys === 'object') {
            for (const [chatKey, active] of Object.entries(rawKeys)) {
              if (active && chatKey) activeKeys.add(chatKey)
            }
          }

          for (const [existingKey, unsub] of Array.from(perChatMetaUnsubs.entries())) {
            if (!activeKeys.has(existingKey)) {
              unsub()
              perChatMetaUnsubs.delete(existingKey)
            }
          }

          for (const chatKey of activeKeys) {
            if (perChatMetaUnsubs.has(chatKey)) continue
            const unsub = onValue(
              dbRef(rtdb, `frostChats/${chatKey}/meta`),
              (metaSnap) => {
                if (epoch !== metaEpoch) return
                const rawMeta = metaSnap.val() as Record<string, unknown> | null
                const nowMs = Date.now()
                const cutoffMs = getLatestIstMidnightMs(nowMs)
                const cycleKey = `${currentUid}:${cutoffMs}`
                const runCycleSweep = prunedCycleKey !== cycleKey
                if (runCycleSweep) {
                  prunedCycleKey = cycleKey
                }
                if (!rawMeta || typeof rawMeta !== 'object') {
                  const fallbackFriend = extractFriendUidFromChatMembers(undefined, currentUid, chatKey)
                  if (fallbackFriend && metaByFriendUid.value[fallbackFriend]) {
                    const next = { ...metaByFriendUid.value }
                    delete next[fallbackFriend]
                    metaByFriendUid.value = next
                  }
                  return
                }
                const parsed = normalizeRtdbChatMeta(chatKey, currentUid, rawMeta, nowMs)
                if (!parsed) return
                metaByFriendUid.value = {
                  ...metaByFriendUid.value,
                  [parsed.friendUid]: parsed.meta,
                }
                if (runCycleSweep || parsed.lastExpired) {
                  void pruneExpiredMessagesInChatKey(chatKey, cutoffMs, parsed.lastExpired)
                }
              },
              (err) => {
                if (epoch === metaEpoch && !dmError.value) {
                  dmError.value = formatDmRtdbError(err, 'Could not sync chat metadata from Firebase RTDB.')
                }
              },
            )
            perChatMetaUnsubs.set(chatKey, unsub)
          }

          void discoverMissingFriendDmChats(currentUid, activeKeys, epoch)
        },
        (err) => {
          if (epoch === metaEpoch && !dmError.value) {
            dmError.value = formatDmRtdbError(err, 'Could not sync chats from Firebase RTDB.')
          }
        },
      )
    } catch (err) {
      dmError.value = formatDmRtdbError(err, 'Firebase RTDB unavailable.')
    }
  }

  function syncActiveMessageListener(currentUid: string, friendUid: string, streamEnabled: boolean) {
    if (!currentUid || !friendUid || !streamEnabled) {
      stopActiveMessageListener()
      return
    }
    const chatKey = getDmChatKey(currentUid, friendUid)
    if (activeSubscribedChatKey === chatKey && activeMsgUnsub) return
    stopActiveMessageListener()
    activeSubscribedChatKey = chatKey
    const epoch = msgEpoch

    try {
      const rtdb = acquireFrostRealtimeDb('friends-drawer-dm-active')
      activeMsgUnsub = onValue(
        dbQuery(
          dbRef(rtdb, `frostChats/${chatKey}/messages`),
          orderByChild('sentAt'),
          limitToLast(FROST_DM_MESSAGE_LIMIT),
        ),
        (snapshot) => {
          if (epoch !== msgEpoch || activeSubscribedChatKey !== chatKey) return
          const nowMs = Date.now()
          const cutoffMs = getLatestIstMidnightMs(nowMs)
          const rawVal = snapshot.val() as Record<string, Partial<FrostDirectMessage>> | null
          const raw: Record<string, Partial<FrostDirectMessage>> = {}
          const expiredIds: string[] = []
          if (rawVal && typeof rawVal === 'object') {
            for (const [msgId, data] of Object.entries(rawVal)) {
              if (!data || typeof data !== 'object') continue
              const sentAt = normalizeFrostTimestamp(data.sentAt) ?? 0
              if (isDmMessageExpiredForIstDay(sentAt, nowMs)) {
                expiredIds.push(msgId)
              }
              raw[msgId] = data
            }
          }
          const parsed = parseDmMessages(raw, cutoffMs)
          if (expiredIds.length > 0) {
            const clearLast = parsed.length === 0
            void pruneExpiredMessagesInChatKey(chatKey, cutoffMs, clearLast, expiredIds)
          }
          messagesByFriendUid.value = {
            ...messagesByFriendUid.value,
            [friendUid]: parsed,
          }
          const latest = parsed[parsed.length - 1]
          if (
            activeFriendUid.value === friendUid &&
            latest &&
            latest.sender !== currentUid &&
            isDmConversationUnread(metaByFriendUid.value[friendUid], currentUid, cutoffMs)
          ) {
            void markConversationRead(friendUid)
          }
        },
        (err) => {
          if (epoch === msgEpoch) {
            dmError.value = formatDmRtdbError(err, 'Could not load direct messages from Firebase RTDB.')
          }
        },
      )
    } catch (err) {
      dmError.value = formatDmRtdbError(err, 'Firebase RTDB unavailable.')
    }
  }

  if (!initialized) {
    initialized = true

    watch(
      [myUid, friends, friendsDrawerOpen] as const,
      ([uid, friendList, drawerOpen], prev) => {
        const prevUid = prev?.[0] || ''
        const prevDrawer = prev?.[2]
        if (!uid) {
          stopMetaListeners(true)
          stopActiveMessageListener()
          clearMidnightResetTimer()
          prunedCycleKey = ''
          messagesByFriendUid.value = {}
          activeFriendUid.value = ''
          return
        }
        if (uid !== prevUid || drawerOpen !== prevDrawer) {
          syncMetaListeners(uid, drawerOpen)
          if (uid !== prevUid) {
            scheduleNextMidnightReset()
          }
        } else if (friendList.length > 0) {
          const knownKeys = new Set<string>(
            Object.keys(metaByFriendUid.value).map((fUid) => getDmChatKey(uid, fUid)),
          )
          void discoverMissingFriendDmChats(uid, knownKeys, metaEpoch)
        }
        if (activeFriendUid.value && !friendList.some((f) => f.uid === activeFriendUid.value)) {
          activeFriendUid.value = friendList[0]?.uid || ''
        }
        syncActiveMessageListener(uid, activeFriendUid.value, drawerOpen)
      },
      { immediate: true },
    )

    watch(
      [myUid, activeFriendUid, friendsDrawerOpen] as const,
      ([uid, friendUid, drawerOpen]) => {
        dmError.value = ''
        syncActiveMessageListener(uid, friendUid, drawerOpen)
        if (drawerOpen) {
          istResetCountdown.value = formatIstResetCountdown()
          if (countdownIntervalTimer === undefined) {
            countdownIntervalTimer = setInterval(() => {
              istResetCountdown.value = formatIstResetCountdown()
            }, 1_000)
          }
        } else {
          stopCountdownTimer()
        }
        if (uid && friendUid && drawerOpen && isDmConversationUnread(metaByFriendUid.value[friendUid], uid, getLatestIstMidnightMs())) {
          void markConversationRead(friendUid)
        }
      },
      { immediate: true },
    )
  }

  function selectConversation(friendUid: string) {
    activeFriendUid.value = friendUid
    if (friendUid && myUid.value && isDmConversationUnread(metaByFriendUid.value[friendUid], myUid.value, getLatestIstMidnightMs())) {
      void markConversationRead(friendUid)
    }
  }

  async function sendDirectMessage(friendUid: string, rawContent: string): Promise<FrostDirectMessage> {
    const uid = myUid.value
    if (!uid) throw new Error('Sign in with your Frost account to send messages.')
    const content = rawContent.trim()
    if (!content) throw new Error('Message cannot be empty.')
    if (!friendUid) throw new Error('Select a friend to message.')

    dmSending.value = true
    dmError.value = ''
    try {
      const chatKey = getDmChatKey(uid, friendUid)
      const now = Date.now()
      const existingMeta = metaByFriendUid.value[friendUid]
      const payload = {
        sender: uid,
        content,
        sentAt: now,
      }

      const pushed = await rtdbRestJson<{ name?: string }>(
        `frostChats/${encodeURIComponent(chatKey)}/messages`,
        {
          method: 'POST',
          body: payload,
        },
      )
      const msgId = pushed?.name || `${now}`
      const createdAt = existingMeta?.createdAt || now

      await Promise.all([
        rtdbRestJson(`frostChats/${encodeURIComponent(chatKey)}/meta`, {
          method: 'PATCH',
          body: {
            kind: 'dm',
            members: {
              [uid]: true,
              [friendUid]: true,
            },
            createdAt,
            lastMessage: payload,
          },
        }),
        rtdbRestJson(`frostChats/${encodeURIComponent(chatKey)}/meta/readAt`, {
          method: 'PATCH',
          body: {
            [uid]: now,
          },
        }),
        rtdbRestJson(`frostUserChats/${encodeURIComponent(uid)}/${encodeURIComponent(chatKey)}`, {
          method: 'PUT',
          body: true,
        }),
        rtdbRestJson(`frostUserChats/${encodeURIComponent(friendUid)}/${encodeURIComponent(chatKey)}`, {
          method: 'PUT',
          body: true,
        }).catch(() => {}),
      ])

      const created: FrostDirectMessage = {
        id: msgId,
        ...payload,
      }
      const currentList = messagesByFriendUid.value[friendUid] || []
      if (!currentList.some((m) => m.id === msgId)) {
        messagesByFriendUid.value = {
          ...messagesByFriendUid.value,
          [friendUid]: [...currentList, created],
        }
      }
      metaByFriendUid.value = {
        ...metaByFriendUid.value,
        [friendUid]: {
          kind: 'dm',
          members: { [uid]: true, [friendUid]: true },
          createdAt,
          lastMessage: payload,
          readAt: {
            ...existingMeta?.readAt,
            [uid]: now,
          },
        },
      }

      return created
    } catch (err) {
      const message = formatDmRtdbError(err, 'Failed to send direct message.')
      dmError.value = message
      throw new Error(message)
    } finally {
      dmSending.value = false
    }
  }

  async function deleteDirectMessage(friendUid: string, messageId: string): Promise<void> {
    const uid = myUid.value
    if (!uid || !friendUid || !messageId) return
    dmError.value = ''
    try {
      const chatKey = getDmChatKey(uid, friendUid)
      await rtdbRestJson(
        `frostChats/${encodeURIComponent(chatKey)}/messages/${encodeURIComponent(messageId)}`,
        { method: 'DELETE' },
      )
      const currentList = messagesByFriendUid.value[friendUid]
      if (currentList) {
        messagesByFriendUid.value = {
          ...messagesByFriendUid.value,
          [friendUid]: currentList.filter((m) => m.id !== messageId),
        }
      }
    } catch (err) {
      const message = formatDmRtdbError(err, 'Failed to delete direct message.')
      dmError.value = message
      throw new Error(message)
    }
  }

  const activeMessages = computed(() => {
    if (!activeFriendUid.value) return []
    const msgs = messagesByFriendUid.value[activeFriendUid.value] || []
    const cutoffMs = getLatestIstMidnightMs()
    return msgs.filter((m) => m.sentAt >= cutoffMs)
  })

  const unreadSummary = computed(() =>
    computeUnreadDmCounts(friends.value, metaByFriendUid.value, myUid.value, getLatestIstMidnightMs()),
  )
  const unreadByFriendUid = computed(() => unreadSummary.value.unreadByUid)
  const totalUnreadCount = computed(() => unreadSummary.value.totalUnread)

  return {
    activeFriendUid,
    activeMessages,
    messagesByFriendUid: readonly(messagesByFriendUid),
    metaByFriendUid: readonly(metaByFriendUid),
    unreadByFriendUid,
    totalUnreadCount,
    istResetLabel: FROST_CHAT_RESET_LABEL,
    istResetCountdown: readonly(istResetCountdown),
    dmSending: readonly(dmSending),
    dmError,
    selectConversation,
    markConversationRead,
    sendDirectMessage,
    deleteDirectMessage,
  }
}
