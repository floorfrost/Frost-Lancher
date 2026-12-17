<template>
  <div
    v-if="!isHorizontal"
    ref="classicSidebarRef"
    data-testid="app-sidebar"
    role="navigation"
    aria-orientation="vertical"
    :aria-label="navigationAriaLabel"
    class="sidebar moveable z-10"
    :style="{ 'backdrop-filter': `blur(${blurSidebar}px) saturate(190%)`, '-webkit-backdrop-filter': `blur(${blurSidebar}px) saturate(190%)`, backgroundColor: sideBarColor }"
  >
    <div
      class="sidebar-classic__active-indicator"
      :style="classicIndicatorStyle"
      aria-hidden="true"
    />
    <div v-roving-tabindex role="group" class="sidebar__section">
      <button
        v-shared-tooltip.right="() => t('shared.back')"
        type="button"
        class="sidebar-back-btn non-moveable"
        :aria-label="backAriaLabel"
        @click="goBack"
      >
        <v-icon :size="18">
          arrow_back
        </v-icon>
      </button>

      <AppSideBarItem
        id="my-stuff-button"
        data-testid="nav-accounts"
        v-shared-tooltip.right="() => t('myStuff')"
        to="/me"
        :aria-label="myStuffAriaLabel"
        @contextmenu.prevent="onAccountContextMenu"
      >
        <PlayerAvatar
          class="overflow-hidden rounded-full"
          :src="gameProfile?.textures?.SKIN?.url"
          :dimension="32"
        />
      </AppSideBarItem>

      <AppSideBarItem
        data-testid="nav-store"
        v-shared-tooltip.right="() => t('store.name', 2)"
        to="/store"
        :aria-label="storeAriaLabel"
      >
        <v-icon class="sidebar-item__icon" :size="28">
          store
        </v-icon>
      </AppSideBarItem>

      <AppSideBarItem
        data-testid="nav-servers"
        v-shared-tooltip.right="() => t('servers.title')"
        to="/servers"
        :aria-label="serversAriaLabel"
      >
        <v-icon class="sidebar-item__icon" :size="26">
          dns
        </v-icon>
      </AppSideBarItem>

      <AppSideBarItem
        data-testid="nav-agent"
        v-shared-tooltip.right="agentTooltip"
        clickable
        :aria-label="agentAriaLabel"
        @click="openAgent"
      >
        <v-badge
          v-if="agentConfirmationPending"
          data-testid="nav-agent-confirmation"
          color="warning"
          dot
          location="top end"
        >
          <v-icon class="sidebar-item__icon" color="warning" :size="23">priority_high</v-icon>
        </v-badge>
        <v-progress-circular
          v-else-if="agentRunningInBackground"
          data-testid="nav-agent-running"
          class="sidebar-item__icon"
          color="primary"
          indeterminate
          :size="22"
          :width="2"
        />
        <v-icon v-else class="sidebar-item__icon" :size="23">
          smart_toy
        </v-icon>
      </AppSideBarItem>
    </div>

    <div class="sidebar__divider" />

    <div
      ref="instancesScrollEl"
      v-roving-tabindex
      role="group"
      class="sidebar__instances"
    >
      <AppSideBarInstances />
    </div>

    <div class="sidebar__divider" />

    <div v-roving-tabindex role="group" class="sidebar__section">
      <AppSideBarItem
        v-if="!IS_ANDROID"
        data-testid="nav-multiplayer"
        v-shared-tooltip.right="() => t('multiplayer.togetherName')"
        clickable
        :active="isMultiplayerActive"
        :aria-label="multiplayerAriaLabel"
        @click="goMultiplayer"
      >
        <v-icon class="sidebar-item__icon" :size="23">
          hub
        </v-icon>
      </AppSideBarItem>

      <AppSideBarItem
        data-testid="nav-update-notes"
        v-shared-tooltip.right="() => t('updateNotes.title')"
        to="/update-notes"
        :aria-label="updateNotesAriaLabel"
      >
        <v-badge
          right
          overlap
          dot
          color="primary"
          :model-value="state?.updateStatus !== 'none'"
        >
          <v-icon class="sidebar-item__icon" :size="22">
            rocket_launch
          </v-icon>
        </v-badge>
      </AppSideBarItem>

      <AppSideBarItem
        data-testid="nav-settings"
        v-shared-tooltip.right="() => t('setting.name', 2)"
        to="/setting"
        :aria-label="settingsAriaLabel"
      >
        <v-badge
          right
          overlap
          :model-value="state?.updateStatus !== 'none'"
        >
          <template #badge>
            <span aria-hidden="true">{{ 1 }}</span>
          </template>
          <v-icon class="sidebar-item__icon">
            settings
          </v-icon>
        </v-badge>
      </AppSideBarItem>
    </div>
  </div>

  <div
    v-else
    role="navigation"
    aria-orientation="horizontal"
    :aria-label="navigationAriaLabel"
    class="sidebar-horizontal moveable z-10 rounded-[0.75rem] flex flex-row items-center px-2 h-12 mx-2 my-2 elevation-4"
    :style="{ 'backdrop-filter': `blur(${blurSidebar}px) saturate(190%)`, '-webkit-backdrop-filter': `blur(${blurSidebar}px) saturate(190%)`, backgroundColor: sideBarColor }"
  >
    <div v-roving-tabindex role="group" class="flex flex-row items-center flex-grow-0">
      <v-btn
        v-shared-tooltip.bottom="t('shared.back')"
        icon
        :aria-label="backAriaLabel"
        class="non-moveable mr-1"
        @click="goBack"
      >
        <v-icon>arrow_back</v-icon>
      </v-btn>

      <v-btn
        id="my-stuff-button"
        data-testid="nav-accounts"
        v-shared-tooltip.bottom="t('myStuff')"
        icon
        to="/me"
        :aria-label="myStuffAriaLabel"
        class="non-moveable mr-1"
        @contextmenu.prevent="onAccountContextMenu"
      >
        <PlayerAvatar
          class="overflow-hidden rounded-full"
          :src="gameProfile?.textures?.SKIN?.url"
          :dimension="28"
        />
      </v-btn>

      <v-btn
        data-testid="nav-store"
        v-shared-tooltip.bottom="t('store.name', 2)"
        icon
        to="/store"
        :aria-label="storeAriaLabel"
        class="non-moveable mr-1"
      >
        <v-icon :size="28">store</v-icon>
      </v-btn>

      <v-btn
        data-testid="nav-servers"
        v-shared-tooltip.bottom="t('servers.title')"
        icon
        to="/servers"
        :aria-label="serversAriaLabel"
        class="non-moveable mr-1"
      >
        <v-icon :size="24">dns</v-icon>
      </v-btn>

      <v-divider vertical class="mx-2 h-6" />
    </div>

    <div class="flex-grow-1 overflow-hidden h-full flex items-center relative" style="min-width: 0;" v-roving-tabindex role="group">
      <AppSideBarInstances />
    </div>

    <div v-roving-tabindex role="group" class="flex flex-row items-center flex-grow-0">
      <v-divider vertical class="mx-2 h-6" />

      <v-btn
        data-testid="nav-agent"
        v-shared-tooltip.bottom="agentTooltip"
        icon
        :aria-label="agentAriaLabel"
        class="non-moveable mr-1"
        @click="openAgent"
      >
        <v-badge
          v-if="agentConfirmationPending"
          data-testid="nav-agent-confirmation"
          color="warning"
          dot
          location="top end"
        >
          <v-icon color="warning" :size="23">priority_high</v-icon>
        </v-badge>
        <v-progress-circular
          v-else-if="agentRunningInBackground"
          data-testid="nav-agent-running"
          color="primary"
          indeterminate
          :size="22"
          :width="2"
        />
        <v-icon v-else :size="23">smart_toy</v-icon>
      </v-btn>

      <v-btn
        v-if="!IS_ANDROID"
        data-testid="nav-multiplayer"
        v-shared-tooltip.bottom="t('multiplayer.togetherName')"
        icon
        :active="isMultiplayerActive"
        :aria-label="multiplayerAriaLabel"
        class="non-moveable mr-1"
        @click="goMultiplayer"
      >
        <v-icon :size="23">hub</v-icon>
      </v-btn>

      <v-btn
        data-testid="nav-update-notes"
        v-shared-tooltip.bottom="t('updateNotes.title')"
        icon
        to="/update-notes"
        :aria-label="updateNotesAriaLabel"
        class="non-moveable mr-1"
      >
        <v-badge
          right
          overlap
          dot
          color="primary"
          :model-value="state?.updateStatus !== 'none'"
        >
          <v-icon :size="22">rocket_launch</v-icon>
        </v-badge>
      </v-btn>

      <v-btn
        data-testid="nav-settings"
        v-shared-tooltip.bottom="t('setting.name', 2)"
        icon
        to="/setting"
        :aria-label="settingsAriaLabel"
        class="non-moveable"
      >
        <v-badge
          right
          overlap
          :model-value="state?.updateStatus !== 'none'"
        >
          <template #badge>
            <span aria-hidden="true">{{ 1 }}</span>
          </template>
          <v-icon>settings</v-icon>
        </v-badge>
      </v-btn>
    </div>
  </div>

  <AppSideBarAccountMenu
    ref="accountMenu"
    :location="isHorizontal ? 'bottom start' : 'end top'"
  />
