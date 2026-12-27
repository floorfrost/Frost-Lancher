<template>
  <div
    data-testid="servers-page"
    class="servers-page oc-servers-page h-full w-full flex flex-col overflow-y-auto visible-scroll select-none px-6 md:px-10 py-6"
  >
    <!-- Header / Workspace Bar -->
    <div class="servers-header aurora-header shrink-0 mb-5">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div class="min-w-0">
          <div class="flex items-center gap-2.5 flex-wrap">
            <h1 class="text-2xl font-bold text-[var(--oc-text)] tracking-tight m-0">
              {{ t('servers.title') }}
            </h1>

            <!-- Active Instance Pill -->
            <button
              v-if="instance?.name"
              type="button"
              class="oc-profile-pill inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[var(--oc-text-secondary)] hover:text-[var(--oc-text)] transition-colors cursor-pointer"
              @click="openProfilePickerForActive"
            >
              <v-icon size="14">sports_esports</v-icon>
              <span>{{ instance.name }}</span>
              <span v-if="instance.runtime?.minecraft" class="font-mono text-[11px] opacity-80">({{ instance.runtime.minecraft }})</span>
            </button>
            <button
              v-else
              type="button"
              class="oc-profile-pill inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-amber-600 dark:text-amber-400 cursor-pointer"
              @click="openProfilePickerForActive"
            >
              <v-icon size="14">warning</v-icon>
              <span>{{ t('servers.noInstanceSelected', 'No profile selected (Click to choose)') }}</span>
            </button>
          </div>

          <p class="text-xs text-[var(--oc-text-secondary)] max-w-2xl leading-relaxed mt-1 m-0">
            {{ t('servers.subtitle') }}
          </p>
        </div>

        <!-- Header Action Controls -->
        <div class="flex items-center gap-2.5 flex-wrap shrink-0">
          <!-- Servers Sub-Page Switcher -->
          <div
            data-testid="servers-page-tabs"
            class="oc-segmented"
          >
            <button
              type="button"
              data-testid="servers-all-tab"
              class="oc-seg-tab inline-flex items-center gap-1.5 px-3 h-8 text-xs font-medium"
              :class="{ 'is-active': activeCategory !== 'partners' }"
              @click="selectServerPage('all')"
            >
              <v-icon size="14">dns</v-icon>
              <span>{{ t('servers.allServers', 'All Servers') }}</span>
            </button>
            <button
              type="button"
              data-testid="servers-partner-tab"
              class="oc-seg-tab inline-flex items-center gap-1.5 px-3 h-8 text-xs font-medium"
              :class="{ 'is-active': activeCategory === 'partners' }"
              @click="selectServerPage('partners')"
            >
              <v-icon size="14" :color="activeCategory === 'partners' ? '#f59e0b' : undefined">workspace_premium</v-icon>
              <span>{{ t('servers.partnerServers', 'Partner Servers') }}</span>
              <span
                class="px-1.5 py-0.2 rounded-full text-[10px] font-bold"
                :class="activeCategory === 'partners' ? 'bg-amber-500/20 text-amber-600 dark:text-amber-300' : 'bg-[var(--oc-ghost)] text-[var(--oc-text-secondary)]'"
              >
                {{ partnerServersCount }}
              </span>
            </button>
          </div>

          <!-- View mode toggle -->
          <div class="oc-segmented">
            <button
              type="button"
              class="oc-seg-icon"
              :class="{ 'is-active': viewMode === 'grid' }"
              v-shared-tooltip="t('servers.gridView', 'Grid View')"
              :aria-label="t('servers.gridView', 'Grid View')"
              @click="viewMode = 'grid'"
            >
              <v-icon size="16">grid_view</v-icon>
            </button>
            <button
              type="button"
              class="oc-seg-icon"
              :class="{ 'is-active': viewMode === 'list' }"
              v-shared-tooltip="t('servers.listView', 'List View')"
              :aria-label="t('servers.listView', 'List View')"
              @click="viewMode = 'list'"
            >
              <v-icon size="16">view_list</v-icon>
            </button>
          </div>

          <button
            v-if="hiddenServerIds.length > 0"
            type="button"
            data-testid="servers-restore-hidden-button"
            class="oc-btn-secondary h-9 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            @click="onRestoreHiddenServers"
          >
            <v-icon size="15">visibility</v-icon>
            <span>Restore ({{ hiddenServerIds.length }})</span>
          </button>

          <button
            v-if="isPartnerAdmin"
            type="button"
            data-testid="servers-manage-partners-button"
            class="oc-btn-secondary h-9 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer text-amber-600 dark:text-amber-300"
            @click="openPartnerManager()"
          >
            <v-icon size="15" color="#f59e0b">workspace_premium</v-icon>
            <span>Manage Partners</span>
          </button>

          <button
            type="button"
            data-testid="servers-refresh-all-button"
            class="oc-btn-secondary h-9 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            :disabled="isRefreshingAll"
            @click="pingAllServers(true)"
          >
            <v-progress-circular v-if="isRefreshingAll" indeterminate size="13" width="2" />
            <v-icon v-else size="15">refresh</v-icon>
            <span>{{ t('servers.refreshAll') }}</span>
          </button>

          <button
            type="button"
            data-testid="servers-add-button"
            class="oc-btn-primary h-9 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            @click="openAddDialog"
          >
            <v-icon size="16">add</v-icon>
            <span>{{ t('servers.addCustomServer', 'Add Custom Server') }}</span>
          </button>
        </div>
      </div>

      <!-- Compact OneClient Summary Ribbon -->
      <div class="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 mt-4 pt-4 border-t border-[var(--oc-border)]">
        <button
          type="button"
          class="frost-metric-tile flex items-center gap-2.5 px-3 py-2 text-left cursor-pointer"
          :class="{ 'is-metric-active': activeCategory === 'all' }"
          @click="selectServerPage('all')"
        >
          <v-icon size="17" class="text-[var(--oc-brand)] shrink-0">dns</v-icon>
          <div class="flex flex-col min-w-0">
            <span class="text-[11px] text-[var(--oc-text-secondary)] truncate">Total Servers</span>
            <span class="text-sm font-bold text-[var(--oc-text)] leading-tight">{{ allServers.length }}</span>
          </div>
        </button>

        <button
          type="button"
          data-testid="servers-partner-metric"
          class="frost-metric-tile flex items-center gap-2.5 px-3 py-2 text-left cursor-pointer"
          :class="{ 'is-metric-active-amber': activeCategory === 'partners' }"
          @click="selectServerPage(activeCategory === 'partners' ? 'all' : 'partners')"
        >
          <v-icon size="17" class="text-amber-500 shrink-0">workspace_premium</v-icon>
          <div class="flex flex-col min-w-0">
            <span class="text-[11px] text-[var(--oc-text-secondary)] truncate">{{ t('servers.partnerServers', 'Partner Servers') }}</span>
            <span class="text-sm font-bold text-amber-600 dark:text-amber-400 leading-tight">{{ partnerServersCount }}</span>
          </div>
        </button>

        <button
          type="button"
          class="frost-metric-tile flex items-center gap-2.5 px-3 py-2 text-left cursor-pointer"
          :class="{ 'is-metric-active': activeCategory === 'india' }"
          @click="activeCategory = 'india'"
        >
          <span class="text-sm shrink-0">🇮🇳</span>
          <div class="flex flex-col min-w-0">
            <span class="text-[11px] text-[var(--oc-text-secondary)] truncate">Indian Hub</span>
            <span class="text-sm font-bold text-[var(--oc-text)] leading-tight">{{ indianServersCount }}</span>
          </div>
        </button>

        <button
          type="button"
          class="frost-metric-tile flex items-center gap-2.5 px-3 py-2 text-left cursor-pointer"
          :class="{ 'is-metric-active': accountFilter === 'cracked' }"
          @click="accountFilter = accountFilter === 'cracked' ? 'all' : 'cracked'"
        >
          <v-icon size="17" class="text-emerald-500 shrink-0">lock_open</v-icon>
          <div class="flex flex-col min-w-0">
            <span class="text-[11px] text-[var(--oc-text-secondary)] truncate">Cracked & Free</span>
            <span class="text-sm font-bold text-emerald-600 dark:text-emerald-400 leading-tight">{{ crackedServersCount }}</span>
          </div>
        </button>

        <div class="frost-metric-tile flex items-center gap-2.5 px-3 py-2">
          <v-icon size="17" class="text-[var(--oc-brand)] shrink-0">group</v-icon>
          <div class="flex flex-col min-w-0">
            <span class="text-[11px] text-[var(--oc-text-secondary)] truncate">Online Players</span>
            <span class="text-sm font-bold text-[var(--oc-text)] leading-tight">{{ formatNumber(totalOnlinePlayers) }}</span>
          </div>
        </div>

        <button
          type="button"
          class="frost-metric-tile flex items-center gap-2.5 px-3 py-2 text-left cursor-pointer"
          :class="{ 'is-metric-active': activeCategory === 'custom' }"
          @click="activeCategory = 'custom'"
        >
          <v-icon size="17" class="text-[var(--oc-text-secondary)] shrink-0">bookmark</v-icon>
          <div class="flex flex-col min-w-0">
            <span class="text-[11px] text-[var(--oc-text-secondary)] truncate">My Added</span>
            <span class="text-sm font-bold text-[var(--oc-text)] leading-tight">{{ customServers.length }}</span>
          </div>
        </button>

        <button
          type="button"
          class="frost-metric-tile flex items-center gap-2.5 px-3 py-2 text-left cursor-pointer"
          :class="{ 'is-metric-active': activeCategory === 'favorites' }"
          @click="activeCategory = 'favorites'"
        >
          <v-icon size="17" class="text-amber-500 shrink-0">star</v-icon>
          <div class="flex flex-col min-w-0">
            <span class="text-[11px] text-[var(--oc-text-secondary)] truncate">Favorites</span>
            <span class="text-sm font-bold text-[var(--oc-text)] leading-tight">{{ favoriteServerIds.length }}</span>
          </div>
        </button>
      </div>
    </div>

    <!-- Search, Filter & Sort Toolbar -->
    <div class="shrink-0 flex flex-col gap-3 mb-5">
      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <!-- Search Field -->
        <div class="oc-search-box flex items-center gap-2 px-3 h-9 flex-1 min-w-[220px] max-w-md">
          <v-icon size="16" class="text-[var(--oc-text-secondary)] shrink-0">search</v-icon>
          <input
            v-model="searchQuery"
            type="text"
            data-testid="servers-search-input"
            :placeholder="t('servers.search')"
            class="flex-1 min-w-0 bg-transparent text-xs text-[var(--oc-text)] outline-none placeholder:text-[var(--oc-text-secondary)]"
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

        <!-- Import + Online-Only + Account Filter + Sort Controls -->
        <div class="flex items-center gap-2 flex-wrap">
          <button
            v-if="instanceServers.length > 0"
            type="button"
            class="oc-btn-secondary h-9 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            v-shared-tooltip="'Import servers from active Minecraft instance'"
            @click="importServersFromProfile"
          >
            <v-icon size="15">file_download</v-icon>
            <span>Import ({{ instanceServers.length }})</span>
          </button>

          <button
            type="button"
            class="oc-tab-pill h-9 px-3 text-xs font-medium inline-flex items-center gap-1.5"
            :class="{ 'is-active-emerald': onlineOnly }"
            @click="onlineOnly = !onlineOnly"
          >
            <v-icon size="14">sensors</v-icon>
            <span>{{ t('servers.onlineOnly', 'Online Only') }}</span>
          </button>

          <div class="oc-segmented">
            <button
              type="button"
              class="oc-seg-tab px-2.5 h-8 text-xs font-medium"
              :class="{ 'is-active': accountFilter === 'all' }"
              @click="accountFilter = 'all'"
            >
              {{ t('servers.allAccounts', 'All') }}
            </button>
            <button
              type="button"
              class="oc-seg-tab inline-flex items-center gap-1 px-2.5 h-8 text-xs font-medium"
              :class="{ 'is-active': accountFilter === 'cracked' }"
              v-shared-tooltip="t('servers.crackedTooltip', 'Cracked & Premium: Free / Offline accounts and official accounts can both play!')"
              @click="accountFilter = 'cracked'"
            >
              <v-icon size="13">lock_open</v-icon>
              <span>{{ t('servers.crackedOnly', 'Cracked') }}</span>
            </button>
            <button
              type="button"
              class="oc-seg-tab inline-flex items-center gap-1 px-2.5 h-8 text-xs font-medium"
              :class="{ 'is-active': accountFilter === 'premium' }"
              v-shared-tooltip="t('servers.premiumTooltip', 'Premium Only: Requires official paid Minecraft account')"
              @click="accountFilter = 'premium'"
            >
              <v-icon size="13">verified</v-icon>
              <span>{{ t('servers.premiumOnly', 'Premium') }}</span>
            </button>
          </div>

          <select
            v-model="sortBy"
            aria-label="Sort servers"
            class="oc-select-box h-9 px-3 text-xs font-medium outline-none cursor-pointer"
          >
            <option
              v-for="opt in sortOptions"
              :key="opt.value"
              :value="opt.value"
            >
              {{ opt.title }}
            </option>
          </select>
        </div>
      </div>

      <!-- Category Filter Pills -->
      <div class="oc-pills-scroll flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          v-for="cat in categories"
          :key="cat.id"
          type="button"
          class="frost-category-chip oc-tab-pill inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          :class="{ 'active-chip is-active': activeCategory === cat.id && cat.id !== 'partners', 'active-partner-chip is-active-partner': activeCategory === cat.id && cat.id === 'partners' }"
          @click="selectServerPage(cat.id)"
        >
          <span v-if="cat.flag" class="text-xs">{{ cat.flag }}</span>
          <v-icon v-else-if="cat.icon" size="14">{{ cat.icon }}</v-icon>
          <span>{{ cat.label }}</span>
          <span
            v-if="cat.id === 'partners' && partnerServersCount > 0"
            class="px-1.5 py-0.2 rounded-full text-[10px] font-bold"
            :class="activeCategory === cat.id ? 'bg-white/25' : 'bg-slate-900/10 dark:bg-white/20'"
          >
            {{ partnerServersCount }}
          </span>
          <span
            v-else-if="cat.id === 'india' && indianServersCount > 0"
            class="px-1.5 py-0.2 rounded-full text-[10px] font-bold"
            :class="activeCategory === cat.id ? 'bg-white/25' : 'bg-slate-900/10 dark:bg-white/20'"
          >
            {{ indianServersCount }}
          </span>
          <span
            v-else-if="cat.id === 'favorites' && favoriteServerIds.length > 0"
            class="px-1.5 py-0.2 rounded-full text-[10px] font-bold"
            :class="activeCategory === cat.id ? 'bg-white/25' : 'bg-slate-900/10 dark:bg-white/20'"
          >
            {{ favoriteServerIds.length }}
          </span>
          <span
            v-else-if="cat.id === 'custom' && customServers.length > 0"
            class="px-1.5 py-0.2 rounded-full text-[10px] font-bold"
            :class="activeCategory === cat.id ? 'bg-white/25' : 'bg-slate-900/10 dark:bg-white/20'"
          >
            {{ customServers.length }}
          </span>
        </button>
      </div>
    </div>

    <!-- Dedicated Partner Servers Spotlight Banner -->
    <div
      v-if="activeCategory === 'partners'"
      data-testid="partner-servers-banner"
      class="partner-spotlight-banner shrink-0 rounded-xl p-4 mb-5 border border-amber-500/35 bg-amber-500/10 dark:bg-amber-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div class="flex items-center gap-3 min-w-0">
        <div class="w-10 h-10 rounded-lg bg-amber-500/18 border border-amber-500/35 flex items-center justify-center text-amber-600 dark:text-amber-300 flex-shrink-0">
          <v-icon size="22">workspace_premium</v-icon>
        </div>
        <div class="min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <h2 class="text-sm font-bold text-[var(--oc-text)] m-0">
              {{ t('servers.partnerServers', 'Partner Servers') }}
            </h2>
            <span class="partner-badge-chip px-2 py-0.5 rounded-full text-[10px] font-bold">
              {{ t('servers.partnerBadge', 'Partners') }}
            </span>
          </div>
          <p class="text-xs text-[var(--oc-text-secondary)] mt-0.5 leading-relaxed m-0">
            {{ t('servers.partnerServersDesc', 'Official servers partnered with Frost Launcher — verified communities and featured multiplayer realms.') }}
          </p>
        </div>
      </div>

      <div class="flex items-center gap-2 flex-shrink-0">
        <button
          v-if="isPartnerAdmin"
          type="button"
          class="oc-btn-primary h-8 px-3 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          @click="openPartnerManager()"
        >
          <v-icon size="15">edit</v-icon>
          <span>Manage Partners</span>
        </button>

        <button
          type="button"
          class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 flex-shrink-0 cursor-pointer"
          @click="selectServerPage('all')"
        >
          <v-icon size="15">arrow_back</v-icon>
          <span>{{ t('servers.viewAllServers', 'All Servers') }}</span>
        </button>
      </div>
    </div>

    <!-- Servers Grid View -->
    <div
      v-if="filteredServers.length > 0 && viewMode === 'grid'"
      class="shrink-0 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 pb-12"
    >
      <template v-for="item in displayServers" :key="item.key">
        <!-- Dedicated Add Custom Server Card -->
        <div
          v-if="item.kind === 'add-custom'"
          data-testid="server-add-custom-card"
          class="server-card add-custom-card-animated animated-card flex flex-col items-center justify-center p-6 text-center group min-h-[240px] cursor-pointer"
          @click="openAddDialog"
        >
          <div class="w-14 h-14 rounded-xl bg-[var(--oc-brand-soft)] border border-[var(--oc-brand)]/35 flex items-center justify-center text-[var(--oc-brand)] transition-transform group-hover:scale-105 mb-3">
            <v-icon size="30">add</v-icon>
          </div>
          <h3 class="font-bold text-base text-[var(--oc-text)] m-0">
            {{ t('servers.addCustomServer', 'Add Your Own Server') }}
          </h3>
          <p class="text-xs text-[var(--oc-text-secondary)] max-w-xs mt-1.5 leading-relaxed m-0">
            {{ t('servers.addCustomServerDesc', 'Add your private SMP, Aternos, local LAN, or friend\'s server and play directly!') }}
          </p>
          <div class="flex items-center gap-2 mt-4">
            <button
              type="button"
              class="oc-btn-primary h-8 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              @click.stop="openAddDialog"
            >
              <v-icon size="15">add</v-icon>
              <span>{{ t('servers.addServer', 'Add Server') }}</span>
            </button>
            <button
              v-if="instanceServers.length > 0"
              type="button"
              class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              @click.stop="importServersFromProfile"
            >
              <v-icon size="14">file_download</v-icon>
              <span>Import ({{ instanceServers.length }})</span>
            </button>
          </div>
        </div>

        <!-- Server Cards -->
        <div
          v-else
          data-testid="server-card"
          class="server-card server-card-interactive animated-card group relative flex flex-col justify-between p-4"
          :class="{ 'custom-card': item.server.custom, 'partner-card': item.server.partner }"
          :style="{ animationDelay: `${Math.min(item.animationIndex * 28, 280)}ms` }"
        >
          <!-- Subtle Partner Highlight Ring -->
          <div v-if="item.server.partner" class="partner-fx-layer" aria-hidden="true">
            <span class="partner-fx-ring" />
          </div>

          <!-- Card Top: Favicon, Name, Tags, Ping -->
          <div>
            <div class="flex items-start gap-3">
              <!-- Server Favicon -->
              <div
                class="relative server-favicon-box flex-shrink-0 flex items-center justify-center cursor-pointer overflow-hidden"
                :class="{ 'partner-favicon-frame': item.server.partner }"
                @click="openServerDetails(item.server)"
              >
                <img
                  v-if="getServerStatus(item.server).favicon"
                  :src="getServerStatus(item.server).favicon"
                  :alt="item.server.name"
                  class="w-full h-full object-cover"
                  style="image-rendering: pixelated;"
                />
                <v-icon v-else size="24" :class="item.server.partner ? 'text-amber-500' : 'text-[var(--oc-brand)]'">dns</v-icon>

                <!-- Ping state dot -->
                <div class="absolute bottom-1 right-1 w-2.5 h-2.5 flex items-center justify-center pointer-events-none">
                  <div
                    class="w-2.5 h-2.5 rounded-full ring-2 ring-[var(--oc-card)]"
                    :class="[
                      getServerStatus(item.server).pinging ? 'bg-sky-400 animate-pulse' :
                      getServerStatus(item.server).online ? 'bg-emerald-500' : 'bg-slate-400'
                    ]"
                  />
                </div>
              </div>

              <!-- Server Info & Title -->
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span
                    class="font-semibold text-base text-[var(--oc-text)] truncate hover:underline cursor-pointer"
                    @click="openServerDetails(item.server)"
                  >
                    {{ item.server.name }}
                  </span>
                  <v-icon v-if="item.server.featured" size="15" color="#f59e0b" v-shared-tooltip="'Featured Server'">star</v-icon>
                  <span
                    v-if="item.server.partner"
                    data-testid="server-partner-badge"
                    class="partner-badge-chip text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1"
                    v-shared-tooltip="t('servers.partnerTooltip', 'Official Frost Launcher Partner Server')"
                  >
                    <v-icon size="11">workspace_premium</v-icon>
                    <span v-if="item.animationIndex === 0" class="partner-rank-pill mr-0.5">#1</span>
                    <span>{{ t('servers.partnerBadge', 'Partners') }}</span>
                  </span>
                  <span v-if="item.server.custom" class="oc-mini-pill oc-mini-pill--brand">
                    My Server
                  </span>
                  <span
                    v-if="item.server.isIndian || item.server.region === 'India'"
                    class="oc-mini-pill oc-mini-pill--amber inline-flex items-center gap-1"
                    v-shared-tooltip="'Hosted in India (Ultra-low ping)'"
                  >
                    <span>🇮🇳</span>
                    <span>India</span>
                  </span>
                  <span
                    v-else-if="item.server.region"
                    class="oc-mini-pill"
                  >
                    {{ item.server.region }}
                  </span>

                  <!-- Cracked vs Premium Badge -->
                  <span
                    class="oc-mini-pill inline-flex items-center gap-1"
                    :class="item.server.accountType === 'cracked' ? 'text-emerald-600 dark:text-emerald-400 border-emerald-500/35' : 'text-amber-700 dark:text-amber-300 border-amber-500/35'"
                    v-shared-tooltip="item.server.accountType === 'cracked'
                      ? t('servers.crackedTooltip', 'Cracked & Premium: Free / Offline accounts and Official accounts can both play!')
                      : t('servers.premiumTooltip', 'Premium Only: Requires official paid Minecraft account')
                    "
                  >
                    <v-icon size="11">{{ item.server.accountType === 'cracked' ? 'lock_open' : 'verified' }}</v-icon>
                    <span>{{ item.server.accountType === 'cracked' ? t('servers.crackedBadge', 'Cracked & Premium') : t('servers.premiumBadge', 'Premium Only') }}</span>
                  </span>
                </div>

                <!-- Host Address with Copy -->
                <div class="flex items-center gap-1.5 mt-1">
                  <span class="oc-ip-pill font-mono truncate">
                    {{ formatServerAddress(item.server) }}
                  </span>
                  <button
                    type="button"
                    data-testid="server-copy-ip"
                    class="text-[var(--oc-text-secondary)] hover:text-[var(--oc-text)] transition-colors cursor-pointer flex items-center justify-center w-5 h-5 rounded"
                    :class="{ 'text-emerald-600 dark:text-emerald-400 font-bold pop-active': copiedServerId === item.server.id }"
                    v-shared-tooltip="copiedServerId === item.server.id ? 'Copied to Clipboard!' : t('servers.copyIp')"
                    @click="copyAddress(item.server)"
                  >
                    <v-icon v-if="copiedServerId === item.server.id" size="13" color="emerald">done</v-icon>
                    <v-icon v-else size="13">content_copy</v-icon>
                  </button>
                </div>
              </div>

              <!-- Star Favorite & Signal Indicator -->
              <div class="flex flex-col items-end flex-shrink-0 gap-1">
                <div class="flex items-center gap-1.5">
                  <button
                    type="button"
                    class="text-[var(--oc-text-secondary)] hover:text-amber-500 transition-colors cursor-pointer"
                    :class="{ 'text-amber-500': isFavorite(item.server.id) }"
                    v-shared-tooltip="isFavorite(item.server.id) ? t('servers.unstarred', 'Remove from favorites') : t('servers.starred', 'Add to favorites')"
                    @click.stop="toggleServerFavorite(item.server)"
                  >
                    <v-icon size="18">{{ isFavorite(item.server.id) ? 'star' : 'star_outline' }}</v-icon>
                  </button>

                  <!-- 5-bar connection indicator -->
                  <div
                    class="flex items-end gap-0.5 h-3.5 cursor-pointer"
                    v-shared-tooltip="getServerStatus(item.server).ping >= 0 ? `${getServerStatus(item.server).ping} ms` : 'Offline / Pinging'"
                    @click="pingSingleServer(item.server, true)"
                  >
                    <span
                      v-for="bar in 5"
                      :key="bar"
                      class="w-[3px] rounded-xs transition-all"
                      :class="bar <= getSignalLevel(getServerStatus(item.server).ping)
                        ? (getServerStatus(item.server).ping < 100 ? 'bg-emerald-500 dark:bg-emerald-400' : getServerStatus(item.server).ping < 250 ? 'bg-amber-500 dark:bg-amber-400' : 'bg-rose-500 dark:bg-rose-400')
                        : 'bg-slate-300 dark:bg-white/15'"
                      :style="{ height: `${bar * 2 + 2}px` }"
                    />
                  </div>
                </div>

                <!-- Latency in ms -->
                <span
                  class="text-xs font-semibold"
                  :class="getServerStatus(item.server).online
                    ? (getServerStatus(item.server).ping < 100 ? 'text-emerald-600 dark:text-emerald-400' : getServerStatus(item.server).ping < 250 ? 'text-amber-600 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400')
                    : 'text-[var(--oc-text-secondary)]'"
                >
                  <template v-if="getServerStatus(item.server).pinging">
                    <v-progress-circular indeterminate size="10" width="1.5" color="primary" />
                  </template>
                  <template v-else-if="getServerStatus(item.server).online">
                    {{ getServerStatus(item.server).ping }} ms
                  </template>
                  <template v-else>
                    Offline
                  </template>
                </span>
              </div>
            </div>

            <!-- Players & Version Bar -->
            <div class="mt-3 px-3 py-2 rounded-lg bg-[var(--oc-page-elevated)] border border-[var(--oc-border)] flex flex-col gap-1.5">
              <div class="flex items-center justify-between text-xs">
                <div class="flex items-center gap-1.5 text-[var(--oc-text-secondary)]">
                  <v-icon size="14" class="text-[var(--oc-brand)]">group</v-icon>
                  <span v-if="getServerStatus(item.server).players.online >= 0" class="font-medium">
                    <span class="text-[var(--oc-text)] font-bold">{{ formatNumber(getServerStatus(item.server).players.online) }}</span>
                    <span> / {{ formatNumber(getServerStatus(item.server).players.max) }}</span>
                  </span>
                  <span v-else class="font-medium">
                    Players: --
                  </span>
                </div>

                <div class="flex items-center gap-1 text-[var(--oc-text-secondary)]">
                  <v-icon size="12">tag</v-icon>
                  <span class="truncate max-w-[130px] font-mono text-[11px]">{{ item.server.version || getServerStatus(item.server).versionName || '1.8 - 1.21' }}</span>
                </div>
              </div>

              <!-- Mini capacity progress bar -->
              <div
                v-if="getServerStatus(item.server).players.online >= 0 && getServerStatus(item.server).players.max > 0"
                class="w-full bg-[var(--oc-ghost)] h-1.5 rounded-full overflow-hidden"
              >
                <div
                  class="h-full bg-[var(--oc-brand)] transition-all duration-500"
                  :style="{ width: `${Math.min(100, Math.round((getServerStatus(item.server).players.online / getServerStatus(item.server).players.max) * 100))}%` }"
                />
              </div>
            </div>

            <!-- MOTD / Description -->
            <div class="mt-2.5 server-motd-slot min-h-[44px] text-xs text-slate-100 line-clamp-2 leading-relaxed flex items-center">
              <TextComponent
                v-if="getServerStatus(item.server).description && !isGenericUnknown(getServerStatus(item.server).description)"
                :source="getServerStatus(item.server).description"
              />
              <span v-else class="text-slate-200/90">
                {{ item.server.description }}
              </span>
            </div>

            <!-- Partner Benefits Callout -->
            <div
              v-if="item.server.partner"
              data-testid="server-partner-benefits"
              class="partner-benefits-box mt-2.5 p-2.5 rounded-lg border border-amber-500/40 relative overflow-hidden"
            >
              <div class="flex items-center justify-between gap-2 mb-1 flex-wrap">
                <div class="flex items-center gap-1.5">
                  <v-icon size="14" class="text-amber-600 dark:text-amber-300">auto_awesome</v-icon>
                  <span class="text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-200">
                    {{ t('servers.partnerBenefitsTitle', 'Partner Benefits') }}
                  </span>
                </div>
                <span class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-[var(--oc-brand-soft)] text-[var(--oc-text)] border border-[var(--oc-border)]">
                  <v-icon size="10">ac_unit</v-icon>
                  {{ t('servers.partnerPerksTag', 'Free Frost Title + Visible Effect') }}
                </span>
              </div>
              <p class="text-[11px] leading-relaxed font-medium text-[var(--oc-text)] m-0">
                {{ getPartnerBenefits(item.server) }}
              </p>
            </div>

            <!-- Tags -->
            <div class="flex items-center gap-1 mt-2.5 flex-wrap">
              <span
                v-for="tag in item.server.tags.slice(0, 4)"
                :key="tag"
                class="oc-mini-pill"
              >
                #{{ tag }}
              </span>
            </div>
          </div>

          <!-- Card Footer Actions -->
          <div class="flex items-center justify-between gap-2 mt-3.5 pt-3 border-t border-[var(--oc-border)]">
            <div class="flex items-center gap-1">
              <button
                type="button"
                class="oc-btn-ghost w-7 h-7 inline-flex items-center justify-center cursor-pointer"
                v-shared-tooltip="t('shared.refresh')"
                :disabled="getServerStatus(item.server).pinging"
                @click="pingSingleServer(item.server, true)"
              >
                <v-icon size="15">refresh</v-icon>
              </button>

              <button
                type="button"
                class="oc-btn-ghost w-7 h-7 inline-flex items-center justify-center cursor-pointer"
                v-shared-tooltip="t('servers.details', 'Server Details')"
                @click="openServerDetails(item.server)"
              >
                <v-icon size="15">info</v-icon>
              </button>

              <button
                v-if="item.server.custom"
                type="button"
                data-testid="server-edit-button"
                class="oc-btn-ghost w-7 h-7 inline-flex items-center justify-center cursor-pointer"
                v-shared-tooltip="t('shared.edit')"
                @click="openEditDialog(item.server)"
              >
                <v-icon size="15">edit</v-icon>
              </button>

              <button
                type="button"
                data-testid="server-delete-button"
                class="oc-btn-ghost w-7 h-7 inline-flex items-center justify-center text-rose-500 cursor-pointer"
                v-shared-tooltip="deleteTooltip(item.server)"
                @click="requestDeleteServer(item.server)"
              >
                <v-icon size="15">delete</v-icon>
              </button>
            </div>

            <div class="flex items-center gap-2">
              <button
                type="button"
                data-testid="server-add-to-instance"
                class="oc-btn-secondary h-8 px-2.5 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                :class="{ 'text-emerald-600 dark:text-emerald-400 border-emerald-500/40': isServerInActiveInstance(item.server) }"
                v-shared-tooltip="isServerInActiveInstance(item.server) ? `Added to ${instance?.name || 'profile'} (click to remove)` : t('servers.addToInstance')"
                @click="toggleServerInActiveInstance(item.server)"
              >
                <v-icon size="14">{{ isServerInActiveInstance(item.server) ? 'check' : 'playlist_add' }}</v-icon>
                <span>{{ isServerInActiveInstance(item.server) ? 'Added' : 'Add' }}</span>
              </button>

              <button
                type="button"
                data-testid="server-play-button"
                class="oc-btn-primary h-8 px-3 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                @click="launchServerDirectly(item.server)"
              >
                <v-icon size="15">play_arrow</v-icon>
                <span>{{ t('servers.playDirect') }}</span>
              </button>
            </div>
          </div>
        </div>
      </template>
    </div>

    <!-- Servers Compact List View -->
    <div
      v-else-if="filteredServers.length > 0 && viewMode === 'list'"
      class="shrink-0 flex flex-col gap-2 pb-12"
    >
      <template v-for="item in displayServers" :key="item.key">
        <!-- Dedicated Add Custom Server Row -->
        <div
          v-if="item.kind === 'add-custom'"
          data-testid="server-add-custom-row"
          class="add-custom-card-animated flex items-center justify-between p-3.5 cursor-pointer"
          @click="openAddDialog"
        >
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-lg bg-[var(--oc-brand-soft)] flex items-center justify-center text-[var(--oc-brand)]">
              <v-icon size="20">add</v-icon>
            </div>
            <div class="flex flex-col">
              <span class="text-sm font-semibold text-[var(--oc-text)]">
                {{ t('servers.addCustomServer', 'Add Your Own Server') }}
              </span>
              <span class="text-xs text-[var(--oc-text-secondary)]">
                Add private SMP, Aternos, LAN or friend's IP and play directly
              </span>
            </div>
          </div>
          <button
            type="button"
            class="oc-btn-primary h-8 px-3 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            @click.stop="openAddDialog"
          >
            <v-icon size="15">add</v-icon>
            <span>{{ t('servers.addServer') }}</span>
          </button>
        </div>

        <!-- Server Rows -->
        <div
          v-else
          data-testid="server-card"
          class="server-card server-row-interactive animated-card group relative overflow-hidden flex items-center justify-between px-4 py-3 gap-4"
          :class="{ 'custom-card': item.server.custom, 'partner-card': item.server.partner }"
          :style="{ animationDelay: `${Math.min(item.animationIndex * 20, 220)}ms` }"
        >
          <div v-if="item.server.partner" class="partner-fx-layer partner-fx-layer--row" aria-hidden="true">
            <span class="partner-fx-ring" />
          </div>

          <!-- Left: Favicon, Name, Host -->
          <div class="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              class="text-[var(--oc-text-secondary)] hover:text-amber-500 transition-colors flex-shrink-0 cursor-pointer"
              :class="{ 'text-amber-500': isFavorite(item.server.id) }"
              @click.stop="toggleServerFavorite(item.server)"
            >
              <v-icon size="18">{{ isFavorite(item.server.id) ? 'star' : 'star_outline' }}</v-icon>
            </button>

            <div
              class="relative w-9 h-9 rounded-lg overflow-hidden bg-[var(--oc-page-elevated)] flex-shrink-0 border border-[var(--oc-border)] flex items-center justify-center cursor-pointer"
              :class="{ 'partner-favicon-frame': item.server.partner }"
              @click="openServerDetails(item.server)"
            >
              <img
                v-if="getServerStatus(item.server).favicon"
                :src="getServerStatus(item.server).favicon"
                :alt="item.server.name"
                class="w-full h-full object-cover"
                style="image-rendering: pixelated;"
              />
              <v-icon v-else size="18" :class="item.server.partner ? 'text-amber-500' : 'text-[var(--oc-brand)]'">dns</v-icon>
              <div
                class="absolute bottom-0.5 right-0.5 w-2 h-2 rounded-full ring-1 ring-[var(--oc-card)]"
                :class="getServerStatus(item.server).online ? 'bg-emerald-500' : 'bg-slate-400'"
              />
            </div>

            <div class="flex flex-col min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span
                  class="font-semibold text-sm text-[var(--oc-text)] truncate hover:underline cursor-pointer"
                  @click="openServerDetails(item.server)"
                >
                  {{ item.server.name }}
                </span>
                <span
                  v-if="item.server.partner"
                  data-testid="server-partner-badge"
                  class="partner-badge-chip text-[9px] px-1.5 py-0.5 rounded-full font-bold inline-flex items-center gap-1"
                  v-shared-tooltip="t('servers.partnerTooltip', 'Official Frost Launcher Partner Server')"
                >
                  <v-icon size="10">workspace_premium</v-icon>
                  <span v-if="item.animationIndex === 0" class="mr-0.5">#1</span>
                  <span>{{ t('servers.partnerBadge', 'Partners') }}</span>
                </span>
                <span v-if="item.server.custom" class="oc-mini-pill oc-mini-pill--brand">
                  My Server
                </span>
                <span
                  v-if="item.server.isIndian || item.server.region === 'India'"
                  class="oc-mini-pill oc-mini-pill--amber"
                >
                  🇮🇳 India
                </span>
                <v-icon v-else-if="item.server.featured" size="13" color="#f59e0b">star</v-icon>
                <span
                  class="oc-mini-pill inline-flex items-center gap-1"
                  :class="item.server.accountType === 'cracked' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-300'"
                >
                  <v-icon size="10">{{ item.server.accountType === 'cracked' ? 'lock_open' : 'verified' }}</v-icon>
                  {{ item.server.accountType === 'cracked' ? 'Cracked' : 'Premium' }}
                </span>
              </div>
              <div class="flex items-center gap-1.5 mt-0.5">
                <span class="text-xs font-mono text-[var(--oc-text-secondary)] truncate">{{ formatServerAddress(item.server) }}</span>
                <button
                  type="button"
                  data-testid="server-copy-ip"
                  class="text-[var(--oc-text-secondary)] hover:text-[var(--oc-text)] transition-colors flex items-center justify-center w-4 h-4 cursor-pointer"
                  :class="{ 'text-emerald-500 dark:text-emerald-400 font-bold pop-active': copiedServerId === item.server.id }"
                  v-shared-tooltip="copiedServerId === item.server.id ? 'Copied!' : t('servers.copyIp')"
                  @click="copyAddress(item.server)"
                >
                  <v-icon v-if="copiedServerId === item.server.id" size="12" color="emerald">done</v-icon>
                  <v-icon v-else size="12">content_copy</v-icon>
                </button>
              </div>
              <div
                v-if="item.server.partner"
                class="flex items-center gap-1 mt-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-200/90 truncate"
                v-shared-tooltip="getPartnerBenefits(item.server)"
              >
                <v-icon size="12" class="text-amber-500 flex-shrink-0">auto_awesome</v-icon>
                <span class="truncate">{{ t('servers.partnerBenefitsTitle', 'Partner Benefits') }}: {{ getPartnerBenefits(item.server) }}</span>
              </div>
            </div>
          </div>

          <!-- Middle: Players & Version -->
          <div class="hidden md:flex items-center gap-6 flex-shrink-0 text-xs text-[var(--oc-text-secondary)]">
            <div class="flex items-center gap-1.5 min-w-[110px]">
              <v-icon size="14" class="text-[var(--oc-brand)]">group</v-icon>
              <span v-if="getServerStatus(item.server).players.online >= 0" class="font-medium text-[var(--oc-text)]">
                {{ formatNumber(getServerStatus(item.server).players.online) }}
                <span class="text-[var(--oc-text-secondary)]">/ {{ formatNumber(getServerStatus(item.server).players.max) }}</span>
              </span>
              <span v-else>--</span>
            </div>

            <div class="flex items-center gap-1 min-w-[100px] font-mono text-[11px]">
              <v-icon size="12">tag</v-icon>
              <span class="truncate">{{ item.server.version || getServerStatus(item.server).versionName || '1.8 - 1.21' }}</span>
            </div>
          </div>

          <!-- Latency -->
          <div class="flex items-center gap-2 flex-shrink-0">
            <div class="flex items-end gap-0.5 h-3">
              <span
                v-for="bar in 5"
                :key="bar"
                class="w-[2.5px] rounded-xs"
                :class="bar <= getSignalLevel(getServerStatus(item.server).ping)
                  ? (getServerStatus(item.server).ping < 100 ? 'bg-emerald-500 dark:bg-emerald-400' : getServerStatus(item.server).ping < 250 ? 'bg-amber-500 dark:bg-amber-400' : 'bg-rose-500 dark:bg-rose-400')
                  : 'bg-slate-300 dark:bg-white/15'"
                :style="{ height: `${bar * 2 + 1}px` }"
              />
            </div>
            <span
              class="text-xs font-semibold min-w-[50px] text-right"
              :class="getServerStatus(item.server).online
                ? (getServerStatus(item.server).ping < 100 ? 'text-emerald-600 dark:text-emerald-400' : getServerStatus(item.server).ping < 250 ? 'text-amber-600 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400')
                : 'text-[var(--oc-text-secondary)]'"
            >
              {{ getServerStatus(item.server).online ? getServerStatus(item.server).ping + ' ms' : 'Offline' }}
            </span>
          </div>

          <!-- Actions -->
          <div class="flex items-center gap-1.5 flex-shrink-0">
            <button
              type="button"
              class="oc-btn-ghost w-7 h-7 inline-flex items-center justify-center cursor-pointer"
              v-shared-tooltip="t('servers.details', 'Server Details')"
              @click="openServerDetails(item.server)"
            >
              <v-icon size="15">info</v-icon>
            </button>

            <button
              v-if="item.server.custom"
              type="button"
              data-testid="server-edit-button"
              class="oc-btn-ghost w-7 h-7 inline-flex items-center justify-center cursor-pointer"
              v-shared-tooltip="t('shared.edit')"
              @click="openEditDialog(item.server)"
            >
              <v-icon size="15">edit</v-icon>
            </button>
            <button
              type="button"
              data-testid="server-delete-button"
              class="oc-btn-ghost w-7 h-7 inline-flex items-center justify-center text-rose-500 cursor-pointer"
              v-shared-tooltip="deleteTooltip(item.server)"
              @click="requestDeleteServer(item.server)"
            >
              <v-icon size="15">delete</v-icon>
            </button>

            <button
              type="button"
              data-testid="server-add-to-instance"
              class="oc-btn-secondary h-7 px-2.5 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              :class="{ 'text-emerald-600 dark:text-emerald-400 border-emerald-500/40': isServerInActiveInstance(item.server) }"
              v-shared-tooltip="isServerInActiveInstance(item.server) ? `Added to ${instance?.name || 'profile'} (click to remove)` : t('servers.addToInstance')"
              @click="toggleServerInActiveInstance(item.server)"
            >
              <v-icon size="14">{{ isServerInActiveInstance(item.server) ? 'check' : 'playlist_add' }}</v-icon>
              <span>{{ isServerInActiveInstance(item.server) ? 'Added' : 'Add' }}</span>
            </button>

            <button
              type="button"
              data-testid="server-play-button"
              class="oc-btn-primary h-7 px-3 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
              @click="launchServerDirectly(item.server)"
            >
              <v-icon size="14">play_arrow</v-icon>
              <span>{{ t('servers.playDirect') }}</span>
            </button>
          </div>
        </div>
      </template>
    </div>

    <!-- Empty State -->
    <div v-else class="flex flex-col items-center justify-center py-16 text-center">
      <div class="w-14 h-14 rounded-xl bg-[var(--oc-card)] border border-[var(--oc-border)] flex items-center justify-center text-[var(--oc-text-secondary)] mb-4">
        <v-icon size="32">
          {{ activeCategory === 'favorites' ? 'star_border' : (activeCategory === 'custom' ? 'bookmark_border' : (activeCategory === 'partners' ? 'workspace_premium' : 'search_off')) }}
        </v-icon>
      </div>
      <h3 class="text-base font-semibold text-[var(--oc-text)] mb-1">
        {{ activeCategory === 'favorites' ? 'No favorite servers yet' : (activeCategory === 'custom' ? 'No custom servers added yet' : (activeCategory === 'partners' ? t('servers.noPartnerServersFound', 'No partner servers match your filters') : t('servers.noServersFound'))) }}
      </h3>
      <p class="text-xs text-[var(--oc-text-secondary)] max-w-sm mb-4">
        {{ activeCategory === 'favorites'
          ? 'Star any server on the list to bookmark it here for quick access!'
          : (activeCategory === 'custom'
            ? 'Add your private SMP, Aternos server, local LAN, or friend\'s server to play directly anytime!'
            : (activeCategory === 'partners'
              ? 'Try clearing your search or account filters to view official Frost Launcher partner servers.'
              : 'Try searching for another server name, gamemode, or add your own server!')) }}
      </p>
      <div class="flex items-center gap-2">
        <button
          v-if="searchQuery || activeCategory !== 'all' || onlineOnly"
          type="button"
          class="oc-btn-secondary h-9 px-3.5 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          @click="resetFilters"
        >
          <v-icon size="15">filter_alt_off</v-icon>
          <span>Reset Filters</span>
        </button>
        <button
          type="button"
          class="oc-btn-primary h-9 px-4 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          @click="openAddDialog"
        >
          <v-icon size="16">add</v-icon>
          <span>{{ t('servers.addCustomServer', 'Add Your Own Server') }}</span>
        </button>
      </div>
    </div>

    <!-- Server Detail Modal -->
    <v-dialog
      v-model="detailDialogVisible"
      data-testid="server-detail-dialog"
      max-width="650"
    >
      <v-card v-if="selectedDetailServer" class="oc-server-dialog rounded-2xl border border-[var(--oc-border)] bg-[var(--oc-page-elevated)] text-[var(--oc-text)] p-5 overflow-hidden">
        <!-- Dialog Header -->
        <div class="flex items-start justify-between gap-3 pb-4 border-b border-[var(--oc-border)]">
          <div class="flex items-center gap-3 min-w-0">
            <div class="relative w-12 h-12 rounded-xl overflow-hidden bg-[var(--oc-card)] flex-shrink-0 border border-[var(--oc-border)] flex items-center justify-center">
              <img
                v-if="getServerStatus(selectedDetailServer).favicon"
                :src="getServerStatus(selectedDetailServer).favicon"
                :alt="selectedDetailServer.name"
                class="w-full h-full object-cover"
                style="image-rendering: pixelated;"
              />
              <v-icon v-else size="26" class="text-[var(--oc-brand)]">dns</v-icon>
            </div>

            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <h2 class="text-lg font-bold text-[var(--oc-text)] truncate m-0">
                  {{ selectedDetailServer.name }}
                </h2>
                <v-icon v-if="selectedDetailServer.featured" size="16" color="#f59e0b">star</v-icon>
                <span
                  v-if="selectedDetailServer.partner"
                  class="partner-badge-chip px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1"
                >
                  <v-icon size="11">workspace_premium</v-icon>
                  {{ t('servers.partnerBadge', 'Partners') }}
                </span>
                <span v-if="selectedDetailServer.custom" class="oc-mini-pill oc-mini-pill--brand">
                  My Server
                </span>
                <span v-else-if="selectedDetailServer.region" class="oc-mini-pill">
                  {{ selectedDetailServer.region }}
                </span>
              </div>

              <!-- Address with copy -->
              <div class="flex items-center gap-2 mt-1">
                <span class="oc-ip-pill font-mono">
                  {{ formatServerAddress(selectedDetailServer) }}
                </span>
                <button
                  type="button"
                  class="oc-btn-ghost w-6 h-6 inline-flex items-center justify-center cursor-pointer"
                  :class="{ 'text-emerald-500 pop-active': copiedServerId === selectedDetailServer.id }"
                  v-shared-tooltip="copiedServerId === selectedDetailServer.id ? 'Copied!' : t('servers.copyIp')"
                  @click="copyAddress(selectedDetailServer)"
                >
                  <v-icon size="13">{{ copiedServerId === selectedDetailServer.id ? 'done' : 'content_copy' }}</v-icon>
                </button>
              </div>
            </div>
          </div>

          <div class="flex items-center gap-1">
            <button
              type="button"
              class="oc-btn-ghost w-8 h-8 inline-flex items-center justify-center cursor-pointer"
              :class="{ 'text-amber-500': isFavorite(selectedDetailServer.id) }"
              @click="toggleServerFavorite(selectedDetailServer)"
            >
              <v-icon size="18">{{ isFavorite(selectedDetailServer.id) ? 'star' : 'star_outline' }}</v-icon>
            </button>
            <button
              type="button"
              class="oc-btn-ghost w-8 h-8 inline-flex items-center justify-center cursor-pointer"
              @click="detailDialogVisible = false"
            >
              <v-icon size="18">close</v-icon>
            </button>
          </div>
        </div>

        <!-- Dialog Body: Live Stats & Description -->
        <div class="py-4 space-y-4">
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div class="p-2.5 rounded-lg bg-[var(--oc-card)] border border-[var(--oc-border)] flex flex-col">
              <span class="text-[11px] text-[var(--oc-text-secondary)]">Status</span>
              <div class="flex items-center gap-1.5 mt-0.5">
                <div
                  class="w-2 h-2 rounded-full"
                  :class="getServerStatus(selectedDetailServer).online ? 'bg-emerald-500 dark:bg-emerald-400' : 'bg-gray-500'"
                />
                <span class="text-xs font-bold" :class="getServerStatus(selectedDetailServer).online ? 'text-emerald-600 dark:text-emerald-400' : 'text-[var(--oc-text-secondary)]'">
                  {{ getServerStatus(selectedDetailServer).online ? 'Online' : 'Offline' }}
                </span>
              </div>
            </div>

            <div class="p-2.5 rounded-lg bg-[var(--oc-card)] border border-[var(--oc-border)] flex flex-col">
              <span class="text-[11px] text-[var(--oc-text-secondary)]">Latency</span>
              <span class="text-xs font-bold text-[var(--oc-text)] mt-0.5">
                {{ getServerStatus(selectedDetailServer).online ? getServerStatus(selectedDetailServer).ping + ' ms' : '--' }}
              </span>
            </div>

            <div class="p-2.5 rounded-lg bg-[var(--oc-card)] border border-[var(--oc-border)] flex flex-col">
              <span class="text-[11px] text-[var(--oc-text-secondary)]">Online Players</span>
              <span class="text-xs font-bold text-[var(--oc-brand)] mt-0.5">
                {{ getServerStatus(selectedDetailServer).players.online >= 0 ? formatNumber(getServerStatus(selectedDetailServer).players.online) : '--' }}
              </span>
            </div>

            <div class="p-2.5 rounded-lg bg-[var(--oc-card)] border border-[var(--oc-border)] flex flex-col">
              <span class="text-[11px] text-[var(--oc-text-secondary)]">Version</span>
              <span class="text-xs font-bold text-[var(--oc-text)] mt-0.5 truncate">
                {{ selectedDetailServer.version || getServerStatus(selectedDetailServer).versionName || '1.8 - 1.21' }}
              </span>
            </div>
          </div>

          <div
            v-if="getServerStatus(selectedDetailServer).players.online >= 0 && getServerStatus(selectedDetailServer).players.max > 0"
            class="space-y-1"
          >
            <div class="flex justify-between text-xs text-[var(--oc-text-secondary)]">
              <span>Server Capacity</span>
              <span>
                {{ formatNumber(getServerStatus(selectedDetailServer).players.online) }} / {{ formatNumber(getServerStatus(selectedDetailServer).players.max) }}
                ({{ Math.min(100, Math.round((getServerStatus(selectedDetailServer).players.online / getServerStatus(selectedDetailServer).players.max) * 100)) }}%)
              </span>
            </div>
            <div class="w-full bg-[var(--oc-ghost)] h-2 rounded-full overflow-hidden">
              <div
                class="h-full bg-[var(--oc-brand)] rounded-full transition-all duration-300"
                :style="{ width: `${Math.min(100, Math.round((getServerStatus(selectedDetailServer).players.online / getServerStatus(selectedDetailServer).players.max) * 100))}%` }"
              />
            </div>
          </div>

          <div
            v-if="selectedDetailServer.partner"
            class="space-y-2.5"
          >
            <div class="p-3 rounded-lg border border-amber-500/35 bg-amber-500/12 dark:bg-amber-950/35 flex items-center gap-2.5">
              <div class="w-9 h-9 rounded-lg bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center flex-shrink-0">
                <v-icon size="20">workspace_premium</v-icon>
              </div>
              <div class="flex flex-col min-w-0">
                <span class="text-xs font-bold text-[var(--oc-text)]">
                  {{ t('servers.partnerTooltip', 'Official Frost Launcher Partner Server') }}
                </span>
                <span class="text-[11px] text-[var(--oc-text-secondary)]">
                  {{ t('servers.partnerServersDesc', 'Official servers partnered with Frost Launcher — verified communities and featured multiplayer realms.') }}
                </span>
              </div>
            </div>

            <div
              data-testid="server-detail-partner-benefits"
              class="partner-benefits-box p-3 rounded-lg border border-amber-500/45 dark:border-amber-400/40 relative overflow-hidden"
            >
              <div class="flex items-center justify-between gap-2 mb-1.5 flex-wrap">
                <div class="flex items-center gap-1.5">
                  <v-icon size="16" class="text-amber-600 dark:text-amber-300">auto_awesome</v-icon>
                  <span class="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-200">
                    {{ t('servers.partnerBenefitsTitle', 'Partner Benefits') }}
                  </span>
                </div>
                <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--oc-brand-soft)] text-[var(--oc-text)] border border-[var(--oc-border)]">
                  <v-icon size="11">ac_unit</v-icon>
                  {{ t('servers.partnerPerksTag', 'Free Frost Title + Visible Effect') }}
                </span>
              </div>
              <p class="text-xs leading-relaxed font-medium text-[var(--oc-text)] m-0">
                {{ getPartnerBenefits(selectedDetailServer) }}
              </p>
            </div>
          </div>

          <div
            class="p-3 rounded-lg border flex items-center justify-between gap-3"
            :class="selectedDetailServer.accountType === 'cracked' ? 'border-emerald-500/30 bg-emerald-500/10 dark:bg-emerald-950/30' : 'border-amber-500/30 bg-amber-500/10 dark:bg-amber-950/30'"
          >
            <div class="flex items-center gap-2.5 min-w-0">
              <div
                class="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
                :class="selectedDetailServer.accountType === 'cracked' ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400' : 'bg-amber-500/20 text-amber-600 dark:text-amber-400'"
              >
                <v-icon size="20">{{ selectedDetailServer.accountType === 'cracked' ? 'lock_open' : 'verified' }}</v-icon>
              </div>
              <div class="flex flex-col min-w-0">
                <span class="text-xs font-bold text-[var(--oc-text)]">
                  {{ selectedDetailServer.accountType === 'cracked' ? t('servers.crackedSupportedNotice') : t('servers.premiumOnlyNotice') }}
                </span>
                <span class="text-[11px] text-[var(--oc-text-secondary)]">
                  {{ selectedDetailServer.accountType === 'cracked'
                    ? 'Free / Offline accounts (Frost Launcher) & official Microsoft accounts can both join without error.'
                    : 'Requires an official purchased Minecraft account from Microsoft / Mojang.'
                  }}
                </span>
              </div>
            </div>

            <div
              v-if="selectedDetailServer.isIndian || selectedDetailServer.region === 'India'"
              class="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-500/15 border border-orange-500/40 text-orange-700 dark:text-orange-300 text-xs font-bold flex-shrink-0"
            >
              <span>🇮🇳</span>
              <span>Indian Server</span>
            </div>
          </div>

          <!-- MOTD Display -->
          <div class="p-3 rounded-lg bg-[#11171c] border border-[var(--oc-border)]">
            <span class="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1 block">Live Server MOTD</span>
            <div class="text-xs text-gray-200 leading-relaxed font-sans">
              <TextComponent
                v-if="getServerStatus(selectedDetailServer).description && !isGenericUnknown(getServerStatus(selectedDetailServer).description)"
                :source="getServerStatus(selectedDetailServer).description"
              />
              <span v-else class="text-gray-300">
                {{ selectedDetailServer.description }}
              </span>
            </div>
            <p
              v-if="getServerStatus(selectedDetailServer).description && !isGenericUnknown(getServerStatus(selectedDetailServer).description) && selectedDetailServer.description"
              class="text-[11px] text-gray-300/85 mt-2 pt-2 border-t border-white/10 leading-relaxed mb-0"
            >
              {{ selectedDetailServer.description }}
            </p>
          </div>

          <!-- Player Sample -->
          <div
            v-if="(getServerStatus(selectedDetailServer).players.sample?.length ?? 0) > 0"
            class="space-y-1.5"
          >
            <span class="text-[11px] font-semibold uppercase tracking-wider text-[var(--oc-text-secondary)] block">Sample Players Online</span>
            <div class="flex flex-wrap gap-1.5">
              <span
                v-for="samplePlayer in (getServerStatus(selectedDetailServer).players.sample || [])"
                :key="samplePlayer.id || samplePlayer.name"
                class="oc-mini-pill inline-flex items-center gap-1"
              >
                <v-icon size="12">person</v-icon>
                {{ samplePlayer.name }}
              </span>
            </div>
          </div>

          <!-- Tags -->
          <div class="flex flex-wrap gap-1.5">
            <span
              v-for="tag in selectedDetailServer.tags"
              :key="tag"
              class="oc-mini-pill"
            >
              #{{ tag }}
            </span>
          </div>

          <div v-if="selectedDetailServer.website" class="flex items-center gap-2 pt-1">
            <button
              type="button"
              class="oc-btn-ghost h-8 px-2.5 text-xs font-medium text-[var(--oc-brand)] inline-flex items-center gap-1.5 cursor-pointer"
              @click="openUrl(selectedDetailServer.website)"
            >
              <v-icon size="14">open_in_new</v-icon>
              <span>Official Website ({{ selectedDetailServer.website }})</span>
            </button>
          </div>
        </div>

        <!-- Dialog Footer Actions -->
        <div class="flex items-center justify-between gap-3 pt-3 border-t border-[var(--oc-border)]">
          <div class="flex items-center gap-2">
            <button
              type="button"
              class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              :disabled="getServerStatus(selectedDetailServer).pinging"
              @click="pingSingleServer(selectedDetailServer, true)"
            >
              <v-icon size="14">refresh</v-icon>
              <span>Re-ping</span>
            </button>

            <button
              type="button"
              class="oc-btn-ghost h-8 px-2.5 text-xs font-medium text-rose-500 inline-flex items-center gap-1 cursor-pointer"
              @click="requestDeleteServer(selectedDetailServer); detailDialogVisible = false"
            >
              <v-icon size="14">delete</v-icon>
              <span>{{ t('shared.delete') }}</span>
            </button>
          </div>

          <div class="flex items-center gap-2">
            <button
              type="button"
              class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              :class="{ 'text-emerald-600 dark:text-emerald-400 border-emerald-500/40': isServerInActiveInstance(selectedDetailServer) }"
              @click="toggleServerInActiveInstance(selectedDetailServer)"
            >
              <v-icon size="14">{{ isServerInActiveInstance(selectedDetailServer) ? 'check' : 'playlist_add' }}</v-icon>
              <span>{{ isServerInActiveInstance(selectedDetailServer) ? 'Added to Instance' : 'Add to Instance' }}</span>
            </button>

            <button
              type="button"
              class="oc-btn-primary h-8 px-4 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              @click="launchServerDirectly(selectedDetailServer)"
            >
              <v-icon size="15">play_arrow</v-icon>
              <span>{{ t('servers.playDirect') }}</span>
            </button>
          </div>
        </div>
      </v-card>
    </v-dialog>

    <!-- Add / Edit Server Dialog -->
    <v-dialog
      v-model="serverDialogVisible"
      data-testid="server-add-dialog"
      max-width="540"
    >
      <v-card class="oc-server-dialog rounded-2xl border border-[var(--oc-border)] bg-[var(--oc-page-elevated)] text-[var(--oc-text)] p-5">
        <v-card-item class="pb-2">
          <template #prepend>
            <div class="w-10 h-10 rounded-lg bg-[var(--oc-brand-soft)] flex items-center justify-center text-[var(--oc-brand)] mr-2">
              <v-icon size="20">{{ editingServerId ? 'edit' : 'dns' }}</v-icon>
            </div>
          </template>
          <v-card-title class="text-base font-bold text-[var(--oc-text)]">
            {{ editingServerId ? t('servers.editServer') : t('servers.addCustomServer', 'Add Your Own Server') }}
          </v-card-title>
          <v-card-subtitle class="text-xs text-[var(--oc-text-secondary)]">
            Add any private SMP, Aternos, local LAN, or friend's Minecraft server IP to play directly.
          </v-card-subtitle>
        </v-card-item>

        <v-card-text class="space-y-4 pt-3">
          <div>
            <label class="text-xs font-semibold text-[var(--oc-text)] block mb-1.5">
              Server Address (IP:Port) <span class="text-rose-500">*</span>
            </label>
            <div class="flex items-center gap-2">
              <v-text-field
                v-model="serverForm.host"
                data-testid="server-add-dialog-host"
                placeholder="e.g. play.myserver.net or 192.168.1.100:25565"
                variant="outlined"
                density="comfortable"
                rounded="lg"
                hide-details="auto"
                :rules="[v => !!v || 'Server address is required']"
                class="flex-1"
                @keyup.enter="testServerConnection"
              />
              <button
                type="button"
                data-testid="server-test-ping-button"
                class="oc-btn-secondary h-[44px] px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                :disabled="!serverForm.host.trim() || isTestingPing"
                @click="testServerConnection"
              >
                <v-progress-circular v-if="isTestingPing" indeterminate size="13" width="2" />
                <v-icon v-else size="16">sensors</v-icon>
                <span>{{ t('servers.testConnection', 'Test') }}</span>
              </button>
            </div>
          </div>

          <div
            v-if="testPingResult"
            class="p-3 rounded-lg border transition-all"
            :class="testPingResult.online ? 'border-emerald-500/40 bg-emerald-500/10 dark:bg-emerald-950/30' : 'border-rose-500/40 bg-rose-500/10 dark:bg-rose-950/30'"
          >
            <div class="flex items-center justify-between">
              <div class="flex items-center gap-2">
                <div
                  class="w-2.5 h-2.5 rounded-full"
                  :class="testPingResult.online ? 'bg-emerald-500 dark:bg-emerald-400 animate-pulse' : 'bg-rose-500 dark:bg-rose-400'"
                />
                <span class="text-xs font-bold text-[var(--oc-text)]">
                  {{ testPingResult.online ? 'Server Online & Reachable' : 'Offline / Unreachable (Check IP & Port)' }}
                </span>
                <span v-if="testPingResult.online && testPingResult.ping >= 0" class="text-xs text-emerald-600 dark:text-emerald-300 font-mono">
                  ({{ testPingResult.ping }} ms)
                </span>
              </div>
              <span v-if="testPingResult.versionName" class="text-xs text-[var(--oc-text-secondary)] font-mono">
                {{ testPingResult.versionName }}
              </span>
            </div>

            <div v-if="testPingResult.description" class="text-xs text-[var(--oc-text-secondary)] mt-2 line-clamp-1 border-t border-[var(--oc-border)] pt-1.5">
              <TextComponent :source="testPingResult.description" />
            </div>
          </div>

          <div>
            <label class="text-xs font-semibold text-[var(--oc-text)] block mb-1.5">
              Server Name <span class="text-rose-500">*</span>
            </label>
            <v-text-field
              v-model="serverForm.name"
              data-testid="server-add-dialog-name"
              placeholder="e.g. My Private SMP / Friends Realm"
              variant="outlined"
              density="comfortable"
              rounded="lg"
              hide-details="auto"
              :rules="[v => !!v || 'Server name is required']"
            />
          </div>

          <div class="grid grid-cols-2 gap-2">
            <div>
              <label class="text-xs font-semibold text-[var(--oc-text)] block mb-1.5">Category</label>
              <v-select
                v-model="serverForm.category"
                :items="categoryOptions"
                variant="outlined"
                density="comfortable"
                rounded="lg"
                hide-details
              />
            </div>

            <div>
              <label class="text-xs font-semibold text-[var(--oc-text)] block mb-1.5">Region</label>
              <v-text-field
                v-model="serverForm.region"
                placeholder="e.g. Global, NA, EU, Asia"
                variant="outlined"
                density="comfortable"
                rounded="lg"
                hide-details
              />
            </div>
          </div>

          <div>
            <label class="text-xs font-semibold text-[var(--oc-text)] block mb-1.5">Tags (Comma separated)</label>
            <v-text-field
              v-model="serverForm.tags"
              placeholder="e.g. Survival, SMP, Friends, Modded, Aternos"
              variant="outlined"
              density="comfortable"
              rounded="lg"
              hide-details
            />
          </div>

          <div>
            <label class="text-xs font-semibold text-[var(--oc-text)] block mb-1.5">
              Account Compatibility (Cracked / Premium)
            </label>
            <div class="grid grid-cols-2 gap-2">
              <div
                class="p-2.5 rounded-lg border cursor-pointer transition-all flex items-center gap-2"
                :class="serverForm.accountType === 'cracked' ? 'border-emerald-500 bg-emerald-500/12 dark:bg-emerald-950/35 text-emerald-700 dark:text-emerald-300' : 'border-[var(--oc-border)] bg-[var(--oc-card)] text-[var(--oc-text-secondary)]'"
                @click="serverForm.accountType = 'cracked'"
              >
                <v-icon size="18" :color="serverForm.accountType === 'cracked' ? 'emerald' : undefined">lock_open</v-icon>
                <div class="flex flex-col min-w-0">
                  <span class="text-xs font-bold truncate">Cracked & Premium</span>
                  <span class="text-[10px] opacity-75 truncate">Free/Offline players welcome</span>
                </div>
              </div>

              <div
                class="p-2.5 rounded-lg border cursor-pointer transition-all flex items-center gap-2"
                :class="serverForm.accountType === 'premium' ? 'border-amber-500 bg-amber-500/12 dark:bg-amber-950/35 text-amber-700 dark:text-amber-300' : 'border-[var(--oc-border)] bg-[var(--oc-card)] text-[var(--oc-text-secondary)]'"
                @click="serverForm.accountType = 'premium'"
              >
                <v-icon size="18" :color="serverForm.accountType === 'premium' ? 'amber' : undefined">verified</v-icon>
                <div class="flex flex-col min-w-0">
                  <span class="text-xs font-bold truncate">Premium Only</span>
                  <span class="text-[10px] opacity-75 truncate">Official paid account</span>
                </div>
              </div>
            </div>
          </div>

          <div class="flex items-center gap-2 pt-0.5">
            <v-checkbox
              v-model="serverForm.isIndian"
              hide-details
              density="compact"
              color="orange"
            >
              <template #label>
                <span class="text-xs text-[var(--oc-text)] flex items-center gap-1.5">
                  <span>🇮🇳</span>
                  <span>Mark as Indian Server (Show in Indian Servers category)</span>
                </span>
              </template>
            </v-checkbox>
          </div>

          <div>
            <label class="text-xs font-semibold text-[var(--oc-text)] block mb-1.5">Description (Optional)</label>
            <v-textarea
              v-model="serverForm.description"
              placeholder="Brief details about your server or login credentials..."
              variant="outlined"
              density="comfortable"
              rows="2"
              rounded="lg"
              hide-details
            />
          </div>

          <div v-if="instance?.name || frostClientInstances.length > 0" class="flex flex-col gap-1 pt-1">
            <v-checkbox
              v-if="instance?.name"
              v-model="serverForm.addToInstance"
              hide-details
              density="compact"
              color="primary"
            >
              <template #label>
                <span class="text-xs text-[var(--oc-text)]">
                  Also save to active profile (<strong>{{ instance.name }}</strong>) in Minecraft
                </span>
              </template>
            </v-checkbox>
            <v-checkbox
              v-if="otherFrostClientInstances.length > 0"
              v-model="serverForm.addToFrostClient"
              hide-details
              density="compact"
              color="amber"
            >
              <template #label>
                <span class="text-xs text-[var(--oc-text)]">
                  Also keep added in <strong>Frost Client</strong> ({{ otherFrostClientInstances.map(i => i.name).join(', ') }})
                </span>
              </template>
            </v-checkbox>
          </div>
        </v-card-text>

        <div class="flex items-center justify-between gap-3 px-4 pb-2 pt-4 border-t border-[var(--oc-border)]">
          <button
            type="button"
            class="oc-btn-ghost h-8 px-3 text-xs font-medium cursor-pointer"
            @click="serverDialogVisible = false"
          >
            {{ t('shared.cancel') }}
          </button>

          <div class="flex items-center gap-2">
            <button
              type="button"
              data-testid="server-add-dialog-confirm"
              class="oc-btn-secondary h-8 px-3.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
              :disabled="!serverForm.name.trim() || !serverForm.host.trim()"
              @click="saveServer"
            >
              {{ t('shared.save') }}
            </button>

            <button
              type="button"
              data-testid="server-save-and-play-button"
              class="oc-btn-primary h-8 px-4 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              :disabled="!serverForm.name.trim() || !serverForm.host.trim()"
              @click="saveAndPlayServer"
            >
              <v-icon size="15">play_arrow</v-icon>
              <span>{{ t('servers.saveAndPlay', 'Save & Play') }}</span>
            </button>
          </div>
        </div>
      </v-card>
    </v-dialog>

    <!-- Profile Picker Dialog for Direct Launch -->
    <v-dialog
      v-model="profilePickerDialogVisible"
      data-testid="server-launch-dialog"
      max-width="500"
    >
      <v-card class="oc-server-dialog rounded-2xl border border-[var(--oc-border)] bg-[var(--oc-page-elevated)] text-[var(--oc-text)] p-5">
        <v-card-item class="pb-3">
          <template #prepend>
            <div class="w-10 h-10 rounded-lg bg-[var(--oc-brand-soft)] flex items-center justify-center text-[var(--oc-brand)] mr-2">
              <v-icon size="20">sports_esports</v-icon>
            </div>
          </template>
          <v-card-title class="text-base font-bold text-[var(--oc-text)]">
            {{ t('servers.selectProfileToPlay', 'Select Profile to Play') }}
          </v-card-title>
          <v-card-subtitle v-if="serverToLaunch" class="text-xs text-[var(--oc-text-secondary)] font-mono">
            Connecting to {{ serverToLaunch.name }} ({{ formatServerAddress(serverToLaunch) }})
          </v-card-subtitle>
        </v-card-item>

        <!-- Account Compatibility / Warning Banner -->
        <div
          v-if="serverToLaunch"
          class="mx-4 mb-2 p-2.5 rounded-lg border text-xs"
          :class="serverToLaunch.accountType === 'premium' && isCurrentUserOffline
            ? 'border-amber-500/40 bg-amber-500/12 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
            : 'border-emerald-500/40 bg-emerald-500/12 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'"
        >
          <div class="flex items-start gap-2">
            <v-icon size="16" class="mt-0.5 flex-shrink-0" :color="serverToLaunch.accountType === 'premium' && isCurrentUserOffline ? 'amber' : 'emerald'">
              {{ serverToLaunch.accountType === 'premium' && isCurrentUserOffline ? 'warning' : 'check_circle' }}
            </v-icon>
            <div class="flex-1">
              <template v-if="serverToLaunch.accountType === 'premium' && isCurrentUserOffline">
                <strong class="block text-amber-700 dark:text-amber-300 font-bold mb-0.5">{{ t('servers.premiumWarningTitle') }}</strong>
                <span class="leading-relaxed">{{ t('servers.premiumWarningBody') }}</span>
              </template>
              <template v-else-if="serverToLaunch.accountType === 'cracked'">
                <strong class="block text-emerald-700 dark:text-emerald-300 font-bold mb-0.5">{{ t('servers.crackedOnly') }}</strong>
                <span class="leading-relaxed">{{ t('servers.crackedCompatibleNote') }}</span>
              </template>
              <template v-else>
                <strong class="block text-emerald-700 dark:text-emerald-300 font-bold mb-0.5">Premium Ready</strong>
                <span class="leading-relaxed">Connected with your official Minecraft profile.</span>
              </template>
            </div>
          </div>
        </div>

        <v-card-text class="py-2 space-y-2 max-h-[350px] overflow-y-auto custom-scrollbar">
          <div
            v-for="inst in instances"
            :key="inst.path"
            class="flex items-center justify-between p-3 rounded-lg border border-[var(--oc-border)] bg-[var(--oc-card)] hover:border-[var(--oc-border-hover)] transition-colors cursor-pointer group"
            @click="executeLaunch(serverToLaunch!, inst)"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-9 h-9 rounded-lg bg-[var(--oc-page-elevated)] border border-[var(--oc-border)] flex items-center justify-center text-[var(--oc-brand)]">
                <v-icon size="18">sports_esports</v-icon>
              </div>
              <div class="flex flex-col min-w-0">
                <div class="flex items-center gap-2">
                  <span class="text-sm font-semibold text-[var(--oc-text)] truncate">
                    {{ inst.name }}
                  </span>
                  <span v-if="inst.path === instance?.path" class="oc-mini-pill oc-mini-pill--brand">
                    Active
                  </span>
                </div>
                <span class="text-xs text-[var(--oc-text-secondary)] font-mono">
                  Minecraft {{ inst.runtime.minecraft || 'Latest' }}
                </span>
              </div>
            </div>

            <button
              type="button"
              class="oc-btn-primary h-7 px-3 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <v-icon size="14">play_arrow</v-icon>
              <span>Play</span>
            </button>
          </div>
        </v-card-text>

        <v-card-actions class="pt-3">
          <v-spacer />
          <button
            type="button"
            class="oc-btn-ghost h-8 px-3 text-xs font-medium cursor-pointer"
            @click="profilePickerDialogVisible = false"
          >
            {{ t('shared.cancel') }}
          </button>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Delete Server Confirmation Dialog -->
    <v-dialog
      v-model="deleteDialogVisible"
      data-testid="server-delete-dialog"
      max-width="460"
    >
      <v-card v-if="serverPendingDelete" class="oc-server-dialog rounded-2xl border border-[var(--oc-border)] bg-[var(--oc-page-elevated)] text-[var(--oc-text)] p-5">
        <div class="flex items-center gap-3 pb-3 border-b border-[var(--oc-border)]">
          <div class="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-500 flex-shrink-0">
            <v-icon size="20">delete</v-icon>
          </div>
          <div class="min-w-0">
            <h3 class="text-sm font-bold text-[var(--oc-text)] m-0 truncate">
              Delete {{ serverPendingDelete.name }}?
            </h3>
            <p class="text-xs text-[var(--oc-text-secondary)] m-0 mt-0.5 truncate font-mono">
              {{ formatServerAddress(serverPendingDelete) }}
            </p>
          </div>
        </div>

        <p class="text-xs text-[var(--oc-text-secondary)] my-4 leading-relaxed">
          <template v-if="serverPendingDelete.partner && isPartnerAdmin">
            Remove this official Partner Server everywhere (Launcher &amp; Frost Client), or hide it only on this device.
          </template>
          <template v-else-if="serverPendingDelete.custom">
            This removes the custom server from My Servers and from your active profile's Minecraft server list.
          </template>
          <template v-else>
            This hides the server from your launcher list and removes it from your active profile's Minecraft server list.
          </template>
        </p>

        <div class="flex items-center justify-end gap-2 flex-wrap">
          <button
            type="button"
            class="oc-btn-ghost h-8 px-3 text-xs font-medium cursor-pointer"
            @click="deleteDialogVisible = false"
          >
            {{ t('shared.cancel') }}
          </button>
          <button
            v-if="serverPendingDelete.partner && isPartnerAdmin"
            type="button"
            class="oc-btn-secondary h-8 px-3 text-xs font-medium cursor-pointer"
            @click="executeHideServer(serverPendingDelete)"
          >
            Hide Only Locally
          </button>
          <button
            type="button"
            data-testid="server-delete-confirm-button"
            class="h-8 px-3.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            @click="executeConfirmedDelete"
          >
            <v-icon size="14">delete</v-icon>
            <span>{{ serverPendingDelete.partner && isPartnerAdmin ? 'Delete Everywhere' : t('shared.delete') }}</span>
          </button>
        </div>
      </v-card>
    </v-dialog>

    <SettingPartnerServersDialog v-if="isPartnerAdmin" />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, inject, onMounted, onUnmounted, watch } from 'vue'
