import { beforeEach, describe, expect, test, vi } from 'vitest'
import {
  DEFAULT_FROST_CLIENT_MANIFEST,
  FROST_CLIENT_MANIFEST_URL,
  FROST_CLIENT_SUPPORTED_VERSIONS,
  fetchFrostClientManifest,
  getRecommendedFrostFabricLoader,
  isFrostClientSupportedVersion,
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
      expect(files[0].path).toBe(`mods/polyplus-2.7.12+${ver}.jar`)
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
    expect(names).toContain('mods/polyplus-2.7.12+1.8.9.jar')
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
})
