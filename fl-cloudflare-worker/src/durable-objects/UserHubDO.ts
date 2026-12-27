import { DurableObject } from 'cloudflare:workers'
import { notifyOnlineFriends } from '../helpers/push'

interface UserSocketAttachment {
  uid: string
  connectedAt: number
  lastPresenceSyncAt: number
}

export class UserHubDO extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket upgrade', { status: 426 })
    }
    const uid = request.headers.get('X-Frost-Uid')?.trim() || ''
    if (!uid) {
      return new Response('Missing user identity', { status: 400 })
    }

    const pair = new WebSocketPair()
    const [client, server] = Object.values(pair)
    const now = Date.now()

    this.ctx.acceptWebSocket(server, [`uid:${uid}`])
    server.serializeAttachment({
      uid,
      connectedAt: now,
      lastPresenceSyncAt: now,
    } satisfies UserSocketAttachment)

    await this.env.DB.prepare(
      'UPDATE frost_users SET online = 1, last_seen = ?, updated_at = CASE WHEN updated_at < ? THEN ? ELSE updated_at END WHERE uid = ?',
    )
      .bind(now, now, now, uid)
      .run()
      .catch(() => {})

    this.ctx.waitUntil(
      notifyOnlineFriends(this.env, uid, {
        type: 'presence',
        uid,
        online: true,
        lastSeen: now,
      }),
    )

    server.send(JSON.stringify({ type: 'connected', uid, ts: now }))

    return new Response(null, {
      status: 101,
      webSocket: client,
    })
  }

  async pushEvent(serializedEvent: string): Promise<void> {
    for (const socket of this.ctx.getWebSockets()) {
      try {
        socket.send(serializedEvent)
      } catch {
        // Ignore dead/closing sockets
      }
    }
  }

  async webSocketMessage(ws: WebSocket, rawMessage: string | ArrayBuffer): Promise<void> {
    if (typeof rawMessage !== 'string') return
    const attachment = ws.deserializeAttachment() as UserSocketAttachment | null
    if (!attachment?.uid) return

    let msg: { type?: string; online?: boolean }
    try {
      msg = JSON.parse(rawMessage) as { type?: string; online?: boolean }
    } catch {
      return
    }

    const now = Date.now()
    if (msg.type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong', ts: now }))
      if (now - attachment.lastPresenceSyncAt >= 60_000) {
        attachment.lastPresenceSyncAt = now
        ws.serializeAttachment(attachment)
        this.ctx.waitUntil(
          this.env.DB.prepare('UPDATE frost_users SET online = 1, last_seen = ? WHERE uid = ?')
            .bind(now, attachment.uid)
            .run()
            .catch(() => {}),
        )
      }
      return
    }

    if (msg.type === 'presence' && typeof msg.online === 'boolean') {
      const onlineInt = msg.online ? 1 : 0
      attachment.lastPresenceSyncAt = now
      ws.serializeAttachment(attachment)
      await this.env.DB.prepare('UPDATE frost_users SET online = ?, last_seen = ? WHERE uid = ?')
        .bind(onlineInt, now, attachment.uid)
        .run()
        .catch(() => {})
      this.ctx.waitUntil(
        notifyOnlineFriends(this.env, attachment.uid, {
          type: 'presence',
          uid: attachment.uid,
          online: msg.online,
          lastSeen: now,
        }),
      )
    }
  }

  async webSocketClose(ws: WebSocket, code: number, reason: string): Promise<void> {
    try {
      ws.close(code || 1000, reason)
    } catch {
      // Already closing
    }
    await this.handleDisconnect(ws)
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.handleDisconnect(ws)
  }

  private async handleDisconnect(closingWs: WebSocket): Promise<void> {
    const attachment = closingWs.deserializeAttachment() as UserSocketAttachment | null
    if (!attachment?.uid) return
    const remaining = this.ctx.getWebSockets().filter((s) => s !== closingWs)
    if (remaining.length > 0) return

    const now = Date.now()
    await this.env.DB.prepare('UPDATE frost_users SET online = 0, last_seen = ? WHERE uid = ?')
      .bind(now, attachment.uid)
      .run()
      .catch(() => {})
    await notifyOnlineFriends(this.env, attachment.uid, {
      type: 'presence',
      uid: attachment.uid,
      online: false,
      lastSeen: now,
    }).catch(() => {})
  }
}