</template>

<script lang="ts" setup>
import PlayerAvatar from '@/components/PlayerAvatar.vue'
import { useAgentChatEntry, useAgentChatStatus } from '@/composables/agentChat'
import { useDragAutoScroll } from '@/composables/dragAutoScroll'
import { kMultiplayerEntry } from '@/composables/multiplayerEntry'
import { IS_ANDROID } from '@/composables/platformTarget'
import { kInstances } from '@/composables/instances'
import { kSettingsState } from '@/composables/setting'
import { useInjectSidebarSettings } from '@/composables/sidebarSettings'
import { useSlidingIndicator } from '@/composables/slidingIndicator'
import { kTheme } from '@/composables/theme'
import { kUserContext } from '@/composables/user'
import { vRovingTabindex } from '@/directives/rovingTabindex'
import { vSharedTooltip } from '@/directives/sharedTooltip'
import { injection } from '@/util/inject'
import { useEventListener } from '@vueuse/core'
import AppSideBarAccountMenu from './AppSideBarAccountMenu.vue'
import AppSideBarInstances from './AppSideBarInstances.vue'
import AppSideBarItem from './AppSideBarItem.vue'

const { blurSidebar, sideBarColor } = injection(kTheme)
const { state } = injection(kSettingsState)
const { gameProfile } = injection(kUserContext)
const { request: openMultiplayer } = injection(kMultiplayerEntry)
const { position } = useInjectSidebarSettings()

