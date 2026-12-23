import { readFileSync } from 'node:fs'
import { compileTemplate, parse } from '@vue/compiler-sfc'
import { describe, expect, it } from 'vitest'

const extensionSfc = readFileSync(new URL('./BaseSettingExtension.vue', import.meta.url), 'utf8')
const appearanceSfc = readFileSync(new URL('./BaseSettingAppearance.vue', import.meta.url), 'utf8')
const appearanceItemsSfc = readFileSync(new URL('../components/AppearanceItems.vue', import.meta.url), 'utf8')

describe('Instance settings streamline cleanup', () => {
  it('compiles all modified Vue templates without errors', () => {
    for (const [filename, source] of [
      ['BaseSettingExtension.vue', extensionSfc],
      ['BaseSettingAppearance.vue', appearanceSfc],
      ['AppearanceItems.vue', appearanceItemsSfc],
    ] as const) {
      const { descriptor } = parse(source)
      const compiled = compileTemplate({
        source: descriptor.template!.content,
        filename,
        id: `data-v-${filename}`,
      })
      expect(compiled.errors).toEqual([])
    }
  })

  it('removes the redundant General-tab Launch and Settings buttons from BaseSettingExtension', () => {
    expect(extensionSfc).not.toContain('HomeLaunchButton')
    expect(extensionSfc).not.toContain('launch-button-group')
    expect(extensionSfc).toContain("targetQuery === 'modpack'")
    expect(extensionSfc).toContain("targetQuery === 'server'")
  })

  it('removes Background Video options from AppearanceItems and normalizes inherited video presets', () => {
    expect(appearanceItemsSfc).not.toContain('setting.backgroundVideo')
    expect(appearanceItemsSfc).not.toContain('bg-video-carousel')
    expect(appearanceItemsSfc).not.toContain("value: BackgroundType.VIDEO")
    expect(appearanceSfc).toContain('BackgroundType.VIDEO')
    expect(appearanceSfc).toContain('BackgroundType.NONE')
  })
})
