import type { InstanceFile } from '@xmcl/instance'

export const FROST_CLIENT_REPO = 'floorfrost/Frost-Launcher-Client'
export const FROST_CLIENT_JAR_PREFIX = 'frostlauncherclient'
export const FROST_CLIENT_VERSION = '2.7.20'
export const FROST_CLIENT_RELEASE_TAG = `v${FROST_CLIENT_VERSION}`
export const FROST_CLIENT_MANIFEST_URL =
  `https://raw.githubusercontent.com/${FROST_CLIENT_REPO}/main/frost-client-manifest.json`

export const FROST_CLIENT_SUPPORTED_VERSIONS = [
  '26.4',
  '26.3',
  '26.2',
  '26.1',
  '1.21.11',
  '1.21.1',
  '1.8.9',
] as const

export type FrostClientMinecraftVersion = (typeof FROST_CLIENT_SUPPORTED_VERSIONS)[number]

export const DEFAULT_FROST_CLIENT_MC_VERSION: FrostClientMinecraftVersion = '26.4'

export interface FrostClientModAsset {
  fileName: string
  url: string
  sha1: string
  size?: number
}

export interface FrostClientVersionBundle {
  minecraft: FrostClientMinecraftVersion
  loader: 'fabric' | 'ornithe'
  fabricLoader: string
  requiredJavaMajor?: number
  mods: FrostClientModAsset[]
}

export interface FrostClientManifest {
  version: string
  repository: string
  tag: string
  bundles: Partial<Record<FrostClientMinecraftVersion, FrostClientVersionBundle>>
}

const FABRIC_LANGUAGE_KOTLIN_DEP: FrostClientModAsset = {
  fileName: 'fabric-language-kotlin-1.14.4+kotlin.2.5.0.jar',
  url: 'https://cdn.modrinth.com/data/Ha28R6CL/versions/5gm6MHc3/fabric-language-kotlin-1.14.4%2Bkotlin.2.5.0.jar',
  sha1: '0f6486d270a42d8004139b593fee2367756a3b2b',
  size: 8344584,
}

const PYLON_ORNITHE_DEP: FrostClientModAsset = {
  fileName: 'pylon-0.3.3.jar',
  url: 'https://cdn.modrinth.com/data/wx17t6U9/versions/lerMc8P6/pylon-0.3.3.jar',
  sha1: '0b6c531a101dd3429a706dd1165d9be4977ee51e',
  size: 15420046,
}

const OSL_ORNITHE_DEP: FrostClientModAsset = {
  fileName: 'ornithe-standard-libraries-0.28.0.jar',
  url: 'https://cdn.modrinth.com/data/EHGtwpJv/versions/k2srwhb5/ornithe-standard-libraries-0.28.0.jar',
  sha1: '48e4285a9fa654bf7f56c5884baa6bae5d66fa03',
  size: 6094543,
}

function githubClientModUrl(
  mcVersion: FrostClientMinecraftVersion,
  tag = FROST_CLIENT_RELEASE_TAG,
  clientVersion = FROST_CLIENT_VERSION,
): string {
  return `https://github.com/${FROST_CLIENT_REPO}/releases/download/${tag}/${FROST_CLIENT_JAR_PREFIX}-${clientVersion}%2B${mcVersion}.jar`
}

