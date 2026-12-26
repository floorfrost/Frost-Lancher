<template>
  <header
    data-testid="oneclient-navbar"
    class="oc-navbar moveable relative z-30 flex h-[80px] xl:h-[88px] w-full shrink-0 items-center gap-2 px-2.5 md:px-5 xl:px-7 select-none"
    :class="{ 'is-over-art': overArt }"
    role="banner"
  >
    <!-- Left: Brand logo + wordmark -->
    <div
      class="oc-navbar__left flex items-center gap-2 min-w-0 shrink-0"
    >
      <button
        v-if="shouldShiftBackControl"
        type="button"
        class="non-moveable oc-ghost-spacer w-[64px] shrink-0"
        aria-hidden="true"
        tabindex="-1"
      />
      <button
        type="button"
        class="non-moveable oc-brand-btn shrink-0 flex items-center rounded-xl px-0.5 py-0.5 transition-opacity hover:opacity-90"
        aria-label="Frost Launcher Home"
        @click="goHomeHero"
      >
        <img
          :src="isDark ? frostLogoDark : frostLogoLight"
          alt="Frost Launcher"
          class="oc-brand-logo h-[30px] sm:h-[34px] md:h-[50px] xl:h-[64px] w-auto object-contain shrink-0 select-none"
        >
      </button>

      <div
        v-if="!noDebug"
        class="oc-audio-wrap non-moveable ml-1 hidden min-[1024px]:flex min-w-0 items-center overflow-hidden"
        :style="{ color: primaryFg }"
      >
        <AppAudioPlayer class="min-w-0" />
      </div>
    </div>

    <!-- Center: Navigation links -->
    <nav
      aria-label="Primary navigation"
      class="oc-navbar__nav non-moveable flex flex-1 min-w-0 items-center justify-center gap-0.5 md:gap-1 overflow-x-auto"
    >
      <button
        type="button"
        data-testid="nav-home"
        class="oc-nav-link"
        :class="{ 'is-active': isHomeActive }"
        :style="navLinkStyle(isHomeActive)"
        @click="goHomeHero"
      >
        Home
      </button>

      <button
        type="button"
        data-testid="nav-versions"
        class="oc-nav-link"
        :class="{ 'is-active': isVersionsActive }"
        :style="navLinkStyle(isVersionsActive)"
        @click="goVersions"
      >
        Versions
      </button>

      <button
        type="button"
        data-testid="nav-store"
        class="oc-nav-link"
        :class="{ 'is-active': isStoreActive }"
        :style="navLinkStyle(isStoreActive)"
        @click="router.push('/store')"
      >
        Browse
      </button>

      <button
        type="button"
        data-testid="nav-servers"
        class="oc-nav-link"
        :class="{ 'is-active': isServersActive }"
        :style="navLinkStyle(isServersActive)"
        @click="router.push('/servers')"
      >
        {{ t('servers.title') }}
      </button>

      <button
        v-if="!IS_ANDROID"
        type="button"
        data-testid="nav-multiplayer"
        class="oc-nav-link"
        :class="{ 'is-active': isMultiplayerActive }"
        :style="navLinkStyle(isMultiplayerActive)"
        @click="openMultiplayer"
      >
        {{ t('multiplayer.togetherName') }}
      </button>

      <button
        type="button"
        data-testid="nav-profile"
        class="oc-nav-link"
        :class="{ 'is-active': isProfileActive }"
        :style="navLinkStyle(isProfileActive)"
        @click="router.push('/me')"
      >
        {{ t('myStuff') }}
      </button>
    </nav>

    <!-- Right: Utility icons + Control Center + Window controls -->
    <div
      class="oc-navbar__right non-moveable flex shrink-0 items-center justify-end gap-0.5 md:gap-1"
    >
      <button
        v-if="gamepadConnected"
        type="button"
        v-shared-tooltip.bottom="() => gamepadLabel"
        class="oc-icon-btn"
        :style="{ color: primaryFg }"
        :aria-label="gamepadLabel"
        @click="openPalette"
      >
        <v-icon size="20">sports_esports</v-icon>
      </button>

      <button
        type="button"
        v-shared-tooltip.bottom="() => t('commandPalette.openHint', { shortcut: paletteShortcut })"
        class="oc-icon-btn"
        :style="{ color: primaryFg }"
        aria-label="Quick Action"
        @click="openPalette"
      >
        <v-icon size="20">search</v-icon>
      </button>

      <button
        type="button"
        v-shared-tooltip.bottom="() => taskTooltip"
        :class="taskCount > 0 ? 'oc-hero-nav-task inline-flex items-center gap-1.5 h-8 px-2.5 rounded-full text-xs font-semibold border border-[var(--oc-border)] bg-[var(--oc-ghost)] cursor-pointer relative' : 'oc-icon-btn relative'"
        :style="{ color: primaryFg }"
        :aria-label="taskTooltip"
        @click="showTaskDialog()"
      >
        <span
          v-if="taskCount > 0"
          class="h-2 w-2 rounded-full bg-[var(--oc-brand)] animate-pulse shrink-0"
          aria-hidden="true"
        />
        <v-icon v-else size="20">assignment</v-icon>
        <span v-if="taskCount > 0" class="tabular-nums truncate max-w-[140px]">
          {{
            !overallTaskProgress.indeterminate && overallTaskProgress.total > 0
              ? t('launch.installingPercent', { percent: Math.round(overallTaskProgress.percent) })
              : `${t('launch.installing')}...`
          }}
        </span>
        <span
          v-if="taskCount > 0"
          class="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--oc-brand)] text-white text-[10px] font-bold leading-none"
        >
          {{ taskCount > 9 ? '9+' : taskCount }}
        </span>
      </button>

      <button
        type="button"
        data-testid="nav-agent"
        v-shared-tooltip.bottom="() => agentAriaLabel"
        class="oc-icon-btn relative"
        :style="{ color: primaryFg }"
        :aria-label="agentAriaLabel"
        @click="openAgent"
      >
        <v-icon v-if="agentConfirmationPending" size="20" color="warning">priority_high</v-icon>
        <v-progress-circular
          v-else-if="agentRunningInBackground"
          indeterminate
          size="16"
          width="2"
          color="primary"
        />
        <v-icon v-else size="20">smart_toy</v-icon>
      </button>

      <button
        type="button"
        data-testid="nav-update-notes"
        v-shared-tooltip.bottom="() => t('updateNotes.title')"
        class="oc-icon-btn relative"
        :style="{ color: primaryFg }"
        :aria-label="t('updateNotes.title')"
        @click="router.push('/update-notes')"
      >
        <v-icon size="20">notifications</v-icon>
        <span
          v-if="hasUpdate"
          class="oc-dot bg-red-500"
        />
      </button>

      <button
        type="button"
        data-testid="nav-friends"
        v-shared-tooltip.bottom="() => t('friends.title')"
        class="oc-icon-btn relative"
        :class="{ 'is-active': friendsDrawerOpen }"
        :style="{ color: primaryFg }"
        :aria-label="t('friends.title')"
        :aria-expanded="friendsDrawerOpen"
        @click="toggleFriendsDrawer()"
      >
        <v-icon size="20">group</v-icon>
        <span
          v-if="friendsNavBadgeCount > 0"
          class="oc-badge bg-[var(--oc-brand)] text-white"
        >
          {{ friendsNavBadgeCount > 9 ? '9+' : friendsNavBadgeCount }}
        </span>
      </button>

      <!-- Control Center Trigger (Avatar + Gear Badge matching OneLauncher) -->
      <v-menu
        v-model="controlCenterOpen"
        location="bottom end"
        :offset="10"
        :close-on-content-click="false"
        transition="fade-transition"
        z-index="310"
      >
        <template #activator="{ props: menuProps }">
          <button
            id="my-stuff-button"
            type="button"
            data-testid="nav-accounts"
            v-bind="menuProps"
            v-shared-tooltip.bottom="() => activeDisplayName"
            class="oc-avatar-trigger relative ml-1 flex h-9 w-9 items-center justify-center rounded-[10px] transition-colors"
            :aria-label="t('myStuff')"
            @contextmenu.prevent="onAccountContextMenu"
          >
            <PlayerAvatar
              class="overflow-hidden rounded-[7px]"
              :src="gameProfile?.textures?.SKIN?.url"
              :dimension="28"
            />
            <span class="oc-avatar-gear">
              <v-icon size="11">settings</v-icon>
            </span>
          </button>
        </template>

        <!-- Control Center Panel -->
        <div class="oc-control-panel w-[344px] rounded-xl p-3 flex flex-col gap-2.5 select-none">
          <!-- Account header -->
          <div class="flex items-center gap-2.5 px-1 py-1">
            <PlayerAvatar
              class="overflow-hidden rounded-lg shrink-0"
              :src="gameProfile?.textures?.SKIN?.url"
              :dimension="40"
            />
            <div class="flex-1 min-w-0">
              <div class="text-sm font-semibold truncate text-[var(--oc-text)]">
                {{ activeDisplayName }}
              </div>
              <div class="text-xs truncate text-[var(--oc-text-secondary)]">
                {{ activeAccountSubtitle }}
              </div>
            </div>
            <button
              type="button"
              class="oc-btn-ghost px-2.5 py-1.5 text-xs flex items-center gap-1 text-[var(--oc-text-secondary)] hover:text-[var(--oc-text)]"
              @click="openAccountSwitcher($event)"
            >
              <span>{{ userProfile?.id ? 'Switch' : 'Sign in' }}</span>
              <v-icon size="14">arrow_forward</v-icon>
            </button>
          </div>

          <div class="h-px bg-[var(--oc-border)]" />

          <!-- Quick navigation rows -->
          <div class="flex flex-col gap-0.5">
            <button
              type="button"
              class="oc-panel-row"
              @click="navigateFromPanel('/me')"
            >
              <v-icon size="18">person</v-icon>
              <span>{{ t('myStuff') }}</span>
            </button>
            <button
              type="button"
              class="oc-panel-row"
              @click="openFriendsFromPanel"
            >
              <v-icon size="18">group</v-icon>
              <span>{{ t('friends.friendsTab') }}</span>
            </button>
            <button
              type="button"
              class="oc-panel-row"
              @click="openWorkspaceFromPanel"
            >
              <v-icon size="18">dashboard</v-icon>
              <span>Instance Workspace Cards</span>
            </button>
            <button
              type="button"
              data-testid="nav-add-instance"
              class="oc-panel-row"
              @click="openAddInstanceFromPanel"
            >
              <v-icon size="18">add_circle_outline</v-icon>
              <span>{{ t('instances.add') }}</span>
            </button>
            <button
              type="button"
              class="oc-panel-row"
              @click="toggleOverlayFromPanel"
            >
              <v-icon size="18">layers</v-icon>
              <span>In-Game Overlay</span>
            </button>
            <button
              type="button"
              class="oc-panel-row"
              @click="enterBigPictureFromPanel"
            >
              <v-icon size="18">sports_esports</v-icon>
              <span>Big Picture Mode</span>
            </button>
            <button
              v-if="tutor"
              id="tutor-button"
              type="button"
              class="oc-panel-row"
              @click="startTutorialFromPanel"
            >
              <v-icon size="18">quiz</v-icon>
              <span>{{ t('help') }}</span>
            </button>
            <button
              type="button"
              data-testid="nav-settings"
              class="oc-panel-row"
              @click="navigateFromPanel('/setting')"
            >
              <v-icon size="18">settings</v-icon>
              <span>{{ t('setting.name', 2) }}</span>
            </button>
          </div>

          <div class="h-px bg-[var(--oc-border)]" />

          <!-- Quick Settings -->
          <div class="px-1 flex flex-col gap-2">
            <div class="text-[11px] font-semibold tracking-wider uppercase text-[var(--oc-text-secondary)]">
              Quick Settings
            </div>

            <div class="flex items-center justify-between gap-2">
              <span class="text-xs text-[var(--oc-text-secondary)]">Theme</span>
              <div class="oc-segmented">
                <button
                  type="button"
                  :class="{ 'is-active': darkMode === true }"
                  @click="setThemeMode(true)"
                >
                  Dark
                </button>
                <button
                  type="button"
                  :class="{ 'is-active': darkMode === false }"
                  @click="setThemeMode(false)"
                >
                  Light
                </button>
                <button
                  type="button"
                  :class="{ 'is-active': darkMode === 'system' }"
                  @click="setThemeMode('system')"
                >
                  System
                </button>
              </div>
            </div>

            <div class="flex items-center justify-between gap-2">
              <span class="text-xs text-[var(--oc-text-secondary)]">Per-Version Art</span>
              <div class="oc-segmented">
                <button
                  type="button"
                  :class="{ 'is-active': perInstanceBackground }"
                  @click="perInstanceBackground = true"
                >
                  On
                </button>
                <button
                  type="button"
                  :class="{ 'is-active': !perInstanceBackground }"
                  @click="perInstanceBackground = false"
                >
                  Off
                </button>
              </div>
            </div>
          </div>

          <div class="h-px bg-[var(--oc-border)]" />

          <div class="flex items-center justify-between px-1 text-[11px] text-[var(--oc-text-secondary)]">
            <span>Frost Launcher</span>
            <button
              type="button"
              class="oc-link-btn hover:underline text-[var(--oc-text)]"
              @click="navigateFromPanel('/update-notes')"
            >
              {{ t('updateNotes.title') }}
            </button>
          </div>
        </div>
      </v-menu>

      <!-- Window Controls -->
      <div
        v-if="!hideWindowControl"
        class="oc-navbar__wincontrols ml-2 flex items-center gap-0.5"
        role="group"
        aria-label="Window controls"
      >
        <button
          type="button"
          class="oc-win-btn"
          :style="{ color: primaryFg }"
          aria-label="Minimize"
          @click="minimize"
        >
          <v-icon size="16">minimize</v-icon>
        </button>
        <button
          type="button"
          class="oc-win-btn"
          :style="{ color: primaryFg }"
          aria-label="Maximize"
          @click="maximize"
        >
          <v-icon size="15">crop_din</v-icon>
        </button>
        <button
          type="button"
          class="oc-win-btn oc-win-btn--close"
          :style="{ color: primaryFg }"
          aria-label="Close"
          @click="close"
        >
          <v-icon size="16">close</v-icon>
        </button>
      </div>
    </div>

    <AppSideBarAccountMenu ref="accountMenu" location="bottom end" />
  </header>
