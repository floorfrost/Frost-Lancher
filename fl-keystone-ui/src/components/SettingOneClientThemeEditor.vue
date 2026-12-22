<template>
  <div class="oc-theme-editor" data-testid="oneclient-theme-editor">
    <!-- Top Header Bar -->
    <div class="oc-te-topbar mb-3">
      <button
        type="button"
        class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
        data-testid="theme-editor-back"
        @click="onDiscard"
      >
        <v-icon size="16">arrow_back</v-icon>
        <span>{{ t('setting.appearance') }}</span>
      </button>
      <div class="text-xs text-[var(--oc-text-secondary)]">
        Editing <strong class="text-[var(--oc-text)]">{{ familyName || 'Custom Theme' }}</strong> · Live preview active
      </div>
    </div>

    <div class="flex flex-col gap-1">
      <!-- Name -->
      <div class="oc-srow">
        <v-icon size="19" class="text-[var(--oc-text-secondary)] flex-shrink-0">edit</v-icon>
        <div class="flex-1 min-w-0">
          <div class="text-[15px] font-medium text-[var(--oc-text)]">Name</div>
          <div class="text-xs text-[var(--oc-text-secondary)]">
            Saved in launcher appearance settings with dark and light variants.
          </div>
        </div>
        <div class="w-[220px] flex-shrink-0">
          <input
            v-model="familyName"
            type="text"
            placeholder="My theme"
            data-testid="theme-editor-name"
            class="oc-te-input w-full"
          >
          <div v-if="nameTaken" class="text-[11px] text-red-400 mt-1">
            Enter a unique theme name
          </div>
        </div>
      </div>

      <!-- Variant Toggle -->
      <div class="oc-srow">
        <v-icon size="19" class="text-[var(--oc-text-secondary)] flex-shrink-0">dark_mode</v-icon>
        <div class="flex-1 min-w-0">
          <div class="text-[15px] font-medium text-[var(--oc-text)]">Editing</div>
          <div class="text-xs text-[var(--oc-text-secondary)]">
            Every theme has a dark and a light version. Pick which one to edit.
          </div>
        </div>
        <div class="oc-seg-control flex-shrink-0" role="group" aria-label="Editing variant">
          <button
            type="button"
            class="oc-seg-control__btn"
            :class="{ 'is-active': !editingLight }"
            @click="editingLight = false"
          >
            Dark
          </button>
          <button
            type="button"
            class="oc-seg-control__btn"
            :class="{ 'is-active': editingLight }"
            @click="editingLight = true"
          >
            Light
          </button>
        </div>
      </div>

      <!-- COLORS -->
      <div class="oc-te-sec-header">COLORS</div>

      <div
        v-for="field in colorFields"
        :key="field.key"
        class="oc-srow"
      >
        <v-icon size="19" class="text-[var(--oc-text-secondary)] flex-shrink-0">{{ field.icon }}</v-icon>
        <div class="flex-1 min-w-0">
          <div class="text-[15px] font-medium text-[var(--oc-text)]">{{ field.title }}</div>
          <div class="text-xs text-[var(--oc-text-secondary)]">{{ field.description }}</div>
        </div>
        <div class="flex items-center gap-2 flex-shrink-0">
          <span class="font-mono text-xs text-[var(--oc-text-secondary)]">{{ currentVariant.colors[field.key] }}</span>
          <label class="oc-color-swatch" :title="field.title">
            <span
              class="oc-color-swatch__fill"
              :style="{ backgroundColor: normalizeColorInput(currentVariant.colors[field.key]) }"
            />
            <input
              type="color"
              :value="normalizeColorInput(currentVariant.colors[field.key])"
              class="sr-only"
              @input="onColorChange(field.key, ($event.target as HTMLInputElement).value)"
            >
          </label>
        </div>
      </div>

      <!-- BORDERS -->
      <div class="oc-te-sec-header">BORDERS</div>

      <div class="oc-srow">
        <v-icon size="19" class="text-[var(--oc-text-secondary)] flex-shrink-0">crop_square</v-icon>
        <div class="flex-1 min-w-0">
          <div class="text-[15px] font-medium text-[var(--oc-text)]">Border color</div>
          <div class="text-xs text-[var(--oc-text-secondary)]">Outlines around cards, inputs and dialogs.</div>
        </div>
        <div class="flex items-center gap-2 flex-shrink-0">
          <span class="font-mono text-xs text-[var(--oc-text-secondary)]">{{ borderHexOnly }}</span>
          <label class="oc-color-swatch" title="Border color">
            <span
              class="oc-color-swatch__fill"
              :style="{ backgroundColor: borderHexOnly }"
            />
            <input
              type="color"
              :value="borderHexOnly"
              class="sr-only"
              @input="onBorderColorChange(($event.target as HTMLInputElement).value)"
            >
          </label>
        </div>
      </div>

      <div class="oc-srow">
        <v-icon size="19" class="text-[var(--oc-text-secondary)] flex-shrink-0">visibility</v-icon>
        <div class="flex-1 min-w-0">
          <div class="text-[15px] font-medium text-[var(--oc-text)]">Border opacity</div>
          <div class="text-xs text-[var(--oc-text-secondary)]">Hovered and pressed borders get stronger from here.</div>
        </div>
        <select
          :value="selectedBorderOpacity"
          class="oc-te-select w-[96px]"
          aria-label="Border opacity"
          @change="onBorderOpacityChange(Number(($event.target as HTMLSelectElement).value))"
        >
          <option v-for="pct in BORDER_OPACITIES" :key="pct" :value="pct">
            {{ pct }}%
          </option>
        </select>
      </div>

      <div class="oc-srow">
        <v-icon size="19" class="text-[var(--oc-text-secondary)] flex-shrink-0">rounded_corner</v-icon>
        <div class="flex-1 min-w-0">
          <div class="text-[15px] font-medium text-[var(--oc-text)]">Corners</div>
          <div class="text-xs text-[var(--oc-text-secondary)]">How rounded cards, buttons and dialogs are.</div>
        </div>
        <div class="oc-seg-control flex-shrink-0" role="group" aria-label="Corners">
          <button
            v-for="corner in CORNER_OPTIONS"
            :key="corner.label"
            type="button"
            class="oc-seg-control__btn"
            :class="{ 'is-active': Math.abs(radiusScale - corner.scale) < 0.05 }"
            @click="radiusScale = corner.scale"
          >
            {{ corner.label }}
          </button>
        </div>
      </div>

      <!-- FONTS -->
      <div class="oc-te-sec-header">FONTS</div>

      <div class="oc-srow">
        <v-icon size="19" class="text-[var(--oc-text-secondary)] flex-shrink-0">title</v-icon>
        <div class="flex-1 min-w-0">
          <div class="text-[15px] font-medium text-[var(--oc-text)]">Font</div>
          <div class="text-xs text-[var(--oc-text-secondary)]">Used for all launcher text.</div>
        </div>
        <select
          v-model="uiFont"
          class="oc-te-select w-[170px]"
          aria-label="UI Font"
        >
          <option v-for="f in ONECLIENT_DEFAULT_FONTS" :key="f" :value="f">{{ f }}</option>
        </select>
      </div>

      <div class="oc-srow">
        <v-icon size="19" class="text-[var(--oc-text-secondary)] flex-shrink-0">code</v-icon>
        <div class="flex-1 min-w-0">
          <div class="text-[15px] font-medium text-[var(--oc-text)]">Code font</div>
          <div class="text-xs text-[var(--oc-text-secondary)]">Used for logs and code blocks.</div>
        </div>
        <select
          v-model="monoFont"
          class="oc-te-select w-[170px]"
          aria-label="Code Font"
        >
          <option v-for="f in ONECLIENT_DEFAULT_FONTS" :key="f" :value="f">{{ f }}</option>
        </select>
      </div>

      <div class="oc-srow">
        <v-icon size="19" class="text-[var(--oc-text-secondary)] flex-shrink-0">grid_on</v-icon>
        <div class="flex-1 min-w-0">
          <div class="text-[15px] font-medium text-[var(--oc-text)]">Pixel icons</div>
          <div class="text-xs text-[var(--oc-text-secondary)]">Use blocky pixel-art styling, like the Minecraft themes.</div>
        </div>
        <button
          type="button"
          class="oc-switch-pill"
          role="switch"
          :aria-checked="pixelIcons"
          @click="pixelIcons = !pixelIcons"
        >
          <span class="text-xs text-[var(--oc-text-secondary)]">{{ pixelIcons ? 'On' : 'Off' }}</span>
          <span class="oc-switch-track" :class="{ 'is-on': pixelIcons }">
            <span class="oc-switch-thumb" />
          </span>
        </button>
      </div>

      <!-- Actions -->
      <div class="flex items-center justify-end gap-2 pt-4">
        <button
          type="button"
          class="oc-btn-ghost h-9 px-4 text-sm font-medium cursor-pointer"
          data-testid="theme-editor-discard"
          @click="onDiscard"
        >
          Discard
        </button>
        <button
          type="button"
          class="oc-btn-primary h-9 px-5 text-sm font-semibold cursor-pointer disabled:opacity-45"
          :disabled="nameTaken"
          data-testid="theme-editor-save"
          @click="onSaveTheme"
        >
          Save theme
        </button>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, onUnmounted, ref, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  cloneFamily,
  formatHexRgb,
  formatHexRgba,
  ONECLIENT_DEFAULT_FONTS,
  type OneClientPalette,
  type OneClientThemeFamily,
  parseHexAlpha,
  parseHexRgb,
  useOneClientTheme,
} from '@/composables/oneClientTheme'