import TextComponent from '@/components/TextComponent'
import { usePublicServers, PublicServer } from '@/composables/publicServers'
import { PartnerServersDialogKey, usePartnerServers } from '@/composables/partnerServers'
import { useDialog } from '@/composables/dialog'
import { kInstance } from '@/composables/instance'
import { kInstanceLaunch } from '@/composables/instanceLaunch'
import { kUserContext } from '@/composables/user'
import { useService } from '@/composables'
import { InstanceServerInfoServiceKey, LaunchServiceKey, ServerStatusServiceKey, parseServerAddress } from '@xmcl/runtime-api'
import { useInstanceServerInfo } from '@/composables/instanceServerInfo'
import { useNotifier } from '@/composables/notifier'
import { vSharedTooltip } from '@/directives/sharedTooltip'
import { injection } from '@/util/inject'
import { useLocalStorage } from '@vueuse/core'
import SettingPartnerServersDialog from './SettingPartnerServersDialog.vue'

const { t } = useI18n()
const { notify } = useNotifier()
const { show: openPartnerManager } = useDialog(PartnerServersDialogKey)
const { isAdmin: isPartnerAdmin, removePartnerServer } = usePartnerServers()
const { instance, instances, select } = injection(kInstance)
const { launch } = injection(kInstanceLaunch)
const { addServer, updateServer, removeServer } = useService(InstanceServerInfoServiceKey)
const { getGameProcesses } = useService(LaunchServiceKey)
const { pingServer } = useService(ServerStatusServiceKey)

