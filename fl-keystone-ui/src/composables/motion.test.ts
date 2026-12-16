import { effectScope, shallowRef } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'

const mockState = vi.hoisted(() => ({
  gameProcesses: undefined as any,
}))

vi.mock('vue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue')>()
  return {
    ...actual,
    inject: (_key: unknown, fallback?: unknown) => mockState.gameProcesses ?? fallback,
  }
})

const {
  detectHardwareMotionTier,
  resolveMotionTier,
  getMotionParticleBudget,
  useMotionSettings,
} = await import('./motion')

describe('motion tier detection', () => {
  it('forces lite when OS reduced motion is active', () => {
    expect(detectHardwareMotionTier({
      hardwareConcurrency: 16,
      deviceMemory: 32,
      prefersReducedMotion: true,
    })).toBe('lite')
    expect(resolveMotionTier('ultra', { prefersReducedMotion: true })).toBe('lite')
  })

  it('scales auto tier based on CPU cores and device memory', () => {
    expect(detectHardwareMotionTier({ hardwareConcurrency: 2, deviceMemory: 8 })).toBe('lite')
    expect(detectHardwareMotionTier({ hardwareConcurrency: 8, deviceMemory: 2 })).toBe('lite')
    expect(detectHardwareMotionTier({ hardwareConcurrency: 4, deviceMemory: 8 })).toBe('balanced')
    expect(detectHardwareMotionTier({ hardwareConcurrency: 8, deviceMemory: 4 })).toBe('balanced')
    expect(detectHardwareMotionTier({ hardwareConcurrency: 12, deviceMemory: 16 })).toBe('ultra')
  })

  it('honors explicit presets unless reduced motion forces lite', () => {
    expect(resolveMotionTier('ultra', { hardwareConcurrency: 2, prefersReducedMotion: false })).toBe('ultra')
    expect(resolveMotionTier('lite', { hardwareConcurrency: 16, prefersReducedMotion: false })).toBe('lite')
    expect(resolveMotionTier('balanced', { hardwareConcurrency: 16, prefersReducedMotion: false })).toBe('balanced')
  })

  it('returns tiered particle & DPR budgets', () => {
    expect(getMotionParticleBudget('lite')).toEqual({ count: 10, fps: 18, maxDpr: 1 })
    expect(getMotionParticleBudget('balanced')).toEqual({ count: 24, fps: 30, maxDpr: 1.25 })
    expect(getMotionParticleBudget('ultra')).toEqual({ count: 40, fps: 45, maxDpr: 1.5 })
  })
})

describe('useMotionSettings', () => {
  afterEach(() => {
    mockState.gameProcesses = undefined
    vi.unstubAllGlobals()
  })

  it('disables ambient loops while a Minecraft process is running', () => {
    const gameProcesses = shallowRef<any[]>([])
    mockState.gameProcesses = { gameProcesses }

    const scope = effectScope()
    const motion = scope.run(() => useMotionSettings())!

    expect(motion.shouldPauseRender.value).toBe(false)
    expect(motion.enableAmbientLoops.value).toBe(true)

    gameProcesses.value = [{ pid: 999 }]
    expect(motion.shouldPauseRender.value).toBe(true)
    expect(motion.enableAmbientLoops.value).toBe(false)

    scope.stop()
  })
})
