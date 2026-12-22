import defaultBgMusicUrl from '@/assets/Acoustic Fury.mp3'
import { injection } from '@/util/inject'
import { clearLegacyThemeStorage, loadV1Theme } from '@/util/theme.v0'
import { deserialize, deserialize as deserializeV0, serialize } from '@/util/theme.v1'
import { useDark, usePreferredDark, useStyleTag } from '@vueuse/core'
import { InstanceThemeServiceKey, MediaData, StoredTheme, ThemeServiceKey } from '@xmcl/runtime-api'
import { useDebounceFn } from '@vueuse/core'
import { InjectionKey, Ref, computed } from 'vue'
import { useTheme as useVuetifyTheme } from 'vuetify'
import { useService } from './service'

export const kTheme: InjectionKey<ReturnType<typeof useTheme>> = Symbol('theme')

export const DEFAULT_BACKGROUND_MUSIC_NAME = 'Acoustic Fury.mp3'
const DEFAULT_BACKGROUND_MUSIC_SEEDED_KEY = 'frostDefaultMusicSeeded'

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/**
 * Returns the built-in default background music asset descriptor.
 */
export function getDefaultBackgroundMusic(): MediaData {
  return {
    url: defaultBgMusicUrl,
    type: 'audio',
    mimeType: 'audio/mpeg',
  }
}

/**
 * Checks whether a track URL refers to the bundled Acoustic Fury default track.
 */
