<template>
  <div
    data-testid="horizon-mods-panel"
    class="horizon-mods-panel flex flex-col h-full min-h-0 overflow-hidden px-4 py-3 sm:px-5 sm:py-4 gap-3"
  >
    <!-- Header Bar -->
    <div class="horizon-header surface-panel flex-none shrink-0 rounded-2xl px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
      <div class="flex items-center gap-3 min-w-0">
        <img :src="BuiltinImages.horizon" width="36" height="36" class="rounded-xl shrink-0" alt="Horizon" />
        <div class="min-w-0">
          <div class="text-base sm:text-lg font-bold flex items-center gap-2 flex-wrap">
            <span class="truncate">{{ t('horizon.modRegistryTitle') }}</span>
            <span class="horizon-count-pill shrink-0">
              {{ t('horizon.modsInstalledCount', { count: enabledCount }) }}
            </span>
          </div>
          <div class="horizon-subtitle text-xs opacity-70 truncate">
            {{ t('horizon.engineSubtitle', { minecraft: targetMinecraft }) }}
          </div>
        </div>
      </div>

      <div class="flex items-center gap-2 shrink-0">
        <div class="horizon-segmented" role="tablist" :aria-label="t('horizon.modRegistryTitle')">
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'installed'"
            class="horizon-segmented__btn"
            :class="{ 'is-active': activeTab === 'installed' }"
            @click="activeTab = 'installed'"
          >
            {{ t('horizon.modsTabInstalled') }} ({{ installedMods.length }})
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'browse'"
            class="horizon-segmented__btn"
            :class="{ 'is-active': activeTab === 'browse' }"
            @click="activeTab = 'browse'"
          >
            {{ t('horizon.modsTabBrowse') }}
          </button>
        </div>
        <v-btn
          icon
          variant="text"
          size="small"
          :loading="loading"
          :aria-label="t('shared.refresh')"
          @click="refreshAll(true)"
        >
          <v-icon>refresh</v-icon>
        </v-btn>
      </div>
    </div>

    <!-- Installed Mods View -->
    <div v-if="activeTab === 'installed'" class="horizon-scroll-list flex-1 min-h-0 overflow-y-auto visible-scroll pr-1">
      <div
        v-if="installedMods.length === 0"
        class="surface-panel rounded-2xl flex flex-col items-center justify-center py-14 px-6 gap-3 text-center my-2"
      >
        <v-icon size="48" color="primary">extension</v-icon>
        <div class="text-sm font-medium opacity-85">{{ t('horizon.modsInstalledTitle') }}</div>
        <v-btn color="primary" variant="flat" rounded="pill" size="small" @click="activeTab = 'browse'">
          {{ t('horizon.modsTabBrowse') }}
        </v-btn>
      </div>

      <div v-else class="flex flex-col gap-2.5 pb-4">
        <div
          v-for="mod in installedMods"
          :key="mod.id"
          class="horizon-row surface-card-row shrink-0 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3"
        >
          <div class="flex items-center gap-3 min-w-0 flex-1">
            <v-switch
              :model-value="mod.enabled"
              color="primary"
              density="compact"
              hide-details
              class="shrink-0"
              @update:model-value="(val) => onToggleMod(mod, Boolean(val))"
            />
            <div class="min-w-0 flex-1">
              <div class="font-semibold text-sm flex items-center gap-1.5 min-w-0 flex-wrap">
                <span class="truncate">{{ mod.name || mod.id }}</span>
                <span
                  class="horizon-badge shrink-0"
                  :data-kind="mod.kind === 'native' ? 'native' : 'content'"
                >
                  {{ mod.kind === 'native' ? t('horizon.kindNativeBadge') : t('horizon.kindContentBadge') }}
                </span>
                <span
                  class="horizon-status-badge shrink-0"
                  :class="mod.enabled ? 'is-enabled' : 'is-disabled'"
                >
                  {{ mod.enabled ? t('horizon.modsEnabled') : t('horizon.modsDisabled') }}
                </span>
              </div>
              <div class="text-xs opacity-65 truncate mt-0.5">
                {{ mod.fileName }}<template v-if="mod.version"> · v{{ mod.version }}</template>
              </div>
            </div>
          </div>

          <v-btn
            icon
            variant="text"
            color="error"
            size="small"
            class="shrink-0"
            :aria-label="t('shared.remove')"
            @click="onUninstallMod(mod)"
          >
            <v-icon size="18">delete</v-icon>
          </v-btn>
        </div>
      </div>
    </div>

    <!-- Browse Horizon Registry View -->
    <div v-else class="horizon-browse-shell flex-1 min-h-0 overflow-hidden flex flex-col gap-2.5">
      <!-- Search, Sort, and Category Filter Strip -->
      <div class="flex-none shrink-0 flex flex-col gap-2">
        <div class="flex items-center gap-2.5 flex-wrap">
          <v-text-field
            v-model="searchQuery"
            :placeholder="t('horizon.modSearchPlaceholder')"
            prepend-inner-icon="search"
            variant="solo"
            flat
            density="compact"
            rounded="pill"
            clearable
            hide-details
            class="horizon-search-field flex-1 min-w-[200px]"
          />
          <div class="horizon-segmented horizon-segmented--compact shrink-0" role="group">
            <button
              type="button"
              class="horizon-segmented__btn"
              :class="{ 'is-active': sortBy === 'popular' }"
              @click="sortBy = 'popular'"
            >
              {{ t('horizon.sortPopular') }}
            </button>
            <button
              type="button"
              class="horizon-segmented__btn"
              :class="{ 'is-active': sortBy === 'name' }"
              @click="sortBy = 'name'"
            >
              {{ t('horizon.sortName') }}
            </button>
          </div>
        </div>

        <div class="horizon-filter-strip flex items-center gap-1.5 overflow-x-auto invisible-scroll py-0.5" role="tablist">
          <button
            v-for="opt in kindOptions"
            :key="opt.value"
            type="button"
            role="tab"
            :aria-selected="kindFilter === opt.value"
            class="horizon-filter-pill shrink-0"
            :class="{ 'is-active': kindFilter === opt.value }"
            @click="kindFilter = opt.value"
          >
            <span>{{ opt.label }}</span>
            <span class="horizon-filter-pill__count">{{ kindCounts[opt.value] }}</span>
          </button>
        </div>
      </div>

      <!-- Compact non-expanding notice for Native Rust source mods -->
      <div
        v-if="kindFilter === 'native-mod' || kindFilter === 'all'"
        class="horizon-notice flex-none shrink-0 rounded-xl px-3 py-1.5 flex items-center gap-2 text-xs"
      >
        <v-icon size="16" color="info" class="shrink-0">info</v-icon>
        <span class="truncate sm:whitespace-normal opacity-90">{{ t('horizon.nativeModNotice') }}</span>
      </div>

      <!-- Scrollable Registry List -->
      <div ref="browseListRef" class="horizon-scroll-list flex-1 min-h-0 overflow-y-auto visible-scroll pr-1">
        <div v-if="loading && !index" class="flex flex-col gap-2.5 pb-4">
          <div
            v-for="n in 6"
            :key="n"
            class="frost-skeleton-shimmer rounded-2xl h-[74px] shrink-0"
          />
        </div>

        <div
          v-else-if="filteredProjects.length === 0"
          class="surface-panel rounded-2xl text-center py-12 px-6 opacity-80 text-sm my-2"
        >
          {{ t('horizon.modNoMatches') }}
        </div>

        <div v-else class="flex flex-col gap-2.5 pb-4">
          <div class="flex items-center justify-between px-1 text-xs opacity-70">
            <span>
              {{ t('horizon.showingCount', { shown: visibleProjects.length, total: filteredProjects.length }) }}
            </span>
          </div>

          <div
            v-for="proj in visibleProjects"
            :key="proj.id"
            role="button"
            tabindex="0"
            class="horizon-row surface-card-row shrink-0 rounded-2xl px-3.5 py-3 flex items-center justify-between gap-3.5"
            @click="selectedProject = proj"
            @keydown.enter.prevent="selectedProject = proj"
            @keydown.space.prevent="selectedProject = proj"
          >
            <div class="flex items-center gap-3.5 min-w-0 flex-1">
              <div class="horizon-icon-box w-11 h-11 rounded-xl overflow-hidden shrink-0 flex items-center justify-center">
                <img
                  v-if="proj.icon"
                  v-fallback-img="BuiltinImages.horizon"
                  :src="proj.icon"
                  :alt="proj.name"
                  loading="lazy"
                  class="object-cover w-full h-full"
                />
                <v-icon v-else size="22">extension</v-icon>
              </div>

              <div class="min-w-0 flex-1 flex flex-col gap-0.5">
                <div class="flex items-center gap-1.5 min-w-0 flex-wrap">
                  <span class="font-semibold text-sm truncate max-w-full">{{ proj.name }}</span>
                  <span
                    class="horizon-badge shrink-0"
                    :data-kind="getHorizonKindBadgeMeta(proj.kind).key"
                  >
                    {{ kindBadgeLabel(proj.kind) }}
                  </span>
                  <span v-if="isInstalled(proj.id)" class="horizon-status-badge is-enabled shrink-0">
                    {{ t('horizon.installedBadge') }}
                  </span>
                  <span v-if="isProjectRevoked(proj)" class="horizon-status-badge is-revoked shrink-0">
                    {{ t('horizon.revokedBadge') }}
                  </span>
                </div>

                <div class="horizon-summary text-xs opacity-80 leading-snug">
                  {{ proj.summary }}
                </div>

                <div class="text-[11px] opacity-65 flex items-center gap-x-2.5 gap-y-0.5 min-w-0 flex-wrap mt-0.5">
                  <span class="truncate max-w-[260px]">
                    {{ t('horizon.modAuthor', { authors: (proj.authors ?? []).join(', ') }) }}
                  </span>
                  <template v-if="bestVersion(proj)">
                    <span class="shrink-0">v{{ bestVersion(proj)!.version }}</span>
                    <span class="shrink-0">{{ t('horizon.compatibleWith', { game: bestVersion(proj)!.game }) }}</span>
                    <span class="shrink-0">{{ getExpectedSize(bestVersion(proj)!.file.size) }}</span>
                  </template>
                  <span v-if="formatHorizonDownloads(proj.downloads)" class="shrink-0 inline-flex items-center gap-0.5">
                    <v-icon size="12">download</v-icon>
                    {{ formatHorizonDownloads(proj.downloads) }}
                  </span>
                </div>
              </div>
            </div>

            <v-btn
              color="primary"
              :variant="isInstalled(proj.id) ? 'tonal' : 'flat'"
              rounded="pill"
              size="small"
              class="shrink-0"
              :loading="installingId === proj.id"
              :disabled="!bestVersion(proj) || isProjectRevoked(proj)"
              @click.stop="onInstallProject(proj)"
            >
              <v-icon start size="16">{{ isInstalled(proj.id) ? 'refresh' : 'download' }}</v-icon>
              {{ isInstalled(proj.id) ? t('horizon.reinstallAction') : t('shared.install') }}
            </v-btn>
          </div>

          <div v-if="remainingCount > 0" class="flex items-center justify-center gap-2 pt-2">
            <v-btn
              variant="tonal"
              color="primary"
              rounded="pill"
              size="small"
              @click="displayLimit += PAGE_SIZE"
            >
              {{ t('horizon.loadMoreCount', { count: Math.min(PAGE_SIZE, remainingCount) }) }}
            </v-btn>
            <v-btn
              variant="text"
              rounded="pill"
              size="small"
              @click="displayLimit = filteredProjects.length"
            >
              {{ t('horizon.showAllCount', { count: remainingCount }) }}
            </v-btn>
          </div>
        </div>
      </div>
    </div>

    <!-- Project Detail Dialog -->
    <v-dialog v-model="detailOpen" max-width="620">
      <v-card v-if="selectedProject" rounded="xl" class="p-5 flex flex-col gap-4 max-h-[82vh]">
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="horizon-icon-box w-12 h-12 rounded-xl overflow-hidden shrink-0 flex items-center justify-center">
              <img
                v-if="selectedProject.icon"
                v-fallback-img="BuiltinImages.horizon"
                :src="selectedProject.icon"
                :alt="selectedProject.name"
                class="object-cover w-full h-full"
              />
              <v-icon v-else size="24">extension</v-icon>
            </div>
            <div class="min-w-0">
              <div class="text-lg font-bold flex items-center gap-2 flex-wrap">
                <span class="truncate">{{ selectedProject.name }}</span>
                <span
                  class="horizon-badge shrink-0"
                  :data-kind="getHorizonKindBadgeMeta(selectedProject.kind).key"
                >
                  {{ kindBadgeLabel(selectedProject.kind) }}
                </span>
              </div>
              <div class="text-xs opacity-70 truncate">
                {{ t('horizon.modAuthor', { authors: (selectedProject.authors ?? []).join(', ') }) }}
                <template v-if="selectedProject.license"> · {{ selectedProject.license }}</template>
                <template v-if="formatHorizonDownloads(selectedProject.downloads)">
                  · {{ formatHorizonDownloads(selectedProject.downloads) }} {{ t('shared.download') }}
                </template>
              </div>
            </div>
          </div>
          <v-btn icon variant="text" size="small" :aria-label="t('shared.close')" @click="selectedProject = undefined">
            <v-icon>close</v-icon>
          </v-btn>
        </div>

        <div class="flex-1 min-h-0 overflow-y-auto visible-scroll pr-1 flex flex-col gap-3">
          <div v-if="selectedBestVersion" class="surface-card-subsection rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap text-xs">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-semibold">v{{ selectedBestVersion.version }}</span>
              <span class="opacity-70">{{ t('horizon.compatibleWith', { game: selectedBestVersion.game }) }}</span>
              <span class="opacity-70">{{ getExpectedSize(selectedBestVersion.file.size) }}</span>
              <span v-if="selectedBestVersion.side" class="opacity-70">· {{ selectedBestVersion.side }}</span>
            </div>
            <div v-if="selectedBestVersion.published" class="opacity-65">{{ selectedBestVersion.published }}</div>
          </div>

          <div
            v-if="selectedDescriptionHtml"
            class="markdown-body text-sm leading-relaxed"
            v-html="selectedDescriptionHtml"
          />
          <p v-else class="text-sm opacity-85">{{ selectedProject.summary }}</p>

          <div v-if="(selectedProject.tags ?? []).length > 0" class="flex items-center gap-1.5 flex-wrap pt-1">
            <span
              v-for="tag in selectedProject.tags ?? []"
              :key="tag"
              class="horizon-tag-pill"
            >
              #{{ tag }}
            </span>
          </div>
        </div>

        <div class="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
          <div>
            <v-btn
              v-if="safeSourceUrl(selectedProject.source)"
              :href="safeSourceUrl(selectedProject.source)"
              target="_blank"
              rel="noopener noreferrer"
              variant="text"
              size="small"
              rounded="pill"
            >
              <v-icon start size="16">open_in_new</v-icon>
              {{ t('horizon.sourceLink') }}
            </v-btn>
          </div>
          <div class="flex items-center gap-2">
            <v-btn variant="text" size="small" rounded="pill" @click="selectedProject = undefined">
              {{ t('shared.close') }}
            </v-btn>
            <v-btn
              color="primary"
              variant="flat"
              size="small"
              rounded="pill"
              :loading="installingId === selectedProject.id"
              :disabled="!selectedBestVersion || isProjectRevoked(selectedProject)"
              @click="onInstallProject(selectedProject)"
            >
              <v-icon start size="16">{{ isInstalled(selectedProject.id) ? 'refresh' : 'download' }}</v-icon>
              {{ isInstalled(selectedProject.id) ? t('horizon.reinstallAction') : t('shared.install') }}
            </v-btn>
          </div>
        </div>
      </v-card>
    </v-dialog>
  </div>
