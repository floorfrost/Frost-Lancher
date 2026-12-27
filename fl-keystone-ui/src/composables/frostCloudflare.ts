export const FROST_CLOUDFLARE_API_BASE = 'https://frost-launcher-api.frost-launcher-cloudflare-worker.workers.dev'
const FROST_CF_URL_OVERRIDE_KEY = 'frost_cloudflare_api_url_override'

export interface FrostCloudflareUserEvent {
  type: string
  uid?: string
  online?: boolean
  lastSeen?: number
  chatKey?: string
  roomId?: string
  messageId?: string
  [key: string]: unknown
}

export interface FrostRoomRelayIncomingEvent {
  type: 'relay-request-open' | 'relay-stream-frame'
  roomId: string
  streamId: string
  fromPeerId?: string
  port?: number
  direction?: 'c2s' | 's2c'
  frame?: {
    s: number
    d?: string
    eof?: boolean
    err?: string
  }
}

type TokenProvider = (forceRefresh?: boolean) => Promise<string>
type UserEventListener = (event: FrostCloudflareUserEvent) => void
type RelayEventListener = (event: FrostRoomRelayIncomingEvent) => void

let tokenProvider: TokenProvider | undefined

export function registerFrostCloudflareTokenProvider(provider: TokenProvider): void {
  tokenProvider = provider
}

export function getFrostCloudflareApiBase(): string {
  if (typeof window !== 'undefined') {
    try {
      const override = window.localStorage.getItem(FROST_CF_URL_OVERRIDE_KEY)?.trim()
      if (override && (/^https:\/\//i.test(override) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(override))) {
        return override.replace(/\/+$/, '')
      }
    } catch {
      // Ignore storage access errors
    }
  }
  return FROST_CLOUDFLARE_API_BASE
}

export interface CfApiOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  idToken?: string
  auth?: boolean
  timeoutMs?: number
  keepalive?: boolean
}

export async function cfApiJson<T = unknown>(
  path: string,
  options: CfApiOptions = {},
): Promise<T> {
  if (typeof fetch !== 'function') {
    throw new Error('Fetch API is unavailable.')
  }

  const requiresAuth = options.auth !== false
  let token = options.idToken?.trim() || ''
  if (requiresAuth && !token && tokenProvider) {
    token = (await tokenProvider(false)).trim()
  }
  if (requiresAuth && !token) {
    throw new Error('Not signed in to Frost.')
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const url = `${getFrostCloudflareApiBase()}${normalizedPath}`
  const useTimeout = !options.keepalive && (options.timeoutMs ?? 12_000) > 0
  const controller = useTimeout && typeof AbortController !== 'undefined' ? new AbortController() : undefined
  const timer = controller ? setTimeout(() => controller.abort(), options.timeoutMs ?? 12_000) : undefined

  const makeInit = (bearer: string): RequestInit => ({
    method: options.method ?? 'GET',
    ...(options.keepalive ? { keepalive: true } : {}),
    cache: 'no-store',
    headers: {
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    ...(controller ? { signal: controller.signal } : {}),
  })

  try {
    let response = await fetch(url, makeInit(token))
    if (response.status === 401 && requiresAuth && !options.idToken && tokenProvider) {
      const refreshed = (await tokenProvider(true)).trim()
      if (refreshed && refreshed !== token) {
        response = await fetch(url, makeInit(refreshed))
      }
    }

    const text = await response.text()
    let parsed: unknown = undefined
    if (text) {
      try {
        parsed = JSON.parse(text)
      } catch {
        parsed = undefined
      }
    }

    if (!response.ok) {
      const serverMsg =
        parsed && typeof parsed === 'object' && 'error' in parsed && typeof (parsed as { error?: unknown }).error === 'string'
          ? (parsed as { error: string }).error
          : ''
      throw new Error(serverMsg || `Cloudflare API ${options.method ?? 'GET'} ${normalizedPath} failed (${response.status})`)
    }

    return (parsed ?? {}) as T
  } finally {
    if (timer !== undefined) clearTimeout(timer)
  }
}

export function buildCloudflareOfflinePresenceRequest(idToken: string): {
  url: string
  init: RequestInit
} {
  return {
    url: `${getFrostCloudflareApiBase()}/api/users/presence`,
    init: {
      method: 'POST',
      keepalive: true,
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ online: false }),
    },
  }
}

// --- UserHubDO Real-Time WebSocket Client ---

const userListeners = new Set<UserEventListener>()
let activeUserWs: WebSocket | undefined
let userWsDesiredUid = ''
let userWsReconnectAttempt = 0
let userWsReconnectTimer: ReturnType<typeof setTimeout> | undefined
let userWsPingTimer: ReturnType<typeof setInterval> | undefined

function clearUserWsTimers() {
  if (userWsReconnectTimer !== undefined) {
    clearTimeout(userWsReconnectTimer)
    userWsReconnectTimer = undefined
  }
  if (userWsPingTimer !== undefined) {
    clearInterval(userWsPingTimer)
    userWsPingTimer = undefined
  }
}