export const DEFAULT_FROST_CLIENT_MANIFEST: FrostClientManifest = {
  version: FROST_CLIENT_VERSION,
  repository: FROST_CLIENT_REPO,
  tag: FROST_CLIENT_RELEASE_TAG,
  bundles: {
    '26.4': {
      minecraft: '26.4',
      loader: 'fabric',
      fabricLoader: '0.20.1',
      mods: [
        {
          fileName: 'frostlauncherclient-2.7.20+26.4.jar',
          url: githubClientModUrl('26.4'),
          sha1: '88d809cd6951853c1d4186555a68ef9a3115320e',
          size: 92897040,
        },
        {
          fileName: 'OneConfig-26.4-fabric-1.12.1.jar',
          url: 'https://cdn.modrinth.com/data/AibBIVmj/versions/tkmhal4H/OneConfig-26.4-fabric-1.12.1.jar',
          sha1: 'a93599efe8ea70ae866a75449678ae661790792b',
          size: 15159070,
        },
        {
          fileName: 'polycompose-26.4-fabric-3.2.2.jar',
          url: 'https://cdn.modrinth.com/data/eHe8QhtD/versions/DQ985g0o/polycompose-26.4-fabric-3.2.2.jar',
          sha1: '0483c139f930aff6f413085aaaf7ae471fac56d2',
          size: 15947794,
        },
        FABRIC_LANGUAGE_KOTLIN_DEP,
        {
          fileName: 'fabric-api-0.169.2+26.4.jar',
          url: 'https://cdn.modrinth.com/data/P7dR8mSH/versions/6dNjdXKe/fabric-api-0.169.2%2B26.4.jar',
          sha1: '76cd786b058279e8a8d40d1947d6f0adca03e577',
          size: 1838438,
        },
      ],
    },
    '26.3': {
      minecraft: '26.3',
      loader: 'fabric',
      fabricLoader: '0.20.1',
      mods: [
        {
          fileName: 'frostlauncherclient-2.7.20+26.3.jar',
          url: githubClientModUrl('26.3'),
          sha1: '2d9d503770822ffc1071d175bf46ec6862c15640',
          size: 92967084,
        },
        {
          fileName: 'OneConfig-26.3-fabric-1.12.1.jar',
          url: 'https://cdn.modrinth.com/data/AibBIVmj/versions/y0mXP4fT/OneConfig-26.3-fabric-1.12.1.jar',
          sha1: 'ae410612be289dbb27be50f149e45353758d6281',
          size: 15114734,
        },
        {
          fileName: 'polycompose-26.3-fabric-3.2.2.jar',
          url: 'https://cdn.modrinth.com/data/eHe8QhtD/versions/zn5qkpFQ/polycompose-26.3-fabric-3.2.2.jar',
          sha1: '308ee5b0028b0255f70df7c8fda3af97391c948b',
          size: 15966719,
        },
        FABRIC_LANGUAGE_KOTLIN_DEP,
        {
          fileName: 'fabric-api-0.166.2+26.3.jar',
          url: 'https://cdn.modrinth.com/data/P7dR8mSH/versions/Zns5SSRA/fabric-api-0.166.2%2B26.3.jar',
          sha1: '65636253571429971f25f5619692e6c1a6362028',
          size: 1797523,
        },
      ],
    },
    '26.2': {
      minecraft: '26.2',
      loader: 'fabric',
      fabricLoader: '0.20.1',
      mods: [
        {
          fileName: 'frostlauncherclient-2.7.20+26.2.jar',
          url: githubClientModUrl('26.2'),
          sha1: 'ac101b20395ac308e59b1b2893bf588bd0bc7c0f',
          size: 92960551,
        },
        {
          fileName: 'OneConfig-26.2-fabric-1.12.1.jar',
          url: 'https://cdn.modrinth.com/data/AibBIVmj/versions/g8yErvzM/OneConfig-26.2-fabric-1.12.1.jar',
          sha1: 'efa00f5f8fd5c4981ae6e39eeb414dfcf341a644',
          size: 15226499,
        },
        {
          fileName: 'polycompose-26.2-fabric-3.2.2.jar',
          url: 'https://cdn.modrinth.com/data/eHe8QhtD/versions/9Y73ZzHw/polycompose-26.2-fabric-3.2.2.jar',
          sha1: '3d19ccf8d2103b9b758ff16a1b47e860cd3247ac',
          size: 15947916,
        },
        FABRIC_LANGUAGE_KOTLIN_DEP,
        {
          fileName: 'fabric-api-0.157.0+26.2.jar',
          url: 'https://cdn.modrinth.com/data/P7dR8mSH/versions/vmQp7ixA/fabric-api-0.157.0%2B26.2.jar',
          sha1: '0deb9d110def35ebcaf5f15a9e6c8b8e85685319',
          size: 2533297,
        },
      ],
    },
    '26.1': {
      minecraft: '26.1',
      loader: 'fabric',
      fabricLoader: '0.20.1',
      mods: [
        {
          fileName: 'frostlauncherclient-2.7.20+26.1.jar',
          url: githubClientModUrl('26.1'),
          sha1: 'fbb92b2f32642d727a38e2e43de229985d5a2504',
          size: 92949951,
        },
        {
          fileName: 'OneConfig-26.1-fabric-1.12.1.jar',
          url: 'https://cdn.modrinth.com/data/AibBIVmj/versions/JeLj6gAc/OneConfig-26.1-fabric-1.12.1.jar',
          sha1: '2fca73ff2f50f4b3d1888ccac281ad7c2dd86075',
          size: 15028431,
        },
        {
          fileName: 'polycompose-26.1-fabric-3.2.2.jar',
          url: 'https://cdn.modrinth.com/data/eHe8QhtD/versions/11MUV3r8/polycompose-26.1-fabric-3.2.2.jar',
          sha1: 'ffcc492f2ff79e6cf67169365ce981f518ef3a02',
          size: 15950483,
        },
        FABRIC_LANGUAGE_KOTLIN_DEP,
        {
          fileName: 'fabric-api-0.155.2+26.1.2.jar',
          url: 'https://cdn.modrinth.com/data/P7dR8mSH/versions/uLkEd5dr/fabric-api-0.155.2%2B26.1.2.jar',
          sha1: '5fe5204ccc96a17340570db66a5b4127b8176246',
          size: 2520724,
        },
      ],
    },
    '1.21.11': {
      minecraft: '1.21.11',
      loader: 'fabric',
      fabricLoader: '0.20.1',
      mods: [
        {
          fileName: 'frostlauncherclient-2.7.20+1.21.11.jar',
          url: githubClientModUrl('1.21.11'),
          sha1: '03526e5865d25d65b8708b261e6badb832248716',
          size: 93457926,
        },
        {
          fileName: 'OneConfig-1.21.11-fabric-1.12.1.jar',
          url: 'https://cdn.modrinth.com/data/AibBIVmj/versions/PMvxjaqv/OneConfig-1.21.11-fabric-1.12.1.jar',
          sha1: 'a776c930da6087ce19e4829e20c0e8a50cea2b5f',
          size: 15067066,
        },
        {
          fileName: 'polycompose-1.21.11-fabric-3.2.2.jar',
          url: 'https://cdn.modrinth.com/data/eHe8QhtD/versions/FGlzmysW/polycompose-1.21.11-fabric-3.2.2.jar',
          sha1: '2421b645556b1fc6c1562a3005a4987372a4b9d8',
          size: 15996778,
        },
        FABRIC_LANGUAGE_KOTLIN_DEP,
        {
          fileName: 'fabric-api-0.141.6+1.21.11.jar',
          url: 'https://cdn.modrinth.com/data/P7dR8mSH/versions/6qAuTtLR/fabric-api-0.141.6%2B1.21.11.jar',
          sha1: 'c98467cbbaf4d197377266795ae015f4130d65b6',
          size: 2426039,
        },
      ],
    },
    '1.21.1': {
      minecraft: '1.21.1',
      loader: 'fabric',
      fabricLoader: '0.20.1',
      mods: [
        {
          fileName: 'frostlauncherclient-2.7.20+1.21.1.jar',
          url: githubClientModUrl('1.21.1'),
          sha1: 'a547a825f927870f22b15a3ade18a895219300fd',
          size: 93406517,
        },
        {
          fileName: 'OneConfig-1.21.1-fabric-1.12.1.jar',
          url: 'https://cdn.modrinth.com/data/AibBIVmj/versions/scDE9LaM/OneConfig-1.21.1-fabric-1.12.1.jar',
          sha1: '044ccdd793380e6a87420eb7019ebd3ce5342cd5',
          size: 14882126,
        },
        {
          fileName: 'polycompose-1.21.1-fabric-3.2.2.jar',
          url: 'https://cdn.modrinth.com/data/eHe8QhtD/versions/Q99EK77C/polycompose-1.21.1-fabric-3.2.2.jar',
          sha1: '35325e495622d96e08160775afb091e71922221c',
          size: 15690091,
        },
        FABRIC_LANGUAGE_KOTLIN_DEP,
        {
          fileName: 'fabric-api-0.116.15+1.21.1.jar',
          url: 'https://cdn.modrinth.com/data/P7dR8mSH/versions/Nlt8gI9z/fabric-api-0.116.15%2B1.21.1.jar',
          sha1: 'd25c793833a90cc028c9a61bc4546cd578a70ce1',
          size: 2452718,
        },
      ],
    },
    '1.8.9': {
      minecraft: '1.8.9',
      loader: 'ornithe',
      fabricLoader: '0.20.1',
      requiredJavaMajor: 25,
      mods: [
        {
          fileName: 'frostlauncherclient-2.7.20+1.8.9.jar',
          url: githubClientModUrl('1.8.9'),
          sha1: 'd242e3413bfebf6bc042290b2372c9758b7d70eb',
          size: 93088283,
        },
        {
          fileName: 'OneConfig-1.8.9-ornithe-1.12.1.jar',
          url: 'https://cdn.modrinth.com/data/AibBIVmj/versions/pAOVQ9ZH/OneConfig-1.8.9-ornithe-1.12.1.jar',
          sha1: 'c38dde8715d1f8c0b28db833458643046d29ca61',
          size: 16764205,
        },
        {
          fileName: 'polycompose-1.8.9-ornithe-3.2.2.jar',
          url: 'https://cdn.modrinth.com/data/eHe8QhtD/versions/WeEosnI4/polycompose-1.8.9-ornithe-3.2.2.jar',
          sha1: '63d21ee224baae8897979373eb7fe1d02d71cf59',
          size: 18418551,
        },
        FABRIC_LANGUAGE_KOTLIN_DEP,
        OSL_ORNITHE_DEP,
        PYLON_ORNITHE_DEP,
      ],
    },
  },
}