export function isDefaultBackgroundMusicUrl(url?: string): boolean {
  if (!url) return false
  if (url === defaultBgMusicUrl) return true
  const isRuntimeBundleAsset = /^http:\/\/(?:xmcl\.runtime|localhost(?::\d+)?)\/assets\//i.test(url)
  if (url.startsWith('http://launcher/') || (/^https?:\/\//i.test(url) && !isRuntimeBundleAsset)) return false
  const fileName = safeDecodeURIComponent(url.split('?')[0].split('/').pop() || '')
  return /^Acoustic Fury(-[A-Za-z0-9_-]+)?\.mp3$/i.test(fileName)
}

/**
 * Formats a theme audio URL into a readable track filename.
 */
export function getBackgroundMusicDisplayName(url: string): string {
  if (isDefaultBackgroundMusicUrl(url)) return DEFAULT_BACKGROUND_MUSIC_NAME
  return safeDecodeURIComponent(url.substring(url.lastIndexOf('/') + 1).split('?')[0])
}

/**
 * Remaps any stale hashed URL for the bundled default music to the current bundle URL.
 */
export function syncDefaultBackgroundMusic(theme: UIThemeDataV1): boolean {
  let changed = false
  if (!Array.isArray(theme.backgroundMusic)) {
    theme.backgroundMusic = []
    changed = true
  }
  for (const track of theme.backgroundMusic) {
    if (track && isDefaultBackgroundMusicUrl(track.url) && track.url !== defaultBgMusicUrl) {
      track.url = defaultBgMusicUrl
      changed = true
    }
  }
  return changed
}

export enum ParticleMode {
  PUSH = 'push',
  REMOVE = 'remove',
  REPULSE = 'repulse',
  BUBBLE = 'bubble' }

export enum BackgroundType {
  NONE = 'none',
  PARTICLE = 'particle',
  HALO = 'halo',
  AURORA = 'aurora',
  IMAGE = 'image',
  VIDEO = 'video' }

export interface UIThemeDataV1 {
  dark: boolean | 'system'
  colors: {
    lightAppBarColor: string
    lightSideBarColor: string
    darkAppBarColor: string
    darkSideBarColor: string
    darkPrimaryColor: string
    darkBackground: string
    darkInfoColor: string
    darkErrorColor: string
    darkWarningColor: string
    darkSuccessColor: string
    darkAccentColor: string
    darkCardColor: string
    lightPrimaryColor: string
    lightBackground: string
    lightInfoColor: string
    lightErrorColor: string
    lightWarningColor: string
    lightSuccessColor: string
    lightAccentColor: string
    lightCardColor: string
  }

  blur: {
    appBar?: number
    sideBar?: number
    background?: number
    card?: number
  }

  backgroundMusic: MediaData[]
  backgroundMusicPlayOrder?: 'sequential' | 'shuffle'
  backgroundImage?: MediaData // image or video
  backgroundImageDark?: MediaData // image or video for dark theme
  backgroundColorOverlay?: boolean
  backgroundType?: BackgroundType
  backgroundVolume?: number
  backgroundImageFit: 'cover' | 'contain'

  font?: MediaData
  fontSize?: number
  /**
    * Whether shared surface/card radii are enabled.
   */
    borderRadiusEnabled?: boolean
  particleMode?: ParticleMode
  /**
   * Whether the theme's custom CSS is applied. The CSS content itself is stored
   * in a single file managed by ThemeService and bundled into the theme zip.
   */
  customCssEnabled?: boolean
}

export function getDefaultTheme(): UIThemeDataV1 {
  return {
    dark: 'system',
    backgroundMusic: [getDefaultBackgroundMusic()],
    backgroundMusicPlayOrder: 'sequential',
    colors: {
      lightAppBarColor: '#f8fbffeb',
      lightSideBarColor: '#f1f6ffe6',
      darkAppBarColor: '#070c1db3',
      darkSideBarColor: '#070c1db3',
      darkPrimaryColor: '#38bdf8',
      darkBackground: '#03071277',
      darkInfoColor: '#38bdf8',
      darkErrorColor: '#f87171',
      darkWarningColor: '#fbbf24',

      darkSuccessColor: '#34d399',
      darkAccentColor: '#00f0ff',
      darkCardColor: '#0b1329b3',
      lightPrimaryColor: '#0284c7',
      lightBackground: '#eff6ffcc',
      lightInfoColor: '#0284c7',
      lightErrorColor: '#dc2626',
      lightWarningColor: '#d97706',
      lightSuccessColor: '#059669',
      lightAccentColor: '#0ea5e9',
      lightCardColor: '#fffffff0' },
    backgroundColorOverlay: false,
    backgroundVolume: 0,
    backgroundImage: undefined,
    backgroundImageDark: undefined,
    backgroundImageFit: 'cover',
    backgroundType: BackgroundType.VIDEO,
    font: undefined,
    fontSize: 16,
    borderRadiusEnabled: true,
    customCssEnabled: false,
    blur: {
      background: 0,
      card: 16,
      appBar: 16,
      sideBar: 16 } }
}

export function useStoredThemes() {
  const { getStoredThemes } = useService(ThemeServiceKey)
  const storedThemes = ref<StoredTheme[]>([])

  async function refresh() {
    storedThemes.value = await getStoredThemes()
  }

  onMounted(refresh)

  return {
    storedThemes,
    refresh }
}

export interface UIThemeData {
  name: string

  colors: {
    lightAppBarColor: string
    lightSideBarColor: string
    darkAppBarColor: string
    darkSideBarColor: string
    darkPrimaryColor: string
    darkBackground: string
    darkInfoColor: string
    darkErrorColor: string
    darkWarningColor: string
    darkSuccessColor: string
    darkAccentColor: string
    darkCardColor: string
    lightPrimaryColor: string
    lightBackground: string
    lightInfoColor: string
    lightErrorColor: string
    lightWarningColor: string
    lightSuccessColor: string
    lightAccentColor: string
    lightCardColor: string
  }
  backgroundMusic: MediaData[]
  backgroundMusicPlayOrder?: 'sequential' | 'shuffle'
  backgroundImage?: MediaData // image or video
  backgroundImageDark?: MediaData // image or video for dark theme
  backgroundColorOverlay?: boolean
  backgroundType?: BackgroundType
  backgroundVolume?: number
  backgroundImageFit: 'cover' | 'contain'
  font?: MediaData
  fontSize?: number
  particleMode?: ParticleMode
  blur: number
  blurSidebar?: number
  blurAppBar?: number
}

export interface ShimedUIThemeData {
  dark: boolean
  colors: {
    appBarColor: string
    sideBarColor: string
    primaryColor: string
    background: string
    infoColor: string
    errorColor: string
    warningColor: string
    successColor: string
    accentColor: string
    cardColor: string
  }
}

/**
 * Resolve media data from an HTTP URL by querying the content-type header
 */
async function resolveMediaFromUrl(
  url: string,
  expectedType: 'audio' | 'video' | 'image' | 'font',
): Promise<MediaData> {
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    throw new Error('Invalid URL: must be an HTTP or HTTPS URL')
  }

  let mimeType: string | undefined

  try {
    // Try to get the content-type from the server using HEAD request
    const response = await fetch(url, { method: 'HEAD' })
    const contentType = response.headers.get('content-type')
    if (contentType) {
      // Extract mime type (remove charset and other params)
      mimeType = contentType.split(';')[0].trim()
    }
  } catch {
    // If HEAD request fails, fall back to extension-based detection
  }

  // If we couldn't get mime type from headers, fall back to extension-based detection
  if (!mimeType) {
    const extension = url.split('?')[0].split('.').pop()?.toLowerCase() || ''
    switch (expectedType) {
      case 'image':
        mimeType =
          extension === 'png'
            ? 'image/png'
            : extension === 'jpg' || extension === 'jpeg'
              ? 'image/jpeg'
              : extension === 'gif'
                ? 'image/gif'
                : extension === 'webp'
                  ? 'image/webp'
                  : extension === 'svg'
                    ? 'image/svg+xml'
                    : 'image/png'
        break
      case 'video':
        mimeType =
          extension === 'mp4'
            ? 'video/mp4'
            : extension === 'webm'
              ? 'video/webm'
              : extension === 'ogg'
                ? 'video/ogg'
                : 'video/mp4'
        break
      case 'audio':
        mimeType =
          extension === 'mp3'
            ? 'audio/mpeg'
            : extension === 'ogg'
              ? 'audio/ogg'
              : extension === 'wav'
                ? 'audio/wav'
                : extension === 'flac'
                  ? 'audio/flac'
                  : 'audio/mpeg'
        break
      case 'font':
        mimeType =
          extension === 'ttf'
            ? 'font/ttf'
            : extension === 'otf'
              ? 'font/otf'
              : extension === 'woff'
                ? 'font/woff'
                : extension === 'woff2'
                  ? 'font/woff2'
                  : 'font/ttf'
        break
    }
  }

  // Determine the actual type from the mime type
  let type: 'audio' | 'video' | 'image' | 'font' = expectedType
  if (mimeType.startsWith('audio/')) type = 'audio'
  else if (mimeType.startsWith('video/')) type = 'video'
  else if (mimeType.startsWith('image/')) type = 'image'
  else if (
    mimeType.startsWith('font/') ||
    mimeType === 'application/font-woff' ||
    mimeType === 'application/font-woff2'
  )
    type = 'font'

  return {
    url,
    type,
    mimeType }
}

export interface ThemeWritterOptions {
  /**
   * If provided, media files will be stored under the instance's theme folder.
   * This keeps instance theme media separate from global theme media.
   */
  instancePath?: string
}

function useIsDark(currentTheme: Ref<UIThemeDataV1>) {
  const preferred = usePreferredDark()
  const isDark = computed(() =>
    currentTheme.value.dark === 'system' ? preferred.value : currentTheme.value.dark,
  )
  return isDark
}

export function useThemeWritter(
  currentTheme: Ref<UIThemeDataV1>,
  save: () => void,
  options: ThemeWritterOptions = {},
) {
  const { addMedia, removeMedia, exportTheme, importTheme, getDesktopWallpaper } = useService(ThemeServiceKey)
  const instanceThemeService = useService(InstanceThemeServiceKey)
  const { instancePath } = options

  // Use instance-specific methods when instancePath is provided
  const _addMedia = (filePath: string) =>
    instancePath ? instanceThemeService.addMedia(instancePath, filePath) : addMedia(filePath)
  const _removeMedia = (url: string) =>
    instancePath ? instanceThemeService.removeMedia(instancePath, url) : removeMedia(url)

  const writeTheme = useDebounceFn(() => {
    save()
  }, 800)

  const isDark = useIsDark(currentTheme)
  const dark = computed({
    get: () => currentTheme.value.dark,
    set: (v: boolean | 'system') => {
      currentTheme.value.dark = v
      writeTheme()
    } })
  const backgroundType = computed({
    get() {
      return currentTheme.value.backgroundType ?? BackgroundType.NONE
    },
    set(v: BackgroundType) {
      currentTheme.value.backgroundType = v
      writeTheme()
    } })
  const blur = computed({
    get() {
      return currentTheme.value.blur?.background ?? 0
    },
    set(v: number) {
      if (!currentTheme.value.blur) currentTheme.value.blur = {}
      currentTheme.value.blur.background = v
      writeTheme()
    } })
  const blurCard = computed({
    get() {
      return currentTheme.value.blur.card ?? 22
    },
    set(v: number) {
      currentTheme.value.blur.card = v
      writeTheme()
    } })
  const backgroundImage = computed(() =>
    isDark.value
      ? (currentTheme.value.backgroundImageDark ?? currentTheme.value.backgroundImage)
      : currentTheme.value.backgroundImage,
  )
  const backgroundColorOverlay = computed({
    get() {
      return currentTheme.value.backgroundColorOverlay ?? false
    },
    set(v: boolean) {
      currentTheme.value.backgroundColorOverlay = v
      writeTheme()
    } })
  const backgroundMusic = computed(() => currentTheme.value.backgroundMusic ?? [])
  const backgroundImageFit = computed({
    get() {
      return currentTheme.value.backgroundImageFit
    },
    set(v: 'cover' | 'contain') {
      currentTheme.value.backgroundImageFit = v
      writeTheme()
    } })
  const particleMode = computed({
    get() {
      return currentTheme.value.particleMode ?? ParticleMode.PUSH
    },
    set(v: ParticleMode) {
      currentTheme.value.particleMode = v
      writeTheme()
    } })
  const blurSidebar = computed({
    get() {
      return currentTheme.value.blur?.sideBar ?? 4
    },
    set(v: number) {
      if (!currentTheme.value) return
      if (!currentTheme.value.blur) currentTheme.value.blur = {}
      currentTheme.value.blur.sideBar = v
      writeTheme()
    } })
  const blurAppBar = computed({
    get() {
      return currentTheme.value.blur?.appBar ?? 4
    },
    set(v: number) {
      if (!currentTheme.value) return
      if (!currentTheme.value.blur) currentTheme.value.blur = {}
      currentTheme.value.blur.appBar = v
      writeTheme()
    } })
  const volume = computed({
    get() {
      return currentTheme.value.backgroundVolume ?? 0
    },
    set(v: number) {
      if (!currentTheme.value) return
      currentTheme.value.backgroundVolume = v
      writeTheme()
    } })
  const appBarColor = computed({
    get: () =>
      isDark.value
        ? currentTheme.value.colors.darkAppBarColor
        : (currentTheme.value.colors.lightAppBarColor ?? ''),
    set: (v: string) => {
      if (isDark.value) {
        currentTheme.value.colors.darkAppBarColor = v
      } else {
        currentTheme.value.colors.lightAppBarColor = v
      }
      writeTheme()
    } })
  const sideBarColor = computed({
    get: () =>
      isDark.value
        ? currentTheme.value.colors.darkSideBarColor
        : (currentTheme.value.colors.lightSideBarColor ?? ''),
    set: (v: string) => {
      if (isDark.value) {
        currentTheme.value.colors.darkSideBarColor = v
      } else {
        currentTheme.value.colors.lightSideBarColor = v
      }
      writeTheme()
    } })
  const primaryColor = computed({
    get: () =>
      isDark.value
        ? currentTheme.value.colors.darkPrimaryColor
        : (currentTheme.value.colors.lightPrimaryColor ?? ''),
    set: (v: string) => {
      if (isDark.value) {
        currentTheme.value.colors.darkPrimaryColor = v
      } else {
        currentTheme.value.colors.lightPrimaryColor = v
      }
      writeTheme()
    } })
  const backgroundColor = computed({
    get: () =>
      isDark.value
        ? currentTheme.value.colors.darkBackground
        : (currentTheme.value.colors.lightBackground ?? ''),
    set: (v: string) => {
      if (isDark.value) {
        currentTheme.value.colors.darkBackground = v
      } else {
        currentTheme.value.colors.lightBackground = v
      }
      writeTheme()
    } })
  const infoColor = computed({
    get: () =>
      isDark.value
        ? currentTheme.value.colors.darkInfoColor
        : (currentTheme.value.colors.lightInfoColor ?? ''),
    set: (v: string) => {
      if (isDark.value) {
        currentTheme.value.colors.darkInfoColor = v
      } else {
        currentTheme.value.colors.lightInfoColor = v
      }
      writeTheme()
    } })
  const errorColor = computed({
    get: () =>
      isDark.value
        ? currentTheme.value.colors.darkErrorColor
        : (currentTheme.value.colors.lightErrorColor ?? ''),
    set: (v: string) => {
      if (isDark.value) {
        currentTheme.value.colors.darkErrorColor = v
      } else {
        currentTheme.value.colors.lightErrorColor = v
      }
      writeTheme()
    } })
  const warningColor = computed({
    get: () =>
      isDark.value
        ? currentTheme.value.colors.darkWarningColor
        : (currentTheme.value.colors.lightWarningColor ?? ''),
    set: (v: string) => {
      if (isDark.value) {
        currentTheme.value.colors.darkWarningColor = v
      } else {
        currentTheme.value.colors.lightWarningColor = v
      }
      writeTheme()
    } })
  const successColor = computed({
    get: () =>
      isDark.value
        ? currentTheme.value.colors.darkSuccessColor
        : (currentTheme.value.colors.lightSuccessColor ?? ''),
    set: (v: string) => {
      if (isDark.value) {
        currentTheme.value.colors.darkSuccessColor = v
      } else {
        currentTheme.value.colors.lightSuccessColor = v
      }
      writeTheme()
    } })
  const accentColor = computed({
    get: () =>
      isDark.value
        ? currentTheme.value.colors.darkAccentColor
        : (currentTheme.value.colors.lightAccentColor ?? ''),
    set: (v: string) => {
      if (isDark.value) {
        currentTheme.value.colors.darkAccentColor = v
      } else {
        currentTheme.value.colors.lightAccentColor = v
      }
      writeTheme()
    } })
  const cardColor = computed({
    get: () =>
      isDark.value
        ? currentTheme.value.colors.darkCardColor
        : (currentTheme.value.colors.lightCardColor ?? ''),
    set: (v: string) => {
      if (isDark.value) {
        currentTheme.value.colors.darkCardColor = v
      } else {
        currentTheme.value.colors.lightCardColor = v
      }
      writeTheme()
    } })
  const font = computed(() => currentTheme.value.font)
  const fontSize = computed({
    get() {
      return currentTheme.value.fontSize ?? 16
    },
    set(v: number) {
      currentTheme.value.fontSize = v
      writeTheme()
    } })
  const borderRadiusEnabled = computed({
    get() {
      return currentTheme.value.borderRadiusEnabled ?? true
    },
    set(v: boolean) {
      currentTheme.value.borderRadiusEnabled = v
      writeTheme()
    },
  })

  function resetDarkToDefault() {
    const colors = currentTheme.value.colors
    const defaultColors = getDefaultTheme().colors
    colors.darkAppBarColor = defaultColors.darkAppBarColor
    colors.darkSideBarColor = defaultColors.darkSideBarColor
    colors.darkPrimaryColor = defaultColors.darkPrimaryColor
    colors.darkBackground = defaultColors.darkBackground
    colors.darkInfoColor = defaultColors.darkInfoColor
    colors.darkErrorColor = defaultColors.darkErrorColor
    colors.darkWarningColor = defaultColors.darkWarningColor
    colors.darkSuccessColor = defaultColors.darkSuccessColor
    colors.darkAccentColor = defaultColors.darkAccentColor
    colors.darkCardColor = defaultColors.darkCardColor
    writeTheme()
  }

  function resetLightToDefault() {
    const colors = currentTheme.value.colors
    const defaultColors = getDefaultTheme().colors
    colors.lightAppBarColor = defaultColors.lightAppBarColor
    colors.lightSideBarColor = defaultColors.lightSideBarColor
    colors.lightPrimaryColor = defaultColors.lightPrimaryColor
    colors.lightBackground = defaultColors.lightBackground
    colors.lightInfoColor = defaultColors.lightInfoColor
    colors.lightErrorColor = defaultColors.lightErrorColor
    colors.lightWarningColor = defaultColors.lightWarningColor
    colors.lightSuccessColor = defaultColors.lightSuccessColor
    colors.lightAccentColor = defaultColors.lightAccentColor
    colors.lightCardColor = defaultColors.lightCardColor
    writeTheme()
  }

  function resetToDefault() {
    if (isDark.value) {
      resetDarkToDefault()
    } else {
      resetLightToDefault()
    }
  }

  async function addMusic(filePath: string) {
    const media = await _addMedia(filePath)
    const theme = currentTheme.value
    if (!theme) return
    theme.backgroundMusic.push(media)
    writeTheme()
  }

  async function removeMusic(index: number) {
    const theme = currentTheme.value
    if (!theme) return
    const [removed] = theme.backgroundMusic.splice(index, 1)
    if (removed?.url?.startsWith('http://launcher/')) {
      await _removeMedia(removed.url).catch(() => {})
    }
    writeTheme()
  }

  async function setBackgroundImage(path: string) {
    const media = await _addMedia(path)
    if (media.type !== 'image' && media.type !== 'video') return
    const theme = currentTheme.value
    if (!theme) return
    const old = isDark.value ? theme.backgroundImageDark : theme.backgroundImage
    if (old && old.url.startsWith('http://launcher/')) {
      await _removeMedia(old.url).catch(() => {})
    }
    theme[isDark.value ? 'backgroundImageDark' : 'backgroundImage'] = media
    writeTheme()
  }

  async function setBackgroundToDesktop() {
    const path = await getDesktopWallpaper()
    if (!path) return false
    await setBackgroundImage(path)
    return true
  }

  async function setBackgroundImageUrl(url: string, type: 'image' | 'video') {
    const media = await resolveMediaFromUrl(url, type)
    const theme = currentTheme.value
    if (!theme) return
    const old = isDark.value ? theme.backgroundImageDark : theme.backgroundImage
    if (old && old.url.startsWith('http://launcher/')) {
      await _removeMedia(old.url).catch(() => {})
    }
    theme[isDark.value ? 'backgroundImageDark' : 'backgroundImage'] = media
    writeTheme()
  }

  function selectBackgroundMedia(media?: MediaData) {
    const theme = currentTheme.value
    if (!theme) return
    theme[isDark.value ? 'backgroundImageDark' : 'backgroundImage'] = media
    writeTheme()
  }

  async function addBackgroundVideo(path: string): Promise<MediaData | undefined> {
    const media = await _addMedia(path)
    if (media.type !== 'video') return undefined
    selectBackgroundMedia(media)
    return media
  }

  async function addBackgroundVideoUrl(url: string): Promise<MediaData> {
    const media = await resolveMediaFromUrl(url, 'video')
    selectBackgroundMedia(media)
    return media
  }

  async function removeSavedMedia(url: string) {
    const theme = currentTheme.value
    if (theme) {
      const key = isDark.value ? 'backgroundImageDark' : 'backgroundImage'
      if (theme[key]?.url === url) {
        theme[key] = undefined
        writeTheme()
      }
    }
    if (url.startsWith('http://launcher/')) {
      await _removeMedia(url).catch(() => {})
    }
  }

  async function clearBackgroundImage() {
    const theme = currentTheme.value
    if (!theme) return
    const currentImage = isDark.value ? theme.backgroundImageDark : theme.backgroundImage
    if (currentImage) {
      // Only remove local media files
      if (currentImage.url.startsWith('http://launcher/')) {
        await _removeMedia(currentImage.url).catch(() => {})
      }
      if (isDark.value) {
        theme.backgroundImageDark = undefined
      } else {
        theme.backgroundImage = undefined
      }
      writeTheme()
    }
  }

  async function setFont(path: string) {
    const media = await _addMedia(path)
    console.log(media)
    if (media.type !== 'font') return
    const theme = currentTheme.value
    if (!theme) return
    theme.font = media
    writeTheme()
  }

  async function setFontUrl(url: string) {
    const media = await resolveMediaFromUrl(url, 'font')
    const theme = currentTheme.value
    if (!theme) return
    theme.font = media
    writeTheme()
  }

  async function resetFont() {
    const theme = currentTheme.value
    if (!theme) return
    if (theme.font) {
      // Only remove local media files
      if (theme.font.url.startsWith('http://launcher/')) {
        await _removeMedia(theme.font.url).catch(() => {})
      }
      theme.font = undefined
      theme.fontSize = 16
      writeTheme()
    }
  }

  async function addMusicUrl(url: string) {
    const media = await resolveMediaFromUrl(url, 'audio')
    const theme = currentTheme.value
    if (!theme) return
    theme.backgroundMusic.push(media)
    writeTheme()
  }

  function _exportTheme(filePath: string) {
    return exportTheme(filePath)
  }

  async function _importTheme(filePath: string) {
    const data = await importTheme(filePath)
    if (data.ui !== 'keystone') {
      throw new Error('Invalid theme file')
    }
    if (data.version === 0) {
      const themeV1 = deserializeV0(data)
      Object.assign(currentTheme.value, themeV1)
    } else if (data.version === 1) {
      const themeV1 = deserialize(data)
      Object.assign(currentTheme.value, themeV1)
    }
  }

  return {
    dark,
    backgroundImage,
    backgroundImageFit,
    backgroundMusic,
    backgroundType,
    particleMode,
    blurSidebar,
    blurAppBar,
    blurCard,
    volume,
    blur,
    backgroundColorOverlay,
    appBarColor,
    sideBarColor,
    primaryColor,
    backgroundColor,
    infoColor,
    errorColor,
    warningColor,
    successColor,
    accentColor,
    cardColor,
    font,
    fontSize,
    borderRadiusEnabled,
    resetDarkToDefault,
    resetLightToDefault,
    resetToDefault,
    addMusic,
    addMusicUrl,
    removeMusic,
    setBackgroundImage,
    setBackgroundImageUrl,
    setBackgroundToDesktop,
    selectBackgroundMedia,
    addBackgroundVideo,
    addBackgroundVideoUrl,
    removeSavedMedia,
    clearBackgroundImage,
    setFont,
    setFontUrl,
    resetFont,
    exportTheme: _exportTheme,
    importTheme: _importTheme }
}

const LEGACY_DARK_LIGHT_DEFAULTS = {
  lightAppBarColor: new Set(['#0c1529cc', '#0c1529ff']),
  lightSideBarColor: new Set(['#0c1529b3', '#0c1529ff']),
  lightBackground: new Set(['#03071277', '#030712ff']),
  lightCardColor: new Set(['#0b1329b3', '#0b1329ff']),
} as const

/**
 * Replaces historical dark-navy fallback hexes saved in the `light*` color
 * slots with the daylight Frost palette while leaving custom user colors alone.
 */
export function upgradeLegacyLightColors(theme: UIThemeDataV1): boolean {
  const c = theme.colors
  const defaults = getDefaultTheme().colors
  let upgraded = false
  for (const [key, legacySet] of Object.entries(LEGACY_DARK_LIGHT_DEFAULTS) as Array<[keyof typeof LEGACY_DARK_LIGHT_DEFAULTS, Set<string>]>) {
    if (legacySet.has(c[key]?.toLowerCase())) {
      c[key] = defaults[key]
      upgraded = true
    }
  }
  return upgraded
}

/**
 * Normalize 6-digit hex colors to 8-digit (append opaque alpha) so the
 * alpha-aware CSS variables render consistently. Mutates and returns `theme`.
 */
function normalizeThemeColors(theme: UIThemeDataV1) {
  const ensureRGBAHex = (color: string) => (color.length === 7 ? color + 'FF' : color)
  const c = theme.colors
  c.darkAppBarColor = ensureRGBAHex(c.darkAppBarColor)
  c.darkSideBarColor = ensureRGBAHex(c.darkSideBarColor)
  c.darkBackground = ensureRGBAHex(c.darkBackground)
  c.darkCardColor = ensureRGBAHex(c.darkCardColor)
  c.lightAppBarColor = ensureRGBAHex(c.lightAppBarColor)
  c.lightSideBarColor = ensureRGBAHex(c.lightSideBarColor)
  c.lightBackground = ensureRGBAHex(c.lightBackground)
  c.lightCardColor = ensureRGBAHex(c.lightCardColor)
  upgradeLegacyLightColors(theme)
  return theme
}

export function useTheme(
  override: Ref<UIThemeDataV1 | undefined>,
  {
    getCurrentTheme,
    setCurrentTheme,
    saveThemeToStore,
    loadThemeFromStore,
    getStoredThemes,
    deleteStoredTheme } = useService(ThemeServiceKey),
) {
  const framework = useVuetifyTheme()
  const currentTheme = ref<UIThemeDataV1>(getDefaultTheme())
  const storedThemes = ref<StoredTheme[]>([])

  async function refreshStoredThemes() {
    storedThemes.value = await getStoredThemes()
  }

  async function loadCurrentTheme() {
    // Try to load from localStorage first (v0 migration)
    let theme = loadV1Theme()
    let migratedFromLegacy = false
    if (!theme) {
      // Load from backend
      const themeData = await getCurrentTheme()
      if (themeData) {
        theme = deserializeV0(themeData)
      }
    } else {
      // Legacy localStorage theme is a one-shot migration source; otherwise it
      // would shadow any later backend updates and the UI would appear to
      // "revert" on reload because saveCurrentTheme only persists to backend.
      migratedFromLegacy = true
    }
    const loadedFromDefault = !theme
    if (!theme) {
      theme = getDefaultTheme()
    }

    normalizeThemeColors(theme)
    let needsSave = syncDefaultBackgroundMusic(theme)

    const hasStorage = typeof localStorage !== 'undefined'
    const seeded = hasStorage && localStorage.getItem(DEFAULT_BACKGROUND_MUSIC_SEEDED_KEY) === '1'
    if (!seeded) {
      if (theme.backgroundMusic.length === 0) {
        theme.backgroundMusic.push(getDefaultBackgroundMusic())
        needsSave = true
      }
      if (hasStorage) {
        localStorage.setItem(DEFAULT_BACKGROUND_MUSIC_SEEDED_KEY, '1')
      }
    }

    currentTheme.value = theme

    if (migratedFromLegacy || loadedFromDefault || needsSave) {
      // Persist the migrated or newly seeded default theme to the backend, then
      // clear legacy localStorage entries so future loads come from backend.
      try {
        await saveCurrentTheme()
        if (migratedFromLegacy) {
          clearLegacyThemeStorage()
        }
      } catch (e) {
        console.error('Failed to migrate legacy theme to backend', e)
      }
    }
  }

  async function saveCurrentTheme() {
    const serialized = serialize(currentTheme.value)
    // Strip Vue reactive proxies so the data can be structured-cloned over IPC.
    const cloned = JSON.parse(JSON.stringify(serialized))
    await setCurrentTheme(cloned)
  }

  async function saveToStore(name: string) {
    // First save current theme
    await saveCurrentTheme()
    // Then save to store
    await saveThemeToStore(name)
    await refreshStoredThemes()
  }

  async function loadFromStore(name: string) {
    const themeData = await loadThemeFromStore(name)
    if (themeData) {
      const theme = deserializeV0(themeData)
      if (theme) {
        // Full replace (not Object.assign) so assets absent from the loaded
        // theme - e.g. background image/font - are cleared instead of lingering
        // from the previous theme and pointing at now-deleted media files.
        normalizeThemeColors(theme)
        syncDefaultBackgroundMusic(theme)
        currentTheme.value = theme
      }
    }
  }

  async function deleteFromStore(name: string) {
    await deleteStoredTheme(name)
    await refreshStoredThemes()
  }

  onMounted(() => {
    loadCurrentTheme()
    refreshStoredThemes()
  })

  const suppressed = ref(false)

  const targetTheme = computed(() =>
    override.value && !suppressed.value ? override.value : currentTheme.value,
  )

  // Always derive dark/light mode from the global theme so switching Light / Dark / System
  // updates Home, Versions, Navbar, and every view consistently even when an instance has a custom theme.json.
  const isDark = useIsDark(currentTheme)
  const dark = computed(() => currentTheme.value.dark)
  const backgroundType = computed(() => targetTheme.value.backgroundType ?? BackgroundType.NONE)
  const blur = computed(() => targetTheme.value.blur?.background ?? 0)
  const blurCard = computed(() => targetTheme.value.blur?.card ?? 22)
  const backgroundImage = computed(() =>
    isDark.value
      ? (targetTheme.value.backgroundImageDark ?? targetTheme.value.backgroundImage)
      : targetTheme.value.backgroundImage,
  )
  const backgroundColorOverlay = computed(() => targetTheme.value.backgroundColorOverlay ?? false)
  const backgroundMusic = computed(() => targetTheme.value.backgroundMusic ?? [])
  const backgroundImageFit = computed(() => targetTheme.value.backgroundImageFit)
  const particleMode = computed(() => targetTheme.value.particleMode ?? ParticleMode.PUSH)
  const blurSidebar = computed(() => targetTheme.value.blur?.sideBar ?? 4)
  const blurAppBar = computed(() => targetTheme.value.blur?.appBar ?? 4)
  const volume = computed(() => targetTheme.value.backgroundVolume ?? 0)
  const colors = computed(() => targetTheme.value.colors)
  const appBarColor = computed(() =>
    isDark.value ? colors.value.darkAppBarColor : (colors.value.lightAppBarColor ?? ''),
  )
  const sideBarColor = computed(() =>
    isDark.value ? colors.value.darkSideBarColor : (colors.value.lightSideBarColor ?? ''),
  )
  const primaryColor = computed(() =>
    isDark.value ? colors.value.darkPrimaryColor : (colors.value.lightPrimaryColor ?? ''),
  )
  const backgroundColor = computed(() =>
    isDark.value ? colors.value.darkBackground : (colors.value.lightBackground ?? ''),
  )
  const infoColor = computed(() =>
    isDark.value ? colors.value.darkInfoColor : (colors.value.lightInfoColor ?? ''),
  )
  const errorColor = computed(() =>
    isDark.value ? colors.value.darkErrorColor : (colors.value.lightErrorColor ?? ''),
  )
  const warningColor = computed(() =>
    isDark.value ? colors.value.darkWarningColor : (colors.value.lightWarningColor ?? ''),
  )
  const successColor = computed(() =>
    isDark.value ? colors.value.darkSuccessColor : (colors.value.lightSuccessColor ?? ''),
  )
  const accentColor = computed(() =>
    isDark.value ? colors.value.darkAccentColor : (colors.value.lightAccentColor ?? ''),
  )
  const cardColor = computed(() =>
    isDark.value ? colors.value.darkCardColor : (colors.value.lightCardColor ?? ''),
  )
  const font = computed(() => targetTheme.value.font)
  const fontSize = computed(() => targetTheme.value.fontSize ?? 16)
  const borderRadiusEnabled = computed(() => targetTheme.value.borderRadiusEnabled ?? true)
  const customCssEnabled = computed({
    get: () => currentTheme.value.customCssEnabled ?? false,
    set: (v: boolean) => {
      currentTheme.value.customCssEnabled = v
      saveCurrentTheme()
    },
  })
  watch(
    isDark,
    (dark) => {
      framework.change(dark ? 'dark' : 'light')
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', dark)
        document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
      }
    },
    { immediate: true },
  )

  watch(
    primaryColor,
    (newColor) => {
      framework.themes.value[framework.global.name.value].colors.primary = newColor
    },
    { immediate: true },
  )
  watch(
    accentColor,
    (newColor) => {
      ;(framework.themes.value[framework.global.name.value].colors as any).accent = newColor
    },
    { immediate: true },
  )
  watch(
    infoColor,
    (newColor) => {
      framework.themes.value[framework.global.name.value].colors.info = newColor
    },
    { immediate: true },
  )
  watch(
    errorColor,
    (newColor) => {
      framework.themes.value[framework.global.name.value].colors.error = newColor
    },
    { immediate: true },
  )
  watch(
    successColor,
    (newColor) => {
      framework.themes.value[framework.global.name.value].colors.success = newColor
    },
    { immediate: true },
  )
  watch(
    warningColor,
    (newColor) => {
      framework.themes.value[framework.global.name.value].colors.warning = newColor
    },
    { immediate: true },
  )

  const fontFace = computed(() =>
    font.value?.url
      ? `@font-face {
    font-family: 'custom';
    src: url('${font.value?.url}');
  }`
      : '',
  )
  useStyleTag(
    computed(
      () => `
  ${fontFace.value}
  html {
    font-size: ${fontSize.value}px;
  }
  .v-application {
    font-family: 'custom', 'Roboto', sans-serif;
  }
  `,
    ),
    {
      immediate: true,
      id: 'font-style' },
  )

  useStyleTag(
    computed(
      () => `
  :root {
    --color-primary: ${primaryColor.value};
    --color-accent: ${accentColor.value};
    --color-info: ${infoColor.value};
    --color-error: ${errorColor.value};
    --color-success: ${successColor.value};
    --color-warning: ${warningColor.value};
    --color-border: ${isDark.value ? 'hsla(0, 0%, 100%, .12)' : 'rgba(15, 23, 42, 0.12)'};
    --color-highlight-bg: ${isDark.value ? 'hsla(0, 0%, 100%, .12)' : 'rgba(2, 132, 199, 0.10)'};
    --color-secondary-text: ${isDark.value ? 'rgba(156, 163, 175, 1)' : 'rgba(51, 65, 85, 0.85)'};
    --color-sidebar-bg: ${sideBarColor.value};
    --color-appbar-bg: ${appBarColor.value};
    --color-card-bg: ${cardColor.value};
    --color-bg: ${backgroundColor.value};
    --blur-card: ${blurCard.value}px;
    --blur-sidebar: ${blurSidebar.value}px;
    --frost-glass-bg: ${isDark.value ? 'rgba(15, 23, 42, 0.65)' : 'rgba(255, 255, 255, 0.84)'};
    --frost-pill-bg: ${isDark.value ? 'rgba(15, 23, 42, 0.55)' : 'rgba(255, 255, 255, 0.84)'};
    --frost-pill-hover-bg: ${isDark.value ? 'rgba(15, 23, 42, 0.72)' : 'rgba(255, 255, 255, 0.96)'};
    --frost-glass-border: ${isDark.value ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.12)'};
    --frost-glass-shadow: ${isDark.value
      ? '0 8px 24px -4px rgba(0, 0, 0, 0.35), inset 0 1px 1px 0 rgba(255, 255, 255, 0.22)'
      : '0 10px 26px -6px rgba(15, 23, 42, 0.13), inset 0 1px 0 0 rgba(255, 255, 255, 0.92)'};
    --frost-text: ${isDark.value ? '#f8fafc' : '#0f172a'};
    --frost-text-muted: ${isDark.value ? 'rgba(226, 232, 240, 0.72)' : 'rgba(51, 65, 85, 0.82)'};
    --frost-chip-bg: ${isDark.value ? 'rgba(255, 255, 255, 0.12)' : 'rgba(2, 132, 199, 0.10)'};
    --frost-chip-border: ${isDark.value ? 'rgba(255, 255, 255, 0.15)' : 'rgba(2, 132, 199, 0.24)'};
  }

  html, body {
    background-color: var(--color-bg);
    color: var(--frost-text);
  }

  .v-application {
    background-color: transparent;
  }
  .v-application.dark {
    background-color: transparent;
  }
  .theme--light.v-application{
    background-color: transparent;
  }
  `,
    ),
  )

  return {
    suppressed,
    storedThemes,
    isDark,
    dark,
    currentTheme,
    backgroundImage,
    backgroundImageFit,
    backgroundMusic,
    backgroundType,
    particleMode,
    blurSidebar,
    blurAppBar,
    blurCard,
    volume,
    blur,
    backgroundColorOverlay,
    appBarColor,
    sideBarColor,
    primaryColor,
    backgroundColor,
    infoColor,
    errorColor,
    warningColor,
    successColor,
    accentColor,
    cardColor,
    font,
    fontSize,
    borderRadiusEnabled,
    customCssEnabled,
    saveCurrentTheme,
    saveToStore,
    loadFromStore,
    deleteFromStore,
    refreshStoredThemes,
    serialize }
}
