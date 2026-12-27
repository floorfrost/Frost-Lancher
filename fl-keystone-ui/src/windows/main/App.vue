<template>
  <v-app v-if="!showSetup" class="w-full min-w-full h-full max-h-screen overflow-hidden select-none" :class="{ 'dark': isDark }">
    <AndroidShell v-if="IS_ANDROID" />
    <template v-else>
    <AppBackground />
    <AppFrostParticles v-if="!isStartupActive" />
    <AppOneClientNavbar
      v-if="!isBigPicture"
      :inert="isStartupActive || onboardingActive"
      @toggle-overlay="inGameOverlayShown = !inGameOverlayShown"
    />
    <div
      class="app-layout min-h-0 flex-1 relative flex flex-col overflow-hidden"
      :inert="isStartupActive || onboardingActive"
    >
      <main class="relative flex min-h-0 max-h-full flex-1 flex-col overflow-x-hidden overflow-y-auto">
        <router-view v-slot="{ Component }">
          <transition :name="IS_ANDROID || !animationsEnabled ? '' : 'frost-page-zoom'">
            <component :is="Component" class="z-2" />
          </transition>
        </router-view>
      </main>
    </div>
    </template>
    <AppContextMenu />
    <AppNotifier />
    <AppOwnerUpdateDialog />
    <AppFrostClientUpdateDialog />
    <AppFriendsDrawer v-if="!IS_ANDROID && !isBigPicture" />
    <AppInGameOverlay v-if="inGameOverlayShown" v-model="inGameOverlayShown" />
    <AppGameExitDialog />
    <AppUnauthenticatedWarningDialog />
    <AppImageDialog v-if="imageDialogShown" />
    <AppSharedTooltip />
    <UserProfileDialog v-if="userProfileDialogShown" :value="userProfileDialogShown" @input="userProfileDialogShown = $event" />
    <component :is="lazyDialogComponent" v-if="lazyDialogComponent" v-bind="lazyDialogProps" />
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
    <OneClientSplashCurtain
      v-if="!IS_ANDROID"
      :active="splashCurtainActive"
      @done="clearSplashCurtain"
    />
    <OneClientOnboarding
      v-if="!IS_ANDROID && !isStartupActive && onboardingActive"
      :is-bootstrap="false"
      @complete="onOnboardingComplete"
    />
    <OneClientStartupSplash
      v-if="!IS_ANDROID && isStartupActive"
      :ready="startupReady"
      :first-launch="onboardingActive"
      @done="onStartupDone"
    />
  </v-app>
  <v-app v-else class="w-full min-w-full h-full max-h-screen overflow-hidden" :class="{ 'dark': isDark }">
    <OneClientSplashCurtain
      :active="splashCurtainActive"
      @done="clearSplashCurtain"
    />
    <OneClientOnboarding
      v-if="!isStartupActive"
      :is-bootstrap="true"
      @complete="onReady"
    />
    <OneClientStartupSplash
      v-else
      :ready="true"
      :first-launch="true"
      @done="onStartupDone"
    />
    <AppNotifier />
    <UserProfileDialog v-if="userProfileDialogShown" :value="userProfileDialogShown" @input="userProfileDialogShown = $event" />
    <component :is="lazyDialogComponent" v-if="lazyDialogComponent" v-bind="lazyDialogProps" />
    <AppGamepadPrompt />
  </v-app>
</template>

