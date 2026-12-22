import type { Instance } from '@xmcl/instance'
import { describe, expect, it } from 'vitest'
import {
  computeRecentCardSlots,
  createOneClientLayoutState,
  formatInstanceSubtitle,
  sortInstancesForHome,
} from './oneClientLayout'

function makeInstance(overrides: Omit<Partial<Instance>, 'runtime'> & { runtime?: Partial<Instance['runtime']> } = {}): Instance {
  return {
    path: '/instances/default',
    name: 'Default',
    lastAccessDate: 100,
    lastPlayedDate: 100,
    playtime: 0,
    creationDate: 100,
    author: '',
    description: '',
    version: '',
    edition: 'java',
    url: '',
    icon: '',
    fileApi: '',
    server: null,
    ...overrides,
    runtime: {
      minecraft: '1.21.4',
      forge: '',
      fabricLoader: '',
      quiltLoader: '',
      neoForged: '',
      optifine: '',
      labyMod: '',
      horizon: '',
      ...overrides.runtime,
    },
  }
}

describe('oneClientLayout helpers', () => {
  it('sorts instances by most recent played or accessed timestamp', () => {
    const oldest = makeInstance({ path: '/a', name: 'Alpha', lastPlayedDate: 10, lastAccessDate: 20 })
    const newest = makeInstance({ path: '/b', name: 'Beta', lastPlayedDate: 300, lastAccessDate: 50 })
    const middle = makeInstance({ path: '/c', name: 'Gamma', lastPlayedDate: 0, lastAccessDate: 150 })

    expect(sortInstancesForHome([oldest, middle, newest]).map((i) => i.path)).toEqual(['/b', '/c', '/a'])
  })

  it('computes responsive recent card slot counts bounded cleanly', () => {
    expect(computeRecentCardSlots(0)).toBe(1)
    expect(computeRecentCardSlots(500)).toBe(1)
    expect(computeRecentCardSlots(960)).toBe(3)
    expect(computeRecentCardSlots(1120)).toBe(4)
    expect(computeRecentCardSlots(1920)).toBe(5)
  })

  it('formats instance subtitles for fabric, horizon, and bedrock runtimes', () => {
    expect(formatInstanceSubtitle(makeInstance({ runtime: { minecraft: '1.21.4', fabricLoader: '0.16.10' } }))).toBe(
      'Minecraft 1.21.4 · Fabric 0.16.10',
    )
    expect(formatInstanceSubtitle(makeInstance({ runtime: { minecraft: '26.4.1', horizon: 'nightly' } }))).toBe(
      'Horizon nightly · Minecraft 26.4.1',
    )
    expect(formatInstanceSubtitle(makeInstance({ edition: 'bedrock', runtime: { minecraft: '1.21.50' } }))).toBe(
      'Bedrock Edition · Minecraft 1.21.50',
    )
  })

  it('transitions cleanly between hero, versions, and workspace drawer states', () => {
    const state = createOneClientLayoutState()
    expect(state.homeDrawerView.value).toBe('hero')
    state.openVersions()
    expect(state.homeDrawerView.value).toBe('versions')
    state.toggleWorkspace()
    expect(state.homeDrawerView.value).toBe('workspace')
    state.toggleWorkspace()
    expect(state.homeDrawerView.value).toBe('hero')
  })
})
