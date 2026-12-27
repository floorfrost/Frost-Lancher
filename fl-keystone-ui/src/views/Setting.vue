<template>
  <div
    data-testid="settings-page"
    class="oc-settings-shell"
    :class="{ 'is-narrow': isNarrowView }"
  >
    <!-- OneClient Left Grouped Navigation Sidebar (Wide Mode) -->
    <aside
      v-if="!isNarrowView"
      id="settings-nav"
      class="oc-settings-sidebar"
      :aria-label="t('setting.name', 2)"
    >
      <nav class="oc-settings-nav-scroll visible-scroll">
        <div
          v-for="group in navGroups"
          :key="group.label"
          class="oc-nav-group"
        >
          <div class="oc-nav-group__label">
            {{ group.label }}
          </div>
          <button
            v-for="tab in group.tabs"
            :key="tab.id"
            type="button"
            :data-testid="`settings-tab-${tab.id}`"
            class="oc-nav-tab"
            :class="{ 'is-active': activeTabId === tab.id }"
            :aria-current="activeTabId === tab.id ? 'page' : undefined"
            @click="selectTab(tab.id)"
          >
            <v-icon size="18" class="oc-nav-tab__icon flex-shrink-0">{{ tab.icon }}</v-icon>
            <span class="flex-1 text-left truncate">{{ tab.title }}</span>
            <span
              v-if="tab.id === 'about' && hasNewUpdate"
              class="oc-nav-dot"
              aria-hidden="true"
            />
          </button>
        </div>
      </nav>

      <!-- System Info Footer (matches OneClient SidebarInfo) -->
      <button
        type="button"
        class="oc-sidebar-info"
        :title="copiedInfo ? 'Copied to clipboard' : 'Click to copy to clipboard'"
        @click="copySystemInfo"
      >
        <div
          v-for="line in systemInfoLines"
          :key="line"
          class="truncate w-full text-left"
        >
          {{ line }}
        </div>
        <div v-if="copiedInfo" class="text-[11px] font-medium text-[var(--oc-brand)] mt-1 flex items-center gap-1">
          <v-icon size="13">check</v-icon>
          <span>Copied to clipboard</span>
        </div>
      </button>
    </aside>

    <!-- Main Right Pane -->
    <div class="oc-settings-main">
      <!-- Compact Sticky Horizontal Tabs in Narrow Windows (< 880px) -->
      <nav
        v-if="isNarrowView"
        id="settings-nav"
        class="oc-narrow-tabs"
        :aria-label="t('setting.name', 2)"
      >
        <button
          v-for="tab in allTabs"
          :key="tab.id"
          type="button"
          :data-testid="`settings-tab-${tab.id}`"
          class="oc-narrow-tab"
          :class="{ 'is-active': activeTabId === tab.id }"
          @click="selectTab(tab.id)"
        >
          <v-icon size="16">{{ tab.icon }}</v-icon>
          <span>{{ tab.title }}</span>
        </button>
      </nav>

      <!-- Top Header: Active Tab Title + Search Settings Box (matches OneClient content_header) -->
      <header class="oc-settings-header">
        <h1 class="oc-settings-title">
          {{ activeTab.title }}
        </h1>
        <div class="oc-settings-search">
          <v-icon size="16" class="text-[var(--oc-text-secondary)] flex-shrink-0">search</v-icon>
          <input
            v-model="settingsSearch"
            data-testid="settings-search-input"
            type="text"
            placeholder="Search settings..."
            class="oc-settings-search__input"
          >
          <button
            v-if="settingsSearch"
            type="button"
            aria-label="Clear settings search"
            class="oc-settings-search__clear"
            @click="settingsSearch = ''"
          >
            <v-icon size="14">close</v-icon>
          </button>
        </div>
      </header>

      <!-- Scrollable Outlet Area -->
      <div ref="scrollContainer" class="oc-settings-scroll visible-scroll">
        <!-- Live Cross-Tab Search Results -->
        <div v-if="trimmedQuery" class="oc-search-results">
          <div v-if="matchedSearchItems.length === 0" class="oc-search-empty">
            No settings matched your search.
          </div>
          <template v-else>
            <div class="oc-search-results__label">
              SEARCH RESULTS
            </div>
            <button
              v-for="entry in matchedSearchItems"
              :key="entry.id"
              type="button"
              class="oc-search-row"
              @click="jumpToSearchResult(entry)"
            >
              <v-icon size="19" class="text-[var(--oc-text-secondary)] flex-shrink-0">{{ entry.icon }}</v-icon>
              <div class="flex-1 min-w-0 text-left">
                <div class="text-sm font-medium text-[var(--oc-text)] truncate">
                  {{ entry.title }}
                </div>
                <div class="text-xs text-[var(--oc-text-secondary)] line-clamp-2">
                  {{ entry.description }}
                </div>
              </div>
              <v-icon size="18" class="text-[var(--oc-text-secondary)] flex-shrink-0">chevron_right</v-icon>
            </button>
          </template>
        </div>

        <!-- Single Active Settings Tab Content with OneClient Slide-Fade Outlet -->
        <div v-else class="oc-settings-content">
          <transition :name="animationsEnabled ? 'oc-settings-slide' : ''" mode="out-in">
            <div :key="activeTabId" class="oc-settings-pane">
              <section
                v-if="activeTabId === 'general'"
                id="general"
                role="region"
                :aria-label="t('setting.general')"
                class="flex flex-col gap-4"
              >
                <SettingGeneral />
                <SettingAdvanced />
              </section>

              <section
                v-else-if="activeTabId === 'appearance'"
                id="appearance"
                role="region"
                :aria-label="t('setting.appearance')"
              >
                <SettingGlobalUI @open-language="selectTab('language')" />
              </section>

              <section
                v-else-if="activeTabId === 'language'"
                id="language"
                role="region"
                :aria-label="t('setting.language')"
              >
                <SettingOneClientLanguage />
              </section>

              <section
                v-else-if="activeTabId === 'network'"
                id="network"
                role="region"
                :aria-label="t('setting.network')"
              >
                <SettingNetwork />
              </section>

              <section
                v-else-if="activeTabId === 'backup'"
                id="backup"
                role="region"
                :aria-label="t('backup.title')"
              >
                <SettingBackup />
              </section>

              <section
                v-else-if="activeTabId === 'global'"
                id="global"
                role="region"
                :aria-label="t('setting.globalSetting')"
              >
                <SettingGlobal />
              </section>

              <section
                v-else-if="activeTabId === 'about'"
                id="about"
                role="region"
                :aria-label="t('setting.about')"
                class="flex flex-col gap-4"
              >
                <SettingUpdate id="setting-update" />
                <SettingAbout />
              </section>
            </div>
          </transition>
        </div>
      </div>

      <SettingUpdateInfoDialog />
      <SettingShareUpdateDialog v-if="isAdmin" />
      <SettingPartnerServersDialog v-if="isAdmin" />
      <SettingMigrationDialog />
      <BackupCreateDialog />
      <BackupRestoreDialog />
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, nextTick, onMounted, onUnmounted, provide, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useMediaQuery } from '@vueuse/core'
import SettingOneClientLanguage from '@/components/SettingOneClientLanguage.vue'
import { kEnvironment } from '@/composables/environment'
import { useFrostAuth } from '@/composables/frostAuth'
import { useNotifier } from '@/composables/notifier'
import { useOneClientTheme } from '@/composables/oneClientTheme'
import { usePresence } from '@/composables/presence'
import { kUpdateSettings, useUpdateSettings } from '@/composables/setting'
import { kTheme } from '@/composables/theme'
import { useTutorial } from '@/composables/tutorial'
import { injection } from '@/util/inject'
import BackupCreateDialog from './BackupCreateDialog.vue'
import BackupRestoreDialog from './BackupRestoreDialog.vue'
import SettingAbout from './SettingAbout.vue'
import SettingAdvanced from './SettingAdvanced.vue'
import SettingBackup from './SettingBackup.vue'
import SettingGeneral from './SettingGeneral.vue'
import SettingGlobal from './SettingGlobal.vue'
import SettingGlobalUI from './SettingGlobalUI.vue'
import SettingMigrationDialog from './SettingMigrationDialog.vue'
import SettingNetwork from './SettingNetwork.vue'
import SettingPartnerServersDialog from './SettingPartnerServersDialog.vue'
import SettingShareUpdateDialog from './SettingShareUpdateDialog.vue'
import SettingUpdate from './SettingUpdate.vue'
import SettingUpdateInfoDialog from './SettingUpdateInfoDialog.vue'