</template>

<script lang="ts" setup>
import { useService } from '@/composables'
import { kInstance } from '@/composables/instance'
import { useMarkdown } from '@/composables/markdown'
import { useNotifier } from '@/composables/notifier'
import { BuiltinImages } from '@/constant'
import { vFallbackImg } from '@/directives/fallbackImage'
import { getErrorMessage } from '@/util/error'
import {
  HorizonKindFilter,
  HorizonSortMode,
  countHorizonProjectsByKind,
  filterAndSortHorizonProjects,
  formatHorizonDownloads,
  getHorizonKindBadgeMeta,
  isHorizonProjectRevoked,
  selectBestHorizonVersion,
} from '@/util/horizonRegistry'
import { injection } from '@/util/inject'
import { getExpectedSize } from '@/util/size'
import {
  HorizonInstalledMod,
  HorizonModIndex,
  HorizonModKind,
  HorizonRegistryProject,
  HorizonRegistryVersion,
  HorizonServiceKey,
} from '@xmcl/runtime-api'

const PAGE_SIZE = 60

const { t } = useI18n()
const { path, instance } = injection(kInstance)
const { notify } = useNotifier()
const { render: renderMarkdown } = useMarkdown()
const {
  getModIndex,
  getInstalledMods,
  installMod,
  setModEnabled,
  uninstallMod,
  on,
  removeListener,
} = useService(HorizonServiceKey)

