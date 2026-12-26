import { ref } from 'vue'
import { useService } from '@/composables'
import { InstanceThemeServiceKey } from '@xmcl/runtime-api'

export const PRESET_URI_PREFIX = 'frost-preset://'

export type BackgroundPresetCategory =
  | 'Overworld'
  | 'Caves & Peaks'
  | 'Nether & End'
  | 'Cozy & Coastal'

export interface InstanceBackgroundPreset {
  id: string
  file: string
  name: string
  category: BackgroundPresetCategory
  accent: string
  uri: string
  url: string
}

export interface InstanceBackgroundChoice {
  mode: 'auto' | 'preset' | 'custom' | 'global'
  presetId: string
  customFilePath: string
}

interface PresetSeed {
  id: string
  file: string
  name: string
  category: BackgroundPresetCategory
  accent: string
}

const PRESET_SEEDS: PresetSeed[] = [
  { id: 'chaos-cubed', file: '26-chaos-cubed.webp', name: 'Chaos Cubed', category: 'Overworld', accent: '#3b82f6' },
  { id: 'deep-freeze', file: '27-deep-freeze.webp', name: 'Deep Freeze', category: 'Caves & Peaks', accent: '#38bdf8' },
  { id: 'wilderness-bound', file: '28-wilderness-bound.webp', name: 'Wilderness Bound', category: 'Overworld', accent: '#f97316' },
  { id: 'mounts-of-mayhem', file: '29-mounts-of-mayhem.webp', name: 'Mounts of Mayhem', category: 'Overworld', accent: '#22d3ee' },
  { id: 'garden-awakens', file: '30-garden-awakens.webp', name: 'The Garden Awakens', category: 'Overworld', accent: '#fb923c' },
  { id: 'wild-update', file: '31-wild-update.webp', name: 'The Wild Update', category: 'Overworld', accent: '#10b981' },
  { id: 'winter-celebration', file: '32-winter-celebration.webp', name: 'Winter Celebration', category: 'Cozy & Coastal', accent: '#60a5fa' },
  { id: 'mineshaft-caves', file: '33-mineshaft-caves.webp', name: 'Mineshaft Depths', category: 'Caves & Peaks', accent: '#f59e0b' },
  { id: 'aurora-cabin', file: '01-aurora-cabin.webp', name: 'Aurora Timber Cabin', category: 'Caves & Peaks', accent: '#38bdf8' },
  { id: 'amethyst-cavern', file: '02-amethyst-cavern.webp', name: 'Amethyst Grotto', category: 'Caves & Peaks', accent: '#a855f7' },
  { id: 'cherry-valley', file: '03-cherry-valley.webp', name: 'Cherry Blossom Valley', category: 'Overworld', accent: '#f472b6' },
  { id: 'crimson-canyon', file: '04-crimson-canyon.webp', name: 'Crimson Basalt Falls', category: 'Nether & End', accent: '#f97316' },
  { id: 'ancient-citadel', file: '05-ancient-citadel.webp', name: 'Deep Stone Citadel', category: 'Caves & Peaks', accent: '#22d3ee' },
  { id: 'sky-archipelago', file: '06-sky-archipelago.webp', name: 'Sky Archipelago', category: 'Nether & End', accent: '#818cf8' },
  { id: 'basalt-forge', file: '07-basalt-forge.webp', name: 'Molten Basalt Hall', category: 'Nether & End', accent: '#fb923c' },
  { id: 'autumn-birch', file: '08-autumn-birch.webp', name: 'Amber Birch Lake', category: 'Overworld', accent: '#f59e0b' },
  { id: 'red-mesa-sunset', file: '09-red-mesa-sunset.webp', name: 'Terracotta Mesa Gorge', category: 'Overworld', accent: '#ea580c' },
  { id: 'obsidian-void', file: '10-obsidian-void.webp', name: 'Void Obsidian Spires', category: 'Nether & End', accent: '#c084fc' },
  { id: 'lavender-moon', file: '11-lavender-moon.webp', name: 'Moonlit Lavender Ridge', category: 'Cozy & Coastal', accent: '#a78bfa' },
  { id: 'alpine-watchtower', file: '12-alpine-watchtower.webp', name: 'Summit Watchtower', category: 'Caves & Peaks', accent: '#60a5fa' },
  { id: 'misty-keep', file: '13-misty-keep.webp', name: 'Highland Cloud Keep', category: 'Cozy & Coastal', accent: '#fbbf24' },
  { id: 'glacier-fjords', file: '14-glacier-fjords.webp', name: 'Glacier Ice Spires', category: 'Caves & Peaks', accent: '#67e8f9' },
  { id: 'desert-oasis', file: '15-desert-oasis.webp', name: 'Starlit Palm Oasis', category: 'Overworld', accent: '#fbbf24' },
  { id: 'bamboo-mist', file: '16-bamboo-mist.webp', name: 'Misty Bamboo Bridge', category: 'Overworld', accent: '#4ade80' },
  { id: 'coral-reef', file: '17-coral-reef.webp', name: 'Sunlit Coral Ruins', category: 'Cozy & Coastal', accent: '#2dd4bf' },
  { id: 'taiga-hearth', file: '18-taiga-hearth.webp', name: 'Snowy Taiga Hearth', category: 'Cozy & Coastal', accent: '#fb923c' },
  { id: 'mangrove-twilight', file: '19-mangrove-twilight.webp', name: 'Firefly Mangrove Pier', category: 'Overworld', accent: '#34d399' },
  { id: 'jungle-pyramid', file: '20-jungle-pyramid.webp', name: 'Mossy Jungle Temple', category: 'Overworld', accent: '#22c55e' },
  { id: 'mushroom-coast', file: '21-mushroom-coast.webp', name: 'Glowing Toadstool Isle', category: 'Nether & End', accent: '#38bdf8' },
  { id: 'geothermal-tundra', file: '22-geothermal-tundra.webp', name: 'Thermal Basalt Springs', category: 'Caves & Peaks', accent: '#22d3ee' },
  { id: 'lantern-harbor', file: '23-lantern-harbor.webp', name: 'Lantern Harbor Pier', category: 'Cozy & Coastal', accent: '#f59e0b' },
  { id: 'emerald-terraces', file: '24-emerald-terraces.webp', name: 'Aqueduct Terraces', category: 'Overworld', accent: '#34d399' },
  { id: 'savanna-dusk', file: '25-savanna-dusk.webp', name: 'Acacia Mesa Outpost', category: 'Overworld', accent: '#f97316' },
]

