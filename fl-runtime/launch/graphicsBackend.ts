import { open, readAllEntries, readEntryBuffered } from '@xmcl/unzip'
import { LaunchException } from '@xmcl/runtime-api'
import { createHash } from 'crypto'
import { copyFile, ensureDir, pathExists, readdir, readFile, remove, rename, stat, writeFile } from 'fs-extra'
import { basename, join } from 'path'

export type GraphicsBackend = 'opengl' | 'vulkan'

export const VULKAN_MARKER_FILE = '.frost-vulkan-disabled-mods.json'
const VULKAN_DISABLED_SUFFIX = '.disabled'
const MODRINTH_VULKANMOD_VERSIONS_URL = 'https://api.modrinth.com/v2/project/JYQhtZtO/version'

/**
 * Fabric mod IDs known to conflict with VulkanMod at Mixin bootstrap or
 * OpenGL render passes (GL renderers, incompatible map/shader pipelines, etc.).
 */
const VULKAN_INCOMPATIBLE_MOD_IDS = new Set([
  'sodium',
  'sodium-extra',
  'iris',
  'oculus',
  'indium',
  'nvidium',
  'reeses-sodium-options',
  'sodium-options-api',
  'immediatelyfast',
  'optifabric',
  'canvas',
  'embeddium',
  'distanthorizons',
  'voxy',
  'bobby',
  'exordium',
  'methane',
  'potatoptimize',
  'threatengl',
  'xaerominimap',
  'xaeroworldmap',
  'xaeroplus',
  'xaerolib',
  'voxelmap',
  'voxelmap-updated',
  'flashback',
  'replaymod',
  'axiom',
  'fabricshot',
  'flow',
  'iceberg',
  'modernui',
  'motionblur',
  'physicsmod',
  'waterframes',
  'watermedia',
  'enhancedblockentities',
  'betterclouds',
  'cubes-without-borders',
  'dark-loading-screen',
  'remove-reloading-screen',
  'rrls',
  'skinshuffle',
  'satin',
  'wakes',
  'blur',
  'betterblur',
  'accessories',
  'cpm',
  'customizableplayermodels',
])

const KNOWN_VULKAN_INCOMPATIBLE_FILENAME_PATTERN =
  /^(?:sodium|sodium-extra|iris|oculus|indium|nvidium|reeses[-_]sodium[-_]options|immediatelyfast|optifabric|canvas|embeddium|xaerominimap|xaeroworldmap|xaeroplus|xaerolib|voxelmap|flashback|replaymod|axiom)(?:[-_+.]|$)/i

export interface VulkanModAsset {
  versionId: string
  versionNumber: string
  fileName: string
  url: string
  sha1: string
  size?: number
  gameVersions: string[]
}

/**
 * Verified Modrinth Fabric metadata fallback so offline or rate-limited
 * switches on common versions can still locate cached VulkanMod files.
 */
export const VULKANMOD_FALLBACK_ASSETS: VulkanModAsset[] = [
  {
    versionId: 'CEmnv55N',
    versionNumber: '0.6.8+26.1.2',
    fileName: 'VulkanMod-0.6.8+26.1.2.jar',
    url: 'https://cdn.modrinth.com/data/JYQhtZtO/versions/CEmnv55N/VulkanMod-0.6.8%2B26.1.2.jar',
    sha1: 'bb4908a9e8874234f36e977b6a1dc79b3d338a6e',
    size: 23479909,
    gameVersions: ['26.1', '26.1.1', '26.1.2'],
  },
  {
    versionId: 'hWKRTXbQ',
    versionNumber: '0.6.8+1.21.11',
    fileName: 'VulkanMod-0.6.8+1.21.11.jar',
    url: 'https://cdn.modrinth.com/data/JYQhtZtO/versions/hWKRTXbQ/VulkanMod-0.6.8%2B1.21.11.jar',
    sha1: 'f273dc13efe240532a36ee55fc2e3d88b642a76d',
    size: 20160952,
    gameVersions: ['1.21.11'],
  },
  {
    versionId: '2eqroDKD',
    versionNumber: '0.6.7+1.21.1',
    fileName: 'VulkanMod-0.6.7+1.21.1.jar',
    url: 'https://cdn.modrinth.com/data/JYQhtZtO/versions/2eqroDKD/VulkanMod-0.6.7%2B1.21.1.jar',
    sha1: 'c395ce86667e0f8201ead23b5a12cb91a0b5b215',
    size: 19892599,
    gameVersions: ['1.21', '1.21.1'],
  },
]

