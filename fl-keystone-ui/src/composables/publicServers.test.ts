import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

const mockState = vi.hoisted(() => ({
  storage: new Map<string, string>(),
  pingServer: vi.fn(),
  partnerServersList: [
    {
      id: 'darksmp',
      name: 'Dark SMP',
      host: 'dark.mcwrite.net',
      port: 20024,
      enabled: true,
    },
    {
      id: 'hunter-mc',
      name: 'Hunter Mc',
      host: 'play.huntermc.online',
      port: 25565,
      enabled: true,
    },
  ],
}))

vi.mock('@vueuse/core', () => ({
  useLocalStorage: <T>(key: string, initial: T) => {
    const state = ref<T>(
      mockState.storage.has(key) ? (JSON.parse(mockState.storage.get(key)!) as T) : structuredClone(initial),
    )
    return {
      get value() {
        return state.value
      },
      set value(next: T) {
        state.value = next
        mockState.storage.set(key, JSON.stringify(next))
      },
    }
  },
}))

vi.mock('@/composables', () => ({
  useService: () => ({
    pingServer: mockState.pingServer,
  }),
}))

vi.mock('./partnerServers', async (importOriginal) => {
  const original = await importOriginal<typeof import('./partnerServers')>()
  return {
    ...original,
    usePartnerServers: () => ({
      activePartnerServers: ref(mockState.partnerServersList),
    }),
  }
})

import { usePublicServers } from './publicServers'

describe('usePublicServers', () => {
  beforeEach(() => {
    mockState.storage.clear()
    mockState.pingServer.mockReset()
  })

  it('omits port 25565 when pinging so SRV hosts like play.huntermc.online resolve and supports hide/restore', async () => {
    mockState.pingServer.mockResolvedValue({
      version: { name: 'Paper 1.21.11', protocol: 774 },
      players: { online: 15, max: 203 },
      description: 'Hunter MC',
      favicon: '',
      ping: 55,
    })

    const { allServers, pingSingleServer, getServerStatus, hideServer, restoreHiddenServers } = usePublicServers()
    const hunter = allServers.value.find((s) => s.id === 'hunter-mc')!
    const dark = allServers.value.find((s) => s.id === 'darksmp')!

    expect(hunter).toBeDefined()
    expect(dark).toBeDefined()

    await pingSingleServer(hunter, false)
    expect(mockState.pingServer).toHaveBeenCalledWith({ host: 'play.huntermc.online' })
    expect(getServerStatus(hunter).online).toBe(true)
    expect(getServerStatus(hunter).ping).toBe(55)

    await pingSingleServer(dark, false)
    expect(mockState.pingServer).toHaveBeenCalledWith({ host: 'dark.mcwrite.net', port: 20024 })

    hideServer('hunter-mc')
    expect(allServers.value.some((s) => s.id === 'hunter-mc')).toBe(false)

    restoreHiddenServers()
    expect(allServers.value.some((s) => s.id === 'hunter-mc')).toBe(true)
  })
})