const assetModules = import.meta.glob<string>('../assets/backgrounds/presets/*.webp', {
  eager: true,
  import: 'default',
})

function lookupBundledUrl(file: string): string {
  const entry = Object.entries(assetModules).find(([key]) => key.endsWith(`/${file}`))
  return entry?.[1] || file
}

export const INSTANCE_BACKGROUND_PRESETS: InstanceBackgroundPreset[] = PRESET_SEEDS.map((seed) => ({
  ...seed,
  uri: `${PRESET_URI_PREFIX}${seed.id}`,
  url: lookupBundledUrl(seed.file),
}))

const PRESET_BY_ID = new Map(INSTANCE_BACKGROUND_PRESETS.map((p) => [p.id, p]))

export function getInstanceBackgroundPresetById(id?: string): InstanceBackgroundPreset | undefined {
  if (!id) return undefined
  return PRESET_BY_ID.get(id)
}

export function getPresetIdFromUri(uri?: string): string | undefined {
  if (!uri || !uri.startsWith(PRESET_URI_PREFIX)) return undefined
  return uri.slice(PRESET_URI_PREFIX.length)
}

export function getInstanceBackgroundPresetByUri(uri?: string): InstanceBackgroundPreset | undefined {
  const id = getPresetIdFromUri(uri)
  return id ? PRESET_BY_ID.get(id) : undefined
}

export function resolveInstanceBackgroundUrl(url?: string): string | undefined {
  if (!url) return undefined
  const preset = getInstanceBackgroundPresetByUri(url)
  return preset ? preset.url : url
}

