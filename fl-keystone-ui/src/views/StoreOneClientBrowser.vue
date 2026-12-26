<template>
  <div class="oc-browser-page h-full w-full flex flex-col overflow-hidden select-none">
    <!-- Top sticky header: Title + Provider segmented + Instance target + Search -->
    <header class="oc-browser-header flex-shrink-0 px-6 lg:px-8 pt-5 pb-0">
      <div class="max-w-[1440px] mx-auto flex flex-col gap-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <h1 class="text-[28px] leading-tight font-bold tracking-tight text-[var(--oc-text)] m-0">
              Browse {{ activeTypeMeta.label }}
            </h1>

            <!-- Target Instance Selector (OneClient Cluster Selector style) -->
            <div v-if="instances.length > 0" class="oc-target-wrap">
              <span class="text-[11px] font-medium text-[var(--oc-text-secondary)] hidden sm:inline">Target:</span>
              <select
                v-model="selectedInstanceModel"
                aria-label="Target instance"
                class="oc-select-compact"
              >
                <option
                  v-for="inst in instances"
                  :key="inst.path"
                  :value="inst.path"
                >
                  {{ inst.name }} ({{ inst.runtime.minecraft || '?' }})
                </option>
              </select>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2.5 ml-auto">
            <!-- Provider Segmented Control -->
            <div class="oc-segmented" role="group" aria-label="Content provider">
              <button
                v-for="prov in providerOptions"
                :key="prov.id"
                type="button"
                class="oc-seg-btn"
                :class="{ 'is-active': activeProvider === prov.id }"
                @click="setProvider(prov.id)"
              >
                <component :is="prov.icon" v-if="prov.icon" class="w-3.5 h-3.5 fill-current" />
                <span>{{ prov.label }}</span>
              </button>
            </div>

            <!-- Search Input (keeps data-testid="store-search" directly on <input> for E2E compatibility) -->
            <div class="oc-search-box w-[240px] sm:w-[270px]">
              <v-icon size="16" class="text-[var(--oc-text-secondary)] flex-shrink-0">search</v-icon>
              <input
                ref="searchInputRef"
                v-model="keywordModel"
                data-testid="store-search"
                type="text"
                :placeholder="`Search ${activeTypeMeta.label.toLowerCase()}...`"
                class="oc-search-input"
                @keydown.enter.prevent="page = 1"
              >
              <button
                v-if="keywordModel"
                type="button"
                aria-label="Clear search"
                class="text-[var(--oc-text-secondary)] hover:text-[var(--oc-text)] flex items-center"
                @click="onClearSearch"
              >
                <v-icon size="15">close</v-icon>
              </button>
            </div>
          </div>
        </div>

        <!-- Content Type Underline Tab Strip (OneClient TypePicker) -->
        <div class="oc-type-tabs" role="tablist" aria-label="Content type">
          <button
            v-for="tab in STORE_CONTENT_TYPES"
            :key="tab.id"
            type="button"
            role="tab"
            :aria-selected="projectType === tab.id"
            class="oc-type-tab"
            :class="{ 'is-active': projectType === tab.id }"
            @click="selectProjectType(tab.id)"
          >
            <span>{{ tab.label }}</span>
          </button>
        </div>
      </div>
    </header>

    <!-- Main 2-column body: Left Categories Sidebar (196px) + Right Results -->
    <div class="flex-1 min-h-0 overflow-hidden px-6 lg:px-8 pt-5 pb-4">
      <div class="max-w-[1440px] h-full mx-auto flex gap-6">
        <!-- Left Categories Sidebar (mirrors OneLauncher browser/index/sidebar.rs) -->
        <aside
          id="store-filters"
          class="hidden md:flex flex-col w-[196px] flex-shrink-0 h-full overflow-y-auto oc-scroll pr-1"
        >
          <div class="oc-cat-heading">
            CATEGORIES
          </div>
          <div class="flex flex-col gap-0.5 pb-6">
            <button
              type="button"
              class="oc-cat-row"
              :class="{ 'is-active': selectedCategoryCount === 0 }"
              @click="clearCategories"
            >
              <v-icon size="15" class="flex-shrink-0">apps</v-icon>
              <span class="truncate">All {{ activeTypeMeta.label }}</span>
            </button>
            <button
              v-for="cat in sidebarCategories"
              :key="cat.key"
              type="button"
              class="oc-cat-row"
              :class="{ 'is-active': isCategorySelected(cat) }"
              @click="toggleCategory(cat)"
            >
              <span
                v-if="cat.iconHTML"
                class="w-3.5 h-3.5 flex-shrink-0 inline-flex items-center justify-center [&>svg]:w-full [&>svg]:h-full [&>svg]:fill-current"
                v-html="cat.iconHTML"
              />
              <img
                v-else-if="cat.iconUrl"
                :src="cat.iconUrl"
                alt=""
                class="w-3.5 h-3.5 rounded flex-shrink-0 object-contain"
              >
              <v-icon v-else size="14" class="flex-shrink-0">label</v-icon>
              <span class="truncate">{{ cat.text }}</span>
            </button>
          </div>
        </aside>

        <!-- Right Content Column -->
        <main id="store-content" class="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
          <!-- Toolbar: Results Summary + Active Chips + MC Version + Loader + Sort + Grid/List -->
          <div class="flex flex-wrap items-center justify-between gap-2.5 pb-3.5 flex-shrink-0">
            <div class="flex flex-wrap items-center gap-2 min-w-0">
              <span class="text-xs font-medium text-[var(--oc-text-secondary)] whitespace-nowrap">
                {{ resultsSummary }}
              </span>

              <div v-if="hasFilters" class="flex flex-wrap items-center gap-1.5">
                <button
                  v-for="chip in activeFilterChips"
                  :key="chip.key"
                  type="button"
                  class="oc-filter-chip"
                  @click="removeFilterChip(chip)"
                >
                  <span>{{ chip.label }}</span>
                  <v-icon size="12">close</v-icon>
                </button>
                <button
                  type="button"
                  class="text-[11px] font-medium text-[var(--oc-text-secondary)] hover:text-[var(--oc-text)] underline ml-1"
                  @click="clearAllFilters"
                >
                  Reset
                </button>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-2 ml-auto">
              <!-- MC Version -->
              <select
                v-model="gameVersionModel"
                aria-label="Minecraft version"
                class="oc-select-compact"
              >
                <option value="">All Versions</option>
                <option
                  v-for="gv in gameVersionOptions"
                  :key="gv"
                  :value="gv"
                >
                  MC {{ gv }}
                </option>
              </select>

              <!-- Loader (Modpacks + Mods) -->
              <select
                v-if="projectType === 'modpack' || projectType === 'mod'"
                v-model="selectedLoaderModel"
                aria-label="Mod loader"
                class="oc-select-compact"
              >
                <option value="">All Loaders</option>
                <option
                  v-for="ldr in loaderOptions"
                  :key="ldr"
                  :value="ldr"
                >
                  {{ formatLoaderName(ldr) }}
                </option>
              </select>

              <!-- Sort -->
              <select
                v-model="sortModel"
                aria-label="Sort by"
                class="oc-select-compact"
              >
                <option
                  v-for="opt in sortOptions"
                  :key="opt.value"
                  :value="opt.value"
                >
                  {{ opt.text }}
                </option>
              </select>

              <!-- Grid / List View Switcher -->
              <div class="oc-segmented is-compact" role="group" aria-label="View mode">
                <button
                  type="button"
                  class="oc-seg-btn is-icon"
                  :class="{ 'is-active': viewMode === 'grid' }"
                  aria-label="Grid view"
                  @click="viewMode = 'grid'"
                >
                  <v-icon size="15">grid_view</v-icon>
                </button>
                <button
                  type="button"
                  class="oc-seg-btn is-icon"
                  :class="{ 'is-active': viewMode === 'list' }"
                  aria-label="List view"
                  @click="viewMode = 'list'"
                >
                  <v-icon size="15">view_list</v-icon>
                </button>
              </div>
            </div>
          </div>

          <!-- Scrollable Results Area -->
          <div ref="scrollAreaRef" class="flex-1 min-h-0 overflow-y-auto oc-scroll pr-1 pb-6">
            <!-- Initial Skeleton Loading -->
            <div
              v-if="isSearching && items.length === 0"
              :class="viewMode === 'grid' ? 'oc-pkg-grid' : 'flex flex-col gap-2.5'"
              aria-busy="true"
            >
              <div
                v-for="n in 12"
                :key="`skel-${n}`"
                class="oc-skeleton-card"
                :class="viewMode === 'list' ? 'h-[78px]' : 'h-[226px]'"
              />
            </div>

            <!-- Error banner if active Modrinth provider fails and no results -->
            <div
              v-else-if="visibleSearchError && items.length === 0"
              class="oc-empty-state"
            >
              <v-icon size="42" class="text-[var(--oc-text-secondary)] opacity-60">cloud_off</v-icon>
              <div class="text-sm font-semibold text-[var(--oc-text)] mt-2">
                Could not load {{ activeTypeMeta.label.toLowerCase() }}
              </div>
              <div class="text-xs text-[var(--oc-text-secondary)] mt-1 max-w-md text-center">
                {{ String(visibleSearchError?.message || visibleSearchError) }}
              </div>
              <button
                type="button"
                class="oc-btn-secondary h-8 px-4 text-xs mt-3"
                @click="page = 1"
              >
                Retry
              </button>
            </div>

            <!-- Empty state -->
            <div
              v-else-if="items.length === 0"
              class="oc-empty-state"
            >
              <v-icon size="44" class="text-[var(--oc-text-secondary)] opacity-55">search_off</v-icon>
              <div class="text-sm font-semibold text-[var(--oc-text)] mt-2">
                No {{ activeTypeMeta.label.toLowerCase() }} match your filters
              </div>
              <div class="text-xs text-[var(--oc-text-secondary)] mt-1">
                Try clearing filters or switching providers.
              </div>
              <button
                v-if="hasFilters"
                type="button"
                class="oc-btn-secondary h-8 px-4 text-xs mt-3"
                @click="clearAllFilters"
              >
                Clear filters
              </button>
            </div>

            <!-- Grid View (OneClient 226px PackageCard) -->
            <div
              v-else-if="viewMode === 'grid'"
              v-roving-tabindex
              class="oc-pkg-grid"
            >
              <div
                v-for="item in items"
                :key="`${item.type}:${item.id}`"
                data-testid="store-project-card"
                role="button"
                tabindex="0"
                class="oc-pkg-card group"
                @click="openProject(item)"
                @keydown.enter.prevent="openProject(item)"
              >
                <!-- 74px Banner -->
                <div class="oc-pkg-card__banner">
                  <img
                    v-if="item.gallery?.[0]"
                    :src="item.gallery[0]"
                    alt=""
                    loading="lazy"
                    decoding="async"
                    class="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                  >
                  <div v-else class="oc-pkg-card__banner-fallback" />
                </div>

                <!-- Card Body -->
                <div class="oc-pkg-card__body">
                  <!-- Overhanging 46px Icon -->
                  <div class="oc-pkg-card__icon">
                    <img
                      v-if="item.iconUrl"
                      :src="item.iconUrl"
                      :alt="item.localizedTitle || item.title"
                      loading="lazy"
                      decoding="async"
                      class="w-full h-full object-cover rounded-[8px]"
                    >
                    <v-icon v-else size="22" class="text-[var(--oc-text-secondary)]">extension</v-icon>
                  </div>

                  <div class="pt-5 flex flex-col flex-1 min-h-0">
                    <div class="flex items-center justify-between gap-1.5">
                      <h3 class="text-[14px] font-semibold text-[var(--oc-text)] truncate m-0">
                        {{ item.localizedTitle || item.title }}
                      </h3>
                      <component
                        :is="providerIconFor(item.type)"
                        class="w-3.5 h-3.5 flex-shrink-0 text-[var(--oc-text-secondary)] fill-current opacity-80"
                      />
                    </div>

                    <div class="text-[11px] text-[var(--oc-text-secondary)] truncate mt-0.5">
                      by {{ item.author || 'Unknown' }} · {{ item.downloadCount }}
                    </div>

                    <p class="text-[12px] leading-[1.4] text-[var(--oc-text-secondary)] line-clamp-2 mt-1.5 mb-0">
                      {{ item.localizedDescription || item.description }}
                    </p>

                    <div class="mt-auto pt-2 flex items-center justify-between gap-2">
                      <span class="text-[11px] text-[var(--oc-text-secondary)] truncate">
                        {{ item.version || item.updatedAt }}
                      </span>
                      <button
                        v-if="item.type !== 'ftb'"
                        type="button"
                        class="oc-install-mini"
                        :disabled="installingKey === `${item.type}:${item.id}`"
                        @click.stop="onQuickInstall(item)"
                      >
                        <v-progress-circular
                          v-if="installingKey === `${item.type}:${item.id}`"
                          indeterminate
                          size="12"
                          width="2"
                        />
                        <v-icon v-else size="13">add</v-icon>
                        <span>Install</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- List View (OneClient 78px ListRow) -->
            <div v-else class="flex flex-col gap-2">
              <div
                v-for="item in items"
                :key="`${item.type}:${item.id}`"
                data-testid="store-project-card"
                role="button"
                tabindex="0"
                class="oc-list-row"
                @click="openProject(item)"
                @keydown.enter.prevent="openProject(item)"
              >
                <div class="oc-list-row__icon">
                  <img
                    v-if="item.iconUrl"
                    :src="item.iconUrl"
                    :alt="item.localizedTitle || item.title"
                    loading="lazy"
                    decoding="async"
                    class="w-full h-full object-cover rounded-[8px]"
                  >
                  <v-icon v-else size="22" class="text-[var(--oc-text-secondary)]">extension</v-icon>
                </div>

                <div class="flex-1 min-w-0">
                  <div class="flex items-center gap-2">
                    <span class="text-sm font-semibold text-[var(--oc-text)] truncate">
                      {{ item.localizedTitle || item.title }}
                    </span>
                    <component
                      :is="providerIconFor(item.type)"
                      class="w-3.5 h-3.5 flex-shrink-0 text-[var(--oc-text-secondary)] fill-current opacity-80"
                    />
                  </div>
                  <div class="text-xs text-[var(--oc-text-secondary)] line-clamp-1 mt-0.5">
                    {{ item.localizedDescription || item.description }}
                  </div>
                </div>

                <div class="hidden sm:flex flex-col items-end flex-shrink-0 text-right mr-2">
                  <span class="text-xs font-medium text-[var(--oc-text)]">{{ item.downloadCount }}</span>
                  <span class="text-[11px] text-[var(--oc-text-secondary)]">by {{ item.author || 'Unknown' }}</span>
                </div>

                <button
                  v-if="item.type !== 'ftb'"
                  type="button"
                  class="oc-install-mini flex-shrink-0"
                  :disabled="installingKey === `${item.type}:${item.id}`"
                  @click.stop="onQuickInstall(item)"
                >
                  <v-progress-circular
                    v-if="installingKey === `${item.type}:${item.id}`"
                    indeterminate
                    size="12"
                    width="2"
                  />
                  <v-icon v-else size="13">add</v-icon>
                  <span>Install</span>
                </button>
              </div>
            </div>

            <!-- Pagination Footer -->
            <div
              v-if="pageCount > 1"
              class="flex items-center justify-center gap-2 pt-6 pb-2"
            >
              <button
                type="button"
                class="oc-page-btn"
                :disabled="page <= 1 || isSearching"
                @click="goPage(page - 1)"
              >
                <v-icon size="16">chevron_left</v-icon>
              </button>
              <button
                v-for="p in visiblePages"
                :key="p"
                type="button"
                class="oc-page-btn"
                :class="{ 'is-active': p === page }"
                :disabled="isSearching"
                @click="goPage(p)"
              >
                {{ p }}
              </button>
              <button
                type="button"
                class="oc-page-btn"
                :disabled="page >= pageCount || isSearching"
                @click="goPage(page + 1)"
              >
                <v-icon size="16">chevron_right</v-icon>
              </button>
            </div>
          </div>
        </main>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import CurseforgeIcon from '@/components/CurseforgeIcon.vue'
