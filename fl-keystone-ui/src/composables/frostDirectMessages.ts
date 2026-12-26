import type { Unsubscribe as FirestoreUnsubscribe } from 'firebase/firestore'
import { computed, readonly, ref, watch, type Ref } from 'vue'
import { useFriendsDrawer } from './friendsDrawer'
import { getFrostFirestoreDb, useFrostAuth } from './frostAuth'
import { type FrostFriendSummary, normalizeFrostTimestamp } from './frostFriends'
import {
  FROST_CHAT_RESET_LABEL,
  FROST_FIRESTORE_WRITE_TIMEOUT_MS,
  formatIstResetCountdown,
  getLatestIstMidnightMs,
  getNextIstMidnightMs,
  isDmMessageExpiredForIstDay,
  resolveFirestoreActionError,
  withFirestoreTimeout,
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

let firestoreModulePromise: Promise<typeof import('firebase/firestore')> | undefined

function loadFirestore() {
  if (!firestoreModulePromise) {
    firestoreModulePromise = import('firebase/firestore')
  }
  return firestoreModulePromise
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
let unsubMeta: FirestoreUnsubscribe | undefined
let activeMsgUnsub: FirestoreUnsubscribe | undefined
let activeSubscribedChatKey = ''
let prunedCycleKey = ''
let midnightResetTimer: ReturnType<typeof setTimeout> | undefined
let countdownIntervalTimer: ReturnType<typeof setInterval> | undefined
const activePruneKeys = new Set<string>()

function stopMetaListeners() {
  metaEpoch += 1
  unsubMeta?.()
  unsubMeta = undefined
  metaByFriendUid.value = {}
}

function stopActiveMessageListener() {
  msgEpoch += 1
  activeMsgUnsub?.()
  activeMsgUnsub = undefined
  activeSubscribedChatKey = ''
}

export function useFrostDirectMessages(friends: Ref<readonly FrostFriendSummary[]>) {
  const { frostUser } = useFrostAuth()
  const { isOpen: friendsDrawerOpen } = useFriendsDrawer()
  const myUid = computed(() => frostUser.value?.uid || '')

  async function markConversationRead(friendUid: string): Promise<void> {
    const uid = myUid.value
    if (!uid || !friendUid) return
    const chatKey = getDmChatKey(uid, friendUid)
    try {
      const [db, { doc, updateDoc }] = await Promise.all([getFrostFirestoreDb(), loadFirestore()])
      await withFirestoreTimeout(
        updateDoc(doc(db, FROST_CHATS_FIRESTORE_COLLECTION, chatKey), {
          [`readAt.${uid}`]: Date.now(),
        }),
        FROST_FIRESTORE_WRITE_TIMEOUT_MS,
        'Timed out updating read status in Cloud Firestore.',
      )
    } catch {
      // Non-fatal if chat does not exist yet or rules prevent pre-creation read update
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
      const [db, { collection, deleteDoc, deleteField, doc, getDocs, limit, query, updateDoc, where }] =
        await Promise.all([getFrostFirestoreDb(), loadFirestore()])
      const staleSnap = await withFirestoreTimeout(
        getDocs(
          query(
            collection(db, FROST_CHATS_FIRESTORE_COLLECTION, chatKey, 'messages'),
            where('sentAt', '<', cutoffMs),
            limit(200),
          ),
        ),
        FROST_FIRESTORE_WRITE_TIMEOUT_MS,
        'Timed out querying expired chat messages.',
      ).catch(() => undefined)

      const idsToDelete = new Set<string>(extraExpiredIds)
      if (staleSnap) {
        for (const d of staleSnap.docs) idsToDelete.add(d.id)
      }

      await Promise.all(
        Array.from(idsToDelete).map((msgId) =>
          withFirestoreTimeout(
            deleteDoc(doc(db, FROST_CHATS_FIRESTORE_COLLECTION, chatKey, 'messages', msgId)),
            FROST_FIRESTORE_WRITE_TIMEOUT_MS,
            'Timed out deleting expired message.',
          ).catch(() => {}),
        ),
      )

      if (clearLastMessageIfStale) {
        await withFirestoreTimeout(
          updateDoc(doc(db, FROST_CHATS_FIRESTORE_COLLECTION, chatKey), {
            lastMessage: deleteField(),
          }),
          FROST_FIRESTORE_WRITE_TIMEOUT_MS,
          'Timed out clearing expired chat summary.',
        ).catch(() => {})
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

  function syncMetaListeners(currentUid: string) {
    stopMetaListeners()
    if (!currentUid) return
    const epoch = metaEpoch

    void Promise.all([getFrostFirestoreDb(), loadFirestore()])
      .then(([db, { collection, onSnapshot, query, where }]) => {
        if (epoch !== metaEpoch) return
        unsubMeta = onSnapshot(
          query(collection(db, FROST_CHATS_FIRESTORE_COLLECTION), where('members', 'array-contains', currentUid)),
          (snapshot) => {
            if (epoch !== metaEpoch) return
            const nowMs = Date.now()
            const cutoffMs = getLatestIstMidnightMs(nowMs)
            const cycleKey = `${currentUid}:${cutoffMs}`
            const runCycleSweep = prunedCycleKey !== cycleKey
            if (runCycleSweep) {
              prunedCycleKey = cycleKey
            }

            const next: Record<string, FrostChatMeta> = {}
            for (const docSnap of snapshot.docs) {
              const raw = docSnap.data() as Record<string, unknown> | undefined
              if (!raw) continue
              const rawMembers = raw.members as FrostChatMeta['members']
              const friendUid = extractFriendUidFromChatMembers(rawMembers, currentUid, docSnap.id)
              if (!friendUid) continue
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
              next[friendUid] = {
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
              }
              if (runCycleSweep || lastExpired) {
                void pruneExpiredMessagesInChatKey(docSnap.id, cutoffMs, lastExpired)
              }
            }
            metaByFriendUid.value = next
          },
          (err) => {
            void resolveFirestoreActionError('frostChats', err).then((msg) => {
              if (!dmError.value) dmError.value = msg
            })
          },
        )
      })
      .catch((err) => {
        void resolveFirestoreActionError('frostChats', err).then((msg) => {
          dmError.value = msg
        })
      })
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

    void Promise.all([getFrostFirestoreDb(), loadFirestore()])
      .then(([db, { collection, limit, onSnapshot, orderBy, query }]) => {
        if (epoch !== msgEpoch || activeSubscribedChatKey !== chatKey) return
        activeMsgUnsub = onSnapshot(
          query(
            collection(db, FROST_CHATS_FIRESTORE_COLLECTION, chatKey, 'messages'),
            orderBy('sentAt', 'desc'),
            limit(FROST_DM_MESSAGE_LIMIT),
          ),
          (snapshot) => {
            if (epoch !== msgEpoch || activeSubscribedChatKey !== chatKey) return
            const nowMs = Date.now()
            const cutoffMs = getLatestIstMidnightMs(nowMs)
            const raw: Record<string, Partial<FrostDirectMessage>> = {}
            const expiredIds: string[] = []
            for (const docSnap of snapshot.docs) {
              const data = docSnap.data() as Partial<FrostDirectMessage>
              const sentAt = normalizeFrostTimestamp(data.sentAt) ?? 0
              if (isDmMessageExpiredForIstDay(sentAt, nowMs)) {
                expiredIds.push(docSnap.id)
              }
              raw[docSnap.id] = data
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
            void resolveFirestoreActionError('frostChats/messages', err).then((msg) => {
              dmError.value = msg
            })
          },
        )
      })
      .catch((err) => {
        void resolveFirestoreActionError('frostChats/messages', err).then((msg) => {
          dmError.value = msg
        })
      })
  }

  if (!initialized) {
    initialized = true

    watch(
      [myUid, friends] as const,
      ([uid, friendList], prev) => {
        const prevUid = prev?.[0] || ''
        if (!uid) {
          stopMetaListeners()
          stopActiveMessageListener()
          clearMidnightResetTimer()
          prunedCycleKey = ''
          messagesByFriendUid.value = {}
          activeFriendUid.value = ''
          return
        }
        if (uid !== prevUid || !unsubMeta) {
          syncMetaListeners(uid)
          scheduleNextMidnightReset()
        }
        if (activeFriendUid.value && !friendList.some((f) => f.uid === activeFriendUid.value)) {
          activeFriendUid.value = friendList[0]?.uid || ''
        }
        syncActiveMessageListener(uid, activeFriendUid.value, friendsDrawerOpen.value)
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
      const [db, { collection, doc, setDoc }] = await Promise.all([getFrostFirestoreDb(), loadFirestore()])
      const chatKey = getDmChatKey(uid, friendUid)
      const now = Date.now()
      const existingMeta = metaByFriendUid.value[friendUid]
      const payload = {
        sender: uid,
        content,
        sentAt: now,
      }

      const newMsgRef = doc(collection(db, FROST_CHATS_FIRESTORE_COLLECTION, chatKey, 'messages'))
      await withFirestoreTimeout(
        setDoc(newMsgRef, payload),
        FROST_FIRESTORE_WRITE_TIMEOUT_MS,
        'Timed out sending message to Cloud Firestore.',
      )
      await withFirestoreTimeout(
        setDoc(
          doc(db, FROST_CHATS_FIRESTORE_COLLECTION, chatKey),
          {
            kind: 'dm',
            members: [uid, friendUid].sort(),
            createdAt: existingMeta?.createdAt || now,
            lastMessage: payload,
            readAt: {
              [uid]: now,
            },
          },
          { merge: true },
        ),
        FROST_FIRESTORE_WRITE_TIMEOUT_MS,
        'Timed out updating chat summary in Cloud Firestore.',
      )

      return {
        id: newMsgRef.id || `${now}`,
        ...payload,
      }
    } catch (err) {
      const message = await resolveFirestoreActionError('frostChats', err)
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
      const [db, { deleteDoc, doc }] = await Promise.all([getFrostFirestoreDb(), loadFirestore()])
      const chatKey = getDmChatKey(uid, friendUid)
      await withFirestoreTimeout(
        deleteDoc(doc(db, FROST_CHATS_FIRESTORE_COLLECTION, chatKey, 'messages', messageId)),
        FROST_FIRESTORE_WRITE_TIMEOUT_MS,
        'Timed out deleting message in Cloud Firestore.',
      )
    } catch (err) {
      const message = await resolveFirestoreActionError('frostChats/messages', err)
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