const SUPPORTED_SET = new Set<string>(FROST_CLIENT_SUPPORTED_VERSIONS)

export function isFrostClientSupportedVersion(version: string): version is FrostClientMinecraftVersion {
  return SUPPORTED_SET.has(version)
}

export function matchFrostClientMcVersion(version: string): FrostClientMinecraftVersion | undefined {
  if (isFrostClientSupportedVersion(version)) return version
  if (version.startsWith('26.4.')) return '26.4'
  if (version.startsWith('26.1.')) return '26.1'
  return undefined
}

export function normalizeFrostClientMcVersion(version: string): FrostClientMinecraftVersion {
  return matchFrostClientMcVersion(version) ?? DEFAULT_FROST_CLIENT_MC_VERSION
}

export interface FrostClientInstalledModInfo {
  modId?: string
  fileName: string
  path: string
  version?: string
  hash?: string
  size?: number
  enabled?: boolean
}

export interface FrostClientUpdateInfo {
  instancePath: string
  instanceName: string
  minecraftVersion: FrostClientMinecraftVersion
  currentVersion: string
  targetVersion: string
  targetTag: string
  oldModFiles: FrostClientInstalledModInfo[]
  targetAsset: FrostClientModAsset
  missingDeps: FrostClientModAsset[]
}

