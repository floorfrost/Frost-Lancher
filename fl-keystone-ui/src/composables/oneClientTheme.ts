import { useLocalStorage } from '@vueuse/core'
import { computed, inject, ref, watchEffect } from 'vue'
import { useTheme as useVuetifyTheme } from 'vuetify'
import { buildOneClientCursors } from './oneClientCursor'
import { IS_ANDROID } from './platformTarget'
import { kTheme } from './theme'

export type OneClientThemeMode = 'light' | 'dark' | 'system'

export interface OneClientPalette {
  light: boolean
  page: string
  pageElevated: string
  card: string
  component: string
  border: string
  text: string
  textSecondary: string
  accent: string
}

export interface OneClientThemeVariant {
  id: string
  name: string
  radiusScale: number
  font: string
  monoFont: string
  pixelFontSize?: number
  pixelIcons: boolean
  colors: OneClientPalette
}

export interface OneClientThemeFamily {
  id: string
  familyName: string
  builtin: boolean
  dark: OneClientThemeVariant
  light: OneClientThemeVariant
}

export interface OneClientAppearancePrefs {
  familyId: string
  accentColor: string | null
  parallaxBackground: boolean
  animationsEnabled: boolean
}

export const ONECLIENT_DEFAULT_FONTS = ['Inter', 'Poppins', 'JetBrains Mono', 'Minecraft'] as const

const POLYGLASS_DARK: OneClientThemeVariant = {
  id: 'dark',
  name: 'PolyGlass Dark',
  radiusScale: 1,
  font: 'Inter',
  monoFont: 'JetBrains Mono',
  pixelIcons: false,
  colors: {
    light: false,
    page: '#11171C',
    pageElevated: '#151C22',
    card: '#1A2229',
    component: '#1E2730',
    border: '#FFFFFF1A',
    text: '#D5DBFF',
    textSecondary: '#8A91A6',
    accent: '#2B4BFF',
  },
}

const POLYGLASS_LIGHT: OneClientThemeVariant = {
  id: 'light',
  name: 'PolyGlass Light',
  radiusScale: 1,
  font: 'Inter',
  monoFont: 'JetBrains Mono',
  pixelIcons: false,
  colors: {
    light: true,
    page: '#D0D7F3',
    pageElevated: '#D9E0F7',
    card: '#E3EAFB',
    component: '#EBF2FF',
    border: '#A3A3A34D',
    text: '#0F172A',
    textSecondary: '#4E5661',
    accent: '#2B4BFF',
  },
}

const MINECRAFT_DARK: OneClientThemeVariant = {
  id: 'minecraft-dark',
  name: 'Minecraft Dark',
  radiusScale: 0,
  font: 'Minecraft',
  monoFont: 'Minecraft',
  pixelFontSize: 10,
  pixelIcons: true,
  colors: {
    light: false,
    page: '#11171C',
    pageElevated: '#171F24',
    card: '#1A2229',
    component: '#1E262B',
    border: '#FFFFFF1A',
    text: '#D5DBFF',
    textSecondary: '#757883',
    accent: '#2B4BFF',
  },
}

const MINECRAFT_LIGHT: OneClientThemeVariant = {
  id: 'minecraft-light',
  name: 'Minecraft Light',
  radiusScale: 0,
  font: 'Minecraft',
  monoFont: 'Minecraft',
  pixelFontSize: 10,
  pixelIcons: true,
  colors: {
    light: true,
    page: '#E8EDFF',
    pageElevated: '#DCE2F9',
    card: '#F5F8FF',
    component: '#D0D7F3',
    border: '#A3A3A34D',
    text: '#000000',
    textSecondary: '#4E5661',
    accent: '#2B4BFF',
  },
}

export const BUILTIN_ONECLIENT_FAMILIES: OneClientThemeFamily[] = [
  {
    id: 'polyglass',
    familyName: 'PolyGlass',
    builtin: true,
    dark: POLYGLASS_DARK,
    light: POLYGLASS_LIGHT,
  },
  {
    id: 'minecraft',
    familyName: 'Minecraft',
    builtin: true,
    dark: MINECRAFT_DARK,
    light: MINECRAFT_LIGHT,
  },
]

const CUSTOM_THEMES_STORAGE_KEY = 'frost_oneclient_custom_themes_v1'
const PREFS_STORAGE_KEY = 'frost_oneclient_appearance_prefs_v1'

