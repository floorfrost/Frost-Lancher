<template>
  <div>
    <SettingCard v-if="!IS_ANDROID" class="mb-4" :title="t('setting.motionQuality')" icon="animation">
      <template #header-action>
        <v-chip
          size="small"
          color="primary"
          variant="tonal"
          class="font-semibold uppercase tracking-wide"
          data-testid="motion-active-tier-chip"
        >
          {{ t('setting.motionActiveTier', { tier: motionEffectiveLabel }) }}
        </v-chip>
      </template>
      <p class="text-xs text-medium-emphasis mb-3">
        {{ t('setting.motionQualityDescription') }}
      </p>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          v-for="opt in motionOptions"
          :key="opt.value"
          type="button"
          :data-testid="`motion-preset-${opt.value}`"
          class="motion-preset-card surface-card-row text-left p-3.5 rounded-xl flex flex-col gap-1.5"
          :class="{ 'is-selected': motionPreset === opt.value }"
          :aria-pressed="motionPreset === opt.value"
          @click="motionPreset = opt.value"
        >
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <v-icon size="18" :color="motionPreset === opt.value ? 'primary' : undefined">{{ opt.icon }}</v-icon>
              <span class="font-bold text-sm truncate">{{ opt.title }}</span>
            </div>
            <v-icon v-if="motionPreset === opt.value" size="16" color="primary">check_circle</v-icon>
          </div>
          <span class="text-xs opacity-75 leading-snug">{{ opt.hint }}</span>
        </button>
      </div>
    </SettingCard>

    <SettingCard class="mb-4" :title="t('setting.sidebarStyle')" icon="dashboard">
      <div class="grid grid-cols-1 md:grid-cols-12 gap-4">
        <div class="md:col-span-5 flex justify-center items-center">
          <!-- Live Preview -->
          <div
            data-testid="sidebar-style-preview"
            class="sidebar-preview-container elevation-1 rounded-lg"
            :class="{ 'is-dark': isDark }"
          >
            <div class="sidebar-preview-wrapper">
              <div
                :class="[
                  'sidebar-preview',
                  `position-${sidebarPosition}`,
                  `style-${sidebarStyle}`,
                  `align-${sidebarAlign}`,
                ]"
                :style="{ transform: `scale(${sidebarScale / 100})` }"
              >
                <div class="sidebar-preview-main">
                  <div v-if="sidebarStyle === 'classic'" class="sidebar-preview-classic">
                    <div class="preview-sidebar-item"></div>
                    <div class="preview-sidebar-item"></div>
                    <div class="preview-sidebar-item"></div>
                  </div>
                  <div v-else class="sidebar-preview-notch">
                    <div class="sidebar-preview-notch-item"></div>
                    <div class="sidebar-preview-notch-item"></div>
                    <div class="sidebar-preview-notch-item"></div>
                  </div>
                  <div class="sidebar-preview-content">
                    <div class="sidebar-preview-content-header"></div>
                    <div class="sidebar-preview-content-body"></div>
                  </div>
                </div>
              </div>
            </div>
            <div class="sidebar-preview-caption text-caption text-center mt-2">
              {{ t('setting.livePreview') }}
            </div>
          </div>
        </div>
        <div class="md:col-span-7">
          <v-list class="transparent-list">
            <!-- Style -->
            <SettingItem
              :title="t('setting.sidebarStyle')"
              :description="t('setting.sidebarStyleHint')"
            >
              <template #action>
                <v-btn-toggle
                  v-roving-tabindex
                  v-model="sidebarStyleIndex"
                  mandatory
                  density="compact"
                  color="primary"
                  :aria-label="t('setting.sidebarStyle')"
                >
                  <v-btn size="small">
                    <v-icon start size="small">view_sidebar</v-icon>
                    {{ t('setting.sidebarClassic') }}
                  </v-btn>
                  <v-btn size="small">
                    <v-icon start size="small">dashboard</v-icon>
                    {{ t('setting.sidebarNotch') }}
                  </v-btn>
                </v-btn-toggle>
              </template>
            </SettingItem>
            <v-divider class="my-2" />

            <!-- Position -->
            <SettingItem :title="t('setting.sidebarPosition')">
              <template #action>
                <v-btn-toggle
                  v-roving-tabindex
                  v-model="sidebarPositionIndex"
                  mandatory
                  density="compact"
                  color="primary"
                  :aria-label="t('setting.sidebarPosition')"
                >
                  <v-btn size="small">
                    <v-icon size="small">arrow_back</v-icon>
                  </v-btn>
                  <v-btn size="small">
                    <v-icon size="small">arrow_forward</v-icon>
                  </v-btn>
                  <v-btn v-if="sidebarStyle === 'notch'" size="small">
                    <v-icon size="small">arrow_upward</v-icon>
                  </v-btn>
                  <v-btn v-if="sidebarStyle === 'notch'" size="small">
                    <v-icon size="small">arrow_downward</v-icon>
                  </v-btn>
                </v-btn-toggle>
              </template>
            </SettingItem>

            <!-- Notch Specific -->
            <template v-if="sidebarStyle === 'notch'">
              <v-divider class="my-2" />
              <SettingItem :title="t('setting.sidebarAlign')">
                <template #action>
                  <v-btn-toggle
                    v-roving-tabindex
                    v-model="sidebarAlignIndex"
                    mandatory
                    dense
                    color="primary"
                    rounded="pill"
                    :aria-label="t('setting.sidebarAlign')"
                  >
                    <v-btn size="small"><v-icon size="small">format_align_left</v-icon></v-btn>
                    <v-btn size="small"><v-icon size="small">format_align_center</v-icon></v-btn>
                    <v-btn size="small"><v-icon size="small">format_align_right</v-icon></v-btn>
                  </v-btn-toggle>
                </template>
              </SettingItem>

              <v-divider class="my-2" />
              <SettingItem
                :title="t('setting.sidebarAutoHide')"
                :description="t('setting.sidebarAutoHideHint')"
              >
                <template #action>
                  <v-switch v-model="sidebarAutoHide" color="primary" hide-details dense />
                </template>
              </SettingItem>

              <v-divider class="my-2" />
              <SettingItem :title="`${t('setting.sidebarScale')} (${sidebarScale}%)`">
                <template #action>
                  <div class="w-32">
                    <v-slider
                      v-model="sidebarScale"
                      :min="50"
                      :max="150"
                      :step="5"
                      hide-details
                      thumb-label
                      color="primary"
                      dense
                    ></v-slider>
                  </div>
                </template>
              </SettingItem>
            </template>

            <v-divider class="my-2" />
            <!-- Show Only Pinned Instances -->
            <SettingItem
              :title="t('setting.sidebarShowOnlyPinned')"
              :description="t('setting.sidebarShowOnlyPinnedHint')"
            >
              <template #action>
                <v-switch v-model="sidebarShowOnlyPinned" color="primary" hide-details dense />
              </template>
            </SettingItem>
          </v-list>
        </div>
      </div>
    </SettingCard>
    <SettingCard class="mb-4" :title="t('setting.themeSettings')" icon="style">
      <AppearanceItems :theme="currentTheme" @save="onSave" />

      <!-- Theme Store Management (always shown) -->
      <v-divider class="my-4" />
      <SettingItem
        :title="t('setting.themeStore.name')"
        :description="t('setting.themeStore.description')"
      >
        <template #action>
          <v-btn variant="outlined" @click="showSaveDialog = true">
            <v-icon start size="small">save</v-icon>
            {{ t('setting.themeStore.saveToStore') }}
          </v-btn>
        </template>
      </SettingItem>

      <!-- Stored Themes List -->
      <div v-if="storedThemes.length > 0" class="px-4 pb-2">
        <div class="text-caption grey--text mb-2">{{ t('setting.themeStore.savedThemes') }}</div>
        <div class="flex flex-wrap gap-2">
          <v-chip
            v-for="theme in storedThemes"
            :key="theme.name"
            closable
            density="compact"
            variant="outlined"
            @click="onLoadTheme(theme.name)"
            @click:close="onDeleteTheme(theme.name)"
          >
            <template #prepend>
              <v-icon size="small">palette</v-icon>
            </template>
            {{ theme.name }}
          </v-chip>
        </div>
      </div>
      <div v-else class="px-4 pb-2 text-caption grey--text">
        {{ t('setting.themeStore.noSavedThemes') }}
      </div>

      <!-- Save Theme Dialog -->
      <v-dialog v-model="showSaveDialog" max-width="400">
        <v-card :title="t('setting.themeStore.saveDialogTitle')">
          <v-card-text>
            <v-text-field
              v-model="newThemeName"
              :label="t('setting.themeStore.themeName')"
              :hint="t('setting.themeStore.themeNameHint')"
              persistent-hint
              autofocus
              @keydown.enter="onSaveToStore"
            />
          </v-card-text>
          <v-card-actions>
            <v-spacer />
            <v-btn @click="showSaveDialog = false" variant="text">{{ t('shared.cancel') }}</v-btn>
            <v-btn
              color="primary"
              :disabled="!newThemeName.trim()"
              @click="onSaveToStore"
              variant="text"
            >
              {{ t('modified.save') }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>

      <!-- Load Theme Confirmation Dialog -->
      <v-dialog v-model="showLoadConfirmDialog" max-width="400">
        <v-card
          :title="t('setting.themeStore.loadConfirmTitle')"
          :text="t('setting.themeStore.loadConfirmMessage')"
        >
          <v-card-actions>
            <v-spacer />
            <v-btn @click="showLoadConfirmDialog = false" variant="text">{{
              t('shared.cancel')
            }}</v-btn>
            <v-btn color="warning" @click="confirmLoadTheme" variant="text">
              {{ t('setting.themeStore.loadTheme') }}
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-dialog>

      <template v-if="env && env.os === 'linux'">
        <v-divider class="my-4" />
        <SettingItemCheckbox
          v-model="linuxTitlebar"
          :title="t('setting.linuxTitlebar')"
          :description="t('setting.linuxTitlebarDescription')"
        />
      </template>
    </SettingCard>

  </div>
</template>

<script setup lang="ts">
import SettingCard from '@/components/SettingCard.vue'
import AppearanceItems from '@/components/AppearanceItems.vue'
import { vRovingTabindex } from '@/directives/rovingTabindex'
import SettingItem from '@/components/SettingItem.vue'
import SettingItemCheckbox from '@/components/SettingItemCheckbox.vue'
import { useLocalStorage } from '@vueuse/core'
import { kEnvironment } from '@/composables/environment'
import { kSettingsState } from '@/composables/setting'
import { useInjectSidebarSettings } from '@/composables/sidebarSettings'
import { kTheme } from '@/composables/theme'
import { MotionPreset, useMotionSettings } from '@/composables/motion'
import { IS_ANDROID } from '@/composables/platformTarget'
import { injection } from '@/util/inject'
import { Ref, computed, watch, ref } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

const env = injection(kEnvironment)
const {
  isDark,
  currentTheme,
  saveCurrentTheme,
  storedThemes,
  saveToStore,
  loadFromStore,
  deleteFromStore,
  refreshStoredThemes,
} = injection(kTheme)
const { state } = injection(kSettingsState)

const linuxTitlebar = computed({
  get: () => state.value?.linuxTitlebar ?? false,
  set: (v) => state.value?.linuxTitlebarSet(v),
})

function onSave() {
  saveCurrentTheme()
}

// --- Theme Store Management ---
const showSaveDialog = ref(false)
const showLoadConfirmDialog = ref(false)
const newThemeName = ref('')
const pendingLoadThemeName = ref('')

async function onSaveToStore() {
  const name = newThemeName.value.trim()
  if (!name) return
  newThemeName.value = ''
  showSaveDialog.value = false
  await saveToStore(name)
}

function onLoadTheme(name: string) {
  pendingLoadThemeName.value = name
  showLoadConfirmDialog.value = true
}

async function confirmLoadTheme() {
  await loadFromStore(pendingLoadThemeName.value)
  showLoadConfirmDialog.value = false
  pendingLoadThemeName.value = ''
}

async function onDeleteTheme(name: string) {
  await deleteFromStore(name)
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
    case 'ultra':
      return t('setting.motionUltra')
    case 'balanced':
      return t('setting.motionBalanced')
    case 'lite':
    default:
      return t('setting.motionLite')
  }
})

