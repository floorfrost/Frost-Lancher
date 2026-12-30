/// <reference types="@cloudflare/vitest-plugin/types" />
import { env, SELF } from 'cloudflare:test'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearFirebaseJwksCacheForTests } from '../src/auth/firebaseJwt'

function toBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i])
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function encodeJsonB64(obj: unknown): string {
  return toBase64Url(new TextEncoder().encode(JSON.stringify(obj)))
}

let signingKey: CryptoKey
let publicJwk: JsonWebKey & { kid?: string }

async function signTestJwt(claims: {
  uid: string
  email?: string
  emailVerified?: boolean
  name?: string
  signInProvider?: string
  expOffsetSec?: number
}): Promise<string> {
  const nowSec = Math.floor(Date.now() / 1000)
  const header = encodeJsonB64({ alg: 'RS256', kid: 'test-kid-1', typ: 'JWT' })
  const payload = encodeJsonB64({
    iss: `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,
    aud: env.FIREBASE_PROJECT_ID,
    auth_time: nowSec - 10,
    iat: nowSec - 5,
    exp: nowSec + (claims.expOffsetSec ?? 3600),
    sub: claims.uid,
    user_id: claims.uid,
    email: claims.email ?? `${claims.uid}@example.com`,
    email_verified: claims.emailVerified ?? true,
    name: claims.name ?? claims.uid,
    firebase: {
      sign_in_provider: claims.signInProvider ?? 'password',
    },
  })
  const sig = await crypto.subtle.sign(
    { name: 'RSASSA-PKCS1-v1_5' },
    signingKey,
    new TextEncoder().encode(`${header}.${payload}`),
  )
  return `${header}.${payload}.${toBase64Url(new Uint8Array(sig))}`
}

async function apiJson<T>(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {},
): Promise<{ status: number; data: T }> {
  const res = await SELF.fetch(`https://worker.test${path}`, {
    method: options.method ?? 'GET',
    headers: {
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  })
  const data = (await res.json()) as T
  return { status: res.status, data }
}

describe('Frost Launcher Cloudflare Worker API & Durable Objects', () => {
  beforeAll(async () => {
    const pair = (await crypto.subtle.generateKey(
      {
        name: 'RSASSA-PKCS1-v1_5',
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: 'SHA-256',
      },
      true,
      ['sign', 'verify'],
    )) as CryptoKeyPair
    signingKey = pair.privateKey
    const exported = (await crypto.subtle.exportKey('jwk', pair.publicKey)) as JsonWebKey
    publicJwk = {
      ...exported,
      kid: 'test-kid-1',
      alg: 'RS256',
      use: 'sig',
    }
  })

  beforeEach(() => {
    clearFirebaseJwksCacheForTests()
    vi.restoreAllMocks()
    const origFetch = globalThis.fetch
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      if (url.startsWith('https://www.googleapis.com/service_accounts/v1/jwk/')) {
        return Promise.resolve(
          new Response(JSON.stringify({ keys: [publicJwk] }), {
            status: 200,
            headers: {
              'content-type': 'application/json',
              'cache-control': 'public, max-age=3600',
            },
          }),
        )
      }
      return origFetch(input, init)
    })
  })

  it('serves health and rejects unauthenticated or expired protected requests', async () => {
    const health = await apiJson<{ ok: boolean }>('/health')
    expect(health.status).toBe(200)
    expect(health.data.ok).toBe(true)

    const unauth = await apiJson<{ error: string }>('/api/friends')
    expect(unauth.status).toBe(401)

    const expiredJwt = await signTestJwt({ uid: 'user-exp', expOffsetSec: -60 })
    const expiredRes = await apiJson<{ code: string }>('/api/friends', { token: expiredJwt })
    expect(expiredRes.status).toBe(401)
    expect(expiredRes.data.code).toBe('token_expired')
  })

  it('syncs users, searches by friendCode/name, manages friends, DMs, and IST retention', async () => {
    const aliceToken = await signTestJwt({ uid: 'alice12345', email: 'alice@test.dev', name: 'Alice' })
    const bobToken = await signTestJwt({ uid: 'bob6789012', email: 'bob@test.dev', name: 'Bob' })

    const syncAlice = await apiJson<{ user: { uid: string; friendCode: string } }>('/api/users/sync', {
      method: 'POST',
      token: aliceToken,
      body: { mcUsername: 'AliceMC', online: true },
    })
    expect(syncAlice.status).toBe(200)
    expect(syncAlice.data.user.friendCode).toBe('ALICE123')

    const syncBob = await apiJson<{ user: { uid: string; friendCode: string } }>('/api/users/sync', {
      method: 'POST',
      token: bobToken,
      body: { mcUsername: 'BobMC', online: true },
    })
    expect(syncBob.status).toBe(200)
    expect(syncBob.data.user.friendCode).toBe('BOB67890')

    const search = await apiJson<{ users: Array<{ uid: string }> }>('/api/users/search?q=BOB67890', {
      token: aliceToken,
    })
    expect(search.status).toBe(200)
    expect(search.data.users.map((u) => u.uid)).toContain('bob6789012')

    const reqFriend = await apiJson<{ relation: { id: string; status: string } }>('/api/friends/request', {
      method: 'POST',
      token: aliceToken,
      body: { targetUid: 'bob6789012' },
    })
    expect(reqFriend.status).toBe(201)
    expect(reqFriend.data.relation.status).toBe('pending')

    const acceptFriend = await apiJson<{ relation: { id: string; status: string } }>(
      `/api/friends/${encodeURIComponent(reqFriend.data.relation.id)}/accept`,
      { method: 'POST', token: bobToken },
    )
    expect(acceptFriend.status).toBe(200)
    expect(acceptFriend.data.relation.status).toBe('accepted')

    const openDm = await apiJson<{ chat: { chatKey: string; members: string[] } }>('/api/chats/dm', {
      method: 'POST',
      token: aliceToken,
      body: { friendUid: 'bob6789012' },
    })
    expect(openDm.status).toBe(200)
    const chatKey = openDm.data.chat.chatKey

    const sendMsg = await apiJson<{ message: { id: string; content: string } }>(
      `/api/chats/${encodeURIComponent(chatKey)}/messages`,
      {
        method: 'POST',
        token: aliceToken,
        body: { content: 'Hello from Frost Cloudflare!' },
      },
    )
    expect(sendMsg.status).toBe(201)
    expect(sendMsg.data.message.content).toBe('Hello from Frost Cloudflare!')

    // Seed an expired yesterday message directly in D1 and confirm query prunes it cleanly
    const staleTs = Date.now() - 48 * 3600_000
    await env.DB.prepare(
      'INSERT INTO frost_chat_messages (id, chat_key, sender, content, sent_at) VALUES (?, ?, ?, ?, ?)',
    )
      .bind('stale-msg-1', chatKey, 'bob6789012', 'Old yesterday text', staleTs)
      .run()

    const msgs = await apiJson<{ messages: Array<{ id: string; content: string }> }>(
      `/api/chats/${encodeURIComponent(chatKey)}/messages`,
      { token: bobToken },
    )
    expect(msgs.status).toBe(200)
    expect(msgs.data.messages.map((m) => m.id)).toEqual([sendMsg.data.message.id])
  })

  it('persists cosmetics per-user and enforces ownership on playerCosmetics and admin endpoints', async () => {
    const aliceToken = await signTestJwt({ uid: 'cos-alice', name: 'Alice' })
    const bobToken = await signTestJwt({ uid: 'cos-bob', name: 'Bob' })
    const adminToken = await signTestJwt({ uid: 'admin-1', email: 'floorfrost@gmail.com', emailVerified: true, name: 'Floor Frost' })

    const addCape = await apiJson<{ cape: { id: string } }>('/api/capes', {
      method: 'POST',
      token: aliceToken,
      body: { name: 'Frost Wing', url: 'data:image/png;base64,iVBORw0KGgo=' },
    })
    expect(addCape.status).toBe(201)

    const equip = await apiJson<{ wardrobe: { equippedCapeId?: string } }>('/api/wardrobe', {
      method: 'PUT',
      token: aliceToken,
      body: { equippedCapeId: addCape.data.cape.id },
    })
    expect(equip.status).toBe(200)
    expect(equip.data.wardrobe.equippedCapeId).toBe(addCape.data.cape.id)

    const publishAlice = await apiJson('/api/player-cosmetics/AlicePlayer', {
      method: 'PUT',
      token: aliceToken,
      body: { username: 'AlicePlayer', capeUrl: 'data:image/png;base64,iVBORw0KGgo=', slim: true },
    })
    expect(publishAlice.status).toBe(200)

    const hijackBob = await apiJson('/api/player-cosmetics/AlicePlayer', {
      method: 'PUT',
      token: bobToken,
      body: { username: 'AlicePlayer', capeUrl: 'https://evil.example/cape.png' },
    })
    expect(hijackBob.status).toBe(403)

    const pubRead = await apiJson<{ cosmetics: { username: string; slim: boolean } }>('/api/player-cosmetics/aliceplayer')
    expect(pubRead.status).toBe(200)
    expect(pubRead.data.cosmetics.slim).toBe(true)

    const forbiddenPartner = await apiJson('/api/partner-servers', {
      method: 'PUT',
      token: aliceToken,
      body: { servers: [] },
    })
    expect(forbiddenPartner.status).toBe(403)

    const savePartner = await apiJson<{ servers: Array<{ id: string; host: string; port: number }> }>('/api/partner-servers', {
      method: 'PUT',
      token: adminToken,
      body: {
        servers: [
          { id: 'huntermc', name: 'Hunter Mc', host: 'play.huntermc.fun', port: 25565, enabled: true },
        ],
      },
    })
    expect(savePartner.status).toBe(200)
    expect(savePartner.data.servers[0]?.host).toBe('play.huntermc.fun')

    const publicPartners = await apiJson<{ configured: boolean; servers: Array<{ name: string }> }>('/api/partner-servers')
    expect(publicPartners.status).toBe(200)
    expect(publicPartners.data.configured).toBe(true)
    expect(publicPartners.data.servers[0]?.name).toBe('Hunter Mc')
  })

  it('connects UserHubDO and TogetherRoomDO WebSockets for signaling and TCP relay forwarding', async () => {
    const hostToken = await signTestJwt({ uid: 'host-uid-1', name: 'HostPlayer' })
    const guestToken = await signTestJwt({ uid: 'guest-uid-2', name: 'GuestPlayer' })

    // Connect Host UserHubDO socket
    const ticketRes = await apiJson<{ userWsUrl: string }>('/api/ws-ticket', {
      method: 'POST',
      token: hostToken,
    })
    expect(ticketRes.status).toBe(200)
    const userUpgrade = await SELF.fetch(ticketRes.data.userWsUrl.replace(/^wss?:/, 'https:'), {
      headers: { Upgrade: 'websocket' },
    })
    expect(userUpgrade.status).toBe(101)
    const userWs = userUpgrade.webSocket!
    userWs.accept()
    const firstMsgPromise = new Promise<string>((resolve) => {
      userWs.addEventListener('message', (evt) => resolve(String(evt.data)), { once: true })
    })
    expect(JSON.parse(await firstMsgPromise).type).toBe('connected')

    // Host creates TogetherRoom and opens DO socket (simulating TogetherRoom.connect overwriting ?ticket= with admission.ticket)
    const createRoom = await apiJson<{
      room: { roomId: string }
      admission: { roomId: string; socketUrl: string; peerId: string; ticket: string }
    }>('/api/rooms', {
      method: 'POST',
      token: hostToken,
      body: { name: 'Survival Group', maxPeers: 8 },
    })
    expect(createRoom.status).toBe(201)
    expect(createRoom.data.admission.ticket).not.toBe(createRoom.data.admission.peerId)
    expect(createRoom.data.admission.ticket).toContain('.')
    const roomId = createRoom.data.room.roomId

    const hostSocketUrl = new URL(createRoom.data.admission.socketUrl.replace(/^wss?:/, 'https:'))
    hostSocketUrl.searchParams.set('ticket', createRoom.data.admission.ticket)
    const hostRoomUpgrade = await SELF.fetch(hostSocketUrl.toString(), {
      headers: { Upgrade: 'websocket' },
    })
    expect(hostRoomUpgrade.status).toBe(101)
    const hostRoomWs = hostRoomUpgrade.webSocket!
    hostRoomWs.accept()

    // Guest joins room and connects DO socket
    const joinRoom = await apiJson<{
      admission: { roomId: string; socketUrl: string; peerId: string; ticket: string; role: string }
    }>(`/api/rooms/${encodeURIComponent(roomId)}/join`, {
      method: 'POST',
      token: guestToken,
      body: { displayName: 'GuestPlayer', createIfMissing: false },
    })
    expect(joinRoom.status).toBe(200)
    expect(joinRoom.data.admission.role).toBe('member')
    expect(joinRoom.data.admission.ticket).not.toBe(joinRoom.data.admission.peerId)
    expect(joinRoom.data.admission.ticket).toContain('.')

    const guestSocketUrl = new URL(joinRoom.data.admission.socketUrl.replace(/^wss?:/, 'https:'))
    guestSocketUrl.searchParams.set('ticket', joinRoom.data.admission.ticket)
    const guestRoomUpgrade = await SELF.fetch(guestSocketUrl.toString(), {
      headers: { Upgrade: 'websocket' },
    })
    expect(guestRoomUpgrade.status).toBe(101)
    const guestRoomWs = guestRoomUpgrade.webSocket!
    guestRoomWs.accept()

    // Test relay frame routing through TogetherRoomDO
    const hostRelayPromise = new Promise<Record<string, unknown>>((resolve) => {
      const listener = (evt: MessageEvent) => {
        const parsed = JSON.parse(String(evt.data)) as Record<string, unknown>
        if (parsed.type === 'relay-request-open') {
          hostRoomWs.removeEventListener('message', listener)
          resolve(parsed)
        }
      }
      hostRoomWs.addEventListener('message', listener)
    })

    hostRoomWs.send(JSON.stringify({ type: 'relay-watch-requests' }))
    guestRoomWs.send(
      JSON.stringify({
        type: 'relay-open-stream',
        streamId: 'stream-1',
        port: 25565,
      }),
    )
    const openedEvent = await hostRelayPromise
    expect(openedEvent.streamId).toBe('stream-1')
    expect(openedEvent.port).toBe(25565)

    userWs.close(1000, 'Done')
    hostRoomWs.close(1000, 'Done')
    guestRoomWs.close(1000, 'Done')
  })

  it('supports owner updates, group chats, message edits/deletes, and one-time user migration import', async () => {
    const adminToken = await signTestJwt({ uid: 'admin-owner', email: 'floorfrost@gmail.com', emailVerified: true, name: 'Floor Frost' })
    const userToken = await signTestJwt({ uid: 'mig-user-1', email: 'mig@test.dev', name: 'Migrator' })
    const peerToken = await signTestJwt({ uid: 'mig-peer-2', email: 'peer@test.dev', name: 'PeerUser' })

    const pubUpdate = await apiJson<{ update: { id: string; title: string } }>('/api/owner-updates', {
      method: 'POST',
      token: adminToken,
      body: { title: 'Cloudflare Live', description: 'Migrated user data to Cloudflare D1.' },
    })
    expect(pubUpdate.status).toBe(201)

    const latestUpdate = await apiJson<{ update: { title: string } | null }>('/api/owner-updates/latest', {
      token: userToken,
    })
    expect(latestUpdate.status).toBe(200)
    expect(latestUpdate.data.update?.title).toBe('Cloudflare Live')

    const importRes = await apiJson<{ ok: boolean; importedStatements: number }>('/api/migrate/import', {
      method: 'POST',
      token: userToken,
      body: {
        wardrobe: { equippedCapeId: 'old-cape-1' },
        customCapes: [{ id: 'old-cape-1', name: 'Legacy Cape', url: 'data:image/png;base64,iVBORw0KGgo=' }],
        relations: [{ fromUid: 'mig-user-1', toUid: 'mig-peer-2', fromName: 'Migrator', toName: 'PeerUser', status: 'accepted' }],
      },
    })
    expect(importRes.status).toBe(200)
    expect(importRes.data.importedStatements).toBeGreaterThanOrEqual(3)

    const groupRes = await apiJson<{ chat: { chatKey: string; kind: string } }>('/api/chats/group', {
      method: 'POST',
      token: userToken,
      body: { name: 'Frost Squad', members: ['mig-peer-2'] },
    })
    expect(groupRes.status).toBe(201)
    const grpKey = groupRes.data.chat.chatKey

    const msgRes = await apiJson<{ message: { id: string } }>(`/api/chats/${encodeURIComponent(grpKey)}/messages`, {
      method: 'POST',
      token: userToken,
      body: { content: 'Original text' },
    })
    expect(msgRes.status).toBe(201)

    const editRes = await apiJson<{ message: { content: string; editedAt: number } }>(
      `/api/chats/${encodeURIComponent(grpKey)}/messages/${encodeURIComponent(msgRes.data.message.id)}`,
      { method: 'PATCH', token: userToken, body: { content: 'Edited text' } },
    )
    expect(editRes.status).toBe(200)
    expect(editRes.data.message.content).toBe('Edited text')

    const delRes = await apiJson<{ ok: boolean }>(
      `/api/chats/${encodeURIComponent(grpKey)}/messages/${encodeURIComponent(msgRes.data.message.id)}`,
      { method: 'DELETE', token: peerToken },
    )
    expect(delRes.status).toBe(403)
  })
})
