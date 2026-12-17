<template>
  <v-app v-if="!showSetup" class="w-full min-w-full h-full max-h-screen overflow-hidden select-none" :class="{ 'dark': isDark }">
    <AndroidShell v-if="IS_ANDROID" />
    <template v-else>
    <AppBackground />
    <AppFrostParticles />
    <div v-if="!isBigPicture" class="w-full h-full absolute left-0 header-overlay" :style="{
      height: headerHeight + 70 + 'px',
      'background-image': `linear-gradient(${appBarColor} 0%, color-mix(in srgb, ${appBarColor}, transparent) 65%, transparent 100%)`
    }">
    </div>
    <AppSystemBar v-if="!isBigPicture" :back="sidebarStyle === 'notch'" />
    <div
      class="app-layout min-h-0 flex-1 relative flex overflow-hidden"
      :class="[layoutClasses, { 'workspace-side-panel-attached': hasAttachedWorkspacePanel }]"
    >
      <AppSideBarClassic v-if="sidebarStyle === 'classic'" />
      <AppSideBarNotch v-else />
      <main class="relative flex min-h-0 max-h-full flex-1 flex-col overflow-x-hidden overflow-y-auto" :class="mainClasses">
        <router-view v-slot="{ Component }">
          <transition :name="IS_ANDROID ? '' : 'frost-page-zoom'">
            <component :is="Component" class="z-2" />
          </transition>
        </router-view>
      </main>
    </div>
    </template>
    <AppContextMenu />
    <AppNotifier />
    <AppInGameOverlay v-model="inGameOverlayShown" />
    <AppOmniDialog :agent-enabled="true" />
    <AppAddInstanceDialog />
    <AppGameExitDialog />
    <AppUnauthenticatedWarningDialog />
    <AppMultiplayerLoginDialog />
    <AppImageDialog />
    <InstanceScreenshots />
    <AppSharedTooltip />
    <UserProfileDialog :value="userProfileDialogShown" @input="userProfileDialogShown = $event" />
    <component :is="lazyDialogComponent" v-if="lazyDialogComponent" />
    <AppSideBarGroupSettingDialog :default-color="defaultColor" />
    <AppGamepadPrompt />
    <transition name="bp-mode">
      <AppBigPictureView v-if="isBigPicture" />
    </transition>
    <AppFrostAuthGate />
    <!-- Top Crystalline Route Transition Shimmer -->
    <div
      class="frost-route-progress"
      :class="{ 'is-navigating': routeTransitionState === 'navigating', 'is-finishing': routeTransitionState === 'finishing' }"
      aria-hidden="true"
    />
    <!-- Seamless In-App Boot Loading Pill -->
    <transition name="frost-boot-exit">
      <div
        v-if="isInitialBoot"
        class="frost-boot-overlay pointer-events-none fixed inset-0 z-[9999] flex items-center justify-center select-none"
      >
        <div class="frost-glass-boot-pill frost-boot-pill-enter flex items-center gap-3.5 px-6 py-3.5 rounded-2xl">
          <div class="relative flex items-center justify-center">
            <span class="frost-boot-pulse-ring frost-ambient-anim" aria-hidden="true" />
            <v-progress-circular indeterminate size="22" width="2.5" color="#0284c7" />
          </div>
          <div class="flex flex-col">
            <span class="text-sm font-bold text-slate-900 dark:text-white tracking-wide">Loading Frost Launcher...</span>
            <span class="text-xs text-sky-700/80 dark:text-cyan-200/70 font-medium">Preparing resources and profiles</span>
          </div>
        </div>
      </div>
    </transition>
  </v-app>
  <v-app v-else class="w-full min-w-full h-full max-h-screen overflow-hidden" :class="{ 'dark': isDark }">
    <AppBackground />
    <AppSystemBar no-user no-task />
    <div class="app-layout relative flex min-h-0 flex-1 overflow-hidden">
      <Setup @ready="onReady" />
    </div>
    <UserProfileDialog :value="userProfileDialogShown" @input="userProfileDialogShown = $event" />
    <component :is="lazyDialogComponent" v-if="lazyDialogComponent" />
    <AppGamepadPrompt />
  </v-app>
</template>

