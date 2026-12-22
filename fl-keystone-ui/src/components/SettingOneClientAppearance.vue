<template>
  <SettingOneClientThemeEditor
    v-if="editingFamilyId"
    :family-id="editingFamilyId"
    @close="editingFamilyId = null"
  />

  <div v-else class="oc-appearance-page" data-testid="oneclient-appearance">
    <!-- Top Section: Theme Mode (Light | Dark | System) + Style Cards -->
    <div class="flex flex-col gap-5 pb-3">
      <!-- Theme Mode Segmented Bar -->
      <div class="flex flex-col gap-2">
        <div class="text-[14px] font-medium text-[var(--oc-text)]">Theme</div>
        <div
          class="oc-mode-picker"
          role="radiogroup"
          aria-label="Theme mode"
          data-testid="oneclient-theme-mode-picker"
        >
          <button
            v-for="opt in modeOptions"
            :key="opt.value"
            type="button"
            role="radio"
            :aria-checked="mode === opt.value"
            :data-testid="`oneclient-mode-${opt.value}`"
            class="oc-mode-picker__btn"
            :class="{ 'is-active': mode === opt.value }"
            @click="mode = opt.value"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <!-- Style Picker Header + Cards Grid -->
      <div class="flex flex-col gap-2">
        <div class="flex items-center justify-between gap-2">
          <div class="text-[14px] font-medium text-[var(--oc-text)]">Style</div>
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              data-testid="oneclient-new-theme-btn"
              @click="onCreateTheme"
            >
              <v-icon size="14">add</v-icon>
              <span>New theme</span>
            </button>
            <button
              type="button"
              class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              data-testid="oneclient-import-theme-btn"
              @click="triggerImport"
            >
              <v-icon size="14">note_add</v-icon>
              <span>Import</span>
            </button>
            <input
              ref="importInputRef"
              type="file"
              accept=".json,application/json"
              class="hidden"
              @change="onImportFile"
            >
          </div>
        </div>

        <div
          class="grid grid-cols-1 md:grid-cols-2 gap-3"
          role="radiogroup"
          aria-label="Style"
        >
          <div
            v-for="fam in families"
            :key="fam.id"
            role="radio"
            tabindex="0"
            :aria-checked="familyId === fam.id"
            :aria-label="fam.familyName"
            :data-testid="`oneclient-style-${fam.id}`"
            class="oc-style-card group"
            :class="{ 'is-selected': familyId === fam.id }"
            @click="selectFamily(fam.id)"
            @keydown.enter.prevent="selectFamily(fam.id)"
            @keydown.space.prevent="selectFamily(fam.id)"
          >
            <!-- Miniature Launcher Preview (drawn in that family's own colors, font & corners) -->
            <div
              class="oc-miniature"
              :style="{
                backgroundColor: previewVariantFor(fam).colors.page,
                fontFamily: `'${previewVariantFor(fam).font}', 'Inter', 'Poppins', sans-serif`,
              }"
            >
              <div class="flex items-center gap-1.5">
                <span
                  class="inline-flex items-center justify-center w-4 h-4 text-[10px]"
                  :style="{
                    color: effectiveAccentFor(previewVariantFor(fam)),
                    borderRadius: `${Math.round(4 * previewVariantFor(fam).radiusScale)}px`,
                    backgroundColor: 'rgba(43, 75, 255, 0.16)',
                  }"
                >
                  <v-icon size="11">ac_unit</v-icon>
                </span>
                <span
                  class="text-[13px] truncate"
                  :style="{
                    color: previewVariantFor(fam).colors.text,
                    fontWeight: previewVariantFor(fam).font === 'Minecraft' ? 400 : 700,
                  }"
                >
                  Frost Launcher
                </span>
              </div>

              <div
                class="oc-miniature__instance"
                :style="{
                  backgroundColor: previewVariantFor(fam).colors.card,
                  border: `1px solid ${hexToCssRgba(previewVariantFor(fam).colors.border)}`,
                  borderRadius: `${Math.round(8 * previewVariantFor(fam).radiusScale)}px`,
                }"
              >
                <div
                  class="w-[30px] h-[30px] flex items-center justify-center flex-shrink-0"
                  :style="{
                    backgroundColor: hexToCssRgba(effectiveAccentFor(previewVariantFor(fam)), 0.22),
                    color: effectiveAccentFor(previewVariantFor(fam)),
                    borderRadius: `${Math.round(6 * previewVariantFor(fam).radiusScale)}px`,
                  }"
                >
                  <v-icon size="16">deployed_code</v-icon>
                </div>
                <div class="flex-1 min-w-0">
                  <div
                    class="text-[12px] leading-tight truncate"
                    :style="{ color: previewVariantFor(fam).colors.text }"
                  >
                    Survival
                  </div>
                  <div
                    class="text-[10px] leading-tight truncate mt-0.5"
                    :style="{ color: previewVariantFor(fam).colors.textSecondary }"
                  >
                    1.21.4 Fabric
                  </div>
                </div>
                <div
                  class="px-3 h-[26px] inline-flex items-center justify-center text-[11px] font-semibold flex-shrink-0 text-white"
                  :style="{
                    backgroundColor: effectiveAccentFor(previewVariantFor(fam)),
                    borderRadius: `${Math.round(7 * previewVariantFor(fam).radiusScale)}px`,
                    fontWeight: previewVariantFor(fam).font === 'Minecraft' ? 400 : 600,
                  }"
                >
                  Play
                </div>
              </div>
            </div>

            <!-- Card Kebab Menu (Top-Right over miniature, matching ThemeFileMenu) -->
            <div class="oc-style-card__menu" @click.stop>
              <v-menu location="bottom end">
                <template #activator="{ props: menuProps }">
                  <button
                    type="button"
                    v-bind="menuProps"
                    class="oc-kebab-btn"
                    :aria-label="`${fam.familyName} options`"
                  >
                    <v-icon size="15">more_vert</v-icon>
                  </button>
                </template>
                <v-list density="compact" min-width="150">
                  <v-list-item
                    v-if="!fam.builtin"
                    prepend-icon="edit"
                    title="Edit"
                    @click="editingFamilyId = fam.id"
                  />
                  <v-list-item
                    prepend-icon="content_copy"
                    title="Duplicate"
                    @click="onDuplicateTheme(fam.id)"
                  />
                  <v-list-item
                    prepend-icon="download"
                    title="Export"
                    @click="onExportTheme(fam.id)"
                  />
                  <v-divider v-if="!fam.builtin" class="my-1" />
                  <v-list-item
                    v-if="!fam.builtin"
                    prepend-icon="delete"
                    title="Delete"
                    base-color="error"
                    @click="deleteFamily(fam.id)"
                  />
                </v-list>
              </v-menu>
            </div>

            <div class="h-px w-full bg-[var(--oc-border)]" />

            <!-- Card Footer -->
            <div
              class="oc-style-card__footer"
              :class="{ 'is-selected': familyId === fam.id }"
            >
              <div class="flex-1 min-w-0">
                <div class="text-[13px] font-semibold text-[var(--oc-text)] truncate">
                  {{ fam.familyName }}
                </div>
                <div class="text-[11px] text-[var(--oc-text-secondary)] truncate">
                  {{ familyBlurb(fam) }}
                </div>
              </div>
              <span
                class="oc-style-check"
                :class="{ 'is-selected': familyId === fam.id }"
              >
                <v-icon v-if="familyId === fam.id" size="13" color="#ffffff">check</v-icon>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Settings Rows (Accent Color, Parallax Background, Animations, Language) -->
    <div class="flex flex-col gap-1 pt-2">
      <!-- Accent Color -->
      <div class="oc-srow" data-testid="appearance-row-accent">
        <v-icon size="19" class="text-[var(--oc-text-secondary)] flex-shrink-0">format_color_fill</v-icon>
        <div class="flex-1 min-w-0">
          <div class="text-[15px] font-medium text-[var(--oc-text)]">Accent color</div>
          <div class="text-xs text-[var(--oc-text-secondary)]">
            The main color used across the launcher. This doesn't edit your theme.
          </div>
        </div>
        <div class="flex items-center gap-2 flex-shrink-0">
          <label class="oc-color-swatch" title="Accent color">
            <span
              class="oc-color-swatch__fill"
              :style="{ backgroundColor: effectiveBrandColor }"
            />
            <input
              type="color"
              :value="effectiveBrandColor"
              data-testid="oneclient-accent-input"
              class="sr-only"
              @input="accentColor = ($event.target as HTMLInputElement).value.toUpperCase()"
            >
          </label>
          <button
            type="button"
            class="oc-reset-btn"
            :disabled="!accentColor"
            :title="!accentColor ? 'Already at the default' : 'Reset to default'"
            aria-label="Reset accent color to default"
            @click="resetAccentColor"
          >
            <v-icon size="14">refresh</v-icon>
          </button>
        </div>
      </div>

      <!-- Parallax Background -->
      <div class="oc-srow" data-testid="appearance-row-parallax">
        <v-icon size="19" class="text-[var(--oc-text-secondary)] flex-shrink-0">visibility</v-icon>
        <div class="flex-1 min-w-0">
          <div class="text-[15px] font-medium text-[var(--oc-text)]">Parallax background</div>
          <div class="text-xs text-[var(--oc-text-secondary)]">
            Make the home screen background drift with your cursor. Turning it off keeps the background but disables the motion.
          </div>
        </div>
        <div class="flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            class="oc-switch-pill"
            role="switch"
            :aria-checked="parallaxBackground"
            data-testid="oneclient-parallax-toggle"
            @click="parallaxBackground = !parallaxBackground"
          >
            <span class="text-xs text-[var(--oc-text-secondary)]">{{ parallaxBackground ? 'On' : 'Off' }}</span>
            <span class="oc-switch-track" :class="{ 'is-on': parallaxBackground }">
              <span class="oc-switch-thumb" />
            </span>
          </button>
          <button
            type="button"
            class="oc-reset-btn"
            :disabled="parallaxBackground === true"
            :title="parallaxBackground ? 'Already at the default' : 'Reset to default'"
            aria-label="Reset parallax background to default"
            @click="resetParallaxBackground"
          >
            <v-icon size="14">refresh</v-icon>
          </button>
        </div>
      </div>

      <!-- Animations -->
      <div class="oc-srow" data-testid="appearance-row-animations">
        <v-icon size="19" class="text-[var(--oc-text-secondary)] flex-shrink-0">play_arrow</v-icon>
        <div class="flex-1 min-w-0">
          <div class="text-[15px] font-medium text-[var(--oc-text)]">Animations</div>
          <div class="text-xs text-[var(--oc-text-secondary)]">
            Whether all launcher animations and transitions should be enabled.
          </div>
        </div>
        <div class="flex items-center gap-2 flex-shrink-0">
          <button
            type="button"
            class="oc-switch-pill"
            role="switch"
            :aria-checked="animationsEnabled"
            data-testid="oneclient-animations-toggle"
            @click="animationsEnabled = !animationsEnabled"
          >
            <span class="text-xs text-[var(--oc-text-secondary)]">{{ animationsEnabled ? 'On' : 'Off' }}</span>
            <span class="oc-switch-track" :class="{ 'is-on': animationsEnabled }">
              <span class="oc-switch-thumb" />
            </span>
          </button>
          <button
            type="button"
            class="oc-reset-btn"
            :disabled="animationsEnabled === true"
            :title="animationsEnabled ? 'Already at the default' : 'Reset to default'"
            aria-label="Reset animations to default"
            @click="resetAnimationsEnabled"
          >
            <v-icon size="14">refresh</v-icon>
          </button>
        </div>
      </div>

      <!-- Language Shortcut Row -->
      <div
        role="button"
        tabindex="0"
        class="oc-srow cursor-pointer hover:brightness-105"
        data-testid="appearance-row-language"
        @click="emit('open-language')"
        @keydown.enter.prevent="emit('open-language')"
      >
        <v-icon size="19" class="text-[var(--oc-text-secondary)] flex-shrink-0">language</v-icon>
        <div class="flex-1 min-w-0">
          <div class="text-[15px] font-medium text-[var(--oc-text)]">{{ t('setting.language') }}</div>
          <div class="text-xs text-[var(--oc-text-secondary)]">
            Looking to change your language?
          </div>
        </div>
        <button
          type="button"
          class="oc-link-chevron"
          aria-label="Open language settings"
          data-testid="oneclient-appearance-language-link"
          @click.stop="emit('open-language')"
        >
          <v-icon size="18">chevron_right</v-icon>
        </button>
      </div>

      <!-- Collapsible Extra Frost Audio, Motion Quality & Custom CSS (tucked neatly out of the way) -->
      <div class="pt-3">
        <button
          type="button"
          class="oc-srow w-full text-left cursor-pointer hover:brightness-105"
          data-testid="oneclient-more-appearance-toggle"
          @click="showAdvanced = !showAdvanced"
        >
          <v-icon size="19" class="text-[var(--oc-text-secondary)] flex-shrink-0">tune</v-icon>
          <div class="flex-1 min-w-0">
            <div class="text-[14px] font-medium text-[var(--oc-text)]">Audio, Motion Tier & Custom CSS</div>
            <div class="text-xs text-[var(--oc-text-secondary)]">
              Background music, hardware motion presets, and advanced custom CSS
            </div>
          </div>
          <v-icon size="18" class="text-[var(--oc-text-secondary)]">
            {{ showAdvanced ? 'expand_less' : 'expand_more' }}
          </v-icon>
        </button>

        <div v-if="showAdvanced" class="flex flex-col gap-2 pt-2">
          <!-- Motion Quality Presets -->
          <div v-if="!IS_ANDROID" class="oc-srow flex-col items-stretch gap-3">
            <div class="flex items-center justify-between gap-2">
              <div>
                <div class="text-[14px] font-medium text-[var(--oc-text)]">{{ t('setting.motionQuality') }}</div>
                <div class="text-xs text-[var(--oc-text-secondary)]">{{ t('setting.motionQualityDescription') }}</div>
              </div>
              <span class="text-xs font-semibold px-2.5 py-1 rounded-full bg-[var(--oc-brand-soft)] text-[var(--oc-text)]">
                {{ t('setting.motionActiveTier', { tier: motionEffectiveLabel }) }}
              </span>
            </div>
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-2">
              <button
                v-for="opt in motionOptions"
                :key="opt.value"
                type="button"
                :data-testid="`motion-preset-${opt.value}`"
                class="p-2.5 rounded-lg border text-left transition-all cursor-pointer"
                :class="motionPreset === opt.value
                  ? 'border-[var(--oc-brand)] bg-[var(--oc-brand-soft)]'
                  : 'border-[var(--oc-border)] bg-[var(--oc-card)] hover:border-[var(--oc-border-hover)]'"
                @click="motionPreset = opt.value"
              >
                <div class="flex items-center gap-1.5 text-xs font-semibold text-[var(--oc-text)]">
                  <v-icon size="15">{{ opt.icon }}</v-icon>
                  <span>{{ opt.title }}</span>
                </div>
                <div class="text-[11px] text-[var(--oc-text-secondary)] mt-1 leading-snug">{{ opt.hint }}</div>
              </button>
            </div>
          </div>

          <AppearanceItems :theme="currentTheme" :hide-background="true" @save="saveCurrentTheme()" />
        </div>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppearanceItems from '@/components/AppearanceItems.vue'
