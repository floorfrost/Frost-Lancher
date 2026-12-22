<template>
  <HorizonModsPanel v-if="isHorizon" />
  <div
    v-else
    data-testid="mods-oneclient-page"
    class="oc-mods-page h-full w-full flex flex-col overflow-hidden select-none px-6 lg:px-10 pt-2 pb-5"
  >
    <!-- Detail View when a mod is selected -->
    <ModOneClientDetailHost
      v-if="hasSelectedContent"
      :title="detailTitle"
      :provider-label="detailProviderLabel"
      @back="closeDetail"
    >
      <template #header-extra>
        <div
          v-if="selectedModrinthId && selectedCurseforgeId"
          class="oc-segmented"
          role="group"
          aria-label="Detail source"
        >
          <button
            type="button"
            class="oc-seg-btn"
            :class="{ 'is-active': shouldShowModrinth(selectedItem, selectedModrinthId, selectedCurseforgeId) }"
            @click="switchDetailSource('modrinth')"
          >
            <ModrinthIcon class="w-3.5 h-3.5 fill-current" />
            <span>Modrinth</span>
          </button>
          <button
            type="button"
            class="oc-seg-btn"
            :class="{ 'is-active': shouldShowCurseforge(selectedItem, selectedModrinthId, selectedCurseforgeId) }"
            @click="switchDetailSource('curseforge')"
          >
            <CurseforgeIcon class="w-3.5 h-3.5 fill-current" />
            <span>CurseForge</span>
          </button>
        </div>
      </template>

      <Hint
        v-if="dragover"
        key="dragover"
        icon="save_alt"
        :text="t('mod.dropHint')"
        :size="100"
        class="h-full"
      />
      <MarketProjectDetailModrinth
        v-else-if="shouldShowModrinth(selectedItem, selectedModrinthId, selectedCurseforgeId)"
        :key="`mr-${selectedModrinthId}`"
        :modrinth="selectedItem?.modrinth"
        :project-id="selectedModrinthId"
        :upgrade-version="getModrinthUpgradeVersion(selectedModrinthId)"
        :installed="selectedItem?.installed || getInstalledModrinth(selectedModrinthId)"
        :loader="modLoader"
        :categories="modrinthCategories"
        :all-files="mods"
        :dependents="getProjectDependents(selectedItem?.installed || getInstalledModrinth(selectedModrinthId))"
        :updating="plans[selectedItem?.id ?? '']?.updating"
        :game-version="gameVersion"
        :curseforge="selectedItem?.curseforge?.id || selectedCurseforgeId"
        collection-content-type="mods"
        @open-dependent="openModDependent"
        @uninstall="onUninstall"
        @enable="onEnable"
        @disable="onDisable"
        @category="toggleCategory"
      />
      <MarketProjectDetailCurseforge
        v-else-if="shouldShowCurseforge(selectedItem, selectedModrinthId, selectedCurseforgeId)"
        :key="`cf-${selectedCurseforgeId}`"
        :curseforge="selectedItem?.curseforge"
        :curseforge-id="Number(selectedCurseforgeId)"
        :installed="selectedItem?.installed || getInstalledCurseforge(selectedCurseforgeId)"
        :game-version="gameVersion"
        :loader="modLoader"
        :category="curseforgeCategory"
        :all-files="mods"
        :dependents="getProjectDependents(selectedItem?.installed || getInstalledCurseforge(selectedCurseforgeId))"
        :updating="plans[selectedItem?.id ?? '']?.updating"
        :modrinth="selectedModrinthId"
        collection-content-type="mods"
        @open-dependent="openModDependent"
        @uninstall="onUninstall"
        @enable="onEnable"
        @disable="onDisable"
        @category="curseforgeCategory = $event"
      />
      <ModDetailOptifine
        v-else-if="selectedItem && isOptifineProject(selectedItem)"
        :key="`optifine-${selectedItem.id}`"
        :mod="selectedItem"
        :runtime="runtime"
      />
      <ModDetailResource
        v-else-if="isModProject(selectedItem)"
        :key="`resource-${selectedItem.id}`"
        :mod="selectedItem"
        :files="selectedItem.files"
        :runtime="runtime"
        :installed="selectedItem.installed"
        :dependents="getProjectDependents(selectedItem.installed)"
        @open-dependent="openModDependent"
      />
    </ModOneClientDetailHost>

    <!-- Main OneClient Package Manager + Browser Workspace -->
    <template v-else>
      <!-- Unified OneClient Toolbar -->
      <div class="oc-pm-toolbar flex-shrink-0 mb-3">
        <!-- Row 1: Mode Segmented + Provider / Search / View Toggle / Primary CTAs -->
        <div class="flex flex-wrap items-center justify-between gap-2.5">
          <div class="flex flex-wrap items-center gap-2.5 min-w-0">
            <!-- Mode Segmented Control -->
            <div class="oc-segmented" role="tablist" aria-label="Mods view mode">
              <button
                type="button"
                role="tab"
                data-testid="mods-tab-installed"
                :aria-selected="source === 'local'"
                class="oc-seg-btn"
                :class="{ 'is-active': source === 'local' }"
                @click="setMode('local')"
              >
                <v-icon size="15">inventory_2</v-icon>
                <span>{{ t('search.local') }}</span>
                <span class="oc-count-pill">{{ mods.length }}</span>
              </button>
              <button
                type="button"
                role="tab"
                data-testid="mods-tab-browse"
                :aria-selected="source === 'remote'"
                class="oc-seg-btn"
                :class="{ 'is-active': source === 'remote' }"
                @click="setMode('remote')"
              >
                <v-icon size="15">storefront</v-icon>
                <span>Browse Mods</span>
              </button>
              <button
                type="button"
                role="tab"
                data-testid="mods-tab-collections"
                :aria-selected="source === 'favorite'"
                class="oc-seg-btn"
                :class="{ 'is-active': source === 'favorite' }"
                @click="setMode('favorite')"
              >
                <v-icon size="15">favorite</v-icon>
                <span>{{ t('search.favorate') }}</span>
              </button>
            </div>

            <!-- Remote Provider Segmented Control -->
            <div
              v-if="source === 'remote'"
              class="oc-segmented"
              role="group"
              aria-label="Mod provider"
            >
              <button
                type="button"
                class="oc-seg-btn"
                :class="{ 'is-active': activeBrowseProvider === 'all' }"
                @click="setBrowseProvider('all')"
              >
                All
              </button>
              <button
                type="button"
                class="oc-seg-btn"
                :class="{ 'is-active': activeBrowseProvider === 'modrinth' }"
                @click="setBrowseProvider('modrinth')"
              >
                <ModrinthIcon class="w-3.5 h-3.5 fill-current" />
                <span>Modrinth</span>
              </button>
              <button
                type="button"
                class="oc-seg-btn"
                :class="{ 'is-active': activeBrowseProvider === 'curseforge' }"
                @click="setBrowseProvider('curseforge')"
              >
                <CurseforgeIcon class="w-3.5 h-3.5 fill-current" />
                <span>CurseForge</span>
              </button>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2 ml-auto">
            <!-- OneClient Search Box -->
            <div id="search-text-field" class="oc-search-box w-[210px] sm:w-[250px]">
              <v-icon size="16" class="text-[var(--oc-text-secondary)] flex-shrink-0">search</v-icon>
              <input
                v-model="keywordBuffer"
                data-testid="mods-search-input"
                type="text"
                :placeholder="searchPlaceholder"
                class="oc-search-input"
              >
              <button
                v-if="keywordBuffer || modrinthCategories.length > 0 || curseforgeCategory !== undefined"
                type="button"
                aria-label="Clear search"
                class="text-[var(--oc-text-secondary)] hover:text-[var(--oc-text)] flex items-center cursor-pointer"
                @click="clearSearchAndCategories"
              >
                <v-icon size="15">close</v-icon>
              </button>
            </div>

            <!-- List / Grid Switcher -->
            <div class="oc-segmented is-compact" role="group" aria-label="View layout">
              <button
                type="button"
                class="oc-seg-btn is-icon"
                :class="{ 'is-active': activeViewMode === 'list' }"
                aria-label="List view"
                @click="setActiveViewMode('list')"
              >
                <v-icon size="15">view_list</v-icon>
              </button>
              <button
                type="button"
                class="oc-seg-btn is-icon"
                :class="{ 'is-active': activeViewMode === 'grid' }"
                aria-label="Grid view"
                @click="setActiveViewMode('grid')"
              >
                <v-icon size="15">grid_view</v-icon>
              </button>
            </div>

            <!-- Local Import .jar Button -->
            <button
              v-if="source === 'local'"
              type="button"
              class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              @click="importLocalModJars"
            >
              <v-icon size="15">note_add</v-icon>
              <span>Import .jar</span>
            </button>

            <!-- Upgrade All CTA when updates exist -->
            <button
              v-if="source === 'local' && updateCount > 0"
              type="button"
              class="oc-btn-primary h-8 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              :disabled="upgrading"
              @click="upgrade()"
            >
              <v-progress-circular v-if="upgrading" indeterminate size="13" width="2" color="white" />
              <v-icon v-else size="15">upgrade</v-icon>
              <span>{{ t('shared.upgrade') }} ({{ updateCount }})</span>
            </button>

            <!-- Primary "+ Add Mods" CTA on Installed view -->
            <button
              v-if="source === 'local' && updateCount === 0"
              type="button"
              data-testid="mods-browse-cta"
              class="oc-btn-primary h-8 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              @click="setMode('remote')"
            >
              <v-icon size="16">add</v-icon>
              <span>Add Mods</span>
            </button>

            <!-- Back to Installed quick button in Browse view -->
            <button
              v-else-if="source !== 'local'"
              type="button"
              class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              @click="setMode('local')"
            >
              <v-icon size="15">check_circle</v-icon>
              <span>Installed ({{ mods.length }})</span>
            </button>

            <AppCollectionInstallAll
              v-if="showInstallAll"
              :items="collectionItems"
              content-type="mods"
              :runtime="runtime"
            />
          </div>
        </div>

        <!-- Row 2: Contextual Filter & Action Bar -->
        <div class="oc-pm-subbar flex flex-wrap items-center justify-between gap-2 pt-2.5 mt-2.5 border-t border-[var(--oc-border)]">
          <!-- Installed Mode Filters & Tools -->
          <template v-if="isLocalView">
            <div class="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                class="oc-chip-tab"
                :class="{ 'is-active': !localFilter }"
                @click="onUpdateLocalFilter(undefined)"
              >
                All ({{ mods.length }})
              </button>
              <button
                v-if="disabledCount > 0 || localFilter === 'disabledOnly'"
                type="button"
                class="oc-chip-tab"
                :class="{ 'is-active': localFilter === 'disabledOnly' }"
                @click="onUpdateLocalFilter(localFilter === 'disabledOnly' ? undefined : 'disabledOnly')"
              >
                {{ disabledCount }} {{ t('shared.disable') }}
              </button>
              <button
                v-if="updateCount > 0 || localFilter === 'hasUpdateOnly'"
                type="button"
                class="oc-chip-tab"
                :class="{ 'is-active': localFilter === 'hasUpdateOnly' }"
                @click="onUpdateLocalFilter(localFilter === 'hasUpdateOnly' ? undefined : 'hasUpdateOnly')"
              >
                {{ updateCount }} {{ t('shared.checkUpgrade') }}
              </button>
              <button
                v-if="incompatibleCount > 0 || localFilter === 'incompatibleOnly'"
                type="button"
                class="oc-chip-tab is-danger"
                :class="{ 'is-active': localFilter === 'incompatibleOnly' }"
                @click="onUpdateLocalFilter(localFilter === 'incompatibleOnly' ? undefined : 'incompatibleOnly')"
              >
                {{ t('dependencies.incompatible') }} ({{ incompatibleCount }})
              </button>
              <button
                v-if="dependenciesToUpdate.length > 0 || localFilter === 'dependenciesInstallOnly'"
                type="button"
                class="oc-chip-tab"
                :class="{ 'is-active': localFilter === 'dependenciesInstallOnly' }"
                @click="onUpdateLocalFilter(localFilter === 'dependenciesInstallOnly' ? undefined : 'dependenciesInstallOnly')"
              >
                {{ t('dependencies.name') }} ({{ dependenciesToUpdate.length }})
              </button>
              <button
                v-if="unusedMods.length > 0 || localFilter === 'unusedOnly'"
                type="button"
                class="oc-chip-tab"
                :class="{ 'is-active': localFilter === 'unusedOnly' }"
                @click="onUpdateLocalFilter(localFilter === 'unusedOnly' ? undefined : 'unusedOnly')"
              >
                {{ t('instanceFileOperation.remove') }} ({{ unusedMods.length }})
              </button>
            </div>

            <div class="flex flex-wrap items-center gap-2 ml-auto">
              <!-- Loader Filter -->
              <select
                v-model="localLoaderModel"
                aria-label="Filter installed loader"
                class="oc-select-compact"
              >
                <option value="">All Loaders</option>
                <option value="fabricOnly">Fabric</option>
                <option value="forgeOnly">Forge</option>
                <option value="neoforgeOnly">NeoForge</option>
                <option value="quiltOnly">Quilt</option>
              </select>

              <!-- Sort Installed -->
              <select
                v-model="sortBy"
                aria-label="Sort installed mods"
                class="oc-select-compact"
              >
                <option value="">Sort: Default</option>
                <option value="alpha_asc">{{ t('sortBy.alphabetAsc') }}</option>
                <option value="alpha_desc">{{ t('sortBy.alphabetDesc') }}</option>
                <option value="time_desc">{{ t('sortBy.timeDesc') }}</option>
                <option value="time_asc">{{ t('sortBy.timeAsc') }}</option>
              </select>

              <!-- Compact Rows Toggle (List Mode) -->
              <button
                v-if="activeViewMode === 'list'"
                type="button"
                v-shared-tooltip="() => t('mod.denseView')"
                class="oc-btn-secondary h-8 px-2.5 text-xs inline-flex items-center gap-1 cursor-pointer"
                :class="{ '!border-[var(--oc-brand)] !text-[var(--oc-brand)]': denseView }"
                @click="denseView = !denseView"
              >
                <v-icon size="15">density_small</v-icon>
                <span class="hidden md:inline">{{ t('mod.denseView') }}</span>
              </button>

              <!-- Multi-Select Mode Toggle -->
              <button
                type="button"
                data-testid="market-multi-select-toggle"
                class="oc-btn-secondary h-8 px-2.5 text-xs inline-flex items-center gap-1 cursor-pointer"
                :class="{ '!border-[var(--oc-brand)] !text-[var(--oc-brand)]': selectionMode }"
                @click="onUpdateSelectionMode(!selectionMode)"
              >
                <v-icon size="15">checklist</v-icon>
                <span>Select</span>
              </button>

              <!-- Organize & Maintenance Tools Menu -->
              <v-menu location="bottom end">
                <template #activator="{ props: menuProps }">
                  <button
                    v-bind="menuProps"
                    type="button"
                    data-testid="mods-tools-menu"
                    class="oc-btn-secondary h-8 px-2.5 text-xs inline-flex items-center gap-1 cursor-pointer"
                  >
                    <v-icon size="15">tune</v-icon>
                    <span>Tools</span>
                    <v-icon size="15">expand_more</v-icon>
                  </button>
                </template>
                <v-list density="compact" min-width="260" class="p-1.5">
                  <v-list-item
                    prepend-icon="update"
                    :title="checkingUpgrade ? 'Checking updates...' : t('shared.checkUpgrade')"
                    :disabled="mods.length === 0 || checkingUpgrade"
                    @click="onCheckUpgrade"
                  />
                  <v-list-item
                    v-if="updateCount > 0"
                    prepend-icon="system_update_alt"
                    :title="`${t('shared.upgrade')} (${updateCount})`"
                    @click="upgrade()"
                  />
                  <v-divider class="my-1" />
                  <v-list-item
                    prepend-icon="auto_awesome"
                    :title="t('mod.autoCategorize')"
                    :subtitle="t('mod.autoCategorizeHint')"
                    @click="onAutoCategorize"
                  />
                  <v-list-item
                    v-if="groups.length > 0"
                    :prepend-icon="isAllCollapsed ? 'unfold_more' : 'unfold_less'"
                    :title="isAllCollapsed ? t('mod.expandAll') : t('mod.collapseAll')"
                    @click="toggleCollapseAll"
                  />
                  <v-list-item
                    v-if="groups.length > 0"
                    prepend-icon="folder_off"
                    :title="t('mod.ungroupAll')"
                    @click="ungroupAll()"
                  />
                  <v-divider class="my-1" />
                  <v-list-item
                    prepend-icon="account_tree"
                    :title="checkingDependencies ? 'Checking dependencies...' : t('modInstall.checkDependencies')"
                    :disabled="mods.length === 0 || checkingDependencies"
                    @click="checkDependencies()"
                  />
                  <v-list-item
                    v-if="dependenciesToUpdate.length > 0"
                    prepend-icon="file_download"
                    :title="`${t('modInstall.installDependencies')} (${dependenciesToUpdate.length})`"
                    :disabled="installingDependencies"
                    @click="installDependencies()"
                  />
                  <v-list-item
                    prepend-icon="recycling"
                    :title="scanningUnusedMods ? 'Scanning unused libs...' : t('modInstall.scanUnusedLibraries')"
                    :disabled="mods.length === 0 || scanningUnusedMods"
                    @click="scanUnusedMods()"
                  />
                  <v-list-item
                    v-if="unusedMods.length > 0"
                    prepend-icon="delete_sweep"
                    :title="`${t('modInstall.removeUnusedLibraries')} (${unusedMods.length})`"
                    @click="onCleanUnused()"
                  />
                  <v-divider class="my-1" />
                  <v-list-item
                    :prepend-icon="releaseOnly ? 'check_box' : 'check_box_outline_blank'"
                    :title="t('modInstall.releaseOnly')"
                    @click="releaseOnly = !releaseOnly"
                  />
                  <v-list-item
                    :prepend-icon="skipVersion ? 'check_box' : 'check_box_outline_blank'"
                    :title="t('modInstall.skipVersion')"
                    @click="skipVersion = !skipVersion"
                  />
                </v-list>
              </v-menu>
            </div>
          </template>

          <!-- Browse Mode Filters (Version, Loader, Side, Installed Handling, Sort, Page Size) -->
          <template v-else-if="source === 'remote'">
            <div class="flex flex-wrap items-center gap-2 min-w-0">
              <span class="text-xs font-medium text-[var(--oc-text-secondary)]">
                {{ totalAvailable > 0 ? `${totalAvailable.toLocaleString()} mods` : `For Minecraft ${runtime.minecraft || '?'}` }}
              </span>
              <span
                v-if="browseHasFilters"
                class="flex flex-wrap items-center gap-1.5"
              >
                <button
                  v-for="cat in activeBrowseFilterChips"
                  :key="cat.key"
                  type="button"
                  class="oc-filter-chip"
                  @click="removeBrowseFilterChip(cat)"
                >
                  <span>{{ cat.label }}</span>
                  <v-icon size="12">close</v-icon>
                </button>
                <button
                  type="button"
                  class="text-[11px] font-medium text-[var(--oc-text-secondary)] hover:text-[var(--oc-text)] underline cursor-pointer ml-1"
                  @click="resetBrowseFilters"
                >
                  Reset
                </button>
              </span>
            </div>

            <div class="flex flex-wrap items-center gap-2 ml-auto">
              <!-- Game Version -->
              <select
                v-model="gameVersionModel"
                aria-label="Minecraft version"
                class="oc-select-compact"
              >
                <option value="">All Versions</option>
                <option v-for="gv in versionIds" :key="gv" :value="gv">
                  MC {{ gv }}
                </option>
              </select>

              <!-- Mod Loader -->
              <select
                v-model="browseLoaderModel"
                aria-label="Mod loader"
                class="oc-select-compact"
              >
                <option value="">All Loaders</option>
                <option v-for="ldr in browseLoaderOptions" :key="ldr.value" :value="ldr.value">
                  {{ ldr.label }}
                </option>
              </select>

              <!-- Modrinth Side -->
              <select
                v-if="isModrinthActive"
                v-model="modrinthEnvironment"
                aria-label="Environment"
                class="oc-select-compact"
              >
                <option value="">All Sides</option>
                <option value="client">Client</option>
                <option value="server">Server</option>
              </select>

              <!-- Installed Grouping -->
              <select
                v-model="groupInstalled"
                aria-label="Installed filter"
                class="oc-select-compact"
              >
                <option value="group">Group Installed</option>
                <option value="off">Show All</option>
                <option value="hide">Hide Installed</option>
              </select>

              <!-- Sort -->
              <select
                v-model="sort"
                aria-label="Sort mods"
                class="oc-select-compact"
              >
                <option
                  v-for="(sItem, idx) in sortByItems"
                  :key="sItem.value"
                  :value="idx"
                >
                  {{ sItem.text }}
                </option>
              </select>

              <!-- Page Size -->
              <select
                v-model.number="pageSize"
                aria-label="Results per page"
                class="oc-select-compact"
              >
                <option v-for="ps in MARKET_PAGE_SIZE_OPTIONS" :key="ps" :value="ps">
                  {{ ps }} / page
                </option>
              </select>
            </div>
          </template>

          <!-- Favorite / Collections Info -->
          <template v-else>
            <div class="text-xs font-medium text-[var(--oc-text-secondary)]">
              Select a local or Modrinth collection on the left to inspect or batch-install into this instance.
            </div>
          </template>
        </div>

        <!-- Bulk Selection Bar when active -->
        <div
          v-if="isLocalView && selectionMode"
          class="flex flex-wrap items-center justify-between gap-2 pt-2.5 mt-2.5 border-t border-[var(--oc-border)]"
        >
          <div class="flex items-center gap-2 text-xs">
            <span class="font-semibold text-[var(--oc-text)]">
              {{ selectedPathsCount }} selected
            </span>
            <button
              type="button"
              class="oc-btn-secondary h-7 px-2.5 text-[11px] cursor-pointer"
              @click="toggleSelectAllLocal"
            >
              {{ selectedPathsCount > 0 && selectedPathsCount === installedEntryItems.length ? 'Unselect All' : 'Select All' }}
            </button>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              class="oc-btn-secondary h-7 px-2.5 text-[11px] inline-flex items-center gap-1 cursor-pointer"
              :disabled="selectedPathsCount === 0"
              @click="bulkSetEnabled(true)"
            >
              <v-icon size="14">flash_on</v-icon>
              <span>{{ t('shared.enable') }}</span>
            </button>
            <button
              type="button"
              class="oc-btn-secondary h-7 px-2.5 text-[11px] inline-flex items-center gap-1 cursor-pointer"
              :disabled="selectedPathsCount === 0"
              @click="bulkSetEnabled(false)"
            >
              <v-icon size="14">flash_off</v-icon>
              <span>{{ t('shared.disable') }}</span>
            </button>
            <button
              type="button"
              class="oc-btn-secondary h-7 px-2.5 text-[11px] inline-flex items-center gap-1 cursor-pointer"
              :disabled="selectedPathsCount === 0"
              @click="bulkGroupSelected()"
            >
              <v-icon size="14">folder</v-icon>
              <span>{{ t('mod.group') }}</span>
            </button>
            <button
              type="button"
              class="oc-btn-danger h-7 px-2.5 text-[11px] inline-flex items-center gap-1 cursor-pointer"
              :disabled="selectedPathsCount === 0"
              @click="bulkUninstallSelected()"
            >
              <v-icon size="14">delete</v-icon>
              <span>{{ t('shared.remove') }}</span>
            </button>
            <button
              type="button"
              class="oc-btn-ghost h-7 px-2.5 text-[11px] cursor-pointer"
              @click="onUpdateSelectionMode(false)"
            >
              Done
            </button>
          </div>
        </div>
      </div>

      <!-- Alerts / Conflicts -->
      <div
        v-if="Object.keys(conflicted).length > 0"
        class="oc-notice-bar is-danger mb-3 flex-shrink-0 cursor-pointer"
        @click="showDuplicatedDialog()"
      >
        <v-icon size="18" color="error">warning</v-icon>
        <span class="flex-1 text-xs font-medium text-[var(--oc-text)]">
          {{ localizedTexts.mod.duplicatedDetected }}
        </span>
        <button
          type="button"
          class="oc-btn-danger h-7 px-3 text-xs font-semibold cursor-pointer"
          @click.stop="showDuplicatedDialog()"
        >
          {{ t('shared.manage') || 'Manage' }}
        </button>
      </div>

      <div
        v-if="upgradeError || error"
        class="oc-notice-bar is-danger mb-3 flex-shrink-0"
      >
        <v-icon size="18" color="error">error</v-icon>
        <span class="flex-1 text-xs text-[var(--oc-text)] truncate">
          {{ updateErrorMessage || String(error?.message || error) }}
        </span>
      </div>

      <!-- Drop Hint Overlay -->
      <div
        v-if="dragover"
        class="flex-1 min-h-0 flex items-center justify-center rounded-[14px] border-2 border-dashed border-[var(--oc-brand)] bg-[var(--oc-brand-soft)]"
      >
        <Hint icon="save_alt" :text="t('mod.dropHint')" :size="96" />
      </div>

      <!-- Body Content -->
      <div v-else class="flex-1 min-h-0 flex gap-5 overflow-hidden">
        <!-- Left Categories Sidebar (when Browse Mods) -->
        <aside
          v-if="source === 'remote'"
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
              @click="clearCategoriesOnly"
            >
              <v-icon size="15" class="flex-shrink-0">apps</v-icon>
              <span class="truncate">All Mods</span>
            </button>
            <button
              v-for="cat in browseSidebarCategories"
              :key="cat.key"
              type="button"
              class="oc-cat-row"
              :class="{ 'is-active': isBrowseCategorySelected(cat) }"
              @click="toggleBrowseCategory(cat)"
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

        <!-- Left Collections Sidebar (when Favorites / Collections) -->
        <aside
          v-else-if="source === 'favorite'"
          class="hidden md:flex flex-col w-[240px] flex-shrink-0 h-full overflow-y-auto oc-scroll rounded-[12px] border border-[var(--oc-border)] bg-[var(--oc-page-elevated)] p-2"
        >
          <AppLocalCollectionList
            :select="selectedCollection"
            @update:select="selectedCollection = $event"
          />
          <v-divider class="my-2 opacity-20" />
          <div class="px-2 py-1.5 text-[11px] font-bold uppercase tracking-wider text-[var(--oc-text-secondary)] flex items-center gap-1.5">
            <ModrinthIcon class="w-3.5 h-3.5 fill-current" />
            <span>{{ t('localCollection.modrinthSection') }}</span>
          </div>
          <AppCollectionList
            :select="selectedCollection"
            @update:select="selectedCollection = $event"
          />
        </aside>

        <!-- Main Results Container -->
        <div
          id="left-pane"
          ref="resultsScrollRef"
          class="flex-1 min-w-0 h-full overflow-y-auto oc-scroll pr-1"
          @scroll="onResultsScroll"
        >
          <!-- Progress indicator -->
          <div v-if="loading" class="mb-2.5">
            <v-progress-linear indeterminate color="primary" height="2" rounded />
          </div>

          <!-- INSTALLED MODS VIEW -->
          <template v-if="isLocalView">
            <div v-if="groupedItems.length === 0" class="oc-empty-state">
              <v-icon size="42" class="text-[var(--oc-text-secondary)] opacity-60">extension_off</v-icon>
              <div class="text-sm font-semibold text-[var(--oc-text)] mt-2">
                {{ mods.length === 0 ? 'No mods installed in this version yet' : 'No installed mods match your filters' }}
              </div>
              <div class="text-xs text-[var(--oc-text-secondary)] mt-1">
                {{ mods.length === 0 ? 'Browse Modrinth & CurseForge compatible with your loader, or drop .jar files here.' : 'Try clearing your search or filter selection.' }}
              </div>
              <div class="flex flex-wrap items-center gap-2 mt-4">
                <button
                  type="button"
                  class="oc-btn-primary h-9 px-4 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  @click="setMode('remote')"
                >
                  <v-icon size="16">storefront</v-icon>
                  <span>Browse &amp; Install Mods</span>
                </button>
                <button
                  type="button"
                  class="oc-btn-secondary h-9 px-3.5 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  @click="importLocalModJars"
                >
                  <v-icon size="15">note_add</v-icon>
                  <span>Import .jar</span>
                </button>
                <button
                  v-if="localFilter || keywordBuffer"
                  type="button"
                  class="oc-btn-ghost h-9 px-3 text-xs cursor-pointer"
                  @click="resetLocalFilters"
                >
                  Reset Filters
                </button>
              </div>
            </div>

            <!-- Installed List View -->
            <div v-else-if="activeViewMode === 'list'" class="flex flex-col gap-2 pb-4">
              <template v-for="entry in groupedItems" :key="entryKey(entry)">
                <ModGroupEntryItem
                  v-if="isGroupEntry(entry)"
                  :items="(entry.projects as ProjectEntry<ModFile>[])"
                  :height="itemHeight"
                  :name="entry.name"
                  :color="entry.color"
                  :icon="entry.icon"
                  :pinned="entry.pinned"
                  :expanded="!groupCollapsedState[entry.name]"
                  :dense="denseView"
                  @ungroup="ungroup(entry.name)"
                  @expand="onGroupCollapse(entry, $event)"
                  @setting="updateGroupSetting(entry.name, $event)"
                  @toggle-pin="toggleGroupPin(entry.name)"
                  @enable-all="enableAll(entry)"
                  @disable-all="disableAll(entry)"
                  @apply-group-rules="applySharedGroupRules()"
                  @save-group-rules="syncGroupRules()"
                  @drop-mod="handleModDropOnFolder"
                />
                <ModOneClientCard
                  v-else-if="isProjectEntry(entry)"
                  :item="entry"
                  layout="list"
                  :dense="denseView"
                  :indent="!!isInGroup(entry.installed?.[0]?.fileName)"
                  :indent-color="getGroupColor(entry.installed?.[0]?.fileName)"
                  :has-update="!!plans[entry.id]"
                  :selection-mode="selectionMode && entry.installed.length > 0"
                  :checked="!!selections[entry.id]"
                  :selected="selectedId === entry.id || !!selections[entry.id]"
                  draggable
                  :get-context-menu-items="getContextMenuItems"
                  :install="onInstallProject"
                  @click="onSelectModEntry($event, entry)"
                  @click-dependency="onClickDependency"
                  @drop-on-mod="handleModDropOnMod"
                />
              </template>
            </div>

            <!-- Installed Grid View -->
            <div v-else class="flex flex-col gap-3 pb-4">
              <template v-for="sectionBlock in localGridSections" :key="sectionBlock.key">
                <div v-if="sectionBlock.group" class="w-full">
                  <ModGroupEntryItem
                    :items="(sectionBlock.group.projects as ProjectEntry<ModFile>[])"
                    :height="itemHeight"
                    :name="sectionBlock.group.name"
                    :color="sectionBlock.group.color"
                    :icon="sectionBlock.group.icon"
                    :pinned="sectionBlock.group.pinned"
                    :expanded="!groupCollapsedState[sectionBlock.group.name]"
                    :dense="false"
                    @ungroup="ungroup(sectionBlock.group.name)"
                    @expand="onGroupCollapse(sectionBlock.group, $event)"
                    @setting="updateGroupSetting(sectionBlock.group.name, $event)"
                    @toggle-pin="toggleGroupPin(sectionBlock.group.name)"
                    @enable-all="enableAll(sectionBlock.group)"
                    @disable-all="disableAll(sectionBlock.group)"
                    @apply-group-rules="applySharedGroupRules()"
                    @save-group-rules="syncGroupRules()"
                    @drop-mod="handleModDropOnFolder"
                  />
                </div>
                <div v-if="sectionBlock.projects.length > 0" class="oc-installed-grid">
                  <ModOneClientCard
                    v-for="proj in sectionBlock.projects"
                    :key="proj.id"
                    :item="proj"
                    layout="grid"
                    :has-update="!!plans[proj.id]"
                    :selection-mode="selectionMode && proj.installed.length > 0"
                    :checked="!!selections[proj.id]"
                    :selected="selectedId === proj.id || !!selections[proj.id]"
                    draggable
                    :get-context-menu-items="getContextMenuItems"
                    :install="onInstallProject"
                    @click="onSelectModEntry($event, proj)"
                    @click-dependency="onClickDependency"
                    @drop-on-mod="handleModDropOnMod"
                  />
                </div>
              </template>
            </div>
          </template>

          <!-- BROWSE / COLLECTIONS MODS VIEW (Matches OneClient Browser) -->
          <template v-else>
            <!-- Initial Skeleton Loading -->
            <div
              v-if="loading && browseEntries.length === 0"
              :class="activeViewMode === 'grid' ? 'oc-pkg-grid' : 'flex flex-col gap-2.5'"
            >
              <div
                v-for="n in 12"
                :key="`skel-${n}`"
                class="oc-skeleton-card"
                :class="activeViewMode === 'list' ? 'h-[78px]' : 'h-[226px]'"
              />
            </div>

            <!-- Empty Search State -->
            <div v-else-if="browseEntries.length === 0" class="oc-empty-state">
              <v-icon size="44" class="text-[var(--oc-text-secondary)] opacity-55">search_off</v-icon>
              <div class="text-sm font-semibold text-[var(--oc-text)] mt-2">
                {{ source === 'favorite' && !selectedCollection ? 'Select a collection to view mods' : 'No mods found for these filters' }}
              </div>
              <div class="text-xs text-[var(--oc-text-secondary)] mt-1">
                Try clearing filters, switching game version, or checking All providers.
              </div>
              <button
                v-if="source === 'remote' && browseHasFilters"
                type="button"
                class="oc-btn-secondary h-8 px-4 text-xs mt-3 cursor-pointer"
                @click="resetBrowseFilters"
              >
                Clear filters
              </button>
            </div>

            <template v-else>
              <!-- Installed Matching Mods Strip if groupInstalled === 'group' -->
              <template v-if="remoteInstalledEntries.length > 0">
                <div class="text-[11px] font-bold uppercase tracking-wider text-[var(--oc-text-secondary)] mb-2">
                  Installed in this version ({{ remoteInstalledEntries.length }})
                </div>
                <div
                  :class="activeViewMode === 'grid' ? 'oc-pkg-grid mb-5' : 'flex flex-col gap-2 mb-5'"
                >
                  <template v-if="activeViewMode === 'grid'">
                    <div
                      v-for="item in remoteInstalledEntries"
                      :key="`rem-inst-${item.id}`"
                      data-testid="browse-mod-card"
                      role="button"
                      tabindex="0"
                      class="oc-pkg-card group"
                      @click="onSelectModEntry($event, item)"
                      @keydown.enter.prevent="onSelectModEntry($event, item)"
                    >
                      <div class="oc-pkg-card__banner">
                        <img
                          v-if="getBannerUrl(item)"
                          :src="getBannerUrl(item)"
                          alt=""
                          loading="lazy"
                          class="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        >
                        <div v-else class="oc-pkg-card__banner-fallback" />
                      </div>
                      <div class="oc-pkg-card__body">
                        <div class="oc-pkg-card__icon">
                          <img
                            v-fallback-img="BuiltinImages.unknownServer"
                            :src="item.icon || BuiltinImages.unknownServer"
                            :alt="displayEntryTitle(item)"
                            loading="lazy"
                            class="w-full h-full object-cover rounded-[8px]"
                          >
                        </div>
                        <div class="pt-5 flex flex-col flex-1 min-h-0">
                          <div class="flex items-center justify-between gap-1.5">
                            <h3 class="text-[14px] font-semibold text-[var(--oc-text)] truncate m-0">
                              {{ displayEntryTitle(item) }}
                            </h3>
                            <ModrinthIcon v-if="item.modrinth" class="w-3.5 h-3.5 flex-shrink-0 text-[var(--oc-text-secondary)] fill-current opacity-80" />
                            <CurseforgeIcon v-else-if="item.curseforge" class="w-3.5 h-3.5 flex-shrink-0 text-[var(--oc-text-secondary)] fill-current opacity-80" />
                          </div>
                          <div class="text-[11px] text-[var(--oc-text-secondary)] truncate mt-0.5">
                            by {{ item.author || 'Unknown' }} · {{ formatDownloads(item.downloadCount) }}
                          </div>
                          <p class="text-[12px] leading-[1.4] text-[var(--oc-text-secondary)] line-clamp-2 mt-1.5 mb-0">
                            {{ displayEntryDescription(item) }}
                          </p>
                          <div class="mt-auto pt-2 flex items-center justify-between gap-2">
                            <span class="oc-installed-pill">
                              <v-icon size="13">check</v-icon>
                              <span>{{ item.installed[0]?.enabled ? t('shared.installed') : t('shared.disable') }}</span>
                            </span>
                            <span class="text-[11px] text-[var(--oc-text-secondary)]">Details →</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </template>
                  <template v-else>
                    <ModOneClientCard
                      v-for="item in remoteInstalledEntries"
                      :key="`rem-inst-list-${item.id}`"
                      :item="item"
                      layout="list"
                      :has-update="!!plans[item.id]"
                      :get-context-menu-items="getContextMenuItems"
                      :install="onInstallProject"
                      @click="onSelectModEntry($event, item)"
                    />
                  </template>
                </div>
              </template>

              <!-- Supported Remote / Search Mods -->
              <template v-if="remoteSupportedEntries.length > 0">
                <div
                  v-if="remoteInstalledEntries.length > 0"
                  class="text-[11px] font-bold uppercase tracking-wider text-[var(--oc-text-secondary)] mb-2"
                >
                  {{ localizedTexts.mod.search }}
                </div>

                <!-- Grid View (226px OneClient PackageCards) -->
                <div v-if="activeViewMode === 'grid'" class="oc-pkg-grid pb-4">
                  <div
                    v-for="item in remoteSupportedEntries"
                    :key="`sup-${item.id}`"
                    data-testid="browse-mod-card"
                    role="button"
                    tabindex="0"
                    class="oc-pkg-card group"
                    @click="onSelectModEntry($event, item)"
                    @keydown.enter.prevent="onSelectModEntry($event, item)"
                  >
                    <div class="oc-pkg-card__banner">
                      <img
                        v-if="getBannerUrl(item)"
                        :src="getBannerUrl(item)"
                        alt=""
                        loading="lazy"
                        class="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      >
                      <div v-else class="oc-pkg-card__banner-fallback" />
                    </div>
                    <div class="oc-pkg-card__body">
                      <div class="oc-pkg-card__icon">
                        <img
                          v-fallback-img="BuiltinImages.unknownServer"
                          :src="item.icon || BuiltinImages.unknownServer"
                          :alt="displayEntryTitle(item)"
                          loading="lazy"
                          class="w-full h-full object-cover rounded-[8px]"
                        >
                      </div>
                      <div class="pt-5 flex flex-col flex-1 min-h-0">
                        <div class="flex items-center justify-between gap-1.5">
                          <h3 class="text-[14px] font-semibold text-[var(--oc-text)] truncate m-0">
                            {{ displayEntryTitle(item) }}
                          </h3>
                          <ModrinthIcon v-if="item.modrinth || item.modrinthProjectId" class="w-3.5 h-3.5 flex-shrink-0 text-[var(--oc-text-secondary)] fill-current opacity-80" />
                          <CurseforgeIcon v-else-if="item.curseforge || item.curseforgeProjectId" class="w-3.5 h-3.5 flex-shrink-0 text-[var(--oc-text-secondary)] fill-current opacity-80" />
                        </div>
                        <div class="text-[11px] text-[var(--oc-text-secondary)] truncate mt-0.5">
                          by {{ item.author || 'Unknown' }}{{ item.downloadCount ? ` · ${formatDownloads(item.downloadCount)}` : '' }}
                        </div>
                        <p class="text-[12px] leading-[1.4] text-[var(--oc-text-secondary)] line-clamp-2 mt-1.5 mb-0">
                          {{ displayEntryDescription(item) }}
                        </p>
                        <div class="mt-auto pt-2 flex items-center justify-between gap-2">
                          <span class="text-[11px] text-[var(--oc-text-secondary)] truncate">
                            {{ item.followerCount ? `${formatDownloads(item.followerCount)} follows` : '' }}
                          </span>
                          <span
                            v-if="item.installed.length > 0"
                            class="oc-installed-pill"
                          >
                            <v-icon size="13">check</v-icon>
                            <span>{{ t('shared.installed') }}</span>
                          </span>
                          <button
                            v-else
                            type="button"
                            data-testid="market-item-install"
                            class="oc-install-mini"
                            :disabled="!!installingIds[item.id]"
                            @click.stop="onQuickCardInstall(item)"
                          >
                            <v-progress-circular
                              v-if="installingIds[item.id]"
                              indeterminate
                              size="12"
                              width="2"
                            />
                            <v-icon v-else size="13">add</v-icon>
                            <span>{{ t('shared.install') }}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- List View (78px OneClient ListRows) -->
                <div v-else class="flex flex-col gap-2 pb-4">
                  <div
                    v-for="item in remoteSupportedEntries"
                    :key="`sup-list-${item.id}`"
                    data-testid="browse-mod-card"
                    role="button"
                    tabindex="0"
                    class="oc-list-row"
                    @click="onSelectModEntry($event, item)"
                    @keydown.enter.prevent="onSelectModEntry($event, item)"
                  >
                    <div class="oc-list-row__icon">
                      <img
                        v-fallback-img="BuiltinImages.unknownServer"
                        :src="item.icon || BuiltinImages.unknownServer"
                        :alt="displayEntryTitle(item)"
                        loading="lazy"
                        class="w-full h-full object-cover rounded-[8px]"
                      >
                    </div>
                    <div class="flex-1 min-w-0">
                      <div class="flex items-center gap-2">
                        <span class="text-sm font-semibold text-[var(--oc-text)] truncate">
                          {{ displayEntryTitle(item) }}
                        </span>
                        <ModrinthIcon v-if="item.modrinth || item.modrinthProjectId" class="w-3.5 h-3.5 flex-shrink-0 text-[var(--oc-text-secondary)] fill-current opacity-80" />
                        <CurseforgeIcon v-else-if="item.curseforge || item.curseforgeProjectId" class="w-3.5 h-3.5 flex-shrink-0 text-[var(--oc-text-secondary)] fill-current opacity-80" />
                      </div>
                      <div class="text-xs text-[var(--oc-text-secondary)] line-clamp-1 mt-0.5">
                        {{ displayEntryDescription(item) }}
                      </div>
                    </div>
                    <div class="hidden sm:flex flex-col items-end flex-shrink-0 text-right mr-2">
                      <span class="text-xs font-medium text-[var(--oc-text)]">
                        {{ item.downloadCount ? formatDownloads(item.downloadCount) : '' }}
                      </span>
                      <span class="text-[11px] text-[var(--oc-text-secondary)]">
                        by {{ item.author || 'Unknown' }}
                      </span>
                    </div>
                    <span
                      v-if="item.installed.length > 0"
                      class="oc-installed-pill flex-shrink-0"
                    >
                      <v-icon size="13">check</v-icon>
                      <span>{{ t('shared.installed') }}</span>
                    </span>
                    <button
                      v-else
                      type="button"
                      data-testid="market-item-install"
                      class="oc-install-mini flex-shrink-0"
                      :disabled="!!installingIds[item.id]"
                      @click.stop="onQuickCardInstall(item)"
                    >
                      <v-progress-circular
                        v-if="installingIds[item.id]"
                        indeterminate
                        size="12"
                        width="2"
                      />
                      <v-icon v-else size="13">add</v-icon>
                      <span>{{ t('shared.install') }}</span>
                    </button>
                  </div>
                </div>
              </template>

              <!-- Unsupported Results -->
              <template v-if="remoteUnsupportedEntries.length > 0">
                <div class="text-[11px] font-bold uppercase tracking-wider text-[var(--oc-text-secondary)] mt-3 mb-2 opacity-75">
                  {{ localizedTexts.mod.unsupported }} ({{ remoteUnsupportedEntries.length }})
                </div>
                <div class="flex flex-col gap-2 pb-4 opacity-70">
                  <div
                    v-for="item in remoteUnsupportedEntries"
                    :key="`unsup-${item.id}`"
                    role="button"
                    tabindex="0"
                    class="oc-list-row"
                    @click="onSelectModEntry($event, item)"
                    @keydown.enter.prevent="onSelectModEntry($event, item)"
                  >
                    <div class="oc-list-row__icon">
                      <img
                        v-fallback-img="BuiltinImages.unknownServer"
                        :src="item.icon || BuiltinImages.unknownServer"
                        :alt="displayEntryTitle(item)"
                        loading="lazy"
                        class="w-full h-full object-cover rounded-[8px]"
                      >
                    </div>
                    <div class="flex-1 min-w-0">
                      <div class="text-sm font-semibold text-[var(--oc-text)] truncate">
                        {{ displayEntryTitle(item) }}
                      </div>
                      <div class="text-xs text-[var(--oc-text-secondary)] line-clamp-1">
                        {{ displayEntryDescription(item) }}
                      </div>
                    </div>
                    <span class="text-[11px] text-[var(--oc-text-secondary)] flex-shrink-0">
                      {{ t('modrinth.environments.unsupported') }}
                    </span>
                  </div>
                </div>
              </template>

              <!-- Load More Button -->
              <div v-if="source === 'remote' && browseEntries.length > 0" class="flex justify-center pt-2 pb-6">
                <button
                  type="button"
                  class="oc-btn-secondary h-9 px-5 text-xs font-medium inline-flex items-center gap-2 cursor-pointer"
                  :disabled="loading"
                  @click="onLoad"
                >
                  <v-progress-circular v-if="loading" indeterminate size="14" width="2" />
                  <span>{{ loading ? 'Loading...' : 'Load More Mods' }}</span>
                </button>
              </div>
            </template>
          </template>
        </div>
      </div>
    </template>

    <!-- Modloader Setup Wizard Dialog -->
    <v-dialog v-model="wizardModel" width="560">
      <div class="rounded-[14px] border border-[var(--oc-border)] bg-[var(--oc-page-elevated)] p-5 text-[var(--oc-text)] shadow-2xl">
        <div class="text-base font-bold">{{ localizedTexts.mod.noModLoaderHint }}</div>
        <div class="text-xs text-[var(--oc-text-secondary)] mt-1 mb-4">
          {{ localizedTexts.mod.modloaderSelectHint }}
        </div>
        <div class="flex flex-col gap-2">
          <button
            v-for="i of wizardModItems"
            :key="i.title"
            type="button"
            class="flex items-center gap-3 p-3 rounded-[10px] border border-[var(--oc-border)] bg-[var(--oc-card)] hover:border-[var(--oc-border-hover)] text-left cursor-pointer transition-colors"
            @click="i.onSelect"
          >
            <img :src="i.icon" alt="" class="w-9 h-9 rounded-lg object-contain flex-shrink-0">
            <div class="min-w-0 flex-1">
              <div class="text-sm font-semibold text-[var(--oc-text)]">{{ i.title }}</div>
              <div class="text-xs text-[var(--oc-text-secondary)] truncate">{{ i.url }}</div>
            </div>
            <v-icon size="16" class="text-[var(--oc-text-secondary)]">chevron_right</v-icon>
          </button>
        </div>
        <v-alert v-if="wizardError" type="error" class="mt-3" density="compact">
          <span v-if="'loader' in wizardError">
            {{ localizedTexts.mod.modloaderSelectNotSupported }}
          </span>
          <div v-else>
            {{ wizardError.message }}
          </div>
        </v-alert>
      </div>
    </v-dialog>

    <ModDuplicatedDialog />
    <ModIncompatibileDialog />
  </div>