const route = useRoute()
const activeTab = ref<'installed' | 'browse'>(route.query.source === 'remote' ? 'browse' : 'installed')
watch(() => route.query.source, (source) => {
  if (source === 'remote') {
    activeTab.value = 'browse'
  }
})

const searchQuery = ref('')
const kindFilter = ref<HorizonKindFilter>('mod')
const sortBy = ref<HorizonSortMode>('popular')
const displayLimit = ref(PAGE_SIZE)
const loading = ref(false)
const installingId = ref('')
const index = ref<HorizonModIndex | undefined>()
const installedMods = ref<HorizonInstalledMod[]>([])
const selectedProject = ref<HorizonRegistryProject | undefined>()
const browseListRef = ref<HTMLElement | null>(null)

const detailOpen = computed({
  get: () => selectedProject.value !== undefined,
  set: (val: boolean) => {
    if (!val) selectedProject.value = undefined
  },
})

const targetMinecraft = computed(() => instance.value.runtime.minecraft || '26.4.1')
const enabledCount = computed(() => installedMods.value.filter((m) => m.enabled).length)

const kindOptions = computed<Array<{ value: HorizonKindFilter; label: string }>>(() => [
  { value: 'mod', label: t('horizon.modKindContent') },
  { value: 'native-mod', label: t('horizon.modKindNative') },
  { value: 'shader', label: t('horizon.kindShaders') },
  { value: 'resourcepack', label: t('horizon.kindResourcePacks') },
  { value: 'datapack', label: t('horizon.kindDataPacks') },
  { value: 'all', label: t('modrinth.environments.all') },
])