// User context for detecting Offline / Microsoft account
const userContext = inject(kUserContext, undefined)
const isCurrentUserOffline = computed(() => {
  if (!userContext?.userProfile?.value) return true
  const u = userContext.userProfile.value
  return u.authority === 'offline' || (u as any).authService === 'offline' || !u.authority
})

// Instance servers watcher for importing
const instancePath = computed(() => instance.value?.path || '')
const { servers: instanceServers } = useInstanceServerInfo(instancePath)

const {
  allServers,
  customServers,
  favoriteServerIds,
  hiddenServerIds,
  isRefreshingAll,
  isFavorite,
  toggleFavorite,
  pingSingleServer,
  pingAllServers,
  pingLiveServers,
  addCustomServer,
  editCustomServer,
  removeCustomServer,
  hideServer,
  restoreHiddenServers,
  getServerStatus,
} = usePublicServers()

const frostClientInstances = computed(() =>
  instances.value.filter(i => i.name.toLowerCase().includes('frost') || i.runtime.fabricLoader),
)
const otherFrostClientInstances = computed(() =>
  frostClientInstances.value.filter(i => i.path !== instance.value?.path && i.name.toLowerCase().includes('frost')),
)

// Search, Category, Sorting, Account Filter & View
const route = useRoute()
const router = useRouter()
const searchQuery = ref('')
const activeCategory = ref(route.query.tab === 'partners' ? 'partners' : 'all')
const accountFilter = ref<'all' | 'cracked' | 'premium'>('all')
const onlineOnly = ref(false)
const sortBy = ref<'featured' | 'players' | 'ping' | 'name'>('featured')
const viewMode = useLocalStorage<'grid' | 'list'>('frost_servers_view_mode', 'grid')

