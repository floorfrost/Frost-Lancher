import { createHash } from 'crypto'
import { AUTHORITY_DEV, AUTHORITY_MICROSOFT } from '@xmcl/runtime-api'
import { mkdtemp, rm, writeFile } from 'fs/promises'
import { tmpdir } from 'os'
import { join } from 'path'
import { Readable } from 'stream'
import { ZipFile } from 'yazl'
import { describe, expect, it, vi } from 'vitest'
import { setFrostCapeOverride, setFrostDefaultElytraJar } from './frostCapeOverrides'

const services = vi.hoisted(() => ({
  peer: Symbol('kPeerFacade'),
  UserService: class {},
}))

vi.mock('~/peer', () => ({ kPeerFacade: services.peer }))
vi.mock('~/user', () => ({ UserService: services.UserService }))

import { pluginYggdrasilHandler } from './pluginYggdrasilHandler'

describe('pluginYggdrasilHandler', () => {
  it('returns resolved unsigned profile UUIDs from Yggdrasil endpoints', async () => {
    const profile = {
      id: '12345678-1234-1234-1234-123456789abc',
      name: 'reter',
      textures: {},
    }
    const app = {
      getLogger: vi.fn(() => ({ log: vi.fn() })),
      serverPort: Promise.resolve(25555),
      registry: {
        get: vi.fn(async () => ({
          state: {
            users: {
              offline: {
                authority: AUTHORITY_DEV,
                profiles: { [profile.id]: profile },
              },
            },
          },
        })),
      },
      protocol: { registerHandler: vi.fn() },
    }
    pluginYggdrasilHandler(app as any, {} as any)
    const handler = app.protocol.registerHandler.mock.calls[0]![1]
    const response: Record<string, any> = { headers: {} }

    await handler({
      request: {
        method: 'GET',
        url: new URL('xmcl://launcher/yggdrasil/sessionserver/session/minecraft/hasJoined?username=reter'),
        headers: {},
      },
      response,
      handle: vi.fn(),
    })

    expect(response.status).toBe(200)
    const payload = JSON.parse(response.body)
    expect(payload).toMatchObject({
      id: '12345678123412341234123456789abc',
      name: profile.name,
    })
    const textureProperty = payload.properties.find((property: { name: string }) => property.name === 'textures')
    const textureInfo = JSON.parse(Buffer.from(textureProperty.value, 'base64').toString())
    expect(textureInfo.profileId).toBe('12345678123412341234123456789abc')
    expect(textureInfo.profileName).toBe(profile.name)

    const profileResponse: Record<string, any> = { headers: {} }
    await handler({
      request: {
        method: 'GET',
        url: new URL('xmcl://launcher/yggdrasil/sessionserver/session/minecraft/profile/12345678123412341234123456789abc?unsigned=false'),
        headers: {},
      },
      response: profileResponse,
      handle: vi.fn(),
    })

    expect(profileResponse.status).toBe(200)
    expect(JSON.parse(profileResponse.body)).toMatchObject({
      id: '12345678123412341234123456789abc',
      name: profile.name,
    })

    const joinResponse: Record<string, any> = { headers: {} }
    await handler({
      request: {
        method: 'POST',
        url: new URL('xmcl://launcher/yggdrasil/sessionserver/session/minecraft/join'),
        headers: {},
        body: Readable.from('{"accessToken":"token"}'),
      },
      response: joinResponse,
      handle: vi.fn(),
    })

    expect(joinResponse.status).toBe(240)
  })

  it('keeps Mojang textures.minecraft.net skin URLs direct and injects custom cape for MS profile', async () => {
    const profile = {
      id: '1dcbc69f-d2e5-49e0-af65-ae252d386331',
      name: 'FloorFrost',
      textures: {
        SKIN: { url: 'http://textures.minecraft.net/texture/e19c7a901ce47ab29763b1da0fe02b8a449f127f9ee910e70019c58d6807bba9' },
      },
    }
    const capeDataUrl = 'data:image/png;base64,iVBORw0KGgo='
    setFrostCapeOverride(profile.id, profile.name, capeDataUrl)
    try {
      const app = {
        getLogger: vi.fn(() => ({ log: vi.fn() })),
        serverPort: Promise.resolve(25555),
        fetch: vi.fn(async () => new Response(Buffer.from([1, 2, 3]), { status: 200, headers: { 'content-type': 'image/png' } })),
        registry: {
          get: vi.fn(async () => ({
            state: {
              users: {
                ms: {
                  authority: AUTHORITY_MICROSOFT,
                  profiles: { [profile.id]: profile },
                },
              },
            },
          })),
        },
        protocol: { registerHandler: vi.fn() },
      }
      pluginYggdrasilHandler(app as any, {} as any)
      const handler = app.protocol.registerHandler.mock.calls[0]![1]

      const profileResp: Record<string, any> = { headers: {} }
      await handler({
        request: {
          method: 'GET',
          url: new URL('xmcl://launcher/yggdrasil/ms/sessionserver/session/minecraft/profile/1dcbc69fd2e549e0af65ae252d386331?unsigned=false'),
          headers: {},
        },
        response: profileResp,
        handle: vi.fn(),
      })

      expect(profileResp.status).toBe(200)
      const payload = JSON.parse(profileResp.body)
      const texProp = payload.properties.find((p: { name: string }) => p.name === 'textures')
      const texInfo = JSON.parse(Buffer.from(texProp.value, 'base64').toString())
      expect(texInfo.textures.SKIN.url).toBe('http://textures.minecraft.net/texture/e19c7a901ce47ab29763b1da0fe02b8a449f127f9ee910e70019c58d6807bba9')
      const expectedKey = createHash('sha256').update(capeDataUrl).digest('hex').slice(0, 32)
      expect(texInfo.textures.CAPE.url).toBe(`http://localhost:25555/yggdrasil/textures/${expectedKey}?href=${encodeURIComponent(capeDataUrl)}`)

      const capeFetchResp: Record<string, any> = { headers: {} }
      await handler({
        request: {
          method: 'GET',
          url: new URL(`xmcl://launcher/yggdrasil/textures/${expectedKey}?href=${encodeURIComponent(capeDataUrl)}`),
          headers: {},
        },
        response: capeFetchResp,
        handle: vi.fn(),
      })

      expect(capeFetchResp.status).toBe(200)
      expect(capeFetchResp.headers['content-type']).toBe('image/png')
      expect(Buffer.isBuffer(capeFetchResp.body)).toBe(true)

      const texProxyResp: Record<string, any> = { headers: {} }
      await handler({
        request: {
          method: 'GET',
          url: new URL(`xmcl://launcher/yggdrasil/textures?href=${encodeURIComponent('http://textures.minecraft.net/texture/abc')}`),
          headers: {},
        },
        response: texProxyResp,
        handle: vi.fn(),
      })

      expect(texProxyResp.status).toBe(200)
      expect(texProxyResp.headers['content-type']).toBe('image/png')
      expect(app.fetch).toHaveBeenCalledWith('http://textures.minecraft.net/texture/abc', { redirect: 'follow' })
    } finally {
      setFrostCapeOverride(profile.id, profile.name, undefined)
    }
  })

  it('serves native default elytra.png from the client jar when custom cape is equipped', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'frost-elytra-jar-'))
    const jarPath = join(dir, 'client.jar')
    const elytraPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
    const profile = {
      id: '1dcbc69f-d2e5-49e0-af65-ae252d386331',
      name: 'FloorFrost',
      textures: {
        SKIN: { url: 'http://textures.minecraft.net/texture/skin123' },
      },
    }
    const capeDataUrl = 'data:image/png;base64,iVBORw0KGgo='

    try {
      await new Promise<void>((resolve, reject) => {
        const zip = new ZipFile()
        zip.addBuffer(elytraPng, 'assets/minecraft/textures/entity/equipment/wings/elytra.png')
        zip.end()
        const chunks: Buffer[] = []
        zip.outputStream.on('data', (c: Buffer) => chunks.push(c))
        zip.outputStream.on('error', reject)
        zip.outputStream.on('end', () => {
          writeFile(jarPath, Buffer.concat(chunks)).then(() => resolve(), reject)
        })
      })

      setFrostDefaultElytraJar(jarPath)
      setFrostCapeOverride(profile.id, profile.name, capeDataUrl)

      const app = {
        getLogger: vi.fn(() => ({ log: vi.fn() })),
        serverPort: Promise.resolve(25555),
        registry: {
          get: vi.fn(async () => ({
            state: {
              users: {
                ms: {
                  authority: AUTHORITY_MICROSOFT,
                  profiles: { [profile.id]: profile },
                },
              },
            },
          })),
        },
        protocol: { registerHandler: vi.fn() },
      }
      pluginYggdrasilHandler(app as any, {} as any)
      const handler = app.protocol.registerHandler.mock.calls[0]![1]

      const profileResp: Record<string, any> = { headers: {} }
      await handler({
        request: {
          method: 'GET',
          url: new URL('xmcl://launcher/yggdrasil/ms/sessionserver/session/minecraft/profile/1dcbc69fd2e549e0af65ae252d386331?unsigned=false'),
          headers: {},
        },
        response: profileResp,
        handle: vi.fn(),
      })

      expect(profileResp.status).toBe(200)
      const payload = JSON.parse(profileResp.body)
      const texProp = payload.properties.find((p: { name: string }) => p.name === 'textures')
      const texInfo = JSON.parse(Buffer.from(texProp.value, 'base64').toString())
      const expectedElytraHash = createHash('sha256').update(elytraPng).digest('hex').slice(0, 24)
      expect(texInfo.textures.ELYTRA.url).toBe(
        `http://localhost:25555/yggdrasil/textures/default-elytra-${expectedElytraHash}?href=xmcl%3A%2F%2Fdefault-elytra`,
      )

      const elytraResp: Record<string, any> = { headers: {} }
      await handler({
        request: {
          method: 'GET',
          url: new URL(texInfo.textures.ELYTRA.url.replace('http://localhost:25555', 'xmcl://launcher')),
          headers: {},
        },
        response: elytraResp,
        handle: vi.fn(),
      })

      expect(elytraResp.status).toBe(200)
      expect(elytraResp.headers['content-type']).toBe('image/png')
      expect(Buffer.compare(elytraResp.body, elytraPng)).toBe(0)
    } finally {
      setFrostCapeOverride(profile.id, profile.name, undefined)
      setFrostDefaultElytraJar(undefined)
      await rm(dir, { recursive: true, force: true })
    }
  })
})