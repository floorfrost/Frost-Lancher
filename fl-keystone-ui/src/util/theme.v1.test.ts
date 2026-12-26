import { describe, expect, test } from 'vitest'
import {
  DEFAULT_BACKGROUND_MUSIC_NAME,
  getBackgroundMusicDisplayName,
  getDefaultBackgroundMusic,
  getDefaultTheme,
  isDefaultBackgroundMusicUrl,
  syncDefaultBackgroundMusic,
  upgradeLegacyLightColors,
} from '../composables/theme'
import { deserialize, serialize } from './theme.v1'

describe('theme.v1 round-trip', () => {
  test('preserves muted background volume (0)', () => {
    const theme = getDefaultTheme()
    theme.backgroundVolume = 0
    const restored = deserialize(serialize(theme))
    expect(restored.backgroundVolume).toBe(0)
  })

  test('preserves zero blur values', () => {
    const theme = getDefaultTheme()
    theme.blur = { background: 0, card: 0, appBar: 0, sideBar: 0 }
    const restored = deserialize(serialize(theme))
    expect(restored.blur.background).toBe(0)
    expect(restored.blur.card).toBe(0)
    expect(restored.blur.appBar).toBe(0)
    expect(restored.blur.sideBar).toBe(0)
  })

  test('preserves backgroundColorOverlay = false', () => {
    const theme = getDefaultTheme()
    theme.backgroundColorOverlay = false
    const restored = deserialize(serialize(theme))
    expect(restored.backgroundColorOverlay).toBe(false)
  })

  test('preserves non-zero values', () => {
    const theme = getDefaultTheme()
    theme.backgroundVolume = 0.5
    theme.blur = { background: 3, card: 20, appBar: 4, sideBar: 5 }
    theme.backgroundColorOverlay = true
    const restored = deserialize(serialize(theme))
    expect(restored.backgroundVolume).toBe(0.5)
    expect(restored.blur.background).toBe(3)
    expect(restored.blur.card).toBe(20)
    expect(restored.blur.appBar).toBe(4)
    expect(restored.blur.sideBar).toBe(5)
    expect(restored.backgroundColorOverlay).toBe(true)
  })

  test('round-trips dark mode values', () => {
    for (const dark of [true, false, 'system'] as const) {
      const theme = getDefaultTheme()
      theme.dark = dark
      const restored = deserialize(serialize(theme))
      expect(restored.dark).toBe(dark)
    }
  })

  test('preserves colors', () => {
    const theme = getDefaultTheme()
    theme.colors.darkPrimaryColor = '#abcdef'
    const restored = deserialize(serialize(theme))
    expect(restored.colors.darkPrimaryColor).toBe('#abcdef')
  })

  test('includes Acoustic Fury as default background music and round-trips it', () => {
    const theme = getDefaultTheme()
    const defaultTrack = getDefaultBackgroundMusic()
    expect(theme.backgroundMusic).toEqual([defaultTrack])
    expect(defaultTrack.type).toBe('audio')
    expect(defaultTrack.mimeType).toBe('audio/mpeg')
    expect(getBackgroundMusicDisplayName(defaultTrack.url)).toBe(DEFAULT_BACKGROUND_MUSIC_NAME)

    const restored = deserialize(serialize(theme))
    expect(restored.backgroundMusic).toEqual([defaultTrack])
  })

  test('recognizes and remaps hashed built-in Acoustic Fury asset URLs without touching custom tracks', () => {
    const defaultTrack = getDefaultBackgroundMusic()
    expect(isDefaultBackgroundMusicUrl('assets/Acoustic%20Fury-C9ab1234.mp3')).toBe(true)
    expect(isDefaultBackgroundMusicUrl('http://xmcl.runtime/assets/Acoustic%20Fury-BeTY_UIf.mp3')).toBe(true)
    expect(isDefaultBackgroundMusicUrl('http://localhost:3000/assets/Acoustic%20Fury.mp3')).toBe(true)
    expect(getBackgroundMusicDisplayName('assets/Acoustic%20Fury-C9ab1234.mp3')).toBe(DEFAULT_BACKGROUND_MUSIC_NAME)
    expect(getBackgroundMusicDisplayName('http://xmcl.runtime/assets/Acoustic%20Fury-BeTY_UIf.mp3')).toBe(DEFAULT_BACKGROUND_MUSIC_NAME)
    expect(isDefaultBackgroundMusicUrl('http://launcher/theme-media/Acoustic%20Fury.mp3')).toBe(false)
    expect(isDefaultBackgroundMusicUrl('https://example.com/Acoustic%20Fury.mp3')).toBe(false)

    const theme = getDefaultTheme()
    theme.backgroundMusic = [
      { url: 'http://xmcl.runtime/assets/Acoustic%20Fury-BeTY_UIf.mp3', type: 'audio', mimeType: 'audio/mpeg' },
      { url: 'http://launcher/theme-media/Custom.mp3', type: 'audio', mimeType: 'audio/mpeg' },
    ]
    expect(syncDefaultBackgroundMusic(theme)).toBe(true)
    expect(theme.backgroundMusic[0].url).toBe(defaultTrack.url)
    expect(theme.backgroundMusic[1].url).toBe('http://launcher/theme-media/Custom.mp3')

    const customOnly = getDefaultTheme()
    customOnly.backgroundMusic = [
      { url: 'http://launcher/theme-media/Custom.mp3', type: 'audio', mimeType: 'audio/mpeg' },
    ]
    expect(syncDefaultBackgroundMusic(customOnly)).toBe(true)
    expect(customOnly.backgroundMusic.map((m) => m.url)).toEqual([
      defaultTrack.url,
      'http://launcher/theme-media/Custom.mp3',
    ])
    expect(syncDefaultBackgroundMusic(customOnly)).toBe(false)
  })

  test('upgrades untouched legacy dark-navy light-mode defaults to bright daylight colors without overwriting custom colors', () => {
    const legacy = getDefaultTheme()
    legacy.colors.lightAppBarColor = '#0c1529cc'
    legacy.colors.lightSideBarColor = '#0c1529b3'
    legacy.colors.lightBackground = '#03071277'
    legacy.colors.lightCardColor = '#0b1329b3'

    expect(upgradeLegacyLightColors(legacy)).toBe(true)
    const freshDefaults = getDefaultTheme().colors
    expect(legacy.colors.lightAppBarColor).toBe(freshDefaults.lightAppBarColor)
    expect(legacy.colors.lightSideBarColor).toBe(freshDefaults.lightSideBarColor)
    expect(legacy.colors.lightBackground).toBe(freshDefaults.lightBackground)
    expect(legacy.colors.lightCardColor).toBe(freshDefaults.lightCardColor)

    const custom = getDefaultTheme()
    custom.colors.lightBackground = '#fafafaff'
    custom.colors.lightCardColor = '#fefefecc'
    expect(upgradeLegacyLightColors(custom)).toBe(false)
    expect(custom.colors.lightBackground).toBe('#fafafaff')
    expect(custom.colors.lightCardColor).toBe('#fefefecc')
  })
})
