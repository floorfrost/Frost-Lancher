<template>
  <div
    ref="containerRef"
    class="home-page visible-scroll relative flex max-h-full flex-1 flex-col overflow-x-hidden"
    :style="{ scrollbarGutter: isOneClientHeroOrVersions ? 'auto' : 'stable' }"
    @wheel="onScroll"
  >
    <!-- OneClient ClusterShell Header + TabBar when inside Instance Workspace or Sub-routes -->
    <div
      v-if="isOneClientClusterShell"
      data-testid="oneclient-cluster-shell"
      class="oc-cluster-header px-10 pt-2 pb-3 flex flex-col gap-3 shrink-0 z-20"
    >
      <div class="flex items-center justify-between gap-4 flex-wrap">
        <div class="flex items-center gap-3 min-w-0">
          <button
            type="button"
            class="oc-btn-ghost h-9 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            @click="backToHero"
          >
            <v-icon size="16">arrow_back</v-icon>
            <span>Home</span>
          </button>
          <div class="min-w-0">
            <div class="flex items-center gap-2 min-w-0">
              <h1 class="text-2xl font-bold text-[var(--oc-text)] truncate">
                {{ instance.name || `Minecraft ${instance.runtime.minecraft}` }}
              </h1>
              <v-icon
                v-if="isHorizonLocked"
                v-shared-tooltip="() => t('horizon.onlineAccountLockTooltip')"
                data-testid="home-header-horizon-lock"
                size="18"
                color="warning"
                class="shrink-0"
              >
                lock
              </v-icon>
            </div>
            <p class="text-xs text-[var(--oc-text-secondary)] truncate">
              {{ formatInstanceSubtitle(instance) }}
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2 shrink-0">
          <router-view name="actions" v-slot="{ Component }">
            <component :is="Component" v-if="Component" class="flex-shrink-0" />
          </router-view>
          <HomeLaunchButtonStatus />
          <button
            v-if="!shouldHideLaunchButton"
            id="launch-button"
            type="button"
            data-testid="launch-button"
            :disabled="isValidating"
            class="oc-btn-primary h-10 px-5 text-sm inline-flex items-center gap-2 cursor-pointer"
            @click="onLaunchClick"
          >
            <v-progress-circular
              v-if="launchLoading"
              indeterminate
              size="16"
              width="2"
              color="white"
            />
            <v-icon v-else size="18">
              {{ launchLeftIcon || launchIcon || 'play_arrow' }}
            </v-icon>
            <span>{{ launchText }}</span>
          </button>
        </div>
      </div>

      <div class="oc-cluster-tabs flex items-center gap-1 overflow-x-auto pb-0.5">
        <button
          v-for="tab in clusterTabs"
          :key="tab.id"
          type="button"
          class="oc-cluster-tab"
          :class="{ 'is-active': isClusterTabActive(tab) }"
          @click="selectClusterTab(tab)"
        >
          <v-icon size="16">{{ tab.icon }}</v-icon>
          <span>{{ tab.label }}</span>
        </button>
      </div>

      <router-view
        v-if="route.path !== '/'"
        name="extensions"
        v-slot="{ Component }"
      >
        <component :is="Component" class="oc-cluster-extensions pt-1" />
      </router-view>
    </div>

    <!-- This is to fix strange hover color issue... -->
    <div class="relative flex-1 min-h-0 flex flex-col">
      <router-view v-slot="{ Component }">
        <transition
          name="frost-page-zoom"
          @after-enter="end"
          @leave="start"
        >
          <component :is="Component" />
        </transition>
      </router-view>
    </div>

    <HomeLogDialog />
    <HomeDropModpackDialog />
    <HomeLaunchMultiInstanceDialog />
    <HomeLaunchStatusDialog />
    <HomeInstanceInstallDialog />
    <HomeUnresolvedFilesDialog />
    <AppCollectionDialog />
  </div>
</template>

<script lang=ts setup>
import { kInstance } from '@/composables/instance'
import { usePresence } from '@/composables/presence'
import { kCompact, useCompactScroll } from '@/composables/scrollTop'
import { useBlockSharedTooltip } from '@/composables/sharedTooltip'
import { injection } from '@/util/inject'
import { useElementBounding, useElementSize, useScroll } from '@vueuse/core'
import { useInstanceServerStatus } from '../composables/serverStatus'
import HomeInstanceInstallDialog from './HomeInstanceInstallDialog.vue'
import HomeLaunchMultiInstanceDialog from './HomeLaunchMultiInstanceDialog.vue'
import HomeUnresolvedFilesDialog from './HomeUnresolvedFilesDialog.vue'
import HomeLaunchStatusDialog from './HomeLaunchStatusDialog.vue'
import HomeLogDialog from './HomeLogDialog.vue'
import AppCollectionDialog from './AppCollectionDialog.vue'
import HomeDropModpackDialog from './HomeDropModpackDialog.vue'
import { useGamepadInnerNav } from '@/composables/gamepad'
import { useInstances } from '@/composables/instances'
import { kInstances } from '@/composables/instances'
import { kLaunchButton } from '@/composables/launchButton'
import { useHasMinecraftLicense } from '@/composables/minecraftLicense'
import { formatInstanceSubtitle, useOneClientLayout } from '@/composables/oneClientLayout'
import { IS_ANDROID } from '@/composables/platformTarget'
import { vSharedTooltip } from '@/directives/sharedTooltip'
import { isBedrockInstance, isHorizonInstance } from '@xmcl/instance'
import HomeLaunchButtonStatus from './HomeLaunchButtonStatus.vue'