const kindCounts = computed(() => countHorizonProjectsByKind(index.value?.projects ?? []))

const filteredProjects = computed(() => {
  if (!index.value) return []
  return filterAndSortHorizonProjects(index.value.projects, {
    kind: kindFilter.value,
    query: searchQuery.value,
    sort: sortBy.value,
  })
})

const visibleProjects = computed(() => filteredProjects.value.slice(0, displayLimit.value))
const remainingCount = computed(() => Math.max(0, filteredProjects.value.length - visibleProjects.value.length))

watch([kindFilter, searchQuery, sortBy], () => {
  displayLimit.value = PAGE_SIZE
  if (browseListRef.value) {
    browseListRef.value.scrollTop = 0
  }
})

const selectedBestVersion = computed(() =>
  selectedProject.value ? bestVersion(selectedProject.value) : undefined,
)

const selectedDescriptionHtml = computed(() => {
  const source = selectedProject.value?.description?.trim() || selectedProject.value?.summary?.trim() || ''
  return source ? renderMarkdown(source) : ''
})

function kindBadgeLabel(kind: HorizonModKind): string {
  const key = getHorizonKindBadgeMeta(kind).key
  switch (key) {
    case 'content': return t('horizon.kindContentBadge')
    case 'native': return t('horizon.kindNativeBadge')
    case 'shader': return t('horizon.kindShaderBadge')
    case 'resourcepack': return t('horizon.kindResourcePackBadge')
    case 'datapack': return t('horizon.kindDataPackBadge')
  }
}