export interface FabricModMetadata {
  id?: string
  version?: string
  depends?: Record<string, unknown>
  breaks?: Record<string, unknown>
  conflicts?: Record<string, unknown>
  custom?: Record<string, unknown>
  embeddedModIds?: string[]
  embeddedBreaksVulkan?: boolean
  embeddedConflictsVulkan?: boolean
  declaresIncompatibleRenderTypeMixin?: boolean
}

export interface ScannedModFile {
  fileName: string
  activeName: string
  fullPath: string
  disabled: boolean
  meta?: FabricModMetadata
}

export interface GraphicsBackendDependencies {
  fetchFn?: (input: string, init?: { headers?: Record<string, string> }) => Promise<{
    ok: boolean
    status: number
    statusText: string
    json(): Promise<unknown>
    arrayBuffer(): Promise<ArrayBuffer>
  }>
  readFabricModMetadata?: (jarPath: string) => Promise<FabricModMetadata | undefined>
  logger?: { log(msg: string): void; warn(msg: string): void }
}

export interface PrepareGraphicsBackendInput {
  backend: GraphicsBackend
  gameDirectory: string
  appDataPath: string
  minecraftVersion: string
  isFabric: boolean
}

export interface PrepareGraphicsBackendResult {
  effectiveBackend: GraphicsBackend
  disabledForVulkan: string[]
  restoredForOpenGL: string[]
  vulkanModFile?: string
}