type SettingsTabId =
  | 'general'
  | 'appearance'
  | 'language'
  | 'network'
  | 'backup'
  | 'global'
  | 'about'

interface NavTabItem {
  id: SettingsTabId
  title: string
  icon: string
}

interface SearchIndexEntry {
  id: string
  tab: SettingsTabId
  icon: string
  title: string
  description: string
  keywords: string
  selector?: string
}

const { isAdmin } = useFrostAuth()
const { t } = useI18n()
const route = useRoute()
const env = injection(kEnvironment)
const { notify } = useNotifier()
const { animationsEnabled } = useOneClientTheme()

usePresence(computed(() => t('presence.setting')))

const updateSettings = useUpdateSettings()
provide(kUpdateSettings, updateSettings)
const { version, updateStatus, updateInfo } = updateSettings
const hasNewUpdate = computed(() => updateStatus.value !== 'none' && !!updateInfo.value?.newUpdate)

const { suppressed } = injection(kTheme)

onMounted(() => {
  suppressed.value = true
  void revealRouteTarget()
})
onUnmounted(() => {
  suppressed.value = false
})

const isNarrowView = useMediaQuery('(max-width: 879px)')
const activeTabId = ref<SettingsTabId>('general')
const scrollContainer = ref<HTMLElement | null>(null)
const settingsSearch = ref('')
const copiedInfo = ref(false)