watch(() => route.query.tab, (tab) => {
  if (tab === 'partners') {
    activeCategory.value = 'partners'
  } else if (!tab && activeCategory.value === 'partners') {
    activeCategory.value = 'all'
  }
})

function selectServerPage(categoryId: string) {
  activeCategory.value = categoryId
  if (categoryId === 'partners') {
    if (route.query.tab !== 'partners') {
      router.replace({ path: route.path, query: { ...route.query, tab: 'partners' } })
    }
  } else if (route.query.tab === 'partners') {
    const { tab: _tab, ...rest } = route.query
    router.replace({ path: route.path, query: rest })
  }
}

const partnerServersCount = computed(() => {
  return allServers.value.filter(s => s.partner).length
})

const indianServersCount = computed(() => {
  return allServers.value.filter(s => s.isIndian || s.region === 'India' || s.tags.includes('India')).length
})

const crackedServersCount = computed(() => {
  return allServers.value.filter(s => s.accountType === 'cracked').length
})

const categories = computed(() => [
  { id: 'all', label: t('servers.allServers', 'All Servers'), icon: 'view_quilt' },
  { id: 'partners', label: t('servers.partnerServers', 'Partner Servers'), icon: 'workspace_premium' },
  { id: 'india', label: t('servers.indianServers', 'Indian Servers'), flag: '🇮🇳' },
  { id: 'custom', label: t('servers.myServers', 'My Servers'), icon: 'bookmark' },
  { id: 'favorites', label: t('servers.favorites', 'Favorites'), icon: 'star' },
  { id: 'featured', label: t('servers.featured', 'Featured'), icon: 'local_fire_department' },
  { id: 'minigames', label: t('servers.minigames', 'Minigames'), icon: 'sports_esports' },
  { id: 'survival', label: t('servers.survival', 'Survival & SMP'), icon: 'forest' },
  { id: 'anarchy', label: t('servers.anarchy', 'Anarchy & PvP'), icon: 'shield' },
  { id: 'rpg', label: t('servers.rpg', 'RPG'), icon: 'auto_fix_high' },
])

