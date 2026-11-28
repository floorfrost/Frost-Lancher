import { describe, expect, it } from 'vitest'
import { SKIN_ANIMATION_OPTIONS } from './userSkinAnimation'

describe('SKIN_ANIMATION_OPTIONS', () => {
  it('includes all five stances with unique ids and subtitles', () => {
    const ids = SKIN_ANIMATION_OPTIONS.map((opt) => opt.id)
    expect(ids).toEqual(['gojo', 'frost', 'slayer', 'ender', 'jett'])
    expect(new Set(ids).size).toBe(5)
    for (const opt of SKIN_ANIMATION_OPTIONS) {
      expect(opt.subtitle.length).toBeGreaterThan(0)
      expect(opt.accentHex).toMatch(/^#[0-9a-f]{6}$/i)
    }
  })
})
