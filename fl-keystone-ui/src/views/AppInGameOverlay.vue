<template>
  <v-dialog
    v-model="visible"
    fullscreen
    :persistent="true"
    no-click-animation
    transition="fade-transition"
    class="in-game-overlay-dialog"
  >
    <div
      data-testid="in-game-overlay"
      class="in-game-overlay-container oc-overlay-page flex flex-col h-full w-full select-none relative overflow-hidden"
    >
      <!-- Top OneClient Header -->
      <header class="oc-overlay-header flex-shrink-0 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2 px-5 py-3 border-b border-[var(--oc-border)] bg-[var(--oc-page-elevated)] z-20">
        <!-- Left: Title & Game Status -->
        <div class="flex items-center gap-2.5 min-w-0 shrink-0">
          <div class="flex flex-col min-w-0">
            <span class="text-sm font-bold text-[var(--oc-text)] tracking-tight leading-tight">
              In-Game Pack Hub
            </span>
            <span class="hidden 2xl:inline text-[11px] text-[var(--oc-text-secondary)]">
              Minecraft {{ runtime.minecraft || 'Latest' }} · Resource Packs & Shaders
            </span>
          </div>

          <span
            v-if="isGameRunning"
            class="hidden lg:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
          >
            <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>In Game</span>
            <kbd class="oc-kbd">Ctrl+F</kbd>
          </span>
          <span
            v-else
            class="hidden lg:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-medium border border-[var(--oc-border)] bg-[var(--oc-card)] text-[var(--oc-text-secondary)]"
          >
            <v-icon size="13" class="text-[var(--oc-brand)]">sports_esports</v-icon>
            <span>Ready</span>
            <kbd class="oc-kbd">Ctrl+F</kbd>
          </span>
        </div>

        <!-- Center: Segmented Navigation -->
        <div class="flex items-center gap-2 flex-wrap">
          <div class="oc-segmented">
            <button
              type="button"
              data-testid="overlay-tab-resourcepacks"
              class="oc-seg-tab inline-flex items-center gap-1.5 px-2.5 h-8 text-xs font-medium"
              :class="{ 'is-active': currentTab === 'resourcepacks' }"
              @click="switchTab('resourcepacks')"
            >
              <v-icon size="15">palette</v-icon>
              <span>Resource Packs</span>
              <span v-if="localResourcePacksCount > 0" class="oc-count-pill">
                {{ localResourcePacksCount }}
              </span>
            </button>
            <button
              type="button"
              data-testid="overlay-tab-shaderpacks"
              class="oc-seg-tab inline-flex items-center gap-1.5 px-2.5 h-8 text-xs font-medium"
              :class="{ 'is-active': currentTab === 'shaderpacks' }"
              @click="switchTab('shaderpacks')"
            >
              <v-icon size="15">wb_sunny</v-icon>
              <span>Shaders</span>
              <span v-if="localShadersCount > 0" class="oc-count-pill">
                {{ localShadersCount }}
              </span>
            </button>
          </div>

          <div class="oc-segmented">
            <button
              type="button"
              data-testid="overlay-view-browse"
              class="oc-seg-tab inline-flex items-center gap-1.5 px-2.5 h-8 text-xs font-medium"
              :class="{ 'is-active': currentView === 'browse' }"
              @click="currentView = 'browse'"
            >
              <v-icon size="14">travel_explore</v-icon>
              <span>Browse</span>
            </button>
            <button
              type="button"
              data-testid="overlay-view-installed"
              class="oc-seg-tab inline-flex items-center gap-1.5 px-2.5 h-8 text-xs font-medium"
              :class="{ 'is-active': currentView === 'installed' }"
              @click="currentView = 'installed'"
            >
              <v-icon size="14">inventory_2</v-icon>
              <span>Installed ({{ currentTab === 'resourcepacks' ? localResourcePacksCount : localShadersCount }})</span>
            </button>
          </div>
        </div>

        <!-- Right: Utility Actions & Close -->
        <div class="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            class="oc-btn-secondary h-8 px-2.5 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
            title="Open Directory in File Explorer"
            @click="openFolder"
          >
            <v-icon size="15">folder_open</v-icon>
            <span class="hidden md:inline">Folder</span>
          </button>

          <button
            type="button"
            class="oc-btn-secondary h-8 px-2.5 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
            @click="openFullManager"
          >
            <v-icon size="15">open_in_new</v-icon>
            <span>Manager</span>
          </button>

          <button
            type="button"
            data-testid="overlay-close-button"
            class="oc-btn-secondary h-8 px-2.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:border-rose-500/50 hover:text-rose-600 dark:hover:text-rose-400"
            @click="closeOverlay"
          >
            <span>Close</span>
            <kbd class="oc-kbd">ESC</kbd>
          </button>
        </div>
      </header>

      <!-- Floating Install Notification -->
      <transition name="toast-pop">
        <div
          v-if="installedToast"
          class="oc-toast absolute top-18 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-3 rounded-xl border border-[var(--oc-border)] bg-[var(--oc-page-elevated)] shadow-xl"
        >
          <div class="w-9 h-9 rounded-lg bg-[var(--oc-brand-soft)] flex items-center justify-center flex-shrink-0 text-[var(--oc-brand)]">
            <v-icon size="20">check_circle</v-icon>
          </div>
          <div class="flex flex-col min-w-0">
            <span class="text-xs font-bold text-[var(--oc-text)]">{{ installedToast.title }}</span>
            <span class="text-[11px] text-[var(--oc-text-secondary)]">{{ installedToast.body }}</span>
          </div>
          <button
            type="button"
            class="oc-btn-ghost w-7 h-7 inline-flex items-center justify-center cursor-pointer"
            @click="installedToast = null"
          >
            <v-icon size="15">close</v-icon>
          </button>
        </div>
      </transition>

      <!-- MAIN BODY -->
      <main class="flex-1 flex flex-col min-h-0 px-6 md:px-8 py-5 max-w-7xl w-full mx-auto overflow-hidden">
        <!-- 1. BROWSE MODRINTH VIEW -->
        <template v-if="currentView === 'browse'">
          <!-- Search & Filter Controls -->
          <div class="flex flex-col gap-3 mb-4 shrink-0">
            <div class="flex flex-wrap items-center gap-2.5">
              <!-- Search Box -->
              <div class="oc-search-box flex items-center gap-2 px-3 h-9 flex-1 min-w-[240px]">
                <v-icon size="16" class="text-[var(--oc-text-secondary)] shrink-0">search</v-icon>
                <input
                  v-model="searchQuery"
                  data-testid="overlay-search-input"
                  type="text"
                  :placeholder="currentTab === 'resourcepacks' ? 'Search Resource Packs (e.g. Bare Bones, Faithful, PvP, 32x)...' : 'Search Shaders (e.g. Complementary, BSL, MakeUp, Iris)...'"
                  class="flex-1 min-w-0 bg-transparent text-xs text-[var(--oc-text)] outline-none placeholder:text-[var(--oc-text-secondary)]"
                  @keydown.esc.stop="closeOverlay"
                >
                <button
                  v-if="searchQuery"
                  type="button"
                  class="text-[var(--oc-text-secondary)] hover:text-[var(--oc-text)] cursor-pointer flex items-center"
                  @click="searchQuery = ''"
                >
                  <v-icon size="14">close</v-icon>
                </button>
              </div>

              <!-- Sort Segmented Pills -->
              <div class="oc-segmented">
                <button
                  v-for="s in sortOptions"
                  :key="s.value"
                  type="button"
                  class="oc-seg-tab inline-flex items-center gap-1 px-2.5 h-8 text-xs font-medium"
                  :class="{ 'is-active': selectedSort === s.value }"
                  @click="changeSort(s.value)"
                >
                  <v-icon size="13">{{ s.icon }}</v-icon>
                  <span>{{ s.label }}</span>
                </button>
              </div>

              <!-- Version Compatibility Toggle -->
              <button
                type="button"
                class="oc-tab-pill h-9 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                :class="{ 'is-active': onlyCompatible }"
                @click="toggleVersionFilter"
              >
                <v-icon size="14">filter_alt</v-icon>
                <span>Match {{ runtime.minecraft || 'Game Ver' }}</span>
              </button>
            </div>

            <!-- Category Filter Pills -->
            <div class="oc-pills-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                v-for="cat in activeCategories"
                :key="cat.id"
                type="button"
                class="oc-tab-pill shrink-0 cursor-pointer"
                :class="{ 'is-active': selectedTag === cat.id }"
                @click="toggleTag(cat.id)"
              >
                {{ cat.label }}
              </button>
            </div>

            <!-- Compact In-Game Reload Hint & Engine Status -->
            <div class="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 rounded-lg border border-[var(--oc-border)] bg-[var(--oc-page-elevated)] text-xs text-[var(--oc-text-secondary)]">
              <div class="flex items-center gap-2">
                <v-icon size="15" class="text-[var(--oc-brand)] shrink-0">tips_and_updates</v-icon>
                <span v-if="currentTab === 'resourcepacks'">
                  In Minecraft: Press <kbd class="oc-kbd mx-0.5">F3 + T</kbd> to reload packs without restarting.
                </span>
                <span v-else>
                  In Minecraft: Open <strong class="text-[var(--oc-text)]">Video Settings &gt; Shaders</strong> (or <kbd class="oc-kbd mx-0.5">K</kbd> with Iris) to apply shaders live.
                </span>
              </div>

              <div v-if="currentTab === 'shaderpacks'" class="flex items-center gap-1.5">
                <span
                  v-if="detectedShaderMod"
                  class="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400"
                >
                  <v-icon size="13">check_circle</v-icon>
                  <span>Engine: {{ detectedShaderMod.name }} Active</span>
                </span>
                <span
                  v-else
                  class="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400"
                >
                  <v-icon size="13">warning</v-icon>
                  <span>No Iris/OptiFine Detected</span>
                </span>
              </div>
            </div>
          </div>

          <!-- Content Scroll Area -->
          <div class="flex-1 overflow-y-auto pr-1 visible-scroll">
            <!-- Loading State -->
            <div v-if="loading" class="flex flex-col items-center justify-center h-72 gap-3">
              <v-progress-circular indeterminate size="36" width="3" color="primary" />
              <div class="flex flex-col items-center gap-1">
                <span class="text-sm font-semibold text-[var(--oc-text)]">
                  Loading {{ currentTab === 'resourcepacks' ? 'Resource Packs' : 'Shaders' }}
                </span>
                <span class="text-xs text-[var(--oc-text-secondary)]">Searching Modrinth catalog...</span>
              </div>
            </div>

            <!-- Empty State -->
            <div
              v-else-if="items.length === 0"
              class="flex flex-col items-center justify-center h-72 gap-3 p-8 rounded-xl border border-[var(--oc-border)] bg-[var(--oc-page-elevated)] text-center"
            >
              <div class="w-12 h-12 rounded-xl bg-[var(--oc-card)] border border-[var(--oc-border)] flex items-center justify-center text-[var(--oc-text-secondary)]">
                <v-icon size="28">search_off</v-icon>
              </div>
              <span class="text-sm font-bold text-[var(--oc-text)]">No packs found matching your query</span>
              <span class="text-xs text-[var(--oc-text-secondary)] max-w-sm">
                Try switching off "Match Version", clearing tags, or searching for other names like "Bare Bones" or "BSL".
              </span>
              <button
                type="button"
                class="oc-btn-secondary h-8 px-3.5 text-xs font-medium mt-1 cursor-pointer"
                @click="resetSearchFilters"
              >
                Reset Filters
              </button>
            </div>

            <!-- OneClient Cards Grid -->
            <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pb-8">
              <div
                v-for="(item, index) in items"
                :key="item.project_id"
                class="oc-pkg-card pack-card group flex flex-col justify-between overflow-hidden"
                :style="{ animationDelay: `${Math.min(index * 25, 240)}ms` }"
              >
                <!-- Card Visual Banner -->
                <div
                  class="relative h-36 w-full overflow-hidden cursor-pointer bg-[var(--oc-page-elevated)] border-b border-[var(--oc-border)]"
                  @click="openPreviewLightbox(item)"
                >
                  <img
                    v-if="getCardBanner(item)"
                    :src="getCardBanner(item)"
                    :alt="item.title"
                    class="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                    loading="lazy"
                  />
                  <div
                    v-else
                    class="w-full h-full flex items-center justify-center text-[var(--oc-text-secondary)] opacity-45"
                  >
                    <v-icon size="42">
                      {{ currentTab === 'resourcepacks' ? 'palette' : 'wb_sunny' }}
                    </v-icon>
                  </div>

                  <div
                    v-if="getCardBanner(item)"
                    class="oc-banner-scrim absolute inset-0 pointer-events-none"
                  />

                  <!-- Badges -->
                  <div class="absolute top-2.5 left-2.5 flex items-center gap-1.5 z-10">
                    <span
                      v-if="item.categories?.[0]"
                      class="oc-badge-overlay px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide"
                    >
                      #{{ item.categories[0] }}
                    </span>
                    <span
                      v-if="getResolutionBadge(item)"
                      class="oc-badge-overlay px-2 py-0.5 rounded text-[10px] font-semibold"
                    >
                      {{ getResolutionBadge(item) }}
                    </span>
                  </div>

                  <div class="absolute top-2.5 right-2.5 z-10">
                    <span
                      v-if="isCompatible(item)"
                      class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-950/85 text-emerald-300 border border-emerald-500/40"
                    >
                      <v-icon size="11">check</v-icon>
                      <span>{{ runtime.minecraft || 'Compatible' }}</span>
                    </span>
                    <span
                      v-else
                      class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-950/85 text-amber-300 border border-amber-500/40"
                    >
                      <v-icon size="11">warning</v-icon>
                      <span>Other Ver</span>
                    </span>
                  </div>

                  <div
                    v-if="item.gallery && item.gallery.length > 0"
                    class="oc-badge-overlay absolute bottom-2 right-2.5 px-2 py-0.5 rounded text-[10px] font-medium flex items-center gap-1 z-10"
                  >
                    <v-icon size="11">photo_library</v-icon>
                    <span>{{ item.gallery.length }}</span>
                  </div>
                </div>

                <!-- Card Body -->
                <div class="p-4 flex flex-col flex-1">
                  <div class="flex items-start gap-3 mb-2">
                    <img
                      v-if="item.icon_url"
                      :src="item.icon_url"
                      :alt="item.title"
                      class="w-11 h-11 rounded-lg object-cover bg-[var(--oc-page-elevated)] border border-[var(--oc-border)] shrink-0"
                    />
                    <div
                      v-else
                      class="w-11 h-11 rounded-lg bg-[var(--oc-page-elevated)] border border-[var(--oc-border)] flex items-center justify-center text-[var(--oc-brand)] shrink-0"
                    >
                      <v-icon size="22">
                        {{ currentTab === 'resourcepacks' ? 'palette' : 'wb_sunny' }}
                      </v-icon>
                    </div>

                    <div class="flex-1 min-w-0">
                      <h3
                        class="text-sm font-semibold text-[var(--oc-text)] truncate m-0"
                        :title="item.title"
                      >
                        {{ item.title }}
                      </h3>
                      <div class="text-[11px] text-[var(--oc-text-secondary)] truncate">
                        by @{{ item.author }}
                      </div>
                    </div>
                  </div>

                  <p class="text-xs text-[var(--oc-text-secondary)] line-clamp-2 leading-relaxed mb-3 flex-1">
                    {{ item.description }}
                  </p>

                  <div class="flex items-center gap-1.5 flex-wrap mb-3">
                    <span
                      v-for="cat in (item.categories || []).slice(0, 3)"
                      :key="cat"
                      class="oc-mini-pill"
                    >
                      {{ cat }}
                    </span>
                  </div>

                  <div class="flex items-center justify-between pt-3 border-t border-[var(--oc-border)] text-[11px] text-[var(--oc-text-secondary)]">
                    <div class="flex items-center gap-3">
                      <span class="flex items-center gap-1" title="Downloads">
                        <v-icon size="13" class="text-[var(--oc-brand)]">download</v-icon>
                        {{ formatCount(item.downloads) }}
                      </span>
                      <span class="flex items-center gap-1" title="Followers">
                        <v-icon size="13" class="text-amber-500">star</v-icon>
                        {{ formatCount(item.follows) }}
                      </span>
                    </div>

                    <div class="flex items-center gap-1.5">
                      <button
                        v-if="item.gallery && item.gallery.length > 0"
                        type="button"
                        class="oc-btn-secondary h-8 w-8 inline-flex items-center justify-center cursor-pointer"
                        title="View Screenshots"
                        @click="openPreviewLightbox(item)"
                      >
                        <v-icon size="15">visibility</v-icon>
                      </button>

                      <button
                        type="button"
                        :disabled="installingIds.includes(item.project_id)"
                        class="h-8 px-3 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        :class="isProjectInstalled(item.project_id) ? 'oc-installed-btn' : 'oc-btn-primary'"
                        @click="installProject(item)"
                      >
                        <v-progress-circular
                          v-if="installingIds.includes(item.project_id)"
                          indeterminate
                          size="12"
                          width="2"
                        />
                        <template v-else-if="isProjectInstalled(item.project_id)">
                          <v-icon size="14">check</v-icon>
                          <span>Installed</span>
                        </template>
                        <template v-else>
                          <v-icon size="14">get_app</v-icon>
                          <span>Install</span>
                        </template>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </template>

        <!-- 2. INSTALLED VIEW -->
        <template v-else>
          <div class="flex-1 flex flex-col min-h-0">
            <div class="flex items-center justify-between mb-4 px-1 shrink-0">
              <div class="flex items-center gap-2.5">
                <span class="text-sm font-bold text-[var(--oc-text)]">
                  {{ currentTab === 'resourcepacks' ? 'Installed Resource Packs' : 'Installed Shaders' }}
                </span>
                <span class="oc-count-pill">
                  {{ currentTab === 'resourcepacks' ? localResourcePacksCount : localShadersCount }} packs
                </span>
              </div>

              <div class="flex items-center gap-2">
                <button
                  type="button"
                  class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  @click="refreshLocalPacks"
                >
                  <v-icon size="15">refresh</v-icon>
                  <span>Reload Disk</span>
                </button>
                <button
                  type="button"
                  class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  @click="openFolder"
                >
                  <v-icon size="15">folder</v-icon>
                  <span>Open Folder</span>
                </button>
              </div>
            </div>

            <!-- Installed Resource Packs -->
            <div
              v-if="currentTab === 'resourcepacks'"
              class="flex-1 overflow-y-auto pr-1 visible-scroll"
            >
              <div
                v-if="localResourcePacks.length === 0"
                class="flex flex-col items-center justify-center h-64 gap-3 p-8 rounded-xl border border-[var(--oc-border)] bg-[var(--oc-page-elevated)] text-center"
              >
                <v-icon size="38" class="text-[var(--oc-text-secondary)]">palette</v-icon>
                <span class="text-sm font-semibold text-[var(--oc-text)]">No Resource Packs Installed</span>
                <span class="text-xs text-[var(--oc-text-secondary)]">Switch to "Browse Modrinth" to discover and download packs!</span>
                <button
                  type="button"
                  class="oc-btn-primary h-8 px-4 text-xs font-semibold cursor-pointer mt-1"
                  @click="currentView = 'browse'"
                >
                  Browse Modrinth
                </button>
              </div>

              <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-3 pb-8">
                <div
                  v-for="pack in localResourcePacks"
                  :key="pack.fileName"
                  class="oc-pkg-row flex items-center justify-between p-3.5 gap-3"
                  :class="{ 'is-active': pack.enabled }"
                >
                  <div class="flex items-center gap-3 min-w-0 flex-1">
                    <img
                      v-if="pack.icon"
                      :src="pack.icon"
                      :alt="pack.name"
                      class="w-11 h-11 rounded-lg object-cover bg-[var(--oc-page-elevated)] border border-[var(--oc-border)] flex-shrink-0"
                    />
                    <div
                      v-else
                      class="w-11 h-11 rounded-lg bg-[var(--oc-page-elevated)] border border-[var(--oc-border)] flex items-center justify-center text-[var(--oc-brand)] flex-shrink-0"
                    >
                      <v-icon size="20">palette</v-icon>
                    </div>

                    <div class="flex flex-col min-w-0">
                      <div class="flex items-center gap-2">
                        <span class="text-sm font-semibold text-[var(--oc-text)] truncate">{{ pack.name || pack.fileName }}</span>
                        <span
                          v-if="pack.enabled"
                          class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/35"
                        >
                          ACTIVE
                        </span>
                      </div>
                      <span class="text-xs text-[var(--oc-text-secondary)] truncate">{{ pack.fileName }}</span>
                      <span class="text-[10px] text-[var(--oc-text-secondary)] font-mono">{{ getExpectedSize(pack.size || 0) }}</span>
                    </div>
                  </div>

                  <div class="flex items-center gap-2.5 flex-shrink-0">
                    <button
                      type="button"
                      role="switch"
                      :aria-checked="pack.enabled"
                      class="oc-switch"
                      :class="{ 'is-on': pack.enabled }"
                      @click="toggleResourcePack(pack)"
                    >
                      <span class="oc-switch-thumb" />
                    </button>
                    <button
                      type="button"
                      class="oc-btn-ghost w-8 h-8 inline-flex items-center justify-center text-rose-500 cursor-pointer"
                      title="Uninstall Pack"
                      @click="uninstallResourcePack(pack)"
                    >
                      <v-icon size="17">delete</v-icon>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Installed Shaders -->
            <div
              v-else
              class="flex-1 overflow-y-auto pr-1 visible-scroll"
            >
              <div
                v-if="localShaderPacksList.length === 0"
                class="flex flex-col items-center justify-center h-64 gap-3 p-8 rounded-xl border border-[var(--oc-border)] bg-[var(--oc-page-elevated)] text-center"
              >
                <v-icon size="38" class="text-[var(--oc-text-secondary)]">wb_sunny</v-icon>
                <span class="text-sm font-semibold text-[var(--oc-text)]">No Shaders Installed</span>
                <span class="text-xs text-[var(--oc-text-secondary)]">Switch to "Browse Modrinth" to download BSL, Complementary, and more!</span>
                <button
                  type="button"
                  class="oc-btn-primary h-8 px-4 text-xs font-semibold cursor-pointer mt-1"
                  @click="currentView = 'browse'"
                >
                  Browse Shaders
                </button>
              </div>

              <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-3 pb-8">
                <div
                  v-for="shader in localShaderPacksList"
                  :key="shader.fileName"
                  class="oc-pkg-row flex items-center justify-between p-3.5 gap-3"
                  :class="{ 'is-active': activeShader === shader.fileName }"
                >
                  <div class="flex items-center gap-3 min-w-0 flex-1">
                    <div class="w-11 h-11 rounded-lg bg-[var(--oc-page-elevated)] border border-[var(--oc-border)] flex items-center justify-center flex-shrink-0">
                      <v-icon :class="activeShader === shader.fileName ? 'text-[var(--oc-brand)]' : 'text-[var(--oc-text-secondary)]'" size="22">wb_sunny</v-icon>
                    </div>

                    <div class="flex flex-col min-w-0">
                      <div class="flex items-center gap-2">
                        <span class="text-sm font-semibold text-[var(--oc-text)] truncate">{{ shader.fileName }}</span>
                        <span
                          v-if="activeShader === shader.fileName"
                          class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-[var(--oc-brand-soft)] text-[var(--oc-text)] border border-[var(--oc-brand)]"
                        >
                          ACTIVE
                        </span>
                      </div>
                      <span class="text-[10px] text-[var(--oc-text-secondary)] font-mono">{{ getExpectedSize(shader.size || 0) }}</span>
                    </div>
                  </div>

                  <div class="flex items-center gap-2 flex-shrink-0">
                    <button
                      v-if="activeShader !== shader.fileName"
                      type="button"
                      class="oc-btn-secondary h-8 px-3 text-xs font-medium cursor-pointer"
                      @click="selectShader(shader.fileName)"
                    >
                      Activate
                    </button>
                    <button
                      type="button"
                      class="oc-btn-ghost w-8 h-8 inline-flex items-center justify-center text-rose-500 cursor-pointer"
                      title="Uninstall Shader"
                      @click="uninstallShaderPack(shader)"
                    >
                      <v-icon size="17">delete</v-icon>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </template>
      </main>

      <!-- Bottom Status Bar -->
      <footer class="flex-shrink-0 flex flex-wrap items-center justify-between gap-2 px-6 md:px-8 py-2.5 border-t border-[var(--oc-border)] bg-[var(--oc-page-elevated)] text-xs text-[var(--oc-text-secondary)] z-20">
        <div class="flex items-center gap-4 flex-wrap">
          <span class="flex items-center gap-1.5 font-medium text-[var(--oc-text)]">
            <v-icon size="14" class="text-[var(--oc-brand)]">tune</v-icon>
            <span>Minecraft {{ runtime.minecraft || 'Latest' }}</span>
          </span>
          <span class="opacity-40">|</span>
          <span class="flex items-center gap-1.5">
            <kbd class="oc-kbd">F3 + T</kbd>
            <span>Reload Textures in-game</span>
          </span>
          <span class="opacity-40">|</span>
          <span class="flex items-center gap-1.5">
            <kbd class="oc-kbd">Ctrl + F</kbd>
            <span>Toggle Overlay</span>
          </span>
        </div>

        <span class="text-[11px] font-mono">OneClient Hub</span>
      </footer>

      <!-- SCREENSHOT / GALLERY LIGHTBOX MODAL -->
      <v-dialog
        v-model="previewLightboxVisible"
        max-width="920"
        transition="fade-transition"
        class="in-game-preview-lightbox"
      >
        <div
          v-if="previewItem"
          class="oc-lightbox relative flex flex-col rounded-2xl border border-[var(--oc-border)] bg-[var(--oc-page-elevated)] p-5 text-[var(--oc-text)] shadow-2xl overflow-hidden"
        >
          <div class="flex items-center justify-between mb-4">
            <div class="flex items-center gap-3 min-w-0">
              <img
                v-if="previewItem.icon_url"
                :src="previewItem.icon_url"
                class="w-10 h-10 rounded-lg object-cover bg-[var(--oc-card)] border border-[var(--oc-border)]"
              />
              <div class="flex flex-col min-w-0">
                <span class="text-base font-bold text-[var(--oc-text)] truncate">{{ previewItem.title }}</span>
                <span class="text-xs text-[var(--oc-text-secondary)]">by @{{ previewItem.author }}</span>
              </div>
            </div>

            <div class="flex items-center gap-2">
              <button
                type="button"
                :disabled="installingIds.includes(previewItem.project_id)"
                class="h-8 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                :class="isProjectInstalled(previewItem.project_id) ? 'oc-installed-btn' : 'oc-btn-primary'"
                @click="installProject(previewItem)"
              >
                <template v-if="isProjectInstalled(previewItem.project_id)">
                  <v-icon size="14">check</v-icon>
                  <span>Installed</span>
                </template>
                <template v-else>
                  <v-icon size="14">get_app</v-icon>
                  <span>Install to Game</span>
                </template>
              </button>

              <button
                type="button"
                class="oc-btn-secondary w-8 h-8 inline-flex items-center justify-center cursor-pointer"
                @click="previewLightboxVisible = false"
              >
                <v-icon size="17">close</v-icon>
              </button>
            </div>
          </div>

          <div class="relative h-[420px] w-full rounded-xl overflow-hidden bg-black/90 flex items-center justify-center border border-[var(--oc-border)]">
            <img
              v-if="currentPreviewImage"
              :src="currentPreviewImage"
              :alt="previewItem.title"
              class="w-full h-full object-contain"
            />
            <div v-else class="text-[var(--oc-text-secondary)] text-sm">No preview image available</div>

            <button
              v-if="previewImages.length > 1"
              type="button"
              class="oc-lightbox-arrow left-3"
              @click="prevPreviewImage"
            >
              <v-icon size="20">arrow_back</v-icon>
            </button>
            <button
              v-if="previewImages.length > 1"
              type="button"
              class="oc-lightbox-arrow right-3"
              @click="nextPreviewImage"
            >
              <v-icon size="20">arrow_forward</v-icon>
            </button>

            <div
              v-if="previewImages.length > 1"
              class="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-black/75 border border-white/15 text-white text-xs font-mono"
            >
              {{ previewImageIndex + 1 }} / {{ previewImages.length }}
            </div>
          </div>

          <div
            v-if="previewImages.length > 1"
            class="flex items-center gap-2 mt-3 overflow-x-auto py-1 custom-scrollbar"
          >
            <button
              v-for="(img, idx) in previewImages"
              :key="img"
              type="button"
              class="relative w-20 h-14 rounded-lg overflow-hidden flex-shrink-0 border-2 transition-opacity cursor-pointer"
              :class="previewImageIndex === idx ? 'border-[var(--oc-brand)] opacity-100' : 'border-transparent opacity-60 hover:opacity-100'"
              @click="previewImageIndex = idx"
            >
              <img :src="img" class="w-full h-full object-cover" />
            </button>
          </div>

          <div class="mt-3 pt-3 border-t border-[var(--oc-border)] text-xs text-[var(--oc-text-secondary)]">
            <p class="leading-relaxed m-0">{{ previewItem.description }}</p>
          </div>
        </div>
      </v-dialog>
    </div>
  </v-dialog>
