<template>
  <div
    data-testid="oneclient-versions-view"
    class="oc-versions flex h-full w-full flex-col px-7 pb-6 pt-3 select-none overflow-hidden"
  >
    <!-- Header Bar -->
    <div class="flex flex-wrap items-center justify-between gap-3 pb-4 shrink-0">
      <div class="flex items-center gap-3">
        <button
          type="button"
          class="oc-btn-ghost h-9 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          @click="openHero()"
        >
          <v-icon size="16">arrow_upward</v-icon>
          <span>Home</span>
        </button>
        <h1 class="text-2xl font-bold text-[var(--oc-text)]">
          Versions
        </h1>
        <span class="text-xs font-medium px-2 py-0.5 rounded-md bg-[var(--oc-ghost)] text-[var(--oc-text-secondary)]">
          {{ filteredInstances.length }}
        </span>
      </div>

      <div class="flex items-center gap-2 flex-wrap">
        <button
          id="create-instance-button"
          type="button"
          data-testid="create-instance"
          class="oc-btn-primary h-9 px-4 text-sm inline-flex items-center gap-1.5 cursor-pointer"
          @click="showAddInstance()"
        >
          <v-icon size="18">add</v-icon>
          <span>{{ t('instances.add') }}</span>
        </button>
      </div>
    </div>

    <!-- Filter tabs + Search + Sort + Layout toggle -->
    <div class="flex flex-wrap items-center justify-between gap-3 pb-4 shrink-0">
      <div class="flex items-center gap-1 flex-wrap">
        <button
          v-for="tab in filterTabs"
          :key="tab.id"
          type="button"
          class="oc-tab-pill"
          :class="{ 'is-active': activeFilter === tab.id }"
          @click="activeFilter = tab.id"
        >
          {{ tab.label }}
        </button>
      </div>

      <div class="flex items-center gap-2">
        <div class="oc-search-box flex items-center gap-2 px-3 h-9 rounded-[10px]">
          <v-icon size="16" class="text-[var(--oc-text-secondary)]">search</v-icon>
          <input
            v-model="searchQuery"
            type="text"
            placeholder="Search versions..."
            class="bg-transparent text-sm text-[var(--oc-text)] outline-none w-44 placeholder:text-[var(--oc-text-secondary)]"
          >
          <button
            v-if="searchQuery"
            type="button"
            class="oc-clear-btn text-[var(--oc-text-secondary)] hover:text-[var(--oc-text)]"
            @click="searchQuery = ''"
          >
            <v-icon size="14">close</v-icon>
          </button>
        </div>

        <select
          v-model="sortMode"
          aria-label="Sort versions"
          class="oc-select-box h-9 px-3 rounded-[10px] text-xs font-medium outline-none cursor-pointer"
        >
          <option value="recent">Recent</option>
          <option value="name">Name (A-Z)</option>
          <option value="version">Minecraft Version</option>
        </select>

        <div class="oc-segmented">
          <button
            type="button"
            :class="{ 'is-active': viewMode === 'grid' }"
            title="Grid view"
            @click="viewMode = 'grid'"
          >
            <v-icon size="16">grid_view</v-icon>
          </button>
          <button
            type="button"
            :class="{ 'is-active': viewMode === 'list' }"
            title="List view"
            @click="viewMode = 'list'"
          >
            <v-icon size="16">view_list</v-icon>
          </button>
        </div>
      </div>
    </div>

    <!-- Main 2-column body: Left instances grid/list + Right inspector sidebar -->
    <div class="flex flex-1 min-h-0 gap-6 overflow-hidden">
      <div
        ref="gridScrollEl"
        class="flex-1 min-w-0 overflow-y-auto visible-scroll pr-1"
        @wheel="onGridWheel"
      >
        <div
          v-if="filteredInstances.length === 0"
          class="h-full flex flex-col items-center justify-center gap-3 text-center py-12"
        >
          <v-icon size="42" class="text-[var(--oc-text-secondary)]">deployed_code</v-icon>
          <div class="text-sm text-[var(--oc-text-secondary)]">
            No instances match your filter.
          </div>
          <button
            type="button"
            class="oc-btn-secondary h-9 px-4 text-xs cursor-pointer"
            @click="resetFilters"
          >
            Reset Filters
          </button>
        </div>

        <!-- Grid mode -->
        <div
          v-else-if="viewMode === 'grid'"
          class="grid grid-cols-[repeat(auto-fill,minmax(184px,1fr))] gap-3.5 pb-4"
        >
          <div
            v-for="inst in filteredInstances"
            :key="inst.path"
            v-context-menu="() => getInstanceMenu(inst)"
            role="button"
            tabindex="0"
            class="oc-version-card group relative h-[164px] xl:h-[176px] rounded-[12px] overflow-hidden cursor-pointer flex flex-col justify-between p-4"
            :class="{
              'is-selected': inspected?.path === inst.path,
              'is-active-instance': inst.path === selectedInstance,
            }"
            @click="inspectInstance(inst.path)"
            @dblclick="activateAndPlay(inst.path)"
          >
            <img
              :src="getCardBackgroundUrl(inst)"
              :alt="inst.name"
              loading="lazy"
              decoding="async"
              class="oc-version-img absolute inset-0 h-full w-full object-cover opacity-95 transition-[opacity,transform] duration-300 group-hover:opacity-100 group-hover:scale-105"
            >
            <div class="oc-version-card__scrim absolute inset-0 pointer-events-none" />
            <div class="relative z-1 flex items-start justify-end gap-2">
              <span
                v-if="inst.path === selectedInstance"
                class="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full bg-[var(--oc-brand)] text-white shadow-sm"
              >
                Active
              </span>
            </div>

            <div class="relative z-1 min-w-0">
              <div class="text-[20px] leading-tight font-bold text-white truncate">
                {{ inst.name || `Minecraft ${inst.runtime.minecraft}` }}
              </div>
              <div class="text-[12px] font-medium text-white/75 truncate mt-0.5">
                {{ formatInstanceSubtitle(inst) }}
              </div>
            </div>
          </div>
        </div>

        <!-- List mode -->
        <div v-else class="flex flex-col gap-2 pb-4">
          <div
            v-for="inst in filteredInstances"
            :key="inst.path"
            v-context-menu="() => getInstanceMenu(inst)"
            role="button"
            tabindex="0"
            class="oc-version-row flex items-center gap-3.5 px-4 h-[58px] rounded-[10px] cursor-pointer"
            :class="{
              'is-selected': inspected?.path === inst.path,
              'is-active-instance': inst.path === selectedInstance,
            }"
            @click="inspectInstance(inst.path)"
            @dblclick="activateAndPlay(inst.path)"
          >
            <img
              :src="getInstanceIcon(inst, undefined)"
              :alt="inst.name"
              loading="lazy"
              decoding="async"
              class="h-8 w-8 object-contain rounded-lg shrink-0"
            >
            <div class="flex-1 min-w-0">
              <div class="text-sm font-semibold text-[var(--oc-text)] truncate">
                {{ inst.name || `Minecraft ${inst.runtime.minecraft}` }}
              </div>
              <div class="text-xs text-[var(--oc-text-secondary)] truncate">
                {{ formatInstanceSubtitle(inst) }}
              </div>
            </div>
            <span
              v-if="inst.lastPlayedDate"
              class="text-xs text-[var(--oc-text-secondary)] shrink-0"
            >
              {{ getDateString(inst.lastPlayedDate) }}
            </span>
          </div>
        </div>
      </div>

      <!-- Right Sticky Inspector Sidebar (mirrors OneLauncher Clusters sidebar) -->
      <aside
        v-if="inspected"
        class="hidden md:flex w-[320px] xl:w-[344px] shrink-0 flex-col gap-3 rounded-xl border border-[var(--oc-border)] bg-[var(--oc-page-elevated)] p-4 overflow-hidden"
      >
        <div class="flex-1 min-h-0 overflow-y-auto visible-scroll flex flex-col gap-3.5 pr-0.5">
        <div class="relative h-[132px] xl:h-[148px] rounded-xl overflow-hidden border border-[var(--oc-border)] shrink-0">
          <img
            :src="getCardBackgroundUrl(inspected)"
            :alt="inspected.name"
            loading="lazy"
            decoding="async"
            class="oc-version-img h-full w-full object-cover"
          >
          <div
            v-if="inspected.path === selectedInstance"
            class="absolute top-2.5 left-2.5"
          >
            <span class="rounded-full bg-[var(--oc-brand)] px-2.5 py-0.5 text-[11px] font-semibold text-white shadow">
              Active
            </span>
          </div>
        </div>

        <div class="min-w-0">
          <h2 class="text-xl font-bold text-[var(--oc-text)] truncate">
            {{ inspected.name || `Minecraft ${inspected.runtime.minecraft}` }}
          </h2>
          <p class="text-xs text-[var(--oc-text-secondary)] truncate mt-0.5">
            {{ formatInstanceSubtitle(inspected) }}
          </p>
        </div>

        <div class="flex flex-col text-xs divide-y divide-[var(--oc-border)] border-y border-[var(--oc-border)]">
          <div class="flex items-center justify-between py-2 gap-2">
            <span class="text-[var(--oc-text-secondary)]">Minecraft</span>
            <span class="font-semibold text-[var(--oc-text)] truncate">{{ inspected.runtime.minecraft || '—' }}</span>
          </div>
          <div class="flex items-center justify-between py-2 gap-2">
            <span class="text-[var(--oc-text-secondary)]">Loader</span>
            <span class="font-semibold text-[var(--oc-text)] truncate">{{ formatLoaderSummary(inspected) }}</span>
          </div>
          <div class="flex items-center justify-between py-2 gap-2">
            <span class="text-[var(--oc-text-secondary)]">Last played</span>
            <span class="font-semibold text-[var(--oc-text)] truncate">
              {{ inspected.lastPlayedDate ? getDateString(inspected.lastPlayedDate) : 'Never' }}
            </span>
          </div>
          <div class="flex items-center justify-between py-2 gap-2">
            <span class="text-[var(--oc-text-secondary)]">Playtime</span>
            <span class="font-semibold text-[var(--oc-text)] truncate">
              {{ inspected.playtime ? (formatDuration(Math.floor(inspected.playtime / 1000)) || '—') : '0m' }}
            </span>
          </div>
        </div>

        <!-- Instance Sections -->
        <div class="grid grid-cols-2 gap-1.5">
          <button
            v-if="!isBedrockInstance(inspected)"
            type="button"
            class="oc-inspector-link"
            @click="jumpToInstanceRoute(inspected.path, '/mods')"
          >
            <v-icon size="16">extension</v-icon>
            <span>{{ t('mod.name', 2) }}</span>
          </button>
          <button
            v-if="!isBedrockInstance(inspected)"
            type="button"
            class="oc-inspector-link"
            @click="jumpToInstanceRoute(inspected.path, '/resourcepacks')"
          >
            <v-icon size="16">collections</v-icon>
            <span>{{ t('resourcepack.name', 2) }}</span>
          </button>
          <button
            v-if="!isBedrockInstance(inspected)"
            type="button"
            class="oc-inspector-link"
            @click="jumpToInstanceRoute(inspected.path, '/shaderpacks')"
          >
            <v-icon size="16">flare</v-icon>
            <span>{{ t('shaderPack.name', 2) }}</span>
          </button>
          <button
            v-if="!isBedrockInstance(inspected)"
            type="button"
            class="oc-inspector-link"
            @click="jumpToInstanceRoute(inspected.path, '/save')"
          >
            <v-icon size="16">public</v-icon>
            <span>{{ t('save.name', 2) }}</span>
          </button>
          <button
            v-if="!isBedrockInstance(inspected)"
            type="button"
            class="oc-inspector-link"
            @click="jumpToInstanceRoute(inspected.path, '/blueprints')"
          >
            <v-icon size="16">architecture</v-icon>
            <span>{{ t('blueprint.name', 2) }}</span>
          </button>
          <button
            type="button"
            class="oc-inspector-link"
            @click="openWorkspaceFor(inspected.path)"
          >
            <v-icon size="16">dashboard</v-icon>
            <span>Overview</span>
          </button>
        </div>

        <!-- Primary Launch & Utility Row pinned to bottom -->
        </div>
        <div class="shrink-0 pt-2.5 border-t border-[var(--oc-border)] flex flex-col gap-2.5">
          <button
            v-if="pendingFrostClientUpdate && inspected.path === selectedInstance"
            type="button"
            data-testid="versions-frost-client-update"
            class="h-9 px-3 rounded-lg border text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            style="border-color: rgba(43, 75, 255, 0.45); background: var(--oc-brand-soft, rgba(43, 75, 255, 0.22)); color: var(--oc-brand-text, var(--oc-text));"
            @click="openFrostClientUpdatePrompt()"
          >
            <v-icon size="16">system_update</v-icon>
            <span>{{ t('frostClient.updatePill', { target: pendingFrostClientUpdate.targetVersion }) }}</span>
          </button>
          <HomeLaunchButtonStatus
            v-if="installProgress.active && inspected.path === selectedInstance"
            class="w-full"
          />
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="oc-btn-primary flex-1 h-10 px-4 text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
              @click="activateAndPlay(inspected.path)"
            >
              <v-progress-circular
                v-if="launchLoading && inspected.path === selectedInstance"
                indeterminate
                size="16"
                width="2"
                color="white"
              />
              <v-icon v-else size="18">
                {{ inspected.path === selectedInstance ? (launchLeftIcon || launchIcon || 'play_arrow') : 'play_arrow' }}
              </v-icon>
              <span>{{ inspected.path === selectedInstance ? launchText : t('launch.launch') }}</span>
            </button>
          <button
            type="button"
            v-shared-tooltip.top="() => t('setting.name', 2)"
            class="oc-btn-secondary h-10 w-10 inline-flex items-center justify-center cursor-pointer"
            :aria-label="t('setting.name', 2)"
            @click="jumpToInstanceRoute(inspected.path, '/base-setting')"
          >
            <v-icon size="17">settings</v-icon>
          </button>
          <button
            type="button"
            v-shared-tooltip.top="() => 'Open Folder'"
            class="oc-btn-secondary h-10 w-10 inline-flex items-center justify-center cursor-pointer"
            aria-label="Open Folder"
            @click="openDirectory(inspected.path)"
          >
            <v-icon size="17">folder</v-icon>
          </button>
          <button
            v-if="!isBedrockInstance(inspected)"
            type="button"
            v-shared-tooltip.top="() => 'Export'"
            class="oc-btn-secondary h-10 w-10 inline-flex items-center justify-center cursor-pointer"
            aria-label="Export"
            @click="jumpToInstanceRoute(inspected.path, '/base-setting?target=modpack')"
          >
            <v-icon size="17">share</v-icon>
          </button>
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { useService } from '@/composables'
import { useDateString, useDuration } from '@/composables/date'
import { useDialog } from '@/composables/dialog'
import { useInstanceContextMenuFunc } from '@/composables/instanceContextMenu'
import { kInstances } from '@/composables/instances'
import { AddInstanceDialogKey } from '@/composables/instanceTemplates'
import { kLaunchButton } from '@/composables/launchButton'
import {
  useInstanceCardBackgrounds,
} from '@/composables/instanceBackgroundPresets'
import {
  formatInstanceSubtitle,
  sortInstancesForHome,
  useOneClientLayout,
} from '@/composables/oneClientLayout'
import { vContextMenu } from '@/directives/contextMenu'
import { vSharedTooltip } from '@/directives/sharedTooltip'
import { getInstanceIcon } from '@/util/favicon'
import { injection } from '@/util/inject'
import { isBedrockInstance, isHorizonInstance, type Instance } from '@xmcl/instance'
import { BaseServiceKey } from '@xmcl/runtime-api'
import { useFrostClientUpdateState } from '@/composables/frostClientUpdate'
import HomeLaunchButtonStatus from './HomeLaunchButtonStatus.vue'

