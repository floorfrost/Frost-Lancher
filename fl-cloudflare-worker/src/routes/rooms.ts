import { createWsTicket, type FirebaseAuthClaims } from '../auth/firebaseJwt'
import { pushToOnlineUsers } from '../helpers/push'
import type { FrostHostedServerInfo, TogetherRoomRecord } from '../types'
import { HttpError, jsonOk, readJsonBody } from '../utils/http'
import { isValidUid, sanitizeRoomId } from '../utils/validation'

interface DbRoomRow {
  room_id: string
  room_session_id: string | null
  name: string
  host_uid: string
  host_name: string
  master_peer_id: string | null
  status: 'open' | 'waiting-master' | 'closed'
  max_peers: number
  revision: number
  invited_uids_json: string
  accepted_uids_json: string
  declined_uids_json: string
  hosted_server_json: string | null
  eos_product_user_id: string | null
  eos_session_id: string | null
  created_at: number
  updated_at: number
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function generateRoomCode(length = 6): string {
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  let out = ''
  for (let i = 0; i < length; i++) {
    out += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length]
  }
  return out
}

function parseBoolMap(raw: string | null | undefined): Record<string, boolean> {
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw) as unknown
    if (Array.isArray(parsed)) {
      const map: Record<string, boolean> = {}
      for (const uid of parsed) {
        if (typeof uid === 'string' && uid.trim()) map[uid.trim()] = true
      }
      return map
    }
    if (parsed && typeof parsed === 'object') {
      const map: Record<string, boolean> = {}
      for (const [k, v] of Object.entries(parsed)) {
        if (k && v === true) map[k] = true
      }
      return map
    }
  } catch {
    // Ignore malformed JSON
  }
  return {}
}

