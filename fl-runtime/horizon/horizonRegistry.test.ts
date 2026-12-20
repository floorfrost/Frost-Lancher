import { describe, expect, it } from 'vitest'
import {
  getHorizonContentSubdir,
  getHorizonPlatformAsset,
  isCompatibleHorizonModVersion,
  parseHorizonModManifestToml,
  parseHorizonModsTxt,
  parseHorizonReleases,
  parseSha256Sums,
  removeHorizonModFromTxt,
  resolveHorizonPackageRoot,
  setHorizonModEnabledInTxt,
  validateModRegistryFile,
} from './horizonRegistry'

describe('horizonRegistry helpers', () => {
  it('maps supported platforms to Horizon release archive names', () => {
    expect(getHorizonPlatformAsset('win32', 'x64')).toBe('horizon-windows-x64.zip')
    expect(getHorizonPlatformAsset('win32', 'arm64')).toBe('horizon-windows-arm64.zip')
    expect(getHorizonPlatformAsset('linux', 'x64')).toBe('horizon-linux-x86_64.tar.gz')
    expect(getHorizonPlatformAsset('darwin', 'arm64')).toBe('horizon-macos-arm64.zip')
    expect(getHorizonPlatformAsset('darwin', 'x64')).toBe('horizon-macos-x64.zip')
    expect(getHorizonPlatformAsset('freebsd', 'x64')).toBeUndefined()
  })

  it('parses SHA256SUMS lines cleanly', () => {
    const hash = 'a'.repeat(64)
    const parsed = parseSha256Sums(`${hash}  ./horizon-windows-x64.zip\n`)
    expect(parsed['horizon-windows-x64.zip']).toBe(hash)
  })

  it('orders nightly release before dated builds', () => {
    const releases = parseHorizonReleases([
      {
        tag_name: 'nightly-2026-12-19',
        published_at: '2026-12-19T00:00:00Z',
        prerelease: true,
        assets: [{ name: 'horizon-windows-x64.zip', browser_download_url: 'https://github.com/a/b.zip', size: 100 }],
      },
      {
        tag_name: 'nightly',
        published_at: '2026-12-18T00:00:00Z',
        prerelease: true,
        assets: [{ name: 'horizon-windows-x64.zip', browser_download_url: 'https://github.com/a/n.zip', size: 100 }],
      },
    ], 'horizon-windows-x64.zip')
    expect(releases.map((r) => r.tag)).toEqual(['nightly', 'nightly-2026-12-19'])
  })

  it('parses, updates, and removes entries in horizon-mods.txt', () => {
    const initial = 'mod.zoom:true\nmod.atlas:false\n'
    expect(parseHorizonModsTxt(initial)).toEqual({ zoom: true, atlas: false })

    const toggled = setHorizonModEnabledInTxt(initial, 'atlas', true)
    expect(parseHorizonModsTxt(toggled)).toEqual({ zoom: true, atlas: true })

    const added = setHorizonModEnabledInTxt(toggled, 'coords_hud', true)
    expect(parseHorizonModsTxt(added)).toEqual({ zoom: true, atlas: true, coords_hud: true })

    const removed = removeHorizonModFromTxt(added, 'atlas')
    expect(parseHorizonModsTxt(removed)).toEqual({ zoom: true, coords_hud: true })
  })

  it('detects content, wasm, and native kinds from horizon-mod.toml', () => {
    expect(parseHorizonModManifestToml('id = "coords"\nname = "Coords"\nversion = "1.0.0"\n')).toEqual({
      id: 'coords',
      name: 'Coords',
      version: '1.0.0',
      kind: 'content',
    })
    expect(parseHorizonModManifestToml('id = "wmod"\n[wasm]\nsdk = "abc"\n')).toMatchObject({
      id: 'wmod',
      kind: 'wasm',
    })
    expect(parseHorizonModManifestToml('id = "nmod"\n[native]\nhorizon = "abc"\n')).toMatchObject({
      id: 'nmod',
      kind: 'native',
    })
  })

  it('validates registry downloads and revocations', () => {
    const project = {
      id: 'coords_hud',
      kind: 'mod' as const,
      name: 'Coordinates HUD',
      summary: 'One line',
      description: 'Desc',
      authors: ['Horizon'],
      license: 'MIT',
      source: 'https://github.com/horizon-rust/horizon-mods',
      icon: 'https://horizon-rust.github.io/horizon-mods/icons/coords_hud.png',
      categories: ['utility'],
      tags: ['hud'],
      versions: [],
    }
    const validVersion = {
      version: '0.1.0',
      published: '2026-12-18',
      changelog: '',
      api: '0.2',
      side: 'client',
      capabilities: ['registries'],
      game: '26.4.1',
      file: {
        name: 'coords_hud-0.1.0.hmod',
        url: 'https://github.com/horizon-rust/horizon-mods/releases/download/coords_hud-0.1.0/coords_hud-0.1.0.hmod',
        size: 1024,
        sha256: 'b'.repeat(64),
      },
    }
    expect(validateModRegistryFile(project, validVersion)).toBeUndefined()
    expect(validateModRegistryFile(project, validVersion, {
      revoked: [{ id: 'coords_hud', sha256: 'b'.repeat(64), reason: 'Malicious', date: '2026-12-19' }],
    })).toContain('Revoked')
    expect(validateModRegistryFile(project, {
      ...validVersion,
      file: { ...validVersion.file, url: 'https://evil.example/mod.hmod' },
    })).toContain('Untrusted')
  })

  it('applies Horizon compatibility and content directory rules', () => {
    expect(isCompatibleHorizonModVersion('26.3', '26.4.1')).toBe(true)
    expect(isCompatibleHorizonModVersion('26.4', '26.4.1')).toBe(true)
    expect(isCompatibleHorizonModVersion('26.2', '26.4.1')).toBe(false)
    expect(getHorizonContentSubdir('mod')).toBe('horizon-mods')
    expect(getHorizonContentSubdir('native-mod')).toBe('horizon-mods')
    expect(getHorizonContentSubdir('shader')).toBe('shaderpacks')
    expect(getHorizonContentSubdir('resourcepack')).toBe('resourcepacks')
    expect(getHorizonContentSubdir('datapack')).toBe('datapacks')
  })

  it('finds Horizon binaries at archive root or inside a release subfolder', () => {
    expect(
      resolveHorizonPackageRoot(
        ['horizon-client.exe', 'horizon-prepare.exe', 'exporters/a.class'],
        'horizon-client.exe',
        'horizon-prepare.exe',
      ),
    ).toBe('')

    expect(
      resolveHorizonPackageRoot(
        [
          'horizon-windows-x64/PLAY.txt',
          'horizon-windows-x64/horizon-client.exe',
          'horizon-windows-x64/horizon-prepare.exe',
          'horizon-windows-x64/dxcompiler.dll',
        ],
        'horizon-client.exe',
        'horizon-prepare.exe',
      ),
    ).toBe('horizon-windows-x64')

    expect(
      resolveHorizonPackageRoot(
        ['horizon-windows-x64/horizon-client.exe'],
        'horizon-client.exe',
        'horizon-prepare.exe',
      ),
    ).toBeUndefined()
  })
})
