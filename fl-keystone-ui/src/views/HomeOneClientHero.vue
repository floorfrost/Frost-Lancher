<template>
  <div
    ref="heroRoot"
    data-testid="oneclient-home-hero"
    class="oc-hero flex h-full w-full flex-col justify-between px-6 md:px-10 xl:px-12 pb-6 md:pb-10 xl:pb-12 pt-2 md:pt-4 select-none overflow-hidden"
    @wheel="onHeroWheel"
  >
    <!-- Upper Hero Area: Left-aligned Active Cluster Panel (mirrors OneLauncher ActiveClusterPanel) -->
    <div class="flex flex-1 min-h-0 flex-col justify-center items-start max-w-[820px]">
      <template v-if="!hasInstances">
        <h1 class="oc-hero-title">
          Frost Launcher
        </h1>
        <p class="oc-hero-subtitle mt-2">
          Create or import a Minecraft instance to get started.
        </p>
        <div class="mt-5 flex items-center gap-3">
          <button
            id="create-instance-button"
            type="button"
            data-testid="create-instance"
            class="oc-btn-primary h-[42px] px-6 text-[15px] inline-flex items-center gap-2 cursor-pointer"
            @click="showAddInstance()"
          >
            <v-icon size="18">add</v-icon>
            <span>{{ t('instances.add') }}</span>
          </button>
        </div>
      </template>

      <template v-else>
        <Transition name="frost-title-swap" mode="out-in">
          <div :key="instance.path || 'empty'" class="w-full flex flex-col items-start">
            <div class="flex items-center gap-3 max-w-full">
              <h1 class="oc-hero-title truncate">
                {{ activeTitle }}
              </h1>
              <v-icon
                v-if="isHorizonLocked"
                v-shared-tooltip="() => t('horizon.onlineAccountLockTooltip')"
                data-testid="home-header-horizon-lock"
                size="26"
                color="warning"
                class="shrink-0 cursor-help"
              >
                lock
              </v-icon>
            </div>

            <p class="oc-hero-subtitle mt-1.5">
              {{ activeSubtitle }}
            </p>
          </div>
        </Transition>

        <!-- Primary Launch & Quick Instance Controls -->
        <div class="mt-5 flex items-center gap-2.5 flex-wrap">
          <div class="inline-flex items-center">
            <button
              v-if="!shouldHideLaunchButton"
              id="launch-button"
              type="button"
              data-testid="launch-button"
              v-shared-tooltip="() => isHorizonLocked ? t('horizon.onlineAccountLockTooltip') : undefined"
              :disabled="isValidating"
              class="oc-btn-primary h-[42px] px-6 text-[15px] inline-flex items-center gap-2.5 cursor-pointer"
              :class="{ 'opacity-75 cursor-not-allowed': isValidating }"
              @click="onLaunchClick"
            >
              <v-progress-circular
                v-if="loading"
                indeterminate
                size="18"
                width="2"
                color="white"
              />
              <v-icon v-else size="20">
                {{ leftIcon || icon || 'play_arrow' }}
              </v-icon>
              <span>{{ launchText }}</span>
              <span
                v-if="launchCount !== 0"
                class="ml-0.5 rounded-full bg-white/20 px-1.5 py-0.5 text-[11px] font-bold leading-none"
              >
                {{ launchCount }}
              </span>
            </button>

            <v-menu location="bottom start" :offset="8" transition="scroll-y-transition">
              <template #activator="{ props: menuProps }">
                <button
                  type="button"
                  data-testid="launch-button-menu"
                  v-bind="menuProps"
                  v-shared-tooltip.bottom="() => t('baseSetting.title', 2)"
                  class="oc-hero-ghost-btn ml-1.5 h-[42px] w-[42px]"
                  :aria-label="t('baseSetting.title', 2)"
                >
                  <v-icon size="20">settings</v-icon>
                </button>
              </template>
              <HomeLaunchButtonMenuList />
            </v-menu>
          </div>

          <HomeLaunchButtonStatus class="ml-1" />

          <!-- Quick Frost Feature Access Bar -->
          <div class="flex items-center gap-1.5 flex-wrap ml-1">
            <button
              type="button"
              class="oc-hero-pill"
              @click="openWorkspace()"
            >
              <v-icon size="16">dashboard</v-icon>
              <span>Workspace</span>
            </button>
            <button
              v-if="!isBedrock"
              type="button"
              class="oc-hero-pill"
              @click="router.push('/mods')"
            >
              <v-icon size="16">extension</v-icon>
              <span>{{ t('mod.name', 2) }}</span>
            </button>
            <button
              v-if="!isBedrock"
              type="button"
              class="oc-hero-pill"
              @click="router.push('/resourcepacks')"
            >
              <v-icon size="16">collections</v-icon>
              <span>{{ t('resourcepack.name', 2) }}</span>
            </button>
            <button
              v-if="!isBedrock"
              type="button"
              class="oc-hero-pill"
              @click="router.push('/shaderpacks')"
            >
              <v-icon size="16">flare</v-icon>
              <span>{{ t('shaderPack.name', 2) }}</span>
            </button>
            <button
              v-if="!isBedrock"
              type="button"
              class="oc-hero-pill"
              @click="router.push('/save')"
            >
              <v-icon size="16">public</v-icon>
              <span>{{ t('save.name', 2) }}</span>
            </button>
            <button
              v-if="pendingFrostClientUpdate && !isBedrock"
              type="button"
              data-testid="hero-frost-client-update"
              class="oc-hero-pill"
              style="border-color: rgba(43, 75, 255, 0.5); background: var(--oc-brand-soft, rgba(43, 75, 255, 0.22)); color: var(--oc-brand-text, var(--oc-text));"
              @click="openFrostClientUpdatePrompt()"
            >
              <v-icon size="16">system_update</v-icon>
              <span>{{ t('frostClient.updatePill', { target: pendingFrostClientUpdate.targetVersion }) }}</span>
            </button>
            <button
              v-if="!isBedrock"
              type="button"
              data-testid="home-screenshots-action"
              v-shared-tooltip.bottom="() => t('screenshots.manage')"
              class="oc-hero-ghost-btn h-[36px] w-[36px]"
              :aria-label="t('screenshots.manage')"
              @click="showScreenshots()"
            >
              <v-icon size="18">photo_camera</v-icon>
            </button>
            <button
              type="button"
              data-testid="home-log-action"
              v-shared-tooltip.bottom="() => isBedrock ? t('instance.openLogFolder') : t('logsCrashes.title')"
              class="oc-hero-ghost-btn h-[36px] w-[36px]"
              :aria-label="t('logsCrashes.title')"
              @click="showLogDialog()"
            >
              <v-icon size="18">visibility</v-icon>
            </button>
            <button
              type="button"
              data-testid="home-folder-action"
              v-shared-tooltip.bottom="() => t('instance.showInstance')"
              class="oc-hero-ghost-btn h-[36px] w-[36px]"
              :aria-label="t('instance.showInstance')"
              @click="openDirectory(instance.path)"
            >
              <v-icon size="18">folder</v-icon>
            </button>
            <button
              type="button"
              data-testid="home-background-action"
              v-shared-tooltip.bottom="() => 'Change Instance Background'"
              class="oc-hero-ghost-btn h-[36px] w-[36px]"
              aria-label="Change Instance Background"
              @click="openBgDialog"
            >
              <v-icon size="18">wallpaper</v-icon>
            </button>
          </div>
        </div>
      </template>
    </div>

    <!-- Bottom Recents Row + All Versions Tile (mirrors OneLauncher RecentsRow) -->
    <div ref="recentsRowEl" class="oc-recents-row flex h-[184px] md:h-[220px] xl:h-[238px] w-full shrink-0 items-stretch gap-4 xl:gap-5">
      <div
        v-for="(inst, idx) in visibleRecents"
        :key="inst.path"
        v-context-menu="() => getInstanceMenu(inst)"
        role="button"
        tabindex="0"
        class="oc-recent-card group relative flex-1 min-w-[195px] max-w-[295px] xl:max-w-[315px] rounded-[12px] overflow-hidden cursor-pointer"
        :class="{ 'is-active': inst.path === activePath }"
        :style="{ animationDelay: `${idx * 55}ms` }"
        @click="selectInstance(inst.path)"
        @dblclick="selectAndLaunch(inst.path)"
        @keydown.enter.prevent="selectInstance(inst.path)"
      >
        <!-- Full-bleed vibrant instance artwork -->
        <img
          :src="getCardBackgroundUrl(inst)"
          :alt="inst.name"
          loading="lazy"
          decoding="async"
          class="oc-recent-img absolute inset-0 h-full w-full object-cover opacity-100 transition-transform duration-300 group-hover:scale-105"
        >

        <!-- Bottom scrim + Instance title -->
        <div class="oc-recent-scrim absolute inset-0 flex flex-col justify-end px-5 py-3.5">
          <div class="flex items-center gap-2 min-w-0">
            <span class="text-[22px] xl:text-[24px] leading-tight font-bold text-white truncate">
              {{ inst.name || `Minecraft ${inst.runtime.minecraft}` }}
            </span>
          </div>
          <div class="text-xs font-medium text-white/75 truncate mt-0.5">
            {{ formatInstanceSubtitle(inst) }}
          </div>
        </div>

        <!-- Quick hover play button -->
        <button
          type="button"
          class="oc-recent-play-badge opacity-0 group-hover:opacity-100 transition-opacity"
          title="Play"
          @click.stop="selectAndLaunch(inst.path)"
        >
          <v-icon size="18" color="white">play_arrow</v-icon>
        </button>
      </div>

      <!-- Other Versions Tile (frosted tile on the right, opens Versions view) -->
      <button
        type="button"
        data-testid="oneclient-all-versions-tile"
        v-shared-tooltip.top="() => 'All Versions & Instances'"
        class="oc-more-tile w-[84px] md:w-[92px] shrink-0 rounded-[12px] flex flex-col items-center justify-center gap-1.5 cursor-pointer"
        aria-label="All Versions"
        @click="openVersions()"
      >
        <v-icon size="42" color="var(--oc-on-art)">apps</v-icon>
        <span class="text-[11px] font-medium text-[var(--oc-on-art-secondary)]">All</span>
      </button>
    </div>

    <!-- Quick Per-Instance Background Dialog -->
    <v-dialog v-model="bgDialogOpen" max-width="760">
      <div class="oc-bg-dialog rounded-2xl border border-[var(--oc-border)] bg-[var(--oc-page-elevated)] p-5 text-[var(--oc-text)] shadow-2xl">
        <div class="flex items-center justify-between gap-3 mb-4">
          <div class="flex items-center gap-2.5 min-w-0">
            <v-icon color="primary" size="22">wallpaper</v-icon>
            <div class="min-w-0">
              <h2 class="text-base font-bold truncate">
                Background for {{ activeTitle }}
              </h2>
              <p class="text-xs text-[var(--oc-text-secondary)]">
                Choose a launcher preset wallpaper or a custom image file
              </p>
            </div>
          </div>
          <button
            type="button"
            class="oc-btn-ghost h-8 w-8 inline-flex items-center justify-center"
            aria-label="Close"
            @click="bgDialogOpen = false"
          >
            <v-icon size="18">close</v-icon>
          </button>
        </div>

        <InstanceBackgroundPicker
          v-model="draftBgChoice"
          :instance-name-preview="activeTitle"
          :subtitle-preview="activeSubtitle"
          :minecraft-version="runtime.minecraft"
          :edition="instance.edition"
          :allow-global="false"
        />

        <div class="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            class="oc-btn-secondary h-9 px-4 text-xs cursor-pointer"
            @click="bgDialogOpen = false"
          >
            {{ t('shared.cancel') }}
          </button>
          <button
            type="button"
            data-testid="home-background-save"
            class="oc-btn-primary h-9 px-5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
            :disabled="savingBg"
            @click="applyInstanceBackground"
          >
            <v-icon size="16">check</v-icon>
            <span>{{ t('modified.save') }}</span>
          </button>
        </div>
      </div>
    </v-dialog>
  </div>
