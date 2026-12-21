import type { HorizonRegistryProject } from '@xmcl/runtime-api'
import { describe, expect, it } from 'vitest'
import {
  countHorizonProjectsByKind,
  filterAndSortHorizonProjects,
  formatHorizonDownloads,
  getHorizonKindBadgeMeta,
  isHorizonProjectRevoked,
  matchesHorizonKindFilter,
  selectBestHorizonVersion,
} from './horizonRegistry'

function makeProject(overrides: Partial<HorizonRegistryProject>): HorizonRegistryProject {
  return {
    id: 'sample',
    kind: 'mod',
    name: 'Sample',
    summary: 'Sample summary',
    description: 'Sample description',
    authors: ['Horizon'],
    license: 'MIT',
    source: 'https://github.com/horizon-rust/horizon-mods',
    icon: '',
    downloads: 100,
    stars: 0,
    categories: ['utility'],
    tags: ['hud'],
    versions: [
      {
        version: '0.1.0',
        published: '2026-12-18',
        changelog: '',
        api: '0.2',
        side: 'client',
        capabilities: [],
        game: '26.4.1',
        file: {
          name: 'sample.hmod',
          url: 'https://github.com/horizon-rust/horizon-mods/releases/download/v0.1.0/sample.hmod',
          size: 1024,
          sha256: 'a'.repeat(64),
        },
      },
    ],
    ...overrides,
  }
}

describe('horizonRegistry UI helpers', () => {
  it('groups shader and shaderpack together under the shader filter', () => {
    expect(matchesHorizonKindFilter('shader', 'shader')).toBe(true)
    expect(matchesHorizonKindFilter('shaderpack', 'shader')).toBe(true)
    expect(matchesHorizonKindFilter('mod', 'shader')).toBe(false)
    expect(matchesHorizonKindFilter('shaderpack', 'all')).toBe(true)

    expect(getHorizonKindBadgeMeta('shaderpack')).toEqual(getHorizonKindBadgeMeta('shader'))
  })

  it('counts projects across all filter tabs in one pass', () => {
    const projects = [
      makeProject({ id: 'a', kind: 'mod' }),
      makeProject({ id: 'b', kind: 'native-mod' }),
      makeProject({ id: 'c', kind: 'shader' }),
      makeProject({ id: 'd', kind: 'shaderpack' }),
      makeProject({ id: 'e', kind: 'resourcepack' }),
      makeProject({ id: 'f', kind: 'datapack' }),
    ]
    expect(countHorizonProjectsByKind(projects)).toEqual({
      mod: 1,
      'native-mod': 1,
      shader: 2,
      resourcepack: 1,
      datapack: 1,
      all: 6,
    })
  })

  it('filters by query across name, author, summary, and tags, and sorts by popularity or name', () => {
    const projects = [
      makeProject({ id: 'zoom', kind: 'mod', name: 'Zoom', downloads: 5000, authors: ['Alice'] }),
      makeProject({ id: 'atlas', kind: 'mod', name: 'Atlas', downloads: 9000, tags: ['minimap'] }),
      makeProject({ id: 'rusty', kind: 'native-mod', name: 'Rusty', downloads: 12000 }),
    ]

    expect(
      filterAndSortHorizonProjects(projects, { kind: 'mod', query: '', sort: 'popular' }).map((p) => p.id),
    ).toEqual(['atlas', 'zoom'])

    expect(
      filterAndSortHorizonProjects(projects, { kind: 'mod', query: '', sort: 'name' }).map((p) => p.id),
    ).toEqual(['atlas', 'zoom'])

    expect(
      filterAndSortHorizonProjects(projects, { kind: 'all', query: 'alice', sort: 'popular' }).map((p) => p.id),
    ).toEqual(['zoom'])

    expect(
      filterAndSortHorizonProjects(projects, { kind: 'all', query: 'minimap', sort: 'popular' }).map((p) => p.id),
    ).toEqual(['atlas'])

    const incomplete = [
      makeProject({
        id: 'notags',
        name: 'No Tags Mod',
        tags: undefined as unknown as string[],
        categories: undefined as unknown as string[],
        authors: undefined as unknown as string[],
      }),
    ]
    expect(
      filterAndSortHorizonProjects(incomplete, { kind: 'all', query: 'tags', sort: 'popular' }).map((p) => p.id),
    ).toEqual(['notags'])
  })

  it('picks compatible versions and detects revocations', () => {
    const proj = makeProject({
      id: 'coords',
      versions: [
        {
          version: '0.2.0',
          published: '2026-12-20',
          changelog: '',
          api: '0.2',
          side: 'client',
          capabilities: [],
          game: '26.5',
          file: { name: 'c2.hmod', url: 'https://github.com/a/b/releases/download/2/c2.hmod', size: 100, sha256: 'b'.repeat(64) },
        },
        {
          version: '0.1.0',
          published: '2026-12-18',
          changelog: '',
          api: '0.2',
          side: 'client',
          capabilities: [],
          game: '26.4',
          file: { name: 'c1.hmod', url: 'https://github.com/a/b/releases/download/1/c1.hmod', size: 100, sha256: 'c'.repeat(64) },
        },
      ],
    })

    expect(selectBestHorizonVersion(proj, '26.4.1')?.version).toBe('0.1.0')
    expect(isHorizonProjectRevoked(proj, { revoked: [{ id: 'coords', sha256: 'c'.repeat(64), reason: 'bad', date: '2026-12-20' }] }, '26.4.1')).toBe(true)
    expect(isHorizonProjectRevoked(proj, { revoked: [{ id: 'coords', sha256: 'b'.repeat(64), reason: 'bad', date: '2026-12-20' }] }, '26.4.1')).toBe(false)
  })

  it('formats download counts concisely', () => {
    expect(formatHorizonDownloads(0)).toBe('')
    expect(formatHorizonDownloads(420)).toBe('420')
    expect(formatHorizonDownloads(1559)).toBe('1.6k')
    expect(formatHorizonDownloads(2000)).toBe('2k')
    expect(formatHorizonDownloads(1_250_000)).toBe('1.3M')
  })
})