const categoryOptions = [
  { title: 'Survival & SMP', value: 'survival' },
  { title: 'Minigames', value: 'minigames' },
  { title: 'Anarchy & PvP', value: 'anarchy' },
  { title: 'RPG', value: 'rpg' },
  { title: 'Other', value: 'other' },
]

const sortOptions = [
  { title: 'Featured / Default', value: 'featured' },
  { title: 'Most Players Online', value: 'players' },
  { title: 'Lowest Ping Latency', value: 'ping' },
  { title: 'Alphabetical (A - Z)', value: 'name' },
]

const filteredServers = computed(() => {
  let list = allServers.value

  // Category filter
  if (activeCategory.value === 'partners') {
    list = list.filter(s => s.partner)
  } else if (activeCategory.value === 'favorites') {
    list = list.filter(s => isFavorite(s.id))
  } else if (activeCategory.value === 'featured') {
    list = list.filter(s => s.featured)
  } else if (activeCategory.value === 'custom') {
    list = list.filter(s => s.custom)
  } else if (activeCategory.value === 'india') {
    list = list.filter(s => s.isIndian || s.region === 'India' || s.tags.includes('India'))
  } else if (activeCategory.value !== 'all') {
    list = list.filter(s => s.category === activeCategory.value)
  }

  // Account type filter
  if (accountFilter.value === 'cracked') {
    list = list.filter(s => s.accountType === 'cracked')
  } else if (accountFilter.value === 'premium') {
    list = list.filter(s => s.accountType === 'premium')
  }

  // Online only filter
  if (onlineOnly.value) {
    list = list.filter(s => getServerStatus(s).online)
  }

  // Search query filter
  const q = searchQuery.value?.trim().toLowerCase()
  if (q) {
    list = list.filter(s => {
      return (
        s.name.toLowerCase().includes(q) ||
        s.host.toLowerCase().includes(q) ||
        (s.region && s.region.toLowerCase().includes(q)) ||
        s.description.toLowerCase().includes(q) ||
        (s.partnerBenefits && s.partnerBenefits.toLowerCase().includes(q)) ||
        s.tags.some(t => t.toLowerCase().includes(q))
      )
    })
  }

  // Sorting
  const sorted = [...list]
  if (sortBy.value === 'players') {
    sorted.sort((a, b) => {
      const pa = getServerStatus(a).players.online
      const pb = getServerStatus(b).players.online
      return pb - pa
    })
  } else if (sortBy.value === 'ping') {
    sorted.sort((a, b) => {
      const pa = getServerStatus(a).ping
      const pb = getServerStatus(b).ping
      // Put offline / -1 at the bottom
      if (pa <= 0 && pb <= 0) return 0
      if (pa <= 0) return 1
      if (pb <= 0) return -1
      return pa - pb
    })
  } else if (sortBy.value === 'name') {
    sorted.sort((a, b) => a.name.localeCompare(b.name))
  } else {
    // Partner servers always 1st place, then custom servers, then favorites, then featured
    sorted.sort((a, b) => {
      const partA = a.partner ? 1 : 0
      const partB = b.partner ? 1 : 0
      if (partA !== partB) return partB - partA

      if (activeCategory.value === 'custom') return 0
      const custA = a.custom ? 1 : 0
      const custB = b.custom ? 1 : 0
      if (custA !== custB) return custB - custA

      const favA = isFavorite(a.id) ? 1 : 0
      const favB = isFavorite(b.id) ? 1 : 0
      if (favA !== favB) return favB - favA

      const featA = a.featured ? 1 : 0
      const featB = b.featured ? 1 : 0
      return featB - featA
    })
  }

  return sorted
})