function fileBaseName(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/')
  const idx = normalized.lastIndexOf('/')
  return idx >= 0 ? normalized.slice(idx + 1) : normalized
}

export function isInstalledFrostClientModFile(mod: Pick<FrostClientInstalledModInfo, 'modId' | 'fileName' | 'path'>): boolean {
  const name = mod.fileName || fileBaseName(mod.path)
  if (/^(?:frostlauncherclient|frostlancherclient|polyplus)-.+\.jar(\.disabled)?$/i.test(name)) return true
  return mod.modId === 'polyplus' || mod.modId === 'frostlauncherclient'
}

export function findFrostClientMainModAsset(bundle: FrostClientVersionBundle | undefined): FrostClientModAsset | undefined {
  if (!bundle) return undefined
  return bundle.mods.find((mod) => /^(?:frostlauncherclient|frostlancherclient|polyplus)-.+\.jar$/i.test(mod.fileName))
}

function modAssetPrefix(fileName: string): string {
  const clean = fileName.replace(/\.jar(\.disabled)?$/i, '')
  const plusIdx = clean.indexOf('-')
  return plusIdx > 0 ? clean.slice(0, plusIdx).toLowerCase() : clean.toLowerCase()
}

function extractInstalledFrostVersion(mod: FrostClientInstalledModInfo): string {
  const explicit = mod.version?.trim()
  if (explicit && explicit !== '?') {
    return explicit.replace(/\+.*$/, '')
  }
  const name = (mod.fileName || fileBaseName(mod.path)).replace(/\.jar(\.disabled)?$/i, '')
  const match = /^(?:frostlauncherclient|frostlancherclient|polyplus)-([^+]+)/i.exec(name)
  return match?.[1] || 'Installed'
}

function belongsToInstance(modPath: string, instancePath: string): boolean {
  if (!modPath || !instancePath) return true
  const normMod = modPath.replace(/\\/g, '/').toLowerCase()
  const normInst = instancePath.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
  if (!normInst || !normMod.includes('/')) return true
  return normMod.startsWith(`${normInst}/`)
}