<script lang=ts setup>
import '@/assets/common.css'
import '@/assets/frost-motion.css'
import { IS_ANDROID } from '@/composables/platformTarget'
import { useSyncMotionRootAttributes } from '@/composables/motion'
import AppFrostParticles from '@/components/AppFrostParticles.vue'
const AndroidShell = defineAsyncComponent(() => import('@/components/android/AndroidShell.vue'))
import AppFrostAuthGate from '@/components/AppFrostAuthGate.vue'
import AppImageDialog from '@/components/AppImageDialog.vue'
import InstanceScreenshots from '@/views/InstanceScreenshots.vue'
import AppSharedTooltip from '@/components/AppSharedTooltip.vue'
import { useAuthProfileImportNotification } from '@/composables/authProfileImport'
import { useAgentChatHotkey } from '@/composables/agentChat'
import { kAgent, installAgentDevLauncher, useAgent } from '@/composables/agent'
import { useCommandPaletteHotkey } from '@/composables/commandPalette'
import { kDialogModel, useDialog } from '@/composables/dialog'
import { useDefaultErrorHandler } from '@/composables/errorHandler'
import { kInstance } from '@/composables/instance'
import { kInstances } from '@/composables/instances'
import { kInstanceLaunchCoordinator, useInstanceLaunchCoordinator } from '@/composables/instanceLaunchCoordinator'
import { kLaunchButton, useLaunchButton } from '@/composables/launchButton'
import { kLocalizedContent, useLocalizedContentControl } from '@/composables/localizedContent'
import { useNotifier } from '@/composables/notifier'
import { kCompact } from '@/composables/scrollTop'
import { kSettingsState } from '@/composables/setting'
import { kTheme } from '@/composables/theme'
import { kUserContext } from '@/composables/user'
import { useService } from '@/composables/service'
import { runOneTimeProfileResetMigration, useFrostAuth } from '@/composables/frostAuth'
import { useFrostCosmetics } from '@/composables/frostCosmetics'
import { UserServiceKey } from '@xmcl/runtime-api'
import { kTutorial } from '@/composables/tutorial'
import { kInFocusMode } from '@/composables/uiLayout'
import { kSidebarSettings, useInjectSidebarSettings, useSidebarSettings } from '@/composables/sidebarSettings'
import { basename } from '@/util/basename'
import { injection } from '@/util/inject'
import AppAddInstanceDialog from '@/views/AppAddInstanceDialog.vue'
import AppBackground from '@/views/AppBackground.vue'
import AppOmniDialog from '@/views/AppOmniDialog.vue'
import AppContextMenu from '@/views/AppContextMenu.vue'
import AppGameExitDialog from '@/views/AppGameExitDialog.vue'
import AppMultiplayerLoginDialog from '@/views/AppMultiplayerLoginDialog.vue'
import AppUnauthenticatedWarningDialog from '@/views/AppUnauthenticatedWarningDialog.vue'
import UserProfileDialog from '@/components/UserProfileDialog.vue'
import AppNotifier from '@/views/AppNotifier.vue'
import AppSideBarClassic from '@/views/AppSideBarClassic.vue'
import AppSideBarNotch from '@/views/AppSideBarNotch.vue'
import AppSystemBar from '@/views/AppSystemBar.vue'
import Setup from '@/views/Setup.vue'
import { useLocalStorage, useMediaQuery, usePreferredColorScheme, usePreferredDark } from '@vueuse/core'
import { kInstanceLauncher, useInstanceLauncher } from '@/composables/instanceLauncher'
import { kMinecraftFriends, useMinecraftFriendsImpl } from '@/composables/minecraftFriends'
import { useUserMenuControl } from '@/composables/userMenu'
import { UserSkinRenderPaused } from '@/composables/userSkin'
import AppSideBarGroupSettingDialog from '@/views/AppSideBarGroupSettingDialog.vue'
import AppGamepadPrompt from '@/views/AppGamepadPrompt.vue'
import AppInGameOverlay from '@/views/AppInGameOverlay.vue'
import { kBigPicture, useBigPicture } from '@/composables/bigPicture'
import { useInstanceGroupDefaultColor } from '@/composables/instanceGroup'
import { kMultiplayerEntry, useMultiplayerEntry } from '@/composables/multiplayerEntry'