const navGroups = computed<Array<{ label: string; tabs: NavTabItem[] }>>(() => [
  {
    label: 'LAUNCHER SETTINGS',
    tabs: [
      { id: 'general', title: t('setting.general'), icon: 'rocket_launch' },
      { id: 'appearance', title: t('setting.appearance'), icon: 'brush' },
      { id: 'language', title: t('setting.language'), icon: 'language' },
      { id: 'network', title: t('setting.network'), icon: 'public' },
      { id: 'backup', title: t('backup.title'), icon: 'storage' },
    ],
  },
  {
    label: 'GAME SETTINGS',
    tabs: [
      { id: 'global', title: t('setting.globalSetting'), icon: 'tune' },
    ],
  },
  {
    label: 'ABOUT',
    tabs: [
      { id: 'about', title: t('setting.about'), icon: 'info' },
    ],
  },
])

const allTabs = computed<NavTabItem[]>(() => navGroups.value.flatMap(g => g.tabs))

const activeTab = computed<NavTabItem>(() =>
  allTabs.value.find(tab => tab.id === activeTabId.value) ?? allTabs.value[0],
)

function selectTab(id: SettingsTabId) {
  settingsSearch.value = ''
  activeTabId.value = id
  scrollContainer.value?.scrollTo({ top: 0, behavior: 'auto' })
}