const props = defineProps<{
  familyId: string
}>()

const emit = defineEmits<{
  (e: 'close'): void
}>()

const { t } = useI18n()
const {
  families,
  resolvedIsDark,
  buildNewThemeDraft,
  saveEditedFamily,
  isFamilyNameTaken,
  setPreviewVariant,
} = useOneClientTheme()

const BORDER_OPACITIES = [5, 10, 15, 20, 30, 45, 60] as const
const CORNER_OPTIONS = [
  { label: 'Square', scale: 0 },
  { label: 'Subtle', scale: 0.5 },
  { label: 'Default', scale: 1 },
  { label: 'Round', scale: 1.5 },
] as const

const colorFields: Array<{
  key: keyof Pick<OneClientPalette, 'page' | 'pageElevated' | 'card' | 'component' | 'text' | 'textSecondary' | 'accent'>
  icon: string
  title: string
  description: string
}> = [
  { key: 'page', icon: 'web_asset', title: 'Background', description: 'Behind every page.' },
  { key: 'pageElevated', icon: 'layers', title: 'Surface', description: 'Settings rows, dialogs and menus.' },
  { key: 'card', icon: 'crop_square', title: 'Cards', description: 'Version, package and stat cards.' },
  { key: 'component', icon: 'tune', title: 'Controls', description: 'Inputs, dropdowns and secondary buttons.' },
  { key: 'text', icon: 'format_align_left', title: 'Text', description: 'Titles and body text.' },
  { key: 'textSecondary', icon: 'notes', title: 'Secondary text', description: 'Descriptions, hints and muted labels.' },
  { key: 'accent', icon: 'format_color_fill', title: 'Accent', description: 'Primary buttons and highlights, unless you set an accent color.' },
]

