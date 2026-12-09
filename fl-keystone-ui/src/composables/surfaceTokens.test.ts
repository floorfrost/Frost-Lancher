import { describe, expect, it, vi } from 'vitest'
import {
  DARK_SURFACE_MODE_TOKENS,
  LIGHT_SURFACE_MODE_TOKENS,
  useSurfaceTokens,
} from './surfaceTokens'

describe('useSurfaceTokens.applyThemeMode', () => {
  it('switches surface, card, panel, and row tokens between dark and light palettes', () => {
    const props = new Map<string, string>()
    vi.stubGlobal('document', {
      documentElement: {
        style: {
          setProperty: (k: string, v: string) => props.set(k, v),
        },
      },
    })

    const tokens = useSurfaceTokens()
    tokens.applyThemeMode(false)
    expect(tokens.bg.value).toBe(LIGHT_SURFACE_MODE_TOKENS.bg)
    expect(tokens.cardSubsectionBg.value).toBe(LIGHT_SURFACE_MODE_TOKENS.cardSubsectionBg)
    expect(tokens.cardRowBg.value).toBe(LIGHT_SURFACE_MODE_TOKENS.cardRowBg)
    expect(tokens.panelBg.value).toBe(LIGHT_SURFACE_MODE_TOKENS.panelBg)
    expect(tokens.cardClickableBg.value).toBe(LIGHT_SURFACE_MODE_TOKENS.cardClickableBg)

    tokens.applyThemeMode(true)
    expect(tokens.bg.value).toBe(DARK_SURFACE_MODE_TOKENS.bg)
    expect(tokens.cardSubsectionBg.value).toBe(DARK_SURFACE_MODE_TOKENS.cardSubsectionBg)

    vi.unstubAllGlobals()
  })
})
