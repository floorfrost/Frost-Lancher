import { describe, expect, it } from 'vitest'
import { isStandardCapeSize } from './animatedCape'
import {
  BUILTIN_CAPES,
  FROST_CUSTOM_CAPES_STORAGE_KEY,
  isAnimatedCapeUrl,
  toggleCapeSelection,
  toPortableSkinUrl,
} from './frostCosmetics'

describe('frostCosmetics', () => {
  it('toggles equipped custom cape selection cleanly', () => {
    expect(toggleCapeSelection(undefined, 'cape-1')).toBe('cape-1')
    expect(toggleCapeSelection('cape-1', 'cape-2')).toBe('cape-2')
    expect(toggleCapeSelection('cape-2', 'cape-2')).toBeUndefined()
  })

  it('does not pre-populate any built-in Frost capes and uses clean v2 storage key', () => {
    expect(BUILTIN_CAPES).toEqual([])
    expect(FROST_CUSTOM_CAPES_STORAGE_KEY).toBe('frost_custom_capes_v2')
  })

  it('detects animated GIF cape URLs and data URIs', () => {
    expect(isAnimatedCapeUrl('data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==')).toBe(true)
    expect(isAnimatedCapeUrl('https://example.com/cape.gif?v=1')).toBe(true)
    expect(isAnimatedCapeUrl('data:image/png;base64,iVBORw0KGgo=')).toBe(false)
    expect(isAnimatedCapeUrl(undefined)).toBe(false)
  })

  it('preserves data URLs and remote HTTPS URLs in toPortableSkinUrl', async () => {
    const dataUrl = 'data:image/png;base64,abc'
    const remoteUrl = 'https://textures.minecraft.net/texture/1234'
    await expect(toPortableSkinUrl(dataUrl)).resolves.toBe(dataUrl)
    await expect(toPortableSkinUrl(remoteUrl)).resolves.toBe(remoteUrl)
    await expect(toPortableSkinUrl(undefined)).resolves.toBeUndefined()
  })

  it('identifies standard Minecraft cape dimensions', () => {
    expect(isStandardCapeSize(64, 32)).toBe(true)
    expect(isStandardCapeSize(128, 64)).toBe(true)
    expect(isStandardCapeSize(22, 17)).toBe(true)
    expect(isStandardCapeSize(46, 22)).toBe(true)
    expect(isStandardCapeSize(200, 300)).toBe(false)
    expect(isStandardCapeSize(0, 0)).toBe(false)
  })
})
