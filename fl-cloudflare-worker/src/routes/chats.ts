import type { FirebaseAuthClaims } from '../auth/firebaseJwt'
import { pushToOnlineUsers } from '../helpers/push'
import type { FrostChatMessage, FrostChatMeta, SessionInvitePayload } from '../types'
import { HttpError, jsonOk, readJsonBody } from '../utils/http'
import { dmChatKey, getLatestIstMidnightMs, isDmMessageExpiredForIstDay } from '../utils/retention'
import { MAX_CHAT_MESSAGE_CHARS, isValidUid, sanitizeChatKey } from '../utils/validation'

interface DbChatRow {
  chat_key: string
  kind: 'dm' | 'group'
  name: string | null
  created_at: number
  updated_at: number
  last_message_sender: string | null
  last_message_content: string | null
  last_message_sent_at: number | null
}

interface DbMemberRow {
  chat_key: string
  uid: string
  read_at: number
  joined_at: number
}

interface DbMessageRow {
  id: string
  chat_key: string
  sender: string
  content: string
  sent_at: number
  edited_at: number | null
  session_invite_json: string | null
}

function parseDmParticipants(chatKey: string): string[] {
  if (!chatKey.startsWith('dm__')) return []
  return chatKey.slice(4).split('__').filter(Boolean)
}

async function assertChatAccess(env: Env, chatKey: string, uid: string): Promise<{ kind: 'dm' | 'group'; memberUids: string[] }> {
  const cleanKey = sanitizeChatKey(chatKey)
  if (!cleanKey) {
    throw new HttpError(400, 'Invalid chat key.', 'invalid_chat')
  }

  const membersResult = await env.DB.prepare('SELECT uid FROM frost_chat_members WHERE chat_key = ?')
    .bind(cleanKey)
    .all<{ uid: string }>()

  const memberUids = membersResult.results.map((m) => m.uid)
  if (memberUids.includes(uid)) {
    return { kind: cleanKey.startsWith('grp_') ? 'group' : 'dm', memberUids }
  }

  const dmParts = parseDmParticipants(cleanKey)
  if (dmParts.length === 2 && dmParts.includes(uid)) {
    return { kind: 'dm', memberUids: dmParts.sort() }
  }

  throw new HttpError(403, 'You do not have access to this conversation.', 'forbidden')
}