import FTBIcon from '@/components/FTBIcon.vue'
import ModrinthIcon from '@/components/ModrinthIcon.vue'
import type { ExploreProjectModern } from '@/components/StoreExploreCardModern.vue'
import { CurseforgeBuiltinClassId, kCurseforgeCategories, useCurseforgeCategoryI18n } from '@/composables/curseforge'
import { useGamepadInnerNav } from '@/composables/gamepad'
import { normalizeMarketSort } from '@/composables/marketSort'
import { kModrinthTags } from '@/composables/modrinth'
import { resolveStoreProjectType, STORE_CONTENT_TYPES, useOneClientStoreInstall } from '@/composables/useOneClientStoreInstall'
import { useQuery, useQueryNumber, useQueryStringArray } from '@/composables/query'
import { useSortByItems } from '@/composables/sortBy'
import { useTextFieldBehavior } from '@/composables/textfieldBehavior'
import { useSearchedItems, type StoreProjectType } from '@/composables/useSearchedItems'
import { vRovingTabindex } from '@/directives/rovingTabindex'
import { injection } from '@/util/inject'
import { useFocus } from '@vueuse/core'

const { t } = useI18n()
const { push, replace } = useRouter()
const route = useRoute()

function resetPage(q: Record<string, string | (string | null)[] | null | undefined>) {
  q.page = '1'
  delete q.sortOrder
}