function safeSourceUrl(url: string | undefined): string | undefined {
  if (!url) return undefined
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : undefined
  } catch {
    return undefined
  }
}

function bestVersion(project: HorizonRegistryProject): HorizonRegistryVersion | undefined {
  return selectBestHorizonVersion(project, targetMinecraft.value)
}

function isInstalled(projectId: string): boolean {
  return installedMods.value.some((m) => m.id === projectId)
}

function isProjectRevoked(project: HorizonRegistryProject): boolean {
  return isHorizonProjectRevoked(project, index.value, targetMinecraft.value)
}

async function refreshAll(force = false) {
  if (!path.value) return
  loading.value = true
  try {
    const [mods, idx] = await Promise.all([
      getInstalledMods(path.value).catch(() => [] as HorizonInstalledMod[]),
      getModIndex(force).catch(() => index.value),
    ])
    installedMods.value = mods
    index.value = idx
  } finally {
    loading.value = false
  }
}

async function onInstallProject(project: HorizonRegistryProject) {
  const ver = bestVersion(project)
  if (!ver || !path.value) return
  installingId.value = project.id
  try {
    await installMod(path.value, project, ver)
    await refreshAll(false)
  } catch (e) {
    notify({ level: 'error', title: t('horizon.installFailed'), body: getErrorMessage(e) })
  } finally {
    installingId.value = ''
  }
}