// --- UI Customization State ---
const sidebarSettings = useInjectSidebarSettings()
const sidebarPosition = sidebarSettings.position
const sidebarStyle = sidebarSettings.style
const sidebarAlign = sidebarSettings.align
const sidebarScale = sidebarSettings.scale
const sidebarAutoHide = sidebarSettings.autoHide
const sidebarShowOnlyPinned = sidebarSettings.showOnlyPinned
const myStuffStyle = useLocalStorage('myStuffStyle', 'new', { writeDefaults: false }) as Ref<'old' | 'new'>

// --- Computed Properties for UI Controls ---

// Sidebar Position Selector
const sidebarPositionIndex = computed({
  get: () => {
    const positions = ['left', 'right', 'top', 'bottom']
    return positions.indexOf(sidebarPosition.value)
  },
  set: (v: number) => {
    const positions: Array<'left' | 'right' | 'top' | 'bottom'> = ['left', 'right', 'top', 'bottom']
    sidebarPosition.value = positions[v] || 'left'
  },
})

// Sidebar Style Selector
const sidebarStyles = ['classic', 'notch'] as const
const sidebarStyleIndex = computed({
  get: () => sidebarStyles.indexOf(sidebarStyle.value),
  set: (v) => {
    sidebarStyle.value = sidebarStyles[v]
  },
})