const rawTypeQuery = useQuery('type', resetPage)
const projectType = computed<StoreProjectType>(() => resolveStoreProjectType(rawTypeQuery.value))

const query = useQuery('query', resetPage)
const keywordModel = ref(query)
const gameVersion = useQuery('gameVersion', resetPage)
const modLoaders = useQueryStringArray('modLoaders', resetPage)
const sortQuery = useQuery('sort', resetPage)
const sort = computed({
  get: () => normalizeMarketSort(sortQuery.value || (query.value ? 'relevance' : 'downloads')),
  set: (value: string) => { sortQuery.value = value },
})
const page = useQueryNumber('page', 1)
const omitSources = useQueryStringArray('omitSources', resetPage)
const modrinthCategories = useQueryStringArray('modrinthCategories', resetPage)
const curseforgeCategory = useQueryNumber('curseforgeCategory', undefined as number | undefined, resetPage)

const viewMode = ref<'grid' | 'list'>('grid')
const scrollAreaRef = ref<HTMLElement | null>(null)
const searchInputRef = ref<HTMLElement | null>(null)
const { focused } = useFocus(searchInputRef)
useTextFieldBehavior(searchInputRef, focused)

const tCategory = useCurseforgeCategoryI18n()
const {
  items,
  isSearching,
  searchError,
  pageCount,
  totalHits,
  sources,
} = useSearchedItems({
  query,
  gameVersion,
  modLoaders,
  sort,
  page,
  omitSources,
  modrinthCategories,
  curseforgeCategory,
  pageSize: 24,
  tCategory,
  projectType,
})

