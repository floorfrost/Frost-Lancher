import { computed, readonly, ref, watch, type Ref } from 'vue'
import { useFriendsDrawer } from './friendsDrawer'
import { useFrostAuth } from './frostAuth'
import { cfApiJson, onFrostCloudflareUserEvent } from './frostCloudflare'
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
const DM_IDLE_POLL_MS = 45_000

function formatDmError(err: unknown, fallback: string): string {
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
let metaPollTimer: ReturnType<typeof setInterval> | undefined
let midnightResetTimer: ReturnType<typeof setTimeout> | undefined
let countdownIntervalTimer: ReturnType<typeof setInterval> | undefined

function stopMetaListeners(clearState = false) {
  metaEpoch += 1
  if (metaPollTimer !== undefined) {
    clearInterval(metaPollTimer)
    metaPollTimer = undefined
  }
  if (clearState) {
    metaByFriendUid.value = {}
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
      await cfApiJson(`/api/chats/${encodeURIComponent(chatKey)}/read`, { method: 'POST' })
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
        applyLocalIstMidnightCleanup(cutoffMs)
        istResetCountdown.value = formatIstResetCountdown(fireNow)
      }
      scheduleNextMidnightReset()
    }, delayMs)
  }

  async function refreshChatsSnapshot(currentUid: string, epoch: number): Promise<void> {
    if (!currentUid) return
    try {
      const res = await cfApiJson<{
        chats?: Array<{
          chatKey: string
          kind?: 'dm' | 'group'
          members?: string[]
          createdAt?: number
          lastMessage?: FrostChatLastMessage | null
          readAt?: Record<string, number>
        }>
      }>('/api/chats')
      if (epoch !== metaEpoch) return
      const nowMs = Date.now()
      const next: Record<string, FrostChatMeta> = {}
      for (const chat of res.chats || []) {
        if (chat.kind && chat.kind !== 'dm' && !chat.chatKey.startsWith('dm__')) continue
        const friendUid = extractFriendUidFromChatMembers(chat.members, currentUid, chat.chatKey)
        if (!friendUid) continue
        const lastExpired = Boolean(chat.lastMessage && isDmMessageExpiredForIstDay(chat.lastMessage.sentAt, nowMs))
        next[friendUid] = {
          kind: 'dm',
          members: chat.members,
          createdAt: chat.createdAt ?? 0,
          lastMessage: chat.lastMessage && !lastExpired ? chat.lastMessage : null,
          readAt: chat.readAt ?? {},
        }
      }
      metaByFriendUid.value = next
    } catch (err) {
      if (epoch === metaEpoch && !dmError.value) {
        dmError.value = formatDmError(err, 'Could not sync chats from Cloudflare.')
      }
    }
  }

  async function loadMessagesForFriend(currentUid: string, friendUid: string, epoch: number): Promise<void> {
    if (!currentUid || !friendUid) return
    const chatKey = getDmChatKey(currentUid, friendUid)
    try {
      const res = await cfApiJson<{ messages?: FrostDirectMessage[] }>(
        `/api/chats/${encodeURIComponent(chatKey)}/messages?limit=${FROST_DM_MESSAGE_LIMIT}`,
      )
      if (epoch !== msgEpoch) return
      const cutoffMs = getLatestIstMidnightMs()
      const list = (res.messages || []).filter((m) => m.sentAt >= cutoffMs)
      messagesByFriendUid.value = {
        ...messagesByFriendUid.value,
        [friendUid]: list,
      }
      const latest = list[list.length - 1]
      if (
        activeFriendUid.value === friendUid &&
        latest &&
        latest.sender !== currentUid &&
        isDmConversationUnread(metaByFriendUid.value[friendUid], currentUid, cutoffMs)
      ) {
        void markConversationRead(friendUid)
      }
    } catch (err) {
      if (epoch === msgEpoch) {
        dmError.value = formatDmError(err, 'Could not load direct messages.')
      }
    }
  }

  function syncMetaListeners(currentUid: string, drawerOpen: boolean) {
    stopMetaListeners(!currentUid)
    if (!currentUid) return
    const epoch = metaEpoch
    void refreshChatsSnapshot(currentUid, epoch)
    if (typeof window !== 'undefined') {
      metaPollTimer = setInterval(() => {
        if (epoch === metaEpoch) {
          void refreshChatsSnapshot(currentUid, epoch)
        }
      }, drawerOpen ? 20_000 : DM_IDLE_POLL_MS)
    }
  }

  if (!initialized) {
    initialized = true

    onFrostCloudflareUserEvent((event) => {
      const currentUid = myUid.value
      if (!currentUid) return

      if (event.type === 'dm:message' && typeof event.chatKey === 'string' && event.message) {
        const msg = event.message as FrostDirectMessage
        const friendUid = extractFriendUidFromChatMembers(
          Array.isArray(event.members) ? (event.members as string[]) : undefined,
          currentUid,
          event.chatKey,
        )
        if (!friendUid) return
        const cutoffMs = getLatestIstMidnightMs()
        if (msg.sentAt < cutoffMs) return

        const existing = messagesByFriendUid.value[friendUid] || []
        if (!existing.some((m) => m.id === msg.id)) {
          messagesByFriendUid.value = {
            ...messagesByFriendUid.value,
            [friendUid]: [...existing, msg].slice(-FROST_DM_MESSAGE_LIMIT),
          }
        }
        const prevMeta = metaByFriendUid.value[friendUid]
        metaByFriendUid.value = {
          ...metaByFriendUid.value,
          [friendUid]: {
            kind: 'dm',
            members: prevMeta?.members || [currentUid, friendUid].sort(),
            createdAt: prevMeta?.createdAt || msg.sentAt,
            lastMessage: { sender: msg.sender, content: msg.content, sentAt: msg.sentAt },
            readAt: prevMeta?.readAt || {},
          },
        }
        if (friendsDrawerOpen.value && activeFriendUid.value === friendUid && msg.sender !== currentUid) {
          void markConversationRead(friendUid)
        }
        return
      }

      if (event.type === 'dm:deleted' && typeof event.chatKey === 'string' && typeof event.messageId === 'string') {
        const friendUid = extractFriendUidFromChatMembers(undefined, currentUid, event.chatKey)
        if (!friendUid) return
        const list = messagesByFriendUid.value[friendUid]
        if (list) {
          messagesByFriendUid.value = {
            ...messagesByFriendUid.value,
            [friendUid]: list.filter((m) => m.id !== event.messageId),
          }
        }
        return
      }

      if (event.type === 'dm:edited' && typeof event.chatKey === 'string' && event.message) {
        const updated = event.message as FrostDirectMessage
        const friendUid = extractFriendUidFromChatMembers(undefined, currentUid, event.chatKey)
        if (!friendUid) return
        const list = messagesByFriendUid.value[friendUid]
        if (list) {
          messagesByFriendUid.value = {
            ...messagesByFriendUid.value,
            [friendUid]: list.map((m) => (m.id === updated.id ? updated : m)),
          }
        }
        return
      }

      if (event.type === 'dm:read' && typeof event.chatKey === 'string' && typeof event.uid === 'string') {
        const friendUid = extractFriendUidFromChatMembers(undefined, currentUid, event.chatKey)
        if (!friendUid || !metaByFriendUid.value[friendUid]) return
        const readTs = typeof event.readAt === 'number' ? event.readAt : Date.now()
        metaByFriendUid.value = {
          ...metaByFriendUid.value,
          [friendUid]: {
            ...metaByFriendUid.value[friendUid],
            readAt: {
              ...metaByFriendUid.value[friendUid].readAt,
              [event.uid]: readTs,
            },
          },
        }
        return
      }

      if (event.type === 'dm:meta') {
        void refreshChatsSnapshot(currentUid, metaEpoch)
      }
    })

    watch(
      [myUid, friends, friendsDrawerOpen] as const,
      ([uid, friendList, drawerOpen], prev) => {
        const prevUid = prev?.[0] || ''
        const prevDrawer = prev?.[2]
        if (!uid) {
          stopMetaListeners(true)
          msgEpoch += 1
          clearMidnightResetTimer()
          messagesByFriendUid.value = {}
          activeFriendUid.value = ''
          return
        }
        if (uid !== prevUid || drawerOpen !== prevDrawer) {
          syncMetaListeners(uid, drawerOpen)
          if (uid !== prevUid) {
            scheduleNextMidnightReset()
          }
        }
        if (activeFriendUid.value && !friendList.some((f) => f.uid === activeFriendUid.value)) {
          activeFriendUid.value = friendList[0]?.uid || ''
        }
        if (drawerOpen && activeFriendUid.value) {
          msgEpoch += 1
          void loadMessagesForFriend(uid, activeFriendUid.value, msgEpoch)
        }
      },
      { immediate: true },
    )

    watch(
      [myUid, activeFriendUid, friendsDrawerOpen] as const,
      ([uid, friendUid, drawerOpen]) => {
        dmError.value = ''
        if (drawerOpen) {
          istResetCountdown.value = formatIstResetCountdown()
          if (countdownIntervalTimer === undefined) {
            countdownIntervalTimer = setInterval(() => {
              istResetCountdown.value = formatIstResetCountdown()
            }, 1_000)
          }
          if (uid && friendUid) {
            msgEpoch += 1
            void loadMessagesForFriend(uid, friendUid, msgEpoch)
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
    if (myUid.value && friendUid && friendsDrawerOpen.value) {
      msgEpoch += 1
      void loadMessagesForFriend(myUid.value, friendUid, msgEpoch)
    }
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
      const existingMeta = metaByFriendUid.value[friendUid]
      const res = await cfApiJson<{ message: FrostDirectMessage }>(
        `/api/chats/${encodeURIComponent(chatKey)}/messages`,
        {
          method: 'POST',
          body: { content },
        },
      )
      const created = res.message
      const currentList = messagesByFriendUid.value[friendUid] || []
      if (!currentList.some((m) => m.id === created.id)) {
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
          createdAt: existingMeta?.createdAt || created.sentAt,
          lastMessage: { sender: created.sender, content: created.content, sentAt: created.sentAt },
          readAt: {
            ...existingMeta?.readAt,
            [uid]: created.sentAt,
          },
        },
      }
      return created
    } catch (err) {
      const message = formatDmError(err, 'Failed to send direct message.')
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
      await cfApiJson(
        `/api/chats/${encodeURIComponent(chatKey)}/messages/${encodeURIComponent(messageId)}`,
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
      const message = formatDmError(err, 'Failed to delete direct message.')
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