const systemInfoLines = computed(() => {
  const os = env.value?.os || 'desktop'
  const arch = env.value?.arch || ''
  const release = env.value?.osRelease || ''
  const threads = typeof navigator !== 'undefined' && navigator.hardwareConcurrency
    ? `${navigator.hardwareConcurrency} Threads`
    : ''
  const memGb = typeof navigator !== 'undefined' && (navigator as { deviceMemory?: number }).deviceMemory
    ? `${(navigator as { deviceMemory?: number }).deviceMemory} GB RAM`
    : ''
  return [
    `Frost Launcher v${version.value}`,
    [os, release, arch].filter(Boolean).join(' · '),
    [threads, memGb].filter(Boolean).join(' · ') || 'OneClient Shell',
  ]
})

function copySystemInfo() {
  const text = systemInfoLines.value.join('\n')
  try {
    windowController.writeClipboard(text)
    copiedInfo.value = true
    notify({
      level: 'info',
      icon: 'content_copy',
      title: 'Copied to clipboard',
      body: 'System information copied to your clipboard.',
    })
    setTimeout(() => { copiedInfo.value = false }, 2200)
  } catch {
    notify({
      level: 'error',
      title: 'Copy failed',
      body: 'Could not copy system information to the clipboard.',
    })
  }
}