export function computeFrostClientInstanceUpdate(params: {
  instancePath: string
  instanceName: string
  minecraftVersion: string
  installedMods: readonly FrostClientInstalledModInfo[]
  manifest: FrostClientManifest
}): FrostClientUpdateInfo | undefined {
  const mcVersion = matchFrostClientMcVersion(params.minecraftVersion)
  if (!mcVersion) return undefined

  const scopedMods = params.installedMods.filter((m) => belongsToInstance(m.path, params.instancePath))
  const clientMods = scopedMods.filter(isInstalledFrostClientModFile)
  if (clientMods.length === 0) return undefined

  const enabledClientMods = clientMods.filter((m) => m.enabled !== false)
  if (enabledClientMods.length === 0) return undefined

  const bundle = getFrostClientBundle(mcVersion, params.manifest)
  const targetAsset = findFrostClientMainModAsset(bundle)
  if (!bundle || !targetAsset) return undefined

  const remoteSha1 = targetAsset.sha1.trim().toLowerCase()
  if (clientMods.length === 1 && enabledClientMods.length === 1) {
    const installed = enabledClientMods[0]
    const installedName = installed.fileName || fileBaseName(installed.path)
    const fileNameMatches = installedName === targetAsset.fileName
    const installedSha1 = (installed.hash || '').trim().toLowerCase()
    const hashMatches = !remoteSha1 || !installedSha1 ? fileNameMatches : installedSha1 === remoteSha1
    if (fileNameMatches && hashMatches) {
      return undefined
    }
  }

  const installedPrefixes = new Set(scopedMods.map((m) => modAssetPrefix(m.fileName || fileBaseName(m.path))))
  const missingDeps = bundle.mods.filter((asset) => {
    if (asset.fileName === targetAsset.fileName) return false
    return !installedPrefixes.has(modAssetPrefix(asset.fileName))
  })

  return {
    instancePath: params.instancePath,
    instanceName: params.instanceName || `Minecraft ${mcVersion}`,
    minecraftVersion: mcVersion,
    currentVersion: extractInstalledFrostVersion(enabledClientMods[0]),
    targetVersion: params.manifest.version,
    targetTag: params.manifest.tag,
    oldModFiles: clientMods,
    targetAsset,
    missingDeps,
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value))
}

function isValidModAsset(value: unknown): value is FrostClientModAsset {
  return isRecord(value)
    && typeof value.fileName === 'string'
    && value.fileName.length > 0
    && !value.fileName.includes('/')
    && !value.fileName.includes('\\')
    && typeof value.url === 'string'
    && /^https:\/\//i.test(value.url)
    && typeof value.sha1 === 'string'
    && (value.size === undefined || typeof value.size === 'number')
}

/**
 * Parse and validate a remote `frost-client-manifest.json` payload.
 */
export function parseFrostClientManifest(raw: unknown): FrostClientManifest | undefined {
  if (!isRecord(raw) || typeof raw.version !== 'string' || !isRecord(raw.bundles)) {
    return undefined
  }
  const bundles: FrostClientManifest['bundles'] = {}
  for (const mc of FROST_CLIENT_SUPPORTED_VERSIONS) {
    const entry = raw.bundles[mc]
    if (!isRecord(entry)) continue
    if (typeof entry.fabricLoader !== 'string' || !entry.fabricLoader) continue
    if (entry.loader !== 'fabric' && entry.loader !== 'ornithe') continue
    if (!Array.isArray(entry.mods) || entry.mods.length === 0 || !entry.mods.every(isValidModAsset)) {
      continue
    }
    bundles[mc] = {
      minecraft: mc,
      loader: entry.loader,
      fabricLoader: entry.fabricLoader,
      ...(typeof entry.requiredJavaMajor === 'number' ? { requiredJavaMajor: entry.requiredJavaMajor } : {}),
      mods: entry.mods.map((mod) => ({ ...mod })),
    }
  }
  if (Object.keys(bundles).length === 0) return undefined
  return {
    version: raw.version,
    repository: typeof raw.repository === 'string' ? raw.repository : FROST_CLIENT_REPO,
    tag: typeof raw.tag === 'string' ? raw.tag : FROST_CLIENT_RELEASE_TAG,
    bundles,
  }
}

const MANIFEST_CACHE_TTL_MS = 2 * 60 * 1000
let cachedManifest: FrostClientManifest | undefined
let cachedManifestAt = 0