const { instances, selectedInstance, installLatestResource } = useOneClientStoreInstall()
const selectedInstanceModel = computed({
  get: () => selectedInstance.value || instances.value[0]?.path || '',
  set: (path: string) => { selectedInstance.value = path },
})

const { categories: rawModrinthCats, modLoaders: rawModrinthLoaders, gameVersions: rawGameVersions } = injection(kModrinthTags)
const { categories: rawCurseforgeCats } = injection(kCurseforgeCategories)

const activeTypeMeta = computed(() =>
  STORE_CONTENT_TYPES.find(item => item.id === projectType.value) || STORE_CONTENT_TYPES[0],
)

// Provider switching (Modrinth, CurseForge, FTB for modpacks, or All)
type ProviderId = 'all' | 'modrinth' | 'curseforge' | 'ftb'
const providerOptions = computed(() => {
  const base: Array<{ id: ProviderId; label: string; icon?: any }> = [
    { id: 'all', label: 'All' },
    { id: 'modrinth', label: 'Modrinth', icon: ModrinthIcon },
    { id: 'curseforge', label: 'CurseForge', icon: CurseforgeIcon },
  ]
  if (projectType.value === 'modpack') {
    base.push({ id: 'ftb', label: 'FTB', icon: FTBIcon })
  }
  return base
})