</template>

<script lang="ts" setup>
import { useService } from '@/composables'
import { useDialog } from '@/composables/dialog'
import { kInstance } from '@/composables/instance'
import {
  type InstanceBackgroundChoice,
  createPresetMediaData,
  getPresetIdFromUri,
  invalidateInstanceBackgroundCache,
  useInstanceCardBackgrounds,
} from '@/composables/instanceBackgroundPresets'
import { kInstanceTheme } from '@/composables/instanceTheme'
import { useInstanceContextMenuFunc } from '@/composables/instanceContextMenu'
import { kInstances } from '@/composables/instances'
import { AddInstanceDialogKey } from '@/composables/instanceTemplates'
import { kLaunchButton } from '@/composables/launchButton'
import { useHasMinecraftLicense } from '@/composables/minecraftLicense'
import {
  computeRecentCardSlots,
  formatInstanceSubtitle,
  sortInstancesForHome,
  useOneClientLayout,
} from '@/composables/oneClientLayout'
import { kTheme } from '@/composables/theme'
import { vContextMenu } from '@/directives/contextMenu'
import { vSharedTooltip } from '@/directives/sharedTooltip'
import { injection } from '@/util/inject'
import { isBedrockInstance, isHorizonInstance, type Instance } from '@xmcl/instance'
import { BaseServiceKey, InstanceThemeServiceKey } from '@xmcl/runtime-api'
import { useElementSize } from '@vueuse/core'
import InstanceBackgroundPicker from '@/components/InstanceBackgroundPicker.vue'
import { useFrostClientUpdateState } from '@/composables/frostClientUpdate'
import HomeLaunchButtonMenuList from './HomeLaunchButtonMenuList.vue'
import HomeLaunchButtonStatus from './HomeLaunchButtonStatus.vue'

