import type { FirebaseAuthClaims } from '../auth/firebaseJwt'
import type { FrostFriendRelation, SavedCapeItem, WardrobeState } from '../types'
import { jsonOk, readJsonBody } from '../utils/http'
import { deriveFrostFriendCode, pairIdOf } from '../utils/retention'
import { isValidCosmeticUrl, isValidUid } from '../utils/validation'

interface ImportPayload {
  wardrobe?: WardrobeState
  customCapes?: Array<Partial<SavedCapeItem>>
  relations?: Array<Partial<FrostFriendRelation>>
  playerCosmetics?: {
    username?: string
    skinUrl?: string | null
    slim?: boolean
    capeUrl?: string | null
    updatedAt?: number
  }
}

export async function handleMigrateRoute(
  request: Request,
  env: Env,
  claims: FirebaseAuthClaims,
  path: string,
): Promise<Response | null> {
  if (path !== '/api/migrate/import' || request.method !== 'POST') {
    return null
  }

  const body = await readJsonBody<ImportPayload>(request, 4_000_000)
  const now = Date.now()
  const statements: D1PreparedStatement[] = []

  if (body.wardrobe && (body.wardrobe.equippedCapeId || body.wardrobe.equippedSkinId)) {
    statements.push(
      env.DB.prepare(
        `INSERT INTO user_wardrobe (uid, equipped_cape_id, equipped_skin_id, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(uid) DO NOTHING`,
      ).bind(
        claims.uid,
        body.wardrobe.equippedCapeId || null,
        body.wardrobe.equippedSkinId || null,
        body.wardrobe.updatedAt || now,
      ),
    )
  }

  for (const cape of (body.customCapes || []).slice(0, 50)) {
    if (!cape.id || !cape.url || !isValidCosmeticUrl(cape.url)) continue
    statements.push(
      env.DB.prepare(
        `INSERT INTO user_custom_capes (uid, id, name, url, animated, built_in, uploaded_by, uploaded_by_uid, created_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)
         ON CONFLICT(uid, id) DO NOTHING`,
      ).bind(
        claims.uid,
        cape.id.trim().slice(0, 64),
        (cape.name || 'Custom Cape').trim().slice(0, 64),
        cape.url.trim(),
        cape.animated ? 1 : 0,
        (cape.uploadedBy || claims.name || 'Player').slice(0, 64),
        claims.uid,
        typeof cape.createdAt === 'number' ? cape.createdAt : now,
      ),
    )
  }

  for (const rel of (body.relations || []).slice(0, 200)) {
    if (!isValidUid(rel.fromUid) || !isValidUid(rel.toUid)) continue
    if (rel.fromUid !== claims.uid && rel.toUid !== claims.uid) continue
    const pairId = pairIdOf(rel.fromUid, rel.toUid)
    const status = rel.status === 'accepted' ? 'accepted' : 'pending'
    statements.push(
      env.DB.prepare(
        `INSERT INTO friend_requests (
          id, from_uid, from_name, from_email, from_code,
          to_uid, to_name, to_email, to_code,
          status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO NOTHING`,
      ).bind(
        pairId,
        rel.fromUid,
        (rel.fromName || 'Player').slice(0, 64),
        (rel.fromEmail || '').slice(0, 128),
        (rel.fromCode || deriveFrostFriendCode(rel.fromUid)).slice(0, 16),
        rel.toUid,
        (rel.toName || 'Player').slice(0, 64),
        (rel.toEmail || '').slice(0, 128),
        (rel.toCode || deriveFrostFriendCode(rel.toUid)).slice(0, 16),
        status,
        typeof rel.createdAt === 'number' ? rel.createdAt : now,
        typeof rel.updatedAt === 'number' ? rel.updatedAt : now,
      ),
    )
  }

  if (body.playerCosmetics?.username?.trim()) {
    const cleanName = body.playerCosmetics.username.trim().slice(0, 32)
    const skinUrl = body.playerCosmetics.skinUrl?.trim() || null
    const capeUrl = body.playerCosmetics.capeUrl?.trim() || null
    if (isValidCosmeticUrl(skinUrl) && isValidCosmeticUrl(capeUrl)) {
      statements.push(
        env.DB.prepare(
          `INSERT INTO player_cosmetics (username_lower, username, uid, skin_url, slim, cape_url, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(username_lower) DO NOTHING`,
        ).bind(
          cleanName.toLowerCase(),
          cleanName,
          claims.uid,
          skinUrl,
          body.playerCosmetics.slim ? 1 : 0,
          capeUrl,
          body.playerCosmetics.updatedAt || now,
        ),
      )
    }
  }

  if (statements.length > 0) {
    for (let i = 0; i < statements.length; i += 40) {
      await env.DB.batch(statements.slice(i, i + 40))
    }
  }

  return jsonOk({ ok: true, importedStatements: statements.length })
}