function hasIncompatibleRenderTypeMixin(mixinJsonText: string): boolean {
  // XaeroLib and similar mods inject into RenderType.draw (`class_1921::method_60895`),
  // which VulkanMod overwrites in `RenderTypeM`. Match exact mixin entry `"MixinRenderType"`.
  return /["'.]MixinRenderType"/.test(mixinJsonText)
}

async function inspectFabricZipMetadata(zip: Awaited<ReturnType<typeof open>>, includeNestedJars: boolean): Promise<FabricModMetadata | undefined> {
  const entries = await readAllEntries(zip)
  const fabricEntry = entries.find((e) => e.fileName === 'fabric.mod.json')
  if (!fabricEntry) return undefined

  const buf = await readEntryBuffered(zip, fabricEntry)
  const parsed = JSON.parse(buf.toString('utf-8')) as FabricModMetadata
  if (!parsed || typeof parsed !== 'object') return undefined

  let declaresIncompatibleRenderTypeMixin = false
  for (const entry of entries) {
    if (entry.fileName.endsWith('.json') && entry.fileName.includes('mixin') && entry.uncompressedSize <= 512 * 1024) {
      try {
        const txt = (await readEntryBuffered(zip, entry)).toString('utf-8')
        if (hasIncompatibleRenderTypeMixin(txt)) {
          declaresIncompatibleRenderTypeMixin = true
        }
      } catch {
        // ignore unreadable mixin json
      }
    }
  }

  const embeddedModIds: string[] = []
  let embeddedBreaksVulkan = false
  let embeddedConflictsVulkan = false

  if (includeNestedJars) {
    for (const entry of entries) {
      if (!/^META-INF\/jars\/[^/]+\.jar$/i.test(entry.fileName)) continue
      if (entry.uncompressedSize > 4 * 1024 * 1024) continue
      let innerZip: Awaited<ReturnType<typeof open>> | undefined
      try {
        const jarBuf = await readEntryBuffered(zip, entry)
        innerZip = await open(jarBuf)
        const innerMeta = await inspectFabricZipMetadata(innerZip, false)
        if (innerMeta?.id) embeddedModIds.push(innerMeta.id)
        if (innerMeta?.breaks && 'vulkanmod' in innerMeta.breaks) embeddedBreaksVulkan = true
        if (innerMeta?.conflicts && 'vulkanmod' in innerMeta.conflicts) embeddedConflictsVulkan = true
        if (innerMeta?.declaresIncompatibleRenderTypeMixin) declaresIncompatibleRenderTypeMixin = true
      } catch {
        // ignore non-Fabric / native JIJ jars
      } finally {
        if (innerZip) {
          try {
            await Promise.resolve((innerZip as { close?: () => unknown }).close?.())
          } catch {
            // ignore close errors
          }
        }
      }
    }
  }

  return {
    ...parsed,
    ...(embeddedModIds.length > 0 ? { embeddedModIds } : {}),
    ...(embeddedBreaksVulkan ? { embeddedBreaksVulkan: true } : {}),
    ...(embeddedConflictsVulkan ? { embeddedConflictsVulkan: true } : {}),
    ...(declaresIncompatibleRenderTypeMixin ? { declaresIncompatibleRenderTypeMixin: true } : {}),
  }
}

export async function defaultReadFabricModMetadata(jarPath: string): Promise<FabricModMetadata | undefined> {
  const zip = await open(jarPath).catch(() => undefined)
  if (!zip) return undefined
  try {
    return await inspectFabricZipMetadata(zip, true)
  } catch {
    return undefined
  } finally {
    // Closing the zip handle before rename() prevents Windows EPERM/EBUSY lock errors.
    try {
      await Promise.resolve((zip as { close?: () => unknown }).close?.())
    } catch {
      // ignore close errors
    }
  }
}

function isModJarEntry(name: string): { disabled: boolean; activeName: string } | undefined {
  if (name.endsWith(`.jar${VULKAN_DISABLED_SUFFIX}`)) {
    return {
      disabled: true,
      activeName: name.slice(0, -VULKAN_DISABLED_SUFFIX.length),
    }
  }
  if (name.endsWith('.jar')) {
    return {
      disabled: false,
      activeName: name,
    }
  }
  return undefined
}

async function scanModsDirectory(
  modsDir: string,
  readMeta: (jarPath: string) => Promise<FabricModMetadata | undefined>,
): Promise<ScannedModFile[]> {
  if (!(await pathExists(modsDir))) return []
  const names = await readdir(modsDir)
  const scanned: ScannedModFile[] = []
  for (const name of names) {
    const parsed = isModJarEntry(name)
    if (!parsed) continue
    const fullPath = join(modsDir, name)
    const fstat = await stat(fullPath).catch(() => undefined)
    if (!fstat?.isFile()) continue
    const meta = await readMeta(fullPath)
    scanned.push({
      fileName: name,
      activeName: parsed.activeName,
      fullPath,
      disabled: parsed.disabled,
      meta,
    })
  }
  return scanned
}

function isVulkanModEntry(mod: ScannedModFile): boolean {
  if (mod.meta?.id === 'vulkanmod') return true
  return mod.activeName.toLowerCase().includes('vulkanmod')
}

function matchesMinecraftDep(dep: unknown, minecraftVersion: string): boolean {
  if (!dep) return true
  const rawList = Array.isArray(dep) ? dep : [dep]
  return rawList.some((item) => {
    if (typeof item !== 'string') return false
    const trimmed = item.trim()
    if (!trimmed || trimmed === '*') return true
    if (trimmed === minecraftVersion || trimmed.includes(minecraftVersion)) return true
    const eqMatch = /^=?(\d+\.\d+(?:\.\d+)?)$/.exec(trimmed)
    if (eqMatch) return eqMatch[1] === minecraftVersion
    return true
  })
}

function isCompatibleVulkanMod(mod: ScannedModFile, minecraftVersion: string): boolean {
  if (!isVulkanModEntry(mod)) return false
  if (mod.meta?.depends?.minecraft) {
    return matchesMinecraftDep(mod.meta.depends.minecraft, minecraftVersion)
  }
  const lower = mod.activeName.toLowerCase()
  return lower.includes(`+${minecraftVersion.toLowerCase()}`) || lower.includes(`_${minecraftVersion.toLowerCase()}-`) || lower.includes(`-${minecraftVersion.toLowerCase()}`)
}

/**
 * Computes which active mods in `mods/` cannot run alongside VulkanMod,
 * including mods that declare `breaks`/`conflicts` on `vulkanmod` or
 * depend transitively on Sodium/Iris/other disabled GL renderer mods.
 */
export function selectIncompatibleModsForVulkan(scanned: ScannedModFile[]): ScannedModFile[] {
  const activeMods = scanned.filter((m) => !m.disabled && !isVulkanModEntry(m))
  const incompatibleActiveNames = new Set<string>()
  const incompatibleModIds = new Set<string>(VULKAN_INCOMPATIBLE_MOD_IDS)

  for (const mod of activeMods) {
    const id = mod.meta?.id
    const breaksVulkan = Boolean((mod.meta?.breaks && 'vulkanmod' in mod.meta.breaks) || mod.meta?.embeddedBreaksVulkan)
    const conflictsVulkan = Boolean((mod.meta?.conflicts && 'vulkanmod' in mod.meta.conflicts) || mod.meta?.embeddedConflictsVulkan)
    const embeddedIncompatible = Boolean(mod.meta?.embeddedModIds?.some((eid) => incompatibleModIds.has(eid)))
    const declaresRenderTypeMixin = Boolean(mod.meta?.declaresIncompatibleRenderTypeMixin)
    const providesGlRenderer = mod.meta?.custom?.['fabric-renderer-api-v1:contains_renderer'] === true
    const filenameMatches = KNOWN_VULKAN_INCOMPATIBLE_FILENAME_PATTERN.test(mod.activeName)

    if (
      (id && incompatibleModIds.has(id)) ||
      breaksVulkan ||
      conflictsVulkan ||
      embeddedIncompatible ||
      declaresRenderTypeMixin ||
      providesGlRenderer ||
      (!id && filenameMatches)
    ) {
      incompatibleActiveNames.add(mod.activeName)
      if (id) incompatibleModIds.add(id)
    }
  }

  // Fixed-point pass: any mod whose hard `depends` requires an incompatible GL mod
  // (e.g. an addon requiring `sodium` or `iris`) must also be disabled so Fabric
  // does not abort with a missing dependency error.
  let changed = true
  while (changed) {
    changed = false
    for (const mod of activeMods) {
      if (incompatibleActiveNames.has(mod.activeName)) continue
      const deps = mod.meta?.depends ? Object.keys(mod.meta.depends) : []
      if (deps.some((dep) => incompatibleModIds.has(dep))) {
        incompatibleActiveNames.add(mod.activeName)
        if (mod.meta?.id) incompatibleModIds.add(mod.meta.id)
        changed = true
      }
    }
  }

  return activeMods.filter((m) => incompatibleActiveNames.has(m.activeName))
}

function sanitizeRecordedFilenames(raw: unknown): string[] {
  if (!raw || typeof raw !== 'object') return []
  const list = (raw as { disabledFiles?: unknown }).disabledFiles
  if (!Array.isArray(list)) return []
  return list.filter((item): item is string => {
    if (typeof item !== 'string' || !item.endsWith('.jar')) return false
    return basename(item) === item && !item.includes('..')
  })
}

async function readMarkerFile(markerPath: string): Promise<string[]> {
  if (!(await pathExists(markerPath))) return []
  try {
    const raw = JSON.parse(await readFile(markerPath, 'utf-8'))
    return sanitizeRecordedFilenames(raw)
  } catch {
    return []
  }
}

async function writeMarkerFile(markerPath: string, files: string[]): Promise<void> {
  const unique = [...new Set(files)].sort()
  if (unique.length === 0) {
    await remove(markerPath).catch(() => {})
    return
  }
  await writeFile(markerPath, JSON.stringify({ version: 1, disabledFiles: unique }, null, 2))
}

async function restoreOpenGLState(
  modsDir: string,
  markerPath: string,
  readMeta: (jarPath: string) => Promise<FabricModMetadata | undefined>,
  logger?: GraphicsBackendDependencies['logger'],
): Promise<string[]> {
  const hasMarker = await pathExists(markerPath)
  const dirExists = await pathExists(modsDir)
  if (!dirExists) {
    if (hasMarker) await remove(markerPath).catch(() => {})
    return []
  }

  const names = await readdir(modsDir)
  const hasActiveVulkanCandidate = names.some((n) => n.endsWith('.jar') && n.toLowerCase().includes('vulkanmod'))
  // Fast path: untouched OpenGL instances skip opening unrelated mod jars altogether.
  if (!hasMarker && !hasActiveVulkanCandidate) {
    return []
  }

  if (hasActiveVulkanCandidate) {
    const scanned = await scanModsDirectory(modsDir, readMeta)
    for (const mod of scanned) {
      if (!mod.disabled && isVulkanModEntry(mod)) {
        const disabledPath = `${mod.fullPath}${VULKAN_DISABLED_SUFFIX}`
        if (!(await pathExists(disabledPath))) {
          await rename(mod.fullPath, disabledPath)
          logger?.log(`Disabled VulkanMod (${mod.fileName}) for OpenGL launch`)
        }
      }
    }
  }

  const recorded = await readMarkerFile(markerPath)
  const restored: string[] = []
  for (const activeName of recorded) {
    const activePath = join(modsDir, activeName)
    const disabledPath = `${activePath}${VULKAN_DISABLED_SUFFIX}`
    if ((await pathExists(disabledPath)) && !(await pathExists(activePath))) {
      await rename(disabledPath, activePath)
      restored.push(activeName)
      logger?.log(`Restored OpenGL mod (${activeName})`)
    }
  }
  if (hasMarker) {
    await remove(markerPath).catch(() => {})
  }
  return restored
}

type FetchFn = NonNullable<GraphicsBackendDependencies['fetchFn']>

async function fetchModrinthVulkanModAsset(
  minecraftVersion: string,
  fetchFn: FetchFn,
): Promise<{ supported: boolean; asset?: VulkanModAsset; error?: string }> {
  const query = `?loaders=${encodeURIComponent(JSON.stringify(['fabric']))}&game_versions=${encodeURIComponent(JSON.stringify([minecraftVersion]))}`
  try {
    const resp = await fetchFn(`${MODRINTH_VULKANMOD_VERSIONS_URL}${query}`, {
      headers: { Accept: 'application/json' },
    })
    if (!resp.ok) {
      return { supported: true, error: `HTTP ${resp.status} ${resp.statusText}` }
    }
    const versions = (await resp.json()) as Array<{
      id: string
      version_number: string
      game_versions?: string[]
      files?: Array<{
        filename: string
        url: string
        primary?: boolean
        size?: number
        hashes?: { sha1?: string }
      }>
    }>
    if (!Array.isArray(versions) || versions.length === 0) {
      return { supported: false }
    }
    const picked = versions.find((v) => Array.isArray(v.files) && v.files.length > 0)
    if (!picked?.files) {
      return { supported: false }
    }
    const primaryFile = picked.files.find((f) => f.primary) ?? picked.files[0]
    if (!primaryFile?.url || !primaryFile.filename) {
      return { supported: false }
    }
    return {
      supported: true,
      asset: {
        versionId: picked.id,
        versionNumber: picked.version_number,
        fileName: primaryFile.filename,
        url: primaryFile.url,
        sha1: primaryFile.hashes?.sha1?.toLowerCase() ?? '',
        size: primaryFile.size,
        gameVersions: picked.game_versions ?? [minecraftVersion],
      },
    }
  } catch (e) {
    return { supported: true, error: e instanceof Error ? e.message : String(e) }
  }
}

async function computeFileSha1(filePath: string): Promise<string> {
  const buf = await readFile(filePath)
  return createHash('sha1').update(buf).digest('hex').toLowerCase()
}

async function downloadAndCacheVulkanMod(
  asset: VulkanModAsset,
  appDataPath: string,
  fetchFn: FetchFn,
): Promise<string> {
  const cacheDir = join(appDataPath, 'cache', 'vulkanmod', asset.versionId)
  const cachedPath = join(cacheDir, asset.fileName)
  if (await pathExists(cachedPath)) {
    if (!asset.sha1 || (await computeFileSha1(cachedPath)) === asset.sha1) {
      return cachedPath
    }
    await remove(cachedPath).catch(() => {})
  }

  await ensureDir(cacheDir)
  const resp = await fetchFn(asset.url)
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status} ${resp.statusText}`)
  }
  const bytes = Buffer.from(await resp.arrayBuffer())
  if (asset.sha1) {
    const actualSha1 = createHash('sha1').update(bytes).digest('hex').toLowerCase()
    if (actualSha1 !== asset.sha1) {
      throw new Error(`Checksum mismatch (${actualSha1} !== ${asset.sha1})`)
    }
  }

  const tmpPath = `${cachedPath}.tmp-${process.pid}-${Date.now()}`
  await writeFile(tmpPath, bytes)
  await rename(tmpPath, cachedPath)
  return cachedPath
}

function findCachedFallbackAsset(minecraftVersion: string): VulkanModAsset | undefined {
  return VULKANMOD_FALLBACK_ASSETS.find((entry) => entry.gameVersions.includes(minecraftVersion))
}

/**
 * Ensures an instance's `mods/` directory matches the requested graphics backend
 * (`opengl` default vs `vulkan` via VulkanMod) before Minecraft starts.
 */
export async function prepareGraphicsBackendForLaunch(
  input: PrepareGraphicsBackendInput,
  deps: GraphicsBackendDependencies = {},
): Promise<PrepareGraphicsBackendResult> {
  const { backend, gameDirectory, appDataPath, minecraftVersion, isFabric } = input
  const modsDir = join(gameDirectory, 'mods')
  const markerPath = join(gameDirectory, VULKAN_MARKER_FILE)
  const readMeta = deps.readFabricModMetadata ?? defaultReadFabricModMetadata
  const fetchFn = deps.fetchFn ?? ((url, init) => fetch(url, init))
  const logger = deps.logger

  if (backend !== 'vulkan') {
    const restoredForOpenGL = await restoreOpenGLState(modsDir, markerPath, readMeta, logger)
    return {
      effectiveBackend: 'opengl',
      disabledForVulkan: [],
      restoredForOpenGL,
    }
  }

  if (!isFabric) {
    logger?.warn(`Graphics backend 'vulkan' requires Fabric Loader; falling back to OpenGL for Minecraft ${minecraftVersion}.`)
    const restoredForOpenGL = await restoreOpenGLState(modsDir, markerPath, readMeta, logger)
    return {
      effectiveBackend: 'opengl',
      disabledForVulkan: [],
      restoredForOpenGL,
    }
  }

  await ensureDir(modsDir)
  const scanned = await scanModsDirectory(modsDir, readMeta)
  const existingVulkanMods = scanned.filter(isVulkanModEntry)
  const compatibleExisting = existingVulkanMods.find((m) => isCompatibleVulkanMod(m, minecraftVersion))

  let activeVulkanFileName: string | undefined

  if (compatibleExisting) {
    if (compatibleExisting.disabled) {
      const targetPath = join(modsDir, compatibleExisting.activeName)
      await rename(compatibleExisting.fullPath, targetPath)
    }
    activeVulkanFileName = compatibleExisting.activeName
    // Ensure any mismatched old VulkanMod jars don't stay enabled alongside the matching one.
    for (const mod of existingVulkanMods) {
      if (!mod.disabled && mod.activeName !== activeVulkanFileName) {
        await rename(mod.fullPath, `${mod.fullPath}${VULKAN_DISABLED_SUFFIX}`)
      }
    }
  } else {
    const lookup = await fetchModrinthVulkanModAsset(minecraftVersion, fetchFn)
    const fallbackAsset = findCachedFallbackAsset(minecraftVersion)

    if (!lookup.supported && !fallbackAsset) {
      logger?.warn(`VulkanMod is not available for Minecraft ${minecraftVersion}; falling back to OpenGL.`)
      const restoredForOpenGL = await restoreOpenGLState(modsDir, markerPath, readMeta, logger)
      return {
        effectiveBackend: 'opengl',
        disabledForVulkan: [],
        restoredForOpenGL,
      }
    }

    const asset = lookup.asset ?? fallbackAsset
    if (!asset) {
      throw new LaunchException(
        {
          type: 'launchVulkanModDownloadFailed',
          minecraft: minecraftVersion,
          reason: lookup.error ?? 'Modrinth lookup failed',
        },
        `Failed to resolve VulkanMod for Minecraft ${minecraftVersion}: ${lookup.error ?? 'unknown error'}`,
      )
    }

    let cachedJarPath: string
    try {
      cachedJarPath = await downloadAndCacheVulkanMod(asset, appDataPath, fetchFn)
    } catch (e) {
      const reason = e instanceof Error ? e.message : String(e)
      throw new LaunchException(
        {
          type: 'launchVulkanModDownloadFailed',
          minecraft: minecraftVersion,
          reason,
        },
        `Failed to download VulkanMod (${asset.fileName}): ${reason}`,
      )
    }

    for (const mod of existingVulkanMods) {
      if (!mod.disabled) {
        await rename(mod.fullPath, `${mod.fullPath}${VULKAN_DISABLED_SUFFIX}`)
      }
    }

    const destPath = join(modsDir, asset.fileName)
    await copyFile(cachedJarPath, destPath)
    activeVulkanFileName = asset.fileName
    logger?.log(`Prepared VulkanMod (${asset.fileName}) for Minecraft ${minecraftVersion}`)
  }

  // Rescan after enabling/copying VulkanMod so every active conflicting OpenGL mod is caught.
  const updatedScan = await scanModsDirectory(modsDir, readMeta)
  const incompatible = selectIncompatibleModsForVulkan(updatedScan)
  const previouslyRecorded = await readMarkerFile(markerPath)
  const newlyDisabled: string[] = []

  for (const mod of incompatible) {
    const disabledPath = `${mod.fullPath}${VULKAN_DISABLED_SUFFIX}`
    if (!(await pathExists(disabledPath))) {
      await rename(mod.fullPath, disabledPath)
      newlyDisabled.push(mod.activeName)
      logger?.log(`Disabled incompatible OpenGL mod (${mod.activeName}) for Vulkan launch`)
    }
  }

  await writeMarkerFile(markerPath, [...previouslyRecorded, ...newlyDisabled])

  return {
    effectiveBackend: 'vulkan',
    disabledForVulkan: newlyDisabled,
    restoredForOpenGL: [],
    vulkanModFile: activeVulkanFileName,
  }
}
