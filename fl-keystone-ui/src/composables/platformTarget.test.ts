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

  it('defines absolute lowest graphics defaults for Android and coordinates play-time login prompts', async () => {
    vi.stubEnv('VITE_FL_TARGET', 'android')
    vi.resetModules()

    const { ANDROID_LOWEST_GRAPHICS_SETTINGS, applyAndroidLowestGraphicsProfile } = await import('./instanceOptimization')
    expect(ANDROID_LOWEST_GRAPHICS_SETTINGS.renderDistance).toBe(2)
    expect(ANDROID_LOWEST_GRAPHICS_SETTINGS.graphicsMode).toBe(0)
    expect(ANDROID_LOWEST_GRAPHICS_SETTINGS.fancyGraphics).toBe(false)
    expect(ANDROID_LOWEST_GRAPHICS_SETTINGS.ao).toBe(0)
    expect(ANDROID_LOWEST_GRAPHICS_SETTINGS.particles).toBe(2)
    expect(ANDROID_LOWEST_GRAPHICS_SETTINGS.renderClouds).toBe(false)
    expect(ANDROID_LOWEST_GRAPHICS_SETTINGS.entityShadows).toBe(false)
    expect(ANDROID_LOWEST_GRAPHICS_SETTINGS.mipmapLevels).toBe(0)
    expect(ANDROID_LOWEST_GRAPHICS_SETTINGS.bobView).toBe(false)
    expect(ANDROID_LOWEST_GRAPHICS_SETTINGS.fovEffectScale).toBe(0)
    expect(ANDROID_LOWEST_GRAPHICS_SETTINGS.screenEffectScale).toBe(0)
    expect(ANDROID_LOWEST_GRAPHICS_SETTINGS.damageTiltStrength).toBe(0)
    expect(ANDROID_LOWEST_GRAPHICS_SETTINGS.glintSpeed).toBe(0)
    expect(ANDROID_LOWEST_GRAPHICS_SETTINGS.glintStrength).toBe(0)
    expect(ANDROID_LOWEST_GRAPHICS_SETTINGS.menuBackgroundBlurriness).toBe(0)

    const editGameSetting = vi.fn().mockResolvedValue(undefined)
    await applyAndroidLowestGraphicsProfile({ instancePath: '/frost/instances/test', editGameSetting })
    expect(editGameSetting).toHaveBeenCalledWith(expect.objectContaining({
      instancePath: '/frost/instances/test',
      renderDistance: 2,
      fancyGraphics: false,
      particles: 2,
    }))

    const { requestAndroidLoginPrompt, resolveAndroidLoginPrompt, useAndroidShellState } = await import('./androidShellState')
    const shell = useAndroidShellState()
    expect(shell.loginPromptOpen.value).toBe(false)
    const pending = requestAndroidLoginPrompt()
    expect(shell.loginPromptOpen.value).toBe(true)
    resolveAndroidLoginPrompt(true)
    await expect(pending).resolves.toBe(true)
    expect(shell.loginPromptOpen.value).toBe(false)
  })

  it('starts Android bridge unauthenticated, installs version during createInstance, and rolls back on install failure', async () => {
    vi.stubEnv('VITE_FL_TARGET', 'android')
    vi.resetModules()

    const storage = new Map<string, string>()
    storage.set('frost_android_users_v1', JSON.stringify({
      'frost-android-offline': { id: 'frost-android-offline', username: 'FrostPlayer' },
    }))
    storage.set('selectedUserId', 'frost-android-offline')

    const nativeCalls: Array<{ serviceKey: string; method: string; args: any[] }> = []
    let failInstall = false
    const mockWindow: Record<string, any> = {
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => storage.set(k, v),
        removeItem: (k: string) => storage.delete(k),
      },
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
      screen: { width: 1080, height: 2400 },
      FrostAndroid: {
        callService(reqId: string, serviceKey: string, method: string, argsJson: string) {
          const args = JSON.parse(argsJson)
          nativeCalls.push({ serviceKey, method, args })
          let ok = true
          let result: any = null
          if (serviceKey === 'AndroidHttp' && method === 'fetch') {
            result = {
              status: 200,
              statusText: 'OK',
              headers: {},
              body: JSON.stringify({
                latest: { release: '26.1', snapshot: '26.1-rc1' },
                versions: [{ id: '26.1', type: 'release', url: 'https://piston-meta.mojang.com/v1/packages/26.1.json' }],
              }),
            }
          } else if (serviceKey === 'InstanceService' && method === 'createInstance') {
            result = `/data/frost_game/instances/${args[0].name}`
          } else if (serviceKey === 'VersionInstallService' && method === 'installVersion') {
            result = failInstall
              ? { ok: false, message: 'Network unavailable' }
              : { ok: true, version: args[0].versionId }
          } else if (serviceKey === 'VersionService' && method === 'getLocalVersions') {
            result = { id: 'LocalVersions', local: [], servers: [] }
          } else if (serviceKey === 'InstanceOptionsService' && method === 'editGameSetting') {
            result = null
          } else if (serviceKey === 'InstanceService' && method === 'deleteInstance') {
            result = null
          }
          mockWindow.__frostAndroidBridge.resolve(reqId, ok, JSON.stringify(result))
        },
      },
    }

    vi.stubGlobal('window', mockWindow)
    vi.stubGlobal('localStorage', mockWindow.localStorage)
    vi.stubGlobal('document', { documentElement: { dataset: {} } })
    vi.stubGlobal('navigator', { onLine: true, language: 'en' })

    const { installAndroidBridge } = await import('../platform/androidBridge')
    installAndroidBridge()

    const userSvc = mockWindow.serviceChannels.open('UserService')
    const userState = await userSvc.call('getUserState')
    expect(Object.keys(userState.users)).toEqual([])
    expect(storage.has('selectedUserId')).toBe(false)

    const instanceSvc = mockWindow.serviceChannels.open('InstanceService')
    const createdPath = await instanceSvc.call('createInstance', {
      name: 'Survival26',
      runtime: { minecraft: '26.1' },
    })
    expect(createdPath).toBe('/data/frost_game/instances/Survival26')
    expect(nativeCalls.some((c) => c.serviceKey === 'VersionInstallService' && c.method === 'installVersion' && c.args[0].versionId === '26.1')).toBe(true)
    expect(nativeCalls.some((c) => c.serviceKey === 'InstanceOptionsService' && c.method === 'editGameSetting' && c.args[0].renderDistance === 2)).toBe(true)

    failInstall = true
    await expect(
      instanceSvc.call('createInstance', {
        name: 'BrokenInst',
        runtime: { minecraft: '26.1' },
      }),
    ).rejects.toThrow('Network unavailable')
    expect(nativeCalls.some((c) => c.serviceKey === 'InstanceService' && c.method === 'deleteInstance' && c.args[0] === '/data/frost_game/instances/BrokenInst')).toBe(true)

    vi.unstubAllGlobals()
  })
})