type ServerListItem =
  | { kind: 'server'; key: string; server: PublicServer; animationIndex: number }
  | { kind: 'add-custom'; key: 'add-custom' }

const displayServers = computed<ServerListItem[]>(() => {
  const showAddCard = activeCategory.value === 'all' || activeCategory.value === 'custom'
  const items: ServerListItem[] = []
  let addCardInserted = !showAddCard

  if (showAddCard && activeCategory.value === 'custom') {
    items.push({ kind: 'add-custom', key: 'add-custom' })
    addCardInserted = true
  }

  let idx = 0
  for (const server of filteredServers.value) {
    if (!addCardInserted && !server.partner) {
      items.push({ kind: 'add-custom', key: 'add-custom' })
      addCardInserted = true
    }
    items.push({ kind: 'server', key: server.id, server, animationIndex: idx++ })
  }

  if (!addCardInserted) {
    items.push({ kind: 'add-custom', key: 'add-custom' })
  }

  return items
})

function getPartnerBenefits(server: PublicServer): string {
  const fallback =
    server.partnerBenefits ||
    'Join via Frost Launcher to get a FREE Frost Title and an exclusive visual effect visible to everyone — making you stand out from other players!'
  if (server.id === 'darksmp') {
    return t('servers.partnerBenefitsDesc', fallback)
  }
  return server.partnerBenefits || t('servers.partnerBenefitsDesc', fallback)
}

