import type { FirebaseAuthClaims } from '../auth/firebaseJwt'
import { notifyOnlineFriends } from '../helpers/push'
import type { FrostUserProfile } from '../types'
import { HttpError, jsonOk, readJsonBody } from '../utils/http'
import { deriveFrostFriendCode, isFrostUserOnline } from '../utils/retention'

interface DbUserRow {
  uid: string
  display_name: string
  display_name_lower: string
  email: string
  email_lower: string
  friend_code: string
  photo_url: string
  mc_username: string | null
  mc_uuid: string | null
  eos_product_user_id: string | null
  online: number
  last_seen: number
  updated_at: number
}

export function rowToUserProfile(row: DbUserRow, now = Date.now()): FrostUserProfile {
  return {
    uid: row.uid,
    displayName: row.display_name,
    displayNameLower: row.display_name_lower,
    email: row.email,
    emailLower: row.email_lower,
    friendCode: row.friend_code || deriveFrostFriendCode(row.uid),
    ...(row.photo_url ? { photoURL: row.photo_url } : {}),
    ...(row.mc_username ? { mcUsername: row.mc_username } : {}),
    ...(row.mc_uuid ? { mcUuid: row.mc_uuid } : {}),
    ...(row.eos_product_user_id ? { eosProductUserId: row.eos_product_user_id } : {}),
    updatedAt: row.updated_at,
    online: isFrostUserOnline(row.online, row.last_seen, now),
    lastSeen: row.last_seen,
  }
}