const AppBigPictureView = defineAsyncComponent(() => import('@/views/AppBigPictureView.vue'))

const lazyDialogComponents = {
  'task': defineAsyncComponent(() => import('@/views/AppTaskDialog.vue')),
  'feedback': defineAsyncComponent(() => import('@/views/AppFeedbackDialog.vue')),
  'share-instance': defineAsyncComponent(() => import('@/views/AppShareInstanceDialog.vue')),
  'delete-instance': defineAsyncComponent(() => import('@/views/AppInstanceDeleteDialog.vue')),
  'launch-blocked': defineAsyncComponent(() => import('@/views/AppLaunchBlockedDialog.vue')),
  'InstanceInstallSkipDialog': defineAsyncComponent(() => import('@/views/AppInstallSkipDialog.vue')),
  'modpack-update-or-create': defineAsyncComponent(() => import('@/views/AppModpackUpdateDialog.vue')),
  'instance-server-edit': defineAsyncComponent(() => import('@/views/AppJoinServerDialog.vue')),
  'migrate-wizard': defineAsyncComponent(() => import('@/views/AppMigrateWizardDialog.vue')),
  'minecraft-friends': defineAsyncComponent(() => import('@/views/AppMinecraftFriendsDialog.vue')),
  'mod-group-select': defineAsyncComponent(() => import('@/views/ModGroupSelectDialog.vue')),
  'modrinth-login': defineAsyncComponent(() => import('@/views/AppModrinthLoginDialog.vue')),
  'modrinth-project-create': defineAsyncComponent(() => import('@/views/AppModrinthProjectCreateDialog.vue')),
  'modrinth-project-bind': defineAsyncComponent(() => import('@/views/AppModrinthProjectBindDialog.vue')),
  'modrinth-version-publish': defineAsyncComponent(() => import('@/views/AppModrinthVersionPublishDialog.vue')),
}

const showSetup = ref(location.search.indexOf('bootstrap') !== -1)
const { state } = injection(kSettingsState)
const dialogModel = injection(kDialogModel)
const lazyDialogComponent = computed(() => lazyDialogComponents[dialogModel.current.value.dialog as keyof typeof lazyDialogComponents])
const developerMode = computed(() => state.value?.developerMode ?? false)


const bigPicture = useBigPicture()
provide(kBigPicture, bigPicture)
const { isBigPicture } = bigPicture

provide('streamerMode', useLocalStorage('streamerMode', false, { writeDefaults: false }))
provide(kLocalizedContent, useLocalizedContentControl())
provide(kInstanceLauncher, useInstanceLauncher())
provide(kMinecraftFriends, useMinecraftFriendsImpl())

// Agent must run in App.vue (not Context.ts) because its tool factory
// injects kInstance/kInstanceMods/... which are provided by Context itself,
// and `inject` only resolves on descendants.
const agent = useAgent()
provide(kAgent, agent)
// Keep the window.__xmcl_agent debug surface restricted to developer mode.
installAgentDevLauncher(agent, developerMode)

// User profile dialog — moved from AppSystemBarUserMenu to App root
const userMenu = useUserMenuControl()
const userProfileDialogShown = userMenu.shown
const route = useRoute()
const hasAttachedWorkspacePanel = computed(
  () => route.meta.workspaceSidePanel === true && sidebarPosition.value === 'left',
)
provide(UserSkinRenderPaused, computed(() => !userProfileDialogShown.value && route.path !== '/me'))

// Bind Ctrl/Cmd+Shift+C to open the command palette.
useCommandPaletteHotkey()
// Bind Ctrl/Cmd+Shift+A to open the agent chat panel.
useAgentChatHotkey()

const defaultColor = useInstanceGroupDefaultColor()

const modes = useLocalStorage('instanceEnabledDashboard', {} as Record<string, boolean>)
const { path } = injection(kInstance)
const isLessThan490px = useMediaQuery('(max-height: 570px)')
provide(kInFocusMode, computed({
  get() {
    const less = isLessThan490px.value
    const isDashboard = modes.value[basename(path.value)]
    if (isDashboard === undefined) {
      return true // 'focus' is default
    }
    if (less) {
      return false
    }
    return !isDashboard
  },
  set(inFocus) {
    const isDashboard = !inFocus
    modes.value = { ...modes.value, [basename(path.value)]: isDashboard }
  },
}))