function scheduleUserWsReconnect(uid: string) {
  if (!uid || uid !== userWsDesiredUid) return
  if (userWsReconnectTimer !== undefined) return
  const delays = [2_000, 5_000, 15_000, 30_000]
  const delay = delays[Math.min(userWsReconnectAttempt, delays.length - 1)]
  userWsReconnectAttempt += 1
  userWsReconnectTimer = setTimeout(() => {
    userWsReconnectTimer = undefined
    if (userWsDesiredUid === uid) {
      void connectUserWs(uid)
    }
  }, delay)
}

async function connectUserWs(uid: string): Promise<void> {
  if (!uid || uid !== userWsDesiredUid || typeof WebSocket === 'undefined') return
  if (activeUserWs && (activeUserWs.readyState === WebSocket.OPEN || activeUserWs.readyState === WebSocket.CONNECTING)) {
    return
  }

  try {
    const ticketRes = await cfApiJson<{ userWsUrl: string }>('/api/ws-ticket', {
      method: 'POST',
      timeoutMs: 8_000,
    })
    if (uid !== userWsDesiredUid || !ticketRes.userWsUrl) return

    const ws = new WebSocket(ticketRes.userWsUrl)
    activeUserWs = ws

    ws.onopen = () => {
      if (ws !== activeUserWs) {
        try { ws.close(1000, 'Superseded') } catch {}
        return
      }
      userWsReconnectAttempt = 0
      if (userWsPingTimer !== undefined) clearInterval(userWsPingTimer)
      userWsPingTimer = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: 'ping' }))
          } catch {}
        }
      }, 45_000)
    }

    ws.onmessage = (evt) => {
      if (typeof evt.data !== 'string') return
      let event: FrostCloudflareUserEvent
      try {
        event = JSON.parse(evt.data) as FrostCloudflareUserEvent
      } catch {
        return
      }
      if (!event?.type || event.type === 'pong') return
      for (const listener of userListeners) {
        try {
          listener(event)
        } catch {
          // Isolate listener errors
        }
      }
    }

    ws.onerror = () => {
      // onclose handles reconnect cleanly
    }

    ws.onclose = () => {
      if (ws === activeUserWs) {
        activeUserWs = undefined
        if (userWsPingTimer !== undefined) {
          clearInterval(userWsPingTimer)
          userWsPingTimer = undefined
        }
        scheduleUserWsReconnect(uid)
      }
    }
  } catch {
    scheduleUserWsReconnect(uid)
  }
}

export function startFrostCloudflareUserSocket(uid: string): void {
  if (!uid) return
  if (userWsDesiredUid === uid && activeUserWs) return
  if (userWsDesiredUid && userWsDesiredUid !== uid) {
    stopFrostCloudflareUserSocket()
  }
  userWsDesiredUid = uid
  userWsReconnectAttempt = 0
  void connectUserWs(uid)
}

export function stopFrostCloudflareUserSocket(): void {
  userWsDesiredUid = ''
  userWsReconnectAttempt = 0
  clearUserWsTimers()
  if (activeUserWs) {
    const closing = activeUserWs
    activeUserWs = undefined
    try {
      closing.close(1000, 'Signed out')
    } catch {}
  }
}

export function sendFrostCloudflareUserPresence(online: boolean): boolean {
  if (activeUserWs && activeUserWs.readyState === WebSocket.OPEN) {
    try {
      activeUserWs.send(JSON.stringify({ type: 'presence', online }))
      return true
    } catch {
      return false
    }
  }
  return false
}

export function onFrostCloudflareUserEvent(listener: UserEventListener): () => void {
  userListeners.add(listener)
  return () => {
    userListeners.delete(listener)
  }
}

// --- TogetherRoomDO Shared Relay Transport ---

const roomSocketsById = new Map<string, WebSocket>()
const pendingRelayCommandsByRoom = new Map<string, Record<string, unknown>[]>()
const relayListeners = new Set<RelayEventListener>()

export function registerTogetherRoomSocket(roomId: string, ws: WebSocket): void {
  roomSocketsById.set(roomId, ws)
}

export function flushTogetherRoomRelayQueue(roomId: string, ws: WebSocket): void {
  const queue = pendingRelayCommandsByRoom.get(roomId)
  if (!queue || queue.length === 0) return
  pendingRelayCommandsByRoom.delete(roomId)
  for (const payload of queue) {
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(payload))
      } catch {}
    }
  }
}

export function unregisterTogetherRoomSocket(roomId: string, ws: WebSocket): void {
  if (roomSocketsById.get(roomId) === ws) {
    roomSocketsById.delete(roomId)
  }
  pendingRelayCommandsByRoom.delete(roomId)
}

export function sendTogetherRoomRelayMessage(roomId: string, payload: Record<string, unknown>): boolean {
  const ws = roomSocketsById.get(roomId)
  if (ws && ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload))
      return true
    } catch {
      return false
    }
  }
  const queue = pendingRelayCommandsByRoom.get(roomId) ?? []
  if (queue.length < 256) {
    queue.push(payload)
    pendingRelayCommandsByRoom.set(roomId, queue)
  }
  return false
}

export function emitTogetherRoomRelayEvent(event: FrostRoomRelayIncomingEvent): void {
  for (const listener of relayListeners) {
    try {
      listener(event)
    } catch {}
  }
}

export function onTogetherRoomRelayEvent(listener: RelayEventListener): () => void {
  relayListeners.add(listener)
  return () => {
    relayListeners.delete(listener)
  }
}
