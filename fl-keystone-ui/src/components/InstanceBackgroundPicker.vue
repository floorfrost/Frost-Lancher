<template>
  <div class="oc-bg-picker" data-testid="instance-background-picker">
    <!-- Live miniature Hero preview card -->
    <div class="oc-bg-preview relative overflow-hidden rounded-xl border border-white/15 mb-3">
      <img
        v-if="previewImageUrl"
        :src="previewImageUrl"
        :alt="previewLabel"
        class="h-full w-full object-cover transition-all duration-300"
      >
      <div
        v-else
        class="h-full w-full bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950"
      />
      <div class="oc-bg-preview__scrim absolute inset-0 flex flex-col justify-between p-4">
        <div class="flex items-center justify-between gap-2">
          <span class="rounded-full bg-black/55 px-2.5 py-0.5 text-[11px] font-medium text-white/90 backdrop-blur-md border border-white/15">
            {{ previewBadge }}
          </span>
          <span class="text-[11px] text-white/75 truncate">
            {{ previewLabel }}
          </span>
        </div>
        <div class="max-w-[75%]">
          <div class="text-lg font-bold text-white leading-tight truncate drop-shadow">
            {{ instanceNamePreview || 'New Minecraft Instance' }}
          </div>
          <div class="text-xs text-white/75 truncate mt-0.5">
            {{ subtitlePreview || 'Per-instance Home & card artwork' }}
          </div>
        </div>
      </div>
    </div>

    <!-- Mode controls & category pills -->
    <div class="flex flex-wrap items-center justify-between gap-2 mb-2.5">
      <div class="flex flex-wrap items-center gap-1.5">
        <button
          v-if="allowAuto"
          type="button"
          data-testid="bg-picker-auto"
          class="oc-bg-chip"
          :class="{ 'is-active': modelValue.mode === 'auto' }"
          @click="selectAuto"
        >
          <v-icon size="14">auto_awesome</v-icon>
          <span>Auto ({{ autoMatchedPreset.name }})</span>
        </button>

        <button
          v-if="allowGlobal"
          type="button"
          data-testid="bg-picker-global"
          class="oc-bg-chip"
          :class="{ 'is-active': modelValue.mode === 'global' }"
          @click="selectGlobal"
        >
          <v-icon size="14">public</v-icon>
          <span>Global Theme</span>
        </button>

        <button
          type="button"
          data-testid="bg-picker-custom"
          class="oc-bg-chip"
          :class="{ 'is-active': modelValue.mode === 'custom' }"
          @click="browseCustomImage"
        >
          <v-icon size="14">folder_open</v-icon>
          <span>{{ customFileLabel || 'Custom Image...' }}</span>
        </button>
      </div>

      <div class="flex items-center gap-1 flex-wrap">
        <button
          v-for="cat in categories"
          :key="cat"
          type="button"
          class="oc-cat-pill"
          :class="{ 'is-active': activeCategory === cat }"
          @click="activeCategory = cat"
        >
          {{ cat }}
        </button>
      </div>
    </div>

    <!-- 25-Preset Biome Thumbnail Grid -->
    <div class="oc-bg-grid grid gap-2 max-h-[248px] overflow-y-auto visible-scroll pr-1">
      <button
        v-for="preset in filteredPresets"
        :key="preset.id"
        type="button"
        :data-testid="`bg-preset-${preset.id}`"
        class="oc-preset-tile group relative rounded-lg overflow-hidden text-left cursor-pointer"
        :class="{
          'is-selected': modelValue.mode === 'preset' && modelValue.presetId === preset.id,
          'is-auto-hint': modelValue.mode === 'auto' && autoMatchedPreset.id === preset.id,
        }"
        @click="selectPreset(preset.id)"
      >
        <img
          :src="getThumbnailBackgroundUrl(preset.url)"
          :alt="preset.name"
          loading="lazy"
          decoding="async"
          class="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
        >
        <div class="oc-preset-tile__overlay absolute inset-0 flex flex-col justify-between p-1.5">
          <div class="flex justify-end">
            <span
              v-if="modelValue.mode === 'preset' && modelValue.presetId === preset.id"
              class="h-5 w-5 rounded-full bg-[var(--oc-brand,#2b4bff)] flex items-center justify-center shadow"
            >
              <v-icon size="13" color="white">check</v-icon>
            </span>
          </div>
          <div class="text-[11px] font-medium text-white truncate drop-shadow">
            {{ preset.name }}
          </div>
        </div>
      </button>
    </div>
  </div>
</template>

<script lang="ts" setup>
import {
  BackgroundPresetCategory,
  INSTANCE_BACKGROUND_PRESETS,
  InstanceBackgroundChoice,
  getDefaultPresetForInstance,
  getInstanceBackgroundPresetById,
  getThumbnailBackgroundUrl,
} from '@/composables/instanceBackgroundPresets'
import { basename } from '@/util/basename'

const props = withDefaults(
  defineProps<{
    modelValue: InstanceBackgroundChoice
    instanceNamePreview?: string
    subtitlePreview?: string
    minecraftVersion?: string
    edition?: string
    allowAuto?: boolean
    allowGlobal?: boolean
  }>(),
  {
    instanceNamePreview: '',
    subtitlePreview: '',
    minecraftVersion: '',
    edition: 'java',
    allowAuto: true,
    allowGlobal: true,
  },
)