async function ensureDmChatExists(env: Env, chatKey: string, members: string[], now: number): Promise<void> {
  const sorted = Array.from(new Set(members)).sort()
  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO frost_chats (chat_key, kind, name, created_at, updated_at)
       VALUES (?, 'dm', NULL, ?, ?)
       ON CONFLICT(chat_key) DO NOTHING`,
    ).bind(chatKey, now, now),
    ...sorted.map((memberUid) =>
      env.DB.prepare(
        `INSERT INTO frost_chat_members (chat_key, uid, read_at, joined_at)
         VALUES (?, ?, 0, ?)
         ON CONFLICT(chat_key, uid) DO NOTHING`,
      ).bind(chatKey, memberUid, now),
    ),
  ])
}

function rowToMessage(row: DbMessageRow): FrostChatMessage {
  let sessionInvite: SessionInvitePayload | undefined
  if (row.session_invite_json) {
    try {
      sessionInvite = JSON.parse(row.session_invite_json) as SessionInvitePayload
    } catch {
      sessionInvite = undefined
    }
  }
  return {
    id: row.id,
    chatKey: row.chat_key,
    sender: row.sender,
    content: row.content,
    sentAt: row.sent_at,
    ...(row.edited_at !== null ? { editedAt: row.edited_at } : {}),
    ...(sessionInvite ? { sessionInvite } : {}),
  }
}

function buildChatMeta(row: DbChatRow, members: DbMemberRow[], cutoffMs: number): FrostChatMeta {
  const readAt: Record<string, number> = {}
  const memberUids: string[] = []
  for (const m of members) {
    memberUids.push(m.uid)
    if (m.read_at > 0) readAt[m.uid] = m.read_at
  }
  const lastAt = row.last_message_sent_at ?? 0
  const lastValid =
    Boolean(row.last_message_sender && row.last_message_content && lastAt >= cutoffMs)
  return {
    chatKey: row.chat_key,
    kind: row.kind === 'group' ? 'group' : 'dm',
    ...(row.name ? { name: row.name } : {}),
    members: memberUids,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    lastMessage: lastValid
      ? {
          sender: row.last_message_sender!,
          content: row.last_message_content!,
          sentAt: lastAt,
        }
      : null,
    readAt,
  }
}

export async function handleChatsRoute(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  claims: FirebaseAuthClaims,
  path: string,
): Promise<Response | null> {
  if (path === '/api/chats' && request.method === 'GET') {
    const now = Date.now()
    const cutoffMs = getLatestIstMidnightMs(now)

    const { results: chatRows } = await env.DB.prepare(
      `SELECT c.*
       FROM frost_chats c
       JOIN frost_chat_members m ON m.chat_key = c.chat_key
       WHERE m.uid = ?
       ORDER BY c.updated_at DESC
       LIMIT 100`,
    )
      .bind(claims.uid)
      .all<DbChatRow>()

    if (chatRows.length === 0) {
      return jsonOk({ chats: [], cutoffMs })
    }

    const keys = chatRows.map((c) => c.chat_key)
    const placeholders = keys.map(() => '?').join(', ')
    const { results: allMembers } = await env.DB.prepare(
      `SELECT * FROM frost_chat_members WHERE chat_key IN (${placeholders})`,
    )
      .bind(...keys)
      .all<DbMemberRow>()

    const membersByKey = new Map<string, DbMemberRow[]>()
    for (const m of allMembers) {
      const list = membersByKey.get(m.chat_key) || []
      list.push(m)
      membersByKey.set(m.chat_key, list)
    }

    const staleChatKeys = chatRows
      .filter((c) => c.last_message_sent_at !== null && isDmMessageExpiredForIstDay(c.last_message_sent_at, now))
      .map((c) => c.chat_key)

    if (staleChatKeys.length > 0) {
      ctx.waitUntil(
        (async () => {
          const p = staleChatKeys.map(() => '?').join(', ')
          await env.DB.batch([
            env.DB.prepare(`DELETE FROM frost_chat_messages WHERE chat_key IN (${p}) AND sent_at < ?`).bind(
              ...staleChatKeys,
              cutoffMs,
            ),
            env.DB.prepare(
              `UPDATE frost_chats
               SET last_message_sender = NULL, last_message_content = NULL, last_message_sent_at = NULL
               WHERE chat_key IN (${p}) AND last_message_sent_at < ?`,
            ).bind(...staleChatKeys, cutoffMs),
          ])
        })().catch(() => {}),
      )
    }

    const chats = chatRows.map((c) => buildChatMeta(c, membersByKey.get(c.chat_key) || [], cutoffMs))
    return jsonOk({ chats, cutoffMs })
  }

  if (path === '/api/chats/dm' && request.method === 'POST') {
    const body = await readJsonBody<{ friendUid?: string }>(request, 8_000)
    const friendUid = (body.friendUid || '').trim()
    if (!isValidUid(friendUid) || friendUid === claims.uid) {
      throw new HttpError(400, 'Invalid friend UID for DM.', 'invalid_target')
    }
    const now = Date.now()
    const cutoffMs = getLatestIstMidnightMs(now)
    const chatKey = dmChatKey(claims.uid, friendUid)
    await ensureDmChatExists(env, chatKey, [claims.uid, friendUid], now)

    const [chatRow, memberRows] = await Promise.all([
      env.DB.prepare('SELECT * FROM frost_chats WHERE chat_key = ?').bind(chatKey).first<DbChatRow>(),
      env.DB.prepare('SELECT * FROM frost_chat_members WHERE chat_key = ?').bind(chatKey).all<DbMemberRow>(),
    ])
    if (!chatRow) throw new HttpError(500, 'Failed to open DM conversation.')
    return jsonOk({ chat: buildChatMeta(chatRow, memberRows.results, cutoffMs) })
  }

  if (path === '/api/chats/group' && request.method === 'POST') {
    const body = await readJsonBody<{ name?: string; members?: string[] }>(request, 16_000)
    const name = (body.name || 'Frost Group').trim().slice(0, 80) || 'Frost Group'
    const memberSet = new Set<string>([claims.uid])
    for (const uid of body.members || []) {
      if (isValidUid(uid)) memberSet.add(uid.trim())
    }
    const members = Array.from(memberSet).slice(0, 50)
    const chatKey = `grp_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`
    const now = Date.now()
    const cutoffMs = getLatestIstMidnightMs(now)

    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO frost_chats (chat_key, kind, name, created_at, updated_at)
         VALUES (?, 'group', ?, ?, ?)`,
      ).bind(chatKey, name, now, now),
      ...members.map((uid) =>
        env.DB.prepare(
          'INSERT INTO frost_chat_members (chat_key, uid, read_at, joined_at) VALUES (?, ?, 0, ?)',
        ).bind(chatKey, uid, now),
      ),
    ])

    const chat: FrostChatMeta = {
      chatKey,
      kind: 'group',
      name,
      members,
      createdAt: now,
      updatedAt: now,
      lastMessage: null,
      readAt: {},
    }

    ctx.waitUntil(pushToOnlineUsers(env, members, { type: 'dm:meta', chatKey, chat, cutoffMs }))
    return jsonOk({ chat }, 201)
  }

  const chatMatch = /^\/api\/chats\/([^/]+)(\/.*)?$/.exec(path)
  if (!chatMatch) return null
  const chatKey = sanitizeChatKey(decodeURIComponent(chatMatch[1]))
  const subPath = chatMatch[2] || ''

  if (subPath === '/members' && request.method === 'POST') {
    const access = await assertChatAccess(env, chatKey, claims.uid)
    if (access.kind !== 'group') throw new HttpError(400, 'Cannot add members to a DM.', 'invalid_chat')
    const body = await readJsonBody<{ memberUid?: string }>(request, 4_000)
    const memberUid = (body.memberUid || '').trim()
    if (!isValidUid(memberUid)) throw new HttpError(400, 'Invalid member UID.', 'invalid_target')
    const now = Date.now()
    await env.DB.prepare(
      'INSERT INTO frost_chat_members (chat_key, uid, read_at, joined_at) VALUES (?, ?, 0, ?) ON CONFLICT(chat_key, uid) DO NOTHING',
    )
      .bind(chatKey, memberUid, now)
      .run()
    ctx.waitUntil(pushToOnlineUsers(env, [...access.memberUids, memberUid], { type: 'dm:members', chatKey }))
    return jsonOk({ ok: true })
  }

  const removeMemberMatch = /^\/members\/([^/]+)$/.exec(subPath)
  if (removeMemberMatch && request.method === 'DELETE') {
    const access = await assertChatAccess(env, chatKey, claims.uid)
    if (access.kind !== 'group') throw new HttpError(400, 'Cannot remove members from a DM.', 'invalid_chat')
    const targetUid = decodeURIComponent(removeMemberMatch[1]).trim()
    await env.DB.prepare('DELETE FROM frost_chat_members WHERE chat_key = ? AND uid = ?')
      .bind(chatKey, targetUid)
      .run()
    ctx.waitUntil(pushToOnlineUsers(env, access.memberUids, { type: 'dm:members', chatKey }))
    return jsonOk({ ok: true })
  }

  if (subPath === '/messages' && request.method === 'GET') {
    const access = await assertChatAccess(env, chatKey, claims.uid)
    const now = Date.now()
    const cutoffMs = getLatestIstMidnightMs(now)
    const url = new URL(request.url)
    const rawLimit = Number.parseInt(url.searchParams.get('limit') || '50', 10)
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 50

    ctx.waitUntil(
      env.DB.prepare('DELETE FROM frost_chat_messages WHERE chat_key = ? AND sent_at < ?')
        .bind(chatKey, cutoffMs)
        .run()
        .catch(() => {}),
    )

    const { results } = await env.DB.prepare(
      `SELECT * FROM (
         SELECT * FROM frost_chat_messages
         WHERE chat_key = ? AND sent_at >= ?
         ORDER BY sent_at DESC, id DESC
         LIMIT ?
       ) ORDER BY sent_at ASC, id ASC`,
    )
      .bind(chatKey, cutoffMs, limit)
      .all<DbMessageRow>()

    if (access.kind === 'dm') {
      const chatRow = await env.DB.prepare('SELECT 1 FROM frost_chats WHERE chat_key = ?').bind(chatKey).first()
      if (!chatRow && results.length === 0) {
        return jsonOk({ messages: [], cutoffMs })
      }
    }

    return jsonOk({
      messages: results.map(rowToMessage),
      cutoffMs,
    })
  }

  if (subPath === '/messages' && request.method === 'POST') {
    const access = await assertChatAccess(env, chatKey, claims.uid)
    const body = await readJsonBody<{
      content?: string
      sessionInvite?: SessionInvitePayload
    }>(request, 32_000)

    const content = (body.content || '').trim()
    if (!content) throw new HttpError(400, 'Message cannot be empty.', 'empty_message')
    if (content.length > MAX_CHAT_MESSAGE_CHARS) {
      throw new HttpError(400, `Message exceeds ${MAX_CHAT_MESSAGE_CHARS} characters.`, 'message_too_long')
    }

    const now = Date.now()
    const cutoffMs = getLatestIstMidnightMs(now)
    const msgId = `m_${now}_${crypto.randomUUID().slice(0, 8)}`
    const sessionInvite =
      body.sessionInvite && typeof body.sessionInvite.sessionId === 'string' && body.sessionInvite.sessionId.trim()
        ? {
            id: Number.isFinite(body.sessionInvite.id) ? body.sessionInvite.id : 1,
            sessionId: body.sessionInvite.sessionId.trim(),
            status: body.sessionInvite.status || 'pending',
            ...(body.sessionInvite.serverAddress ? { serverAddress: String(body.sessionInvite.serverAddress) } : {}),
            ...(body.sessionInvite.serverName ? { serverName: String(body.sessionInvite.serverName) } : {}),
          }
        : undefined
    const inviteJson = sessionInvite ? JSON.stringify(sessionInvite) : null

    if (access.kind === 'dm') {
      await ensureDmChatExists(env, chatKey, access.memberUids, now)
    }

    await env.DB.batch([
      env.DB.prepare(
        `INSERT INTO frost_chat_messages (id, chat_key, sender, content, sent_at, edited_at, session_invite_json)
         VALUES (?, ?, ?, ?, ?, NULL, ?)`,
      ).bind(msgId, chatKey, claims.uid, content, now, inviteJson),
      env.DB.prepare(
        `UPDATE frost_chats
         SET updated_at = ?, last_message_sender = ?, last_message_content = ?, last_message_sent_at = ?
         WHERE chat_key = ?`,
      ).bind(now, claims.uid, content, now, chatKey),
      env.DB.prepare(
        'UPDATE frost_chat_members SET read_at = ? WHERE chat_key = ? AND uid = ?',
      ).bind(now, chatKey, claims.uid),
      env.DB.prepare(
        'DELETE FROM frost_chat_messages WHERE chat_key = ? AND sent_at < ?',
      ).bind(chatKey, cutoffMs),
    ])

    const message: FrostChatMessage = {
      id: msgId,
      chatKey,
      sender: claims.uid,
      content,
      sentAt: now,
      ...(sessionInvite ? { sessionInvite } : {}),
    }

    ctx.waitUntil(
      pushToOnlineUsers(env, access.memberUids, {
        type: 'dm:message',
        chatKey,
        message,
        members: access.memberUids,
      }),
    )

    return jsonOk({ message }, 201)
  }

  if (subPath === '/read' && request.method === 'POST') {
    const access = await assertChatAccess(env, chatKey, claims.uid)
    const now = Date.now()
    if (access.kind === 'dm') {
      await ensureDmChatExists(env, chatKey, access.memberUids, now)
    }
    await env.DB.prepare('UPDATE frost_chat_members SET read_at = ? WHERE chat_key = ? AND uid = ?')
      .bind(now, chatKey, claims.uid)
      .run()
    ctx.waitUntil(
      pushToOnlineUsers(env, access.memberUids, {
        type: 'dm:read',
        chatKey,
        uid: claims.uid,
        readAt: now,
      }),
    )
    return jsonOk({ ok: true, readAt: now })
  }

  const inviteMsgMatch = /^\/messages\/([^/]+)\/invite$/.exec(subPath)
  if (inviteMsgMatch && request.method === 'PATCH') {
    const access = await assertChatAccess(env, chatKey, claims.uid)
    const messageId = decodeURIComponent(inviteMsgMatch[1]).trim()
    const body = await readJsonBody<{ status?: string }>(request, 4_000)
    const status = (body.status || '').trim()
    if (!status) throw new HttpError(400, 'Missing invite status.')

    const row = await env.DB.prepare('SELECT * FROM frost_chat_messages WHERE chat_key = ? AND id = ?')
      .bind(chatKey, messageId)
      .first<DbMessageRow>()
    if (!row || !row.session_invite_json) {
      throw new HttpError(404, 'Session invite message not found.', 'not_found')
    }
    const parsed = JSON.parse(row.session_invite_json) as SessionInvitePayload
    parsed.status = status
    await env.DB.prepare('UPDATE frost_chat_messages SET session_invite_json = ? WHERE chat_key = ? AND id = ?')
      .bind(JSON.stringify(parsed), chatKey, messageId)
      .run()

    ctx.waitUntil(
      pushToOnlineUsers(env, access.memberUids, {
        type: 'dm:updated',
        chatKey,
        messageId,
        sessionInvite: parsed,
      }),
    )
    return jsonOk({ ok: true, sessionInvite: parsed })
  }

  const msgMatch = /^\/messages\/([^/]+)$/.exec(subPath)
  if (msgMatch && request.method === 'PATCH') {
    const access = await assertChatAccess(env, chatKey, claims.uid)
    const messageId = decodeURIComponent(msgMatch[1]).trim()
    const body = await readJsonBody<{ content?: string }>(request, 16_000)
    const content = (body.content || '').trim()
    if (!content) throw new HttpError(400, 'Message cannot be empty.')
    if (content.length > MAX_CHAT_MESSAGE_CHARS) {
      throw new HttpError(400, `Message exceeds ${MAX_CHAT_MESSAGE_CHARS} characters.`)
    }

    const row = await env.DB.prepare('SELECT * FROM frost_chat_messages WHERE chat_key = ? AND id = ?')
      .bind(chatKey, messageId)
      .first<DbMessageRow>()
    if (!row) throw new HttpError(404, 'Message not found.', 'not_found')
    if (row.sender !== claims.uid) throw new HttpError(403, 'Cannot edit another user message.', 'forbidden')

    const now = Date.now()
    await env.DB.prepare('UPDATE frost_chat_messages SET content = ?, edited_at = ? WHERE chat_key = ? AND id = ?')
      .bind(content, now, chatKey, messageId)
      .run()

    const latest = await env.DB.prepare(
      'SELECT id FROM frost_chat_messages WHERE chat_key = ? ORDER BY sent_at DESC, id DESC LIMIT 1',
    )
      .bind(chatKey)
      .first<{ id: string }>()
    if (latest?.id === messageId) {
      await env.DB.prepare('UPDATE frost_chats SET last_message_content = ?, updated_at = ? WHERE chat_key = ?')
        .bind(content, now, chatKey)
        .run()
    }

    const updated = { ...rowToMessage(row), content, editedAt: now }
    ctx.waitUntil(
      pushToOnlineUsers(env, access.memberUids, {
        type: 'dm:edited',
        chatKey,
        message: updated,
      }),
    )
    return jsonOk({ message: updated })
  }

  if (msgMatch && request.method === 'DELETE') {
    const access = await assertChatAccess(env, chatKey, claims.uid)
    const messageId = decodeURIComponent(msgMatch[1]).trim()
    const row = await env.DB.prepare('SELECT * FROM frost_chat_messages WHERE chat_key = ? AND id = ?')
      .bind(chatKey, messageId)
      .first<DbMessageRow>()
    if (!row) return jsonOk({ ok: true })
    if (row.sender !== claims.uid) {
      throw new HttpError(403, 'Cannot delete another user message.', 'forbidden')
    }

    await env.DB.prepare('DELETE FROM frost_chat_messages WHERE chat_key = ? AND id = ?')
      .bind(chatKey, messageId)
      .run()

    const cutoffMs = getLatestIstMidnightMs()
    const nextLatest = await env.DB.prepare(
      'SELECT sender, content, sent_at FROM frost_chat_messages WHERE chat_key = ? AND sent_at >= ? ORDER BY sent_at DESC, id DESC LIMIT 1',
    )
      .bind(chatKey, cutoffMs)
      .first<{ sender: string; content: string; sent_at: number }>()

    await env.DB.prepare(
      'UPDATE frost_chats SET last_message_sender = ?, last_message_content = ?, last_message_sent_at = ? WHERE chat_key = ?',
    )
      .bind(
        nextLatest?.sender ?? null,
        nextLatest?.content ?? null,
        nextLatest?.sent_at ?? null,
        chatKey,
      )
      .run()

    ctx.waitUntil(
      pushToOnlineUsers(env, access.memberUids, {
        type: 'dm:deleted',
        chatKey,
        messageId,
      }),
    )
    return jsonOk({ ok: true, id: messageId })
  }

  return null
}
