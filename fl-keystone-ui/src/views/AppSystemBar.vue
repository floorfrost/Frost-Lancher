<template>
  <v-system-bar
    v-roving-tabindex
    topbar
    window
    role="toolbar"
    :aria-label="systemBarAriaLabel"
    class="moveable static! flex shrink-0 w-full grow-0 justify-start! overflow-hidden gap-1 p-0 text-[.875rem]! bg-[transparent]! color-[#0f172acc] dark:color-[#ffffffb3] pr-0 h-[30px]! min-h-[30px]! max-h-[30px]!"
    :style="{ 'backdrop-filter': `blur(${blurAppBar}px)` }"
  >
    <span
      v-if="back"
      class="flex shrink grow-0 p-0 h-full items-center"
    >
      <div
        v-if="shouldShiftBackControl"
        class="w-[80px]"
      />
      <button
        type="button"
        v-ripple
        class="system-bar-back-btn non-moveable flex cursor-pointer select-none items-center h-full w-[80px]"
        :aria-label="backAriaLabel"
        @click="onBack"
      >
        <v-icon size="small" aria-hidden="true">
          arrow_back
        </v-icon>
      </button>
    </span>
    <slot />

    <div class="frost-brand-badge flex items-center gap-2 select-none px-3 pointer-events-none shrink-0">
      <img src="@/assets/logo.png" class="frost-brand-logo w-4.5 h-4.5 rounded-full object-cover shadow border border-cyan-500/40 dark:border-cyan-400/40" />
      <span class="font-black tracking-widest text-xs text-sky-600 dark:text-cyan-400 drop-shadow-sm whitespace-nowrap">FROST LAUNCHER</span>
    </div>

    <AppAudioPlayer
      v-if="!noDebug"
      class="ml-2 min-w-0 shrink overflow-hidden"
    />

    <div class="flex-grow min-w-1"/>

    <AppSystemBarBadge
      v-if="gamepadConnected"
      v-shared-tooltip.bottom="() => gamepadLabel"
      icon="sports_esports"
      :text="gamepadLabel"
      :aria-label="gamepadLabel"
      can-hide-text
      class="gamepad-badge"
      @click="openPalette"
    />


    <div
      v-if="!noUser"
      class="frost-search-pill non-moveable flex items-center gap-1.5 cursor-pointer select-none transition-all px-2.5 py-0.5 mr-2 shrink-0 whitespace-nowrap"
      v-shared-tooltip.bottom="() => t('commandPalette.openHint', { shortcut: paletteShortcut })"
      @click="openPalette"
    >
      <v-icon size="14" class="text-sky-600 dark:text-sky-400 shrink-0">search</v-icon>
      <span class="text-xs text-slate-700 dark:text-white/85 font-medium whitespace-nowrap">Quick Action</span>
      <kbd v-if="paletteShortcut" class="palette-hotkey shrink-0">{{ paletteShortcut }}</kbd>
    </div>


    <AppSystemBarBadge
      v-if="!noTask"
      v-shared-tooltip.bottom="() => taskTooltip"
      icon="assignment"
      :can-hide-text="!taskInlineText"
      :text="taskInlineText"
      :class="{ 'frost-task-badge--running frost-ambient-anim': count > 0 }"
      @click="showTaskDialog()"
    />
    <AppSystemBarBadge
      v-if="tutor"
      id="tutor-button"
      v-shared-tooltip.bottom="() => t('tutorial.tooltip')"
      icon="quiz"
      :text="t('help')"
      can-hide-text
      @click="tutor.start()"
    />

    <span
      v-roving-tabindex
      class="flex h-full shrink grow-0 p-0"
      role="group"
      :aria-label="windowControlsAriaLabel"
    >
      <button
        v-if="!hideWindowControl"
        type="button"
        v-ripple
        :aria-label="minimizeAriaLabel"
        class="non-moveable system-btn"
        @click="minimize"
      >
        <v-icon size="small" aria-hidden="true">minimize</v-icon>
      </button>
      <button
        v-if="!hideWindowControl"
        type="button"
        v-ripple
        :aria-label="maximizeAriaLabel"
        class="non-moveable system-btn"
        @click="maximize"
      >
        <v-icon size="small" aria-hidden="true">crop_din</v-icon>
      </button>
      <button
        v-if="!hideWindowControl"
        type="button"
        v-ripple
        :aria-label="closeAriaLabel"
        class="non-moveable system-btn system-btn--close"
        @click="close"
      >
        <v-icon size="small" aria-hidden="true">close</v-icon>
      </button>
    </span>
  </v-system-bar>
</template>
<script lang="ts" setup>
import { useDialog } from '../composables/dialog'
import { useTaskCount } from '../composables/task'
import { useGamepad } from '@/composables/gamepad'

import { injection } from '@/util/inject'
import { useWindowStyle } from '@/composables/windowStyle'
import { kTutorial } from '@/composables/tutorial'
import AppSystemBarBadge from '@/components/AppSystemBarBadge.vue'
import AppAudioPlayer from '@/components/AppAudioPlayer.vue'
import { kTheme } from '@/composables/theme'
import { useCommandPaletteVisible } from '@/composables/commandPalette'
import { kNetworkStatus } from '@/composables/useNetworkStatus'
import { vRovingTabindex } from '@/directives/rovingTabindex'
import { vSharedTooltip } from '@/directives/sharedTooltip'
import { getExpectedSize } from '@/util/size'