export async function handleUsersRoute(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  claims: FirebaseAuthClaims,
  path: string,
): Promise<Response | null> {
  if (path === '/api/users/sync' && request.method === 'POST') {
    const body = await readJsonBody<{
      displayName?: string
      email?: string
      photoURL?: string
      mcUsername?: string
      mcUuid?: string
      eosProductUserId?: string
      online?: boolean
      lastSeen?: number
    }>(request, 64_000)

    const now = Date.now()
    const email = (claims.email || body.email || '').trim()
    const fallbackName = email.split('@')[0]?.trim() || 'Player'
    const displayName = (body.displayName?.trim() || claims.name || fallbackName).slice(0, 64)
    const displayNameLower = displayName.toLowerCase()
    const emailLower = email.toLowerCase()
    const friendCode = deriveFrostFriendCode(claims.uid)
    const photoURL = (body.photoURL?.trim() || claims.picture || '').slice(0, 512)
    const mcUsername = body.mcUsername?.trim().slice(0, 32) || null
    const mcUuid = body.mcUuid?.trim().slice(0, 64) || null
    const eosProductUserId = body.eosProductUserId?.trim().slice(0, 128) || null
    const online = body.online === undefined ? 1 : body.online ? 1 : 0
    const lastSeen = typeof body.lastSeen === 'number' && Number.isFinite(body.lastSeen) ? body.lastSeen : now

    await env.DB.prepare(
      `INSERT INTO frost_users (
        uid, display_name, display_name_lower, email, email_lower,
        friend_code, photo_url, mc_username, mc_uuid, eos_product_user_id,
        online, last_seen, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(uid) DO UPDATE SET
        display_name = excluded.display_name,
        display_name_lower = excluded.display_name_lower,
        email = CASE WHEN excluded.email != '' THEN excluded.email ELSE frost_users.email END,
        email_lower = CASE WHEN excluded.email_lower != '' THEN excluded.email_lower ELSE frost_users.email_lower END,
        friend_code = excluded.friend_code,
        photo_url = CASE WHEN excluded.photo_url != '' THEN excluded.photo_url ELSE frost_users.photo_url END,
        mc_username = COALESCE(excluded.mc_username, frost_users.mc_username),
        mc_uuid = COALESCE(excluded.mc_uuid, frost_users.mc_uuid),
        eos_product_user_id = COALESCE(excluded.eos_product_user_id, frost_users.eos_product_user_id),
        online = excluded.online,
        last_seen = excluded.last_seen,
        updated_at = excluded.updated_at`,
    )
      .bind(
        claims.uid,
        displayName,
        displayNameLower,
        email,
        emailLower,
        friendCode,
        photoURL,
        mcUsername,
        mcUuid,
        eosProductUserId,
        online,
        lastSeen,
        now,
      )
      .run()

    const saved = await env.DB.prepare('SELECT * FROM frost_users WHERE uid = ?')
      .bind(claims.uid)
      .first<DbUserRow>()

    if (saved) {
      const profile = rowToUserProfile(saved, now)
      ctx.waitUntil(
        notifyOnlineFriends(env, claims.uid, {
          type: 'presence',
          uid: claims.uid,
          online: profile.online,
          lastSeen: profile.lastSeen,
        }),
      )
      return jsonOk({ user: profile })
    }
    throw new HttpError(500, 'Failed to sync Frost user profile.')
  }

  if (path === '/api/users/presence' && request.method === 'POST') {
    const body = await readJsonBody<{ online?: boolean; eosProductUserId?: string }>(request, 16_000)
    const now = Date.now()
    const online = body.online === false ? 0 : 1
    const eosPuid = body.eosProductUserId?.trim().slice(0, 128) || null

    if (eosPuid) {
      await env.DB.prepare(
        'UPDATE frost_users SET online = ?, last_seen = ?, eos_product_user_id = ?, updated_at = ? WHERE uid = ?',
      )
        .bind(online, now, eosPuid, now, claims.uid)
        .run()
    } else {
      await env.DB.prepare(
        'UPDATE frost_users SET online = ?, last_seen = ?, updated_at = ? WHERE uid = ?',
      )
        .bind(online, now, now, claims.uid)
        .run()
    }

    ctx.waitUntil(
      notifyOnlineFriends(env, claims.uid, {
        type: 'presence',
        uid: claims.uid,
        online: online === 1,
        lastSeen: now,
      }),
    )

    return jsonOk({ ok: true, uid: claims.uid, online: online === 1, lastSeen: now })
  }

  if (path === '/api/users/search' && request.method === 'GET') {
    const url = new URL(request.url)
    const q = (url.searchParams.get('q') || '').trim()
    if (!q) {
      return jsonOk({ users: [] })
    }
    const lower = q.toLowerCase()
    const normalizedCode = q.replace(/^[#@]+/, '').replace(/[\s-]+/g, '').toUpperCase()
    const likePattern = `%${lower}%`
    const codePrefix = normalizedCode.length >= 4 ? `${normalizedCode}%` : ''

    const { results } = await env.DB.prepare(
      `SELECT * FROM frost_users
       WHERE uid != ?
         AND (
           uid = ?
           OR friend_code = ?
           OR (? != '' AND friend_code LIKE ?)
           OR email_lower = ?
           OR display_name_lower LIKE ?
           OR LOWER(COALESCE(mc_username, '')) LIKE ?
         )
       LIMIT 40`,
    )
      .bind(claims.uid, q, normalizedCode, codePrefix, codePrefix, lower, likePattern, likePattern)
      .all<DbUserRow>()

    const now = Date.now()
    const ranked = results.map((row) => {
      const profile = rowToUserProfile(row, now)
      const codeExact = Boolean(normalizedCode) && profile.friendCode.toUpperCase() === normalizedCode
      const emailMatch = profile.emailLower === lower
      const prefixMatch = Boolean(normalizedCode.length >= 4 && profile.friendCode.toUpperCase().startsWith(normalizedCode))
      const rank = codeExact ? 0 : emailMatch ? 1 : prefixMatch ? 2 : 3
      return { rank, profile }
    })

    ranked.sort((a, b) => {
      if (a.rank !== b.rank) return a.rank - b.rank
      if (a.profile.online !== b.profile.online) return a.profile.online ? -1 : 1
      return a.profile.displayName.localeCompare(b.profile.displayName)
    })

    return jsonOk({ users: ranked.slice(0, 15).map((r) => r.profile) })
  }

  if (path === '/api/users/batch' && request.method === 'POST') {
    const body = await readJsonBody<{ uids?: string[] }>(request, 32_000)
    const uids = Array.from(new Set((body.uids || []).filter((u): u is string => typeof u === 'string' && u.trim().length > 0))).slice(0, 100)
    if (uids.length === 0) return jsonOk({ users: {} })
    const placeholders = uids.map(() => '?').join(', ')
    const { results } = await env.DB.prepare(`SELECT * FROM frost_users WHERE uid IN (${placeholders})`)
      .bind(...uids)
      .all<DbUserRow>()
    const now = Date.now()
    const users: Record<string, FrostUserProfile> = {}
    for (const row of results) {
      users[row.uid] = rowToUserProfile(row, now)
    }
    return jsonOk({ users })
  }

  if (path.startsWith('/api/users/') && request.method === 'GET') {
    const targetUid = decodeURIComponent(path.slice('/api/users/'.length)).trim()
    if (!targetUid || targetUid.includes('/')) return null
    const row = await env.DB.prepare('SELECT * FROM frost_users WHERE uid = ?')
      .bind(targetUid)
      .first<DbUserRow>()
    if (!row) {
      throw new HttpError(404, 'Frost user not found.', 'not_found')
    }
    return jsonOk({ user: rowToUserProfile(row) })
  }

  return null
}