const DEFAULT_PREFS: OneClientAppearancePrefs = {
  familyId: 'polyglass',
  accentColor: null,
  parallaxBackground: true,
  animationsEnabled: true,
}

const customFamiliesStore = useLocalStorage<OneClientThemeFamily[]>(CUSTOM_THEMES_STORAGE_KEY, [], {
  writeDefaults: false,
})

const prefsStore = useLocalStorage<OneClientAppearancePrefs>(PREFS_STORAGE_KEY, { ...DEFAULT_PREFS }, {
  writeDefaults: false,
  mergeDefaults: true,
})

const livePreviewVariant = ref<OneClientThemeVariant | null>(null)

export function stripVariantSuffix(name: string): string {
  return name
    .split(/\s+/)
    .filter(w => w !== 'Dark' && w !== 'Light')
    .join(' ')
    .trim()
}

export function variantNameFor(familyName: string, light: boolean): string {
  return `${familyName.trim()} ${light ? 'Light' : 'Dark'}`.trim()
}

export function parseHexRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, '')
  if (!/^[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(clean)) return null
  const r = parseInt(clean.slice(0, 2), 16)
  const g = parseInt(clean.slice(2, 4), 16)
  const b = parseInt(clean.slice(4, 6), 16)
  return [r, g, b]
}

export function parseHexAlpha(hex: string): number {
  const clean = hex.trim().replace(/^#/, '')
  if (/^[0-9a-fA-F]{8}$/.test(clean)) {
    return parseInt(clean.slice(6, 8), 16)
  }
  return 255
}

export function formatHexRgb(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)))
  return `#${clamp(r).toString(16).padStart(2, '0')}${clamp(g).toString(16).padStart(2, '0')}${clamp(b).toString(16).padStart(2, '0')}`.toUpperCase()
}

export function formatHexRgba(hexRgb: string, alpha255: number): string {
  const rgb = parseHexRgb(hexRgb) ?? [255, 255, 255]
  const a = Math.max(0, Math.min(255, Math.round(alpha255)))
  const base = formatHexRgb(rgb[0], rgb[1], rgb[2])
  return a === 255 ? base : `${base}${a.toString(16).padStart(2, '0').toUpperCase()}`
}