const searchIndex = computed<SearchIndexEntry[]>(() => [
  {
    id: 'appearance.theme',
    tab: 'appearance',
    icon: 'contrast',
    title: 'Theme & Style Cards',
    description: 'Switch Light, Dark or System mode and pick PolyGlass, Minecraft, or custom theme styles.',
    keywords: 'theme dark light system style polyglass minecraft font custom import export',
    selector: '[data-testid="oneclient-theme-mode-picker"]',
  },
  {
    id: 'appearance.accent',
    tab: 'appearance',
    icon: 'format_color_fill',
    title: 'Accent color',
    description: "The main color used across the launcher. This doesn't edit your theme.",
    keywords: 'accent color brand highlight primary hex',
    selector: '[data-testid="appearance-row-accent"]',
  },
  {
    id: 'appearance.parallax',
    tab: 'appearance',
    icon: 'visibility',
    title: 'Parallax background',
    description: 'Make the home screen background drift with your cursor. Turning it off keeps the background but disables the motion.',
    keywords: 'parallax background drift motion cursor home',
    selector: '[data-testid="appearance-row-parallax"]',
  },
  {
    id: 'appearance.animations',
    tab: 'appearance',
    icon: 'play_arrow',
    title: 'Animations',
    description: 'Whether all launcher animations and transitions should be enabled.',
    keywords: 'animations reduce motion transitions effects fps gpu',
    selector: '[data-testid="appearance-row-animations"]',
  },
  {
    id: 'appearance.extra',
    tab: 'appearance',
    icon: 'music_note',
    title: 'Audio, Motion Tier & Custom CSS',
    description: 'Background music playlist, hardware motion quality presets, and custom CSS.',
    keywords: 'music audio motion preset ultra balanced lite custom css',
    selector: '[data-testid="oneclient-more-appearance-toggle"]',
  },
  {
    id: 'language.select',
    tab: 'language',
    icon: 'language',
    title: t('setting.language'),
    description: t('setting.languageDescription'),
    keywords: 'language locale translation english chinese spanish french',
    selector: '[data-testid="oneclient-language"]',
  },
  {
    id: 'general.account',
    tab: 'general',
    icon: 'ac_unit',
    title: 'Frost Launcher Account',
    description: 'Manage your signed-in Frost Launcher account or sign out.',
    keywords: 'frost account sign out login email',
    selector: '[data-testid="setting-frost-account"]',
  },
  {
    id: 'general.changePassword',
    tab: 'general',
    icon: 'lock_reset',
    title: 'Change Password',
    description: 'Send a password reset link directly to your Frost account email address.',
    keywords: 'change password reset security verification email lock',
    selector: '[data-testid="setting-frost-change-password"]',
  },
  ...(isAdmin.value
    ? [
        {
          id: 'general.partnerServers',
          tab: 'general' as SettingsTabId,
          icon: 'workspace_premium',
          title: 'Add Partner Servers',
          description: 'Add and manage Partner Minecraft servers synced to the Servers page and Frost Client.',
          keywords: 'partner servers ip address dark smp frost client manage',
          selector: '#setting-partner-servers',
        },
      ]
    : []),
  {
    id: 'general.folder',
    tab: 'general',
    icon: 'folder',
    title: t('setting.location'),
    description: 'Browse, open, or migrate your Frost Launcher Minecraft game data directory.',
    keywords: 'root data directory folder migrate storage path',
  },
  {
    id: 'general.privacy',
    tab: 'general',
    icon: 'privacy_tip',
    title: t('setting.disableTelemetry'),
    description: t('setting.disableTelemetryDescription'),
    keywords: 'telemetry privacy analytics',
  },
  {
    id: 'general.discord',
    tab: 'general',
    icon: 'sports_esports',
    title: t('setting.enableDiscord'),
    description: t('setting.enableDiscordDescription'),
    keywords: 'discord rich presence rpc',
  },
  {
    id: 'general.dev',
    tab: 'general',
    icon: 'code',
    title: t('setting.developerMode'),
    description: t('setting.developerModeDescription'),
    keywords: 'developer mode streamer mode quick action shortcut',
    selector: '[data-testid="developer-mode"]',
  },
  {
    id: 'general.agent',
    tab: 'general',
    icon: 'smart_toy',
    title: t('setting.aiAgentApiKey'),
    description: t('setting.aiAgentApiKeyDescription'),
    keywords: 'ai agent gemini api key model endpoint',
    selector: '#agent-settings',
  },
  {
    id: 'global.quick',
    tab: 'global',
    icon: 'flash_on',
    title: t('setting.quickLaunchSettings'),
    description: `${t('instanceSetting.fastLaunch')}, ${t('instanceSetting.hideLauncher')}, ${t('instanceSetting.showLog')}`,
    keywords: 'fast launch hide launcher show log minecraft',
  },
  {
    id: 'global.java',
    tab: 'global',
    icon: 'coffee',
    title: t('setting.globalJava'),
    description: t('setting.globalJavaHint'),
    keywords: 'java jdk jre path runtime version',
  },
  {
    id: 'global.memory',
    tab: 'global',
    icon: 'memory',
    title: t('java.memory'),
    description: t('setting.memoryAssignment'),
    keywords: 'memory ram xmx xms allocation mb gb',
  },
  {
    id: 'global.args',
    tab: 'global',
    icon: 'terminal',
    title: t('setting.advancedJavaOptions'),
    description: `${t('instance.vmOptions')} / ${t('instance.prependCommand')}`,
    keywords: 'jvm arguments vm options env variables pre launch',
  },
  {
    id: 'global.resolution',
    tab: 'global',
    icon: 'aspect_ratio',
    title: t('instance.resolution'),
    description: `${t('instance.width')} x ${t('instance.height')} / ${t('instance.fullscreen')}`,
    keywords: 'resolution fullscreen monitor window width height',
    selector: '[data-testid="global-fullscreen-switch"]',
  },
  {
    id: 'network.api',
    tab: 'network',
    icon: 'cloud_download',
    title: t('setting.useBmclAPI'),
    description: t('setting.useBmclAPIDescription'),
    keywords: 'mirror api download bmcl mojang official',
  },
  {
    id: 'network.proxy',
    tab: 'network',
    icon: 'dns',
    title: t('setting.useProxy'),
    description: t('setting.useProxyDescription'),
    keywords: 'http proxy host port max sockets concurrency',
    selector: '[data-testid="settings-proxy-host"]',
  },
  {
    id: 'backup.manual',
    tab: 'backup',
    icon: 'archive',
    title: t('backup.title'),
    description: t('backup.description'),
    keywords: 'backup restore export archive auto backup schedule',
    selector: '[data-testid="create-backup-btn"]',
  },
  {
    id: 'about.update',
    tab: 'about',
    icon: 'rocket_launch',
    title: t('setting.update'),
    description: t('setting.latestVersion'),
    keywords: 'update version check release notes about floor frost',
    selector: '#setting-update',
  },
])

