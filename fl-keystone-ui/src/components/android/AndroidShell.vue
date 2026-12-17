<template>
  <div
    data-testid="android-stitch-shell"
    class="w-full h-full min-h-0 flex flex-col bg-[#0F1418] text-[#DEE3E8] select-none"
  >
    <div class="w-full max-w-lg mx-auto h-full min-h-0 flex flex-col relative">
      <!-- Sticky Top App Bar -->
      <header
        data-testid="android-top-bar"
        class="sticky top-0 z-20 h-14 flex-shrink-0 bg-[#090F13]/95 border-b border-[#3E4850] px-4 flex items-center justify-between gap-2"
      >
        <!-- Left Section -->
        <div class="flex items-center gap-2.5 min-w-0">
          <!-- Back button on sub-screens -->
          <button
            v-if="isSubScreen"
            type="button"
            data-testid="android-header-back"
            class="w-9 h-9 -ml-1.5 rounded-full bg-transparent inline-flex items-center justify-center text-[#BDC8D1] active:bg-[#252B2F]"
            aria-label="Back"
            @click="goBack"
          >
            <span class="material-symbols-outlined text-[20px]">arrow_back</span>
          </button>

          <!-- Home Emblem -->
          <template v-if="activeTab === 'home' && !isSubScreen">
            <div class="w-8 h-8 rounded-md bg-[#244D65] text-[#C6E7FF] inline-flex items-center justify-center flex-shrink-0">
              <span class="material-symbols-outlined text-[20px] material-symbols-outlined-fill" aria-hidden="true">ac_unit</span>
            </div>
            <h1 class="text-[18px] font-bold tracking-tight text-[#DEE3E8] truncate">
              Frost Launcher
            </h1>
          </template>

          <!-- Mods Header -->
          <template v-else-if="activeTab === 'mods' && !isSubScreen">
            <span class="material-symbols-outlined text-[22px] text-[#29B6F6] material-symbols-outlined-fill" aria-hidden="true">storefront</span>
            <h1 class="text-[18px] font-bold tracking-tight text-[#DEE3E8] truncate">
              Mod Manager
            </h1>
            <span class="px-2 py-0.5 rounded-full bg-[#244D65] text-[#C6E7FF] text-[11px] font-mono font-semibold truncate max-w-[120px]">
              {{ instanceRuntimeBadge }}
            </span>
          </template>

          <!-- Servers Header -->
          <template v-else-if="activeTab === 'servers' && !isSubScreen">
            <span class="material-symbols-outlined text-[22px] text-[#29B6F6] material-symbols-outlined-fill" aria-hidden="true">dns</span>
            <h1 class="text-[18px] font-bold tracking-tight text-[#DEE3E8] truncate">
              Servers
            </h1>
            <span class="px-2 py-0.5 rounded-full bg-[#244D65] text-[#C6E7FF] text-[11px] font-semibold">
              Multiplayer
            </span>
          </template>

          <!-- Frost AI Header -->
          <template v-else-if="activeTab === 'frost-ai' && !isSubScreen">
            <div class="w-9 h-9 rounded-lg bg-[#244D65] border border-[#29B6F6]/40 text-[#81CFFF] inline-flex items-center justify-center flex-shrink-0">
              <span class="material-symbols-outlined text-[20px]" aria-hidden="true">auto_awesome</span>
            </div>
            <div class="min-w-0">
              <h1 class="text-[16px] font-bold leading-tight text-[#DEE3E8] truncate">
                Frost AI
              </h1>
              <div class="flex items-center gap-1.5 text-[11px] text-[#BDC8D1]">
                <span class="w-1.5 h-1.5 rounded-full bg-[#34D399]" />
                <span>Gemini 3.5 Flash · Online</span>
              </div>
            </div>
          </template>

          <!-- Profile Header -->
          <template v-else-if="activeTab === 'profile' && !isSubScreen">
            <span class="material-symbols-outlined text-[22px] text-[#29B6F6] material-symbols-outlined-fill" aria-hidden="true">person</span>
            <h1 class="text-[18px] font-bold tracking-tight text-[#DEE3E8] truncate">
              User Profile
            </h1>
          </template>

          <!-- Update Notes Header -->
          <template v-else-if="isUpdateNotes">
            <span class="material-symbols-outlined text-[22px] text-[#29B6F6]" aria-hidden="true">rocket_launch</span>
            <h1 class="text-[18px] font-bold tracking-tight text-[#DEE3E8] truncate">
              Update Notes
            </h1>
          </template>

          <!-- Settings Header -->
          <template v-else>
            <span class="material-symbols-outlined text-[22px] text-[#29B6F6]" aria-hidden="true">tune</span>
            <h1 class="text-[18px] font-bold tracking-tight text-[#DEE3E8] truncate">
              Settings
            </h1>
          </template>
        </div>

        <!-- Right Contextual Controls -->
        <div class="flex items-center gap-1.5 flex-shrink-0">
          <template v-if="activeTab === 'home' && !isSubScreen">
            <button
              type="button"
              data-testid="android-home-account-btn"
              class="h-8 px-2.5 rounded-full bg-[#252B2F] border border-[#3E4850] text-[12px] font-medium text-[#DEE3E8] inline-flex items-center gap-1.5 active:bg-[#30353A]"
              @click="router.push('/me')"
            >
              <span
                class="w-2 h-2 rounded-full flex-shrink-0"
                :class="hasSignedAccount ? 'bg-[#34D399]' : 'bg-[#FFB95A]'"
              />
              <span class="truncate max-w-[96px]">{{ activePlayerName }}</span>
            </button>
            <button
              type="button"
              data-testid="android-home-settings-btn"
              class="w-9 h-9 rounded-full bg-transparent inline-flex items-center justify-center text-[#BDC8D1] active:bg-[#252B2F]"
              aria-label="Settings"
              @click="router.push('/setting')"
            >
              <span class="material-symbols-outlined text-[21px]">settings</span>
            </button>
          </template>

          <template v-else-if="activeTab === 'mods' && !isSubScreen">
            <button
              type="button"
              data-testid="android-mods-mode-btn"
              class="h-8 px-3 rounded-full text-[12px] font-semibold inline-flex items-center gap-1 border transition-colors"
              :class="modsMode === 'market'
                ? 'bg-[#29B6F6] text-[#002436] border-[#29B6F6]'
                : 'bg-[#252B2F] text-[#C6E7FF] border-[#3E4850]'"
              @click="modsMode = modsMode === 'installed' ? 'market' : 'installed'"
            >
              <span class="material-symbols-outlined text-[16px]">
                {{ modsMode === 'market' ? 'inventory_2' : 'download' }}
              </span>
              <span>{{ modsMode === 'market' ? 'Installed' : 'Market' }}</span>
            </button>
          </template>

          <template v-else-if="activeTab === 'servers' && !isSubScreen">
            <button
              type="button"
              data-testid="android-servers-add-btn"
              class="w-9 h-9 rounded-full bg-[#29B6F6] text-[#002436] inline-flex items-center justify-center shadow-sm active:opacity-90"
              aria-label="Add Server"
              @click="triggerAddServer()"
            >
              <span class="material-symbols-outlined text-[22px]">add</span>
            </button>
          </template>

          <template v-else-if="activeTab === 'frost-ai' && !isSubScreen">
            <button
              type="button"
              data-testid="android-ai-new-chat-btn"
              class="w-9 h-9 rounded-full bg-transparent inline-flex items-center justify-center text-[#BDC8D1] active:bg-[#252B2F]"
              title="New Chat"
              aria-label="New Chat"
              @click="triggerNewChat()"
            >
              <span class="material-symbols-outlined text-[21px]">add_comment</span>
            </button>
          </template>

          <template v-else-if="activeTab === 'profile' && !isSubScreen">
            <button
              type="button"
              data-testid="android-profile-updates-btn"
              class="w-9 h-9 rounded-full bg-[#252B2F] border border-[#3E4850] inline-flex items-center justify-center text-[#81CFFF] active:bg-[#30353A]"
              title="Update Notes"
              aria-label="Update Notes"
              @click="router.push('/update-notes')"
            >
              <span class="material-symbols-outlined text-[19px]">rocket_launch</span>
            </button>
            <button
              type="button"
              data-testid="android-profile-settings-btn"
              class="w-9 h-9 rounded-full bg-transparent inline-flex items-center justify-center text-[#BDC8D1] active:bg-[#252B2F]"
              aria-label="Settings"
              @click="router.push('/setting')"
            >
              <span class="material-symbols-outlined text-[20px]">settings</span>
            </button>
          </template>

          <template v-else-if="isUpdateNotes">
            <button
              type="button"
              data-testid="android-updates-refresh-btn"
              class="w-9 h-9 rounded-full bg-[#252B2F] border border-[#3E4850] inline-flex items-center justify-center text-[#81CFFF] active:bg-[#30353A]"
              aria-label="Refresh Updates"
              @click="triggerRefreshUpdates()"
            >
              <span class="material-symbols-outlined text-[20px]">refresh</span>
            </button>
          </template>

          <template v-else>
            <button
              type="button"
              class="w-9 h-9 rounded-full bg-[#252B2F] border border-[#3E4850] inline-flex items-center justify-center text-[#81CFFF]"
              aria-label="Update Notes"
              @click="router.push('/update-notes')"
            >
              <span class="material-symbols-outlined text-[19px]">rocket_launch</span>
            </button>
          </template>
        </div>
      </header>

      <!-- Active View Region -->
      <main
        data-testid="android-main-content"
        class="flex-1 min-h-0 overflow-y-auto overflow-x-hidden stitch-no-scrollbar"
      >
        <component :is="activeViewComponent" />
      </main>

      <!-- Fixed 5-Tab Bottom Navigation Bar -->
      <nav
        data-testid="android-bottom-nav"
        aria-label="Primary launcher navigation"
        class="fixed bottom-0 inset-x-0 z-30 max-w-lg mx-auto bg-[#090F13]/95 border-t border-[#3E4850] px-2 py-1"
      >
        <div class="grid grid-cols-5 items-center gap-1">
          <button
            v-for="tab in navTabs"
            :key="tab.id"
            type="button"
            :data-testid="`android-nav-${tab.id}`"
            :aria-current="activeTab === tab.id ? 'page' : undefined"
            class="min-h-14 py-1 rounded-md bg-transparent flex flex-col items-center justify-center gap-0.5 transition-colors focus:outline-none"
            :class="activeTab === tab.id ? 'text-[#81CFFF]' : 'text-[#BDC8D1]'"
            @click="onSelectTab(tab)"
          >
            <span
              class="px-3.5 py-1 rounded-full inline-flex items-center justify-center transition-colors"
              :class="activeTab === tab.id ? 'bg-[#244D65] text-[#C6E7FF]' : 'bg-transparent'"
            >
              <span
                class="material-symbols-outlined text-[22px]"
                :class="{ 'material-symbols-outlined-fill': activeTab === tab.id }"
                aria-hidden="true"
              >
                {{ tab.icon }}
              </span>
            </span>
            <span class="text-[11px] font-medium leading-tight">
              {{ tab.label }}
            </span>
          </button>
        </div>
      </nav>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { kInstance } from '@/composables/instance'
