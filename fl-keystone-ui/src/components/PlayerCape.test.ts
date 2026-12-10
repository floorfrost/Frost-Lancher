import { describe, expect, test } from 'vitest'
import { computeCapePreviewStyle } from '../composables/animatedCape'

describe('computeCapePreviewStyle', () => {
  test('scales 64x32 cape sheets cleanly onto the 80x128 (10x16 texel) window', () => {
    const style = computeCapePreviewStyle(64, 32)
    expect(style.transform).toBe('scale(8) translate(-1px, -1px)')
    expect(style.width).toBe('64px')
    expect(style.height).toBe('32px')
    expect(style.maxWidth).toBe('none')
  })

  test('scales cropped 22x17 capes without over-zooming so the full cape face is visible', () => {
    const style = computeCapePreviewStyle(22, 17)
    expect(style.transform).toBe('scale(8) translate(-1px, -1px)')
    expect(style.width).toBe('22px')
    expect(style.height).toBe('17px')
  })

  test('preserves natural texel size for HD 128x64 and 44x34 capes', () => {
    expect(computeCapePreviewStyle(128, 64).transform).toBe('scale(4) translate(-2px, -2px)')
    expect(computeCapePreviewStyle(44, 34).transform).toBe('scale(4) translate(-2px, -2px)')
  })

  test('stretches non-standard custom images cleanly to fill the cape face', () => {
    expect(computeCapePreviewStyle(512, 512)).toEqual({
      width: '100%',
      height: '100%',
      objectFit: 'fill',
    })
  })
})
