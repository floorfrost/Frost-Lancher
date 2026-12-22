import { effectScope, shallowRef } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'

const mockState = vi.hoisted(() => ({
  gameProcesses: undefined as any,
  coordinator: undefined as any,
}))

vi.mock('vue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue')>()
  return {
    ...actual,
    inject: (key: unknown, fallback?: unknown) => {
      if (String(key).includes('InstanceLaunchCoordinator')) {
        return mockState.coordinator ?? fallback
      }
      return mockState.gameProcesses ?? fallback
    },
  }
})

const { getCappedDevicePixelRatio, useRenderPause } = await import('./renderPause')

describe('getCappedDevicePixelRatio', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('caps high DPI scaling to the configured maximum', () => {
    vi.stubGlobal('window', { devicePixelRatio: 2.5 })
    expect(getCappedDevicePixelRatio(1.5)).toBe(1.5)
    vi.stubGlobal('window', { devicePixelRatio: 1.25 })
    expect(getCappedDevicePixelRatio(1.5)).toBe(1.25)
  })
})

describe('useRenderPause', () => {
  afterEach(() => {
    mockState.gameProcesses = undefined
    mockState.coordinator = undefined
    vi.unstubAllGlobals()
  })

  it('pauses when document is hidden or when a game process is active, and cleans up listener', () => {
    let hidden = false
    let listeners: Array<() => void> = []
    vi.stubGlobal('document', {
      get hidden() { return hidden },
      addEventListener: (_event: string, fn: () => void) => {
        listeners.push(fn)
      },
      removeEventListener: (_event: string, fn: () => void) => {
        listeners = listeners.filter(l => l !== fn)
      },
    })

    const gameProcesses = shallowRef<any[]>([])
    mockState.gameProcesses = { gameProcesses }

    const scope = effectScope()
    const state = scope.run(() => useRenderPause())!

    expect(state.shouldPauseRender.value).toBe(false)

    // Game starts -> pauses immediately even while window is visible
    gameProcesses.value = [{ pid: 1234 }]
    expect(state.hasRunningGame.value).toBe(true)
    expect(state.shouldPauseRender.value).toBe(true)

    // Game exits -> resumes while visible
    gameProcesses.value = []
    expect(state.shouldPauseRender.value).toBe(false)

    // Window becomes hidden -> pauses
    hidden = true
    listeners.forEach(fn => fn())
    expect(state.isDocumentHidden.value).toBe(true)
    expect(state.shouldPauseRender.value).toBe(true)

    // Dispose cleans up visibilitychange listener
    scope.stop()
    expect(listeners).toHaveLength(0)
  })

  it('pauses when any instance (e.g. Horizon or non-selected Java instance) is active in launch coordinator', () => {
    vi.stubGlobal('document', {
      hidden: false,
      addEventListener: () => {},
      removeEventListener: () => {},
    })

    const runningInstances = shallowRef<Record<string, number>>({})
    mockState.coordinator = { runningInstances }

    const scope = effectScope()
    const state = scope.run(() => useRenderPause())!

    expect(state.hasRunningGame.value).toBe(false)
    expect(state.shouldPauseRender.value).toBe(false)

    runningInstances.value = { 'C:/instances/Horizon': 1 }
    expect(state.hasRunningGame.value).toBe(true)
    expect(state.shouldPauseRender.value).toBe(true)

    runningInstances.value = {}
    expect(state.hasRunningGame.value).toBe(false)
    expect(state.shouldPauseRender.value).toBe(false)

    scope.stop()
  })
})