export function resetFrostClientManifestCache() {
  cachedManifest = undefined
  cachedManifestAt = 0
}

/**
 * Fetch `frost-client-manifest.json` from the GitHub repository, falling back
 * cleanly to the bundled GitHub Release manifest when offline or unreleased.
 */
export async function fetchFrostClientManifest(
  fetchImpl: typeof fetch | undefined = typeof fetch === 'function' ? fetch : undefined,
  timeoutMs = 5000,
  options?: { forceRefresh?: boolean },
): Promise<FrostClientManifest> {
  const fresh = cachedManifest && Date.now() - cachedManifestAt < MANIFEST_CACHE_TTL_MS
  if (!options?.forceRefresh && fresh && cachedManifest) return cachedManifest
  if (!fetchImpl) return DEFAULT_FROST_CLIENT_MANIFEST

  const controller = typeof AbortController === 'function' ? new AbortController() : undefined
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : undefined
  try {
    const response = await fetchImpl(FROST_CLIENT_MANIFEST_URL, {
      signal: controller?.signal,
      cache: 'no-store',
    })
    if (!response.ok) return DEFAULT_FROST_CLIENT_MANIFEST
    const json = await response.json()
    const parsed = parseFrostClientManifest(json)
    if (parsed) {
      cachedManifest = {
        ...DEFAULT_FROST_CLIENT_MANIFEST,
        ...parsed,
        bundles: {
          ...DEFAULT_FROST_CLIENT_MANIFEST.bundles,
          ...parsed.bundles,
        },
      }
      cachedManifestAt = Date.now()
      return cachedManifest
    }
  } catch {
    // Fall back to the bundled GitHub release manifest when GitHub raw is unreachable.
  } finally {
    if (timer) clearTimeout(timer)
  }
  return DEFAULT_FROST_CLIENT_MANIFEST
}

export function getFrostClientBundle(
  mcVersion: string,
  manifest: FrostClientManifest = DEFAULT_FROST_CLIENT_MANIFEST,
): FrostClientVersionBundle | undefined {
  if (!isFrostClientSupportedVersion(mcVersion)) return undefined
  return manifest.bundles[mcVersion] ?? DEFAULT_FROST_CLIENT_MANIFEST.bundles[mcVersion]
}

function parseNumericSemver(version: string): number[] {
  return version.split('.').map((part) => Number.parseInt(part, 10) || 0)
}

function isFabricLoaderAtLeast(version: string, minVersion = '0.19.5'): boolean {
  const actual = parseNumericSemver(version)
  const min = parseNumericSemver(minVersion)
  const len = Math.max(actual.length, min.length)
  for (let i = 0; i < len; i++) {
    const a = actual[i] ?? 0
    const b = min[i] ?? 0
    if (a !== b) return a > b
  }
  return true
}

export function getRecommendedFrostFabricLoader(
  mcVersion: string,
  manifest: FrostClientManifest = DEFAULT_FROST_CLIENT_MANIFEST,
  availableLoaders?: Array<{ version: string; stable?: boolean }>,
): string {
  const bundle = getFrostClientBundle(mcVersion, manifest)
  const fallback = bundle?.fabricLoader ?? '0.20.1'
  if (bundle?.loader === 'ornithe' || !availableLoaders?.length) {
    return fallback
  }
  const compatible = availableLoaders.find(
    (l) => l.stable !== false && isFabricLoaderAtLeast(l.version, '0.19.5'),
  ) ?? availableLoaders.find((l) => isFabricLoaderAtLeast(l.version, '0.19.5'))
  return compatible?.version ?? fallback
}

/**
 * Convert a Frost Client bundle into `InstanceFile` entries placed under `mods/`.
 */
export function resolveFrostClientBundleFiles(
  mcVersion: string,
  manifest: FrostClientManifest = DEFAULT_FROST_CLIENT_MANIFEST,
): InstanceFile[] {
  const bundle = getFrostClientBundle(mcVersion, manifest)
  if (!bundle) return []
  return bundle.mods.map((mod): InstanceFile => {
    const hashes: Record<string, string> = mod.sha1 ? { sha1: mod.sha1 } : {}
    return {
      path: `mods/${mod.fileName}`,
      hashes,
      downloads: [mod.url],
      ...(typeof mod.size === 'number' ? { size: mod.size } : {}),
    }
  })
}