const route = useRoute()
const isOneClientShell = computed(() => !IS_ANDROID)
const { homeDrawerView, openHero, openWorkspace } = useOneClientLayout()
const isOneClientHeroOrVersions = computed(() => isOneClientShell.value && route.path === '/' && homeDrawerView.value !== 'workspace')
const isOneClientClusterShell = computed(() => isOneClientShell.value && !isOneClientHeroOrVersions.value)

const { isValidating } = injection(kInstances)
const { hasMinecraftLicense } = useHasMinecraftLicense()
const { onClick: onLaunchClick, icon: launchIcon, text: launchText, loading: launchLoading, leftIcon: launchLeftIcon, horizonLocked } = injection(kLaunchButton)
const isHorizonLocked = computed(() => horizonLocked.value || (isHorizonInstance(instance.value) && !hasMinecraftLicense.value))
const shouldHideLaunchButton = computed(() => isBedrockInstance(instance.value) && !hasMinecraftLicense.value)

interface ClusterTab {
  id: string
  path: string
  label: string
  icon: string
}

const clusterTabs = computed<ClusterTab[]>(() => {
  const bedrock = isBedrockInstance(instance.value)
  const tabs: ClusterTab[] = [
    { id: 'overview', path: '/', label: 'Overview', icon: 'dashboard' },
  ]
  if (!bedrock) {
    tabs.push(
      { id: 'mods', path: '/mods', label: t('mod.name', 2), icon: 'extension' },
      { id: 'resourcepacks', path: '/resourcepacks', label: t('resourcepack.name', 2), icon: 'collections' },
      { id: 'shaderpacks', path: '/shaderpacks', label: t('shaderPack.name', 2), icon: 'flare' },
      { id: 'save', path: '/save', label: t('save.name', 2), icon: 'public' },
      { id: 'blueprints', path: '/blueprints', label: t('blueprint.name', 2), icon: 'architecture' },
    )
  }
  tabs.push({ id: 'settings', path: '/base-setting', label: t('setting.name', 2), icon: 'settings' })
  return tabs
})

function isClusterTabActive(tab: ClusterTab) {
  if (tab.id === 'overview') return route.path === '/' && homeDrawerView.value === 'workspace'
  return route.path === tab.path
}

function selectClusterTab(tab: ClusterTab) {
  if (tab.id === 'overview') {
    openWorkspace()
    if (route.path !== '/') void router.push('/')
    return
  }
  void router.push(tab.path)
}

function backToHero() {
  openHero()
  if (route.path !== '/') void router.push('/')
}

const router = useRouter()

// Gamepad triggers (L2/R2) cycle through the instance pages.
const HOME_GROUP = ['/', '/mods', '/resourcepacks', '/shaderpacks', '/save']
useGamepadInnerNav({
  handler: (dir) => {
    const cur = router.currentRoute.value.path
    const idx = HOME_GROUP.indexOf(cur)
    if (idx === -1) return
    const next = dir === 'next'
      ? (idx + 1) % HOME_GROUP.length
      : (idx - 1 + HOME_GROUP.length) % HOME_GROUP.length
    router.push(HOME_GROUP[next])
  },
  disabled: () => !HOME_GROUP.includes(router.currentRoute.value.path),
})

const removeAfterEach = router.afterEach((r) => {
  document.title = `Frost Launcher - ${r.fullPath}`
  if (containerRef.value) {
    containerRef.value.scrollTop = 0
  }
})

onUnmounted(() => {
  removeAfterEach()
})

const headerEl = ref(null as null | HTMLDivElement)
const { height } = useElementBounding(headerEl)
const hightTracker = inject('headerHeight', ref(0))
watch(height, (h) => {
  hightTracker.value = h
}, { immediate: true })

const { isServer, instance } = injection(kInstance)

const { refreshIfStale } = useInstanceServerStatus(instance)
const containerRef = ref(null as null | HTMLDivElement)

onMounted(() => {
  if (isServer.value) {
    refreshIfStale()
  }
})

const { t } = useI18n()
usePresence(computed(() => t('presence.instance', {
  instance: instance.value.name,
  minecraft: instance.value.runtime.minecraft || '',
  forge: instance.value.runtime.forge || '',
  fabric: instance.value.runtime.fabricLoader || '',
})))

const compact = injection(kCompact)
const onScroll = useCompactScroll(compact)

const { start, end } = useBlockSharedTooltip()

const { arrivedState } = useScroll(containerRef)
provide('scroll', arrivedState)

// Scroll
provide('scrollElement', containerRef)
</script>

<style>
.v-dialog__content--active {
  -webkit-app-region: no-drag;
  user-select: auto;
}
.v-dialog {
  -webkit-app-region: no-drag;
  user-select: auto;
}

.pointer * {
  cursor: pointer !important;
}

.oc-cluster-header {
  border-bottom: 1px solid var(--oc-border);
}

.oc-cluster-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 14px;
  border-radius: 10px;
  font-size: 13px;
  font-weight: 500;
  color: var(--oc-text-secondary);
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.oc-cluster-tab:hover {
  color: var(--oc-text);
  background: var(--oc-ghost);
}

.oc-cluster-tab.is-active {
  color: var(--oc-text);
  background: var(--oc-card);
  border-color: var(--oc-border);
}
</style>