const emit = defineEmits<{
  (e: 'update:modelValue', value: InstanceBackgroundChoice): void
}>()

const { showOpenDialog } = windowController

type CategoryFilter = 'All' | BackgroundPresetCategory
const categories: CategoryFilter[] = ['All', 'Overworld', 'Caves & Peaks', 'Nether & End', 'Cozy & Coastal']
const activeCategory = ref<CategoryFilter>('All')

const filteredPresets = computed(() =>
  activeCategory.value === 'All'
    ? INSTANCE_BACKGROUND_PRESETS
    : INSTANCE_BACKGROUND_PRESETS.filter((p) => p.category === activeCategory.value),
)

const autoMatchedPreset = computed(() =>
  getDefaultPresetForInstance({
    name: props.instanceNamePreview,
    edition: props.edition,
    runtime: { minecraft: props.minecraftVersion, horizon: props.edition === 'horizon' ? 'nightly' : '' },
  }),
)

const customPreviewUrl = computed(() => {
  if (!props.modelValue.customFilePath) return ''
  return props.modelValue.customFilePath.startsWith('http://') ||
    props.modelValue.customFilePath.startsWith('https://') ||
    props.modelValue.customFilePath.startsWith('data:')
    ? props.modelValue.customFilePath
    : `http://launcher/image?path=${encodeURIComponent(props.modelValue.customFilePath)}`
})

const previewImageUrl = computed(() => {
  if (props.modelValue.mode === 'preset') {
    return getInstanceBackgroundPresetById(props.modelValue.presetId)?.url || autoMatchedPreset.value.url
  }
  if (props.modelValue.mode === 'custom' && customPreviewUrl.value) {
    return customPreviewUrl.value
  }
  if (props.modelValue.mode === 'global') {
    return ''
  }
  return autoMatchedPreset.value.url
})

const customFileLabel = computed(() =>
  props.modelValue.customFilePath ? basename(props.modelValue.customFilePath) : '',
)

const previewBadge = computed(() => {
  if (props.modelValue.mode === 'preset') return 'Selected Preset'
  if (props.modelValue.mode === 'custom') return 'Custom Image'
  if (props.modelValue.mode === 'global') return 'Global Theme'
  return 'Auto Biome'
})

const previewLabel = computed(() => {
  if (props.modelValue.mode === 'preset') {
    return getInstanceBackgroundPresetById(props.modelValue.presetId)?.name || ''
  }
  if (props.modelValue.mode === 'custom') {
    return customFileLabel.value || 'Local Image'
  }
  if (props.modelValue.mode === 'global') {
    return 'Uses global Frost theme background'
  }
  return autoMatchedPreset.value.name
})

function selectAuto() {
  emit('update:modelValue', { mode: 'auto', presetId: '', customFilePath: '' })
}

function selectGlobal() {
  emit('update:modelValue', { mode: 'global', presetId: '', customFilePath: '' })
}

function selectPreset(id: string) {
  emit('update:modelValue', { mode: 'preset', presetId: id, customFilePath: '' })
}

async function browseCustomImage() {
  const res = await showOpenDialog({
    title: 'Select Instance Background Image',
    properties: ['openFile'],
    filters: [{ name: 'Image', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
  })
  const filePath = res.filePaths?.[0]
  if (filePath) {
    emit('update:modelValue', { mode: 'custom', presetId: '', customFilePath: filePath })
  }
}
</script>

<style scoped>
.oc-bg-preview {
  height: 118px;
}

.oc-bg-preview__scrim {
  background: linear-gradient(
    90deg,
    rgba(9, 13, 18, 0.86) 0%,
    rgba(9, 13, 18, 0.45) 55%,
    rgba(9, 13, 18, 0.16) 100%
  );
}

.oc-bg-chip,
.oc-cat-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 10px;
  border-radius: 8px;
  font: inherit;
  font-size: 11.5px;
  font-weight: 500;
  color: rgba(var(--v-theme-on-surface), 0.78);
  background: rgba(var(--v-theme-on-surface), 0.06);
  border: 1px solid rgba(var(--v-theme-on-surface), 0.12);
  appearance: none;
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.oc-bg-chip:hover,
.oc-cat-pill:hover {
  background: rgba(var(--v-theme-on-surface), 0.12);
  color: rgba(var(--v-theme-on-surface), 0.96);
}

.oc-bg-chip.is-active,
.oc-cat-pill.is-active {
  background: var(--oc-brand, #2b4bff);
  border-color: var(--oc-brand, #2b4bff);
  color: #ffffff;
}

.oc-bg-grid {
  grid-template-columns: repeat(auto-fill, minmax(134px, 1fr));
}

.oc-preset-tile {
  aspect-ratio: 16 / 9;
  padding: 0;
  margin: 0;
  border: 2px solid transparent;
  background: #11171c;
  appearance: none;
  transition: border-color 0.14s ease, transform 0.14s ease;
}

.oc-preset-tile.is-auto-hint {
  border-color: rgba(255, 255, 255, 0.36);
}

.oc-preset-tile.is-selected {
  border-color: #2b4bff;
}

.oc-preset-tile__overlay {
  background: linear-gradient(
    0deg,
    rgba(9, 13, 18, 0.86) 0%,
    rgba(9, 13, 18, 0.18) 55%,
    rgba(9, 13, 18, 0.0) 100%
  );
}
</style>