const { t } = useI18n()
const router = useRouter()
const { openVersions, openWorkspace } = useOneClientLayout()
const { instances, isValidating, selectedInstance } = injection(kInstances)
const { instance, name, runtime } = injection(kInstance)
const { onClick: onLaunchClick, icon, text: launchText, loading, leftIcon, count: launchCount, horizonLocked } = injection(kLaunchButton)
const { hasMinecraftLicense } = useHasMinecraftLicense()
const { openDirectory } = useService(BaseServiceKey)
const { addMedia: addInstanceThemeMedia } = useService(InstanceThemeServiceKey)
const { instanceTheme, saveTheme, clearTheme } = injection(kInstanceTheme)
const { currentTheme } = injection(kTheme)
const { getCardBackgroundUrl } = useInstanceCardBackgrounds()
const { show: showAddInstance } = useDialog(AddInstanceDialogKey)
const { show: showScreenshots } = useDialog('screenshots')
const { show: showLogDialog } = useDialog('log')
const getInstanceMenu = useInstanceContextMenuFunc()
const { pendingUpdate: pendingFrostClientUpdate, openPrompt: openFrostClientUpdatePrompt } = useFrostClientUpdateState()

const bgDialogOpen = ref(false)
const savingBg = ref(false)
const draftBgChoice = ref<InstanceBackgroundChoice>({ mode: 'auto', presetId: '', customFilePath: '' })