import { kUserContext } from '@/composables/user'
import { getAndroidLoaderShortName, useAndroidShellState } from '@/composables/androidShellState'
import { injection } from '@/util/inject'

const AndroidHomeView = defineAsyncComponent(() => import('@/views/android/AndroidHomeView.vue'))
const AndroidModsView = defineAsyncComponent(() => import('@/views/android/AndroidModsView.vue'))
const AndroidServersView = defineAsyncComponent(() => import('@/views/android/AndroidServersView.vue'))
const AndroidFrostAiView = defineAsyncComponent(() => import('@/views/android/AndroidFrostAiView.vue'))
const AndroidProfileView = defineAsyncComponent(() => import('@/views/android/AndroidProfileView.vue'))
const AndroidUpdateLogsView = defineAsyncComponent(() => import('@/views/android/AndroidUpdateLogsView.vue'))
const AndroidSettingsView = defineAsyncComponent(() => import('@/views/android/AndroidSettingsView.vue'))

const route = useRoute()
const router = useRouter()
const { runtime } = injection(kInstance)
const { userProfile, gameProfile, users } = injection(kUserContext)
const {
  modsMode,
  marketKind,
  triggerAddServer,
  triggerNewChat,
  triggerRefreshUpdates,
} = useAndroidShellState()