const { t } = useI18n()
const router = useRouter()
const { openHero, openWorkspace } = useOneClientLayout()
const { getCardBackgroundUrl } = useInstanceCardBackgrounds()
const { instances, selectedInstance } = injection(kInstances)
const {
  onClick: onLaunchClick,
  text: launchText,
  icon: launchIcon,
  leftIcon: launchLeftIcon,
  loading: launchLoading,
  installProgress,
} = injection(kLaunchButton)
const { show: showAddInstance } = useDialog(AddInstanceDialogKey)
const { openDirectory } = useService(BaseServiceKey)
const { getDateString } = useDateString()
const { formatDuration } = useDuration()
const getInstanceMenu = useInstanceContextMenuFunc()
const { pendingUpdate: pendingFrostClientUpdate, openPrompt: openFrostClientUpdatePrompt } = useFrostClientUpdateState()

type FilterKind = 'all' | 'horizon' | 'modded' | 'modpacks' | 'bedrock'
const filterTabs: Array<{ id: FilterKind; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'modded', label: 'Modded' },
  { id: 'modpacks', label: 'Modpacks' },
  { id: 'horizon', label: 'Horizon' },
  { id: 'bedrock', label: 'Bedrock' },
]

const activeFilter = ref<FilterKind>('all')
const searchQuery = ref('')
const sortMode = ref<'recent' | 'name' | 'version'>('recent')
const viewMode = ref<'grid' | 'list'>('grid')
const inspectedPath = ref('')