import SettingOneClientThemeEditor from '@/components/SettingOneClientThemeEditor.vue'
import { type MotionPreset, useMotionSettings } from '@/composables/motion'
import { useNotifier } from '@/composables/notifier'
import {
  hexToCssRgba,
  type OneClientThemeFamily,
  type OneClientThemeMode,
  type OneClientThemeVariant,
  useOneClientTheme,
} from '@/composables/oneClientTheme'
import { IS_ANDROID } from '@/composables/platformTarget'
import { kTheme } from '@/composables/theme'
import { injection } from '@/util/inject'

const emit = defineEmits<{
  (e: 'open-language'): void
}>()

const { t } = useI18n()
const { notify } = useNotifier()
const { currentTheme, saveCurrentTheme } = injection(kTheme)
const {
  families,
  familyId,
  mode,
  resolvedIsDark,
  accentColor,
  effectiveBrandColor,
  parallaxBackground,
  animationsEnabled,
  selectFamily,
  duplicateFamily,
  deleteFamily,
  exportFamilyJson,
  importFamilyJsonText,
  resetAccentColor,
  resetParallaxBackground,
  resetAnimationsEnabled,
} = useOneClientTheme()

const editingFamilyId = ref<string | null>(null)
const showAdvanced = ref(false)
const importInputRef = ref<HTMLInputElement | null>(null)