export interface AppBackgroundResolutionInput {
  isAndroid: boolean
  effectiveShell: boolean
  perInstanceBgEnabled: boolean
  customBackgroundVideo?: string
  backgroundType: string
  backgroundImage?: { url?: string; type?: string }
  activeInstance?: Parameters<typeof getDefaultPresetForInstance>[0]
  defaultVideoUrl?: string
}

export interface AppBackgroundResolution {
  displayImageUrl: string
  effectiveVideo: string
}

const EFFECT_BACKGROUND_TYPES = new Set(['particle', 'halo', 'aurora'])

/**
 * Resolve which wallpaper image or background video `AppBackground` should render.
 * In the OneClient shell, an instance theme normalized to `none` keeps the automatic
 * per-version preset artwork (or default Frost video when Per-Version Art is off).
 */
export function resolveAppBackgroundMedia(input: AppBackgroundResolutionInput): AppBackgroundResolution {
  if (!input.isAndroid && input.customBackgroundVideo) {
    return { displayImageUrl: '', effectiveVideo: input.customBackgroundVideo }
  }
  if (input.backgroundType === 'image' && input.backgroundImage?.type === 'image') {
    const explicitImageUrl = resolveInstanceBackgroundUrl(input.backgroundImage.url)
    if (explicitImageUrl) {
      return { displayImageUrl: explicitImageUrl, effectiveVideo: '' }
    }
  }
  if (!input.isAndroid && input.backgroundType === 'video' && input.backgroundImage?.type === 'video' && input.backgroundImage.url) {
    return { displayImageUrl: '', effectiveVideo: input.backgroundImage.url }
  }
  if (EFFECT_BACKGROUND_TYPES.has(input.backgroundType) || (!input.effectiveShell && input.backgroundType === 'none')) {
    return { displayImageUrl: '', effectiveVideo: '' }
  }
  if (input.effectiveShell && input.perInstanceBgEnabled && input.activeInstance) {
    return { displayImageUrl: getDefaultPresetForInstance(input.activeInstance).url, effectiveVideo: '' }
  }
  if (!input.isAndroid) {
    return { displayImageUrl: '', effectiveVideo: input.defaultVideoUrl || '' }
  }
  return { displayImageUrl: '', effectiveVideo: '' }
}

export function createPresetMediaData(presetId: string) {
  return {
    url: `${PRESET_URI_PREFIX}${presetId}`,
    type: 'image' as const,
    mimeType: 'image/webp',
  }
}