async function onToggleMod(mod: HorizonInstalledMod, enabled: boolean) {
  if (!path.value) return
  try {
    await setModEnabled(path.value, mod.id, enabled)
    await refreshAll(false)
  } catch (e) {
    notify({ level: 'error', title: t('horizon.installFailed'), body: getErrorMessage(e) })
  }
}

async function onUninstallMod(mod: HorizonInstalledMod) {
  if (!path.value) return
  try {
    await uninstallMod(path.value, mod.id)
    await refreshAll(false)
  } catch (e) {
    notify({ level: 'error', title: t('horizon.installFailed'), body: getErrorMessage(e) })
  }
}

const onModsChanged = ({ instancePath }: { instancePath: string }) => {
  if (instancePath === path.value) {
    getInstalledMods(path.value).then((mods) => {
      installedMods.value = mods
    }).catch(() => {})
  }
}

watch(path, () => {
  refreshAll(false)
}, { immediate: true })

onMounted(() => {
  on('horizon-mods-changed', onModsChanged)
})

onBeforeUnmount(() => {
  removeListener('horizon-mods-changed', onModsChanged)
})
</script>

<style scoped>
.horizon-count-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 10px;
  border-radius: 9999px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.4;
  background: rgba(2, 132, 199, 0.14);
  color: #0369a1;
  border: 1px solid rgba(2, 132, 199, 0.28);
}

:global(.dark) .horizon-count-pill {
  background: rgba(56, 189, 248, 0.16);
  color: #7dd3fc;
  border-color: rgba(56, 189, 248, 0.34);
}

.horizon-segmented {
  display: inline-flex;
  align-items: center;
  padding: 3px;
  gap: 2px;
  border-radius: 9999px;
  background: var(--card-row-bg);
  border: var(--card-row-border);
  -webkit-backdrop-filter: blur(16px) saturate(180%);
  backdrop-filter: blur(16px) saturate(180%);
}

.horizon-segmented__btn {
  border: none;
  border-radius: 9999px;
  padding: 5px 12px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.3;
  color: inherit;
  opacity: 0.78;
  transition: background-color 0.16s ease, color 0.16s ease, opacity 0.16s ease, box-shadow 0.16s ease;
  white-space: nowrap;
}

.horizon-segmented--compact .horizon-segmented__btn {
  padding: 5px 10px;
}

.horizon-segmented__btn:hover {
  opacity: 1;
  background: rgba(var(--v-theme-on-surface), 0.08);
}

.horizon-segmented__btn.is-active {
  opacity: 1;
  background: rgb(var(--v-theme-primary));
  color: #ffffff;
  box-shadow: 0 2px 10px -2px rgba(var(--v-theme-primary), 0.55);
}

.horizon-search-field :deep(.v-field) {
  background: var(--card-row-bg) !important;
  border: var(--card-row-border);
  -webkit-backdrop-filter: blur(16px) saturate(180%);
  backdrop-filter: blur(16px) saturate(180%);
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}

.horizon-search-field :deep(.v-field--focused) {
  border: var(--card-row-border-hover);
}

.horizon-filter-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 11px;
  border-radius: 9999px;
  font-size: 12px;
  font-weight: 500;
  line-height: 1.3;
  background: var(--card-row-bg);
  border: var(--card-row-border);
  color: inherit;
  opacity: 0.85;
  -webkit-backdrop-filter: blur(14px) saturate(180%);
  backdrop-filter: blur(14px) saturate(180%);
  transition: border-color 0.16s ease, background-color 0.16s ease, color 0.16s ease, opacity 0.16s ease;
}

.horizon-filter-pill:hover {
  opacity: 1;
  border: var(--card-row-border-hover);
}