const modeOptions: Array<{ value: OneClientThemeMode; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
]

function previewVariantFor(fam: OneClientThemeFamily): OneClientThemeVariant {
  return resolvedIsDark.value ? fam.dark : fam.light
}

function effectiveAccentFor(variant: OneClientThemeVariant): string {
  return accentColor.value || variant.colors.accent
}

function familyBlurb(fam: OneClientThemeFamily): string {
  if (!fam.builtin) return 'Custom theme'
  if (fam.id === 'minecraft') return 'Pixel typography & sharp corners'
  return 'Translucent layered cards & smooth corners'
}

function onCreateTheme() {
  editingFamilyId.value = '__new__'
}

function onDuplicateTheme(id: string) {
  duplicateFamily(id)
}

function onExportTheme(id: string) {
  exportFamilyJson(id)
  notify({
    level: 'info',
    title: 'Theme exported',
    body: 'Saved OneClient-compatible theme JSON.',
  })
}

function triggerImport() {
  importInputRef.value?.click()
}

async function onImportFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const text = await file.text()
    await importFamilyJsonText(text)
    notify({
      level: 'info',
      title: 'Theme imported',
      body: `Applied custom theme from ${file.name}`,
    })
  } catch (err) {
    notify({
      level: 'error',
      title: "Couldn't import the theme",
      body: err instanceof Error ? err.message : String(err),
    })
  }
}