function stableHash(input: string): number {
  let hash = 2166136261
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

const DEFAULT_WALLPAPER_IDS = [
  'chaos-cubed',
  'deep-freeze',
  'wilderness-bound',
  'mounts-of-mayhem',
  'garden-awakens',
  'wild-update',
  'winter-celebration',
  'mineshaft-caves',
] as const

/**
 * Deterministically select a distinct scenic background preset for any instance or version
 * when the user has not locked a custom background override yet.
 */
export function getDefaultPresetForInstance(inst: {
  path?: string
  name?: string
  edition?: string
  runtime?: { minecraft?: string; horizon?: string; forge?: string; fabricLoader?: string; neoForged?: string }
}): InstanceBackgroundPreset {
  const mc = (inst.runtime?.minecraft || '').trim()
  const name = (inst.name || '').trim()

  // Give modern and classic Minecraft version families their matching drop/update artwork first
  if (mc.startsWith('26.4')) return PRESET_BY_ID.get('deep-freeze') || INSTANCE_BACKGROUND_PRESETS[0]
  if (mc.startsWith('26.3')) return PRESET_BY_ID.get('wilderness-bound') || INSTANCE_BACKGROUND_PRESETS[0]
  if (mc.startsWith('26.2')) return PRESET_BY_ID.get('chaos-cubed') || INSTANCE_BACKGROUND_PRESETS[0]
  if (mc.startsWith('26.1')) return PRESET_BY_ID.get('wild-update') || INSTANCE_BACKGROUND_PRESETS[0]
  if (mc.startsWith('1.21.11')) return PRESET_BY_ID.get('mounts-of-mayhem') || INSTANCE_BACKGROUND_PRESETS[0]
  if (mc.startsWith('1.21.5') || mc.startsWith('1.21.4')) return PRESET_BY_ID.get('garden-awakens') || INSTANCE_BACKGROUND_PRESETS[0]
  if (mc.startsWith('1.21')) return PRESET_BY_ID.get('mineshaft-caves') || INSTANCE_BACKGROUND_PRESETS[0]
  if (mc.startsWith('1.20')) return PRESET_BY_ID.get('winter-celebration') || INSTANCE_BACKGROUND_PRESETS[0]
  if (mc.startsWith('1.19')) return PRESET_BY_ID.get('wild-update') || INSTANCE_BACKGROUND_PRESETS[0]
  if (mc.startsWith('1.18') || mc.startsWith('1.17')) return PRESET_BY_ID.get('mineshaft-caves') || INSTANCE_BACKGROUND_PRESETS[0]
  if (mc.startsWith('1.16')) return PRESET_BY_ID.get('wilderness-bound') || INSTANCE_BACKGROUND_PRESETS[0]

  if (inst.edition === 'horizon' || inst.runtime?.horizon) {
    return PRESET_BY_ID.get('deep-freeze') || INSTANCE_BACKGROUND_PRESETS[0]
  }
  if (inst.edition === 'bedrock') {
    return PRESET_BY_ID.get('wild-update') || INSTANCE_BACKGROUND_PRESETS[0]
  }

  const seedKey = mc || name || inst.path || 'frost'
  const idx = stableHash(seedKey) % DEFAULT_WALLPAPER_IDS.length
  return PRESET_BY_ID.get(DEFAULT_WALLPAPER_IDS[idx]) || INSTANCE_BACKGROUND_PRESETS[0]
}

// Shared reactive cache mapping instancePath -> resolved explicit background image URL (or '' if none)
const explicitBgUrlByPath = ref<Record<string, string>>({})
const inFlightLoads = new Set<string>()
const cacheVersion = ref(0)

const MAX_THUMBNAIL_CACHE_ENTRIES = 48
const THUMBNAIL_WIDTH = 480
const TRANSPARENT_THUMBNAIL_PLACEHOLDER = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
const thumbnailCache = new Map<string, string>()
const thumbnailInFlight = new Set<string>()
const thumbnailVersion = ref(0)

function revokeBlobUrl(url: string | undefined) {
  if (url && url.startsWith('blob:') && typeof URL?.revokeObjectURL === 'function') {
    URL.revokeObjectURL(url)
  }
}

function setCachedThumbnail(rawUrl: string, thumbUrl: string) {
  if (thumbnailCache.has(rawUrl)) {
    const prev = thumbnailCache.get(rawUrl)
    if (prev && prev !== thumbUrl) revokeBlobUrl(prev)
    thumbnailCache.delete(rawUrl)
  }
  thumbnailCache.set(rawUrl, thumbUrl)
  while (thumbnailCache.size > MAX_THUMBNAIL_CACHE_ENTRIES) {
    const oldestKey = thumbnailCache.keys().next().value
    if (oldestKey === undefined) break
    const oldestVal = thumbnailCache.get(oldestKey)
    thumbnailCache.delete(oldestKey)
    if (oldestVal !== thumbUrl) revokeBlobUrl(oldestVal)
  }
  thumbnailVersion.value++
}

async function createDownscaledThumbnailUrl(rawUrl: string): Promise<string> {
  const resp = await fetch(rawUrl)
  if (!resp.ok) return rawUrl
  const blob = await resp.blob()
  if (blob.type === 'image/gif' || blob.type === 'image/svg+xml') {
    return rawUrl
  }
  const bitmap = await createImageBitmap(blob, {
    resizeWidth: THUMBNAIL_WIDTH,
    resizeQuality: 'high',
  })
  try {
    if (typeof OffscreenCanvas !== 'undefined') {
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) return rawUrl
      ctx.drawImage(bitmap, 0, 0)
      const thumbBlob = await canvas.convertToBlob({ type: 'image/webp', quality: 0.85 })
      canvas.width = 0
      canvas.height = 0
      return URL.createObjectURL(thumbBlob)
    }
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return rawUrl
    ctx.drawImage(bitmap, 0, 0)
    const thumbBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', 0.85),
    )
    canvas.width = 0
    canvas.height = 0
    return thumbBlob ? URL.createObjectURL(thumbBlob) : rawUrl
  } finally {
    bitmap.close()
  }
}