</template>

<script lang="ts" setup>
import AppAudioPlayer from '@/components/AppAudioPlayer.vue'
import PlayerAvatar from '@/components/PlayerAvatar.vue'
import { useAgentChatEntry, useAgentChatStatus } from '@/composables/agentChat'
import { useBigPicture } from '@/composables/bigPicture'
import { useCommandPaletteVisible } from '@/composables/commandPalette'
import { useDialog } from '@/composables/dialog'
import { useGamepad } from '@/composables/gamepad'
import { AddInstanceDialogKey } from '@/composables/instanceTemplates'
import { useFriendsDrawer } from '@/composables/friendsDrawer'
import { useFrostDirectMessages } from '@/composables/frostDirectMessages'
import { useFrostFriends } from '@/composables/frostFriends'
import { kMultiplayerEntry } from '@/composables/multiplayerEntry'
import { useOneClientLayout } from '@/composables/oneClientLayout'
import { IS_ANDROID } from '@/composables/platformTarget'
import { kSettingsState } from '@/composables/setting'
import { useInjectSidebarSettings } from '@/composables/sidebarSettings'
import { useLocalizedTaskFunc, useTaskOverallProgress } from '@/composables/task'
import { kTheme } from '@/composables/theme'
import { kTutorial } from '@/composables/tutorial'
import { kNetworkStatus } from '@/composables/useNetworkStatus'
import { kUserContext } from '@/composables/user'
import { useUserMenuControl } from '@/composables/userMenu'
import { useWindowStyle } from '@/composables/windowStyle'
import { vSharedTooltip } from '@/directives/sharedTooltip'
import { injection } from '@/util/inject'
import { getExpectedSize } from '@/util/size'
import { formatShortcutDisplay } from '@/util/shortcut'
import { AUTHORITY_MICROSOFT } from '@xmcl/runtime-api'
import frostLogoDark from '@/assets/frost-logo-dark.png'
import frostLogoLight from '@/assets/frost-logo-light.png'
import AppSideBarAccountMenu from './AppSideBarAccountMenu.vue'

