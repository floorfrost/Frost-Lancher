import type { FirebaseAuthClaims } from '../auth/firebaseJwt'
import type { PlayerCosmeticsEntry, SavedCapeItem, SavedSkinItem, WardrobeState } from '../types'
import { HttpError, jsonOk, readJsonBody } from '../utils/http'
import { isValidCosmeticUrl } from '../utils/validation'

interface DbWardrobeRow {
  uid: string
  equipped_cape_id: string | null
  equipped_skin_id: string | null
  updated_at: number
}

interface DbCapeRow {
  uid: string
  id: string
  name: string
  url: string
  animated: number
  built_in: number
  uploaded_by: string | null
  uploaded_by_uid: string | null
  created_at: number
}

interface DbSkinRow {
  id: string
  name: string
  url: string
  slim: number
  uploaded_by: string | null
  uploaded_by_uid: string | null
  created_at: number
}

interface DbPlayerCosmeticRow {
  username_lower: string
  username: string
  uid: string | null
  skin_url: string | null
  slim: number
  cape_url: string | null
  updated_at: number
}

function rowToCape(row: DbCapeRow): SavedCapeItem {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    animated: row.animated === 1,
    builtIn: row.built_in === 1,
    ...(row.uploaded_by ? { uploadedBy: row.uploaded_by } : {}),
    ...(row.uploaded_by_uid ? { uploadedByUid: row.uploaded_by_uid } : {}),
    createdAt: row.created_at,
  }
}

function rowToSkin(row: DbSkinRow): SavedSkinItem {
  return {
    id: row.id,
    name: row.name,
    url: row.url,
    slim: row.slim === 1,
    ...(row.uploaded_by ? { uploadedBy: row.uploaded_by } : {}),
    ...(row.uploaded_by_uid ? { uploadedByUid: row.uploaded_by_uid } : {}),
    createdAt: row.created_at,
  }
}

export async function handlePublicCosmeticsRoute(
  request: Request,
  env: Env,
  path: string,
): Promise<Response | null> {
  if (path === '/api/community-skins' && request.method === 'GET') {
    const { results } = await env.DB.prepare(
      'SELECT * FROM community_skins ORDER BY created_at DESC LIMIT 50',
    ).all<DbSkinRow>()
    return jsonOk({ skins: results.map(rowToSkin) })
  }

  if (path.startsWith('/api/player-cosmetics/') && request.method === 'GET') {
    const rawUsername = decodeURIComponent(path.slice('/api/player-cosmetics/'.length)).trim()
    if (!rawUsername || rawUsername.includes('/')) return null
    const lower = rawUsername.toLowerCase()
    const row = await env.DB.prepare('SELECT * FROM player_cosmetics WHERE username_lower = ?')
      .bind(lower)
      .first<DbPlayerCosmeticRow>()
    if (!row) {
      return jsonOk({ cosmetics: null })
    }
    const entry: PlayerCosmeticsEntry = {
      username: row.username,
      ...(row.uid ? { uid: row.uid } : {}),
      skinUrl: row.skin_url,
      slim: row.slim === 1,
      capeUrl: row.cape_url,
      updatedAt: row.updated_at,
    }
    return jsonOk({ cosmetics: entry })
  }

  return null
}

