import { describe, expect, test, vi } from 'vitest'
import { LauncherProtocolHandler } from './LauncherProtocolHandler'
import { pluginCommonProtocol } from './pluginCommonProtocol'

describe('common protocol', () => {
  test('forwards request cancellation to the network fetch', async () => {
    const protocol = new LauncherProtocolHandler()
    const fetch = vi.fn(async () => new Response('{}', { status: 200 }))
    pluginCommonProtocol({ protocol, fetch } as any, {} as any)
    const controller = new AbortController()

    await protocol.handle({
      url: 'https://provider.example/v1/chat/completions',
      method: 'POST',
      body: '{}',
      signal: controller.signal,
    })

    expect(fetch).toHaveBeenCalledWith('https://provider.example/v1/chat/completions', expect.objectContaining({
      signal: controller.signal,
    }))
  })

  test('forwards the request cache mode to the network fetch', async () => {
    const protocol = new LauncherProtocolHandler()
    const fetch = vi.fn(async () => new Response('{}', { status: 200 }))
    pluginCommonProtocol({ protocol, fetch } as any, {} as any)

    await protocol.handle({
      url: 'https://api.xmcl.app/translation',
      cache: 'force-cache',
    })

    expect(fetch).toHaveBeenCalledWith('https://api.xmcl.app/translation', expect.objectContaining({
      cache: 'force-cache',
    }))
  })

  test('omits request body and host header on GET requests and returns plain headers', async () => {
    const protocol = new LauncherProtocolHandler()
    const fetch = vi.fn(async () => new Response('ok', { status: 200, headers: { 'content-type': 'image/png' } }))
    pluginCommonProtocol({ protocol, fetch } as any, {} as any)

    const resp = await protocol.handle({
      url: 'http://textures.minecraft.net/texture/sample',
      method: 'GET',
      headers: { host: 'localhost:25555', 'user-agent': 'Java/25' },
      body: Buffer.from('should-not-send'),
    })

    expect(resp.status).toBe(200)
    expect(resp.headers['content-type']).toBe('image/png')
    const [, init] = fetch.mock.calls[0] as unknown as [string, RequestInit & { headers: Record<string, string> }]
    expect(init.body).toBeUndefined()
    expect(init.headers.host).toBeUndefined()
    expect(init.headers['user-agent']).toBe('Java/25')
  })
})
