import { readFileSync } from 'node:fs'
import { compileStyle, parse } from '@vue/compiler-sfc'
import { describe, expect, it } from 'vitest'

const sfcSource = readFileSync(new URL('./Servers.vue', import.meta.url), 'utf8')
const { descriptor } = parse(sfcSource)

describe('Servers.vue theme isolation and adaptive styling', () => {
  it('compiles dark theme overrides without scoped [data-v] breaking ancestor .dark matching', () => {
    const compiledBlocks = descriptor.styles.map((style) =>
      compileStyle({
        source: style.content,
        filename: 'Servers.vue',
        id: 'data-v-servers-test',
        scoped: !!style.scoped,
      }),
    )

    for (const block of compiledBlocks) {
      expect(block.errors).toEqual([])
      expect(block.code).not.toMatch(/\.dark\[data-v/)
    }

    const combinedCss = compiledBlocks.map((b) => b.code).join('\n')
    expect(combinedCss).toContain('.dark .servers-page')
    expect(combinedCss).toContain('.dark .servers-page .aurora-header')
    expect(combinedCss).toContain('.dark .servers-page .frost-metric-tile')
    expect(combinedCss).toContain('.dark .servers-page .server-card-interactive')
    expect(combinedCss).toContain('.dark .servers-page .server-card-interactive.partner-card')
    expect(combinedCss).toContain('.dark .servers-page .server-row-interactive')
    expect(combinedCss).toContain('.dark .servers-page .server-row-interactive.partner-card')
    expect(combinedCss).toContain('.dark .partner-benefits-box')
    expect(combinedCss).toContain('.dark .servers-page .add-custom-card-animated')
  })

  it('uses adaptive light/dark classes for dialogs, list view rows, and chip counters', () => {
    const template = descriptor.template?.content ?? ''
    expect(template).toContain("activeCategory === cat.id ? 'bg-white/25' : 'bg-slate-900/10 dark:bg-white/20'")
    expect(template).toContain('text-emerald-600 dark:text-emerald-400')
    expect(template).toContain('bg-amber-500/12 dark:bg-amber-950/40')
    expect(template).toContain('bg-emerald-500/12 dark:bg-emerald-950/30')
    expect(template).toContain('data-testid="servers-partner-tab"')
    expect(template).toContain('data-testid="server-partner-badge"')
    expect(template).toContain('data-testid="server-partner-benefits"')
    expect(template).toContain('data-testid="server-detail-partner-benefits"')
    expect(template).toContain('partner-fx-layer')
  })
})
