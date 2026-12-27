import { requireAdmin, type FirebaseAuthClaims } from '../auth/firebaseJwt'
import type { FrostOwnerUpdate, PartnerServerEntry, PartnerServersState } from '../types'
import { HttpError, jsonOk, readJsonBody } from '../utils/http'
import { OWNER_UPDATE_TTL_MS } from '../utils/retention'
import { DEFAULT_PARTNER_SERVERS, isValidOwnerUpdateImageUrl, normalizePartnerServers } from '../utils/validation'

interface DbOwnerUpdateRow {
  id: string
  title: string
  description: string
  image_url: string | null
  author_name: string
  author_email: string
  author_uid: string
  created_at: number
  expires_at: number
}

interface DbPartnerRow {
  key: string
  configured: number
  updated_at: number
  updated_by_email: string | null
  updated_by_uid: string | null
  servers_json: string
}

function rowToOwnerUpdate(row: DbOwnerUpdateRow): FrostOwnerUpdate {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    ...(row.image_url ? { imageUrl: row.image_url } : {}),
    authorName: row.author_name,
    authorEmail: row.author_email,
    authorUid: row.author_uid,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  }
}

export async function handlePublicUpdatesAndServersRoute(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  path: string,
): Promise<Response | null> {
  if (path === '/api/partner-servers' && request.method === 'GET') {
    const row = await env.DB.prepare('SELECT * FROM partner_servers_state WHERE key = ?')
      .bind('partnerServers')
      .first<DbPartnerRow>()

    if (!row) {
      const state: PartnerServersState = {
        configured: false,
        updatedAt: 0,
        servers: DEFAULT_PARTNER_SERVERS,
      }
      return jsonOk(state)
    }

    let servers: PartnerServerEntry[] = DEFAULT_PARTNER_SERVERS
    try {
      servers = normalizePartnerServers(JSON.parse(row.servers_json))
    } catch {
      servers = DEFAULT_PARTNER_SERVERS
    }

    const state: PartnerServersState = {
      configured: row.configured === 1,
      updatedAt: row.updated_at,
      servers,
      ...(row.updated_by_email ? { updatedByEmail: row.updated_by_email } : {}),
      ...(row.updated_by_uid ? { updatedByUid: row.updated_by_uid } : {}),
    }
    return jsonOk(state)
  }

  if (path === '/api/owner-updates/latest' && request.method === 'GET') {
    const now = Date.now()
    ctx.waitUntil(
      env.DB.prepare('DELETE FROM owner_updates WHERE expires_at <= ?')
        .bind(now)
        .run()
        .catch(() => {}),
    )
    const row = await env.DB.prepare(
      'SELECT * FROM owner_updates WHERE expires_at > ? ORDER BY created_at DESC LIMIT 1',
    )
      .bind(now)
      .first<DbOwnerUpdateRow>()
    return jsonOk({ update: row ? rowToOwnerUpdate(row) : null })
  }

  return null
}

export async function handleProtectedUpdatesAndServersRoute(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  claims: FirebaseAuthClaims,
  path: string,
): Promise<Response | null> {
  if (path === '/api/owner-updates' && request.method === 'POST') {
    requireAdmin(claims, env.ADMIN_EMAIL)
    const body = await readJsonBody<{
      id?: string
      title?: string
      description?: string
      imageUrl?: string
      createdAt?: number
      expiresAt?: number
    }>(request, 1_500_000)

    const title = (body.title || '').trim()
    const description = (body.description || '').trim()
    const imageUrl = body.imageUrl?.trim() || undefined
    if (!title) throw new HttpError(400, 'Please enter an update title.')
    if (!description) throw new HttpError(400, 'Please enter an update description.')
    if (imageUrl && !isValidOwnerUpdateImageUrl(imageUrl)) {
      throw new HttpError(400, 'Image URL invalid or exceeds 950 KB limit.')
    }

    const createdAt = typeof body.createdAt === 'number' && Number.isFinite(body.createdAt) ? body.createdAt : Date.now()
    const expiresAt = typeof body.expiresAt === 'number' && Number.isFinite(body.expiresAt)
      ? body.expiresAt
      : createdAt + OWNER_UPDATE_TTL_MS
    const id = (body.id || '').trim() || `update-${createdAt}-${crypto.randomUUID().slice(0, 6)}`
    const authorName = claims.name || 'Floor Frost'
    const authorEmail = claims.email || env.ADMIN_EMAIL

    await env.DB.batch([
      env.DB.prepare('DELETE FROM owner_updates WHERE expires_at <= ?').bind(Date.now()),
      env.DB.prepare(
        `INSERT INTO owner_updates (id, title, description, image_url, author_name, author_email, author_uid, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           description = excluded.description,
           image_url = excluded.image_url,
           expires_at = excluded.expires_at`,
      ).bind(id, title, description, imageUrl ?? null, authorName, authorEmail, claims.uid, createdAt, expiresAt),
    ])

    const update: FrostOwnerUpdate = {
      id,
      title,
      description,
      ...(imageUrl ? { imageUrl } : {}),
      authorName,
      authorEmail,
      authorUid: claims.uid,
      createdAt,
      expiresAt,
    }
    return jsonOk({ update }, 201)
  }

  if (path === '/api/owner-updates/expired' && request.method === 'DELETE') {
    requireAdmin(claims, env.ADMIN_EMAIL)
    const now = Date.now()
    await env.DB.prepare('DELETE FROM owner_updates WHERE expires_at <= ?').bind(now).run()
    return jsonOk({ ok: true })
  }

  if (path.startsWith('/api/owner-updates/') && request.method === 'DELETE') {
    requireAdmin(claims, env.ADMIN_EMAIL)
    const id = decodeURIComponent(path.slice('/api/owner-updates/'.length)).trim()
    if (!id || id.includes('/')) return null
    await env.DB.prepare('DELETE FROM owner_updates WHERE id = ?').bind(id).run()
    return jsonOk({ ok: true, id })
  }

  if (path === '/api/partner-servers' && request.method === 'PUT') {
    requireAdmin(claims, env.ADMIN_EMAIL)
    const body = await readJsonBody<{ servers?: unknown; updatedAt?: number; configured?: boolean }>(request, 512_000)
    const servers = normalizePartnerServers(body.servers)
    const existing = await env.DB.prepare('SELECT updated_at FROM partner_servers_state WHERE key = ?')
      .bind('partnerServers')
      .first<{ updated_at: number }>()
    const now = Math.max(
      Date.now(),
      (existing?.updated_at || 0) + 1,
      typeof body.updatedAt === 'number' && Number.isFinite(body.updatedAt) ? body.updatedAt : 0,
    )
    const updatedByEmail = claims.email || env.ADMIN_EMAIL

    await env.DB.prepare(
      `INSERT INTO partner_servers_state (key, configured, updated_at, updated_by_email, updated_by_uid, servers_json)
       VALUES ('partnerServers', 1, ?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET
         configured = 1,
         updated_at = excluded.updated_at,
         updated_by_email = excluded.updated_by_email,
         updated_by_uid = excluded.updated_by_uid,
         servers_json = excluded.servers_json`,
    )
      .bind(now, updatedByEmail, claims.uid, JSON.stringify(servers))
      .run()

    ctx.waitUntil(Promise.resolve())

    return jsonOk({
      configured: true,
      updatedAt: now,
      updatedByEmail,
      updatedByUid: claims.uid,
      servers,
    } satisfies PartnerServersState)
  }

  return null
}