provide(kLaunchButton, useLaunchButton())
const launchCoordinator = useInstanceLaunchCoordinator()
provide(kInstanceLaunchCoordinator, launchCoordinator)
provide(kMultiplayerEntry, useMultiplayerEntry())

const sidebarSettings = useSidebarSettings()
provide(kSidebarSettings, sidebarSettings)
const sidebarPosition = computed(() => sidebarSettings.position.value)
const sidebarStyle = computed(() => sidebarSettings.style.value)

const layoutClasses = computed(() => ({
  'flex-row': sidebarPosition.value === 'left' || sidebarPosition.value === 'right',
  'flex-col': sidebarPosition.value === 'top' || sidebarPosition.value === 'bottom',
  'flex-row-reverse': sidebarPosition.value === 'right',
  'flex-col-reverse': sidebarPosition.value === 'bottom',
}))

const mainClasses = computed(() => ({
  'inset-y-0': sidebarPosition.value === 'left' || sidebarPosition.value === 'right',
  'inset-x-0': sidebarPosition.value === 'top' || sidebarPosition.value === 'bottom',
}))

const compact = ref(false)
provide(kCompact, compact)

const headerHeight = ref(0)
provide('headerHeight', headerHeight)

const { appBarColor, dark } = injection(kTheme)

watch(dark, (newVal) => {
  state.value?.themeSet(newVal === 'system' ? newVal : newVal ? 'dark' : 'light')
}, { immediate: true })

const tutor = injection(kTutorial)
// Set theme and start tutorial
const onReady = async (data: any) => {
  await nextTick()
  showSetup.value = false
  await nextTick()
  if (state.value) {
    state.value.themeSet(data.theme)
  } else {
    const unwatch = watch(state, (state) => {
      if (state) {
        state.themeSet(data.theme)
      }
      unwatch()
    })
  }
  tutor.start()
}

// color theme sync
const { isDark } = injection(kTheme)

// Notifier
const { notify } = useNotifier()
useDefaultErrorHandler(notify)
useAuthProfileImportNotification(notify)

const router = useRouter()
useSyncMotionRootAttributes()

const routeTransitionState = ref<'idle' | 'navigating' | 'finishing'>('idle')
let routeFinishTimer: ReturnType<typeof setTimeout> | undefined
const removeBeforeEach = router.beforeEach((to, from) => {
  if (to.fullPath === from.fullPath) return
  if (routeFinishTimer) clearTimeout(routeFinishTimer)
  routeTransitionState.value = 'navigating'
})
const removeAfterEach = router.afterEach(() => {
  if (routeTransitionState.value !== 'navigating') return
  routeTransitionState.value = 'finishing'
  if (routeFinishTimer) clearTimeout(routeFinishTimer)
  routeFinishTimer = setTimeout(() => {
    routeTransitionState.value = 'idle'
  }, 260)
})
onUnmounted(() => {
  removeBeforeEach()
  removeAfterEach()
  if (routeFinishTimer) clearTimeout(routeFinishTimer)
})

const { state: settingsState } = injection(kSettingsState)
let lastNotifiedUpdateVersion = ''

function navigateToUpdateSettings() {
  void router.push({ path: '/setting', query: { target: 'update' } })
}

watch(() => settingsState.value?.updateInfo, (info) => {
  if (!info || !info.newUpdate || info.name === lastNotifiedUpdateVersion) return
  lastNotifiedUpdateVersion = info.name
  notify({
    level: 'info',
    icon: 'system_update',
    title: 'New Update Available!',
    body: `Frost Launcher ${info.name} is available. Click to update.`,
    onClick: navigateToUpdateSettings,
    operations: [
      {
        text: 'Update Now',
        icon: 'system_update',
        handler: navigateToUpdateSettings,
      },
    ],
  })
}, { immediate: true })

// Initial Boot Loading State
const { instances: appInstances, ready: instancesReady } = injection(kInstances)
const isInitialBoot = ref(true)