const filteredInstances = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const base = instances.value.filter((inst) => {
    if (activeFilter.value === 'horizon' && !isHorizonInstance(inst)) return false
    if (activeFilter.value === 'bedrock' && !isBedrockInstance(inst)) return false
    if (activeFilter.value === 'modpacks' && !inst.upstream) return false
    if (activeFilter.value === 'modded') {
      const r = inst.runtime
      if (!r.fabricLoader && !r.forge && !r.neoForged && !r.quiltLoader && !r.labyMod) return false
    }
    if (!q) return true
    const haystack = `${inst.name} ${inst.runtime.minecraft} ${formatInstanceSubtitle(inst)}`.toLowerCase()
    return haystack.includes(q)
  })

  if (sortMode.value === 'name') {
    return [...base].sort((a, b) => (a.name || '').localeCompare(b.name || ''))
  }
  if (sortMode.value === 'version') {
    return [...base].sort((a, b) => (b.runtime.minecraft || '').localeCompare(a.runtime.minecraft || '', undefined, { numeric: true }))
  }
  return sortInstancesForHome(base)
})

const inspected = computed(() => {
  const target = inspectedPath.value || selectedInstance.value
  return filteredInstances.value.find((i) => i.path === target) ?? filteredInstances.value[0]
})

function inspectInstance(path: string) {
  inspectedPath.value = path
  selectedInstance.value = path
}