const activeProvider = computed<ProviderId>(() => {
  if (sources.value.length === 1) return sources.value[0] as ProviderId
  return 'all'
})

function setProvider(id: ProviderId) {
  if (id === 'all') {
    omitSources.value = []
    return
  }
  const allIds = ['modrinth', 'curseforge', 'ftb']
  omitSources.value = allIds.filter(s => s !== id)
  if (id === 'modrinth' && curseforgeCategory.value !== undefined) {
    curseforgeCategory.value = undefined
  } else if (id === 'curseforge' && modrinthCategories.value.length > 0) {
    modrinthCategories.value = []
  } else if (id === 'ftb') {
    curseforgeCategory.value = undefined
    modrinthCategories.value = []
  }
}

function selectProjectType(nextType: StoreProjectType) {
  if (nextType === projectType.value) return
  replace({
    query: {
      ...route.query,
      type: nextType === 'modpack' ? undefined : nextType,
      modrinthCategories: undefined,
      curseforgeCategory: undefined,
      modLoaders: undefined,
      omitSources: nextType !== 'modpack' && activeProvider.value === 'ftb' ? undefined : route.query.omitSources,
      page: '1',
    },
  })
}

const curseforgeClassId = computed(() => {
  switch (projectType.value) {
    case 'mod': return CurseforgeBuiltinClassId.mod
    case 'resourcepack': return CurseforgeBuiltinClassId.resourcePack
    case 'shader': return CurseforgeBuiltinClassId.shaderPack
    case 'datapack': return CurseforgeBuiltinClassId.datapack
    default: return CurseforgeBuiltinClassId.modpack
  }
})

interface SidebarCategoryItem {
  key: string
  provider: 'modrinth' | 'curseforge'
  id: string
  text: string
  iconHTML?: string
  iconUrl?: string
}

const sidebarCategories = computed<SidebarCategoryItem[]>(() => {
  if (activeProvider.value === 'curseforge') {
    const classId = curseforgeClassId.value
    return (rawCurseforgeCats.value || [])
      .filter(c => (c.classId === classId || c.parentCategoryId === classId) && c.id !== classId && !c.isClass)
      .map(c => ({
        key: `cf-${c.id}`,
        provider: 'curseforge' as const,
        id: c.id.toString(),
        text: tCategory(c.name),
        iconUrl: c.iconUrl,
      }))
  }
  return rawModrinthCats.value
    .filter(c => c.project_type === projectType.value)
    .map(c => ({
      key: `mr-${c.name}`,
      provider: 'modrinth' as const,
      id: c.name,
      text: t(`modrinth.categories.${c.name}`, c.name),
      iconHTML: c.icon,
    }))
})