function rowToRoom(row: DbRoomRow): TogetherRoomRecord {
  let hostedServer: FrostHostedServerInfo | null = null
  if (row.hosted_server_json) {
    try {
      hostedServer = JSON.parse(row.hosted_server_json) as FrostHostedServerInfo
    } catch {
      hostedServer = null
    }
  }
  return {
    roomId: row.room_id,
    ...(row.room_session_id ? { roomSessionId: row.room_session_id } : {}),
    name: row.name,
    hostUid: row.host_uid,
    hostName: row.host_name,
    ...(row.master_peer_id ? { masterPeerId: row.master_peer_id } : {}),
    status: row.status === 'closed' || row.status === 'waiting-master' ? row.status : 'open',
    maxPeers: row.max_peers || 8,
    revision: row.revision || 1,
    invitedUids: parseBoolMap(row.invited_uids_json),
    acceptedUids: parseBoolMap(row.accepted_uids_json),
    declinedUids: parseBoolMap(row.declined_uids_json),
    hostedServer,
    ...(row.eos_product_user_id ? { eosProductUserId: row.eos_product_user_id } : {}),
    ...(row.eos_session_id ? { eosSessionId: row.eos_session_id } : {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function buildAdmission(params: {
  requestUrl: string
  roomId: string
  roomSessionId: string
  peerId: string
  wsTicket: string
  role: 'master' | 'member'
  maxPeers: number
  now: number
}) {
  const url = new URL(params.requestUrl)
  const wsProto = url.protocol === 'http:' ? 'ws:' : 'wss:'
  return {
    roomId: params.roomId,
    roomSessionId: params.roomSessionId,
    socketUrl: `${wsProto}//${url.host}/ws/room/${encodeURIComponent(params.roomId)}?peerId=${encodeURIComponent(params.peerId)}&ticket=${encodeURIComponent(params.wsTicket)}`,
    ticket: params.wsTicket,
    peerId: params.peerId,
    expiresAt: new Date(params.now + 24 * 60 * 60 * 1000).toISOString(),
    role: params.role,
    maxPeers: params.maxPeers,
  }
}

function requireWsSecret(env: Env): string {
  const secret = env.WS_TICKET_SECRET
  if (!secret || !secret.trim()) {
    throw new HttpError(500, 'WS_TICKET_SECRET is not configured.', 'server_misconfigured')
  }
  return secret
}

export async function handleRoomsRoute(
  request: Request,
  env: Env,
  ctx: ExecutionContext,
  claims: FirebaseAuthClaims,
  path: string,
): Promise<Response | null> {
  if (path === '/api/rooms' && request.method === 'GET') {
    const { results } = await env.DB.prepare(
      'SELECT * FROM together_rooms ORDER BY updated_at DESC LIMIT 200',
    ).all<DbRoomRow>()

    const rooms: TogetherRoomRecord[] = []
    for (const row of results) {
      const rec = rowToRoom(row)
      if (rec.hostUid === claims.uid || (rec.status !== 'closed' && rec.invitedUids[claims.uid])) {
        rooms.push(rec)
      }
    }
    return jsonOk({ rooms })
  }

  if (path === '/api/rooms' && request.method === 'POST') {
    const body = await readJsonBody<{
      roomId?: string
      name?: string
      displayName?: string
      maxPeers?: number
      invitedUids?: string[]
      hostedServer?: FrostHostedServerInfo | null
      eosProductUserId?: string
      eosSessionId?: string
    }>(request, 32_000)

    const now = Date.now()
    const roomId = body.roomId ? sanitizeRoomId(body.roomId) : generateRoomCode()
    if (!roomId) throw new HttpError(400, 'Invalid room ID.')

    const hostName = (body.displayName || claims.name || claims.email.split('@')[0] || 'Player').trim().slice(0, 64)
    const name = (body.name || `${hostName}'s Group`).trim().slice(0, 80)
    const maxPeers = typeof body.maxPeers === 'number' && Number.isFinite(body.maxPeers)
      ? Math.max(2, Math.min(32, Math.trunc(body.maxPeers)))
      : 8
    const peerId = crypto.randomUUID()
    const roomSessionId = crypto.randomUUID()
    const invitedUids: Record<string, boolean> = {}
    for (const uid of body.invitedUids || []) {
      if (isValidUid(uid) && uid !== claims.uid) invitedUids[uid.trim()] = true
    }

    const hostedServerJson = body.hostedServer ? JSON.stringify(body.hostedServer) : null
    await env.DB.prepare(
      `INSERT INTO together_rooms (
        room_id, room_session_id, name, host_uid, host_name, master_peer_id,
        status, max_peers, revision, invited_uids_json, accepted_uids_json, declined_uids_json,
        hosted_server_json, eos_product_user_id, eos_session_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'open', ?, 1, ?, '{}', '{}', ?, ?, ?, ?, ?)
      ON CONFLICT(room_id) DO UPDATE SET
        room_session_id = excluded.room_session_id,
        name = excluded.name,
        host_uid = excluded.host_uid,
        host_name = excluded.host_name,
        master_peer_id = excluded.master_peer_id,
        status = 'open',
        max_peers = excluded.max_peers,
        revision = together_rooms.revision + 1,
        invited_uids_json = excluded.invited_uids_json,
        hosted_server_json = excluded.hosted_server_json,
        eos_product_user_id = excluded.eos_product_user_id,
        eos_session_id = excluded.eos_session_id,
        updated_at = excluded.updated_at`,
    )
      .bind(
        roomId,
        roomSessionId,
        name,
        claims.uid,
        hostName,
        peerId,
        maxPeers,
        JSON.stringify(invitedUids),
        hostedServerJson,
        body.eosProductUserId?.trim() || null,
        body.eosSessionId?.trim() || null,
        now,
        now,
      )
      .run()

    const roomStub = env.TOGETHER_ROOM.getByName(roomId)
    await roomStub.setRoomConfig({
      roomId,
      hostUid: claims.uid,
      masterPeerId: peerId,
      status: 'open',
      maxPeers,
      revision: 1,
      clearMembers: true,
    })
    await roomStub.registerMember({
      peerId,
      accountId: claims.uid,
      displayName: hostName,
      status: 'connected',
      now,
    })

    const wsTicket = await createWsTicket(claims, requireWsSecret(env), 120_000)
    const invitedList = Object.keys(invitedUids)
    if (invitedList.length > 0) {
      ctx.waitUntil(pushToOnlineUsers(env, invitedList, { type: 'rooms:changed', roomId }))
    }

    return jsonOk(
      {
        room: {
          roomId,
          roomSessionId,
          name,
          hostUid: claims.uid,
          hostName,
          masterPeerId: peerId,
          status: 'open',
          maxPeers,
          revision: 1,
          invitedUids,
          acceptedUids: {},
          declinedUids: {},
          hostedServer: body.hostedServer ?? null,
          ...(body.eosProductUserId ? { eosProductUserId: body.eosProductUserId } : {}),
          ...(body.eosSessionId ? { eosSessionId: body.eosSessionId } : {}),
          createdAt: now,
          updatedAt: now,
        } satisfies TogetherRoomRecord,
        admission: buildAdmission({
          requestUrl: request.url,
          roomId,
          roomSessionId,
          peerId,
          wsTicket: wsTicket.ticket,
          role: 'master',
          maxPeers,
          now,
        }),
      },
      201,
    )
  }

  const roomMatch = /^\/api\/rooms\/([^/]+)(\/.*)?$/.exec(path)
  if (!roomMatch) return null
  const roomId = sanitizeRoomId(decodeURIComponent(roomMatch[1]))
  const subPath = roomMatch[2] || ''

  if (subPath === '' && request.method === 'GET') {
    const row = await env.DB.prepare('SELECT * FROM together_rooms WHERE room_id = ?').bind(roomId).first<DbRoomRow>()
    if (!row) throw new HttpError(404, 'Room not found.', 'not_found')
    return jsonOk({ room: rowToRoom(row) })
  }

  if (subPath === '/join' && request.method === 'POST') {
    const body = await readJsonBody<{ displayName?: string; createIfMissing?: boolean }>(request, 8_000)
    const displayName = (body.displayName || claims.name || claims.email.split('@')[0] || 'Player').trim().slice(0, 64)
    const createIfMissing = Boolean(body.createIfMissing)
    const now = Date.now()
    const existingRow = await env.DB.prepare('SELECT * FROM together_rooms WHERE room_id = ?')
      .bind(roomId)
      .first<DbRoomRow>()

    const roomStub = env.TOGETHER_ROOM.getByName(roomId)

    if (!existingRow || existingRow.status === 'closed') {
      if (existingRow?.status === 'closed' && existingRow.host_uid && existingRow.host_uid !== claims.uid) {
        throw new HttpError(403, 'This group has been closed by the host.', 'room_closed')
      }
      if (!createIfMissing && !existingRow) {
        throw new HttpError(
          404,
          `Group "${roomId}" was not found. Check the Group Code or leave the code blank to create a new group.`,
          'room_not_found',
        )
      }
      if (!createIfMissing) {
        throw new HttpError(404, 'multiplayer_room_not_found', 'multiplayer_room_not_found')
      }

      const peerId = crypto.randomUUID()
      const roomSessionId = crypto.randomUUID()
      const maxPeers = existingRow?.max_peers || 8
      const nextRevision = (existingRow?.revision || 0) + 1
      const hostUid = existingRow?.host_uid || claims.uid
      const hostName = existingRow?.host_uid && existingRow.host_uid !== claims.uid
        ? existingRow.host_name
        : displayName
      const roomName = existingRow?.name || roomId

      await env.DB.prepare(
        `INSERT INTO together_rooms (
          room_id, room_session_id, name, host_uid, host_name, master_peer_id,
          status, max_peers, revision, invited_uids_json, accepted_uids_json, declined_uids_json,
          hosted_server_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, '{}', '{}', NULL, ?, ?)
        ON CONFLICT(room_id) DO UPDATE SET
          room_session_id = excluded.room_session_id,
          host_uid = excluded.host_uid,
          host_name = excluded.host_name,
          master_peer_id = excluded.master_peer_id,
          status = 'open',
          revision = excluded.revision,
          hosted_server_json = NULL,
          updated_at = excluded.updated_at`,
      )
        .bind(
          roomId,
          roomSessionId,
          roomName,
          hostUid,
          hostName,
          peerId,
          maxPeers,
          nextRevision,
          existingRow?.invited_uids_json || '{}',
          existingRow?.created_at || now,
          now,
        )
        .run()

      await roomStub.setRoomConfig({
        roomId,
        hostUid,
        masterPeerId: peerId,
        status: 'open',
        maxPeers,
        revision: nextRevision,
        clearMembers: true,
      })
      await roomStub.registerMember({
        peerId,
        accountId: claims.uid,
        displayName,
        status: 'connected',
        now,
      })
      const wsTicket = await createWsTicket(claims, requireWsSecret(env), 120_000)
      return jsonOk({
        admission: buildAdmission({
          requestUrl: request.url,
          roomId,
          roomSessionId,
          peerId,
          wsTicket: wsTicket.ticket,
          role: 'master',
          maxPeers,
          now,
        }),
      })
    }

    const activeMembers = await roomStub.getActiveMembers()
    const activeOthers = activeMembers.filter((m) => m.accountId !== claims.uid)
    const maxPeers = existingRow.max_peers || 8
    if (activeOthers.length >= maxPeers) {
      throw new HttpError(409, 'multiplayer_room_full', 'multiplayer_room_full')
    }

    const peerId = crypto.randomUUID()
    const activeOtherIds = activeOthers.map((m) => m.peerId)
    const isMaster =
      !existingRow.master_peer_id ||
      existingRow.host_uid === claims.uid ||
      !activeOtherIds.includes(existingRow.master_peer_id)

    const nextRevision = (existingRow.revision || 1) + 1
    const nextMaster = isMaster ? peerId : (existingRow.master_peer_id || peerId)
    const nextHostUid = isMaster ? claims.uid : existingRow.host_uid
    const nextHostName = isMaster ? displayName : existingRow.host_name

    await env.DB.prepare(
      `UPDATE together_rooms
       SET master_peer_id = ?, host_uid = ?, host_name = ?, status = 'open', revision = ?, updated_at = ?
       WHERE room_id = ?`,
    )
      .bind(nextMaster, nextHostUid, nextHostName, nextRevision, now, roomId)
      .run()

    await roomStub.setRoomConfig({
      roomId,
      hostUid: nextHostUid,
      masterPeerId: nextMaster,
      status: 'open',
      maxPeers,
      revision: nextRevision,
      clearMembers: false,
    })
    await roomStub.registerMember({
      peerId,
      accountId: claims.uid,
      displayName,
      status: isMaster ? 'connected' : 'negotiating',
      now,
    })

    const wsTicket = await createWsTicket(claims, requireWsSecret(env), 120_000)
    return jsonOk({
      admission: buildAdmission({
        requestUrl: request.url,
        roomId,
        roomSessionId: existingRow.room_session_id || crypto.randomUUID(),
        peerId,
        wsTicket: wsTicket.ticket,
        role: isMaster ? 'master' : 'member',
        maxPeers,
        now,
      }),
    })
  }

  if (subPath === '' && request.method === 'PATCH') {
    const row = await env.DB.prepare('SELECT * FROM together_rooms WHERE room_id = ?').bind(roomId).first<DbRoomRow>()
    if (!row) throw new HttpError(404, 'Room not found.', 'not_found')
    if (row.host_uid !== claims.uid) {
      throw new HttpError(403, 'Only room host can update metadata.', 'forbidden')
    }

    const body = await readJsonBody<{
      name?: string
      hostedServer?: FrostHostedServerInfo | null
      eosProductUserId?: string
      eosSessionId?: string
      status?: 'open' | 'waiting-master' | 'closed'
    }>(request, 32_000)

    const now = Date.now()
    const nextName = body.name !== undefined ? (body.name.trim().slice(0, 80) || row.name) : row.name
    const nextHostedJson = body.hostedServer === null
      ? null
      : body.hostedServer !== undefined
        ? JSON.stringify(body.hostedServer)
        : row.hosted_server_json
    const nextEosPuid = body.eosProductUserId !== undefined ? body.eosProductUserId : row.eos_product_user_id
    const nextEosSid = body.eosSessionId !== undefined ? body.eosSessionId : row.eos_session_id
    const nextStatus = body.status ?? row.status

    await env.DB.prepare(
      `UPDATE together_rooms
       SET name = ?, hosted_server_json = ?, eos_product_user_id = ?, eos_session_id = ?, status = ?, updated_at = ?
       WHERE room_id = ?`,
    )
      .bind(nextName, nextHostedJson, nextEosPuid, nextEosSid, nextStatus, now, roomId)
      .run()

    return jsonOk({ ok: true, updatedAt: now })
  }

  if (subPath === '/invite' && request.method === 'POST') {
    const row = await env.DB.prepare('SELECT * FROM together_rooms WHERE room_id = ?').bind(roomId).first<DbRoomRow>()
    if (!row) throw new HttpError(404, 'Room not found.', 'not_found')
    if (row.host_uid !== claims.uid) throw new HttpError(403, 'Only room host can invite players.', 'forbidden')

    const body = await readJsonBody<{ friendUid?: string; name?: string }>(request, 8_000)
    const friendUid = (body.friendUid || '').trim()
    if (!isValidUid(friendUid)) throw new HttpError(400, 'Invalid friend UID.')

    const invited = parseBoolMap(row.invited_uids_json)
    const declined = parseBoolMap(row.declined_uids_json)
    invited[friendUid] = true
    delete declined[friendUid]
    const now = Date.now()
    const nextName = body.name?.trim().slice(0, 80) || row.name

    await env.DB.prepare(
      'UPDATE together_rooms SET name = ?, invited_uids_json = ?, declined_uids_json = ?, updated_at = ? WHERE room_id = ?',
    )
      .bind(nextName, JSON.stringify(invited), JSON.stringify(declined), now, roomId)
      .run()

    ctx.waitUntil(pushToOnlineUsers(env, [friendUid], { type: 'rooms:changed', roomId }))
    return jsonOk({ ok: true })
  }

  if (subPath === '/respond' && request.method === 'POST') {
    const row = await env.DB.prepare('SELECT * FROM together_rooms WHERE room_id = ?').bind(roomId).first<DbRoomRow>()
    if (!row) throw new HttpError(404, 'Room not found.', 'not_found')

    const body = await readJsonBody<{ status?: string }>(request, 4_000)
    const status = (body.status || '').trim()
    const invited = parseBoolMap(row.invited_uids_json)
    const accepted = parseBoolMap(row.accepted_uids_json)
    const declined = parseBoolMap(row.declined_uids_json)

    if (status === 'declined') {
      declined[claims.uid] = true
      delete invited[claims.uid]
      delete accepted[claims.uid]
    } else {
      accepted[claims.uid] = true
      delete declined[claims.uid]
    }

    await env.DB.prepare(
      'UPDATE together_rooms SET invited_uids_json = ?, accepted_uids_json = ?, declined_uids_json = ?, updated_at = ? WHERE room_id = ?',
    )
      .bind(JSON.stringify(invited), JSON.stringify(accepted), JSON.stringify(declined), Date.now(), roomId)
      .run()

    ctx.waitUntil(pushToOnlineUsers(env, [row.host_uid], { type: 'rooms:changed', roomId }))
    return jsonOk({ ok: true })
  }

  if ((subPath === '/close' && request.method === 'POST') || (subPath === '' && request.method === 'DELETE')) {
    const row = await env.DB.prepare('SELECT * FROM together_rooms WHERE room_id = ?').bind(roomId).first<DbRoomRow>()
    if (!row) return jsonOk({ ok: true })
    if (row.host_uid !== claims.uid) {
      throw new HttpError(403, 'Only room host can close or delete this group.', 'forbidden')
    }

    const roomStub = env.TOGETHER_ROOM.getByName(roomId)
    await roomStub.closeRoomAndSockets()

    if (request.method === 'DELETE') {
      await env.DB.prepare('DELETE FROM together_rooms WHERE room_id = ?').bind(roomId).run()
    } else {
      const now = Date.now()
      let hostedJson = row.hosted_server_json
      if (hostedJson) {
        try {
          const parsed = JSON.parse(hostedJson) as Record<string, unknown>
          hostedJson = JSON.stringify({ ...parsed, active: false, ready: false, updatedAt: now })
        } catch {
          // Keep
        }
      }
      await env.DB.prepare("UPDATE together_rooms SET status = 'closed', hosted_server_json = ?, updated_at = ? WHERE room_id = ?")
        .bind(hostedJson, now, roomId)
        .run()
    }

    const invitedList = Object.keys(parseBoolMap(row.invited_uids_json))
    if (invitedList.length > 0) {
      ctx.waitUntil(pushToOnlineUsers(env, invitedList, { type: 'rooms:changed', roomId }))
    }
    return jsonOk({ ok: true, roomId })
  }

  return null
}
