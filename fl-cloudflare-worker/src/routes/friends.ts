import type { FirebaseAuthClaims } from '../auth/firebaseJwt'
import { pushToOnlineUsers } from '../helpers/push'
import type { FrostFriendRelation, FrostUserProfile } from '../types'
import { HttpError, jsonOk, readJsonBody } from '../utils/http'
import { deriveFrostFriendCode, pairIdOf } from '../utils/retention'
import { isValidUid } from '../utils/validation'
import { rowToUserProfile } from './users'

interface DbFriendRow {
  id: string
  from_uid: string
  from_name: string
  from_email: string
  from_code: string
  to_uid: string
  to_name: string
  to_email: string
  to_code: string
  status: 'pending' | 'accepted'
  created_at: number
  updated_at: number
}

function rowToRelation(row: DbFriendRow): FrostFriendRelation {
  return {
    id: row.id,
    participants: [row.from_uid, row.to_uid].sort(),
    fromUid: row.from_uid,
    fromName: row.from_name,
    fromEmail: row.from_email,
    fromCode: row.from_code,
    toUid: row.to_uid,
    toName: row.to_name,
    toEmail: row.to_email,
    toCode: row.to_code,
    status: row.status === 'accepted' ? 'accepted' : 'pending',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export async function handleFriendsRoute(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  claims: FirebaseAuthClaims,
  path: string,
): Promise<Response | null> {
  if (path === '/api/friends' && request.method === 'GET') {
    const { results: relRows } = await env.DB.prepare(
      'SELECT * FROM friend_requests WHERE from_uid = ? OR to_uid = ? ORDER BY updated_at DESC',
    )
      .bind(claims.uid, claims.uid)
      .all<DbFriendRow>()

    const relations = relRows.map(rowToRelation)
    const peerUids = Array.from(
      new Set(
        relRows
          .map((r) => (r.from_uid === claims.uid ? r.to_uid : r.from_uid))
          .filter(Boolean),
      ),
    )

    const profiles: Record<string, FrostUserProfile> = {}
    if (peerUids.length > 0) {
      const chunks: string[][] = []
      for (let i = 0; i < peerUids.length; i += 80) {
        chunks.push(peerUids.slice(i, i + 80))
      }
      const now = Date.now()
      for (const chunk of chunks) {
        const placeholders = chunk.map(() => '?').join(', ')
        const { results: userRows } = await env.DB.prepare(
          `SELECT * FROM frost_users WHERE uid IN (${placeholders})`,
        )
          .bind(...chunk)
          .all<Parameters<typeof rowToUserProfile>[0]>()
        for (const u of userRows) {
          profiles[u.uid] = rowToUserProfile(u, now)
        }
      }
    }

    return jsonOk({ relations, profiles })
  }

  if (path === '/api/friends/request' && request.method === 'POST') {
    const body = await readJsonBody<{
      targetUid?: string
      toUid?: string
      toName?: string
      toEmail?: string
      toCode?: string
      fromName?: string
    }>(request, 16_000)

    const targetUid = (body.targetUid || body.toUid || '').trim()
    if (!isValidUid(targetUid)) {
      throw new HttpError(400, 'Invalid target user UID.', 'invalid_target')
    }
    if (targetUid === claims.uid) {
      throw new HttpError(400, 'Cannot add yourself as a friend.', 'invalid_target')
    }

    const pairId = pairIdOf(claims.uid, targetUid)
    const now = Date.now()

    const existing = await env.DB.prepare('SELECT * FROM friend_requests WHERE id = ?')
      .bind(pairId)
      .first<DbFriendRow>()

    if (existing) {
      if (existing.status === 'accepted') {
        return jsonOk({ relation: rowToRelation(existing) })
      }
      if (existing.to_uid === claims.uid) {
        await env.DB.prepare("UPDATE friend_requests SET status = 'accepted', updated_at = ? WHERE id = ?")
          .bind(now, pairId)
          .run()
        const accepted: FrostFriendRelation = {
          ...rowToRelation(existing),
          status: 'accepted',
          updatedAt: now,
        }
        ctx.waitUntil(
          pushToOnlineUsers(env, [claims.uid, targetUid], {
            type: 'friends:changed',
            action: 'accepted',
            relation: accepted,
          }),
        )
        return jsonOk({ relation: accepted })
      }
      return jsonOk({ relation: rowToRelation(existing) })
    }

    const [selfRow, targetRow] = await Promise.all([
      env.DB.prepare('SELECT display_name, email, friend_code FROM frost_users WHERE uid = ?')
        .bind(claims.uid)
        .first<{ display_name: string; email: string; friend_code: string }>(),
      env.DB.prepare('SELECT display_name, email, friend_code FROM frost_users WHERE uid = ?')
        .bind(targetUid)
        .first<{ display_name: string; email: string; friend_code: string }>(),
    ])

    const fromName = (body.fromName?.trim() || selfRow?.display_name || claims.name || claims.email.split('@')[0] || 'Player').slice(0, 64)
    const fromEmail = selfRow?.email || claims.email || ''
    const fromCode = selfRow?.friend_code || deriveFrostFriendCode(claims.uid)
    const toName = (targetRow?.display_name || body.toName?.trim() || 'Player').slice(0, 64)
    const toEmail = targetRow?.email || body.toEmail?.trim() || ''
    const toCode = targetRow?.friend_code || body.toCode?.trim() || deriveFrostFriendCode(targetUid)

    await env.DB.prepare(
      `INSERT INTO friend_requests (
        id, from_uid, from_name, from_email, from_code,
        to_uid, to_name, to_email, to_code,
        status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
    )
      .bind(pairId, claims.uid, fromName, fromEmail, fromCode, targetUid, toName, toEmail, toCode, now, now)
      .run()

    const relation: FrostFriendRelation = {
      id: pairId,
      participants: [claims.uid, targetUid].sort(),
      fromUid: claims.uid,
      fromName,
      fromEmail,
      fromCode,
      toUid: targetUid,
      toName,
      toEmail,
      toCode,
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    }

    ctx.waitUntil(
      pushToOnlineUsers(env, [claims.uid, targetUid], {
        type: 'friends:changed',
        action: 'requested',
        relation,
      }),
    )

    return jsonOk({ relation }, 201)
  }

  if (path.startsWith('/api/friends/') && path.endsWith('/accept') && request.method === 'POST') {
    const requestId = decodeURIComponent(path.slice('/api/friends/'.length, -'/accept'.length)).trim()
    const row = await env.DB.prepare('SELECT * FROM friend_requests WHERE id = ?')
      .bind(requestId)
      .first<DbFriendRow>()
    if (!row) {
      throw new HttpError(404, 'Friend request not found.', 'not_found')
    }
    if (row.to_uid !== claims.uid && row.from_uid !== claims.uid) {
      throw new HttpError(403, 'Not authorized to update this friend request.', 'forbidden')
    }
    if (row.status === 'pending' && row.to_uid !== claims.uid) {
      throw new HttpError(403, 'Only the recipient can accept a pending friend request.', 'forbidden')
    }

    const now = Date.now()
    await env.DB.prepare("UPDATE friend_requests SET status = 'accepted', updated_at = ? WHERE id = ?")
      .bind(now, requestId)
      .run()

    const updated: FrostFriendRelation = {
      ...rowToRelation(row),
      status: 'accepted',
      updatedAt: now,
    }
    ctx.waitUntil(
      pushToOnlineUsers(env, [row.from_uid, row.to_uid], {
        type: 'friends:changed',
        action: 'accepted',
        relation: updated,
      }),
    )
    return jsonOk({ relation: updated })
  }

  if (path.startsWith('/api/friends/') && request.method === 'DELETE') {
    const requestIdOrUid = decodeURIComponent(path.slice('/api/friends/'.length)).trim()
    if (!requestIdOrUid || requestIdOrUid.includes('/')) return null

    let row = await env.DB.prepare('SELECT * FROM friend_requests WHERE id = ?')
      .bind(requestIdOrUid)
      .first<DbFriendRow>()

    if (!row) {
      const pairId = pairIdOf(claims.uid, requestIdOrUid)
      row = await env.DB.prepare('SELECT * FROM friend_requests WHERE id = ?')
        .bind(pairId)
        .first<DbFriendRow>()
    }

    if (!row) {
      return jsonOk({ ok: true })
    }
    if (row.from_uid !== claims.uid && row.to_uid !== claims.uid) {
      throw new HttpError(403, 'Not authorized to remove this friend relation.', 'forbidden')
    }

    await env.DB.prepare('DELETE FROM friend_requests WHERE id = ?').bind(row.id).run()
    ctx.waitUntil(
      pushToOnlineUsers(env, [row.from_uid, row.to_uid], {
        type: 'friends:changed',
        action: 'removed',
        requestId: row.id,
      }),
    )
    return jsonOk({ ok: true, id: row.id })
  }

  return null
}