const selectedCategoryCount = computed(() =>
  modrinthCategories.value.length + (curseforgeCategory.value !== undefined ? 1 : 0),
)

function isCategorySelected(cat: SidebarCategoryItem) {
  return cat.provider === 'modrinth'
    ? modrinthCategories.value.includes(cat.id)
    : curseforgeCategory.value === Number(cat.id)
}

function toggleCategory(cat: SidebarCategoryItem) {
  if (cat.provider === 'modrinth') {
    modrinthCategories.value = modrinthCategories.value.includes(cat.id)
      ? modrinthCategories.value.filter(c => c !== cat.id)
      : [...modrinthCategories.value, cat.id]
  } else {
    const num = Number(cat.id)
    curseforgeCategory.value = curseforgeCategory.value === num ? undefined : num
  }
}

function clearCategories() {
  modrinthCategories.value = []
  curseforgeCategory.value = undefined
}

const gameVersionModel = computed({
  get: () => gameVersion.value || '',
  set: (v: string) => { gameVersion.value = v },
})

const gameVersionOptions = computed(() =>
  rawGameVersions.value
    .filter(v => v.version_type === 'release')
    .slice(0, 45)
    .map(v => v.version),
)

const loaderOptions = computed(() =>
  rawModrinthLoaders.value
    .filter(l => l.supported_project_types.includes(projectType.value === 'mod' ? 'mod' : 'modpack'))
    .map(l => l.name),
)

const selectedLoaderModel = computed({
  get: () => modLoaders.value[0] || '',
  set: (v: string) => { modLoaders.value = v ? [v] : [] },
})

function formatLoaderName(name: string) {
  if (!name) return ''
  return name[0].toUpperCase() + name.slice(1)
}

const sortByItems = useSortByItems()
const sortOptions = computed(() => sortByItems.value.map(item => ({
  ...item,
  text: item.value === 'follows' ? t('store.popularity') : item.text,
})))
const sortModel = computed({
  get: () => sort.value,
  set: (v: string) => { sort.value = v },
})

const visibleSearchError = computed(() => {
  if (!searchError.value) return undefined
  return sources.value.includes('modrinth') ? searchError.value : undefined
})

const resultsSummary = computed(() => {
  if (isSearching.value && items.value.length === 0) return 'Searching...'
  const count = totalHits.value || items.value.length
  const pageSuffix = pageCount.value > 1 ? ` · Page ${page.value} of ${pageCount.value}` : ''
  return `${count.toLocaleString()} results${pageSuffix}`
})

interface FilterChip {
  key: string
  type: 'version' | 'loader' | 'category'
  id: string
  label: string
}

const activeFilterChips = computed<FilterChip[]>(() => {
  const chips: FilterChip[] = []
  if (gameVersion.value) chips.push({ key: `v:${gameVersion.value}`, type: 'version', id: gameVersion.value, label: `MC ${gameVersion.value}` })
  modLoaders.value.forEach(l => chips.push({ key: `l:${l}`, type: 'loader', id: l, label: formatLoaderName(l) }))
  modrinthCategories.value.forEach(c => {
    chips.push({ key: `mc:${c}`, type: 'category', id: c, label: t(`modrinth.categories.${c}`, c) })
  })
  if (curseforgeCategory.value !== undefined) {
    const label = sidebarCategories.value.find(c => c.id === curseforgeCategory.value?.toString())?.text || 'Category'
    chips.push({ key: `cf:${curseforgeCategory.value}`, type: 'category', id: curseforgeCategory.value.toString(), label })
  }
  return chips
})

const hasFilters = computed(() => activeFilterChips.value.length > 0 || !!keywordModel.value)

function removeFilterChip(chip: FilterChip) {
  if (chip.type === 'version') gameVersion.value = ''
  else if (chip.type === 'loader') modLoaders.value = modLoaders.value.filter(l => l !== chip.id)
  else if (chip.type === 'category') {
    if (modrinthCategories.value.includes(chip.id)) {
      modrinthCategories.value = modrinthCategories.value.filter(c => c !== chip.id)
    } else {
      curseforgeCategory.value = undefined
    }
  }
}

function clearAllFilters() {
  replace({
    query: {
      type: projectType.value === 'modpack' ? undefined : projectType.value,
      page: '1',
    },
  })
}

function onClearSearch() {
  query.value = ''
  keywordModel.value = ''
}

function providerIconFor(type: string) {
  if (type === 'modrinth') return ModrinthIcon
  if (type === 'curseforge') return CurseforgeIcon
  return FTBIcon
}

function openProject(item: ExploreProjectModern, autoInstall = false) {
  const queryParams: Record<string, string> = {}
  if (projectType.value !== 'modpack') queryParams.type = projectType.value
  if (autoInstall) queryParams.install = '1'
  push({
    path: `/store/${item.type}/${item.id}`,
    query: queryParams,
  })
}