</template>

<script lang="ts" setup>
import AppCollectionInstallAll from '@/components/AppCollectionInstallAll.vue'
import AppCollectionList from '@/components/AppCollectionList.vue'
import AppLocalCollectionList from '@/components/AppLocalCollectionList.vue'
import CurseforgeIcon from '@/components/CurseforgeIcon.vue'
import Hint from '@/components/Hint.vue'
import HorizonModsPanel from '@/components/HorizonModsPanel.vue'
import type { ProjectDependent } from '@/components/MarketProjectDetail.vue'
import MarketProjectDetailCurseforge from '@/components/MarketProjectDetailCurseforge.vue'
import MarketProjectDetailModrinth from '@/components/MarketProjectDetailModrinth.vue'
import ModOneClientCard from '@/components/ModOneClientCard.vue'
import ModOneClientDetailHost from '@/components/ModOneClientDetailHost.vue'
import ModrinthIcon from '@/components/ModrinthIcon.vue'
import { useService } from '@/composables'
import { ContextMenuItem } from '@/composables/contextMenu'
import { kCurseforgeCategories, useCurseforgeCategoryI18n } from '@/composables/curseforge'
import { kCurseforgeInstaller, useCurseforgeInstaller } from '@/composables/curseforgeInstaller'
import { useDialog } from '@/composables/dialog'
import { getDropFilePaths, useGlobalDrop } from '@/composables/dropHandler'
import { kInstance } from '@/composables/instance'
import { kInstanceDefaultSource } from '@/composables/instanceDefaultSource'
import { kInstanceModsContext } from '@/composables/instanceMods'
import { kLocalizedContent, useLocalizedContentControl } from '@/composables/localizedContent'
import { MARKET_PAGE_SIZE_OPTIONS, useMarketPageSize } from '@/composables/marketPageSize'
import { ArtifactLoader, resolveArtifactModrinthDependencies } from '@/composables/modArtifactDependencies'
import { kModDependenciesCheck } from '@/composables/modDependenciesCheck'
import { ProjectGroup, useModGroups } from '@/composables/modGroup'
import { kModLibCleaner } from '@/composables/modLibCleaner'
import { kModrinthTags } from '@/composables/modrinth'
import { kModrinthAuthenticatedAPI } from '@/composables/modrinthAuthenticatedAPI'
import { kModrinthInstaller, useModrinthInstaller } from '@/composables/modrinthInstaller'
import { useModsSearch } from '@/composables/modSearch'
import { kModUpgrade } from '@/composables/modUpgrade'
import { useModWizard } from '@/composables/modWizard'
import { usePresence } from '@/composables/presence'
import { useProjectInstall } from '@/composables/projectInstall'
import { useQuery } from '@/composables/query'
import { kCompact } from '@/composables/scrollTop'
import { kSearchModel, ModLoaderFilter } from '@/composables/search'
import { kSettingsState } from '@/composables/setting'
import { useSortByItems } from '@/composables/sortBy'
import { useToggleCategories } from '@/composables/toggleCategories'
import { useTutorial } from '@/composables/tutorial'
import { useMinecraftVersions } from '@/composables/version'
import { BuiltinImages } from '@/constant'
import { vFallbackImg } from '@/directives/fallbackImage'
import { vSharedTooltip } from '@/directives/sharedTooltip'
import { basename } from '@/util/basename'
import { clientModrinthV2 } from '@/util/clients'
import { getSelectableGameVersionIds } from '@/util/gameVersion'
import { injection } from '@/util/inject'
import { hasMarketSelectionContent, isMarketMultiSelectionClick, updateMarketSelection } from '@/util/marketSelection'
import { ModFile, getModDependents } from '@/util/mod'
import { flattenVisibleModGroups, isProjectInModGroup } from '@/util/modGroupFilter'
import { ProjectEntry, ProjectFile } from '@/util/search'
import { getExpectedSize } from '@/util/size'
import { playInstallPackSound, playTabSwitchSound } from '@/util/uiAudio'
import { useDebounceFn, useLocalStorage } from '@vueuse/core'
import { isHorizonInstance } from '@xmcl/instance'
import { InstanceModsServiceKey, normalizeModFileName } from '@xmcl/runtime-api'
import ModDetailOptifine from './ModDetailOptifine.vue'
import ModDetailResource from './ModDetailResource.vue'
import ModDuplicatedDialog from './ModDuplicatedDialog.vue'
import ModGroupEntryItem from './ModGroupEntryItem.vue'
import ModIncompatibileDialog from './ModIncompatibileDialog.vue'

