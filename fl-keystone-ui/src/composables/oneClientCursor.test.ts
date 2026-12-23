import { describe, expect, it } from 'vitest'
import { buildOneClientCursors } from './oneClientCursor'

describe('oneClientCursor', () => {
  it('generates smooth OneClient default and pointer cursors with accent color and exact hotspots', () => {
    const dark = buildOneClientCursors({ isLight: false, accentColor: '#2b4bff', pixel: false })
    expect(dark.defaultCursor).toContain('data:image/svg+xml,')
    expect(dark.defaultCursor).toContain(') 3 2, auto')
    expect(dark.defaultCursor).toContain('%232B4BFF')
    expect(dark.pointerCursor).toContain(') 9 2, pointer')
    expect(dark.pointerCursor).toContain('%232B4BFF')
    expect(dark.defaultCursor).not.toContain('7c3aed')
    expect(dark.defaultCursor).not.toContain('38bdf8')

    const light = buildOneClientCursors({ isLight: true, accentColor: '#10b981', pixel: false })
    expect(light.defaultCursor).toContain('%2310B981')
    expect(light.defaultCursor).not.toBe(dark.defaultCursor)
  })

  it('generates crisp pixel-art cursors when pixel mode is enabled', () => {
    const pixel = buildOneClientCursors({ isLight: false, accentColor: '#2B4BFF', pixel: true })
    expect(pixel.defaultCursor).toContain('crispEdges')
    expect(pixel.defaultCursor).toContain(') 2 2, auto')
    expect(pixel.pointerCursor).toContain('crispEdges')
    expect(pixel.pointerCursor).toContain(') 8 2, pointer')
  })

  it('falls back safely on invalid accent hex strings', () => {
    const fallback = buildOneClientCursors({ isLight: false, accentColor: 'not-a-color' })
    expect(fallback.defaultCursor).toContain('%232B4BFF')
  })
})