defineProps<{ noDebug?: boolean }>()
const emit = defineEmits<{ (e: 'toggle-overlay'): void }>()

const { t } = useI18n()
const router = useRouter()
const route = useRoute()

const { homeDrawerView, controlCenterOpen, openHero, openVersions, openWorkspace } = useOneClientLayout()
const { perInstanceBackground } = useInjectSidebarSettings()
const { dark: darkMode, isDark, currentTheme, saveCurrentTheme } = injection(kTheme)
function setThemeMode(mode: boolean | 'system') {
  currentTheme.value.dark = mode
  void saveCurrentTheme()
}
const { state: settingsState } = injection(kSettingsState)
const { userProfile, gameProfile } = injection(kUserContext)
const userMenu = useUserMenuControl()
const { show: showTaskDialog } = useDialog('task')
const { show: showAddInstance } = useDialog(AddInstanceDialogKey)
const { request: openMultiplayer } = injection(kMultiplayerEntry)
const { open: openAgent } = useAgentChatEntry()
const agentChatStatus = useAgentChatStatus()
const { enterBigPicture } = useBigPicture()
const tutor = inject(kTutorial, undefined)
const paletteShown = useCommandPaletteVisible()
const { maximize, minimize, close } = windowController
const { shouldShiftBackControl, hideWindowControl } = useWindowStyle()