const installingKey = ref('')
async function onQuickInstall(item: ExploreProjectModern) {
  if (projectType.value === 'modpack') {
    openProject(item, true)
    return
  }
  if (item.type !== 'modrinth' && item.type !== 'curseforge') return
  const key = `${item.type}:${item.id}`
  installingKey.value = key
  try {
    const installed = await installLatestResource({
      provider: item.type,
      projectId: item.id,
      projectType: projectType.value,
      icon: item.iconUrl,
      title: item.localizedTitle || item.title,
      instancePath: selectedInstanceModel.value,
    })
    if (!installed) {
      openProject(item)
    }
  } finally {
    if (installingKey.value === key) installingKey.value = ''
  }
}

const visiblePages = computed(() => {
  const total = pageCount.value
  if (total <= 1) return []
  const current = page.value
  const start = Math.max(1, current - 3)
  const end = Math.min(total, start + 6)
  const adjustedStart = Math.max(1, end - 6)
  const list: number[] = []
  for (let i = adjustedStart; i <= end; i++) list.push(i)
  return list
})

function goPage(nextPage: number) {
  page.value = Math.min(Math.max(1, nextPage), Math.max(1, pageCount.value))
  scrollAreaRef.value?.scrollTo({ top: 0, behavior: 'smooth' })
}

useGamepadInnerNav({
  handler: (dir) => {
    if (pageCount.value <= 1) return
    goPage(dir === 'next' ? page.value + 1 : page.value - 1)
  },
  disabled: () => pageCount.value <= 1,
})
</script>