async function activateAndPlay(path: string) {
  if (selectedInstance.value !== path) {
    selectedInstance.value = path
    await nextTick()
  }
  onLaunchClick()
}

function openWorkspaceFor(path: string) {
  selectedInstance.value = path
  openWorkspace()
}

async function jumpToInstanceRoute(path: string, routePath: string) {
  if (selectedInstance.value !== path) {
    selectedInstance.value = path
    await nextTick()
  }
  void router.push(routePath)
}

function resetFilters() {
  activeFilter.value = 'all'
  searchQuery.value = ''
}

function formatLoaderSummary(inst: Instance): string {
  const r = inst.runtime
  if (inst.edition === 'bedrock') return 'Bedrock'
  if (r.horizon) return `Horizon ${r.horizon}`
  const parts: string[] = []
  if (r.fabricLoader) parts.push(`Fabric ${r.fabricLoader}`)
  if (r.forge) parts.push(`Forge ${r.forge}`)
  if (r.neoForged) parts.push(`NeoForge ${r.neoForged}`)
  if (r.quiltLoader) parts.push(`Quilt ${r.quiltLoader}`)
  if (r.labyMod) parts.push(`LabyMod ${r.labyMod}`)
  if (r.optifine) parts.push(`OptiFine ${r.optifine}`)
  return parts.join(' · ') || 'Vanilla'
}