function openBgDialog() {
  const existingUrl = instanceTheme.value?.backgroundImageDark?.url || instanceTheme.value?.backgroundImage?.url
  const presetId = getPresetIdFromUri(existingUrl)
  if (presetId) {
    draftBgChoice.value = { mode: 'preset', presetId, customFilePath: '' }
  } else if (existingUrl) {
    draftBgChoice.value = { mode: 'custom', presetId: '', customFilePath: existingUrl }
  } else {
    draftBgChoice.value = { mode: 'auto', presetId: '', customFilePath: '' }
  }
  bgDialogOpen.value = true
}

async function applyInstanceBackground() {
  if (!instance.value.path || savingBg.value) return
  savingBg.value = true
  try {
    if (draftBgChoice.value.mode === 'auto') {
      await clearTheme()
    } else if (draftBgChoice.value.mode === 'preset' && draftBgChoice.value.presetId) {
      const base = instanceTheme.value
        ? JSON.parse(JSON.stringify(instanceTheme.value))
        : JSON.parse(JSON.stringify(currentTheme.value))
      const media = createPresetMediaData(draftBgChoice.value.presetId)
      base.backgroundType = 'image'
      base.backgroundImage = media
      base.backgroundImageDark = media
      instanceTheme.value = base
      await saveTheme()
    } else if (draftBgChoice.value.mode === 'custom' && draftBgChoice.value.customFilePath) {
      const pathOrUrl = draftBgChoice.value.customFilePath
      if (!pathOrUrl.startsWith('http://') && !pathOrUrl.startsWith('https://')) {
        const media = await addInstanceThemeMedia(instance.value.path, pathOrUrl)
        const base = instanceTheme.value
          ? JSON.parse(JSON.stringify(instanceTheme.value))
          : JSON.parse(JSON.stringify(currentTheme.value))
        base.backgroundType = 'image'
        base.backgroundImage = media
        base.backgroundImageDark = media
        instanceTheme.value = base
        await saveTheme()
      }
    }
    invalidateInstanceBackgroundCache(instance.value.path)
    bgDialogOpen.value = false
  } finally {
    savingBg.value = false
  }
}