const trimmedQuery = computed(() => settingsSearch.value.trim().toLowerCase())

const matchedSearchItems = computed(() => {
  const q = trimmedQuery.value
  if (!q) return []
  return searchIndex.value
    .filter(item =>
      item.title.toLowerCase().includes(q)
      || item.description.toLowerCase().includes(q)
      || item.keywords.toLowerCase().includes(q),
    )
    .slice(0, 12)
})

async function jumpToSearchResult(entry: SearchIndexEntry) {
  settingsSearch.value = ''
  activeTabId.value = entry.tab
  await nextTick()
  await nextTick()
  if (entry.selector) {
    const target = document.querySelector<HTMLElement>(entry.selector)
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const input = target?.querySelector<HTMLElement>('input, button')
    if (input && target?.id === 'agent-settings') input.focus()
  }
}

async function revealRouteTarget() {
  const targetQuery = route.query.target
  if (targetQuery === 'agent') {
    activeTabId.value = 'general'
    await nextTick()
    await nextTick()
    const target = document.getElementById('agent-settings')
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    target?.querySelector<HTMLElement>('input')?.focus()
    return
  }
  if (targetQuery === 'update') {
    activeTabId.value = 'about'
    await nextTick()
    await nextTick()
    const target = document.getElementById('setting-update') || document.getElementById('about')
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    return
  }
  if (targetQuery === 'appearance') {
    activeTabId.value = 'appearance'
  }
}

watch(() => route.query.target, () => {
  void revealRouteTarget()
})

useTutorial(
  computed(() => [
    {
      element: '#settings-nav',
      popover: {
        title: t('setting.name', 2),
        description: t('tutorial.settings.navDescription'),
      },
    },
    {
      element: '#appearance',
      popover: {
        title: t('setting.appearance'),
        description: t('tutorial.settings.appearanceDescription'),
      },
    },
  ]),
)
</script>

<style scoped>
.oc-settings-shell {
  display: flex;
  flex: 1 1 0%;
  min-height: 0;
  height: 100%;
  width: 100%;
  overflow: hidden;
  padding: 4px 36px 28px 28px;
  gap: 36px;
  background: transparent;
  color: var(--oc-text);
  user-select: none;
}

.oc-settings-shell.is-narrow {
  padding: 4px 16px 20px 16px;
  gap: 0;
}

.oc-settings-sidebar {
  display: flex;
  flex-direction: column;
  width: 225px;
  min-width: 225px;
  height: 100%;
  overflow: hidden;
  padding-top: 12px;
}

.oc-settings-nav-scroll {
  flex: 1 1 0%;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-right: 4px;
}

.oc-nav-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.oc-nav-group__label {
  padding: 0 0 2px 6px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--oc-text-secondary);
}

.oc-nav-tab {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 34px;
  padding: 0 12px;
  border-radius: calc(7px * var(--oc-radius-scale, 1));
  font-size: 14px;
  color: var(--oc-text);
  background: transparent;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.oc-nav-tab:hover:not(.is-active) {
  background: var(--oc-ghost);
}

.oc-nav-tab.is-active {
  background: var(--oc-page-elevated);
  font-weight: 500;
}

.oc-nav-tab__icon {
  color: var(--oc-text-secondary);
}

.oc-nav-tab.is-active .oc-nav-tab__icon {
  color: var(--oc-brand);
}

.oc-nav-dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  background: var(--oc-brand);
  flex-shrink: 0;
}