const isHorizontal = computed(() => position.value === 'top' || position.value === 'bottom')
const accountMenu = ref<InstanceType<typeof AppSideBarAccountMenu>>()

function onAccountContextMenu(event: MouseEvent) {
  accountMenu.value?.open(event)
}
const { open: openAgent } = useAgentChatEntry()
const agentChatStatus = useAgentChatStatus()
const agentRunningInBackground = computed(() => agentChatStatus.running.value && !agentChatStatus.shown.value)
const agentConfirmationPending = agentChatStatus.confirmationPending

const { t } = useI18n()
const { back } = useRouter()
const route = useRoute()

const navigationAriaLabel = 'Sidebar navigation'
const backAriaLabel = computed(() => t('shared.back'))
const myStuffAriaLabel = computed(() => t('myStuff'))
const storeAriaLabel = computed(() => t('store.name', 2))
const serversAriaLabel = computed(() => t('servers.title'))
const agentAriaLabel = computed(() => agentConfirmationPending.value ? `${t('agent.title')}: ${t('agent.confirmPending')}` : t('agent.title'))
const agentTooltip = () => agentAriaLabel.value
const multiplayerAriaLabel = computed(() => t('multiplayer.togetherName'))
const isMultiplayerActive = computed(() => route.path === '/multiplayer')
const updateNotesAriaLabel = computed(() => t('updateNotes.title'))
const settingsAriaLabel = computed(() => t('setting.name', 2))

function goBack() {
  back()
}

function goMultiplayer() {
  openMultiplayer()
}

// Global hotkey: Alt+Left arrow goes back, mirroring the back button.
// Ignored when focus is inside a text input / textarea / contenteditable
// so users editing text aren't surprised by an unwanted navigation.
useEventListener(window, 'keydown', (e: KeyboardEvent) => {
  if (!e.altKey || e.key !== 'ArrowLeft') return
  if (e.ctrlKey || e.metaKey || e.shiftKey) return
  const target = e.target as HTMLElement | null
  if (target) {
    const tag = target.tagName
    if (tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable) return
  }
  e.preventDefault()
  goBack()
})