const { t } = useI18n()
const { runtime, path, instance } = injection(kInstance)
const isHorizon = computed(() => isHorizonInstance(instance.value))

const searchModel = injection(kSearchModel)
const {
  keyword,
  modrinthCategories,
  curseforgeCategory,
  modLoader,
  gameVersion,
  currentView,
  source,
  isCurseforgeActive,
  isModrinthActive,
  sort,
  selectedCollection,
  modrinthEnvironment,
} = searchModel

const {
  mods,
  conflicted,
  revalidate,
  compatibility,
  loaderIncompatibilities,
  enable,
  disable,
  isValidating,
} = injection(kInstanceModsContext)

const getProjectDependents = (installedFiles: ProjectEntry['installed'] | undefined): ProjectDependent[] =>
  getModDependents(installedFiles, mods.value, modLoader.value)
const { state: settingsState } = injection(kSettingsState)
const modrinthAPI = injection(kModrinthAuthenticatedAPI)

const {
  error,
  loading,
  items,
  collectionItems,
  effect,
  denseView,
  sortBy,
  groupInstalled,
  localFilter,
  loadMore,
  totalAvailable,
} = useModsSearch(path, runtime, mods, isValidating, settingsState, modrinthAPI, searchModel)

effect()

const {
  effect: onDependenciesEffect,
  installation: dependenciesToUpdate,
  refresh: checkDependencies,
  refreshing: checkingDependencies,
  apply: installDependencies,
  installing: installingDependencies,
} = injection(kModDependenciesCheck)
onDependenciesEffect()

