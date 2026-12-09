import { describe, expect, test } from 'vitest'
import { getFrostCapeOverride, setFrostCapeOverride } from './frostCapeOverrides'

describe('frostCapeOverrides', () => {
  test('normalizes dashed UUIDs and case-insensitive player names', () => {
    const capeUrl = 'data:image/png;base64,abc123=='
    setFrostCapeOverride('12345678-1234-5678-90AB-CDEF12345678', 'FloorFrost', capeUrl)

    expect(getFrostCapeOverride('123456781234567890abcdef12345678')).toBe(capeUrl)
    expect(getFrostCapeOverride('12345678-1234-5678-90ab-cdef12345678')).toBe(capeUrl)
    expect(getFrostCapeOverride('floorfrost')).toBe(capeUrl)
    expect(getFrostCapeOverride('FloorFrost')).toBe(capeUrl)
  })

  test('clears overrides when capeUrl is undefined', () => {
    setFrostCapeOverride('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', 'TestPlayer', 'data:image/png;base64,xyz')
    expect(getFrostCapeOverride('TestPlayer')).toBeDefined()

    setFrostCapeOverride('aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', 'TestPlayer', undefined)
    expect(getFrostCapeOverride('aaaaaaaabbbbccccddddeeeeeeeeeeee')).toBeUndefined()
    expect(getFrostCapeOverride('TestPlayer')).toBeUndefined()
  })

  test('returns undefined for empty keys', () => {
    expect(getFrostCapeOverride('')).toBeUndefined()
  })
})