const { count: taskCount, progress: overallTaskProgress, runningTasks } = useTaskOverallProgress()
const localizeTask = useLocalizedTaskFunc()
const networkStatus = inject(kNetworkStatus, undefined)?.status ?? ref(null)
const taskSpeedText = computed(() => networkStatus.value?.downloadSpeed
  ? `${getExpectedSize(networkStatus.value.downloadSpeed)}/s`
  : '')
const taskTooltip = computed(() => {
  if (taskCount.value === 0) return t('task.empty')
  const first = runningTasks.value[0]
  const currentTitle = first ? localizeTask(first).title : ''
  const pct = !overallTaskProgress.value.indeterminate && overallTaskProgress.value.total > 0
    ? `${Math.round(overallTaskProgress.value.percent)}%`
    : ''
  const base = [t('launch.installing'), currentTitle, pct].filter(Boolean).join(' · ')
  return taskSpeedText.value ? `${base} · ${taskSpeedText.value}` : base
})

const { isActive: gamepadActive, connected: gamepadConnected, name: gamepadName, labels: gamepadLabels } = useGamepad()
const paletteShortcut = computed(() => {
  if (gamepadActive.value) return gamepadLabels.value.menu
  return formatShortcutDisplay(settingsState.value?.quickActionShortcut || '')
})
const gamepadLabel = computed(() => gamepadName.value || t('gamepad.connected'))
const openPalette = () => { paletteShown.value = true }

