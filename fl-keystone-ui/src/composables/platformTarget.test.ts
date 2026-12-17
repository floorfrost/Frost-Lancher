import { afterEach, describe, expect, it, vi } from 'vitest'

describe('Android target configuration', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('keeps desktop defaults when VITE_FL_TARGET is unset', async () => {
    vi.resetModules()
    const { IS_ANDROID } = await import('./platformTarget')
    const { SKIN_ANIMATION_OPTIONS } = await import('./userSkinAnimation')
    const { getMotionParticleBudget } = await import('./motion')

    expect(IS_ANDROID).toBe(false)
    expect(SKIN_ANIMATION_OPTIONS).toHaveLength(5)
    expect(getMotionParticleBudget('lite')).toEqual({ count: 10, fps: 18, maxDpr: 1 })
  })

  it('locks animation to jett and forces zero-particle lite budget when VITE_FL_TARGET=android', async () => {
    vi.stubEnv('VITE_FL_TARGET', 'android')
    vi.resetModules()

    const { IS_ANDROID } = await import('./platformTarget')
    const { useSkinAnimation } = await import('./userSkinAnimation')
    const { getMotionParticleBudget, useMotionSettings } = await import('./motion')

    expect(IS_ANDROID).toBe(true)
    const skinAnim = useSkinAnimation()
    expect(skinAnim.selectedAnimation.value).toBe('jett')
    expect(skinAnim.options.map((o) => o.id)).toEqual(['jett'])
    skinAnim.setAnimation('gojo')
    skinAnim.selectedAnimation.value = 'slayer'
    expect(skinAnim.selectedAnimation.value).toBe('jett')

    expect(getMotionParticleBudget('ultra')).toEqual({ count: 0, fps: 18, maxDpr: 1 })
    const motion = useMotionSettings()
    expect(motion.effectiveTier.value).toBe('lite')
    expect(motion.enableHeavyBlur.value).toBe(false)
    expect(motion.enableTilt.value).toBe(false)
  })
})