const recentsRowEl = ref<HTMLElement | null>(null)
const { width: rowWidth } = useElementSize(recentsRowEl)

const hasInstances = computed(() => instances.value.length > 0)
const activePath = computed(() => instance.value.path || selectedInstance.value)
const isBedrock = computed(() => isBedrockInstance(instance.value))
const isHorizonLocked = computed(() => horizonLocked.value || (isHorizonInstance(instance.value) && !hasMinecraftLicense.value))
const shouldHideLaunchButton = computed(() => isBedrock.value && !hasMinecraftLicense.value)

const activeTitle = computed(() => name.value || (runtime.value.minecraft ? `Minecraft ${runtime.value.minecraft}` : 'Minecraft'))
const activeSubtitle = computed(() => formatInstanceSubtitle(instance.value))

const sortedRecents = computed(() => sortInstancesForHome(instances.value))
const slotCount = computed(() => computeRecentCardSlots(rowWidth.value || 1000))
const visibleRecents = computed(() => sortedRecents.value.slice(0, slotCount.value))

function selectInstance(path: string) {
  selectedInstance.value = path
}

async function selectAndLaunch(path: string) {
  if (selectedInstance.value !== path) {
    selectedInstance.value = path
    await nextTick()
  }
  onLaunchClick()
}

let wheelCooldown = 0
function onHeroWheel(e: WheelEvent) {
  if (e.deltaY <= 18) return
  const now = Date.now()
  if (now - wheelCooldown < 350) return
  wheelCooldown = now
  openVersions()
}
</script>

<style scoped>
.oc-hero-title {
  font-size: clamp(2.85rem, 5vw, 4.15rem);
  line-height: 1.06;
  font-weight: 800;
  letter-spacing: -0.03em;
  color: var(--oc-on-art);
  text-shadow: none;
}

.oc-hero-subtitle {
  font-size: 16px;
  font-weight: 500;
  color: var(--oc-on-art-secondary);
  text-shadow: none;
}

.oc-hero-ghost-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  color: var(--oc-text);
  background: color-mix(in srgb, var(--oc-page-elevated), transparent 18%);
  border: 1px solid var(--oc-border);
  backdrop-filter: blur(8px);
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.oc-hero-ghost-btn:hover {
  background: var(--oc-card);
  border-color: var(--oc-border-hover);
}