<script lang=ts setup>
import '@/assets/common.css'
import '@/assets/frost-motion.css'
import '@/assets/oneclient.css'
import { IS_ANDROID } from '@/composables/platformTarget'
import { useSyncMotionRootAttributes } from '@/composables/motion'
import AppFrostParticles from '@/components/AppFrostParticles.vue'
const AndroidShell = defineAsyncComponent(() => import('@/components/android/AndroidShell.vue'))
import AppFrostAuthGate from '@/components/AppFrostAuthGate.vue'
import AppSharedTooltip from '@/components/AppSharedTooltip.vue'
const AppImageDialog = defineAsyncComponent(() => import('@/components/AppImageDialog.vue'))
import { useAuthProfileImportNotification } from '@/composables/authProfileImport'
import { useAgentChatHotkey } from '@/composables/agentChat'
import { kAgent, installAgentDevLauncher, useAgent } from '@/composables/agent'
import { useCommandPaletteHotkey } from '@/composables/commandPalette'
import { kDialogModel, useDialog } from '@/composables/dialog'
import { useDefaultErrorHandler } from '@/composables/errorHandler'
import { kImageDialog } from '@/composables/imageDialog'
import { kInstance } from '@/composables/instance'
import { kInstances } from '@/composables/instances'
import { kInstanceLaunchCoordinator, useInstanceLaunchCoordinator } from '@/composables/instanceLaunchCoordinator'
import { kLaunchButton, useLaunchButton } from '@/composables/launchButton'
import { kLocalizedContent, useLocalizedContentControl } from '@/composables/localizedContent'
import { useNotifier } from '@/composables/notifier'
import { kCompact } from '@/composables/scrollTop'
import { kSettingsState } from '@/composables/setting'
import { BackgroundType, kTheme } from '@/composables/theme'
import { kUserContext } from '@/composables/user'
import { useService } from '@/composables/service'
import { runOneTimeProfileResetMigration, useFrostAuth } from '@/composables/frostAuth'
import { useFrostCosmetics } from '@/composables/frostCosmetics'
import { BaseServiceKey, LaunchServiceKey, UserServiceKey } from '@xmcl/runtime-api'
import { registerPartnerServersRuntimeSync, usePartnerServers } from '@/composables/partnerServers'
import { kInFocusMode } from '@/composables/uiLayout'
import { kSidebarSettings, useInjectSidebarSettings, useSidebarSettings } from '@/composables/sidebarSettings'
import { basename } from '@/util/basename'
import { injection } from '@/util/inject'
import AppBackground from '@/views/AppBackground.vue'
import AppContextMenu from '@/views/AppContextMenu.vue'
import AppGameExitDialog from '@/views/AppGameExitDialog.vue'
import AppUnauthenticatedWarningDialog from '@/views/AppUnauthenticatedWarningDialog.vue'
import OneClientSplashCurtain from '@/components/OneClientSplashCurtain.vue'
import OneClientStartupSplash from '@/components/OneClientStartupSplash.vue'
const UserProfileDialog = defineAsyncComponent(() => import('@/components/UserProfileDialog.vue'))
const OneClientOnboarding = defineAsyncComponent(() => import('@/components/OneClientOnboarding.vue'))
import AppNotifier from '@/views/AppNotifier.vue'
import AppOneClientNavbar from '@/views/AppOneClientNavbar.vue'
import { kOneClientLayout, createOneClientLayoutState } from '@/composables/oneClientLayout'
import { useOneClientOnboarding } from '@/composables/oneClientOnboarding'
import { useOneClientTheme, useSyncOneClientTheme } from '@/composables/oneClientTheme'
import { useLocalStorage, useMediaQuery, usePreferredColorScheme, usePreferredDark } from '@vueuse/core'
import { kInstanceLauncher, useInstanceLauncher } from '@/composables/instanceLauncher'
import { kMinecraftFriends, useMinecraftFriendsImpl } from '@/composables/minecraftFriends'
import { useUserMenuControl } from '@/composables/userMenu'
import { UserSkinRenderPaused } from '@/composables/userSkin'
import AppGamepadPrompt from '@/views/AppGamepadPrompt.vue'
import AppOwnerUpdateDialog from '@/views/AppOwnerUpdateDialog.vue'
import AppFrostClientUpdateDialog from '@/views/AppFrostClientUpdateDialog.vue'
const AppFriendsDrawer = defineAsyncComponent(() => import('@/components/AppFriendsDrawer.vue'))
import { useFrostClientUpdateWatcher } from '@/composables/frostClientUpdate'
const AppInGameOverlay = defineAsyncComponent(() => import('@/views/AppInGameOverlay.vue'))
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
  'add-instance-dialog': defineAsyncComponent(() => import('@/views/AppAddInstanceDialog.vue')),
  'screenshots': defineAsyncComponent(() => import('@/views/InstanceScreenshots.vue')),
  'launch-status': defineAsyncComponent(() => import('@/views/HomeLaunchStatusDialog.vue')),
  'multiplayer-login': defineAsyncComponent(() => import('@/views/AppMultiplayerLoginDialog.vue')),
  'omni': defineAsyncComponent(() => import('@/views/AppOmniDialog.vue')),
  'folder-setting': defineAsyncComponent(() => import('@/views/AppSideBarGroupSettingDialog.vue')),
}

const showSetup = ref(location.search.indexOf('bootstrap') !== -1)
const {
  onboardingActive,
  isStartupActive,
  isBootstrapMode,
  splashCurtainActive,
  isBlockingAuthGate,
  finishStartupSplash,
  triggerSplashCurtain,
  clearSplashCurtain,
} = useOneClientOnboarding()
isBootstrapMode.value = showSetup.value
if (IS_ANDROID) {
  finishStartupSplash()
}
const { state } = injection(kSettingsState)
const dialogModel = injection(kDialogModel)
const { isShown: imageDialogShown } = injection(kImageDialog)
const lazyDialogComponent = computed(() => lazyDialogComponents[dialogModel.current.value.dialog as keyof typeof lazyDialogComponents])
const lazyDialogProps = computed(() => {
  const dialog = dialogModel.current.value.dialog
  if (dialog === 'omni') return { agentEnabled: true }
  if (dialog === 'folder-setting') return { defaultColor }
  return {}
})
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
const launchCoordinator = useInstanceLaunchCoordinator()
provide(kInstanceLaunchCoordinator, launchCoordinator)
const motionSettings = useSyncMotionRootAttributes(launchCoordinator)
provide(
  UserSkinRenderPaused,
  computed(() => motionSettings.shouldPauseRender.value || (!userProfileDialogShown.value && route.path !== '/me')),
)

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
provide(kMultiplayerEntry, useMultiplayerEntry())