// My Stuff Style Selector
const myStuffStyles = ['old', 'new'] as const
const myStuffStyleIndex = computed({
  get: () => myStuffStyles.indexOf(myStuffStyle.value as any),
  set: (v) => {
    myStuffStyle.value = myStuffStyles[v] as 'old' | 'new'
  },
})

// Sidebar Alignment Selector
const sidebarAlignments = ['start', 'center', 'end'] as const
const sidebarAlignIndex = computed({
  get: () => {
    const aligns = ['start', 'center', 'end']
    return aligns.indexOf(sidebarAlign.value)
  },
  set: (v: number) => {
    const aligns: Array<'start' | 'center' | 'end'> = ['start', 'center', 'end']
    sidebarAlign.value = aligns[v] || 'center'
  },
})

// --- Watchers ---
// Auto-reset position to Left when switching to Classic from Top/Bottom
watch(sidebarStyle, (newStyle) => {
  if (
    newStyle === 'classic' &&
    (sidebarPosition.value === 'top' || sidebarPosition.value === 'bottom')
  ) {
    sidebarPosition.value = 'left'
  }
})
</script>

<style scoped>
.v-card {
}

.transparent-bg {
  background-color: transparent !important;
}

.motion-preset-card {
  cursor: pointer;
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.18s ease, background-color 0.18s ease, box-shadow 0.2s ease;
}