// Metrics
const totalOnlinePlayers = computed(() => {
  let total = 0
  for (const s of allServers.value) {
    const st = getServerStatus(s)
    if (st.online && st.players.online > 0) {
      total += st.players.online
    }
  }
  return total
})

const avgPing = computed(() => {
  const pings = allServers.value
    .map(s => getServerStatus(s).ping)
    .filter(p => p > 0)
  if (pings.length === 0) return 0
  return Math.round(pings.reduce((a, b) => a + b, 0) / pings.length)
})

// Server Detail Dialog
const detailDialogVisible = ref(false)
const selectedDetailServerId = ref<string | null>(null)
const selectedDetailSnapshot = ref<PublicServer | null>(null)
const selectedDetailServer = computed<PublicServer | null>(() => {
  if (selectedDetailServerId.value) {
    const live = allServers.value.find(s => s.id === selectedDetailServerId.value)
    if (live) return live
  }
  return selectedDetailSnapshot.value
})

function openServerDetails(server: PublicServer) {
  selectedDetailServerId.value = server.id
  selectedDetailSnapshot.value = server
  detailDialogVisible.value = true
}

function openUrl(url?: string) {
  if (url) {
    window.open(url, '_blank', 'noopener,noreferrer')
  }
}

function toggleServerFavorite(server: PublicServer) {
  toggleFavorite(server.id)
  const favorited = isFavorite(server.id)
  notify({
    level: 'info',
    title: favorited ? t('servers.starred', 'Added to favorites!') : t('servers.unstarred', 'Removed from favorites!'),
    body: server.name,
  })
}

function resetFilters() {
  searchQuery.value = ''
  selectServerPage('all')
  accountFilter.value = 'all'
  onlineOnly.value = false
  sortBy.value = 'featured'
}

// Helpers
function formatNumber(num: number): string {
  if (num < 0) return '0'
  return new Intl.NumberFormat().format(num)
}

function formatServerAddress(server: PublicServer): string {
  return server.port && server.port !== 25565 ? `${server.host}:${server.port}` : server.host
}

function getSignalLevel(ping: number): number {
  if (ping < 0) return 0
  if (ping < 100) return 5
  if (ping < 200) return 4
  if (ping < 400) return 3
  if (ping < 700) return 2
  return 1
}

function isGenericUnknown(d: any): boolean {
  if (!d) return true
  if (typeof d === 'string' && (d.includes('serverStatus.') || d.includes('unknownDescription'))) return true
  return false
}

// Copy Server IP
const copiedServerId = ref<string | null>(null)
let copyTimer: any = null

async function copyAddress(server: PublicServer) {
  const addr = formatServerAddress(server)
  copiedServerId.value = server.id
  if (copyTimer) clearTimeout(copyTimer)
  copyTimer = setTimeout(() => {
    copiedServerId.value = null
  }, 2200)

  try {
    await navigator.clipboard.writeText(addr)
    notify({
      level: 'success',
      title: t('servers.ipCopied'),
      body: addr,
    })
  } catch {
    notify({
      level: 'info',
      title: addr,
    })
  }
}

function isServerInActiveInstance(server: PublicServer): boolean {
  if (!instance.value?.path) return false
  const targetHost = server.host.trim().toLowerCase()
  const targetPort = server.port || 25565
  return instanceServers.value.some((s) => {
    const parsed = parseServerAddress(s.ip || '')
    if (!parsed) return false
    return parsed.host.trim().toLowerCase() === targetHost && (parsed.port || 25565) === targetPort
  })
}

async function toggleServerInActiveInstance(server: PublicServer) {
  if (isServerInActiveInstance(server) && instance.value?.path) {
    try {
      await removeServer({
        instancePath: instance.value.path,
        host: server.host,
        port: server.port || 25565,
      })
      notify({
        level: 'info',
        title: `Removed ${server.name} from ${instance.value.name}`,
      })
    } catch (e: any) {
      notify({
        level: 'error',
        title: 'Failed to remove server from instance',
        body: e?.message || String(e),
      })
    }
    return
  }
  await addServerToActiveInstance(server)
}

// Add Server to Current Minecraft Instance
async function addServerToActiveInstance(server: PublicServer) {
  if (!instance.value?.path) {
    notify({
      level: 'warning',
      title: 'No active Minecraft instance selected',
      body: 'Please select or create an instance on the home page first.',
    })
    return
  }

  try {
    await addServer({
      instancePath: instance.value.path,
      name: server.name,
      host: server.host,
      port: server.port || 25565,
    })
    notify({
      level: 'success',
      title: t('servers.addedToInstance'),
      body: `${server.name} (${formatServerAddress(server)}) -> ${instance.value.name}`,
    })
  } catch (e: any) {
    notify({
      level: 'error',
      title: 'Failed to add server to instance',
      body: e?.message || String(e),
    })
  }
}

// Direct connect / launch server & Profile Picker
const profilePickerDialogVisible = ref(false)
const serverToLaunch = ref<PublicServer | null>(null)

function openProfilePickerForActive() {
  if (instances.value.length > 0) {
    serverToLaunch.value = allServers.value[0] || null
    profilePickerDialogVisible.value = true
  }
}

function launchServerDirectly(server: PublicServer, forcePicker = false) {
  serverToLaunch.value = server

  // If no instance is active or force picker requested, check if instances exist
  if (forcePicker || !instance.value?.path) {
    if (instances.value.length > 0) {
      profilePickerDialogVisible.value = true
      return
    }

    notify({
      level: 'warning',
      title: 'No Minecraft profile found',
      body: 'Please create an instance on the home screen first to play.',
    })
    return
  }

  executeLaunch(server, instance.value)
}

function executeLaunch(server: PublicServer, targetInstance: any) {
  notify({
    level: 'info',
    title: `Connecting to ${server.name}...`,
    body: `${formatServerAddress(server)} (Profile: ${targetInstance.name})`,
  })

  // Switch active profile if necessary
  if (instance.value.path !== targetInstance.path) {
    select(targetInstance.path)
  }

  launch('client', {
    server: {
      host: server.host,
      port: server.port || 25565,
    },
  })

  profilePickerDialogVisible.value = false
}

// Import servers from current Minecraft instance servers.dat
function importServersFromProfile() {
  if (!instance.value?.path || instanceServers.value.length === 0) {
    notify({
      level: 'info',
      title: 'No servers found in active profile',
      body: 'Add servers in your Minecraft client or use the Add Server button.',
    })
    return
  }

  let count = 0
  for (const s of instanceServers.value) {
    const rawIp = s.ip || ''
    const parsed = parseServerAddress(rawIp)
    if (!parsed) continue
    const sHost = parsed.host
    const sPort = parsed.port || 25565

    const exists = allServers.value.some(
      existing => existing.host.toLowerCase() === sHost.toLowerCase() && (existing.port || 25565) === sPort,
    )
    if (!exists && sHost) {
      addCustomServer({
        name: s.name || sHost,
        host: sHost,
        port: sPort,
        category: 'survival',
        region: 'Global',
        tags: ['My Server', 'Imported'],
        description: `Imported from Minecraft profile: ${instance.value.name}`,
      })
      count++
    }
  }

  if (count > 0) {
    activeCategory.value = 'custom'
    notify({
      level: 'success',
      title: t('servers.importedServers', { count }),
      body: `${count} servers added to My Servers!`,
    })
  } else {
    notify({
      level: 'info',
      title: 'All profile servers are already added',
    })
  }
}

// Dialog Form for Add/Edit Server
const serverDialogVisible = ref(false)
const editingServerId = ref<string | null>(null)
const isTestingPing = ref(false)
const testPingResult = ref<{
  online: boolean
  ping: number
  versionName?: string
  description?: any
  favicon?: string
} | null>(null)

const serverForm = ref({
  name: '',
  host: '',
  category: 'survival' as PublicServer['category'],
  region: 'Global',
  accountType: 'cracked' as 'cracked' | 'premium',
  isIndian: false,
  tags: '',
  description: '',
  addToInstance: true,
  addToFrostClient: true,
})

function openAddDialog() {
  editingServerId.value = null
  testPingResult.value = null
  serverForm.value = {
    name: '',
    host: '',
    category: 'survival',
    region: 'Global',
    accountType: 'cracked',
    isIndian: false,
    tags: '',
    description: '',
    addToInstance: !!instance.value?.path,
    addToFrostClient: otherFrostClientInstances.value.length > 0,
  }
  serverDialogVisible.value = true
}

function openEditDialog(server: PublicServer) {
  editingServerId.value = server.id
  testPingResult.value = null
  serverForm.value = {
    name: server.name,
    host: formatServerAddress(server),
    category: server.category,
    region: server.region || 'Global',
    accountType: server.accountType || 'cracked',
    isIndian: !!server.isIndian,
    tags: server.tags.join(', '),
    description: server.description,
    addToInstance: isServerInActiveInstance(server),
    addToFrostClient: false,
  }
  serverDialogVisible.value = true
}

async function testServerConnection() {
  const hostVal = serverForm.value.host?.trim()
  if (!hostVal) return
  isTestingPing.value = true
  testPingResult.value = null

  const parts = hostVal.split(':')
  const host = parts[0]
  const port = parts[1] ? Number.parseInt(parts[1], 10) : 25565

  try {
    const res = await pingServer({
      host,
      ...(parts[1] && !Number.isNaN(port) && port !== 25565 ? { port } : {}),
    })
    const isOnline = res.ping >= 0 || (res.players && res.players.online >= 0)
    testPingResult.value = {
      online: isOnline,
      ping: res.ping ?? -1,
      versionName: res.version?.name,
      description: res.description,
      favicon: res.favicon,
    }

    // Auto-fill name if name is empty
    if (!serverForm.value.name.trim()) {
      if (typeof res.description === 'string' && res.description.length > 0 && res.description.length < 35) {
        serverForm.value.name = res.description.replace(/§[0-9a-fk-or]/gi, '').trim()
      } else {
        serverForm.value.name = host
      }
    }
  } catch {
    testPingResult.value = {
      online: false,
      ping: -1,
    }
  } finally {
    isTestingPing.value = false
  }
}

async function syncServerToTargetInstances(server: PublicServer, previous?: PublicServer) {
  const targetPaths = new Set<string>()
  if (serverForm.value.addToInstance && instance.value?.path) {
    targetPaths.add(instance.value.path)
  }
  if (serverForm.value.addToFrostClient) {
    for (const fc of otherFrostClientInstances.value) {
      targetPaths.add(fc.path)
    }
  }
  for (const targetPath of targetPaths) {
    try {
      if (previous && targetPath === instance.value?.path && isServerInActiveInstance(previous)) {
        await updateServer({
          instancePath: targetPath,
          host: previous.host,
          port: previous.port || 25565,
          update: {
            name: server.name,
            host: server.host,
            port: server.port || 25565,
          },
        })
      } else {
        await addServer({
          instancePath: targetPath,
          name: server.name,
          host: server.host,
          port: server.port || 25565,
        })
      }
    } catch {
      // Non-fatal instance servers.dat write failure
    }
  }
}

function saveServer() {
  const parts = serverForm.value.host.trim().split(':')
  const host = parts[0]
  const port = parts[1] ? Number.parseInt(parts[1], 10) : 25565
  const tags = serverForm.value.tags
    .split(',')
    .map(t => t.trim())
    .filter(Boolean)

  if (editingServerId.value) {
    const previous = customServers.value.find(s => s.id === editingServerId.value)
    editCustomServer(editingServerId.value, {
      name: serverForm.value.name.trim() || host,
      host,
      port: Number.isNaN(port) ? 25565 : port,
      category: serverForm.value.category,
      region: serverForm.value.isIndian ? 'India' : (serverForm.value.region.trim() || 'Global'),
      accountType: serverForm.value.accountType,
      isIndian: serverForm.value.isIndian,
      tags: tags.length ? tags : ['Custom'],
      description: serverForm.value.description.trim(),
    })
    const updated = customServers.value.find(s => s.id === editingServerId.value)
    if (updated) {
      void syncServerToTargetInstances(updated, previous)
    }
    notify({
      level: 'success',
      title: 'Server updated successfully!',
    })
  } else {
    const created = addCustomServer({
      name: serverForm.value.name.trim() || host,
      host,
      port: Number.isNaN(port) ? 25565 : port,
      category: serverForm.value.category,
      region: serverForm.value.isIndian ? 'India' : (serverForm.value.region.trim() || 'Global'),
      accountType: serverForm.value.accountType,
      isIndian: serverForm.value.isIndian,
      tags: tags.length ? tags : ['Custom', 'Private SMP'],
      description: serverForm.value.description.trim(),
    })

    void syncServerToTargetInstances(created)

    activeCategory.value = 'custom'
    notify({
      level: 'success',
      title: 'Server added to My Servers!',
      body: `${created.name} (${formatServerAddress(created)})`,
    })
  }

  serverDialogVisible.value = false
}