.oc-sidebar-info {
  display: flex;
  flex-direction: column;
  gap: 3px;
  width: 100%;
  padding: 14px 4px 2px 6px;
  margin-top: 8px;
  border-top: 1px solid var(--oc-border);
  font-size: 12px;
  color: var(--oc-text-secondary);
  cursor: pointer;
  transition: color 0.14s ease;
}

.oc-sidebar-info:hover {
  color: var(--oc-text);
}

.oc-settings-main {
  flex: 1 1 0%;
  min-width: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  gap: 18px;
}

.oc-narrow-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 4px;
  flex-shrink: 0;
}

.oc-narrow-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 11px;
  border-radius: calc(8px * var(--oc-radius-scale, 1));
  font-size: 12.5px;
  white-space: nowrap;
  color: var(--oc-text-secondary);
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
}

.oc-narrow-tab.is-active {
  background: var(--oc-page-elevated);
  border-color: var(--oc-border);
  color: var(--oc-text);
  font-weight: 500;
}

.oc-settings-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 8px;
  flex-shrink: 0;
}

.oc-settings-title {
  margin: 0;
  font-size: 28px;
  line-height: 1.2;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--oc-text);
}

.oc-settings-search {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 256px;
  max-width: 100%;
  height: 36px;
  padding: 0 12px;
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  background: var(--oc-component);
  border: 1px solid var(--oc-border);
  transition: border-color 0.14s ease;
}

.oc-settings-search:focus-within {
  border-color: var(--oc-brand);
}

.oc-settings-search__input {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  color: var(--oc-text);
}

.oc-settings-search__input::placeholder {
  color: var(--oc-text-secondary);
}

.oc-settings-search__clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--oc-text-secondary);
  cursor: pointer;
}

.oc-settings-scroll {
  flex: 1 1 0%;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding-right: 6px;
  padding-bottom: 24px;
}

/* Search Results list matching OneClient */
.oc-search-results {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.oc-search-results__label {
  padding: 8px 0 6px 2px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--oc-text-secondary);
}

.oc-search-row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px 16px;
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated);
  cursor: pointer;
  transition: background-color 0.14s ease;
}

.oc-search-row:hover {
  background: var(--oc-card);
}

.oc-search-empty {
  padding: 12px 14px;
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated);
  font-size: 13px;
  color: var(--oc-text-secondary);
}

/* OneClient Tab Slide-Fade Outlet Transition */
.oc-settings-slide-enter-active {
  transition: opacity 0.2s cubic-bezier(0.22, 1, 0.36, 1), transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}

.oc-settings-slide-leave-active {
  transition: opacity 0.12s ease, transform 0.12s ease;
}

.oc-settings-slide-enter-from {
  opacity: 0;
  transform: translate3d(-24px, 0, 0);
}

.oc-settings-slide-leave-to {
  opacity: 0;
  transform: translate3d(16px, 0, 0);
}

/* Unified OneClient surface styling for embedded Frost setting subpages */
.oc-settings-content :deep(.surface-card-subsection) {
  background: var(--oc-page-elevated) !important;
  border: 1px solid var(--oc-border) !important;
  border-radius: calc(12px * var(--oc-radius-scale, 1)) !important;
  box-shadow: none !important;
  color: var(--oc-text) !important;
}

.oc-settings-content :deep(.v-card-title),
.oc-settings-content :deep(.setting-item__title) {
  color: var(--oc-text) !important;
}

.oc-settings-content :deep(.v-card-subtitle),
.oc-settings-content :deep(.setting-item__subtitle) {
  color: var(--oc-text-secondary) !important;
  opacity: 1 !important;
}

.oc-settings-content :deep(.v-divider) {
  border-color: var(--oc-border) !important;
  opacity: 1 !important;
}

.oc-settings-content :deep(.setting-item) {
  min-height: 58px;
  padding: 10px 8px;
}

.oc-settings-content :deep(.v-field) {
  background: var(--oc-component) !important;
  border-radius: calc(8px * var(--oc-radius-scale, 1)) !important;
}
</style>