const sidebarSettings = useSidebarSettings()
provide(kSidebarSettings, sidebarSettings)
const isOneClientShell = computed(() => !IS_ANDROID)

provide(kOneClientLayout, createOneClientLayoutState())
useSyncOneClientTheme()
const { animationsEnabled } = useOneClientTheme()

watchEffect(() => {
  if (typeof document === 'undefined') return
  if (isOneClientShell.value) {
    document.documentElement.dataset.shell = 'oneclient'
  } else {
    delete document.documentElement.dataset.shell
  }
})
onUnmounted(() => {
  if (typeof document !== 'undefined') {
    delete document.documentElement.dataset.shell
  }
})

const compact = ref(false)
provide(kCompact, compact)

const headerHeight = ref(0)
provide('headerHeight', headerHeight)

const { dark, isDark, currentTheme, saveCurrentTheme } = injection(kTheme)
const { getEnvironment } = useService(BaseServiceKey)

watch(dark, (newVal) => {
  state.value?.themeSet(newVal === 'system' ? newVal : newVal ? 'dark' : 'light')
}, { immediate: true })

async function persistInitialTheme() {
  try {
    const e = await getEnvironment()
    if (e.gpu && isDark.value) {
      currentTheme.value.backgroundType = BackgroundType.VIDEO
    }
  } catch (err) {
    console.error('Failed to detect environment during setup', err)
  }
  try {
    await saveCurrentTheme()
  } catch (err) {
    console.error('Failed to persist initial theme during setup', err)
  }
}

const onReady = async (data: { theme: 'dark' | 'light' | 'system' }) => {
  await nextTick()
  showSetup.value = false
  isBootstrapMode.value = false
  await nextTick()
  if (state.value) {
    state.value.themeSet(data.theme)
  } else {
    const unwatch = watch(state, (s) => {
      if (s) {
        s.themeSet(data.theme)
      }
      unwatch()
    })
  }
  void persistInitialTheme()
}

const onOnboardingComplete = () => {
  void saveCurrentTheme()
}

// Notifier
const { notify } = useNotifier()
useDefaultErrorHandler(notify)
useAuthProfileImportNotification(notify)
useFrostClientUpdateWatcher(launchCoordinator)
usePartnerServers()
const { syncFrostPartnerServers } = useService(LaunchServiceKey)
registerPartnerServersRuntimeSync(syncFrostPartnerServers)

const router = useRouter()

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
        color: 'primary',
        handler: navigateToUpdateSettings,
      },
    ],
  })
}, { immediate: true })

// Initial Boot Loading State
const { instances: appInstances, ready: instancesReady } = injection(kInstances)
const fallbackBootReady = ref(false)
const startupReady = computed(() => showSetup.value || instancesReady.value || appInstances.value.length > 0 || fallbackBootReady.value)

function onStartupDone() {
  finishStartupSplash()
  if (!onboardingActive.value && !showSetup.value) {
    triggerSplashCurtain()
  }
}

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
  const onOverlayOpen = () => {
    inGameOverlayShown.value = true
  }
  const onOverlayClose = () => {
    inGameOverlayShown.value = false
  }
  if (typeof windowController !== 'undefined' && windowController.on) {
    windowController.on('in-game-overlay-open', onOverlayOpen)
    windowController.on('in-game-overlay-close', onOverlayClose)
  }

  const handleCtrlF = (e: KeyboardEvent) => {
    if (isBlockingAuthGate.value) return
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
    if (typeof windowController !== 'undefined' && windowController.removeListener) {
      windowController.removeListener('in-game-overlay-open', onOverlayOpen)
      windowController.removeListener('in-game-overlay-close', onOverlayClose)
    }
  })

  const fallbackBootTimer = setTimeout(() => {
    fallbackBootReady.value = true
  }, 600)

  watch([instancesReady, appInstances], ([ready, list]) => {
    if (ready || (list && list.length > 0)) {
      clearTimeout(fallbackBootTimer)
      fallbackBootReady.value = true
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

</style>