const { preset: motionPreset, effectiveTier } = useMotionSettings()
const motionOptions = computed<Array<{ value: MotionPreset; icon: string; title: string; hint: string }>>(() => [
  { value: 'auto', icon: 'auto_awesome', title: t('setting.motionAuto'), hint: t('setting.motionAutoHint') },
  { value: 'ultra', icon: 'diamond', title: t('setting.motionUltra'), hint: t('setting.motionUltraHint') },
  { value: 'balanced', icon: 'tune', title: t('setting.motionBalanced'), hint: t('setting.motionBalancedHint') },
  { value: 'lite', icon: 'bolt', title: t('setting.motionLite'), hint: t('setting.motionLiteHint') },
])
const motionEffectiveLabel = computed(() => {
  switch (effectiveTier.value) {
    case 'ultra': return t('setting.motionUltra')
    case 'balanced': return t('setting.motionBalanced')
    default: return t('setting.motionLite')
  }
})
</script>

<style scoped>
.oc-mode-picker {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  width: 100%;
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  background: var(--oc-component);
  border: 1px solid var(--oc-border);
}

.oc-mode-picker__btn {
  flex: 1;
  height: 34px;
  border-radius: calc(7px * var(--oc-radius-scale, 1));
  font-size: 13px;
  font-weight: 500;
  color: var(--oc-text-secondary);
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.oc-mode-picker__btn:hover:not(.is-active) {
  color: var(--oc-text);
  background: var(--oc-ghost);
}

.oc-mode-picker__btn.is-active {
  background: var(--oc-brand);
  color: var(--oc-on-brand, #ffffff);
}

.oc-style-card {
  position: relative;
  display: flex;
  flex-direction: column;
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  border: 1px solid var(--oc-border);
  background: var(--oc-card);
  overflow: hidden;
  cursor: pointer;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.oc-style-card:hover {
  border-color: var(--oc-border-hover);
}

.oc-style-card.is-selected {
  border-color: var(--oc-brand);
  box-shadow: 0 0 0 1px var(--oc-brand);
}

.oc-miniature {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  height: 104px;
}

.oc-miniature__instance {
  flex: 1;
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 10px;
  min-height: 0;
}

.oc-style-card__menu {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 3;
}

.oc-kebab-btn {
  width: 26px;
  height: 26px;
  border-radius: calc(6px * var(--oc-radius-scale, 1));
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--oc-text-secondary);
  background: transparent;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.oc-kebab-btn:hover {
  background: var(--oc-ghost-hover);
  color: var(--oc-text);
}

.oc-style-card__footer {
  display: flex;
  align-items: center;
  gap: 10px;
  height: 68px;
  padding: 0 12px;
  background: transparent;
  transition: background-color 0.15s ease;
}

.oc-style-card__footer.is-selected {
  background: var(--oc-brand-soft);
}

.oc-style-check {
  width: 20px;
  height: 20px;
  border-radius: 9999px;
  border: 1.5px solid var(--oc-border-hover);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.oc-style-check.is-selected {
  background: var(--oc-brand);
  border-color: var(--oc-brand);
}

.oc-srow {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 16px;
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated);
}

.oc-color-swatch {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: calc(8px * var(--oc-radius-scale, 1));
  border: 1px solid var(--oc-border-hover);
  padding: 3px;
  background: var(--oc-component);
  cursor: pointer;
}

.oc-color-swatch__fill {
  width: 100%;
  height: 100%;
  border-radius: calc(5px * var(--oc-radius-scale, 1));
}

.oc-switch-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
}

.oc-switch-track {
  position: relative;
  display: inline-flex;
  align-items: center;
  width: 40px;
  height: 22px;
  padding: 3px;
  border-radius: 11px;
  background: var(--oc-component);
  border: 1px solid var(--oc-border-hover);
  transition: background-color 0.18s ease, border-color 0.18s ease;
}

.oc-switch-track.is-on {
  background: var(--oc-brand);
  border-color: var(--oc-brand);
}

.oc-switch-thumb {
  width: 14px;
  height: 14px;
  border-radius: 9999px;
  background: #ffffff;
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
}

.oc-switch-track.is-on .oc-switch-thumb {
  transform: translateX(18px);
}

.oc-reset-btn,
.oc-link-chevron {
  width: 28px;
  height: 28px;
  border-radius: calc(7px * var(--oc-radius-scale, 1));
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--oc-text-secondary);
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.oc-reset-btn:hover:not(:disabled),
.oc-link-chevron:hover {
  background: var(--oc-ghost-hover);
  color: var(--oc-text);
}

.oc-reset-btn:disabled {
  opacity: 0.32;
  cursor: default;
}
</style>