const {
  unusedMods,
  refresh: scanUnusedMods,
  refreshing: scanningUnusedMods,
  apply: onCleanUnused,
} = injection(kModLibCleaner)

const {
  plans,
  error: upgradeError,
  skipVersion,
  releaseOnly,
  upgradePolicy,
  refresh: checkUpgrade,
  refreshing: checkingUpgrade,
  upgrade,
  upgrading,
} = injection(kModUpgrade)

function onCheckUpgrade() {
  checkUpgrade({
    skipVersion: skipVersion.value,
    releaseOnly: releaseOnly.value,
    policy: upgradePolicy.value as any,
  })
}

const localizedTexts = computed(() =>
  markRaw({
    mod: {
      duplicatedDetected: t('mod.duplicatedDetected', { count: Object.keys(conflicted.value).length }),
      noModLoaderHint: t('mod.noModLoaderHint'),
      modloaderSelectHint: t('mod.modloaderSelectHint'),
      modloaderSelectNotSupported: t('mod.modloaderSelectNotSupported'),
      search: t('modInstall.search'),
      unsupported: t('modrinth.environments.unsupported'),
    },
  }),
)

// Persisted layout modes for Installed vs Browse (matching OneLauncher defaults)
const localViewMode = useLocalStorage<'list' | 'grid'>('mod-oneclient-local-layout', 'list', { writeDefaults: false })
const browseViewMode = useLocalStorage<'list' | 'grid'>('mod-oneclient-browse-layout', 'grid', { writeDefaults: false })
const activeViewMode = computed<'list' | 'grid'>(() =>
  isLocalView.value ? localViewMode.value : browseViewMode.value,
)
function setActiveViewMode(mode: 'list' | 'grid') {
  if (isLocalView.value) {
    localViewMode.value = mode
  } else {
    browseViewMode.value = mode
  }
}

