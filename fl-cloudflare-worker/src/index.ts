import {
  createWsTicket,
  extractBearerToken,
  requireFirebaseAuth,
  verifyFirebaseIdToken,
  verifyWsTicket,
  type FirebaseAuthClaims,
} from './auth/firebaseJwt'
import { TogetherRoomDO } from './durable-objects/TogetherRoomDO'
import { UserHubDO } from './durable-objects/UserHubDO'
import { handleChatsRoute } from './routes/chats'
import { handleProtectedCosmeticsRoute, handlePublicCosmeticsRoute } from './routes/cosmetics'
import { handleFriendsRoute } from './routes/friends'
import { handleMigrateRoute } from './routes/migrate'
import { handleRoomsRoute } from './routes/rooms'
import {
  handleProtectedUpdatesAndServersRoute,
  handlePublicUpdatesAndServersRoute,
} from './routes/updatesAndServers'
import { handleUsersRoute } from './routes/users'
import { CORS_HEADERS, HttpError, jsonError, jsonOk } from './utils/http'
import { sanitizeRoomId } from './utils/validation'

export { TogetherRoomDO, UserHubDO }

async function authenticateWebSocket(request: Request, env: Env): Promise<FirebaseAuthClaims> {
  const bearer = extractBearerToken(request)
  if (bearer) {
    return verifyFirebaseIdToken(bearer, env.FIREBASE_PROJECT_ID)
  }
  const url = new URL(request.url)
  const ticket = url.searchParams.get('ticket')?.trim() || ''
  if (ticket) {
    const secret = env.WS_TICKET_SECRET
    if (!secret || !secret.trim()) {
      throw new HttpError(500, 'WS_TICKET_SECRET is not configured.', 'server_misconfigured')
    }
    return verifyWsTicket(ticket, secret)
  }
  throw new HttpError(401, 'Missing WebSocket authentication.', 'unauthorized')
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url)
    const path = url.pathname.replace(/\/+$/, '') || '/'

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS })
    }

    try {
      if (path === '/health' && request.method === 'GET') {
        return jsonOk({ ok: true, service: 'frost-launcher-api', ts: Date.now() })
      }

      if (path === '/ws/user') {
        if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
          return jsonError('Expected WebSocket upgrade.', 426, 'upgrade_required')
        }
        const claims = await authenticateWebSocket(request, env)
        const forwardReq = new Request(request.url, {
          headers: new Headers([
            ...request.headers.entries(),
            ['X-Frost-Uid', claims.uid],
          ]),
        })
        return env.USER_HUB.getByName(claims.uid).fetch(forwardReq)
      }

      if (path.startsWith('/ws/room/')) {
        if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
          return jsonError('Expected WebSocket upgrade.', 426, 'upgrade_required')
        }
        const roomId = sanitizeRoomId(decodeURIComponent(path.slice('/ws/room/'.length)))
        if (!roomId) {
          return jsonError('Invalid room ID.', 400, 'invalid_room')
        }
        const claims = await authenticateWebSocket(request, env)
        const targetUrl = new URL(request.url)
        targetUrl.searchParams.set('roomId', roomId)
        const forwardReq = new Request(targetUrl.toString(), {
          headers: new Headers([
            ...request.headers.entries(),
            ['X-Frost-Uid', claims.uid],
            ['X-Frost-Name', claims.name || claims.email.split('@')[0] || 'Player'],
          ]),
        })
        return env.TOGETHER_ROOM.getByName(roomId).fetch(forwardReq)
      }

      const publicUpdates = await handlePublicUpdatesAndServersRoute(request, env, ctx, path)
      if (publicUpdates) return publicUpdates

      const publicCosmetics = await handlePublicCosmeticsRoute(request, env, path)
      if (publicCosmetics) return publicCosmetics

      if (path.startsWith('/api/')) {
        const claims = await requireFirebaseAuth(request, env)

        if (path === '/api/ws-ticket' && request.method === 'POST') {
          const secret = env.WS_TICKET_SECRET
          if (!secret || !secret.trim()) {
            throw new HttpError(500, 'WS_TICKET_SECRET is not configured.', 'server_misconfigured')
          }
          const ticket = await createWsTicket(claims, secret, 60_000)
          const wsProto = url.protocol === 'http:' ? 'ws:' : 'wss:'
          return jsonOk({
            ticket: ticket.ticket,
            expiresAt: ticket.expiresAt,
            userWsUrl: `${wsProto}//${url.host}/ws/user?ticket=${encodeURIComponent(ticket.ticket)}`,
          })
        }

        const handlers: Array<() => Promise<Response | null>> = [
          () => handleUsersRoute(request, env, ctx, claims, path),
          () => handleFriendsRoute(request, env, ctx, claims, path),
          () => handleChatsRoute(request, env, ctx, claims, path),
          () => handleProtectedCosmeticsRoute(request, env, claims, path),
          () => handleProtectedUpdatesAndServersRoute(request, env, ctx, claims, path),
          () => handleRoomsRoute(request, env, ctx, claims, path),
          () => handleMigrateRoute(request, env, claims, path),
        ]

        for (const run of handlers) {
          const res = await run()
          if (res) return res
        }
      }

      return jsonError('Not found.', 404, 'not_found')
    } catch (err) {
      if (err instanceof HttpError) {
        return jsonError(err.message, err.status, err.code)
      }
      const message = err instanceof Error ? err.message : String(err)
      console.error(
        JSON.stringify({
          message: 'Unhandled worker error',
          path,
          method: request.method,
          error: message,
        }),
      )
      return jsonError('Internal server error.', 500, 'internal_error')
    }
  },
} satisfies ExportedHandler<Env>