async function saveAndPlayServer() {
  const parts = serverForm.value.host.trim().split(':')
  const host = parts[0]
  const port = parts[1] ? Number.parseInt(parts[1], 10) : 25565
  const tags = serverForm.value.tags
    .split(',')
    .map(t => t.trim())
    .filter(Boolean)

  let target: PublicServer | undefined
  let previous: PublicServer | undefined
  if (editingServerId.value) {
    previous = customServers.value.find(s => s.id === editingServerId.value)
    editCustomServer(editingServerId.value, {
      name: serverForm.value.name.trim() || host,
      host,
      port: Number.isNaN(port) ? 25565 : port,
      category: serverForm.value.category,
      region: serverForm.value.isIndian ? 'India' : (serverForm.value.region.trim() || 'Global'),
      accountType: serverForm.value.accountType,
      isIndian: serverForm.value.isIndian,
      tags: tags.length ? tags : ['Custom'],
      description: serverForm.value.description.trim(),
    })
    target = customServers.value.find(s => s.id === editingServerId.value)
  } else {
    target = addCustomServer({
      name: serverForm.value.name.trim() || host,
      host,
      port: Number.isNaN(port) ? 25565 : port,
      category: serverForm.value.category,
      region: serverForm.value.isIndian ? 'India' : (serverForm.value.region.trim() || 'Global'),
      accountType: serverForm.value.accountType,
      isIndian: serverForm.value.isIndian,
      tags: tags.length ? tags : ['Custom', 'Private SMP'],
      description: serverForm.value.description.trim(),
    })
  }

  if (target) {
    await syncServerToTargetInstances(target, previous)
  }

  serverDialogVisible.value = false
  if (target) {
    launchServerDirectly(target)
  }
}

const deleteDialogVisible = ref(false)
const serverPendingDelete = ref<PublicServer | null>(null)

function deleteTooltip(server: PublicServer): string {
  if (server.partner && isPartnerAdmin.value) return 'Delete Partner Server'
  return t('shared.delete')
}

function requestDeleteServer(server: PublicServer) {
  if (server.partner && isPartnerAdmin.value) {
    serverPendingDelete.value = server
    deleteDialogVisible.value = true
    return
  }
  confirmDelete(server)
}

async function removeFromActiveInstanceIfPresent(server: PublicServer) {
  if (!instance.value?.path || !isServerInActiveInstance(server)) return
  try {
    await removeServer({
      instancePath: instance.value.path,
      host: server.host,
      port: server.port || 25565,
    })
  } catch {
    // Non-fatal cleanup error
  }
}

function confirmDelete(server: PublicServer) {
  if (server.custom) {
    removeCustomServer(server.id)
  } else {
    hideServer(server.id)
  }
  void removeFromActiveInstanceIfPresent(server)
  notify({
    level: 'info',
    title: `Removed ${server.name}`,
  })
}

function executeHideServer(server: PublicServer) {
  deleteDialogVisible.value = false
  serverPendingDelete.value = null
  hideServer(server.id)
  void removeFromActiveInstanceIfPresent(server)
  notify({
    level: 'info',
    title: `Hidden ${server.name}`,
  })
}

async function executeConfirmedDelete() {
  const server = serverPendingDelete.value
  if (!server) return
  deleteDialogVisible.value = false
  serverPendingDelete.value = null
  if (server.partner && isPartnerAdmin.value) {
    try {
      await removePartnerServer(server.id)
      await removeFromActiveInstanceIfPresent(server)
      notify({
        level: 'info',
        title: 'Partner Server Deleted',
        body: `${server.name} removed from Launcher & Frost Client.`,
      })
    } catch (e: any) {
      notify({
        level: 'error',
        title: 'Failed to delete Partner Server',
        body: e?.message || String(e),
      })
    }
    return
  }
  confirmDelete(server)
}

function onRestoreHiddenServers() {
  restoreHiddenServers()
  void pingAllServers(true)
  notify({
    level: 'success',
    title: 'Restored hidden servers',
  })
}

const LIVE_POLL_INTERVAL_MS = 15_000
let livePollTimer: ReturnType<typeof setInterval> | undefined

async function runLivePoll() {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
  try {
    const running = await getGameProcesses()
    if (Array.isArray(running) && running.length > 0) return
  } catch {
    // Ignore process check failures
  }
  const priorityTargets = [
    ...allServers.value.filter(s => s.partner || s.custom),
    ...filteredServers.value.filter(s => !s.partner && !s.custom),
  ]
  await pingLiveServers(priorityTargets)
}

function onVisibilityChange() {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
    void runLivePoll()
  }
}

onMounted(() => {
  // Always collect fresh online/offline status immediately on entry (including SRV hosts)
  void pingAllServers(true)
  livePollTimer = setInterval(() => {
    void runLivePoll()
  }, LIVE_POLL_INTERVAL_MS)
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange)
  }
})

onUnmounted(() => {
  if (livePollTimer) {
    clearInterval(livePollTimer)
    livePollTimer = undefined
  }
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }
})
</script>

<style scoped>
.servers-page {
  background: var(--oc-page);
  color: var(--oc-text);
  font-family: var(--oc-font-sans, 'Poppins', 'custom', 'Roboto', sans-serif);
}

.aurora-header {
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
  border-radius: calc(14px * var(--oc-radius-scale, 1));
  padding: 18px 20px;
}

.oc-profile-pill {
  background: var(--oc-component);
  border: 1px solid var(--oc-border);
  border-radius: calc(8px * var(--oc-radius-scale, 1));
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

.oc-seg-icon {
  width: 30px;
  height: 28px;
  border-radius: calc(7px * var(--oc-radius-scale, 1));
  border: 0;
  background: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--oc-text-secondary);
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.oc-seg-tab.is-active,
.oc-seg-icon.is-active {
  background: var(--oc-card);
  color: var(--oc-text);
}

.frost-metric-tile {
  background: var(--oc-card);
  border: 1px solid var(--oc-border);
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.frost-metric-tile:hover {
  background: var(--oc-component);
  border-color: var(--oc-border-hover);
}

.frost-metric-tile.is-metric-active {
  border-color: var(--oc-brand);
  background: var(--oc-brand-soft);
}

.frost-metric-tile.is-metric-active-amber {
  border-color: rgba(245, 158, 11, 0.55);
  background: rgba(245, 158, 11, 0.12);
}

.oc-search-box,
.oc-select-box {
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  color: var(--oc-text);
}

.oc-select-box option {
  background: var(--oc-page-elevated);
  color: var(--oc-text);
}

.oc-pills-scroll {
  scrollbar-width: none;
}
.oc-pills-scroll::-webkit-scrollbar {
  display: none;
}

.frost-category-chip.oc-tab-pill {
  height: 32px;
  padding: 0 12px;
  border-radius: calc(9px * var(--oc-radius-scale, 1));
  font-size: 12px;
  font-weight: 500;
  color: var(--oc-text-secondary);
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.frost-category-chip.oc-tab-pill:hover {
  background: var(--oc-card);
  color: var(--oc-text);
  border-color: var(--oc-border-hover);
}

.frost-category-chip.active-chip,
.frost-category-chip.is-active {
  background: var(--oc-brand);
  color: var(--oc-on-brand, #ffffff);
  border-color: transparent;
}

.frost-category-chip.active-partner-chip,
.frost-category-chip.is-active-partner {
  background: #d97706;
  color: #ffffff;
  border-color: transparent;
}

.oc-tab-pill.is-active-emerald {
  background: rgba(16, 185, 129, 0.16);
  color: #059669;
  border-color: rgba(16, 185, 129, 0.45);
}

:global(html.dark) .oc-tab-pill.is-active-emerald {
  color: #34d399;
}

.partner-badge-chip {
  background: #f59e0b;
  color: #0f172a;
  border: 1px solid rgba(217, 119, 6, 0.45);
  letter-spacing: 0.1px;
}

.oc-mini-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: calc(6px * var(--oc-radius-scale, 1));
  font-size: 10px;
  font-weight: 600;
  background: var(--oc-page-elevated);
  color: var(--oc-text-secondary);
  border: 1px solid var(--oc-border);
}

.oc-mini-pill--brand {
  background: var(--oc-brand-soft);
  color: var(--oc-text);
  border-color: var(--oc-brand);
}

.oc-mini-pill--amber {
  background: rgba(245, 158, 11, 0.12);
  color: #b45309;
  border-color: rgba(245, 158, 11, 0.35);
}

:global(html.dark) .oc-mini-pill--amber {
  color: #fbbf24;
}

.oc-ip-pill {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: calc(6px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated);
  color: var(--oc-text-secondary);
  border: 1px solid var(--oc-border);
}

/* Clean OneClient Server Card */
.server-card-interactive {
  background: var(--oc-card);
  border: 1px solid var(--oc-border);
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  position: relative;
  overflow: hidden;
  transition: transform 0.16s ease, border-color 0.16s ease, background-color 0.16s ease;
}

.server-card-interactive:hover {
  transform: translateY(-2px);
  background: var(--oc-component);
  border-color: var(--oc-border-hover);
}

.server-card-interactive.custom-card {
  border-color: color-mix(in srgb, var(--oc-brand), var(--oc-border) 55%);
}

.server-card-interactive > :not(.partner-fx-layer),
.server-row-interactive > :not(.partner-fx-layer) {
  position: relative;
  z-index: 2;
}

.server-card-interactive.partner-card {
  border-color: rgba(245, 158, 11, 0.50);
  background: color-mix(in srgb, var(--oc-card), rgba(245, 158, 11, 0.08));
}

.server-card-interactive.partner-card:hover {
  border-color: rgba(217, 119, 6, 0.80);
}

.partner-fx-layer {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  overflow: hidden;
  pointer-events: none;
  z-index: 1;
}

.partner-fx-ring {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  border: 1px solid rgba(245, 158, 11, 0.35);
}

.partner-favicon-frame {
  border-color: rgba(245, 158, 11, 0.65) !important;
}

.partner-rank-pill {
  display: inline-flex;
  align-items: center;
  padding: 0 4px;
  border-radius: 9999px;
  background: rgba(15, 23, 42, 0.16);
  font-weight: 800;
}

.partner-benefits-box {
  background: rgba(245, 158, 11, 0.10);
}

.server-favicon-box {
  width: 44px;
  height: 44px;
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
  transition: border-color 0.15s ease;
}

/* Recessed MOTD Slot keeps Minecraft section color codes readable */
.server-motd-slot {
  background: #11171c;
  border: 1px solid var(--oc-border);
  border-radius: calc(8px * var(--oc-radius-scale, 1));
  padding: 8px 10px;
  min-height: 44px;
}

/* Clean OneClient Dashed Add Custom Card */
.add-custom-card-animated {
  background: var(--oc-page-elevated);
  border: 1.5px dashed var(--oc-border-hover);
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  transition: transform 0.16s ease, border-color 0.16s ease, background-color 0.16s ease;
}

.add-custom-card-animated:hover {
  transform: translateY(-2px);
  border-color: var(--oc-brand);
  background: var(--oc-card);
}

/* Clean OneClient List Row */
.server-row-interactive {
  background: var(--oc-card);
  border: 1px solid var(--oc-border);
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  transition: background-color 0.15s ease, border-color 0.15s ease;
}

.server-row-interactive:hover {
  background: var(--oc-component);
  border-color: var(--oc-border-hover);
}

.server-row-interactive.partner-card {
  border-color: rgba(245, 158, 11, 0.50);
  background: color-mix(in srgb, var(--oc-card), rgba(245, 158, 11, 0.08));
}

.server-row-interactive.partner-card:hover {
  border-color: rgba(217, 119, 6, 0.80);
}

@keyframes cardEntrance {
  0% {
    opacity: 0;
    transform: translate3d(0, 8px, 0);
  }
  100% {
    opacity: 1;
    transform: translate3d(0, 0, 0);
  }
}

.animated-card {
  animation: cardEntrance 0.2s cubic-bezier(0.22, 1, 0.36, 1) both;
}

@keyframes popCheck {
  0% { transform: scale(0.7); }
  50% { transform: scale(1.25); }
  100% { transform: scale(1); }
}

.pop-active {
  animation: popCheck 0.28s cubic-bezier(0.175, 0.885, 0.32, 1.275);
}
</style>

<style>
.dark .servers-page {
  background: var(--oc-page);
}

.dark .servers-page .aurora-header {
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
}

.dark .servers-page .frost-metric-tile {
  background: var(--oc-card);
  border: 1px solid var(--oc-border);
}

.dark .servers-page .frost-metric-tile:hover {
  background: var(--oc-component);
  border-color: var(--oc-border-hover);
}

.dark .servers-page .frost-category-chip {
  border-color: var(--oc-border);
}

.dark .servers-page .server-card-interactive {
  background: var(--oc-card);
  border: 1px solid var(--oc-border);
}

.dark .servers-page .server-card-interactive:hover {
  background: var(--oc-component);
  border-color: var(--oc-border-hover);
}

.dark .servers-page .server-card-interactive.custom-card {
  border-color: color-mix(in srgb, var(--oc-brand), var(--oc-border) 50%);
}

.dark .servers-page .server-card-interactive.partner-card {
  border-color: rgba(251, 191, 36, 0.45);
  background: color-mix(in srgb, var(--oc-card), rgba(245, 158, 11, 0.10));
}

.dark .servers-page .server-card-interactive.partner-card:hover {
  border-color: rgba(251, 191, 36, 0.78);
}

.dark .servers-page .server-row-interactive.partner-card {
  border-color: rgba(251, 191, 36, 0.45);
  background: color-mix(in srgb, var(--oc-card), rgba(245, 158, 11, 0.10));
}

.dark .servers-page .partner-benefits-box,
.dark .partner-benefits-box {
  background: rgba(120, 53, 15, 0.24);
}

.dark .servers-page .server-favicon-box {
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
}

.dark .servers-page .server-motd-slot {
  background: #0e1318;
  border: 1px solid var(--oc-border);
}

.dark .servers-page .add-custom-card-animated {
  background: var(--oc-page-elevated);
  border: 1.5px dashed var(--oc-border-hover);
}

.dark .servers-page .add-custom-card-animated:hover {
  border-color: var(--oc-brand);
  background: var(--oc-card);
}

.dark .servers-page .server-row-interactive {
  background: var(--oc-card);
  border: 1px solid var(--oc-border);
}

.dark .servers-page .server-row-interactive:hover {
  background: var(--oc-component);
  border-color: var(--oc-border-hover);
}
</style>