const agentRunningInBackground = computed(() => agentChatStatus.running.value && !agentChatStatus.shown.value)
const agentConfirmationPending = agentChatStatus.confirmationPending
const agentAriaLabel = computed(() => agentConfirmationPending.value
  ? `${t('agent.title')}: ${t('agent.confirmPending')}`
  : t('agent.title'))

const hasUpdate = computed(() => settingsState.value?.updateStatus && settingsState.value.updateStatus !== 'none')

const overArt = computed(() => route.path === '/' && homeDrawerView.value === 'hero')
const primaryFg = computed(() => overArt.value ? 'var(--oc-on-art)' : 'var(--oc-text)')
const secondaryFg = computed(() => overArt.value ? 'var(--oc-on-art-secondary)' : 'var(--oc-text-secondary)')

function navLinkStyle(active: boolean) {
  return {
    color: active ? primaryFg.value : secondaryFg.value,
  }
}

const { friends, incomingRequests } = useFrostFriends()
const { totalUnreadCount } = useFrostDirectMessages(friends)
const { isOpen: friendsDrawerOpen, openDrawer: openFriendsDrawer, toggleDrawer: toggleFriendsDrawer } = useFriendsDrawer()
const friendsNavBadgeCount = computed(() => incomingRequests.value.length + totalUnreadCount.value)