export function hexToCssRgba(hex: string, overrideAlpha?: number): string {
  const rgb = parseHexRgb(hex)
  if (!rgb) return hex
  const alpha = overrideAlpha !== undefined ? overrideAlpha : parseHexAlpha(hex) / 255
  if (alpha >= 0.999) return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Number(alpha.toFixed(3))})`
}

function mixHex(hexA: string, hexB: string, ratio: number): string {
  const a = parseHexRgb(hexA) ?? [0, 0, 0]
  const b = parseHexRgb(hexB) ?? [0, 0, 0]
  return formatHexRgb(
    a[0] + (b[0] - a[0]) * ratio,
    a[1] + (b[1] - a[1]) * ratio,
    a[2] + (b[2] - a[2]) * ratio,
  )
}

function contrastTextOn(hex: string): string {
  const rgb = parseHexRgb(hex)
  if (!rgb) return '#FFFFFF'
  const linear = (c: number) => {
    const v = c / 255
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
  }
  const lum = 0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2])
  return lum > 0.36 ? '#0F172A' : '#FFFFFF'
}

function slugifyId(name: string, existingIds: Set<string>): string {
  const raw = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'custom'
  let candidate = raw
  let i = 2
  while (existingIds.has(candidate)) {
    candidate = `${raw}-${i}`
    i++
  }
  return candidate
}

function uniqueFamilyName(base: string, existingNames: Set<string>): string {
  const trimmed = base.trim() || 'My theme'
  if (!existingNames.has(trimmed.toLowerCase())) return trimmed
  let i = 2
  while (existingNames.has(`${trimmed} ${i}`.toLowerCase())) {
    i++
  }
  return `${trimmed} ${i}`
}

function cloneVariant(v: OneClientThemeVariant): OneClientThemeVariant {
  return {
    ...v,
    colors: { ...v.colors },
  }
}

export function cloneFamily(f: OneClientThemeFamily): OneClientThemeFamily {
  return {
    ...f,
    dark: cloneVariant(f.dark),
    light: cloneVariant(f.light),
  }
}

function toOneLauncherExportVariant(v: OneClientThemeVariant) {
  return {
    name: v.name,
    radius_scale: v.radiusScale,
    font: v.font,
    mono_font: v.monoFont,
    ...(v.pixelFontSize ? { pixel_font_size: v.pixelFontSize } : {}),
    ...(v.pixelIcons ? { pixel_icons: true } : {}),
    colors: {
      light: v.colors.light,
      page: v.colors.page,
      page_elevated: v.colors.pageElevated,
      card: v.colors.card,
      component: v.colors.component,
      border: v.colors.border,
      text: v.colors.text,
      text_secondary: v.colors.textSecondary,
      accent: v.colors.accent,
    },
  }
}

function normalizeImportedVariant(raw: any): OneClientThemeVariant | null {
  if (!raw || typeof raw !== 'object' || !raw.colors || typeof raw.colors !== 'object') {
    return null
  }
  const c = raw.colors
  const isLight = Boolean(c.light)
  const fallback = isLight ? POLYGLASS_LIGHT : POLYGLASS_DARK
  return {
    id: String(raw.id || (isLight ? 'custom-light' : 'custom-dark')),
    name: String(raw.name || (isLight ? 'Custom Light' : 'Custom Dark')),
    radiusScale: typeof raw.radius_scale === 'number'
      ? raw.radius_scale
      : (typeof raw.radiusScale === 'number' ? raw.radiusScale : 1),
    font: String(raw.font || 'Inter'),
    monoFont: String(raw.mono_font || raw.monoFont || 'JetBrains Mono'),
    pixelFontSize: typeof raw.pixel_font_size === 'number'
      ? raw.pixel_font_size
      : (typeof raw.pixelFontSize === 'number' ? raw.pixelFontSize : undefined),
    pixelIcons: Boolean(raw.pixel_icons ?? raw.pixelIcons),
    colors: {
      light: isLight,
      page: String(c.page || fallback.colors.page),
      pageElevated: String(c.page_elevated || c.pageElevated || fallback.colors.pageElevated),
      card: String(c.card || fallback.colors.card),
      component: String(c.component || fallback.colors.component),
      border: String(c.border || fallback.colors.border),
      text: String(c.text || fallback.colors.text),
      textSecondary: String(c.text_secondary || c.textSecondary || fallback.colors.textSecondary),
      accent: String(c.accent || fallback.colors.accent),
    },
  }
}

export function useOneClientTheme() {
  const themeCtx = inject(kTheme, undefined)

  const customFamilies = computed(() =>
    Array.isArray(customFamiliesStore.value) ? customFamiliesStore.value : [],
  )

  const families = computed<OneClientThemeFamily[]>(() => [
    ...BUILTIN_ONECLIENT_FAMILIES,
    ...customFamilies.value,
  ])

  const familyId = computed({
    get: () => {
      const target = prefsStore.value?.familyId || 'polyglass'
      return families.value.some(f => f.id === target) ? target : 'polyglass'
    },
    set: (val: string) => {
      prefsStore.value = { ...DEFAULT_PREFS, ...prefsStore.value, familyId: val }
    },
  })

  const activeFamily = computed<OneClientThemeFamily>(() =>
    families.value.find(f => f.id === familyId.value) ?? BUILTIN_ONECLIENT_FAMILIES[0],
  )

  const mode = computed<OneClientThemeMode>({
    get: () => {
      const d = themeCtx?.dark.value
      if (d === 'system') return 'system'
      return d ? 'dark' : 'light'
    },
    set: (val: OneClientThemeMode) => {
      if (!themeCtx) return
      const nextDark = val === 'system' ? 'system' : val === 'dark'
      if (themeCtx.currentTheme.value) {
        themeCtx.currentTheme.value.dark = nextDark
        void themeCtx.saveCurrentTheme()
      }
    },
  })

  const resolvedIsDark = computed(() => themeCtx?.isDark.value ?? true)

  const accentColor = computed<string | null>({
    get: () => prefsStore.value?.accentColor ?? null,
    set: (val: string | null) => {
      prefsStore.value = { ...DEFAULT_PREFS, ...prefsStore.value, accentColor: val }
    },
  })

  const parallaxBackground = computed<boolean>({
    get: () => prefsStore.value?.parallaxBackground ?? true,
    set: (val: boolean) => {
      prefsStore.value = { ...DEFAULT_PREFS, ...prefsStore.value, parallaxBackground: val }
    },
  })

  const animationsEnabled = computed<boolean>({
    get: () => prefsStore.value?.animationsEnabled ?? true,
    set: (val: boolean) => {
      prefsStore.value = { ...DEFAULT_PREFS, ...prefsStore.value, animationsEnabled: val }
    },
  })

  const activeVariant = computed<OneClientThemeVariant>(() => {
    if (livePreviewVariant.value) return livePreviewVariant.value
    const fam = activeFamily.value
    return resolvedIsDark.value ? fam.dark : fam.light
  })

  const effectiveBrandColor = computed(() =>
    (accentColor.value && parseHexRgb(accentColor.value)) ? accentColor.value : activeVariant.value.colors.accent,
  )

  function allFamilyIdsSet() {
    return new Set(families.value.map(f => f.id))
  }

  function allFamilyNamesSet(exceptId?: string) {
    return new Set(
      families.value
        .filter(f => f.id !== exceptId)
        .map(f => f.familyName.toLowerCase()),
    )
  }

  function selectFamily(id: string) {
    if (families.value.some(f => f.id === id)) {
      familyId.value = id
    }
  }

  function buildNewThemeDraft(): OneClientThemeFamily {
    const famName = uniqueFamilyName('My theme', allFamilyNamesSet())
    const dark = cloneVariant(POLYGLASS_DARK)
    const light = cloneVariant(POLYGLASS_LIGHT)
    dark.id = '__new__-dark'
    dark.name = variantNameFor(famName, false)
    light.id = '__new__-light'
    light.name = variantNameFor(famName, true)
    return {
      id: '__new__',
      familyName: famName,
      builtin: false,
      dark,
      light,
    }
  }

  function createThemeFromPolyglass(): string {
    const draft = buildNewThemeDraft()
    saveEditedFamily(draft)
    return familyId.value
  }

  function duplicateFamily(sourceId: string): string | null {
    const source = families.value.find(f => f.id === sourceId)
    if (!source) return null
    const famName = uniqueFamilyName(`${source.familyName} Copy`, allFamilyNamesSet())
    const id = slugifyId(famName, allFamilyIdsSet())
    const dark = cloneVariant(source.dark)
    const light = cloneVariant(source.light)
    dark.id = `${id}-dark`
    dark.name = variantNameFor(famName, false)
    light.id = `${id}-light`
    light.name = variantNameFor(famName, true)
    const created: OneClientThemeFamily = {
      id,
      familyName: famName,
      builtin: false,
      dark,
      light,
    }
    customFamiliesStore.value = [...customFamilies.value, created]
    return id
  }

  function saveEditedFamily(updated: OneClientThemeFamily) {
    if (updated.builtin) return
    const cleaned = cloneFamily(updated)
    cleaned.familyName = stripVariantSuffix(cleaned.familyName) || 'My theme'
    if (cleaned.id === '__new__') {
      cleaned.id = slugifyId(cleaned.familyName, allFamilyIdsSet())
    }
    cleaned.dark.id = `${cleaned.id}-dark`
    cleaned.light.id = `${cleaned.id}-light`
    cleaned.dark.name = variantNameFor(cleaned.familyName, false)
    cleaned.light.name = variantNameFor(cleaned.familyName, true)
    const exists = customFamilies.value.some(f => f.id === cleaned.id)
    customFamiliesStore.value = exists
      ? customFamilies.value.map(f => (f.id === cleaned.id ? cleaned : f))
      : [...customFamilies.value, cleaned]
    familyId.value = cleaned.id
  }

  function deleteFamily(targetId: string) {
    const next = customFamilies.value.filter(f => f.id !== targetId)
    if (next.length === customFamilies.value.length) return
    customFamiliesStore.value = next
    if (familyId.value === targetId) {
      familyId.value = 'polyglass'
    }
  }

  function exportFamilyJson(targetId: string) {
    const target = families.value.find(f => f.id === targetId)
    if (!target || typeof document === 'undefined') return
    const payload = [
      toOneLauncherExportVariant(target.dark),
      toOneLauncherExportVariant(target.light),
    ]
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${target.id}.json`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  async function importFamilyJsonText(jsonText: string): Promise<string> {
    const parsed = JSON.parse(jsonText)
    const rawList = Array.isArray(parsed) ? parsed : [parsed]
    const variants = rawList.map(normalizeImportedVariant).filter((v): v is OneClientThemeVariant => v !== null)
    if (variants.length === 0 || variants.length > 2) {
      throw new Error('Theme JSON must contain one or two dark/light variants.')
    }
    const rawBaseName = stripVariantSuffix(variants[0].name) || 'Imported Theme'
    const famName = uniqueFamilyName(rawBaseName, allFamilyNamesSet())
    const id = slugifyId(famName, allFamilyIdsSet())

    const darkVar = cloneVariant(variants.find(v => !v.colors.light) ?? {
      ...POLYGLASS_DARK,
      radiusScale: variants[0].radiusScale,
      font: variants[0].font,
      monoFont: variants[0].monoFont,
      pixelFontSize: variants[0].pixelFontSize,
      pixelIcons: variants[0].pixelIcons,
    })
    const lightVar = cloneVariant(variants.find(v => v.colors.light) ?? {
      ...POLYGLASS_LIGHT,
      radiusScale: variants[0].radiusScale,
      font: variants[0].font,
      monoFont: variants[0].monoFont,
      pixelFontSize: variants[0].pixelFontSize,
      pixelIcons: variants[0].pixelIcons,
    })

    darkVar.id = `${id}-dark`
    darkVar.name = variantNameFor(famName, false)
    darkVar.colors.light = false
    lightVar.id = `${id}-light`
    lightVar.name = variantNameFor(famName, true)
    lightVar.colors.light = true

    const created: OneClientThemeFamily = {
      id,
      familyName: famName,
      builtin: false,
      dark: darkVar,
      light: lightVar,
    }
    customFamiliesStore.value = [...customFamilies.value, created]
    familyId.value = id
    return id
  }

  function isFamilyNameTaken(name: string, exceptId: string): boolean {
    const normalized = stripVariantSuffix(name).toLowerCase()
    if (!normalized) return true
    return allFamilyNamesSet(exceptId).has(normalized)
  }

  function setPreviewVariant(variant: OneClientThemeVariant | null) {
    livePreviewVariant.value = variant ? cloneVariant(variant) : null
  }

  function resetAccentColor() {
    accentColor.value = null
  }

  function resetParallaxBackground() {
    parallaxBackground.value = DEFAULT_PREFS.parallaxBackground
  }

  function resetAnimationsEnabled() {
    animationsEnabled.value = DEFAULT_PREFS.animationsEnabled
  }

  return {
    families,
    customFamilies,
    familyId,
    activeFamily,
    activeVariant,
    mode,
    resolvedIsDark,
    accentColor,
    effectiveBrandColor,
    parallaxBackground,
    animationsEnabled,
    selectFamily,
    buildNewThemeDraft,
    createThemeFromPolyglass,
    duplicateFamily,
    saveEditedFamily,
    deleteFamily,
    exportFamilyJson,
    importFamilyJsonText,
    isFamilyNameTaken,
    setPreviewVariant,
    resetAccentColor,
    resetParallaxBackground,
    resetAnimationsEnabled,
  }
}

