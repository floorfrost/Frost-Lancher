import { DurableObject } from 'cloudflare:workers'

interface RoomSocketAttachment {
  roomId: string
  peerId: string
  accountId: string
  displayName: string
  relayWatching: boolean
}

export type RoomMemberRow = {
  peerId: string
  accountId: string
  displayName: string
  status: string
  joinedAt: number
  updatedAt: number
}

interface RoomStateRow {
  roomId: string
  hostUid: string
  masterPeerId: string
  status: 'open' | 'waiting-master' | 'closed'
  maxPeers: number
  revision: number
}

export class TogetherRoomDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS room_state (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          room_id TEXT NOT NULL,
          host_uid TEXT NOT NULL,
          master_peer_id TEXT NOT NULL,
          status TEXT NOT NULL,
          max_peers INTEGER NOT NULL,
          revision INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS room_members (
          peer_id TEXT PRIMARY KEY,
          account_id TEXT NOT NULL,
          display_name TEXT NOT NULL,
          status TEXT NOT NULL,
          joined_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS relay_streams (
          stream_id TEXT PRIMARY KEY,
          guest_peer_id TEXT NOT NULL,
          port INTEGER NOT NULL,
          created_at INTEGER NOT NULL
        );
      `)
    })
  }

  private getState(): RoomStateRow | undefined {
    const rows = this.ctx.storage.sql
      .exec<{
        room_id: string
        host_uid: string
        master_peer_id: string
        status: string
        max_peers: number
        revision: number
      }>('SELECT room_id, host_uid, master_peer_id, status, max_peers, revision FROM room_state WHERE id = 1')
      .toArray()
    const row = rows[0]
    if (!row) return undefined
    const status =
      row.status === 'closed' || row.status === 'waiting-master' ? row.status : 'open'
    return {
      roomId: row.room_id,
      hostUid: row.host_uid,
      masterPeerId: row.master_peer_id,
      status,
      maxPeers: row.max_peers,
      revision: row.revision,
    }
  }

  private listMembers(): RoomMemberRow[] {
    return this.ctx.storage.sql
      .exec<RoomMemberRow>(
        'SELECT peer_id AS peerId, account_id AS accountId, display_name AS displayName, status, joined_at AS joinedAt, updated_at AS updatedAt FROM room_members ORDER BY joined_at ASC',
      )
      .toArray()
  }

  private bumpRevision(nextStatus?: 'open' | 'waiting-master' | 'closed', nextMasterPeerId?: string): RoomStateRow | undefined {
    const current = this.getState()
    if (!current) return undefined
    const revision = current.revision + 1
    const status = nextStatus ?? current.status
    const masterPeerId = nextMasterPeerId !== undefined ? nextMasterPeerId : current.masterPeerId
    this.ctx.storage.sql.exec(
      'UPDATE room_state SET revision = ?, status = ?, master_peer_id = ? WHERE id = 1',
      revision,
      status,
      masterPeerId,
    )
    return {
      ...current,
      status,
      masterPeerId,
      revision,
    }
  }

  private broadcastRoomState(): void {
    const state = this.getState()
    if (!state) return
    const members = this.listMembers()
    for (const socket of this.ctx.getWebSockets()) {
      const att = socket.deserializeAttachment() as RoomSocketAttachment | null
      if (!att) continue
      try {
        socket.send(
          JSON.stringify({
            type: 'room-state',
            selfPeerId: att.peerId,
            masterPeerId: state.masterPeerId,
            members,
            status: state.status,
            maxPeers: state.maxPeers,
            revision: state.revision,
          }),
        )
      } catch {
        // Ignore dead sockets
      }
    }
  }

  async setRoomConfig(params: {
    roomId: string
    hostUid: string
    masterPeerId: string
    status: 'open' | 'waiting-master' | 'closed'
    maxPeers: number
    revision: number
    clearMembers?: boolean
  }): Promise<void> {
    if (params.clearMembers) {
      this.ctx.storage.sql.exec('DELETE FROM room_members')
      this.ctx.storage.sql.exec('DELETE FROM relay_streams')
    }
    this.ctx.storage.sql.exec(
      `INSERT INTO room_state (id, room_id, host_uid, master_peer_id, status, max_peers, revision)
       VALUES (1, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         room_id = excluded.room_id,
         host_uid = excluded.host_uid,
         master_peer_id = excluded.master_peer_id,
         status = excluded.status,
         max_peers = excluded.max_peers,
         revision = CASE WHEN excluded.revision > room_state.revision THEN excluded.revision ELSE room_state.revision + 1 END`,
      params.roomId,
      params.hostUid,
      params.masterPeerId,
      params.status,
      params.maxPeers,
      params.revision,
    )
    this.broadcastRoomState()
    if (params.status === 'closed') {
      for (const socket of this.ctx.getWebSockets()) {
        try {
          socket.close(4000, 'Room closed')
        } catch {
          // Ignore
        }
      }
    }
  }

  async getActiveMembers(): Promise<RoomMemberRow[]> {
    return this.listMembers()
  }

  async registerMember(member: {
    peerId: string
    accountId: string
    displayName: string
    status: string
    now: number
  }): Promise<RoomMemberRow[]> {
    const oldRows = this.ctx.storage.sql
      .exec<{ peer_id: string }>('SELECT peer_id FROM room_members WHERE account_id = ?', member.accountId)
      .toArray()
    for (const old of oldRows) {
      if (old.peer_id === member.peerId) continue
      this.ctx.storage.sql.exec('DELETE FROM room_members WHERE peer_id = ?', old.peer_id)
      this.ctx.storage.sql.exec('DELETE FROM relay_streams WHERE guest_peer_id = ?', old.peer_id)
      for (const ws of this.ctx.getWebSockets(`peer:${old.peer_id}`)) {
        try {
          ws.close(4001, 'Replaced by new session')
        } catch {
          // Ignore
        }
      }
    }
    this.ctx.storage.sql.exec(
      `INSERT INTO room_members (peer_id, account_id, display_name, status, joined_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(peer_id) DO UPDATE SET
         account_id = excluded.account_id,
         display_name = excluded.display_name,
         status = excluded.status,
         updated_at = excluded.updated_at`,
      member.peerId,
      member.accountId,
      member.displayName,
      member.status,
      member.now,
      member.now,
    )
    this.bumpRevision()
    this.broadcastRoomState()
    return this.listMembers()
  }

  async closeRoomAndSockets(): Promise<void> {
    const current = this.getState()
    if (current) {
      this.bumpRevision('closed', '')
    }
    this.ctx.storage.sql.exec('DELETE FROM room_members')
    this.ctx.storage.sql.exec('DELETE FROM relay_streams')
    this.broadcastRoomState()
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.close(4000, 'Room closed')
      } catch {
        // Ignore
      }
    }
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 })
    }
    const url = new URL(request.url)
    const peerId = url.searchParams.get('peerId')?.trim() || ''
    const roomId = url.searchParams.get('roomId')?.trim() || ''
    const accountId = request.headers.get('X-Frost-Uid')?.trim() || ''
    const displayName = request.headers.get('X-Frost-Name')?.trim() || 'Player'

    if (!peerId || !roomId || !accountId) {
      return new Response('Missing room socket parameters', { status: 400 })
    }

    const state = this.getState()
    if (!state || state.status === 'closed') {
      return new Response('Room is closed', { status: 404 })
    }

    const existingMember = this.ctx.storage.sql
      .exec<{ peer_id: string }>('SELECT peer_id FROM room_members WHERE peer_id = ? AND account_id = ?', peerId, accountId)
      .toArray()
    if (existingMember.length === 0) {
      return new Response('Invalid room peer ticket', { status: 403 })
    }

    const pair = new WebSocketPair()
    const [client, server] = Object.values(pair)

    this.ctx.acceptWebSocket(server, [`peer:${peerId}`, `acct:${accountId}`])
    server.serializeAttachment({
      roomId,
      peerId,
      accountId,
      displayName,
      relayWatching: false,
    } satisfies RoomSocketAttachment)

    this.broadcastRoomState()

    return new Response(null, {
      status: 101,
      webSocket: client,
    })
  }

  async webSocketMessage(ws: WebSocket, rawMessage: string | ArrayBuffer): Promise<void> {
    if (typeof rawMessage !== 'string') return
    const att = ws.deserializeAttachment() as RoomSocketAttachment | null
    const state = this.getState()
    if (!att || !state || state.status === 'closed') return

    let msg: Record<string, unknown>
    try {
      msg = JSON.parse(rawMessage) as Record<string, unknown>
    } catch {
      return
    }

    const now = Date.now()
    const type = typeof msg.type === 'string' ? msg.type : ''

    if (type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong', ts: now }))
      return
    }

    if (type === 'signal') {
      const receiver = typeof msg.receiver === 'string' && msg.receiver.trim()
        ? msg.receiver.trim()
        : state.masterPeerId
      if (!receiver || !msg.payload) return
      const outgoing = JSON.stringify({
        type: 'signal',
        sender: att.peerId,
        payload: msg.payload,
      })
      for (const targetSocket of this.ctx.getWebSockets(`peer:${receiver}`)) {
        try {
          targetSocket.send(outgoing)
        } catch {
          // Ignore dead socket
        }
      }
      return
    }

    if (type === 'rtc-state' && (msg.state === 'connected' || msg.state === 'negotiating')) {
      this.ctx.storage.sql.exec(
        'UPDATE room_members SET status = ?, updated_at = ? WHERE peer_id = ?',
        msg.state,
        now,
        att.peerId,
      )
      this.bumpRevision()
      this.broadcastRoomState()
      return
    }

    if (type === 'remove-member' && typeof msg.peerId === 'string' && msg.peerId.trim()) {
      const targetPeerId = msg.peerId.trim()
      const canKick = att.peerId === state.masterPeerId || att.accountId === state.hostUid || targetPeerId === att.peerId
      if (!canKick) return
      this.ctx.storage.sql.exec('DELETE FROM room_members WHERE peer_id = ?', targetPeerId)
      this.ctx.storage.sql.exec('DELETE FROM relay_streams WHERE guest_peer_id = ?', targetPeerId)
      for (const targetSocket of this.ctx.getWebSockets(`peer:${targetPeerId}`)) {
        try {
          targetSocket.close(4002, 'Removed from room')
        } catch {
          // Ignore
        }
      }
      this.bumpRevision()
      this.broadcastRoomState()
      return
    }

    if (type === 'transfer-master' && typeof msg.peerId === 'string' && msg.peerId.trim()) {
      if (att.peerId !== state.masterPeerId && att.accountId !== state.hostUid) return
      const nextMaster = msg.peerId.trim()
      this.bumpRevision(undefined, nextMaster)
      this.ctx.waitUntil(
        this.env.DB.prepare('UPDATE together_rooms SET master_peer_id = ?, updated_at = ? WHERE room_id = ?')
          .bind(nextMaster, now, state.roomId)
          .run()
          .catch(() => {}),
      )
      this.broadcastRoomState()
      return
    }

    if (type === 'relay-watch-requests') {
      ws.serializeAttachment({ ...att, relayWatching: true } satisfies RoomSocketAttachment)
      return
    }

    if (type === 'relay-open-stream') {
      const streamId = typeof msg.streamId === 'string' ? msg.streamId.trim() : ''
      const port = typeof msg.port === 'number' ? Math.trunc(msg.port) : 0
      if (!streamId || port < 1 || port > 65535) return
      this.ctx.storage.sql.exec(
        'INSERT OR REPLACE INTO relay_streams (stream_id, guest_peer_id, port, created_at) VALUES (?, ?, ?, ?)',
        streamId,
        att.peerId,
        port,
        now,
      )
      const openPayload = JSON.stringify({
        type: 'relay-request-open',
        roomId: state.roomId,
        streamId,
        fromPeerId: att.peerId,
        port,
      })
      for (const candidate of this.ctx.getWebSockets()) {
        const candidateAtt = candidate.deserializeAttachment() as RoomSocketAttachment | null
        if (!candidateAtt) continue
        if (candidateAtt.relayWatching || candidateAtt.peerId === state.masterPeerId) {
          try {
            candidate.send(openPayload)
          } catch {
            // Ignore
          }
        }
      }
      return
    }

    if (type === 'relay-frame') {
      const streamId = typeof msg.streamId === 'string' ? msg.streamId : ''
      const direction = msg.direction === 'c2s' || msg.direction === 's2c' ? msg.direction : ''
      if (!streamId || !direction || !msg.frame) return

      const relayPayload = JSON.stringify({
        type: 'relay-stream-frame',
        roomId: state.roomId,
        streamId,
        direction,
        frame: msg.frame,
      })

      if (direction === 'c2s') {
        for (const hostSocket of this.ctx.getWebSockets()) {
          const hostAtt = hostSocket.deserializeAttachment() as RoomSocketAttachment | null
          if (!hostAtt) continue
          if (hostAtt.relayWatching || hostAtt.peerId === state.masterPeerId) {
            try {
              hostSocket.send(relayPayload)
            } catch {
              // Ignore
            }
          }
        }
      } else {
        const rows = this.ctx.storage.sql
          .exec<{ guest_peer_id: string }>('SELECT guest_peer_id FROM relay_streams WHERE stream_id = ?', streamId)
          .toArray()
        const guestPeerId = rows[0]?.guest_peer_id
        if (!guestPeerId) return
        for (const guestSocket of this.ctx.getWebSockets(`peer:${guestPeerId}`)) {
          try {
            guestSocket.send(relayPayload)
          } catch {
            // Ignore
          }
        }
      }
      return
    }

    if (type === 'relay-close-stream' && typeof msg.streamId === 'string') {
      this.ctx.storage.sql.exec('DELETE FROM relay_streams WHERE stream_id = ?', msg.streamId)
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      ws.close(code || 1000, reason)
    } catch {
      // Ignore
    }
    await this.handlePeerDisconnect(ws)
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.handlePeerDisconnect(ws)
  }

  private async handlePeerDisconnect(closingWs: WebSocket): Promise<void> {
    const att = closingWs.deserializeAttachment() as RoomSocketAttachment | null
    if (!att) return
    const otherSockets = this.ctx.getWebSockets(`peer:${att.peerId}`).filter((s) => s !== closingWs)
    if (otherSockets.length > 0) return

    this.ctx.storage.sql.exec('DELETE FROM room_members WHERE peer_id = ?', att.peerId)
    this.ctx.storage.sql.exec('DELETE FROM relay_streams WHERE guest_peer_id = ?', att.peerId)

    const state = this.getState()
    if (!state) return
    const remainingMembers = this.listMembers()
    let nextStatus = state.status
    let nextMaster = state.masterPeerId
    if (state.masterPeerId === att.peerId) {
      nextMaster = remainingMembers[0]?.peerId || ''
      if (!nextMaster && state.status !== 'closed') {
        nextStatus = 'waiting-master'
      }
    }
    this.bumpRevision(nextStatus, nextMaster)
    await this.env.DB.prepare('UPDATE together_rooms SET status = ?, master_peer_id = ?, updated_at = ? WHERE room_id = ?')
      .bind(nextStatus, nextMaster, Date.now(), state.roomId)
      .run()
      .catch(() => {})
    this.broadcastRoomState()
  }
}