// One-time profile reset for the Frost Launcher login update (preserves game instances)
const { users: registeredUsers, isValidating: usersValidating, gameProfile } = injection(kUserContext)
const { removeUser } = useService(UserServiceKey)
let profileMigrationAttempted = false
watch(usersValidating, (validating) => {
  if (validating || profileMigrationAttempted) return
  profileMigrationAttempted = true
  void runOneTimeProfileResetMigration([...registeredUsers.value], removeUser)
}, { immediate: true })

// Auto-publish active Minecraft player's skin & cape to Firebase by username for in-game mod sync
const { frostUser } = useFrostAuth()
const { activeCapeUrl, publishPlayerCosmetics } = useFrostCosmetics()
const activePlayerSkin = computed(() => {
  const active = gameProfile.value?.skins?.find((s) => s.state === 'ACTIVE')
  return {
    url: active?.url || gameProfile.value?.textures?.SKIN?.url,
    slim: active ? active.variant === 'SLIM' : gameProfile.value?.textures?.SKIN?.metadata?.model === 'slim',
  }
})
const activeAccountCape = computed(() => {
  const active = gameProfile.value?.capes?.find((c) => c.state === 'ACTIVE')
  return active?.url || gameProfile.value?.textures?.CAPE?.url
})
watch(
  [() => gameProfile.value.name, () => activePlayerSkin.value.url, () => activePlayerSkin.value.slim, activeCapeUrl, activeAccountCape, frostUser],
  ([name, skinUrl, slim, customCape, accountCape, user]) => {
    if (!user?.uid || !name) return
    void publishPlayerCosmetics(name, skinUrl, slim, customCape || accountCape || '')
  },
  { immediate: true },
)

// In-Game Overlay State & Hotkey Listener
const inGameOverlayShown = ref(false)

onMounted(() => {
  if (typeof windowController !== 'undefined' && windowController.on) {
    windowController.on('in-game-overlay-open', () => {
      inGameOverlayShown.value = true
    })
  }

  const handleCtrlF = (e: KeyboardEvent) => {
    if (e.ctrlKey && e.key.toLowerCase() === 'f') {
      const activeEl = document.activeElement
      const isInput = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA')
      if (!isInput) {
        e.preventDefault()
        inGameOverlayShown.value = !inGameOverlayShown.value
      }
    }
  }
  window.addEventListener('keydown', handleCtrlF)
  onUnmounted(() => {
    window.removeEventListener('keydown', handleCtrlF)
  })

  const fallbackBootTimer = setTimeout(() => {
    isInitialBoot.value = false
  }, 600)

  watch([instancesReady, appInstances], ([ready, list]) => {
    if (ready || (list && list.length > 0)) {
      clearTimeout(fallbackBootTimer)
      void nextTick(() => {
        isInitialBoot.value = false
      })
    }
  }, { immediate: true })
})
</script>

<style scoped>

.clip-head {
  clip-path: inset(0px 30px 30px 0px) !important;
  width: 64px;
  height: auto;
  /*to preserve the aspect ratio of the image*/
}

.v-input__icon--prepend {
  margin-right: 7px;
}

img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

.workspace-side-panel-attached :deep(.sidebar) {
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
}

.workspace-side-panel-attached :deep(.sidebar-notch--left .sidebar-notch__container) {
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
}

.frost-boot-overlay {
  background: rgba(241, 245, 249, 0.55);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
}

.dark .frost-boot-overlay {
  background: rgba(3, 7, 18, 0.45);
}

.frost-glass-boot-pill {
  background: var(--frost-glass-bg);
  backdrop-filter: blur(28px) saturate(190%);
  -webkit-backdrop-filter: blur(28px) saturate(190%);
  border: 1px solid var(--frost-glass-border);
  box-shadow: var(--frost-glass-shadow);
}

.frost-boot-pill-enter {
  animation: dialogGlassBloom 0.34s cubic-bezier(0.16, 1, 0.3, 1) both;
}

.frost-boot-pulse-ring {
  position: absolute;
  inset: -5px;
  border-radius: 9999px;
  border: 1.5px solid rgba(56, 189, 248, 0.55);
  animation: frostBootPulse 1.6s ease-in-out infinite;
}

@keyframes frostBootPulse {
  0%, 100% {
    transform: scale(0.95);
    opacity: 0.45;
  }
  50% {
    transform: scale(1.18);
    opacity: 0;
  }
}

</style>
