import { describe, expect, it } from 'vitest'
import {
  BUNDLED_UPDATE_NOTES,
  CURRENT_LAUNCHER_VERSION,
  compareSemverDesc,
  mergeReleaseNotes,
  normalizeVersion,
  parseGithubReleaseBody,
  resolveInstalledVersion,
} from './updateNotes'

describe('updateNotes helpers', () => {
  it('normalizes version tags and sorts descending by semantic version', () => {
    expect(normalizeVersion('v0.78.6')).toBe('0.78.6')
    const versions = ['0.75.0', '0.78.5', '0.78.10', '0.78.6', '0.78.4']
    expect([...versions].sort(compareSemverDesc)).toEqual([
      '0.78.10',
      '0.78.6',
      '0.78.5',
      '0.78.4',
      '0.75.0',
    ])
  })

  it('parses GitHub markdown release bodies while stripping compare boilerplate', () => {
    const items = parseGithubReleaseBody(
      [
        "## What's Changed",
        '- Added Update Notes page beside Minecraft Together',
        '- Fixed CGNAT relay timeout error in Firebase Tunnel',
        '- Redesigned sidebar badge UI styling',
        '**Full Changelog**: https://github.com/floorfrost/Frost-Lancher/compare/v0.78.5...v0.78.6',
      ].join('\n'),
      'Fallback Title',
    )

    expect(items).toEqual([
      { category: 'Multiplayer', text: 'Added Update Notes page beside Minecraft Together' },
      { category: 'Fix', text: 'Fixed CGNAT relay timeout error in Firebase Tunnel' },
      { category: 'UI', text: 'Redesigned sidebar badge UI styling' },
    ])
  })

  it('merges live GitHub releases onto bundled notes and places newer releases at the top', () => {
    const merged = mergeReleaseNotes(BUNDLED_UPDATE_NOTES, [
      {
        tag_name: 'v0.79.0',
        name: 'Frost Launcher v0.79.0',
        body: '- Added new live voice party chat support\n**Full Changelog**: https://github.com/floorfrost/Frost-Lancher/compare/v0.78.6...v0.79.0',
        published_at: '2026-12-20T10:00:00Z',
        html_url: 'https://github.com/floorfrost/Frost-Lancher/releases/tag/v0.79.0',
        draft: false,
        prerelease: false,
      },
      {
        tag_name: 'v0.78.5',
        name: 'Frost Launcher v0.78.5',
        body: '**Full Changelog**: https://github.com/floorfrost/Frost-Lancher/compare/v0.78.4...v0.78.5',
        published_at: '2026-12-15T04:33:51Z',
        html_url: 'https://github.com/floorfrost/Frost-Lancher/releases/tag/v0.78.5',
        draft: false,
        prerelease: false,
      },
      {
        tag_name: 'v0.78.99-draft',
        draft: true,
      },
    ])

    expect(merged[0].version).toBe('0.79.0')
    expect(merged[0].source).toBe('github')
    expect(merged[0].highlights[0].text).toBe('Added new live voice party chat support')

    const v785 = merged.find((r) => r.version === '0.78.5')
    expect(v785?.source).toBe('merged')
    expect(v785?.highlights.length).toBeGreaterThanOrEqual(4)
    expect(merged.some((r) => r.version.includes('99'))).toBe(false)
  })

  it('resolves packaged launcher versions directly while falling back cleanly for Electron dev versions', () => {
    expect(resolveInstalledVersion('0.78.6')).toBe('0.78.6')
    expect(resolveInstalledVersion('v0.78.5')).toBe('0.78.5')
    expect(resolveInstalledVersion('43.8.1')).toBe(CURRENT_LAUNCHER_VERSION)
    expect(resolveInstalledVersion(undefined)).toBe(CURRENT_LAUNCHER_VERSION)
  })
})