const sourceFamily = computed<OneClientThemeFamily>(() => {
  if (props.familyId === '__new__') {
    return buildNewThemeDraft()
  }
  return families.value.find(f => f.id === props.familyId) ?? families.value[0]
})

const draft = ref<OneClientThemeFamily>(cloneFamily(sourceFamily.value))
const editingLight = ref<boolean>(!resolvedIsDark.value)
const familyName = ref(draft.value.familyName)
const radiusScale = ref(draft.value.dark.radiusScale)
const uiFont = ref(draft.value.dark.font)
const monoFont = ref(draft.value.dark.monoFont)
const pixelIcons = ref(draft.value.dark.pixelIcons)

const currentVariant = computed(() => (editingLight.value ? draft.value.light : draft.value.dark))

const nameTaken = computed(() => isFamilyNameTaken(familyName.value, draft.value.id))

function normalizeColorInput(hex: string): string {
  const rgb = parseHexRgb(hex)
  return rgb ? formatHexRgb(rgb[0], rgb[1], rgb[2]) : '#2B4BFF'
}

function onColorChange(key: keyof OneClientPalette, hex: string) {
  ;(currentVariant.value.colors as Record<string, unknown>)[key] = hex.toUpperCase()
}

const borderHexOnly = computed(() => normalizeColorInput(currentVariant.value.colors.border))