const currentPath = computed(() => route.path || '/')
const isUpdateNotes = computed(() =>
  currentPath.value === '/update-notes' || currentPath.value === '/update-logs',
)
const isSettings = computed(() =>
  currentPath.value === '/setting' || currentPath.value === '/base-setting',
)
const isSubScreen = computed(() => isUpdateNotes.value || isSettings.value)

const activeTab = computed(() => {
  const p = currentPath.value
  if (p === '/mods' || p === '/resourcepacks' || p === '/shaderpacks' || p === '/save' || p === '/store') {
    return 'mods'
  }
  if (p === '/servers') return 'servers'
  if (p === '/frost-ai') return 'frost-ai'
  if (p === '/me' || isUpdateNotes.value || isSettings.value) return 'profile'
  return 'home'
})

const activeViewComponent = computed(() => {
  if (isUpdateNotes.value) return AndroidUpdateLogsView
  if (isSettings.value) return AndroidSettingsView
  switch (activeTab.value) {
    case 'mods':
      return AndroidModsView
    case 'servers':
      return AndroidServersView
    case 'frost-ai':
      return AndroidFrostAiView
    case 'profile':
      return AndroidProfileView
    default:
      return AndroidHomeView
  }
})

const hasSignedAccount = computed(() => users.value.length > 0)
const activePlayerName = computed(() =>
  gameProfile.value?.name || userProfile.value?.username || 'Sign In',
)

const instanceRuntimeBadge = computed(() => {
  const mc = runtime.value.minecraft || '1.21.4'
  return `${mc} ${getAndroidLoaderShortName(runtime.value)}`
})

const navTabs = [
  { id: 'home', path: '/', icon: 'home', label: 'Home' },
  { id: 'mods', path: '/mods', icon: 'storefront', label: 'Mods' },
  { id: 'servers', path: '/servers', icon: 'dns', label: 'Servers' },
  { id: 'frost-ai', path: '/frost-ai', icon: 'smart_toy', label: 'Frost AI' },
  { id: 'profile', path: '/me', icon: 'person', label: 'Profile' },
] as const

function onSelectTab(tab: (typeof navTabs)[number]) {
  if (tab.id === 'mods' && currentPath.value === '/mods') {
    modsMode.value = 'installed'
  }
  if (tab.id === 'mods' && route.query.market === '1') {
    modsMode.value = 'market'
    marketKind.value = 'modpack'
  }
  void router.push(tab.path)
}

function goBack() {
  if (window.history.length > 1) {
    router.back()
  } else {
    void router.push('/me')
  }
}
</script>