import { kSettingsState } from '@/composables/setting'
import { formatShortcutDisplay } from '@/util/shortcut'

const props = defineProps<{
  noUser?: boolean
  noTask?: boolean
  noDebug?: boolean
  back?: boolean
}>()

const { blurAppBar } = injection(kTheme)
const { state: settingsState } = injection(kSettingsState)
const { maximize, minimize, close, hide } = windowController
const { shouldShiftBackControl, hideWindowControl } = useWindowStyle()
const { show: showTaskDialog } = useDialog('task')
const { t } = useI18n()
const { count } = useTaskCount()
// Optional: the standalone multiplayer/app windows don't provide network status.
const networkStatus = inject(kNetworkStatus, undefined)?.status ?? ref(null)
const tutor = inject(kTutorial, undefined)

const taskSpeedText = computed(() => networkStatus.value?.downloadSpeed
  ? `${getExpectedSize(networkStatus.value.downloadSpeed)}/s`
  : '')
const taskCountText = computed(() => count.value === 0
  ? t('task.empty')
  : t('task.nTaskRunning', { count: count.value }))
const taskInlineText = computed(() => {
  if (count.value === 0) return ''
  return taskSpeedText.value || taskCountText.value
})
const taskTooltip = computed(() => {
  if (count.value === 0) return t('task.empty')
  if (taskSpeedText.value) return `${taskCountText.value} · ${taskSpeedText.value}`
  return taskCountText.value
})

const paletteShown = useCommandPaletteVisible()
const { isActive: gamepadActive, connected: gamepadConnected, name: gamepadName, labels: gamepadLabels } = useGamepad()
const paletteShortcut = computed(() => {
  if (gamepadActive.value) {
    // Start / Menu button opens the palette in gamepad mode.
    return gamepadLabels.value.menu
  }
  const custom = settingsState.value?.quickActionShortcut
  return formatShortcutDisplay(custom || '')
})
const gamepadLabel = computed(() => gamepadName.value || t('gamepad.connected'))
const openPalette = () => { paletteShown.value = true }

const router = useRouter()
const onBack = () => {
  router.back()
}

const systemBarAriaLabel = 'Window'
const backAriaLabel = computed(() => t('shared.back'))
const minimizeAriaLabel = 'Minimize'
const maximizeAriaLabel = 'Maximize'
const closeAriaLabel = 'Close'
const windowControlsAriaLabel = 'Window controls'
</script>
<style lang="css" scoped>
/* Keep a long controller name from pushing/overflowing the bar. */
.gamepad-badge {
  max-width: 180px;
  overflow: hidden;
}
.gamepad-badge :deep(.whitespace-nowrap) {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}

.system-btn {
  @apply  h-full top-0 mr-0 flex cursor-pointer select-none items-center justify-center px-3 py-1 after:hidden! w-[40px] min-w-[40px];
  font-size: 16px !important;
  transition: all 0.3s cubic-bezier(0.25, 0.8, 0.5, 1);
  background: transparent;
  border: 0;
  color: inherit;
  appearance: none;
}

.system-btn:hover {
  background: var(--color-highlight-bg);
}

.system-btn--close:hover {
  background: rgb(209, 12, 12);
  color: #ffffff;
}

.system-bar-back-btn:hover {
  background: var(--color-highlight-bg);
}

.system-btn:focus-visible,
.system-bar-back-btn:focus-visible {
  outline: 2px solid rgba(var(--v-theme-primary), 0.7);
  outline-offset: -2px;
}

.system-bar-back-btn {
  background: transparent;
  border: 0;
  color: inherit;
  appearance: none;
  justify-content: center;
}

.frost-search-pill {
  background: var(--frost-pill-bg);
  backdrop-filter: blur(16px) saturate(190%);
  -webkit-backdrop-filter: blur(16px) saturate(190%);
  border: 1px solid var(--frost-glass-border);
  border-radius: 9999px;
  height: 24px;
  box-shadow: var(--frost-glass-shadow);
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;
}

.frost-search-pill:hover {
  background: var(--frost-pill-hover-bg);
  border-color: rgba(56, 189, 248, 0.55);
  transform: translate3d(0, -1px, 0) scale(1.02);
  box-shadow: 0 6px 20px -2px rgba(14, 165, 233, 0.22), 0 0 14px rgba(56, 189, 248, 0.25);
}

.frost-search-pill:active {
  transform: scale(0.96);
}

.frost-task-badge--running {
  color: rgb(var(--v-theme-primary)) !important;
  animation: frostTaskPulse 2s ease-in-out infinite;
}

@keyframes frostTaskPulse {
  0%, 100% { opacity: 0.85; }
  50% { opacity: 1; text-shadow: 0 0 10px rgba(56, 189, 248, 0.65); }
}

.palette-hotkey {
  margin-left: 8px;
  font-family: ui-monospace, SFMono-Regular, monospace;
  font-size: 10px;
  line-height: 1;
  padding: 2px 5px;
  border-radius: 4px;
  background: rgba(125, 125, 125, 0.18);
  border: 1px solid rgba(125, 125, 125, 0.28);
  color: inherit;
  opacity: 0.75;
}

@media (max-width: 880px) {
  .palette-hotkey {
    margin-left: 4px;
  }
}
</style>