<style scoped>
.oc-browser-page {
  background: var(--oc-page, #11171f);
  color: var(--oc-text, #f0f4fa);
}

.oc-browser-header {
  background: var(--oc-page, #11171f);
  border-bottom: 1px solid var(--oc-border, rgba(255, 255, 255, 0.08));
}

.oc-target-wrap {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.oc-segmented {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: var(--oc-page-elevated, #18202c);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.08));
}

.oc-segmented.is-compact {
  padding: 2px;
  border-radius: 8px;
}

.oc-seg-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 11px;
  border-radius: 7px;
  border: none;
  background: transparent;
  color: var(--oc-text-secondary, #93a1b5);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  appearance: none;
  transition: background-color 140ms ease, color 140ms ease;
}

.oc-seg-btn.is-icon {
  width: 28px;
  padding: 0;
  justify-content: center;
}

.oc-seg-btn:hover:not(.is-active) {
  color: var(--oc-text, #f0f4fa);
  background: var(--oc-ghost, rgba(255, 255, 255, 0.04));
}

.oc-seg-btn.is-active {
  background: var(--oc-brand, #2b4bff);
  color: #ffffff;
  font-weight: 600;
}

.oc-search-box {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 12px;
  border-radius: 10px;
  background: var(--oc-page-elevated, #18202c);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.08));
  transition: border-color 150ms ease;
}

.oc-search-box:focus-within {
  border-color: var(--oc-brand, #2b4bff);
}

.oc-search-input {
  flex: 1;
  min-width: 0;
  border: none;
  outline: none;
  background: transparent;
  color: var(--oc-text, #f0f4fa);
  font-size: 13px;
}

.oc-search-input::placeholder {
  color: var(--oc-text-secondary, #93a1b5);
}

.oc-type-tabs {
  display: flex;
  align-items: center;
  gap: 20px;
  overflow-x: auto;
}

.oc-type-tab {
  position: relative;
  height: 38px;
  padding: 0 2px;
  border: none;
  background: transparent;
  color: var(--oc-text-secondary, #93a1b5);
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  appearance: none;
  transition: color 140ms ease;
}

.oc-type-tab:hover {
  color: var(--oc-text, #f0f4fa);
}

.oc-type-tab.is-active {
  color: var(--oc-text, #f0f4fa);
  font-weight: 600;
}

.oc-type-tab.is-active::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 2px;
  border-radius: 2px;
  background: var(--oc-brand, #2b4bff);
}

.oc-cat-heading {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--oc-text-secondary, #93a1b5);
  padding: 0 10px 8px;
}

.oc-cat-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 29px;
  padding: 0 10px;
  border-radius: 8px;
  border: none;
  background: transparent;
  color: var(--oc-text-secondary, #93a1b5);
  font-size: 12.5px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  appearance: none;
  transition: background-color 130ms ease, color 130ms ease;
}

.oc-cat-row:hover:not(.is-active) {
  color: var(--oc-text, #f0f4fa);
  background: var(--oc-ghost, rgba(255, 255, 255, 0.05));
}

.oc-cat-row.is-active {
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.16));
  color: var(--oc-text, #f0f4fa);
  font-weight: 600;
}

.oc-select-compact {
  height: 32px;
  max-width: 210px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  background: var(--oc-page-elevated, #18202c);
  color: var(--oc-text, #f0f4fa);
  font-size: 12px;
  font-weight: 500;
  outline: none;
  cursor: pointer;
}

.oc-select-compact:focus {
  border-color: var(--oc-brand, #2b4bff);
}

.oc-select-compact option {
  background: var(--oc-page-elevated, #18202c);
  color: var(--oc-text, #f0f4fa);
}

.oc-filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.12));
  background: var(--oc-component, rgba(255, 255, 255, 0.05));
  color: var(--oc-text, #f0f4fa);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  appearance: none;
}

.oc-pkg-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(256px, 1fr));
  gap: 14px;
}

.oc-pkg-card {
  position: relative;
  height: 226px;
  display: flex;
  flex-direction: column;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.08));
  background: var(--oc-card, #18202c);
  cursor: pointer;
  transition: border-color 160ms ease, transform 160ms ease;
  content-visibility: auto;
  contain-intrinsic-size: auto 226px;
}

.oc-pkg-card:hover {
  border-color: var(--oc-border-hover, rgba(255, 255, 255, 0.18));
  transform: translateY(-1px);
}

.oc-pkg-card__banner {
  height: 74px;
  width: 100%;
  flex-shrink: 0;
  overflow: hidden;
  background: var(--oc-page-elevated, #141b24);
}

.oc-pkg-card__banner-fallback {
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, rgba(43, 75, 255, 0.22) 0%, rgba(16, 22, 32, 0.65) 100%);
}

.oc-pkg-card__body {
  position: relative;
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  padding: 0 12px 11px;
}

.oc-pkg-card__icon {
  position: absolute;
  top: -23px;
  left: 12px;
  width: 46px;
  height: 46px;
  padding: 3px;
  border-radius: 10px;
  background: var(--oc-card, #18202c);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  display: flex;
  align-items: center;
  justify-content: center;
}

.oc-list-row {
  height: 78px;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 0 14px;
  border-radius: 12px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.08));
  background: var(--oc-card, #18202c);
  cursor: pointer;
  transition: border-color 150ms ease;
  content-visibility: auto;
  contain-intrinsic-size: auto 78px;
}

.oc-list-row:hover {
  border-color: var(--oc-border-hover, rgba(255, 255, 255, 0.18));
}

.oc-list-row__icon {
  width: 48px;
  height: 48px;
  border-radius: 10px;
  background: var(--oc-page-elevated, #141b24);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.08));
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
}

.oc-install-mini {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.12));
  background: var(--oc-brand, #2b4bff);
  color: #ffffff;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  appearance: none;
  transition: filter 140ms ease, opacity 140ms ease;
}

.oc-install-mini:hover:not(:disabled) {
  filter: brightness(1.1);
}

.oc-install-mini:disabled {
  opacity: 0.65;
  cursor: default;
}

.oc-skeleton-card {
  border-radius: 12px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.08));
  background: linear-gradient(90deg, rgba(255, 255, 255, 0.03) 25%, rgba(255, 255, 255, 0.07) 50%, rgba(255, 255, 255, 0.03) 75%);
  background-size: 200% 100%;
  animation: oc-shimmer 1.5s infinite linear;
}

@keyframes oc-shimmer {
  0% { background-position: 200% 0; }
  100% { background-position: -200% 0; }
}

.oc-empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 280px;
  border-radius: 14px;
  border: 1px dashed var(--oc-border, rgba(255, 255, 255, 0.12));
  background: var(--oc-page-elevated, #141b24);
  padding: 24px;
}

.oc-page-btn {
  min-width: 32px;
  height: 32px;
  padding: 0 8px;
  border-radius: 8px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  background: var(--oc-page-elevated, #18202c);
  color: var(--oc-text-secondary, #93a1b5);
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  appearance: none;
}

.oc-page-btn:hover:not(:disabled):not(.is-active) {
  color: var(--oc-text, #f0f4fa);
  border-color: var(--oc-border-hover, rgba(255, 255, 255, 0.2));
}

.oc-page-btn.is-active {
  background: var(--oc-brand, #2b4bff);
  border-color: var(--oc-brand, #2b4bff);
  color: #ffffff;
}

.oc-page-btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.oc-scroll::-webkit-scrollbar {
  width: 6px;
}

.oc-scroll::-webkit-scrollbar-thumb {
  background: var(--oc-border, rgba(255, 255, 255, 0.14));
  border-radius: 999px;
}
</style>