// gh #1396 — Auto-scroll the instances container while an instance is being
// dragged near its top/bottom edge. (Mouse-wheel scrolling during a native
// HTML5 drag isn't possible — Chromium suppresses wheel events for the
// duration of the drag.)
const instancesScrollEl = ref<HTMLDivElement | null>(null)
useDragAutoScroll(instancesScrollEl)

const classicSidebarRef = ref<HTMLElement | null>(null)
const { selectedInstance, instances } = injection(kInstances)
const { indicatorStyle: classicIndicatorStyle } = useSlidingIndicator(classicSidebarRef, {
  selector: '.router-link-active .sidebar-item__content, .sidebar-item--active .sidebar-item__content, .sidebar-instance--active .sidebar-instance__content',
  padding: 4,
  scrollContainer: instancesScrollEl,
  deps: [() => route.fullPath, selectedInstance, () => instances.value.length, isHorizontal],
})
</script>

<style scoped>
.sidebar {
  position: relative;
  min-width: 80px;
  width: 80px;
  max-height: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  border-radius: var(--surface-menu-item-radius);
  padding: 8px 0;
  overflow: hidden;
  border-right: 1px solid var(--color-border);
  box-shadow: var(--frost-glass-shadow);
  color: var(--frost-text);
  transition: border-color 0.25s ease, box-shadow 0.25s ease;
}

.sidebar > :not(.sidebar-classic__active-indicator) {
  position: relative;
  z-index: 1;
}

.sidebar-classic__active-indicator {
  position: absolute;
  top: 0;
  left: 0;
  border-radius: 16px;
  background: radial-gradient(circle at center, rgba(56, 189, 248, 0.22) 0%, rgba(56, 189, 248, 0.06) 100%);
  box-shadow: 0 0 18px rgba(56, 189, 248, 0.28), inset 0 0 0 1px rgba(125, 211, 252, 0.42);
  pointer-events: none;
  z-index: 0;
  will-change: transform;
  transition:
    transform 0.28s cubic-bezier(0.34, 1.38, 0.64, 1),
    width 0.24s cubic-bezier(0.22, 1, 0.36, 1),
    height 0.24s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.16s ease;
}

.sidebar-back-btn .v-icon {
  transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.sidebar-back-btn:hover .v-icon {
  transform: translate3d(-2px, 0, 0);
}

@media (prefers-reduced-motion: reduce) {
  .sidebar-classic__active-indicator {
    transition: opacity 0.15s ease;
  }
}

.sidebar:hover {
  border-right-color: rgba(56, 189, 248, 0.75) !important;
  box-shadow: 6px 0 32px rgba(0, 0, 0, 0.35), 4px 0 28px rgba(56, 189, 248, 0.35) !important;
}

.sidebar-horizontal {
  border: 1px solid var(--frost-glass-border);
  box-shadow: var(--frost-glass-shadow);
  color: var(--frost-text);
  transition: border-color 0.25s ease, box-shadow 0.25s ease;
}

.sidebar-horizontal:hover {
  border-color: rgba(56, 189, 248, 0.75) !important;
  box-shadow: 0 10px 36px rgba(0, 0, 0, 0.45), 0 0 28px rgba(56, 189, 248, 0.35) !important;
}

.sidebar__section {
  display: flex;
  flex-direction: column;
  align-items: center;
  flex-shrink: 0;
  padding: 0 4px;
}

.sidebar__instances {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: 0 4px;
  scrollbar-width: none;
}

.sidebar__instances::-webkit-scrollbar {
  width: 0;
  height: 0;
  display: none;
}

.sidebar__divider {
  margin: 6px 16px;
  height: 2px;
  border-radius: 1px;
  background-color: var(--color-border);
  flex-shrink: 0;
}

/* Rounded rectangle back button (mimics v2 list-item) */
.sidebar-back-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 32px;
  margin: 4px auto 8px;
  padding: 0;
  border: none;
  border-radius: 8px;
  background-color: transparent;
  color: inherit;
  cursor: pointer;
  transition:
    background-color 0.15s cubic-bezier(0.4, 0, 0.2, 1),
    color 0.15s cubic-bezier(0.4, 0, 0.2, 1);
}

.sidebar-back-btn:hover {
  background-color: var(--color-highlight-bg);
}

.sidebar-back-btn:active {
  background-color: rgba(var(--v-theme-on-surface), 0.16);
}
</style>