:global(html.dark) .oc-hero-ghost-btn {
  color: var(--oc-on-art);
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.14);
}

:global(html.dark) .oc-hero-ghost-btn:hover {
  background: rgba(255, 255, 255, 0.16);
  border-color: rgba(255, 255, 255, 0.28);
}

.oc-hero-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 12px;
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  font-size: 13px;
  font-weight: 500;
  color: var(--oc-text);
  background: color-mix(in srgb, var(--oc-card), transparent 12%);
  border: 1px solid var(--oc-border);
  backdrop-filter: blur(10px);
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.oc-hero-pill:hover {
  background: var(--oc-card);
  border-color: var(--oc-border-hover);
}

:global(html.dark) .oc-hero-pill {
  color: var(--oc-on-art);
  background: rgba(21, 28, 34, 0.56);
  border: 1px solid rgba(255, 255, 255, 0.14);
}

:global(html.dark) .oc-hero-pill:hover {
  background: rgba(26, 34, 41, 0.85);
  border-color: rgba(255, 255, 255, 0.28);
}

.oc-recent-card {
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  background: var(--oc-card);
  border: 1px solid var(--oc-border);
  box-shadow: 0 12px 28px -10px rgba(15, 23, 42, 0.18);
  transition: border-color 0.16s ease, transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
  animation: ocCardRise 0.32s cubic-bezier(0.22, 1, 0.36, 1) both;
}

:global(html[data-motion-tier='lite']) .oc-recent-card,
:global(html[data-oc-animations='off']) .oc-recent-card {
  animation: none !important;
}

.oc-recent-card:hover {
  border-color: var(--oc-border-hover);
  transform: translateY(-2px);
}

:global(html.dark) .oc-recent-card {
  background: #151c22;
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 18px 36px -12px rgba(0, 0, 0, 0.55);
}

:global(html.dark) .oc-recent-card:hover {
  border-color: rgba(255, 255, 255, 0.30);
}

.oc-recent-img {
  will-change: auto;
}

.oc-recent-card.is-active {
  border: 2px solid var(--oc-brand);
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.14), 0 14px 30px -8px color-mix(in srgb, var(--oc-brand), transparent 42%);
}

.oc-recent-scrim {
  background: linear-gradient(
    0deg,
    rgba(8, 12, 18, 0.78) 0%,
    rgba(8, 12, 18, 0.28) 38%,
    rgba(8, 12, 18, 0) 68%
  );
}

.oc-recent-play-badge {
  position: absolute;
  top: 12px;
  right: 12px;
  width: 34px;
  height: 34px;
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  background: var(--oc-brand);
  border: 1px solid rgba(255, 255, 255, 0.2);
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);
}

.oc-more-tile {
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  border: 1px solid var(--oc-border);
  background: color-mix(in srgb, var(--oc-card), transparent 14%);
  backdrop-filter: blur(14px);
  box-shadow: 0 12px 28px -10px rgba(15, 23, 42, 0.16);
  transition: background-color 0.16s ease, border-color 0.16s ease, transform 0.18s ease;
}

.oc-more-tile:hover {
  background: var(--oc-card);
  border-color: var(--oc-border-hover);
  transform: translateY(-2px);
}

:global(html.dark) .oc-more-tile {
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.10);
  box-shadow: 0 18px 36px -12px rgba(0, 0, 0, 0.45);
}

:global(html.dark) .oc-more-tile:hover {
  background: rgba(255, 255, 255, 0.16);
  border-color: rgba(255, 255, 255, 0.28);
}

@media (max-height: 520px) {
  .oc-hero-title {
    font-size: 2.15rem;
  }

  .oc-recents-row {
    height: 132px;
  }
}

@keyframes ocCardRise {
  from {
    opacity: 0;
    transform: translateY(28px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
</style>
