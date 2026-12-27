import { beforeEach, describe, expect, test, vi } from 'vitest'
import {
  DEFAULT_FROST_CLIENT_MANIFEST,
  FROST_CLIENT_MANIFEST_URL,
  FROST_CLIENT_SUPPORTED_VERSIONS,
  FROST_CLIENT_VERSION,
  computeFrostClientInstanceUpdate,
  fetchFrostClientManifest,
  getRecommendedFrostFabricLoader,
  isFrostClientSupportedVersion,
  matchFrostClientMcVersion,
  normalizeFrostClientMcVersion,
  parseFrostClientManifest,
  resetFrostClientManifestCache,
  resolveFrostClientBundleFiles,
} from './frostClientBundle'

describe('frostClientBundle', () => {
  beforeEach(() => {
    resetFrostClientManifestCache()
  })

  test('supports all seven Frost Client Minecraft versions', () => {
    expect([...FROST_CLIENT_SUPPORTED_VERSIONS]).toEqual([
      '26.4',
      '26.3',
      '26.2',
      '26.1',
      '1.21.11',
      '1.21.1',
      '1.8.9',
    ])
    for (const ver of FROST_CLIENT_SUPPORTED_VERSIONS) {
      expect(isFrostClientSupportedVersion(ver)).toBe(true)
      const files = resolveFrostClientBundleFiles(ver)
      expect(files.length).toBeGreaterThanOrEqual(5)
      expect(files[0].path).toBe(`mods/frostlauncherclient-${FROST_CLIENT_VERSION}+${ver}.jar`)
      expect(files[0].downloads?.[0]).toContain('https://github.com/floorfrost/Frost-Launcher-Client/releases/download/')
    }
    expect(isFrostClientSupportedVersion('1.20.1')).toBe(false)
  })

  test('normalizes patch aliases and unsupported versions', () => {
    expect(normalizeFrostClientMcVersion('26.4.1')).toBe('26.4')
    expect(normalizeFrostClientMcVersion('26.1.2')).toBe('26.1')
    expect(normalizeFrostClientMcVersion('1.8.9')).toBe('1.8.9')
    expect(normalizeFrostClientMcVersion('1.20.1')).toBe('26.4')
  })

  test('resolves Ornithe dependencies for 1.8.9', () => {
    const files = resolveFrostClientBundleFiles('1.8.9')
    const names = files.map((f) => f.path)
    expect(names).toContain(`mods/frostlauncherclient-${FROST_CLIENT_VERSION}+1.8.9.jar`)
    expect(names).toContain('mods/OneConfig-1.8.9-ornithe-1.12.1.jar')
    expect(names).toContain('mods/polycompose-1.8.9-ornithe-3.2.2.jar')
    expect(names).toContain('mods/ornithe-standard-libraries-0.28.0.jar')
    expect(names).toContain('mods/pylon-0.3.3.jar')
  })

  test('enforces minimum Fabric Loader version >= 0.19.5 and Ornithe pinned loader', () => {
    expect(getRecommendedFrostFabricLoader('1.8.9', DEFAULT_FROST_CLIENT_MANIFEST, [
      { version: '0.21.0', stable: true },
    ])).toBe('0.20.1')

    expect(getRecommendedFrostFabricLoader('26.3', DEFAULT_FROST_CLIENT_MANIFEST, [
      { version: '0.16.10', stable: true },
    ])).toBe('0.20.1')

    expect(getRecommendedFrostFabricLoader('26.3', DEFAULT_FROST_CLIENT_MANIFEST, [
      { version: '0.20.5', stable: true },
      { version: '0.20.1', stable: true },
    ])).toBe('0.20.5')
  })

  test('fetches remote GitHub manifest cleanly and rejects invalid paths', async () => {
    const validRemote = {
      version: '2.7.12',
      repository: 'floorfrost/Frost-Launcher-Client',
      tag: 'v2.7.12',
      bundles: {
        '26.3': {
          minecraft: '26.3',
          loader: 'fabric',
          fabricLoader: '0.20.2',
          mods: [
            {
              fileName: 'polyplus-2.7.12+26.3.jar',
              url: 'https://github.com/floorfrost/Frost-Launcher-Client/releases/download/v2.7.12/polyplus-2.7.12+26.3.jar',
              sha1: 'abc123',
              size: 123,
            },
          ],
        },
      },
    }

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => validRemote,
    }) as unknown as typeof fetch

    const manifest = await fetchFrostClientManifest(fetchMock)
    expect(fetchMock).toHaveBeenCalledWith(FROST_CLIENT_MANIFEST_URL, expect.any(Object))
    expect(manifest.bundles['26.3']?.fabricLoader).toBe('0.20.2')
    // Non-overridden versions still come from defaults
    expect(manifest.bundles['1.8.9']?.loader).toBe('ornithe')

    // Reject path-traversal mod file names or insecure http URLs
    expect(parseFrostClientManifest({
      version: '2.7.12',
      bundles: {
        '26.3': {
          minecraft: '26.3',
          loader: 'fabric',
          fabricLoader: '0.20.1',
          mods: [{ fileName: '../evil.jar', url: 'https://example.com/a.jar', sha1: '' }],
        },
      },
    })).toBeUndefined()
  })

  test('falls back to bundled GitHub Release manifest when fetch fails', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch
    const manifest = await fetchFrostClientManifest(fetchMock)
    expect(manifest).toBe(DEFAULT_FROST_CLIENT_MANIFEST)
  })

  test('detects outdated Frost Client jar on selected instance and skips up-to-date or non-Frost instances', () => {
    expect(matchFrostClientMcVersion('1.21.11')).toBe('1.21.11')
    expect(matchFrostClientMcVersion('26.4.1')).toBe('26.4')
    expect(matchFrostClientMcVersion('1.20.1')).toBeUndefined()

    const manifest = {
      version: '2.7.13',
      repository: 'floorfrost/Frost-Launcher-Client',
      tag: 'v2.7.13',
      bundles: {
        '1.21.11': {
          minecraft: '1.21.11' as const,
          loader: 'fabric' as const,
          fabricLoader: '0.20.1',
          mods: [
            {
              fileName: 'polyplus-2.7.13+1.21.11.jar',
              url: 'https://github.com/floorfrost/Frost-Launcher-Client/releases/download/v2.7.13/polyplus-2.7.13%2B1.21.11.jar',
              sha1: 'newsha123',
              size: 94000000,
            },
            {
              fileName: 'OneConfig-1.21.11-fabric-1.12.1.jar',
              url: 'https://example.com/OneConfig.jar',
              sha1: 'ocsha',
              size: 1000,
            },
          ],
        },
      },
    }

    const outdated = computeFrostClientInstanceUpdate({
      instancePath: 'C:/instances/Frost 1.21.11',
      instanceName: 'Frost 1.21.11',
      minecraftVersion: '1.21.11',
      installedMods: [
        {
          modId: 'polyplus',
          fileName: 'polyplus-2.7.12+1.21.11.jar',
          path: 'C:/instances/Frost 1.21.11/mods/polyplus-2.7.12+1.21.11.jar',
          version: '2.7.12+1.21.11',
          hash: 'oldsha999',
          size: 93661832,
          enabled: true,
        },
        {
          modId: 'oneconfigv1',
          fileName: 'OneConfig-1.21.11-fabric-1.12.1.jar',
          path: 'C:/instances/Frost 1.21.11/mods/OneConfig-1.21.11-fabric-1.12.1.jar',
          enabled: true,
        },
      ],
      manifest,
    })

    expect(outdated).toBeDefined()
    expect(outdated?.currentVersion).toBe('2.7.12')
    expect(outdated?.targetVersion).toBe('2.7.13')
    expect(outdated?.oldModFiles).toHaveLength(1)
    expect(outdated?.targetAsset.fileName).toBe('polyplus-2.7.13+1.21.11.jar')
    expect(outdated?.missingDeps).toEqual([])

    // Up to date when filename and hash match
    expect(computeFrostClientInstanceUpdate({
      instancePath: 'C:/instances/Frost 1.21.11',
      instanceName: 'Frost 1.21.11',
      minecraftVersion: '1.21.11',
      installedMods: [
        {
          modId: 'polyplus',
          fileName: 'polyplus-2.7.13+1.21.11.jar',
          path: 'C:/instances/Frost 1.21.11/mods/polyplus-2.7.13+1.21.11.jar',
          version: '2.7.13+1.21.11',
          hash: 'NEWSHA123',
          enabled: true,
        },
      ],
      manifest,
    })).toBeUndefined()

    // Ignored when instance does not contain Frost Client
    expect(computeFrostClientInstanceUpdate({
      instancePath: 'C:/instances/Vanilla',
      instanceName: 'Vanilla',
      minecraftVersion: '1.21.11',
      installedMods: [
        {
          modId: 'sodium',
          fileName: 'sodium-fabric.jar',
          path: 'C:/instances/Vanilla/mods/sodium-fabric.jar',
          enabled: true,
        },
      ],
      manifest,
    })).toBeUndefined()

    // Seamlessly upgrades legacy polyplus-*.jar to renamed frostlauncherclient-*.jar
    const renamedManifest = {
      version: '2.7.18',
      repository: 'floorfrost/Frost-Launcher-Client',
      tag: 'v2.7.18',
      bundles: {
        '26.4': {
          minecraft: '26.4' as const,
          loader: 'fabric' as const,
          fabricLoader: '0.20.1',
          mods: [
            {
              fileName: 'frostlauncherclient-2.7.18+26.4.jar',
              url: 'https://github.com/floorfrost/Frost-Launcher-Client/releases/download/v2.7.18/frostlauncherclient-2.7.18%2B26.4.jar',
              sha1: 'newsha2718',
              size: 93000000,
            },
          ],
        },
      },
    }
    const renamedUpgrade = computeFrostClientInstanceUpdate({
      instancePath: 'C:/instances/Frost 26.4',
      instanceName: 'Frost 26.4',
      minecraftVersion: '26.4',
      installedMods: [
        {
          modId: 'polyplus',
          fileName: 'polyplus-2.7.17+26.4.jar',
          path: 'C:/instances/Frost 26.4/mods/polyplus-2.7.17+26.4.jar',
          version: '2.7.17+26.4',
          hash: 'oldsha2717',
          size: 92889679,
          enabled: true,
        },
      ],
      manifest: renamedManifest,
    })
    expect(renamedUpgrade?.currentVersion).toBe('2.7.17')
    expect(renamedUpgrade?.targetVersion).toBe('2.7.18')
    expect(renamedUpgrade?.oldModFiles[0]?.fileName).toBe('polyplus-2.7.17+26.4.jar')
    expect(renamedUpgrade?.targetAsset.fileName).toBe('frostlauncherclient-2.7.18+26.4.jar')
  })
})
