import { describe, expect, it, vi } from 'vitest'
import { PROFILE_CONFIGS, applyInstanceOptimizationProfile } from './instanceOptimization'

describe('instanceOptimization', () => {
  it('configures mod-free desktop performance profile with VSync off, uncapped FPS, and zero menu blur', async () => {
    const editGameSetting = vi.fn().mockResolvedValue(undefined)
    await applyInstanceOptimizationProfile({
      instancePath: 'C:/instances/perf-test',
      profile: 'performance',
      editGameSetting,
    })

    expect(editGameSetting).toHaveBeenCalledWith(expect.objectContaining({
      instancePath: 'C:/instances/perf-test',
      renderDistance: PROFILE_CONFIGS.performance.renderDistance,
      enableVsync: false,
      maxFps: 260,
      menuBackgroundBlurriness: 0,
      entityShadows: false,
      renderClouds: false,
    }))
  })
})
