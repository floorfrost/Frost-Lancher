import { describe, expect, it } from 'vitest'
import { isManagedFirebaseRoomSocketUrl } from '../multiplayerFirebaseRoom'

describe('isManagedFirebaseRoomSocketUrl', () => {
  it('matches Cloudflare Durable Object room WebSocket URLs and legacy virtual URLs', () => {
    expect(
      isManagedFirebaseRoomSocketUrl(
        'wss://frost-launcher-api.frost-launcher-cloudflare-worker.workers.dev/ws/room/ABCD23?peerId=p1&ticket=t1.sig',
      ),
    ).toBe(true)
    expect(isManagedFirebaseRoomSocketUrl('ws://127.0.0.1:8787/ws/room/ROOM1?peerId=p1&ticket=t1')).toBe(true)
    expect(isManagedFirebaseRoomSocketUrl('wss://firebase-room.local/ROOM1?ticket=p1')).toBe(true)
  })

  it('ignores non-room or invalid WebSocket URLs', () => {
    expect(isManagedFirebaseRoomSocketUrl('wss://api.xmcl.app/v1/multiplayer/room/123')).toBe(false)
    expect(isManagedFirebaseRoomSocketUrl('https://frost-launcher-api.example/ws/room/ABCD23')).toBe(false)
    expect(isManagedFirebaseRoomSocketUrl('not a url')).toBe(false)
  })
})