const isLocalView = computed(() => currentView.value === 'local')

function setMode(next: 'local' | 'remote' | 'favorite') {
  playTabSwitchSound()
  source.value = next
  if (next === 'favorite') {
    modrinthAPI.interact({ silent: true })
  }
}

// Browse provider switcher
type BrowseProvider = 'all' | 'modrinth' | 'curseforge'
const activeBrowseProvider = computed<BrowseProvider>(() => {
  if (isModrinthActive.value && !isCurseforgeActive.value) return 'modrinth'
  if (!isModrinthActive.value && isCurseforgeActive.value) return 'curseforge'
  return 'all'
})
function setBrowseProvider(p: BrowseProvider) {
  if (p === 'all') {
    isModrinthActive.value = true
    isCurseforgeActive.value = true
  } else if (p === 'modrinth') {
    isModrinthActive.value = true
    isCurseforgeActive.value = false
    curseforgeCategory.value = undefined
  } else {
    isModrinthActive.value = false
    isCurseforgeActive.value = true
    modrinthCategories.value = []
  }
}

// Modloader & Minecraft versions for Browse toolbar
const { versions } = useMinecraftVersions()
const versionIds = computed(() =>
  getSelectableGameVersionIds(versions.value.map(v => v.id), gameVersion.value),
)
const gameVersionModel = computed({
  get: () => gameVersion.value || '',
  set: (v: string) => { gameVersion.value = v },
})
const browseLoaderOptions = [
  { value: ModLoaderFilter.fabric, label: 'Fabric' },
  { value: ModLoaderFilter.forge, label: 'Forge' },
  { value: ModLoaderFilter.neoforge, label: 'NeoForge' },
  { value: ModLoaderFilter.quilt, label: 'Quilt' },
]
const browseLoaderModel = computed({
  get: () => modLoader.value || '',
  set: (v: string) => { modLoader.value = v || undefined },
})
const sortByItems = useSortByItems()
const { pageSize } = useMarketPageSize()

