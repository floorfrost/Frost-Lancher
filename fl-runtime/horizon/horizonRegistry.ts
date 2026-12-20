import type {
  HorizonModIndex,
  HorizonModKind,
  HorizonRegistryProject,
  HorizonRegistryVersion,
  HorizonRelease,
} from '@xmcl/runtime-api'
import { parse as parseToml } from 'smol-toml'

export const HORIZON_RELEASES_API = 'https://api.github.com/repos/horizon-rust/horizon/releases?per_page=30'
export const HORIZON_MOD_INDEX_URL = 'https://horizon-rust.github.io/horizon-mods/index.json'
export const MAX_HORIZON_MOD_BYTES = 64 * 1024 * 1024

export interface GitHubReleaseAssetLike {
  name: string
  browser_download_url: string
  size: number
}

export interface GitHubReleaseLike {
  tag_name: string
  name?: string | null
  published_at?: string | null
  prerelease?: boolean
  draft?: boolean
  assets?: GitHubReleaseAssetLike[]
}

export interface ParsedHorizonModManifest {
  id: string
  name: string
  version: string
  kind: 'content' | 'wasm' | 'native' | 'unknown'
}

/**
 * Resolve the official Horizon engine release archive name for the current platform/arch.
 * Matches `docs/api/launch-guide.md` and `launcher/src/backend/release_assets.rs`.
 */
export function getHorizonPlatformAsset(platform: NodeJS.Platform, arch: string): string | undefined {
  if (platform === 'win32') {
    if (arch === 'x64') return 'horizon-windows-x64.zip'
    if (arch === 'arm64') return 'horizon-windows-arm64.zip'
  } else if (platform === 'linux') {
    if (arch === 'x64') return 'horizon-linux-x86_64.tar.gz'
  } else if (platform === 'darwin') {
    if (arch === 'arm64') return 'horizon-macos-arm64.zip'
    if (arch === 'x64') return 'horizon-macos-x64.zip'
  }
  return undefined
}

/**
 * Parse a `SHA256SUMS` text file into a lowercase map of filename -> sha256 hex.
 */
export function parseSha256Sums(content: string): Record<string, string> {
  const result: Record<string, string> = {}
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue
    const match = line.match(/^([0-9a-fA-F]{64})\s+\*?(.+)$/)
    if (!match) continue
    const hash = match[1].toLowerCase()
    const file = match[2].trim().replace(/^\.\//, '')
    result[file] = hash
  }
  return result
}

/**
 * Extract Horizon game builds from GitHub release entries, keeping `nightly` first.
 */
export function parseHorizonReleases(
  rawReleases: GitHubReleaseLike[],
  assetName: string,
): HorizonRelease[] {
  const releases: HorizonRelease[] = []
  for (const r of rawReleases) {
    if (r.draft) continue
    const asset = r.assets?.find((a) => a.name === assetName)
    if (!asset) continue
    const sums = r.assets?.find((a) => a.name === 'SHA256SUMS')
    releases.push({
      tag: r.tag_name,
      name: r.name || r.tag_name,
      publishedAt: r.published_at || '',
      prerelease: Boolean(r.prerelease),
      assetName: asset.name,
      assetUrl: asset.browser_download_url,
      assetSize: asset.size,
      sha256SumsUrl: sums?.browser_download_url,
    })
  }
  releases.sort((a, b) => {
    if (a.tag === 'nightly' && b.tag !== 'nightly') return -1
    if (b.tag === 'nightly' && a.tag !== 'nightly') return 1
    return b.publishedAt.localeCompare(a.publishedAt)
  })
  return releases
}

/**
 * Parse `horizon-mods.txt` lines (`mod.<id>:true` / `mod.<id>:false`) into a map.
 */
export function parseHorizonModsTxt(content: string): Record<string, boolean> {
  const map: Record<string, boolean> = {}
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const match = line.match(/^mod\.([a-z0-9_]+)\s*:\s*(true|false)$/i)
    if (match) {
      map[match[1]] = match[2].toLowerCase() === 'true'
    }
  }
  return map
}

/**
 * Update or append `mod.<id>:<true|false>` in `horizon-mods.txt` while preserving unrelated lines.
 */
export function setHorizonModEnabledInTxt(
  content: string,
  modId: string,
  enabled: boolean,
): string {
  const targetKey = `mod.${modId}`
  const lines = content ? content.split(/\r?\n/) : []
  let replaced = false
  const updated: string[] = []
  for (const line of lines) {
    const trimmed = line.trim()
    if (trimmed.startsWith(`${targetKey}:`)) {
      if (!replaced) {
        updated.push(`${targetKey}:${enabled ? 'true' : 'false'}`)
        replaced = true
      }
      continue
    }
    if (trimmed.length > 0 || updated.length > 0) {
      updated.push(line)
    }
  }
  if (!replaced) {
    updated.push(`${targetKey}:${enabled ? 'true' : 'false'}`)
  }
  return updated.filter((line, idx) => idx < updated.length - 1 || line.trim().length > 0).join('\n') + '\n'
}

/**
 * Remove `mod.<id>:*` from `horizon-mods.txt`.
 */