.horizon-filter-pill.is-active {
  opacity: 1;
  background: rgb(var(--v-theme-primary));
  border-color: rgb(var(--v-theme-primary));
  color: #ffffff;
  font-weight: 600;
  box-shadow: 0 4px 14px -4px rgba(var(--v-theme-primary), 0.55);
}

.horizon-filter-pill__count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 1px 6px;
  border-radius: 9999px;
  font-size: 10px;
  font-weight: 600;
  background: rgba(var(--v-theme-on-surface), 0.1);
}

.horizon-filter-pill.is-active .horizon-filter-pill__count {
  background: rgba(255, 255, 255, 0.24);
  color: #ffffff;
}

.horizon-notice {
  background: rgba(2, 132, 199, 0.12);
  border: 1px solid rgba(2, 132, 199, 0.26);
  -webkit-backdrop-filter: blur(14px) saturate(160%);
  backdrop-filter: blur(14px) saturate(160%);
}

:global(.dark) .horizon-notice {
  background: rgba(14, 165, 233, 0.14);
  border-color: rgba(56, 189, 248, 0.28);
}

.horizon-icon-box {
  background: rgba(15, 23, 42, 0.08);
  border: 1px solid rgba(15, 23, 42, 0.1);
}

:global(.dark) .horizon-icon-box {
  background: rgba(15, 23, 42, 0.45);
  border-color: rgba(255, 255, 255, 0.12);
}

.horizon-summary {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.horizon-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: 9999px;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.45;
  border: 1px solid transparent;
}

.horizon-badge[data-kind='content'] {
  background: rgba(6, 182, 212, 0.16);
  color: #0e7490;
  border-color: rgba(6, 182, 212, 0.3);
}
:global(.dark) .horizon-badge[data-kind='content'] {
  color: #67e8f9;
}

.horizon-badge[data-kind='native'] {
  background: rgba(245, 158, 11, 0.16);
  color: #b45309;
  border-color: rgba(245, 158, 11, 0.32);
}
:global(.dark) .horizon-badge[data-kind='native'] {
  color: #fcd34d;
}

.horizon-badge[data-kind='shader'] {
  background: rgba(139, 92, 246, 0.16);
  color: #6d28d9;
  border-color: rgba(139, 92, 246, 0.32);
}
:global(.dark) .horizon-badge[data-kind='shader'] {
  color: #c4b5fd;
}

.horizon-badge[data-kind='resourcepack'] {
  background: rgba(20, 184, 166, 0.16);
  color: #0f766e;
  border-color: rgba(20, 184, 166, 0.32);
}
:global(.dark) .horizon-badge[data-kind='resourcepack'] {
  color: #5eead4;
}

.horizon-badge[data-kind='datapack'] {
  background: rgba(59, 130, 246, 0.16);
  color: #1d4ed8;
  border-color: rgba(59, 130, 246, 0.32);
}
:global(.dark) .horizon-badge[data-kind='datapack'] {
  color: #93c5fd;
}

.horizon-status-badge {
  display: inline-flex;
  align-items: center;
  padding: 1px 8px;
  border-radius: 9999px;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.45;
}

.horizon-status-badge.is-enabled {
  background: rgba(16, 185, 129, 0.18);
  color: #047857;
  border: 1px solid rgba(16, 185, 129, 0.34);
}
:global(.dark) .horizon-status-badge.is-enabled {
  color: #6ee7b7;
}

.horizon-status-badge.is-disabled {
  background: rgba(var(--v-theme-on-surface), 0.08);
  color: inherit;
  opacity: 0.72;
}

.horizon-status-badge.is-revoked {
  background: rgba(239, 68, 68, 0.18);
  color: #b91c1c;
  border: 1px solid rgba(239, 68, 68, 0.34);
}
:global(.dark) .horizon-status-badge.is-revoked {
  color: #fca5a5;
}

.horizon-tag-pill {
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 9999px;
  font-size: 11px;
  background: rgba(var(--v-theme-on-surface), 0.08);
  opacity: 0.85;
}

@media (max-height: 520px) {
  .horizon-mods-panel {
    height: auto;
    min-height: 100%;
    overflow: visible;
    padding: 8px 12px;
    gap: 8px;
  }
  .horizon-header {
    padding: 6px 12px;
    gap: 8px;
  }
  .horizon-subtitle {
    display: none;
  }
  .horizon-browse-shell,
  .horizon-scroll-list {
    overflow: visible;
    flex: none;
  }
}
</style>