export function useSyncOneClientTheme() {
  const {
    activeVariant,
    effectiveBrandColor,
    parallaxBackground,
    animationsEnabled,
  } = useOneClientTheme()
  const framework = useVuetifyTheme()
  let lastCursorKey = ''
  let lastStyleKey = ''

  watchEffect(() => {
    if (typeof document === 'undefined' || IS_ANDROID) return
    const variant = activeVariant.value
    const palette = variant.colors
    const brand = effectiveBrandColor.value
    const isLight = palette.light
    const root = document.documentElement

    const styleKey = `${variant.id}|${brand}|${palette.page}|${palette.pageElevated}|${palette.card}|${palette.component}|${palette.border}|${palette.text}|${palette.textSecondary}|${variant.font}|${variant.monoFont}|${variant.radiusScale}|${isLight}`
    if (styleKey !== lastStyleKey) {
      lastStyleKey = styleKey
      const pageCss = hexToCssRgba(palette.page)
      const elevatedCss = hexToCssRgba(palette.pageElevated)
      const cardCss = hexToCssRgba(palette.card)
      const componentCss = hexToCssRgba(palette.component)
      const borderCss = hexToCssRgba(palette.border)
      const borderHoverAlpha = Math.min(0.65, Math.max(0.18, (parseHexAlpha(palette.border) / 255) * 1.8))
      const borderHoverCss = hexToCssRgba(palette.border, borderHoverAlpha)
      const textCss = hexToCssRgba(palette.text)
      const textSecCss = hexToCssRgba(palette.textSecondary)
      const brandHoverHex = mixHex(brand, '#000000', 0.13)
      const onBrandHex = contrastTextOn(brand)
      const brandRgb = parseHexRgb(brand) ?? [43, 75, 255]
      const brandSoftCss = `rgba(${brandRgb[0]}, ${brandRgb[1]}, ${brandRgb[2]}, ${isLight ? 0.16 : 0.22})`
      const ghostBase = isLight ? 'rgba(15, 23, 42, 0.06)' : 'rgba(255, 255, 255, 0.06)'
      const ghostHover = isLight ? 'rgba(15, 23, 42, 0.12)' : 'rgba(255, 255, 255, 0.12)'

      root.style.setProperty('--oc-page', pageCss)
      root.style.setProperty('--oc-page-elevated', elevatedCss)
      root.style.setProperty('--oc-card', cardCss)
      root.style.setProperty('--oc-component', componentCss)
      root.style.setProperty('--oc-border', borderCss)
      root.style.setProperty('--oc-border-hover', borderHoverCss)
      root.style.setProperty('--oc-text', textCss)
      root.style.setProperty('--oc-text-secondary', textSecCss)
      root.style.setProperty('--oc-brand', brand)
      root.style.setProperty('--oc-brand-hover', brandHoverHex)
      root.style.setProperty('--oc-brand-soft', brandSoftCss)
      root.style.setProperty('--oc-on-brand', onBrandHex)
      root.style.setProperty('--oc-ghost', ghostBase)
      root.style.setProperty('--oc-ghost-hover', ghostHover)
      root.style.setProperty('--oc-backdrop', pageCss)
      root.style.setProperty('--oc-font-sans', `'${variant.font}', 'Inter', 'Poppins', 'custom', 'Roboto', sans-serif`)
      root.style.setProperty('--oc-font-mono', `'${variant.monoFont}', 'JetBrains Mono', monospace`)
      root.style.setProperty('--oc-radius-scale', String(variant.radiusScale))

      const scale = variant.radiusScale
      root.style.setProperty('--surface-bg', elevatedCss)
      root.style.setProperty('--surface-border', `1px solid ${borderCss}`)
      root.style.setProperty('--surface-radius', `${Math.round(12 * scale)}px`)
      root.style.setProperty('--card-radius', `${Math.round(12 * scale)}px`)
      root.style.setProperty('--card-subsection-radius', `${Math.round(12 * scale)}px`)
      root.style.setProperty('--card-subsection-bg', elevatedCss)
      root.style.setProperty('--card-subsection-border', `1px solid ${borderCss}`)
      root.style.setProperty('--card-row-bg', cardCss)
      root.style.setProperty('--card-row-border', `1px solid ${borderCss}`)
      root.style.setProperty('--panel-radius', `${Math.round(12 * scale)}px`)
      root.style.setProperty('--panel-bg', elevatedCss)
      root.style.setProperty('--panel-border', `1px solid ${borderCss}`)
      root.style.setProperty('--card-clickable-radius', `${Math.round(12 * scale)}px`)
      root.style.setProperty('--card-clickable-bg', cardCss)
      root.style.setProperty('--card-clickable-border', `1px solid ${borderCss}`)
      root.style.setProperty('--color-primary', brand)

      const cursorKey = `${isLight}|${brand}|${variant.pixelIcons || scale === 0}`
      if (cursorKey !== lastCursorKey) {
        lastCursorKey = cursorKey
        const { defaultCursor, pointerCursor } = buildOneClientCursors({
          isLight,
          accentColor: brand,
          pixel: variant.pixelIcons || scale === 0,
        })
        root.style.setProperty('--oc-cursor-default', defaultCursor)
        root.style.setProperty('--oc-cursor-pointer', pointerCursor)
      }
    }

    root.dataset.ocAnimations = animationsEnabled.value ? 'on' : 'off'
    root.dataset.ocParallax = parallaxBackground.value ? 'on' : 'off'
    root.dataset.ocRadiusScale = String(variant.radiusScale)
    root.dataset.ocThemeFamily = variant.id

    const activeThemeName = framework.global.name.value
    if (framework.themes.value?.[activeThemeName]?.colors?.primary !== brand && framework.themes.value?.[activeThemeName]?.colors) {
      framework.themes.value[activeThemeName].colors.primary = brand
    }
  })
}