const gridScrollEl = ref<HTMLElement | null>(null)
let wheelUpCooldown = 0
function onGridWheel(e: WheelEvent) {
  if (e.deltaY >= -20) return
  if ((gridScrollEl.value?.scrollTop ?? 0) > 4) return
  const now = Date.now()
  if (now - wheelUpCooldown < 350) return
  wheelUpCooldown = now
  openHero()
}
</script>

<style scoped>
.oc-tab-pill {
  height: 32px;
  padding: 0 12px;
  border-radius: 8px;
  font-size: 13px;
  font-weight: 500;
  color: var(--oc-text-secondary);
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.oc-tab-pill:hover {
  color: var(--oc-text);
  background: var(--oc-ghost);
}

.oc-tab-pill.is-active {
  color: var(--oc-text);
  background: var(--oc-card);
  border-color: var(--oc-border);
}

.oc-search-box,
.oc-select-box {
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
  color: var(--oc-text);
}

.oc-select-box option {
  background: var(--oc-page-elevated);
  color: var(--oc-text);
}

.oc-clear-btn {
  border: 0;
  background: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.oc-version-card,
.oc-version-row {
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
  content-visibility: auto;
}

.oc-version-card {
  contain-intrinsic-size: auto 176px;
}

.oc-version-row {
  contain-intrinsic-size: auto 58px;
}

.oc-version-img {
  will-change: auto;
}

.oc-version-card__scrim {
  background: linear-gradient(
    0deg,
    rgba(8, 12, 18, 0.82) 0%,
    rgba(8, 12, 18, 0.30) 42%,
    rgba(8, 12, 18, 0) 72%
  );
}

.oc-version-card:hover,
.oc-version-row:hover {
  background: var(--oc-card);
  border-color: var(--oc-border-hover);
}

.oc-version-card.is-selected,
.oc-version-row.is-selected {
  border: 2px solid var(--oc-brand);
  background: var(--oc-card);
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.12), 0 12px 26px -8px color-mix(in srgb, var(--oc-brand), transparent 44%);
}

.oc-inspector-link {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 9px;
  font-size: 12px;
  font-weight: 500;
  color: var(--oc-text);
  background: var(--oc-card);
  border: 1px solid var(--oc-border);
  cursor: pointer;
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.oc-inspector-link:hover {
  border-color: var(--oc-border-hover);
  background: var(--oc-component);
}

.oc-segmented {
  display: inline-flex;
  padding: 2px;
  border-radius: 9px;
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
  gap: 2px;
}

.oc-segmented button {
  width: 30px;
  height: 28px;
  border-radius: 7px;
  border: 0;
  background: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--oc-text-secondary);
  cursor: pointer;
}

.oc-segmented button.is-active {
  background: var(--oc-card);
  color: var(--oc-text);
}
</style>
