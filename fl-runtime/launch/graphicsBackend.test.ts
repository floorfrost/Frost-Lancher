import { mkdtemp, rm, writeFile, readFile, pathExists, ensureDir } from 'fs-extra'
import { tmpdir } from 'os'
import { join } from 'path'
import { createHash } from 'crypto'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import {
  prepareGraphicsBackendForLaunch,
  selectIncompatibleModsForVulkan,
  VULKAN_MARKER_FILE,
  type FabricModMetadata,
  type ScannedModFile,
} from './graphicsBackend'

function fakeScanned(name: string, meta?: FabricModMetadata, disabled = false): ScannedModFile {
  return {
    fileName: disabled ? `${name}.disabled` : name,
    activeName: name,
    fullPath: `/mods/${disabled ? `${name}.disabled` : name}`,
    disabled,
    meta,
  }
}

describe('selectIncompatibleModsForVulkan', () => {
  test('marks Sodium, Iris, ImmediatelyFast and addons depending on Sodium as incompatible', () => {
    const mods: ScannedModFile[] = [
      fakeScanned('sodium-fabric-0.8.14.jar', { id: 'sodium', breaks: { vulkanmod: '*' } }),
      fakeScanned('sodium-extra-0.9.5.jar', { id: 'sodium-extra', depends: { sodium: '>=0.8' } }),
      fakeScanned('iris-fabric-1.10.8.jar', { id: 'iris', depends: { sodium: '*' } }),
      fakeScanned('custom-iris-addon.jar', { id: 'iris-addon', depends: { iris: '*' } }),
      fakeScanned('ImmediatelyFast-1.14.3.jar', { id: 'immediatelyfast' }),
      fakeScanned('xaerominimap-fabric-26.6.2.jar', { id: 'xaerominimap', embeddedModIds: ['xaerolib'], declaresIncompatibleRenderTypeMixin: true }),
      fakeScanned('custom-minimap.jar', { id: 'custommap', embeddedModIds: ['xaerolib'] }),
      fakeScanned('Flashback-0.39.10.jar', { id: 'flashback' }),
      fakeScanned('frostlauncherclient-2.7.20+1.21.11.jar', { id: 'polyplus', depends: { fabricloader: '>=0.16.0' } }),
      fakeScanned('lithium-0.21.4.jar', { id: 'lithium' }),
    ]

    const incompatible = selectIncompatibleModsForVulkan(mods).map((m) => m.activeName)

    expect(incompatible).toEqual([
      'sodium-fabric-0.8.14.jar',
      'sodium-extra-0.9.5.jar',
      'iris-fabric-1.10.8.jar',
      'custom-iris-addon.jar',
      'ImmediatelyFast-1.14.3.jar',
      'xaerominimap-fabric-26.6.2.jar',
      'custom-minimap.jar',
      'Flashback-0.39.10.jar',
    ])
  })
})

