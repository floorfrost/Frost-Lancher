import { readFileSync } from 'node:fs'
import { parse } from '@vue/compiler-sfc'
import { describe, expect, it } from 'vitest'

const librarySfc = parse(readFileSync(new URL('./UserSkinLibraryDialog.vue', import.meta.url), 'utf8')).descriptor
const mePanelSfc = parse(readFileSync(new URL('../views/MeProfilePanel.vue', import.meta.url), 'utf8')).descriptor
const enLocale = readFileSync(new URL('../../locales/en.yaml', import.meta.url), 'utf8')

describe('Local Closet & MeProfilePanel custom skins and capes', () => {
  it('labels Local Closet sections as Custom Skins and Custom Capes and supports PNG + GIF capes', () => {
    const template = librarySfc.template?.content ?? ''
    const script = librarySfc.scriptSetup?.content ?? ''

    expect(template).toContain("t('userSkin.customSkin')")
    expect(template).toContain("t('userCape.customCapes')")
    expect(enLocale).toContain('customSkin: Custom Skins')
    expect(enLocale).toContain('customCapes: Custom Capes')
    expect(template).toContain("closetSection === 'skins' ? t('userSkin.newSkin') : t('userCape.newCape')")
    expect(template).toContain("closetSection === 'skins' ? openAddEditor() : triggerCapeUpload()")
    expect(template).toContain('accept="image/png,image/gif,.png,.gif"')
    expect(template).toContain('data-testid="custom-cape-dropzone"')
    expect(template).toContain('v-if="accountCapes.length > 0"')
    expect(script).toContain('props.profile?.capes ?? []')

    // Ensure no pre-added / preset capes leak into Local Closet
    expect(template).not.toContain('FrostCosmeticsPanel')
    expect(template).not.toContain('Aurora Frost')
    expect(template).not.toContain('Crimson Flare')
    expect(template).not.toContain('Emerald Wave')
    expect(template).not.toContain('Void Star')
  })

  it('removes the separate Capes area from MeProfilePanel', () => {
    const template = mePanelSfc.template?.content ?? ''
    const script = mePanelSfc.scriptSetup?.content ?? ''

    expect(template).not.toContain('FrostCosmeticsPanel')
    expect(script).not.toContain('FrostCosmeticsPanel')
    expect(template).not.toContain('cape-row')
    expect(template).not.toContain('userCape.changeTitle')
    expect(template).not.toContain('v-for="c of capes"')
    expect(template).toContain('open-local-closet-btn')
  })
})
