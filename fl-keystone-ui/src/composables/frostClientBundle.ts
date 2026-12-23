import type { InstanceFile } from '@xmcl/instance'

export const FROST_CLIENT_REPO = 'floorfrost/Frost-Launcher-Client'
export const FROST_CLIENT_RELEASE_TAG = 'v2.7.12'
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

function githubClientModUrl(mcVersion: FrostClientMinecraftVersion, tag = FROST_CLIENT_RELEASE_TAG): string {
  return `https://github.com/${FROST_CLIENT_REPO}/releases/download/${tag}/polyplus-2.7.12%2B${mcVersion}.jar`
}

export const DEFAULT_FROST_CLIENT_MANIFEST: FrostClientManifest = {
  version: '2.7.12',
  repository: FROST_CLIENT_REPO,
  tag: FROST_CLIENT_RELEASE_TAG,
  bundles: {
    '26.4': {
      minecraft: '26.4',
      loader: 'fabric',
      fabricLoader: '0.20.1',
      mods: [
        {
          fileName: 'polyplus-2.7.12+26.4.jar',
          url: githubClientModUrl('26.4'),
          sha1: 'cf960636dc7b8348f2e6bed8f23ea57c1400165',
          size: 93129014,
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
          fileName: 'polyplus-2.7.12+26.3.jar',
          url: githubClientModUrl('26.3'),
          sha1: '4b9b28b83ab8bde396c1313caefe690428de34a3',
          size: 93199004,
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
          fileName: 'polyplus-2.7.12+26.2.jar',
          url: githubClientModUrl('26.2'),
          sha1: '0167689cf328d59ed649208d37648fe829713c81',
          size: 93192246,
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
          fileName: 'polyplus-2.7.12+26.1.jar',
          url: githubClientModUrl('26.1'),
          sha1: '8a9a592edcac1c26c696dff0aea9fb00b5085797',
          size: 93181662,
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
          fileName: 'polyplus-2.7.12+1.21.11.jar',
          url: githubClientModUrl('1.21.11'),
          sha1: '473c260459529639677fece0c7b59384b2d6af0d',
          size: 93689330,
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
          fileName: 'polyplus-2.7.12+1.21.1.jar',
          url: githubClientModUrl('1.21.1'),
          sha1: '9ca89d473e032ae7799d55f02b25d0b272a031ba',
          size: 93637918,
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
          fileName: 'polyplus-2.7.12+1.8.9.jar',
          url: githubClientModUrl('1.8.9'),
          sha1: '272950284c024c59f2cc7ae9c53a1a33b5d76030',
          size: 93318316,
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

export function normalizeFrostClientMcVersion(version: string): FrostClientMinecraftVersion {
  if (isFrostClientSupportedVersion(version)) return version
  if (version.startsWith('26.4')) return '26.4'
  if (version.startsWith('26.1')) return '26.1'
  return DEFAULT_FROST_CLIENT_MC_VERSION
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

let cachedManifest: FrostClientManifest | undefined

export function resetFrostClientManifestCache() {
  cachedManifest = undefined
}

/**
 * Fetch `frost-client-manifest.json` from the GitHub repository, falling back
 * cleanly to the bundled GitHub Release manifest when offline or unreleased.
 */
export async function fetchFrostClientManifest(
  fetchImpl: typeof fetch | undefined = typeof fetch === 'function' ? fetch : undefined,
  timeoutMs = 5000,
): Promise<FrostClientManifest> {
  if (cachedManifest) return cachedManifest
  if (!fetchImpl) return DEFAULT_FROST_CLIENT_MANIFEST

  const controller = typeof AbortController === 'function' ? new AbortController() : undefined
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : undefined
  try {
    const response = await fetchImpl(FROST_CLIENT_MANIFEST_URL, {
      signal: controller?.signal,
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