export async function handleProtectedCosmeticsRoute(
  request: Request,
  env: Env,
  claims: FirebaseAuthClaims,
  path: string,
): Promise<Response | null> {
  if (path === '/api/wardrobe' && request.method === 'GET') {
    const [wardrobeRow, capesRes] = await Promise.all([
      env.DB.prepare('SELECT * FROM user_wardrobe WHERE uid = ?').bind(claims.uid).first<DbWardrobeRow>(),
      env.DB.prepare('SELECT * FROM user_custom_capes WHERE uid = ? ORDER BY created_at DESC LIMIT 50')
        .bind(claims.uid)
        .all<DbCapeRow>(),
    ])
    const wardrobe: WardrobeState = wardrobeRow
      ? {
          ...(wardrobeRow.equipped_cape_id ? { equippedCapeId: wardrobeRow.equipped_cape_id } : {}),
          ...(wardrobeRow.equipped_skin_id ? { equippedSkinId: wardrobeRow.equipped_skin_id } : {}),
          updatedAt: wardrobeRow.updated_at,
        }
      : {}
    return jsonOk({
      wardrobe,
      customCapes: capesRes.results.filter((c) => c.built_in !== 1 && Boolean(c.url)).map(rowToCape),
    })
  }

  if (path === '/api/wardrobe' && request.method === 'PUT') {
    const body = await readJsonBody<{ equippedCapeId?: string | null; equippedSkinId?: string | null }>(request, 16_000)
    const now = Date.now()
    const equippedCapeId = typeof body.equippedCapeId === 'string' && body.equippedCapeId.trim()
      ? body.equippedCapeId.trim()
      : null
    const equippedSkinId = typeof body.equippedSkinId === 'string' && body.equippedSkinId.trim()
      ? body.equippedSkinId.trim()
      : null

    await env.DB.prepare(
      `INSERT INTO user_wardrobe (uid, equipped_cape_id, equipped_skin_id, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(uid) DO UPDATE SET
         equipped_cape_id = excluded.equipped_cape_id,
         equipped_skin_id = excluded.equipped_skin_id,
         updated_at = excluded.updated_at`,
    )
      .bind(claims.uid, equippedCapeId, equippedSkinId, now)
      .run()

    return jsonOk({
      wardrobe: {
        ...(equippedCapeId ? { equippedCapeId } : {}),
        ...(equippedSkinId ? { equippedSkinId } : {}),
        updatedAt: now,
      },
    })
  }

  if (path === '/api/capes' && request.method === 'POST') {
    const body = await readJsonBody<Partial<SavedCapeItem>>(request, 1_800_000)
    const url = (body.url || '').trim()
    if (!url || !isValidCosmeticUrl(url)) {
      throw new HttpError(400, 'Invalid cape image URL or exceeds size limit.', 'invalid_cape')
    }
    const id = (body.id || '').trim() || `cape-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`
    const name = (body.name || 'Custom Cape').trim().slice(0, 64) || 'Custom Cape'
    const animated = Boolean(body.animated) ? 1 : 0
    const uploadedBy = (body.uploadedBy || claims.name || claims.email.split('@')[0] || 'Player').slice(0, 64)
    const createdAt = typeof body.createdAt === 'number' && Number.isFinite(body.createdAt) ? body.createdAt : Date.now()

    await env.DB.prepare(
      `INSERT INTO user_custom_capes (uid, id, name, url, animated, built_in, uploaded_by, uploaded_by_uid, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)
       ON CONFLICT(uid, id) DO UPDATE SET
         name = excluded.name,
         url = excluded.url,
         animated = excluded.animated`,
    )
      .bind(claims.uid, id, name, url, animated, uploadedBy, claims.uid, createdAt)
      .run()

    return jsonOk(
      {
        cape: {
          id,
          name,
          url,
          animated: animated === 1,
          builtIn: false,
          uploadedBy,
          uploadedByUid: claims.uid,
          createdAt,
        } satisfies SavedCapeItem,
      },
      201,
    )
  }

  if (path.startsWith('/api/capes/') && request.method === 'DELETE') {
    const capeId = decodeURIComponent(path.slice('/api/capes/'.length)).trim()
    if (!capeId || capeId.includes('/')) return null
    await env.DB.prepare('DELETE FROM user_custom_capes WHERE uid = ? AND id = ?')
      .bind(claims.uid, capeId)
      .run()
    return jsonOk({ ok: true, id: capeId })
  }

  if (path === '/api/community-skins' && request.method === 'POST') {
    const body = await readJsonBody<Partial<SavedSkinItem>>(request, 1_800_000)
    const url = (body.url || '').trim()
    if (!url || !isValidCosmeticUrl(url)) {
      throw new HttpError(400, 'Invalid skin image URL or exceeds size limit.', 'invalid_skin')
    }
    const id = (body.id || '').trim() || `skin-${Date.now()}-${crypto.randomUUID().slice(0, 6)}`
    const name = (body.name || 'Custom Skin').trim().slice(0, 64) || 'Custom Skin'
    const slim = Boolean(body.slim) ? 1 : 0
    const uploadedBy = (body.uploadedBy || claims.name || claims.email.split('@')[0] || 'Player').slice(0, 64)
    const createdAt = typeof body.createdAt === 'number' && Number.isFinite(body.createdAt) ? body.createdAt : Date.now()

    await env.DB.prepare(
      `INSERT INTO community_skins (id, name, url, slim, uploaded_by, uploaded_by_uid, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         url = excluded.url,
         slim = excluded.slim
       WHERE community_skins.uploaded_by_uid IS NULL OR community_skins.uploaded_by_uid = excluded.uploaded_by_uid`,
    )
      .bind(id, name, url, slim, uploadedBy, claims.uid, createdAt)
      .run()

    return jsonOk(
      {
        skin: {
          id,
          name,
          url,
          slim: slim === 1,
          uploadedBy,
          uploadedByUid: claims.uid,
          createdAt,
        } satisfies SavedSkinItem,
      },
      201,
    )
  }

  if (path.startsWith('/api/player-cosmetics/') && request.method === 'PUT') {
    const rawUsername = decodeURIComponent(path.slice('/api/player-cosmetics/'.length)).trim()
    if (!rawUsername || rawUsername.includes('/')) return null
    const lower = rawUsername.toLowerCase()

    const existing = await env.DB.prepare('SELECT uid, skin_url, slim, cape_url FROM player_cosmetics WHERE username_lower = ?')
      .bind(lower)
      .first<{ uid: string | null; skin_url: string | null; slim: number; cape_url: string | null }>()

    if (existing?.uid && existing.uid !== claims.uid) {
      throw new HttpError(403, 'Cannot modify another player cosmetics entry.', 'forbidden')
    }

    const body = await readJsonBody<{
      username?: string
      skinUrl?: string | null
      slim?: boolean
      capeUrl?: string | null
    }>(request, 1_800_000)

    const hasSkinUrl = 'skinUrl' in body
    const hasCapeUrl = 'capeUrl' in body
    const hasSlim = 'slim' in body

    const nextSkinUrl = hasSkinUrl ? (body.skinUrl?.trim() || null) : (existing?.skin_url ?? null)
    const nextCapeUrl = hasCapeUrl ? (body.capeUrl?.trim() || null) : (existing?.cape_url ?? null)
    const nextSlim = hasSlim ? (Boolean(body.slim) ? 1 : 0) : (existing?.slim ?? 0)

    if (!isValidCosmeticUrl(nextSkinUrl) || !isValidCosmeticUrl(nextCapeUrl)) {
      throw new HttpError(400, 'Cosmetic URL is invalid or exceeds size limit.', 'invalid_cosmetic')
    }

    const cleanName = (body.username?.trim() || rawUsername).slice(0, 32)
    const now = Date.now()

    await env.DB.prepare(
      `INSERT INTO player_cosmetics (username_lower, username, uid, skin_url, slim, cape_url, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(username_lower) DO UPDATE SET
         username = excluded.username,
         uid = excluded.uid,
         skin_url = excluded.skin_url,
         slim = excluded.slim,
         cape_url = excluded.cape_url,
         updated_at = excluded.updated_at`,
    )
      .bind(lower, cleanName, claims.uid, nextSkinUrl, nextSlim, nextCapeUrl, now)
      .run()

    return jsonOk({
      cosmetics: {
        username: cleanName,
        uid: claims.uid,
        skinUrl: nextSkinUrl,
        slim: nextSlim === 1,
        capeUrl: nextCapeUrl,
        updatedAt: now,
      } satisfies PlayerCosmeticsEntry,
    })
  }

  return null
}
