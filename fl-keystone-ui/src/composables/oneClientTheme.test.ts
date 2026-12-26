import { effectScope, nextTick, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const spies = vi.hoisted(() => ({
  buildCursors: vi.fn(() => ({
    defaultCursor: 'default-cursor',
    pointerCursor: 'pointer-cursor',
  })),
  setProperty: vi.fn(),
  isDark: undefined as any,
}))

vi.mock('@vueuse/core', () => ({
  useLocalStorage: (_key: string, defaultValue: unknown) => ref(structuredClone(defaultValue)),
}))

vi.mock('vuetify', () => ({
  useTheme: () => ({
    global: { name: ref('dark') },
    themes: ref({ dark: { colors: { primary: '#2B4BFF' } } }),
  }),
}))

vi.mock('./theme', async () => {
  const { ref: vueRef } = await import('vue')
  spies.isDark ??= vueRef(true)
  return { kTheme: Symbol('Theme') }
})

vi.mock('vue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue')>()
  return {
    ...actual,
    inject: () => ({ isDark: spies.isDark }),
  }
})

vi.mock('./oneClientCursor', () => ({
  buildOneClientCursors: spies.buildCursors,
}))

const { useOneClientTheme, useSyncOneClientTheme } = await import('./oneClientTheme')

describe('useSyncOneClientTheme', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('document', {
      documentElement: {
        style: { setProperty: spies.setProperty },
        dataset: {},
      },
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('skips rewriting CSS variables and rebuilding cursors when only motion/parallax flags change', async () => {
    const scope = effectScope()
    const themeApi = scope.run(() => {
      useSyncOneClientTheme()
      return useOneClientTheme()
    })!

    expect(spies.buildCursors).toHaveBeenCalledTimes(1)
    const initialSetCount = spies.setProperty.mock.calls.length
    expect(initialSetCount).toBeGreaterThan(0)

    themeApi.animationsEnabled.value = false
    themeApi.parallaxBackground.value = false
    await nextTick()

    expect(spies.buildCursors).toHaveBeenCalledTimes(1)
    expect(spies.setProperty).toHaveBeenCalledTimes(initialSetCount)
    expect((document.documentElement.dataset as Record<string, string>).ocAnimations).toBe('off')
    expect((document.documentElement.dataset as Record<string, string>).ocParallax).toBe('off')

    themeApi.accentColor.value = '#10B981'
    await nextTick()
    expect(spies.buildCursors).toHaveBeenCalledTimes(2)
    expect(spies.setProperty).toHaveBeenCalledWith('--oc-brand', '#10B981')

    scope.stop()
  })
})