export function getThumbnailBackgroundUrl(rawUrl?: string): string {
  if (!rawUrl) return ''
  if (rawUrl.startsWith('blob:') || rawUrl.startsWith('data:')) return rawUrl
  void thumbnailVersion.value
  const cached = thumbnailCache.get(rawUrl)
  if (cached !== undefined) {
    thumbnailCache.delete(rawUrl)
    thumbnailCache.set(rawUrl, cached)
    return cached
  }
  if (
    typeof window === 'undefined' ||
    typeof fetch !== 'function' ||
    typeof createImageBitmap !== 'function' ||
    typeof URL?.createObjectURL !== 'function'
  ) {
    return rawUrl
  }
  if (!thumbnailInFlight.has(rawUrl)) {
    thumbnailInFlight.add(rawUrl)
    void createDownscaledThumbnailUrl(rawUrl)
      .then((thumbUrl) => {
        setCachedThumbnail(rawUrl, thumbUrl)
      })
      .catch(() => {
        setCachedThumbnail(rawUrl, rawUrl)
      })
      .finally(() => {
        thumbnailInFlight.delete(rawUrl)
      })
  }
  return TRANSPARENT_THUMBNAIL_PLACEHOLDER
}

export function clearThumbnailBackgroundCache() {
  for (const val of thumbnailCache.values()) {
    revokeBlobUrl(val)
  }
  thumbnailCache.clear()
  thumbnailInFlight.clear()
  thumbnailVersion.value++
}

export function invalidateInstanceBackgroundCache(instancePath?: string) {
  if (instancePath) {
    const oldUrl = explicitBgUrlByPath.value[instancePath]
    if (oldUrl && thumbnailCache.has(oldUrl)) {
      revokeBlobUrl(thumbnailCache.get(oldUrl))
      thumbnailCache.delete(oldUrl)
      thumbnailVersion.value++
    }
    const next = { ...explicitBgUrlByPath.value }
    delete next[instancePath]
    explicitBgUrlByPath.value = next
  } else {
    explicitBgUrlByPath.value = {}
    clearThumbnailBackgroundCache()
  }
  cacheVersion.value++
}

export function useInstanceCardBackgrounds() {
  const { getInstanceTheme } = useService(InstanceThemeServiceKey)

  function ensureLoaded(instancePath: string) {
    if (!instancePath || instancePath in explicitBgUrlByPath.value || inFlightLoads.has(instancePath)) {
      return
    }
    inFlightLoads.add(instancePath)
    void getInstanceTheme(instancePath)
      .then((theme) => {
        const imgUrl = theme?.settings?.backgroundType === 'image'
          ? resolveInstanceBackgroundUrl(
              (theme.assets?.backgroundImageDark as { url?: string } | undefined)?.url ||
              (theme.assets?.backgroundImage as { url?: string } | undefined)?.url,
            ) || ''
          : ''
        explicitBgUrlByPath.value = {
          ...explicitBgUrlByPath.value,
          [instancePath]: imgUrl,
        }
      })
      .catch(() => {
        explicitBgUrlByPath.value = {
          ...explicitBgUrlByPath.value,
          [instancePath]: '',
        }
      })
      .finally(() => {
        inFlightLoads.delete(instancePath)
      })
  }

  function getCardBackgroundUrl(inst: {
    path: string
    name?: string
    edition?: string
    runtime?: { minecraft?: string; horizon?: string }
  }, fullRes = false): string {
    void cacheVersion.value
    ensureLoaded(inst.path)
    const explicit = explicitBgUrlByPath.value[inst.path]
    const rawUrl = explicit || getDefaultPresetForInstance(inst).url
    return fullRes ? rawUrl : getThumbnailBackgroundUrl(rawUrl)
  }

  return {
    getCardBackgroundUrl,
    invalidateInstanceBackgroundCache,
  }
}