</template>

<script setup lang="ts">
import { ref, watch, computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { clientModrinthV2 } from '@/util/clients'
import { getFacatsText } from '@/composables/modrinth'
import { useService } from '@/composables'
import { injection } from '@/util/inject'
import { kInstance } from '@/composables/instance'
import { kInstances } from '@/composables/instances'
import { kInstanceResourcePacks } from '@/composables/instanceResourcePack'
import { kInstanceShaderPacks } from '@/composables/instanceShaderPack'
import { kInstanceLaunchCoordinator } from '@/composables/instanceLaunchCoordinator'
import { getExpectedSize } from '@/util/size'
import {
  InstanceResourcePacksServiceKey,
  InstanceShaderPacksServiceKey,
  MarketType,
  type InstallMarketOptionWithInstance,
} from '@xmcl/runtime-api'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

const router = useRouter()
const { path: instancePath, runtime, instance } = injection(kInstance)
const { instances } = injection(kInstances)
const resourcePacksState = injection(kInstanceResourcePacks)
const shaderPacksState = injection(kInstanceShaderPacks)
const launchCoordinator = injection(kInstanceLaunchCoordinator)

const resourcePackService = useService(InstanceResourcePacksServiceKey)
const shaderPackService = useService(InstanceShaderPacksServiceKey)

const visible = ref(props.modelValue)
watch(() => props.modelValue, (val) => {
  visible.value = val
  if (val && items.value.length === 0) {
    fetchItems()
  }
})
watch(visible, (val) => {
  emit('update:modelValue', val)
})

// Tab & View Navigation
const currentTab = ref<'resourcepacks' | 'shaderpacks'>('resourcepacks')
const currentView = ref<'browse' | 'installed'>('browse')
const searchQuery = ref('')
const loading = ref(false)
const items = ref<any[]>([])
const installingIds = ref<string[]>([])
const installedIds = ref<string[]>([])
const installedToast = ref<{ title: string; body: string } | null>(null)

// Game running status
const isGameRunning = computed(() => {
  return launchCoordinator ? launchCoordinator.isRunning(instancePath.value) : false
})

// Local Installed Packs
const localResourcePacks = computed(() => resourcePacksState?.files.value || [])
const localResourcePacksCount = computed(() => localResourcePacks.value.length)

const localShaderPacksList = computed(() => shaderPacksState?.shaderPacks.value || [])
const localShadersCount = computed(() => localShaderPacksList.value.length)
const activeShader = computed(() => shaderPacksState?.shaderPack.value)
const detectedShaderMod = computed(() => shaderPacksState?.shaderMod.value)

function isProjectInstalled(projectId: string) {
  if (installedIds.value.includes(projectId)) return true
  if (currentTab.value === 'resourcepacks') {
    return localResourcePacks.value.some(p => p.modrinth?.projectId === projectId)
  } else {
    return localShaderPacksList.value.some(s => s.modrinth?.projectId === projectId)
  }
}

// Categories & Filters
const resourcePackCategories = [
  { id: '', label: '✨ All' },
  { id: 'vanilla-like', label: '🌿 Vanilla+' },
  { id: '32x', label: '💎 32x / HD' },
  { id: '16x', label: '⚡ 16x' },
  { id: 'pvp', label: '⚔️ PvP' },
  { id: 'realistic', label: '📷 Realistic' },
  { id: 'simplistic', label: '🎨 Simplistic' },
  { id: 'medieval', label: '🏰 Medieval' },
  { id: 'gui', label: '🖥️ GUI' },
]

const shaderCategories = [
  { id: '', label: '✨ All' },
  { id: 'lightweight', label: '⚡ High FPS / Lite' },
  { id: 'realistic', label: '🎬 Realistic' },
  { id: 'fantasy', label: '🌈 Vibrant & Fantasy' },
  { id: 'vanilla-like', label: '🌤️ Vanilla Enhanced' },
  { id: 'semi-realistic', label: '🌊 Atmospheric' },
]

const activeCategories = computed(() => {
  return currentTab.value === 'resourcepacks' ? resourcePackCategories : shaderCategories
})

const selectedTag = ref('')
function toggleTag(tagId: string) {
  selectedTag.value = selectedTag.value === tagId ? '' : tagId
  fetchItems()
}

// Sort Options
const sortOptions = [
  { value: 'downloads', label: 'Popular', icon: 'local_fire_department' },
  { value: 'follows', label: 'Rating', icon: 'star' },
  { value: 'updated', label: 'Updated', icon: 'update' },
  { value: 'newest', label: 'Newest', icon: 'sparkles' },
]
const selectedSort = ref('downloads')
function changeSort(sortVal: string) {
  selectedSort.value = sortVal
  fetchItems()
}

const onlyCompatible = ref(true)
function toggleVersionFilter() {
  onlyCompatible.value = !onlyCompatible.value
  fetchItems()
}

function resetSearchFilters() {
  searchQuery.value = ''
  selectedTag.value = ''
  onlyCompatible.value = false
  fetchItems()
}

let searchDebounceTimeout: any = null
watch(searchQuery, () => {
  clearTimeout(searchDebounceTimeout)
  searchDebounceTimeout = setTimeout(() => {
    fetchItems()
  }, 320)
})

function formatCount(num: number | undefined) {
  if (!num) return '0'
  if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M'
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K'
  return num.toString()
}

function switchTab(tab: 'resourcepacks' | 'shaderpacks') {
  currentTab.value = tab
  selectedTag.value = ''
  items.value = []
  fetchItems()
}

function isCompatible(item: any) {
  const mcVer = runtime.value.minecraft
  if (!mcVer) return true
  const gvs = item.game_versions || item.versions || []
  return gvs.some((v: string) => v === mcVer || v.startsWith(mcVer.split('.').slice(0, 2).join('.')))
}

function getCardBanner(item: any): string | undefined {
  return item.featured_gallery || item.gallery?.[0] || undefined
}

function getResolutionBadge(item: any): string | undefined {
  const cats = item.categories || []
  const res = cats.find((c: string) => /^\d+x$/.test(c))
  return res || undefined
}

async function fetchItems() {
  loading.value = true
  try {
    const projectType = currentTab.value === 'resourcepacks' ? 'resourcepack' : 'shader'
    const targetVersion = onlyCompatible.value ? (runtime.value.minecraft || '') : ''
    const categoryFilter = selectedTag.value ? [selectedTag.value] : []
    const facets = getFacatsText(targetVersion, '', categoryFilter, [], projectType, '')

    const result = await clientModrinthV2.searchProjects({
      query: searchQuery.value || '',
      index: searchQuery.value ? 'relevance' : (selectedSort.value as any),
      limit: 27,
      facets,
    })
    items.value = result.hits || []
  } catch (err) {
    console.warn('Failed to search modrinth projects in overlay:', err)
  } finally {
    loading.value = false
  }
}

// Installation Flow
async function installProject(item: any) {
  if (installingIds.value.includes(item.project_id)) return
  installingIds.value.push(item.project_id)

  try {
    const versions = await clientModrinthV2.getProjectVersions(item.project_id)
    if (!versions || versions.length === 0) {
      throw new Error('No compatible versions found on Modrinth')
    }

    const mcVer = runtime.value.minecraft
    const matchedVer = versions.find(v => v.game_versions?.includes(mcVer)) || versions[0]
    const primaryFile = matchedVer.files?.find(f => f.primary) || matchedVer.files?.[0]

    if (!primaryFile || !primaryFile.url) {
      throw new Error('No download file found for version')
    }

    const destPath = instancePath.value || instances.value?.[0]?.path
    if (!destPath) {
      throw new Error('No Minecraft instance is currently selected.')
    }

    const option: InstallMarketOptionWithInstance = {
      market: MarketType.Modrinth,
      instancePath: destPath,
      version: {
        versionId: matchedVer.id,
        filename: primaryFile?.filename,
        icon: item.icon_url,
      },
    }

    if (currentTab.value === 'resourcepacks') {
      await resourcePackService.installFromMarket(option)
      if (resourcePacksState) {
        await resourcePacksState.revalidate()
      }
    } else {
      await shaderPackService.installFromMarket(option)
      if (shaderPacksState) {
        await shaderPacksState.revalidate()
      }
    }

    installedIds.value.push(item.project_id)
    installedToast.value = {
      title: `"${item.title}" Ready!`,
      body: currentTab.value === 'resourcepacks'
        ? 'In Minecraft: Press [F3 + T] to apply immediately, or select in Options > Resource Packs.'
        : 'In Minecraft: Open Video Settings > Shaders and select your new shader!',
    }

    setTimeout(() => {
      installedToast.value = null
    }, 8000)
  } catch (e: any) {
    console.error('Failed to install pack:', e)
    installedToast.value = {
      title: 'Installation Failed',
      body: e?.message || 'Could not download or install pack.',
    }
    setTimeout(() => {
      installedToast.value = null
    }, 4500)
  } finally {
    installingIds.value = installingIds.value.filter(id => id !== item.project_id)
  }
}

// Local Management Actions
async function toggleResourcePack(pack: any) {
  if (!resourcePacksState) return
  if (pack.enabled) {
    await resourcePacksState.disable([pack])
  } else {
    await resourcePacksState.enable([pack])
  }
}

async function uninstallResourcePack(pack: any) {
  const destPath = instancePath.value || instances.value?.[0]?.path
  if (!destPath) return
  await resourcePackService.uninstall({ path: destPath, files: [pack.path] })
  if (resourcePacksState) {
    await resourcePacksState.revalidate()
  }
}

function selectShader(fileName: string) {
  if (shaderPacksState) {
    shaderPacksState.shaderPack.value = fileName
  }
}

async function uninstallShaderPack(shader: any) {
  const destPath = instancePath.value || instances.value?.[0]?.path
  if (!destPath) return
  await shaderPackService.uninstall({ path: destPath, files: [shader.path] })
  if (shaderPacksState) {
    await shaderPacksState.revalidate()
  }
}

function refreshLocalPacks() {
  if (currentTab.value === 'resourcepacks') {
    resourcePacksState?.revalidate()
  } else {
    shaderPacksState?.revalidate()
  }
}

function openFolder() {
  const destPath = instancePath.value || instances.value?.[0]?.path
  if (!destPath) return
  if (currentTab.value === 'resourcepacks') {
    resourcePackService.showDirectory(destPath)
  } else {
    shaderPackService.showDirectory(destPath)
  }
}

// Lightbox / Preview Flow
const previewLightboxVisible = ref(false)
const previewItem = ref<any | null>(null)
const previewImageIndex = ref(0)

const previewImages = computed(() => {
  if (!previewItem.value) return []
  const list: string[] = []
  if (previewItem.value.featured_gallery) list.push(previewItem.value.featured_gallery)
  if (Array.isArray(previewItem.value.gallery)) {
    for (const g of previewItem.value.gallery) {
      if (typeof g === 'string' && !list.includes(g)) list.push(g)
      else if (g?.url && !list.includes(g.url)) list.push(g.url)
    }
  }
  return list
})

const currentPreviewImage = computed((): string | undefined => {
  return previewImages.value[previewImageIndex.value] || undefined
})

async function openPreviewLightbox(item: any) {
  previewItem.value = item
  previewImageIndex.value = 0
  previewLightboxVisible.value = true

  // Fetch full project for high-res images if needed
  try {
    const fullProject = await clientModrinthV2.getProject(item.project_id)
    if (fullProject && fullProject.gallery && fullProject.gallery.length > 0) {
      previewItem.value = {
        ...item,
        gallery: fullProject.gallery.map(g => g.url),
      }
    }
  } catch {
    // Ignore fetch failure and keep existing gallery
  }
}

function nextPreviewImage() {
  if (previewImages.value.length === 0) return
  previewImageIndex.value = (previewImageIndex.value + 1) % previewImages.value.length
}

function prevPreviewImage() {
  if (previewImages.value.length === 0) return
  previewImageIndex.value = (previewImageIndex.value - 1 + previewImages.value.length) % previewImages.value.length
}

// Close & Navigation
function closeOverlay() {
  if (previewLightboxVisible.value) {
    previewLightboxVisible.value = false
    return
  }
  visible.value = false
  if (typeof windowController !== 'undefined' && windowController.closeInGameOverlay) {
    windowController.closeInGameOverlay()
  }
}

function openFullManager() {
  closeOverlay()
  if (currentTab.value === 'resourcepacks') {
    router.push('/resourcepacks')
  } else {
    router.push('/shaderpacks')
  }
}

function onGlobalKeydown(e: KeyboardEvent) {
  if (!visible.value) return
  if (e.key === 'Escape') {
    e.preventDefault()
    e.stopPropagation()
    closeOverlay()
  } else if (previewLightboxVisible.value) {
    if (e.key === 'ArrowRight') nextPreviewImage()
    else if (e.key === 'ArrowLeft') prevPreviewImage()
  }
}

onMounted(() => {
  window.addEventListener('keydown', onGlobalKeydown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onGlobalKeydown)
})
</script>

<style scoped>
.in-game-overlay-container {
  background: color-mix(in srgb, var(--oc-page), transparent 4%);
  color: var(--oc-text);
  font-family: var(--oc-font-sans, 'Poppins', 'custom', 'Roboto', sans-serif);
  backdrop-filter: blur(22px);
  -webkit-backdrop-filter: blur(22px);
}

.oc-segmented {
  display: inline-flex;
  padding: 2px;
  border-radius: calc(9px * var(--oc-radius-scale, 1));
  background: var(--oc-page);
  border: 1px solid var(--oc-border);
  gap: 2px;
}

.oc-seg-tab {
  border-radius: calc(7px * var(--oc-radius-scale, 1));
  border: 0;
  background: transparent;
  color: var(--oc-text-secondary);
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.oc-seg-tab.is-active {
  background: var(--oc-card);
  color: var(--oc-text);
}

.oc-count-pill {
  padding: 1px 6px;
  border-radius: 9999px;
  font-size: 10px;
  font-weight: 700;
  background: var(--oc-ghost);
  color: var(--oc-text-secondary);
}

.oc-kbd {
  font-family: var(--oc-font-mono, 'JetBrains Mono', monospace);
  font-size: 10px;
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--oc-page);
  border: 1px solid var(--oc-border);
  color: var(--oc-text);
}

.oc-search-box {
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  color: var(--oc-text);
}

.oc-pills-scroll {
  scrollbar-width: none;
}
.oc-pills-scroll::-webkit-scrollbar {
  display: none;
}

.oc-tab-pill {
  height: 32px;
  padding: 0 12px;
  border-radius: calc(9px * var(--oc-radius-scale, 1));
  font-size: 12px;
  font-weight: 500;
  color: var(--oc-text-secondary);
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.oc-tab-pill:hover {
  background: var(--oc-card);
  color: var(--oc-text);
  border-color: var(--oc-border-hover);
}

.oc-tab-pill.is-active {
  background: var(--oc-brand);
  color: var(--oc-on-brand, #ffffff);
  border-color: transparent;
}

.oc-pkg-card {
  background: var(--oc-card);
  border: 1px solid var(--oc-border);
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  animation: ocOverlayCardIn 0.2s cubic-bezier(0.22, 1, 0.36, 1) backwards;
  transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
}

.oc-pkg-card:hover {
  transform: translateY(-2px);
  background: var(--oc-component);
  border-color: var(--oc-border-hover);
}

.oc-banner-scrim {
  background: linear-gradient(180deg, rgba(0, 0, 0, 0.08) 0%, rgba(10, 14, 20, 0.55) 100%);
}

.oc-badge-overlay {
  background: rgba(15, 23, 42, 0.78);
  color: #f8fafc;
  border: 1px solid rgba(255, 255, 255, 0.18);
  backdrop-filter: blur(8px);
}

.oc-mini-pill {
  padding: 2px 7px;
  border-radius: calc(6px * var(--oc-radius-scale, 1));
  font-size: 10px;
  font-weight: 500;
  background: var(--oc-page-elevated);
  color: var(--oc-text-secondary);
  border: 1px solid var(--oc-border);
}

.oc-installed-btn {
  background: rgba(16, 185, 129, 0.16);
  color: #059669;
  border: 1px solid rgba(16, 185, 129, 0.45);
  border-radius: calc(10px * var(--oc-radius-scale, 1));
}

:global(html.dark) .oc-installed-btn {
  color: #34d399;
}

.oc-pkg-row {
  background: var(--oc-card);
  border: 1px solid var(--oc-border);
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.oc-pkg-row:hover {
  background: var(--oc-component);
  border-color: var(--oc-border-hover);
}

.oc-pkg-row.is-active {
  border-color: var(--oc-brand);
}

.oc-switch {
  width: 38px;
  height: 22px;
  padding: 2px;
  border-radius: 9999px;
  border: 1px solid var(--oc-border);
  background: var(--oc-page-elevated);
  display: inline-flex;
  align-items: center;
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease;
}

.oc-switch.is-on {
  background: var(--oc-brand);
  border-color: transparent;
}

.oc-switch-thumb {
  width: 16px;
  height: 16px;
  border-radius: 9999px;
  background: #ffffff;
  transform: translateX(0);
  transition: transform 0.16s ease;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.28);
}

.oc-switch.is-on .oc-switch-thumb {
  transform: translateX(16px);
}

.oc-lightbox-arrow {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 40px;
  height: 40px;
  border-radius: 9999px;
  background: rgba(15, 23, 42, 0.78);
  border: 1px solid rgba(255, 255, 255, 0.22);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.oc-lightbox-arrow:hover {
  background: rgba(15, 23, 42, 0.94);
}

.oc-toast {
  animation: ocToastIn 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}

@keyframes ocOverlayCardIn {
  from {
    opacity: 0;
    transform: translate3d(0, 8px, 0);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

@keyframes ocToastIn {
  from {
    opacity: 0;
    transform: translate(-50%, -12px);
  }
  to {
    opacity: 1;
    transform: translate(-50%, 0);
  }
}
</style>
