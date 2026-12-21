import type {
  HorizonModIndex,
  HorizonModKind,
  HorizonRegistryProject,
  HorizonRegistryVersion,
} from '@xmcl/runtime-api'

export type HorizonKindFilter = 'mod' | 'native-mod' | 'shader' | 'resourcepack' | 'datapack' | 'all'
export type HorizonSortMode = 'popular' | 'name'

export interface HorizonKindBadgeMeta {
  key: 'content' | 'native' | 'shader' | 'resourcepack' | 'datapack'
  color: string
  icon: string
}

const KIND_BADGE_META: Record<HorizonModKind, HorizonKindBadgeMeta> = {
  mod: { key: 'content', color: 'cyan', icon: 'extension' },
  'native-mod': { key: 'native', color: 'amber', icon: 'memory' },
  shader: { key: 'shader', color: 'deep-purple', icon: 'auto_awesome' },
  shaderpack: { key: 'shader', color: 'deep-purple', icon: 'auto_awesome' },
  resourcepack: { key: 'resourcepack', color: 'teal', icon: 'palette' },
  datapack: { key: 'datapack', color: 'light-blue', icon: 'data_object' },
}

/**
 * Normalize `shaderpack` and `shader` into a unified `shader` filter bucket.
 */
export function normalizeHorizonKind(kind: HorizonModKind): Exclude<HorizonKindFilter, 'all'> {
  return kind === 'shaderpack' ? 'shader' : kind
}

/**
 * Match a registry project kind against the active filter tab.
 */
export function matchesHorizonKindFilter(kind: HorizonModKind, filter: HorizonKindFilter): boolean {
  if (filter === 'all') return true
  return normalizeHorizonKind(kind) === filter
}

/**
 * Return badge styling metadata for any Horizon project kind.
 */
export function getHorizonKindBadgeMeta(kind: HorizonModKind): HorizonKindBadgeMeta {
  return KIND_BADGE_META[kind] ?? KIND_BADGE_META.mod
}

/**
 * Compute per-tab project counts in a single pass.
 */
export function countHorizonProjectsByKind(
  projects: readonly HorizonRegistryProject[],
): Record<HorizonKindFilter, number> {
  const counts: Record<HorizonKindFilter, number> = {
    mod: 0,
    'native-mod': 0,
    shader: 0,
    resourcepack: 0,
    datapack: 0,
    all: projects.length,
  }
  for (const project of projects) {
    counts[normalizeHorizonKind(project.kind)] += 1
  }
  return counts
}

/**
 * Check whether a Horizon mod version targeting `game` is compatible with `targetMinecraft`.
 */
export function isCompatibleHorizonGameVersion(game: string, targetMinecraft: string): boolean {
  if (!targetMinecraft || game === targetMinecraft) return true
  if (targetMinecraft === '26.4.1' && (game === '26.4' || game === '26.3')) return true
  return false
}

/**
 * Pick the newest compatible version for a project, falling back to the first listed version.
 */
export function selectBestHorizonVersion(
  project: HorizonRegistryProject,
  targetMinecraft: string,
): HorizonRegistryVersion | undefined {
  const versions = project.versions ?? []
  return versions.find((v) => isCompatibleHorizonGameVersion(v.game, targetMinecraft)) ?? versions[0]
}

/**
 * Check whether the selected best version for a project has been revoked in the registry index.
 */
export function isHorizonProjectRevoked(
  project: HorizonRegistryProject,
  index: Pick<HorizonModIndex, 'revoked'> | undefined,
  targetMinecraft: string,
): boolean {
  if (!index?.revoked?.length) return false
  const ver = selectBestHorizonVersion(project, targetMinecraft)
  return index.revoked.some(
    (r) => r.id === project.id && (!r.sha256 || r.sha256 === ver?.file.sha256),
  )
}

/**
 * Filter and sort Horizon registry projects by kind, search query, and sort mode.
 */
export function filterAndSortHorizonProjects(
  projects: readonly HorizonRegistryProject[],
  options: {
    kind: HorizonKindFilter
    query: string
    sort: HorizonSortMode
  },
): HorizonRegistryProject[] {
  const q = options.query.trim().toLowerCase()
  const filtered = projects.filter((p) => {
    if (!matchesHorizonKindFilter(p.kind, options.kind)) return false
    if (!q) return true
    return (
      (p.name ?? '').toLowerCase().includes(q) ||
      (p.id ?? '').toLowerCase().includes(q) ||
      (p.summary ?? '').toLowerCase().includes(q) ||
      (p.authors ?? []).some((author) => author.toLowerCase().includes(q)) ||
      (p.tags ?? []).some((tag) => tag.toLowerCase().includes(q)) ||
      (p.categories ?? []).some((cat) => cat.toLowerCase().includes(q))
    )
  })

  return [...filtered].sort((a, b) => {
    if (options.sort === 'name') {
      const nameDiff = a.name.localeCompare(b.name)
      return nameDiff !== 0 ? nameDiff : (b.downloads ?? 0) - (a.downloads ?? 0)
    }
    const dlDiff = (b.downloads ?? 0) - (a.downloads ?? 0)
    if (dlDiff !== 0) return dlDiff
    const starDiff = (b.stars ?? 0) - (a.stars ?? 0)
    if (starDiff !== 0) return starDiff
    return a.name.localeCompare(b.name)
  })
}

/**
 * Format download count concisely for compact list rows.
 */
export function formatHorizonDownloads(downloads?: number): string {
  if (!downloads || downloads <= 0) return ''
  if (downloads >= 1_000_000) return `${(downloads / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (downloads >= 1_000) return `${(downloads / 1_000).toFixed(1).replace(/\.0$/, '')}k`
  return String(downloads)
}