// Categories for Browse Left Sidebar
const { categories: rawModrinthCats } = injection(kModrinthTags)
const { categories: rawCurseforgeCats } = injection(kCurseforgeCategories)
const tCategory = useCurseforgeCategoryI18n()

interface SidebarCategoryItem {
  key: string
  provider: 'modrinth' | 'curseforge'
  id: string
  text: string
  iconHTML?: string
  iconUrl?: string
}

const browseSidebarCategories = computed<SidebarCategoryItem[]>(() => {
  if (activeBrowseProvider.value === 'curseforge') {
    const parent = (rawCurseforgeCats.value ?? []).find(c => c.slug === 'mc-mods' && c.isClass)
      ?? (rawCurseforgeCats.value ?? []).find(c => c.slug === 'mc-mods')
    if (!parent) return []
    return (rawCurseforgeCats.value ?? [])
      .filter(c => c.parentCategoryId === parent.id)
      .map(c => ({
        key: `cf-${c.id}`,
        provider: 'curseforge' as const,
        id: c.id.toString(),
        text: tCategory(c.name),
        iconUrl: c.iconUrl,
      }))
  }
  return rawModrinthCats.value
    .filter(c => c.project_type === 'mod')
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

function isBrowseCategorySelected(cat: SidebarCategoryItem) {
  return cat.provider === 'modrinth'
    ? modrinthCategories.value.includes(cat.id)
    : curseforgeCategory.value === Number(cat.id)
}

function toggleBrowseCategory(cat: SidebarCategoryItem) {
  if (cat.provider === 'modrinth') {
    modrinthCategories.value = modrinthCategories.value.includes(cat.id)
      ? modrinthCategories.value.filter(c => c !== cat.id)
      : [...modrinthCategories.value, cat.id]
  } else {
    const idNum = Number(cat.id)
    curseforgeCategory.value = curseforgeCategory.value === idNum ? undefined : idNum
  }
}

function clearCategoriesOnly() {
  modrinthCategories.value = []
  curseforgeCategory.value = undefined
}

const activeBrowseFilterChips = computed(() => {
  const chips: Array<{ key: string; label: string; kind: 'query' | 'mr-cat' | 'cf-cat' | 'side'; value?: string }> = []
  if (keywordBuffer.value) {
    chips.push({ key: 'q', label: `"${keywordBuffer.value}"`, kind: 'query' })
  }
  for (const c of modrinthCategories.value) {
    chips.push({ key: `mr-${c}`, label: t(`modrinth.categories.${c}`, c), kind: 'mr-cat', value: c })
  }
  if (curseforgeCategory.value !== undefined) {
    const found = (rawCurseforgeCats.value ?? []).find(c => c.id === curseforgeCategory.value)
    chips.push({ key: `cf-${curseforgeCategory.value}`, label: found ? tCategory(found.name) : `Cat #${curseforgeCategory.value}`, kind: 'cf-cat' })
  }
  if (modrinthEnvironment.value) {
    chips.push({ key: `env-${modrinthEnvironment.value}`, label: `Side: ${modrinthEnvironment.value}`, kind: 'side' })
  }
  return chips
})

const browseHasFilters = computed(() => activeBrowseFilterChips.value.length > 0)

function removeBrowseFilterChip(chip: { kind: 'query' | 'mr-cat' | 'cf-cat' | 'side'; value?: string }) {
  if (chip.kind === 'query') keywordBuffer.value = ''
  else if (chip.kind === 'mr-cat' && chip.value) modrinthCategories.value = modrinthCategories.value.filter(c => c !== chip.value)
  else if (chip.kind === 'cf-cat') curseforgeCategory.value = undefined
  else if (chip.kind === 'side') modrinthEnvironment.value = ''
}

function resetBrowseFilters() {
  keywordBuffer.value = ''
  modrinthCategories.value = []
  curseforgeCategory.value = undefined
  modrinthEnvironment.value = ''
}

// Local Filter & Organization
const MODLOADER_FILTER_MAP: Record<string, string> = {
  forgeOnly: 'forge',
  neoforgeOnly: 'neoforge',
  fabricOnly: 'fabric',
  quiltOnly: 'quilt',
}
const MODLOADER_FILTERS = Object.keys(MODLOADER_FILTER_MAP)

const localLoaderModel = computed({
  get: () => (MODLOADER_FILTERS.includes(localFilter.value) ? localFilter.value : ''),
  set: (v: string) => { localFilter.value = (v || '') as any },
})

function onUpdateLocalFilter(filter: string | undefined) {
  localFilter.value = (filter ?? '') as any
}

function resetLocalFilters() {
  localFilter.value = '' as any
  keywordBuffer.value = ''
}

const loaderIncompatSet = computed(() => new Set(loaderIncompatibilities.value.map(issue => issue.file)))
function isIncompatible(p: ProjectEntry<ModFile>) {
  const installed = p.installed?.[0]
  const modId = installed?.modId
  if (!modId) return false
  if (loaderIncompatSet.value.has(installed.fileName)) return true
  const compatItems = compatibility.value[modId]
  if (!compatItems) return false
  return compatItems.some(i => i.compatible !== true)
}

function matchesModLoaderFilter(item: ProjectEntry<ModFile>, filterValue: string): boolean {
  const mod = item.installed?.[0]
  if (!mod) return true
  const targetLoader = MODLOADER_FILTER_MAP[filterValue]
  return targetLoader ? (mod.modLoaders || []).includes(targetLoader) : true
}

const {
  localGroupedItems,
  groupCollapsedState,
  updateGroupSetting,
  toggleGroupPin,
  ungroup,
  ungroupAll,
  autoCategorizeMods,
  group,
  addToGroup,
  isInGroup,
  getGroupColor,
  getContextMenuItemsForGroup,
  groups,
  groupsRaw,
  groupModCounts,
  syncGroupRules,
  applySharedGroupRules,
  isAllCollapsed,
  toggleCollapseAll,
} = useModGroups(isLocalView, path, items, sortBy)

function onAutoCategorize() {
  autoCategorizeMods()
}

function enableAll(grp: ProjectGroup<ModFile>) {
  const files = grp.projects.map(p => p.installed?.[0]?.path).filter((p): p is string => Boolean(p))
  enable({ path: path.value, files })
}

function disableAll(grp: ProjectGroup<ModFile>) {
  const files = grp.projects.map(p => p.installed?.[0]?.path).filter((p): p is string => Boolean(p))
  disable({ path: path.value, files })
}

function handleModDropOnFolder({ fileName, groupName }: { fileName: string; groupName: string }) {
  if (!fileName || !groupName) return
  addToGroup([fileName], groupName)
}

function handleModDropOnMod({
  sourceFileName,
  targetFileName,
  targetTitle,
}: {
  sourceFileName: string
  targetFileName: string
  targetTitle: string
}) {
  if (!sourceFileName || !targetFileName || sourceFileName === targetFileName) return
  const normSource = normalizeModFileName(sourceFileName)
  const normTarget = normalizeModFileName(targetFileName)
  const currentGroups = groupsRaw.value ?? {}
  const targetGroupName = Object.entries(currentGroups).find(([_, g]) =>
    g.files.some(f => normalizeModFileName(f) === normTarget),
  )?.[0]
  const sourceGroupName = Object.entries(currentGroups).find(([_, g]) =>
    g.files.some(f => normalizeModFileName(f) === normSource),
  )?.[0]

  if (targetGroupName) {
    addToGroup([sourceFileName], targetGroupName)
  } else if (sourceGroupName) {
    addToGroup([targetFileName], sourceGroupName)
  } else {
    const cleanTitle = (targetTitle || 'Mods').trim()
    const baseName = `Folder (${cleanTitle})`
    let folderName = baseName
    let counter = 2
    while (groups.value.includes(folderName)) {
      folderName = `${baseName} ${counter++}`
    }
    group([sourceFileName, targetFileName], folderName)
  }
}

const groupedItems = computed(() => {
  const result = items.value
  const installationSet = new Set(dependenciesToUpdate.value.map(([_, file]) => basename(file.path)))
  const unusedSet = new Set(unusedMods.value.map((file) => basename(file.path, '/')))

  const matchesLocalFilter = (item: ProjectEntry<ModFile>) => {
    if (localFilter.value === 'disabledOnly' && !item.disabled) return false
    if (localFilter.value === 'incompatibleOnly' && !isIncompatible(item)) return false
    if (localFilter.value === 'hasUpdateOnly' && !plans.value[item.id]) return false
    const installed = item.installed[0]
    if (installed && localFilter.value === 'dependenciesInstallOnly' && !installationSet.has(basename(installed.path))) return false
    if (installed && localFilter.value === 'unusedOnly' && !unusedSet.has(basename(installed.path))) return false
    if (MODLOADER_FILTERS.includes(localFilter.value) && !matchesModLoaderFilter(item, localFilter.value)) return false
    return true
  }

  if (isLocalView.value) {
    return flattenVisibleModGroups(
      localGroupedItems.value,
      matchesLocalFilter,
      groupCollapsedState.value,
    ).map(item => ('projects' in item ? markRaw(item) : item))
  }

  const transformed: Array<ProjectEntry<ModFile> | string> = []
  let rest = result
  if (groupInstalled.value === 'hide') {
    rest = rest.filter(i => i.installed.length === 0)
  } else if (groupInstalled.value === 'group') {
    const [installedList, uninstalledList] = rest.reduce(
      (acc, i) => {
        if (i.installed.length > 0) acc[0].push(i)
        else acc[1].push(i)
        return acc
      },
      [[], []] as [ProjectEntry<ModFile>[], ProjectEntry<ModFile>[]],
    )
    transformed.push(...installedList)
    rest = uninstalledList
  }

  const [supported, unsupported] = rest.reduce(
    (acc, i) => {
      if (!i.unsupported) acc[0].push(i)
      else acc[1].push(i)
      return acc
    },
    [[], []] as [ProjectEntry<ModFile>[], ProjectEntry<ModFile>[]],
  )

  return [
    ...transformed,
    ...(supported.length > 0 ? ['search', ...supported] : []),
    ...(unsupported.length > 0 ? ['unsupported' as string, ...unsupported] : []),
  ]
})

function isGroupEntry(entry: unknown): entry is ProjectGroup<ModFile> {
  return typeof entry === 'object' && entry !== null && 'projects' in entry
}

function isProjectEntry(entry: unknown): entry is ProjectEntry<ModFile> {
  return typeof entry === 'object' && entry !== null && 'id' in entry
}

function entryKey(entry: unknown): string {
  if (isGroupEntry(entry)) return `folder-${entry.name}-${entry.projects.length}-${entry.color}-${entry.icon}-${entry.pinned}`
  if (isProjectEntry(entry)) return `item-${entry.id}`
  return `marker-${String(entry)}`
}

// Local grid view grouped into sections so folders render full-width above their child grid cards
const localGridSections = computed(() => {
  const sections: Array<{ key: string; group?: ProjectGroup<ModFile>; projects: ProjectEntry<ModFile>[] }> = []
  let current: { key: string; group?: ProjectGroup<ModFile>; projects: ProjectEntry<ModFile>[] } | null = null

  for (const entry of groupedItems.value) {
    if (isGroupEntry(entry)) {
      current = { key: `sec-${entry.name}`, group: entry, projects: [] }
      sections.push(current)
    } else if (isProjectEntry(entry)) {
      if (!current) {
        current = { key: `sec-root-${sections.length}`, projects: [] }
        sections.push(current)
      }
      current.projects.push(entry)
    }
  }
  return sections
})

// Browse & Collections split entries
const browseEntries = computed(() => groupedItems.value.filter(isProjectEntry))
const remoteInstalledEntries = computed(() => {
  if (groupInstalled.value !== 'group') return [] as ProjectEntry<ModFile>[]
  return browseEntries.value.filter(i => i.installed.length > 0)
})
const remoteSupportedEntries = computed(() => {
  const installedSet = new Set(remoteInstalledEntries.value.map(i => i.id))
  return browseEntries.value.filter(i => !i.unsupported && !installedSet.has(i.id))
})
const remoteUnsupportedEntries = computed(() => browseEntries.value.filter(i => i.unsupported))

// Badges & counts
const disabledCount = computed(() => mods.value.filter(m => !m.enabled).length)
const updateCount = computed(() => Object.keys(plans.value).length)
const incompatibleCount = computed(() => items.value.filter(isIncompatible).length)
const updateErrorMessage = computed(() => (upgradeError.value ? (upgradeError.value as any).message : ''))
const showInstallAll = computed(() => source.value === 'favorite')

// Localized title/desc helpers for Browse cards
const { isEnabled: localizedContentEnabled } = inject(kLocalizedContent, useLocalizedContentControl())
function displayEntryTitle(item: ProjectEntry) {
  return (localizedContentEnabled.value ? item.localizedTitle : '') || item.title
}
function displayEntryDescription(item: ProjectEntry) {
  return (localizedContentEnabled.value ? item.localizedDescription : '') || item.description || ''
}
function getBannerUrl(item: ProjectEntry) {
  return item.modrinth?.gallery?.[0] || item.curseforge?.screenshots?.[0]?.thumbnailUrl || ''
}
function formatDownloads(n?: number) {
  if (!n) return '0'
  return getExpectedSize(n, '')
}

// Selection & detail state
const selectedId = useQuery('id')
const selectedItem = computed(() => {
  if (!selectedId.value) return undefined
  return items.value.find(i => i.id === selectedId.value)
})
const hasSelectedContent = computed(() => hasMarketSelectionContent(selectedId.value, selectedItem.value))
const selectedModrinthId = computed(() => {
  if (selectedId.value?.startsWith('modrinth:')) return selectedId.value.substring('modrinth:'.length)
  return selectedItem.value?.modrinthProjectId || selectedItem.value?.modrinth?.project_id || ''
})
const selectedCurseforgeId = computed(() => {
  if (selectedId.value?.startsWith('curseforge:')) return Number(selectedId.value.substring('curseforge:'.length))
  return selectedItem.value?.curseforgeProjectId || selectedItem.value?.curseforge?.id || undefined
})

const detailTitle = computed(() =>
  selectedItem.value ? displayEntryTitle(selectedItem.value) : (selectedModrinthId.value || (selectedCurseforgeId.value ? `#${selectedCurseforgeId.value}` : 'Mod Details')),
)
const detailProviderLabel = computed(() => {
  if (shouldShowModrinth(selectedItem.value, selectedModrinthId.value, selectedCurseforgeId.value)) return 'Modrinth'
  if (shouldShowCurseforge(selectedItem.value, selectedModrinthId.value, selectedCurseforgeId.value)) return 'CurseForge'
  return 'Local Mod'
})

function closeDetail() {
  selectedId.value = ''
}

const defaultSource = injection(kInstanceDefaultSource)
const shouldShowModrinth = (
  item: undefined | ProjectEntry,
  mrId: string,
  cfId: number | undefined,
) => {
  if (item?.modrinth) return true
  if (item?.curseforge) return false
  const hasMr = item?.modrinth || mrId
  if (!hasMr) return false
  const hasCf = item?.curseforge || cfId
  if (defaultSource.value === 'curseforge' && hasCf) return false
  return true
}
const shouldShowCurseforge = (
  item: undefined | ProjectEntry,
  mrId: string,
  cfId: number | undefined,
) => {
  if (item?.curseforge) return true
  const hasCf = item?.curseforge || cfId
  if (!hasCf) return false
  const hasMr = item?.modrinth || mrId
  if (defaultSource.value === 'modrinth' && hasMr) return false
  return true
}
function switchDetailSource(target: 'modrinth' | 'curseforge') {
  defaultSource.value = target
  if (target === 'modrinth' && selectedModrinthId.value) {
    selectedId.value = `modrinth:${selectedModrinthId.value}`
  } else if (target === 'curseforge' && selectedCurseforgeId.value) {
    selectedId.value = `curseforge:${selectedCurseforgeId.value}`
  }
}

const isModProject = (v: ProjectEntry<ProjectFile> | undefined): v is ProjectEntry<ModFile> & { files: ModFile[] } =>
  !!v?.files
const isOptifineProject = (v: ProjectEntry<ProjectFile> | undefined) =>
  v?.id === 'OptiFine'

const getModrinthUpgradeVersion = (projectId: string) => {
  const plan = plans.value[projectId]
  return plan && 'version' in plan ? plan.version : undefined
}
const getInstalledModrinth = (projectId: string) => mods.value.filter(m => m.modrinth?.projectId === projectId)
const getInstalledCurseforge = (modId: number | undefined) => mods.value.filter(m => m.curseforge?.projectId === modId)

const { show: showDuplicatedDialog } = useDialog('mod-duplicated')
const { show: showGroupSelectDialog } = useDialog('mod-group-select')

const route = useRoute()
const { replace } = useRouter()

function onGroupCollapse(grp: ProjectGroup<ModFile>, collapsed: boolean) {
  groupCollapsedState.value = { ...groupCollapsedState.value, [grp.name]: collapsed }
  if (collapsed && isProjectInModGroup(grp, route.query.id as string | undefined)) {
    const query = { ...route.query }
    delete query.id
    replace({ query })
  }
}

// Multi-selection state & handlers
const itemHeight = computed(() => (denseView.value ? 48 : 84))
const selections = ref({} as Record<string, boolean>)
provide('selections', selections)
const selectionMode = ref(false)
const anchorId = ref<string | undefined>()

const installedEntryItems = computed(() =>
  items.value.filter(i => i.installed.length > 0),
)
const selectedPathsCount = computed(() =>
  Object.values(selections.value).filter(Boolean).length,
)

function onUpdateSelectionMode(v: boolean) {
  selectionMode.value = v
  if (!v) {
    selections.value = {}
    anchorId.value = undefined
  } else {
    anchorId.value = selectedId.value || undefined
  }
}
watch(isLocalView, (local) => {
  if (!local) onUpdateSelectionMode(false)
})

function onSelectModEntry(event: MouseEvent | KeyboardEvent, item: ProjectEntry<ModFile>) {
  const modifiers = { ctrlKey: event.ctrlKey, metaKey: event.metaKey, shiftKey: event.shiftKey }
  if (
    isLocalView.value
    && item.installed?.length > 0
    && isMarketMultiSelectionClick(selectionMode.value, true, modifiers)
  ) {
    if (!selectionMode.value) selectionMode.value = true
    const next = updateMarketSelection(
      groupedItems.value,
      item.id,
      selectedId.value || undefined,
      anchorId.value,
      selections.value,
      modifiers,
    )
    selections.value = next.selections
    anchorId.value = next.anchorId
    return
  }
  selections.value = {}
  selectedId.value = selectedId.value === item.id ? '' : item.id
  anchorId.value = selectedId.value || undefined
}

function toggleSelectAllLocal() {
  const target = installedEntryItems.value
  if (selectedPathsCount.value > 0 && selectedPathsCount.value === target.length) {
    selections.value = {}
    return
  }
  const next: Record<string, boolean> = {}
  for (const item of target) {
    next[item.id] = true
  }
  selections.value = next
}

function getSelectedModFiles(): ModFile[] {
  const selectedKeys = new Set(Object.keys(selections.value).filter(k => selections.value[k]))
  return items.value
    .filter(i => selectedKeys.has(i.id))
    .flatMap(v => v.installed)
}

function bulkSetEnabled(en: boolean) {
  const modPaths = getSelectedModFiles().map(f => f.path)
  if (!modPaths.length) return
  if (en) enable({ path: path.value, files: modPaths })
  else disable({ path: path.value, files: modPaths })
}

function bulkUninstallSelected() {
  const modPaths = getSelectedModFiles().map(f => f.path)
  if (!modPaths.length) return
  uninstall({ path: path.value, files: modPaths })
  onUpdateSelectionMode(false)
}

function bulkGroupSelected() {
  const fileNames = getSelectedModFiles().map(f => f.fileName)
  if (!fileNames.length) return
  showGroupDialog(fileNames)
}

function showGroupDialog(fileNames: string[]) {
  showGroupSelectDialog({
    groups: groupsRaw.value,
    groupModCounts: groupModCounts.value,
    onSelect: (groupName: string | null, newName?: string) => {
      if (groupName) addToGroup(fileNames, groupName)
      else if (newName) group(fileNames, newName)
    },
    onApplyShared: () => applySharedGroupRules(),
  })
}

const getContextMenuItems = (proj: ProjectEntry<ModFile>) => {
  const result = [] as ContextMenuItem[]
  const selectMultiple = selectedPathsCount.value > 1
  if (!selectMultiple) {
    result.push(...getContextMenuItemsForGroup(proj, showGroupDialog))
    return result
  }
  const files = getSelectedModFiles()
  const allEnabled = files.every(v => v.enabled)
  const modPaths = files.map(v => v.path)
  const text = t('mod.mods', { count: selectedPathsCount.value })
  result.push({
    text: t('delete.name', { name: text }),
    icon: 'delete',
    color: 'error',
    onClick: () => uninstall({ path: path.value, files: modPaths }),
  })
  result.push({
    text: allEnabled ? `${t('shared.disable')} ${text}` : `${t('shared.enable')} ${text}`,
    icon: allEnabled ? 'flash_off' : 'flash_on',
    color: 'grey',
    onClick: () => {
      if (allEnabled) disable({ path: path.value, files: modPaths })
      else enable({ path: path.value, files: modPaths })
    },
  })
  if (isLocalView.value) {
    result.push({
      text: t('mod.group'),
      icon: 'label',
      onClick: () => showGroupDialog(files.map(v => v.fileName)),
    })
  }
  return result
}

// Mod service & installer actions
const { install, uninstall, resolveFromMarket } = useService(InstanceModsServiceKey)
const onUninstall = (f: ProjectFile[], _path?: string) => {
  uninstall({ path: _path ?? path.value, files: f.map(file => file.path) }).then(() => {
    setTimeout(revalidate, 1500)
  })
}
const onEnable = async (f: ProjectFile, _path?: string) => {
  if (await wizardHandleOnEnable(f as ModFile, _path || path.value)) return
  enable({ path: _path ?? path.value, files: [f.path] }).then(() => {
    setTimeout(revalidate, 1500)
  })
}
const onDisable = (f: ProjectFile, _path?: string) => {
  disable({ path: _path ?? path.value, files: [f.path] }).then(() => {
    setTimeout(revalidate, 1500)
  })
}

const toggleCategory = useToggleCategories(modrinthCategories)
const { wizardModel, onInstallModRuntime, wizardHandleOnEnable, wizardError, wizardModItems } = useModWizard()

const resolveArtifactDependencies = (url: string | undefined, selectedProjects: Set<string>, loaders: string[]) => {
  const loader = loaders.find((value): value is ArtifactLoader => ['forge', 'neoforge', 'fabric', 'quilt'].includes(value))
  return resolveArtifactModrinthDependencies({
    url,
    loader,
    minecraft: runtime.value.minecraft,
    installedMods: mods.value,
    selectedProjects,
    client: clientModrinthV2,
  })
}

const modrinthInstaller = useModrinthInstaller(
  path,
  runtime,
  mods,
  resolveFromMarket,
  onInstallModRuntime,
  resolveArtifactDependencies,
)
provide(kModrinthInstaller, modrinthInstaller)

const curseforgeInstaller = useCurseforgeInstaller(
  path,
  runtime,
  mods,
  resolveFromMarket,
  onInstallModRuntime,
  resolveArtifactDependencies,
)
provide(kCurseforgeInstaller, curseforgeInstaller)

const onInstallProject = useProjectInstall(
  runtime,
  modLoader,
  curseforgeInstaller,
  modrinthInstaller,
  (file) => {
    install({ path: path.value, files: [file.path] })
  },
)

const installingIds = reactive<Record<string, boolean>>({})
async function onQuickCardInstall(item: ProjectEntry) {
  if (installingIds[item.id]) return
  installingIds[item.id] = true
  try {
    await onInstallProject(item)
    playInstallPackSound()
  } finally {
    setTimeout(() => {
      installingIds[item.id] = false
    }, 600)
  }
}

async function importLocalModJars() {
  const { canceled, filePaths } = await windowController.showOpenDialog({
    title: t('mod.mods', { count: 2 }),
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Minecraft Mods', extensions: ['jar', 'zip'] }],
  })
  if (!canceled && filePaths.length > 0) {
    await install({ path: path.value, files: filePaths })
  }
}

const { dragover } = useGlobalDrop({
  onDrop: async (dropEvent) => {
    const paths = getDropFilePaths(dropEvent.files)
    if (paths.length === 0) return
    await install({ path: path.value, files: paths })
  },
})

// Search sync with route query
const keywordBuffer = ref((route.query.keyword as string) ?? '')
const searchPlaceholder = computed(() =>
  `${t('mod.search')} / ${source.value === 'remote' ? t('search.market') : source.value === 'local' ? t('search.local') : t('search.favorate')}`,
)

function clearSearchAndCategories() {
  keywordBuffer.value = ''
  curseforgeCategory.value = undefined
  modrinthCategories.value = []
}

const updateSearch = useDebounceFn(() => {
  const buffer = keywordBuffer.value
  if (buffer) {
    if (buffer.startsWith('@')) {
      const q = buffer.substring(1)
      const isCurseforgeProjectId = /^\d+$/.test(q) && q.length < 10
      const isModrinthProject = /^[0-9A-Za-z]{8}$/.test(q)
      if (isCurseforgeProjectId) {
        if (route.query.id !== `curseforge:${q}`) replace({ query: { ...route.query, id: `curseforge:${q}` } })
      } else if (isModrinthProject) {
        if (route.query.id !== `modrinth:${q}`) replace({ query: { ...route.query, id: `modrinth:${q}` } })
      } else if (route.query.keyword !== q) {
        replace({ query: { ...route.query, keyword: q } })
      }
    } else if (route.query.keyword !== buffer) {
      replace({ query: { ...route.query, keyword: buffer } })
    }
  } else if (route.query.keyword) {
    replace({ query: { ...route.query, keyword: '' } })
  }
}, 400)

watch(keywordBuffer, (v, old) => {
  if (v !== old) updateSearch()
}, { immediate: true })

watch(computed(() => route.fullPath), () => {
  const qk = (route.query.keyword as string) ?? ''
  if (qk !== keywordBuffer.value) keywordBuffer.value = qk
  keyword.value = qk
}, { immediate: true })

watch(
  computed(() => route.query.id as string | undefined),
  (id) => {
    if (!id) return
    if (id.startsWith('curseforge:')) defaultSource.value = 'curseforge'
    else if (id.startsWith('modrinth:')) defaultSource.value = 'modrinth'
  },
)

const onLoad = loadMore
const resultsScrollRef = ref<HTMLElement | null>(null)
function onResultsScroll() {
  if (source.value !== 'remote') return
  const el = resultsScrollRef.value
  if (!el) return
  if (el.scrollTop + el.clientHeight >= el.scrollHeight - 240) {
    onLoad()
  }
}

const onClickDependency = (modId: string) => {
  source.value = 'remote'
  keywordBuffer.value = modId
  keyword.value = modId
}

function openModDependent(dependent: ProjectDependent) {
  keywordBuffer.value = ''
  localFilter.value = '' as any
  replace({ query: { ...route.query, keyword: '', id: dependent.id } })
}

const compact = injection(kCompact)
onMounted(() => {
  compact.value = true
  keywordBuffer.value = (route.query.keyword as string) ?? ''
})

onUnmounted(() => {
  modrinthCategories.value = []
  curseforgeCategory.value = undefined
})

useTutorial(
  computed(() => [
    {
      element: '#search-text-field',
      popover: {
        title: `${t('tutorial.mod.searchTitle')} (ctrl + f)`,
        description: t('tutorial.mod.searchDescription'),
      },
    },
    {
      element: '#left-pane',
      popover: {
        title: t('tutorial.mod.listTitle'),
        description: t('tutorial.mod.listDescription'),
      },
    },
    {
      element: '#right-pane',
      popover: {
        title: t('tutorial.mod.detailTitle'),
        description: t('tutorial.mod.detailDescription'),
      },
    },
  ]),
)
usePresence(computed(() => t('presence.mod')))
</script>

<style scoped>
.oc-pm-toolbar {
  padding: 12px 14px;
  border-radius: 12px;
  background: var(--oc-page-elevated, #151c22);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
}

.oc-segmented {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: var(--oc-card, #1a2229);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
}

.oc-segmented.is-compact {
  padding: 2px;
}

.oc-seg-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 11px;
  border-radius: 7px;
  border: none;
  background: transparent;
  color: var(--oc-text-secondary, #8a91a6);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 140ms ease, color 140ms ease;
}

.oc-seg-btn.is-icon {
  width: 28px;
  padding: 0;
  justify-content: center;
}

.oc-seg-btn:hover:not(.is-active) {
  color: var(--oc-text, #d5dbff);
  background: var(--oc-ghost, rgba(255, 255, 255, 0.06));
}

.oc-seg-btn.is-active {
  background: var(--oc-brand, #2b4bff);
  color: #ffffff;
  font-weight: 600;
}

.oc-count-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 17px;
  padding: 0 5px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 600;
  background: rgba(255, 255, 255, 0.18);
  color: inherit;
}

.oc-seg-btn:not(.is-active) .oc-count-pill {
  background: var(--oc-ghost, rgba(255, 255, 255, 0.08));
}

.oc-search-box {
  display: flex;
  align-items: center;
  gap: 7px;
  height: 32px;
  padding: 0 10px;
  border-radius: 9px;
  background: var(--oc-card, #1a2229);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  transition: border-color 140ms ease;
}

.oc-search-box:focus-within {
  border-color: var(--oc-brand, #2b4bff);
}

.oc-search-input {
  flex: 1;
  min-width: 0;
  color: var(--oc-text, #d5dbff);
  font-size: 12.5px;
}

.oc-search-input::placeholder {
  color: var(--oc-text-secondary, #8a91a6);
}

.oc-chip-tab {
  display: inline-flex;
  align-items: center;
  height: 28px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.08));
  background: var(--oc-card, #1a2229);
  color: var(--oc-text-secondary, #8a91a6);
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 130ms ease, color 130ms ease, border-color 130ms ease;
}

.oc-chip-tab:hover:not(.is-active) {
  color: var(--oc-text);
  border-color: var(--oc-border-hover);
}

.oc-chip-tab.is-active {
  background: var(--oc-brand, #2b4bff);
  border-color: var(--oc-brand, #2b4bff);
  color: #ffffff;
  font-weight: 600;
}

.oc-chip-tab.is-danger.is-active {
  background: #dc2626;
  border-color: #dc2626;
}

.oc-select-compact {
  height: 32px;
  max-width: 190px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  background: var(--oc-card, #1a2229);
  color: var(--oc-text, #d5dbff);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.oc-select-compact:focus {
  border-color: var(--oc-brand, #2b4bff);
}

.oc-select-compact option {
  background: var(--oc-page-elevated, #151c22);
  color: var(--oc-text, #d5dbff);
}

.oc-notice-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 14px;
  border-radius: 10px;
  border: 1px solid rgba(239, 68, 68, 0.35);
  background: rgba(239, 68, 68, 0.12);
}

.oc-btn-danger {
  border-radius: 8px;
  background: rgba(239, 68, 68, 0.22);
  border: 1px solid rgba(239, 68, 68, 0.45);
  color: #fecaca;
  font-weight: 600;
}

.oc-btn-danger:hover:not(:disabled) {
  background: rgba(239, 68, 68, 0.32);
}

.oc-btn-danger:disabled {
  opacity: 0.45;
  cursor: default;
}

.oc-cat-heading {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--oc-text-secondary, #8a91a6);
  padding: 4px 10px 8px;
}

.oc-cat-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 29px;
  padding: 0 10px;
  border-radius: 8px;
  color: var(--oc-text-secondary, #8a91a6);
  font-size: 12.5px;
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition: background-color 130ms ease, color 130ms ease;
}

.oc-cat-row:hover:not(.is-active) {
  color: var(--oc-text, #d5dbff);
  background: var(--oc-ghost, rgba(255, 255, 255, 0.06));
}

.oc-cat-row.is-active {
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.22));
  color: var(--oc-text, #d5dbff);
  font-weight: 600;
}

.oc-filter-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.12));
  background: var(--oc-card, #1a2229);
  color: var(--oc-text, #d5dbff);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
}

.oc-installed-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
  gap: 10px;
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
  background: var(--oc-card, #1a2229);
  cursor: pointer;
  transition: border-color 160ms ease, transform 160ms ease;
}

.oc-pkg-card:hover {
  border-color: var(--oc-border-hover, rgba(255, 255, 255, 0.22));
  transform: translateY(-1px);
}

.oc-pkg-card__banner {
  height: 74px;
  width: 100%;
  flex-shrink: 0;
  overflow: hidden;
  background: var(--oc-page-elevated, #151c22);
}

.oc-pkg-card__banner-fallback {
  width: 100%;
  height: 100%;
  background: linear-gradient(135deg, rgba(43, 75, 255, 0.24) 0%, rgba(16, 22, 32, 0.65) 100%);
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
  background: var(--oc-card, #1a2229);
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
  background: var(--oc-card, #1a2229);
  cursor: pointer;
  transition: border-color 150ms ease;
}

.oc-list-row:hover {
  border-color: var(--oc-border-hover, rgba(255, 255, 255, 0.2));
}

.oc-list-row__icon {
  width: 48px;
  height: 48px;
  border-radius: 10px;
  background: var(--oc-page-elevated, #151c22);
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
  border: 1px solid rgba(255, 255, 255, 0.12);
  background: var(--oc-brand, #2b4bff);
  color: #ffffff;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: filter 140ms ease, opacity 140ms ease;
}

.oc-install-mini:hover:not(:disabled) {
  filter: brightness(1.1);
}

.oc-install-mini:disabled {
  opacity: 0.65;
  cursor: default;
}

.oc-installed-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid rgba(34, 197, 94, 0.3);
  background: rgba(34, 197, 94, 0.14);
  color: #4ade80;
  font-size: 11.5px;
  font-weight: 600;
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
  min-height: 260px;
  border-radius: 14px;
  border: 1px dashed var(--oc-border, rgba(255, 255, 255, 0.14));
  background: var(--oc-page-elevated, #151c22);
  padding: 24px;
  text-align: center;
}

.oc-scroll::-webkit-scrollbar {
  width: 6px;
}

.oc-scroll::-webkit-scrollbar-thumb {
  background: var(--oc-border, rgba(255, 255, 255, 0.14));
  border-radius: 999px;
}
</style>