export function removeHorizonModFromTxt(content: string, modId: string): string {
  const targetKey = `mod.${modId}:`
  const lines = content
    .split(/\r?\n/)
    .filter((line) => !line.trim().startsWith(targetKey))
    .filter((line) => line.trim().length > 0)
  return lines.length > 0 ? `${lines.join('\n')}\n` : ''
}

/**
 * Parse a `horizon-mod.toml` manifest inside a `.hmod` archive.
 */
export function parseHorizonModManifestToml(tomlText: string): ParsedHorizonModManifest | undefined {
  try {
    const parsed = parseToml(tomlText) as Record<string, unknown>
    const id = typeof parsed.id === 'string' ? parsed.id : ''
    if (!id) return undefined
    const name = typeof parsed.name === 'string' && parsed.name ? parsed.name : id
    const version = typeof parsed.version === 'string' ? parsed.version : ''
    const kind: ParsedHorizonModManifest['kind'] = parsed.native
      ? 'native'
      : parsed.wasm
        ? 'wasm'
        : 'content'
    return { id, name, version, kind }
  } catch {
    return undefined
  }
}

/**
 * Check if a Horizon mod version targeting `modGame` works on `targetGame`.
 * Mirrors Horizon's `PREVIOUS_GAMES` policy (`26.4` and `26.3` work on `26.4.1`).
 */
export function isCompatibleHorizonModVersion(modGame: string, targetGame: string): boolean {
  if (!targetGame) return true
  if (modGame === targetGame) return true
  if (targetGame === '26.4.1' && (modGame === '26.4' || modGame === '26.3')) return true
  return false
}

/**
 * Validate a Horizon registry file download before writing to disk (`docs/api/content.md`).
 */
export function validateModRegistryFile(
  project: HorizonRegistryProject,
  version: HorizonRegistryVersion,
  index?: Pick<HorizonModIndex, 'revoked'>,
): string | undefined {
  const file = version.file
  const revoked = index?.revoked.find(
    (entry) => entry.id === project.id && (!entry.sha256 || entry.sha256 === file.sha256),
  )
  if (revoked) {
    return `Revoked by Horizon registry: ${revoked.reason}`
  }

  let parsedUrl: URL
  try {
    parsedUrl = new URL(file.url)
  } catch {
    return `Invalid download URL: ${file.url}`
  }
  if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'github.com') {
    return `Untrusted Horizon mod host: ${parsedUrl.hostname}`
  }
  const releaseAssetPattern = /^\/[^/]+\/[^/]+\/releases\/download\/[^/]+\/.+$/
  if (!releaseAssetPattern.test(parsedUrl.pathname)) {
    return `Unsupported GitHub release asset path: ${parsedUrl.pathname}`
  }

  if (!Number.isFinite(file.size) || file.size <= 0 || file.size > MAX_HORIZON_MOD_BYTES) {
    return `Invalid mod file size (${file.size} bytes; max ${MAX_HORIZON_MOD_BYTES})`
  }
  if (!/^[0-9a-f]{64}$/i.test(file.sha256)) {
    return 'Invalid SHA-256 checksum in registry entry'
  }
  return undefined
}

/**
 * Return the relative instance sub-directory where a Horizon registry package belongs.
 */
export function getHorizonContentSubdir(kind: HorizonModKind): string {
  switch (kind) {
    case 'mod':
    case 'native-mod':
      return 'horizon-mods'
    case 'shader':
    case 'shaderpack':
      return 'shaderpacks'
    case 'resourcepack':
      return 'resourcepacks'
    case 'datapack':
      return 'datapacks'
  }
}

/**
 * Sanitize a Horizon release tag or asset name to a safe single directory segment.
 */
export function sanitizeHorizonSegment(value: string): string {
  return value.replace(/[^0-9A-Za-z._@-]/g, '_')
}

/**
 * Resolve the relative directory inside an extracted archive that contains both
 * Horizon runtime binaries (`horizon-client` and `horizon-prepare`). Official release
 * archives typically wrap files in a top-level folder such as `horizon-windows-x64/`.
 */
export function resolveHorizonPackageRoot(
  extractedFiles: string[],
  clientBinary: string,
  prepareBinary: string,
): string | undefined {
  const normalized = extractedFiles
    .map((entry) => entry.replace(/\\/g, '/').replace(/^\.\//, '').replace(/^\/+/, ''))
    .filter(Boolean)
  const fileSet = new Set(normalized)

  const candidates: string[] = []
  for (const relPath of normalized) {
    if (relPath === clientBinary) {
      if (fileSet.has(prepareBinary)) return ''
      continue
    }
    const suffix = `/${clientBinary}`
    if (relPath.endsWith(suffix)) {
      const dir = relPath.slice(0, -suffix.length)
      if (fileSet.has(`${dir}/${prepareBinary}`)) {
        candidates.push(dir)
      }
    }
  }

  candidates.sort((a, b) => {
    const depthDiff = a.split('/').length - b.split('/').length
    return depthDiff !== 0 ? depthDiff : a.localeCompare(b)
  })
  return candidates[0]
}