const isHomeActive = computed(() => route.path === '/' && homeDrawerView.value === 'hero')
const isVersionsActive = computed(() => route.path === '/' && homeDrawerView.value === 'versions')
const isStoreActive = computed(() => route.path.startsWith('/store'))
const isServersActive = computed(() => route.path.startsWith('/servers'))
const isMultiplayerActive = computed(() => route.path.startsWith('/multiplayer'))
const isProfileActive = computed(() => route.path.startsWith('/me'))

function goHomeHero() {
  openHero()
  if (route.path !== '/') {
    void router.push('/')
  }
}

function goVersions() {
  openVersions()
  if (route.path !== '/') {
    void router.push('/')
  }
}

const activeDisplayName = computed(() => gameProfile.value?.name || userProfile.value?.username || 'Not signed in')
const activeAccountSubtitle = computed(() => {
  if (!userProfile.value?.id) return 'No account selected'
  return userProfile.value.authority === AUTHORITY_MICROSOFT ? 'Microsoft Account' : 'Offline / Third-party'
})

const accountMenu = ref<InstanceType<typeof AppSideBarAccountMenu>>()
function onAccountContextMenu(event: MouseEvent) {
  accountMenu.value?.open(event)
}
function openAccountSwitcher(event: MouseEvent) {
  controlCenterOpen.value = false
  if (!userProfile.value?.id) {
    userMenu.show('login')
  } else {
    accountMenu.value?.open(event)
  }
}

function navigateFromPanel(path: string) {
  controlCenterOpen.value = false
  void router.push(path)
}
function openFriendsFromPanel() {
  controlCenterOpen.value = false
  openFriendsDrawer()
}
function openWorkspaceFromPanel() {
  controlCenterOpen.value = false
  openWorkspace()
  if (route.path !== '/') void router.push('/')
}
function openAddInstanceFromPanel() {
  controlCenterOpen.value = false
  showAddInstance()
}
function toggleOverlayFromPanel() {
  controlCenterOpen.value = false
  emit('toggle-overlay')
}
function enterBigPictureFromPanel() {
  controlCenterOpen.value = false
  enterBigPicture()
}
function startTutorialFromPanel() {
  controlCenterOpen.value = false
  tutor?.start()
}
</script>

<style scoped>
.oc-navbar {
  background: transparent;
  transition: background-color 0.25s ease;
}

.oc-navbar:not(.is-over-art) {
  background: linear-gradient(180deg, var(--oc-page) 0%, color-mix(in srgb, var(--oc-page), transparent 22%) 100%);
  backdrop-filter: blur(18px);
}

.oc-brand-btn,
.oc-ghost-spacer,
.oc-link-btn {
  border: 0;
  background: transparent;
  cursor: pointer;
}

