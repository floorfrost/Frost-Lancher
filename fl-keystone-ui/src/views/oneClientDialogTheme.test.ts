import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const uiFiles = [
  '../components/CreateModeChooser.vue',
  './AppAddInstanceDialog.vue',
  '../components/StepperAdvanceContent.vue',
  './AppFrostClientUpdateDialog.vue',
  './AppOwnerUpdateDialog.vue',
  './HomeOneClientHero.vue',
  './HomeOneClientVersions.vue',
  './AppNotifier.vue',
]

describe('OneClient UI theme alignment', () => {
  it.each(uiFiles)('%s has no mismatched cyan or sky accents', (relPath) => {
    const src = readFileSync(new URL(relPath, import.meta.url), 'utf8')
    expect(src).not.toMatch(/\bcyan\b|bg-cyan-|border-cyan-|text-cyan-|bg-sky-|border-sky-|text-sky-/)
  })

  it('uses OneClient surface and Frost Cobalt primary tokens in update dialogs and corner notifier', () => {
    const chooser = readFileSync(new URL('../components/CreateModeChooser.vue', import.meta.url), 'utf8')
    const frostUpdate = readFileSync(new URL('./AppFrostClientUpdateDialog.vue', import.meta.url), 'utf8')
    const notifier = readFileSync(new URL('./AppNotifier.vue', import.meta.url), 'utf8')
    const appVue = readFileSync(new URL('../windows/main/App.vue', import.meta.url), 'utf8')

    expect(chooser).toContain('var(--oc-brand-soft')
    expect(chooser).toContain('color="primary"')
    expect(frostUpdate).toContain('frost-update-badge')
    expect(frostUpdate).toContain('color="primary"')
    expect(notifier).toContain("info: 'primary'")
    expect(notifier).toContain('var(--oc-page-elevated')
    expect(notifier).toContain('rgb(var(--v-theme-primary))')
    expect(appVue).toContain("color: 'primary'")
  })
})