describe('prepareGraphicsBackendForLaunch', () => {
  let rootDir: string
  let gameDir: string
  let appDataDir: string
  let modsDir: string

  beforeEach(async () => {
    rootDir = await mkdtemp(join(tmpdir(), 'fl-graphics-backend-'))
    gameDir = join(rootDir, 'instance')
    appDataDir = join(rootDir, 'appData')
    modsDir = join(gameDir, 'mods')
    await ensureDir(modsDir)
    await ensureDir(appDataDir)
  })

  afterEach(async () => {
    await rm(rootDir, { recursive: true, force: true })
  })

  test('downloads and caches VulkanMod, disables GL mods cleanly, and restores them when switching back to OpenGL', async () => {
    const fakeVulkanBytes = Buffer.from('fake-vulkanmod-jar-1.21.11')
    const fakeVulkanSha1 = createHash('sha1').update(fakeVulkanBytes).digest('hex').toLowerCase()

    await writeFile(join(modsDir, 'sodium-fabric-0.8.14+mc1.21.11.jar'), 'sodium')
    await writeFile(join(modsDir, 'iris-fabric-1.10.8+mc1.21.11.jar'), 'iris')
    await writeFile(join(modsDir, 'lithium-fabric-0.21.4+mc1.21.11.jar'), 'lithium')
    // Pre-existing user-disabled mod that Frost Launcher must NOT re-enable on OpenGL switch
    await writeFile(join(modsDir, 'dreamsmenu-fabric.jar.disabled'), 'dreams')

    const metaMap: Record<string, FabricModMetadata> = {
      'sodium-fabric-0.8.14+mc1.21.11.jar': { id: 'sodium', breaks: { vulkanmod: '*' } },
      'iris-fabric-1.10.8+mc1.21.11.jar': { id: 'iris', depends: { sodium: '*' } },
      'lithium-fabric-0.21.4+mc1.21.11.jar': { id: 'lithium' },
      'VulkanMod-0.6.8+1.21.11.jar': { id: 'vulkanmod', depends: { minecraft: '1.21.11' } },
    }
    const readFabricModMetadata = vi.fn(async (jarPath: string) => {
      const base = jarPath.split(/[\\/]/).pop()!.replace(/\.disabled$/, '')
      return metaMap[base]
    })
    const fetchFn = vi.fn(async (url: string) => {
      if (url.includes('api.modrinth.com')) {
        return new Response(JSON.stringify([{
          id: 'hWKRTXbQ',
          version_number: '0.6.8+1.21.11',
          game_versions: ['1.21.11'],
          files: [{
            filename: 'VulkanMod-0.6.8+1.21.11.jar',
            url: 'https://cdn.modrinth.com/data/JYQhtZtO/versions/hWKRTXbQ/VulkanMod-0.6.8%2B1.21.11.jar',
            primary: true,
            size: fakeVulkanBytes.length,
            hashes: { sha1: fakeVulkanSha1 },
          }],
        }]), { status: 200 })
      }
      return new Response(fakeVulkanBytes, { status: 200 })
    })

    const vulkanResult = await prepareGraphicsBackendForLaunch({
      backend: 'vulkan',
      gameDirectory: gameDir,
      appDataPath: appDataDir,
      minecraftVersion: '1.21.11',
      isFabric: true,
    }, { fetchFn, readFabricModMetadata })

    expect(vulkanResult.effectiveBackend).toBe('vulkan')
    expect(vulkanResult.vulkanModFile).toBe('VulkanMod-0.6.8+1.21.11.jar')
    expect(await pathExists(join(modsDir, 'VulkanMod-0.6.8+1.21.11.jar'))).toBe(true)
    expect(await pathExists(join(modsDir, 'sodium-fabric-0.8.14+mc1.21.11.jar.disabled'))).toBe(true)
    expect(await pathExists(join(modsDir, 'iris-fabric-1.10.8+mc1.21.11.jar.disabled'))).toBe(true)
    expect(await pathExists(join(modsDir, 'lithium-fabric-0.21.4+mc1.21.11.jar'))).toBe(true)
    expect(await pathExists(join(modsDir, 'dreamsmenu-fabric.jar.disabled'))).toBe(true)
    expect(await pathExists(join(appDataDir, 'cache', 'vulkanmod', 'hWKRTXbQ', 'VulkanMod-0.6.8+1.21.11.jar'))).toBe(true)

    const marker = JSON.parse(await readFile(join(gameDir, VULKAN_MARKER_FILE), 'utf-8'))
    expect(marker.disabledFiles).toEqual([
      'iris-fabric-1.10.8+mc1.21.11.jar',
      'sodium-fabric-0.8.14+mc1.21.11.jar',
    ])

    // Switching back to OpenGL restores only the launcher-disabled GL mods and disables VulkanMod.
    const openglResult = await prepareGraphicsBackendForLaunch({
      backend: 'opengl',
      gameDirectory: gameDir,
      appDataPath: appDataDir,
      minecraftVersion: '1.21.11',
      isFabric: true,
    }, { fetchFn, readFabricModMetadata })

    expect(openglResult.effectiveBackend).toBe('opengl')
    expect(openglResult.restoredForOpenGL).toEqual([
      'iris-fabric-1.10.8+mc1.21.11.jar',
      'sodium-fabric-0.8.14+mc1.21.11.jar',
    ])
    expect(await pathExists(join(modsDir, 'VulkanMod-0.6.8+1.21.11.jar.disabled'))).toBe(true)
    expect(await pathExists(join(modsDir, 'sodium-fabric-0.8.14+mc1.21.11.jar'))).toBe(true)
    expect(await pathExists(join(modsDir, 'iris-fabric-1.10.8+mc1.21.11.jar'))).toBe(true)
    expect(await pathExists(join(modsDir, 'dreamsmenu-fabric.jar.disabled'))).toBe(true)
    expect(await pathExists(join(gameDir, VULKAN_MARKER_FILE))).toBe(false)
  })

  test('falls back safely to OpenGL when instance does not use Fabric Loader or MC version is unsupported', async () => {
    const fetchFn = vi.fn(async () => new Response('[]', { status: 200 }))

    const nonFabric = await prepareGraphicsBackendForLaunch({
      backend: 'vulkan',
      gameDirectory: gameDir,
      appDataPath: appDataDir,
      minecraftVersion: '1.21.11',
      isFabric: false,
    }, { fetchFn, readFabricModMetadata: async () => undefined })

    expect(nonFabric.effectiveBackend).toBe('opengl')
    expect(fetchFn).not.toHaveBeenCalled()

    const unsupportedVersion = await prepareGraphicsBackendForLaunch({
      backend: 'vulkan',
      gameDirectory: gameDir,
      appDataPath: appDataDir,
      minecraftVersion: '26.4',
      isFabric: true,
    }, { fetchFn, readFabricModMetadata: async () => undefined })

    expect(unsupportedVersion.effectiveBackend).toBe('opengl')
    expect(fetchFn).toHaveBeenCalledTimes(1)
  })
})