const selectedBorderOpacity = computed(() => {
  const alphaPct = Math.round((parseHexAlpha(currentVariant.value.colors.border) / 255) * 100)
  return BORDER_OPACITIES.reduce((best, opt) =>
    Math.abs(opt - alphaPct) < Math.abs(best - alphaPct) ? opt : best,
  )
})

function onBorderColorChange(hex: string) {
  const alpha = parseHexAlpha(currentVariant.value.colors.border)
  currentVariant.value.colors.border = formatHexRgba(hex, alpha)
}

function onBorderOpacityChange(pct: number) {
  const alpha255 = Math.round((pct * 255) / 100)
  currentVariant.value.colors.border = formatHexRgba(borderHexOnly.value, alpha255)
}

watchEffect(() => {
  const preview = currentVariant.value
  setPreviewVariant({
    ...preview,
    radiusScale: radiusScale.value,
    font: uiFont.value,
    monoFont: monoFont.value,
    pixelFontSize: uiFont.value === 'Minecraft' ? 10 : undefined,
    pixelIcons: pixelIcons.value,
    colors: { ...preview.colors },
  })
})

onUnmounted(() => {
  setPreviewVariant(null)
})

function onDiscard() {
  setPreviewVariant(null)
  emit('close')
}

function onSaveTheme() {
  if (nameTaken.value) return
  const next = cloneFamily(draft.value)
  next.familyName = familyName.value.trim()
  for (const variant of [next.dark, next.light]) {
    variant.radiusScale = radiusScale.value
    variant.font = uiFont.value
    variant.monoFont = monoFont.value
    variant.pixelFontSize = uiFont.value === 'Minecraft' ? 10 : undefined
    variant.pixelIcons = pixelIcons.value
  }
  saveEditedFamily(next)
  setPreviewVariant(null)
  emit('close')
}
</script>

<style scoped>
.oc-te-topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.oc-te-sec-header {
  padding: 16px 0 8px 2px;
  font-size: 13px;
  font-weight: 500;
  color: var(--oc-text-secondary);
}

.oc-srow {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 16px;
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated);
}

.oc-te-input,
.oc-te-select {
  height: 34px;
  padding: 0 10px;
  border-radius: calc(8px * var(--oc-radius-scale, 1));
  background: var(--oc-component) !important;
  border: 1px solid var(--oc-border) !important;
  color: var(--oc-text);
  font-size: 13px;
}

.oc-te-input:focus,
.oc-te-select:focus {
  border-color: var(--oc-brand) !important;
}

.oc-seg-control {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  height: 34px;
  border-radius: calc(9px * var(--oc-radius-scale, 1));
  background: var(--oc-component);
  border: 1px solid var(--oc-border);
}

.oc-seg-control__btn {
  height: 100%;
  padding: 0 12px;
  border-radius: calc(6px * var(--oc-radius-scale, 1));
  font-size: 12px;
  font-weight: 500;
  color: var(--oc-text-secondary);
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.oc-seg-control__btn.is-active {
  background: var(--oc-ghost-hover);
  color: var(--oc-text);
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
</style>
