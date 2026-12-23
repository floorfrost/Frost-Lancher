import { readFileSync } from 'node:fs'
import { compileStyle, parse } from '@vue/compiler-sfc'
import { describe, expect, it } from 'vitest'

const dialogSfc = readFileSync(new URL('./HomeLaunchStatusDialog.vue', import.meta.url), 'utf8')
const loaderSfc = readFileSync(new URL('../components/AppLoadingCircular.vue', import.meta.url), 'utf8')
const oneClientCss = readFileSync(new URL('../assets/oneclient.css', import.meta.url), 'utf8')

describe('OneClient post-launch loading dialog & circular loader', () => {
  it('compiles styles cleanly and follows OneClient CSS tokens', () => {
    for (const [filename, source] of [
      ['HomeLaunchStatusDialog.vue', dialogSfc],
      ['AppLoadingCircular.vue', loaderSfc],
    ] as const) {
      const { descriptor } = parse(source)
      const compiledBlocks = descriptor.styles.map((style) =>
        compileStyle({
          source: style.content,
          filename,
          id: `data-v-${filename}`,
          scoped: !!style.scoped,
        }),
      )
      for (const block of compiledBlocks) {
        expect(block.errors).toEqual([])
      }
      const css = compiledBlocks.map((b) => b.code).join('\n')
      expect(css).toContain('var(--oc-')
      expect(css).toContain('var(--oc-radius-scale')
    }
  })

  it('replaces legacy Frost Engine portal/rainbow styling with OneClient tokens', () => {
    for (const source of [dialogSfc, loaderSfc]) {
      expect(source).not.toContain('Launching Frost Engine')
      expect(source).not.toContain('fls-portal-stage')
      expect(source).not.toContain('VTypical')
      expect(source).not.toContain('#38bdf8')
      expect(source).not.toContain('#c084fc')
      expect(source).not.toContain('❄️')
    }

    expect(dialogSfc).toContain('data-testid="launch-status-dialog"')
    expect(dialogSfc).toContain('oc-launch-dialog')
    expect(dialogSfc).toContain('useOneClientTheme')
    expect(loaderSfc).toContain('oc-loader__arc')
    expect(loaderSfc).toContain('oc-loader__bar-indicator')
    expect(loaderSfc).toContain('useOneClientTheme')
  })

  it('registers .oc-launch-dialog in oneclient.css reset and square-corner rules', () => {
    expect(oneClientCss).toContain('.oc-launch-dialog')
    expect(oneClientCss).toContain("html[data-shell='oneclient'] .oc-launch-dialog")
  })
})
