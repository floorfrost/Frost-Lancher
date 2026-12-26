import { describe, expect, test } from 'vitest'
import {
  INSTANCE_BACKGROUND_PRESETS,
  PRESET_URI_PREFIX,
  clearThumbnailBackgroundCache,
  createPresetMediaData,
  getDefaultPresetForInstance,
  getInstanceBackgroundPresetById,
  getInstanceBackgroundPresetByUri,
  getThumbnailBackgroundUrl,
  resolveAppBackgroundMedia,
  resolveInstanceBackgroundUrl,
} from './instanceBackgroundPresets'

describe('instanceBackgroundPresets', () => {
  test('bundles at least 25 unique presets with valid categories', () => {
    expect(INSTANCE_BACKGROUND_PRESETS.length).toBeGreaterThanOrEqual(25)
    const ids = new Set(INSTANCE_BACKGROUND_PRESETS.map((p) => p.id))
    const files = new Set(INSTANCE_BACKGROUND_PRESETS.map((p) => p.file))
    expect(ids.size).toBe(INSTANCE_BACKGROUND_PRESETS.length)
    expect(files.size).toBe(INSTANCE_BACKGROUND_PRESETS.length)
  })

  test('resolves frost-preset:// URIs round-trip without touching external URLs', () => {
    const first = INSTANCE_BACKGROUND_PRESETS[0]
    const media = createPresetMediaData(first.id)
    expect(media.url).toBe(`${PRESET_URI_PREFIX}${first.id}`)
    expect(media.type).toBe('image')
    expect(getInstanceBackgroundPresetById(first.id)?.id).toBe(first.id)
    expect(getInstanceBackgroundPresetByUri(media.url)?.id).toBe(first.id)
    expect(resolveInstanceBackgroundUrl(media.url)).toBe(first.url)
    expect(resolveInstanceBackgroundUrl('http://launcher/theme-media/custom.png')).toBe(
      'http://launcher/theme-media/custom.png',
    )
  })

  test('assigns distinct default drop wallpapers across common Minecraft versions', () => {
    const v262 = getDefaultPresetForInstance({ runtime: { minecraft: '26.2' } })
    const v263 = getDefaultPresetForInstance({ runtime: { minecraft: '26.3' } })
    const v264 = getDefaultPresetForInstance({ runtime: { minecraft: '26.4.1', horizon: 'nightly' }, edition: 'horizon' })
    const v121 = getDefaultPresetForInstance({ runtime: { minecraft: '1.21.11' } })

    expect(v262.id).toBe('chaos-cubed')
    expect(v263.id).toBe('wilderness-bound')
    expect(v264.id).toBe('deep-freeze')
    expect(v121.id).toBe('mounts-of-mayhem')

    const picked = new Set([v262.id, v263.id, v264.id, v121.id])
    expect(picked.size).toBe(4)
  })

  test('thumbnail helper safely passes through data/blob/empty URLs and non-bitmap environments', () => {
    clearThumbnailBackgroundCache()
    expect(getThumbnailBackgroundUrl('')).toBe('')
    expect(getThumbnailBackgroundUrl('data:image/png;base64,abc')).toBe('data:image/png;base64,abc')
    expect(getThumbnailBackgroundUrl('blob:https://example.com/123')).toBe('blob:https://example.com/123')
    expect(getThumbnailBackgroundUrl('http://launcher/theme-media/custom.png')).toBe(
      'http://launcher/theme-media/custom.png',
    )
  })

  test('keeps OneClient preset artwork and default video when an instance theme uses backgroundType none', () => {
    const inst = { name: 'Frost cilent 1.21.11', runtime: { minecraft: '1.21.11' } }
    const expectedPreset = getDefaultPresetForInstance(inst).url

    expect(
      resolveAppBackgroundMedia({
        isAndroid: false,
        effectiveShell: true,
        perInstanceBgEnabled: true,
        backgroundType: 'none',
        activeInstance: inst,
        defaultVideoUrl: 'bg1.mp4',
      }),
    ).toEqual({
      displayImageUrl: expectedPreset,
      effectiveVideo: '',
    })

    expect(
      resolveAppBackgroundMedia({
        isAndroid: false,
        effectiveShell: true,
        perInstanceBgEnabled: false,
        backgroundType: 'none',
        activeInstance: inst,
        defaultVideoUrl: 'bg1.mp4',
      }),
    ).toEqual({
      displayImageUrl: '',
      effectiveVideo: 'bg1.mp4',
    })

    expect(
      resolveAppBackgroundMedia({
        isAndroid: false,
        effectiveShell: false,
        perInstanceBgEnabled: false,
        backgroundType: 'none',
        activeInstance: inst,
        defaultVideoUrl: 'bg1.mp4',
      }),
    ).toEqual({
      displayImageUrl: '',
      effectiveVideo: '',
    })

    expect(
      resolveAppBackgroundMedia({
        isAndroid: false,
        effectiveShell: true,
        perInstanceBgEnabled: true,
        backgroundType: 'particle',
        activeInstance: inst,
        defaultVideoUrl: 'bg1.mp4',
      }),
    ).toEqual({
      displayImageUrl: '',
      effectiveVideo: '',
    })
  })
})