.motion-preset-card:hover {
  transform: translate3d(0, -2px, 0);
}

.motion-preset-card.is-selected {
  border-color: rgb(var(--v-theme-primary)) !important;
  background: rgba(var(--v-theme-primary), 0.12) !important;
  box-shadow: 0 0 0 1px rgba(var(--v-theme-primary), 0.35), 0 8px 20px -6px rgba(56, 189, 248, 0.28) !important;
}

.style-option-card {
  cursor: pointer;
  transition: all 0.2s ease-in-out;
  position: relative;
}

.style-option-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.12);
}

.style-option-card.selected {
  border-color: var(--v-primary-base);
  background-color: rgba(var(--v-primary-base), 0.04);
}

.check-icon {
  position: absolute;
  top: 12px;
  right: 12px;
}

.style-preview-container {
  width: 100%;
  height: 140px;
  border-radius: 8px;
  background-color: #f5f5f5;
  overflow: hidden;
  padding: 8px;
}

/* Preview Styles */
.style-preview-old,
.style-preview-new {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.preview-header {
  height: 16px;
  background-color: #e0e0e0;
  border-radius: 4px;
}

.preview-sidebar {
  width: 25%;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding-right: 4px;
}

.preview-sidebar-item {
  height: 8px;
  background-color: #bdbdbd;
  border-radius: 2px;
}

.preview-content {
  flex-grow: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.preview-content-row {
  height: 12px;
  background-color: #eeeeee;
  border-radius: 2px;
}

.preview-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 4px;
  flex-grow: 1;
}

.preview-grid-item {
  background-color: #bdbdbd;
  border-radius: 4px;
}

/* Sidebar Preview (adapts cleanly between white/grey in Light Mode and black/grey in Dark Mode) */
.sidebar-preview-container {
  --preview-container-bg: #f1f5f9;
  --preview-container-border: rgba(15, 23, 42, 0.08);
  --preview-main-bg: #ffffff;
  --preview-main-border: #cbd5e1;
  --preview-sidebar-bg: #e2e8f0;
  --preview-item-bg: #94a3b8;
  --preview-content-bg: #f8fafc;
  --preview-header-bg: #e2e8f0;
  --preview-body-bg: #eef2f6;
  --preview-caption-color: #475569;
  width: 100%;
  height: 200px;
  background-color: var(--preview-container-bg);
  border: 1px solid var(--preview-container-border);
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  padding: 16px;
  transition: background-color 0.2s ease, border-color 0.2s ease;
}

.sidebar-preview-container.is-dark {
  --preview-container-bg: #0b0e14;
  --preview-container-border: rgba(255, 255, 255, 0.10);
  --preview-main-bg: #11151d;
  --preview-main-border: #2a313d;
  --preview-sidebar-bg: #1d232e;
  --preview-item-bg: #4b5563;
  --preview-content-bg: #161a23;
  --preview-header-bg: #323a46;
  --preview-body-bg: #1f2530;
  --preview-caption-color: #9ca3af;
}

.sidebar-preview-caption {
  color: var(--preview-caption-color);
}

.sidebar-preview-wrapper {
  width: 160px;
  height: 100px;
  position: relative;
}

.sidebar-preview {
  width: 100%;
  height: 100%;
  transform-origin: center;
}

.sidebar-preview-main {
  width: 100%;
  height: 100%;
  background-color: var(--preview-main-bg);
  border: 1px solid var(--preview-main-border);
  border-radius: 4px;
  display: flex;
  overflow: hidden;
  transition: background-color 0.2s ease, border-color 0.2s ease;
}

/* Position modifiers */
.sidebar-preview.position-left .sidebar-preview-main {
  flex-direction: row;
}
.sidebar-preview.position-right .sidebar-preview-main {
  flex-direction: row-reverse;
}
.sidebar-preview.position-top .sidebar-preview-main {
  flex-direction: column;
}
.sidebar-preview.position-bottom .sidebar-preview-main {
  flex-direction: column-reverse;
}

/* Classic Sidebar */
.sidebar-preview-classic {
  width: 24px;
  background-color: var(--preview-sidebar-bg);
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 4px 0;
  gap: 4px;
  transition: background-color 0.2s ease;
}

.preview-sidebar-item {
  width: 12px;
  height: 8px;
  background-color: var(--preview-item-bg);
  border-radius: 2px;
}

/* Notch Sidebar */
.sidebar-preview-notch {
  display: flex;
  padding: 4px;
  gap: 4px;
  background-color: transparent; /* Ensure visibility against main bg */
}

/* Horizontal alignment for Top/Bottom */
.sidebar-preview.position-top .sidebar-preview-notch,
.sidebar-preview.position-bottom .sidebar-preview-notch {
  width: 100%;
  flex-direction: row;
  height: 24px;
  align-items: center;
}

/* Vertical alignment for Left/Right */
.sidebar-preview.position-left .sidebar-preview-notch,
.sidebar-preview.position-right .sidebar-preview-notch {
  height: 100%;
  flex-direction: column;
  width: 24px;
  justify-content: center; /* Default vertical align */
}

.sidebar-preview-notch-item {
  width: 12px;
  height: 12px;
  background-color: var(--preview-item-bg);
  border-radius: 3px;
  flex-shrink: 0;
}

/* Notch Alignment - Horizontal (Top/Bottom) */
.sidebar-preview.position-top.align-start .sidebar-preview-notch,
.sidebar-preview.position-bottom.align-start .sidebar-preview-notch {
  justify-content: flex-start;
}
.sidebar-preview.position-top.align-center .sidebar-preview-notch,
.sidebar-preview.position-bottom.align-center .sidebar-preview-notch {
  justify-content: center;
}
.sidebar-preview.position-top.align-end .sidebar-preview-notch,
.sidebar-preview.position-bottom.align-end .sidebar-preview-notch {
  justify-content: flex-end;
}

/* Notch Alignment - Vertical (Left/Right) */
.sidebar-preview.position-left.align-start .sidebar-preview-notch,
.sidebar-preview.position-right.align-start .sidebar-preview-notch {
  justify-content: flex-start;
}
.sidebar-preview.position-left.align-center .sidebar-preview-notch,
.sidebar-preview.position-right.align-center .sidebar-preview-notch {
  justify-content: center;
}
.sidebar-preview.position-left.align-end .sidebar-preview-notch,
.sidebar-preview.position-right.align-end .sidebar-preview-notch {
  justify-content: flex-end;
}

.sidebar-preview-content {
  flex-grow: 1;
  background-color: var(--preview-content-bg);
  padding: 8px;
  transition: background-color 0.2s ease;
}

.sidebar-preview-content-header {
  height: 8px;
  width: 50%;
  background-color: var(--preview-header-bg);
  border-radius: 2px;
  margin-bottom: 4px;
}

.sidebar-preview-content-body {
  height: 60%;
  background-color: var(--preview-body-bg);
  border-radius: 2px;
}
</style>