.oc-audio-wrap :deep(.max-w-40) {
  width: 96px;
  max-width: 96px;
  margin-right: 4px;
  font-size: 12px;
  opacity: 0.88;
  mask-image: linear-gradient(90deg, #000 76%, transparent 100%);
  -webkit-mask-image: linear-gradient(90deg, #000 76%, transparent 100%);
}

.oc-audio-wrap :deep(.bar_content--paused) {
  transform: translateX(0) !important;
  animation: none !important;
}

.oc-audio-wrap :deep(.v-btn--icon) {
  width: 22px;
  height: 22px;
}

.oc-nav-link {
  height: 36px;
  padding: 0 13px;
  border-radius: 10px;
  font-size: 14px;
  font-weight: 400;
  border: 1px solid transparent;
  background: transparent;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease;
}

.oc-navbar__nav {
  scrollbar-width: none;
}

.oc-navbar__nav::-webkit-scrollbar {
  display: none;
}

@media (max-width: 1320px) {
  .oc-navbar {
    gap: 6px;
    padding-left: 14px;
    padding-right: 14px;
  }

  .oc-brand-logo {
    height: 40px;
  }

  .oc-navbar__right {
    gap: 2px;
  }

  .oc-nav-link {
    height: 32px;
    padding: 0 8px;
    font-size: 13px;
  }
}

@media (max-width: 900px) {
  .oc-navbar {
    height: 56px;
    gap: 4px;
    padding-left: 8px;
    padding-right: 8px;
  }

  .oc-brand-logo {
    height: 28px;
  }

  .oc-navbar__nav {
    gap: 1px;
  }

  .oc-navbar__right {
    gap: 1px;
  }

  .oc-navbar__wincontrols {
    margin-left: 2px;
  }

  .oc-nav-link {
    height: 26px;
    padding: 0 4px;
    font-size: 10.5px;
  }

  .oc-icon-btn,
  .oc-win-btn {
    width: 24px;
    height: 24px;
  }

  .oc-icon-btn :deep(.v-icon) {
    font-size: 17px !important;
  }

  .oc-avatar-trigger {
    width: 28px;
    height: 28px;
    margin-left: 2px;
  }
}

.oc-nav-link:hover {
  background: var(--oc-ghost-hover);
  color: var(--oc-on-art) !important;
}

.oc-navbar:not(.is-over-art) .oc-nav-link:hover {
  background: var(--oc-ghost-hover);
  color: var(--oc-text) !important;
}

.oc-nav-link.is-active {
  font-weight: 500;
  background: var(--oc-ghost);
  border-color: var(--oc-border);
}

.oc-navbar:not(.is-over-art) .oc-nav-link.is-active {
  background: var(--oc-ghost);
  border-color: var(--oc-border);
}

.oc-icon-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 9px;
  border: 0;
  background: transparent;
  transition: background-color 0.15s ease;
  cursor: pointer;
}

.oc-icon-btn:hover,
.oc-icon-btn.is-active {
  background: var(--oc-ghost-hover);
}

.oc-navbar:not(.is-over-art) .oc-icon-btn:hover,
.oc-navbar:not(.is-over-art) .oc-icon-btn.is-active {
  background: var(--oc-ghost-hover);
}

.oc-icon-btn.is-active {
  box-shadow: inset 0 0 0 1px rgba(59, 130, 246, 0.45);
  background: var(--oc-brand-soft) !important;
}

.oc-badge {
  position: absolute;
  top: 1px;
  right: 1px;
  min-width: 15px;
  height: 15px;
  padding: 0 3px;
  border-radius: 999px;
  font-size: 9px;
  font-weight: 700;
  line-height: 15px;
  text-align: center;
}

.oc-dot {
  position: absolute;
  top: 6px;
  right: 6px;
  width: 7px;
  height: 7px;
  border-radius: 999px;
}

.oc-avatar-trigger {
  border: 0;
  background: transparent;
  cursor: pointer;
}

.oc-avatar-trigger:hover {
  background: var(--oc-ghost-hover);
}

.oc-avatar-gear {
  position: absolute;
  bottom: -2px;
  right: -2px;
  width: 16px;
  height: 16px;
  border-radius: 6px;
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
  color: var(--oc-text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
}

.oc-win-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  border: 0;
  background: transparent;
  transition: background-color 0.15s ease, color 0.15s ease;
  cursor: pointer;
}

.oc-win-btn:hover {
  background: var(--oc-ghost-hover);
}

.oc-win-btn--close:hover {
  background: #e11d48;
  color: #ffffff !important;
}

.oc-control-panel {
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
  box-shadow: 0 24px 48px -12px rgba(0, 0, 0, 0.65);
}

.oc-panel-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px 10px;
  border-radius: 8px;
  border: 0;
  background: transparent;
  font-size: 13px;
  font-weight: 500;
  color: var(--oc-text);
  text-align: left;
  cursor: pointer;
  transition: background-color 0.14s ease;
}

.oc-panel-row:hover {
  background: var(--oc-ghost-hover);
}

.oc-segmented {
  display: inline-flex;
  padding: 2px;
  border-radius: 8px;
  background: var(--oc-page);
  border: 1px solid var(--oc-border);
  gap: 2px;
}

.oc-segmented button {
  padding: 3px 8px;
  border-radius: 6px;
  border: 0;
  background: transparent;
  font-size: 11px;
  font-weight: 500;
  color: var(--oc-text-secondary);
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.oc-segmented button.is-active {
  background: var(--oc-card);
  color: var(--oc-text);
}
</style>
