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

  it('exposes Microsoft, Offline, LittleSkin, and Ely.by authorities and resolves market files on Android', async () => {
    vi.stubEnv('VITE_FL_TARGET', 'android')
    vi.resetModules()

    const { AUTHORITY_DEV, AUTHORITY_MICROSOFT, MarketType } = await import('@xmcl/runtime-api')
    const {
      ELYBY_AUTHORITY,
      LITTLESKIN_AUTHORITY,
      getDefaultAndroidAuthorities,
      resolveMarketFilesForDomain,
    } = await import('../platform/androidBridge')

    const authorities = getDefaultAndroidAuthorities()
    expect(authorities.map((a) => a.authority)).toEqual([
      AUTHORITY_MICROSOFT,
      AUTHORITY_DEV,
      LITTLESKIN_AUTHORITY,
      ELYBY_AUTHORITY,
    ])
    expect(authorities.find((a) => a.authority === AUTHORITY_MICROSOFT)?.flow).toEqual(['device-code'])
    expect(authorities.find((a) => a.authority === LITTLESKIN_AUTHORITY)?.authlibInjector?.meta.serverName).toBe('LittleSkin')
    expect(authorities.find((a) => a.authority === ELYBY_AUTHORITY)?.authlibInjector?.meta.serverName).toBe('Ely.by')

    const mockModrinth = {
      getProjectVersionsById: vi.fn().mockResolvedValue([
        {
          id: 'ver-shader-1',
          project_id: 'proj-bsl',
          files: [
            {
              filename: 'BSL_Shaders.zip',
              url: 'https://cdn.modrinth.com/data/proj-bsl/versions/ver-shader-1/BSL_Shaders.zip',
              size: 4096,
              primary: true,
              hashes: { sha1: 'abc123' },
            },
          ],
        },
      ]),
    }
    const mockCurseforge = {
      getFiles: vi.fn().mockResolvedValue([
        {
          id: 987654,
          modId: 12345,
          fileName: 'Faithful-1.21.zip',
          fileLength: 8192,
          downloadUrl: 'https://edge.forgecdn.net/files/987/654/Faithful-1.21.zip',
          hashes: [{ algo: 1, value: 'def456' }],
        },
      ]),
    }

    const shaderResolved = await resolveMarketFilesForDomain(
      'shaderpacks',
      { market: MarketType.Modrinth, version: { versionId: 'ver-shader-1', icon: 'https://cdn.modrinth.com/icon.png' } },
      { modrinth: mockModrinth as any },
    )
    expect(shaderResolved).toHaveLength(1)
    expect(shaderResolved[0].path).toBe('shaderpacks/BSL_Shaders.zip')
    expect(shaderResolved[0].modrinth).toEqual({ projectId: 'proj-bsl', versionId: 'ver-shader-1' })

    const rpResolved = await resolveMarketFilesForDomain(
      'resourcepacks',
      { market: MarketType.CurseForge, file: { fileId: 987654 } },
      { curseforge: mockCurseforge as any },
    )
    expect(rpResolved).toHaveLength(1)
    expect(rpResolved[0].path).toBe('resourcepacks/Faithful-1.21.zip')
    expect(rpResolved[0].curseforge).toEqual({ projectId: 12345, fileId: 987654 })
  })
})
