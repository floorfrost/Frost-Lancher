<template>
  <div data-testid="android-servers-page" class="px-4 pt-3 pb-24 flex flex-col gap-3.5">
    <!-- 2-Column Live Stats Grid (Stitch Design) -->
    <div class="grid grid-cols-2 gap-2.5">
      <div class="rounded-lg bg-[#171C20] border border-[#3E4850] p-3 flex flex-col gap-1">
        <span class="text-[11px] font-medium text-[#BDC8D1] uppercase tracking-wider">Total Servers</span>
        <div class="flex items-baseline justify-between gap-2">
          <span class="text-[22px] font-bold text-[#DEE3E8] tabular-nums">{{ allServers.length }}</span>
          <span class="text-[11px] text-[#34D399] font-medium">{{ onlineCount }} Online</span>
        </div>
      </div>

      <div class="rounded-lg bg-[#171C20] border border-[#3E4850] p-3 flex items-center justify-between gap-2">
        <div class="flex flex-col gap-1 min-w-0">
          <span class="text-[11px] font-medium text-[#BDC8D1] uppercase tracking-wider">Online Players</span>
          <span class="text-[22px] font-bold text-[#81CFFF] tabular-nums truncate">
            {{ formatCompactNumber(totalOnlinePlayers) }}
          </span>
        </div>
        <button
          type="button"
          data-testid="android-servers-refresh-btn"
          class="w-9 h-9 rounded-full bg-[#252B2F] border border-[#3E4850] text-[#81CFFF] inline-flex items-center justify-center flex-shrink-0"
          :disabled="isRefreshingAll"
          aria-label="Refresh Server Pings"
          @click="pingAllServers(true)"
        >
          <span class="material-symbols-outlined text-[18px]" :class="{ 'animate-spin': isRefreshingAll }">refresh</span>
        </button>
      </div>
    </div>

    <!-- Search Input -->
    <div class="relative">
      <span class="material-symbols-outlined text-[20px] text-[#BDC8D1] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">search</span>
      <input
        v-model="searchQuery"
        data-testid="android-servers-search"
        type="search"
        placeholder="Search servers by name or IP..."
        class="w-full h-11 rounded-lg bg-[#171C20] border border-[#3E4850] pl-10 pr-4 text-[14px] text-[#DEE3E8] placeholder-[#87929B] focus:outline-none focus:border-[#29B6F6]"
      >
    </div>

    <!-- Filter Chips -->
    <div class="flex items-center gap-2 overflow-x-auto stitch-no-scrollbar pb-0.5">
      <button
        v-for="pill in filterPills"
        :key="pill.id"
        type="button"
        class="h-9 px-3.5 rounded-full text-[12px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 border transition-colors"
        :class="activeFilter === pill.id
          ? 'bg-[#29B6F6] text-[#002436] border-[#29B6F6]'
          : 'bg-[#252B2F] text-[#BDC8D1] border-[#3E4850]'"
        @click="activeFilter = pill.id"
      >
        <span>{{ pill.label }}</span>
        <span
          v-if="pill.count !== undefined"
          class="px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums"
          :class="activeFilter === pill.id ? 'bg-[#002436]/20 text-[#002436]' : 'bg-[#171C20] text-[#81CFFF]'"
        >
          {{ pill.count }}
        </span>
      </button>
    </div>

    <!-- Server List -->
    <div class="flex flex-col gap-3">
      <article
        v-for="server in filteredServers"
        :key="server.id"
        :data-testid="`android-server-card-${server.id}`"
        class="rounded-lg bg-[#171C20] p-4 flex flex-col gap-3 shadow-sm"
        :class="server.partner ? 'border-2 border-[#FFB95A]' : 'border border-[#3E4850]'"
      >
        <!-- Top Row: Icon + Name + Badges -->
        <div class="flex items-start justify-between gap-2.5">
          <div class="flex items-center gap-3 min-w-0">
            <div
              class="w-11 h-11 rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden border"
              :class="server.partner
                ? 'bg-[#462A00]/40 border-[#FFB95A]/50 text-[#FFB95A]'
                : 'bg-[#252B2F] border-[#3E4850] text-[#81CFFF]'"
            >
              <img
                v-if="getServerStatus(server).favicon"
                :src="getServerStatus(server).favicon"
                :alt="server.name"
                class="w-full h-full object-cover"
              >
              <span v-else class="text-[11px] font-bold tracking-wider uppercase">
                {{ server.name.slice(0, 4) }}
              </span>
            </div>

            <div class="min-w-0 flex flex-col gap-0.5">
              <div class="flex items-center gap-1.5 flex-wrap">
                <h2 class="text-[16px] font-bold text-[#DEE3E8] truncate">
                  {{ server.name }}
                </h2>
                <span
                  v-if="server.partner"
                  class="px-2 py-0.5 rounded-full bg-[#FFB95A] text-[#462A00] text-[10px] font-extrabold inline-flex items-center gap-0.5"
                >
                  <span class="material-symbols-outlined text-[12px]">workspace_premium</span>
                  <span>#1 Partner</span>
                </span>
                <span
                  v-else-if="server.custom"
                  class="px-2 py-0.5 rounded-full bg-[#244D65] text-[#C6E7FF] text-[10px] font-bold"
                >
                  My Server
                </span>
              </div>

              <div class="flex items-center gap-2 text-[12px] font-mono text-[#81CFFF]">
                <span class="truncate">{{ formatAddress(server) }}</span>
                <button
                  type="button"
                  class="text-[#BDC8D1] hover:text-[#29B6F6] inline-flex items-center"
                  aria-label="Copy Server IP"
                  @click="copyIp(server)"
                >
                  <span class="material-symbols-outlined text-[14px]">
                    {{ copiedId === server.id ? 'check' : 'content_copy' }}
                  </span>
                </button>
              </div>
            </div>
          </div>

          <button
            v-if="server.custom"
            type="button"
            class="w-8 h-8 rounded-full bg-[#252B2F] text-[#EF4444] inline-flex items-center justify-center flex-shrink-0"
            aria-label="Remove Server"
            @click="removeCustomServer(server.id)"
          >
            <span class="material-symbols-outlined text-[18px]">delete</span>
          </button>
        </div>

        <!-- Description -->
        <p class="text-[12px] leading-relaxed text-[#BDC8D1] line-clamp-2">
          {{ server.description }}
        </p>

        <!-- Partner Perks Pill -->
        <div
          v-if="server.partnerBenefits"
          class="px-3 py-2 rounded-lg bg-[#FFB95A]/10 border border-[#FFB95A]/30 text-[11px] text-[#FFB95A] flex items-center gap-2"
        >
          <span class="material-symbols-outlined text-[16px] flex-shrink-0">auto_awesome</span>
          <span>Free Frost Title & exclusive visual effect when joining via Frost Launcher</span>
        </div>

        <!-- Bottom Status & Join Row -->
        <div class="flex items-center justify-between gap-2 pt-1 border-t border-[#3E4850]/60">
          <div class="flex items-center gap-3 text-[12px]">
            <span class="inline-flex items-center gap-1.5 font-medium">
              <span
                class="w-2 h-2 rounded-full"
                :class="getServerStatus(server).online
                  ? 'bg-[#34D399]'
                  : (getServerStatus(server).pinging ? 'bg-[#29B6F6] animate-pulse' : 'bg-[#87929B]')"
              />
              <span :class="getServerStatus(server).online ? 'text-[#34D399]' : 'text-[#BDC8D1]'">
                {{ getStatusLabel(server) }}
              </span>
            </span>

            <span
              v-if="getServerStatus(server).online && getServerStatus(server).ping >= 0"
              class="text-[11px] font-mono text-[#81CFFF] tabular-nums"
            >
              {{ getServerStatus(server).ping }}ms
            </span>
          </div>

          <button
            type="button"
            :data-testid="`android-server-join-${server.id}`"
            class="h-10 px-5 rounded-full font-bold text-[13px] inline-flex items-center gap-1.5 transition-opacity active:opacity-90"
            :class="server.partner
              ? 'bg-[#FFB95A] text-[#462A00]'
              : 'bg-[#29B6F6] text-[#002436]'"
            @click="joinServer(server)"
          >
            <span class="material-symbols-outlined text-[17px] material-symbols-outlined-fill">play_arrow</span>
            <span>Join</span>
          </button>
        </div>
      </article>

      <div
        v-if="filteredServers.length === 0"
        class="rounded-xl bg-[#171C20] border border-[#3E4850] p-6 text-center text-[13px] text-[#BDC8D1]"
      >
        No servers matched "{{ searchQuery }}". Tap + in the top bar to add a custom server.
      </div>
    </div>

    <!-- Add Custom Server Dialog -->
    <v-dialog v-model="showAddDialog" max-width="400">
      <div class="rounded-xl bg-[#171C20] border border-[#3E4850] p-4 flex flex-col gap-3.5 text-[#DEE3E8]">
        <div class="flex items-center justify-between">
          <h3 class="text-[17px] font-bold">Add Custom Server</h3>
          <button
            type="button"
            class="w-8 h-8 rounded-full bg-[#252B2F] inline-flex items-center justify-center text-[#BDC8D1]"
            @click="showAddDialog = false"
          >
            <span class="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div class="flex flex-col gap-2.5">
          <label class="flex flex-col gap-1 text-[12px] text-[#BDC8D1]">
            <span>Server Name</span>
            <input
              v-model="newServerName"
              type="text"
              placeholder="My Survival Realm"
              class="h-11 rounded-lg bg-[#252B2F] border border-[#3E4850] px-3 text-[14px] text-[#DEE3E8] focus:outline-none focus:border-[#29B6F6]"
            >
          </label>

          <label class="flex flex-col gap-1 text-[12px] text-[#BDC8D1]">
            <span>Server Address (IP:Port)</span>
            <input
              v-model="newServerAddress"
              type="text"
              placeholder="play.example.net:25565"
              class="h-11 rounded-lg bg-[#252B2F] border border-[#3E4850] px-3 text-[14px] font-mono text-[#DEE3E8] focus:outline-none focus:border-[#29B6F6]"
            >
          </label>
        </div>

        <div v-if="addError" class="text-[12px] text-[#EF4444]">{{ addError }}</div>

        <div class="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            class="h-10 px-4 rounded-full bg-[#252B2F] border border-[#3E4850] text-[13px] font-medium text-[#BDC8D1]"
            @click="showAddDialog = false"
          >
            Cancel
          </button>
          <button
            type="button"
            class="h-10 px-5 rounded-full bg-[#29B6F6] text-[#002436] text-[13px] font-bold"
            @click="saveCustomServer"
          >
            Add Server
          </button>
        </div>
      </div>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useAndroidShellState } from '@/composables/androidShellState'
import { kInstance } from '@/composables/instance'
import { kInstanceLaunch } from '@/composables/instanceLaunch'
import { useNotifier } from '@/composables/notifier'
import { PublicServer, usePublicServers } from '@/composables/publicServers'
import { kUserContext } from '@/composables/user'
import { useUserMenuControl } from '@/composables/userMenu'
import { injection } from '@/util/inject'

const {
  allServers,
  customServers,
  isRefreshingAll,
  pingAllServers,
  addCustomServer,
  removeCustomServer,
  getServerStatus,
} = usePublicServers()

const { instance } = injection(kInstance)
const { launch } = injection(kInstanceLaunch)
const { users } = injection(kUserContext)
const { show: showUserMenu } = useUserMenuControl()
const { notify } = useNotifier()
const { addServerNonce } = useAndroidShellState()

const searchQuery = ref('')
const activeFilter = ref<'all' | 'partner' | 'india' | 'custom'>('all')
const copiedId = ref('')
const showAddDialog = ref(false)
const newServerName = ref('')
const newServerAddress = ref('')
const addError = ref('')

watch(addServerNonce, () => {
  newServerName.value = ''
  newServerAddress.value = ''
  addError.value = ''
  showAddDialog.value = true
})

onMounted(() => {
  void pingAllServers(false)
})

const partnerCount = computed(() => allServers.value.filter(s => s.partner).length)
const indiaCount = computed(() => allServers.value.filter(s => s.isIndian).length)

const filterPills = computed(() => [
  { id: 'all' as const, label: 'All Servers', count: undefined },
  { id: 'partner' as const, label: `Partner (${partnerCount.value})`, count: undefined },
  { id: 'india' as const, label: 'India', count: indiaCount.value },
  { id: 'custom' as const, label: `My Added (${customServers.value.length})`, count: undefined },
])

const onlineCount = computed(() =>
  allServers.value.filter(s => getServerStatus(s).online).length,
)

const totalOnlinePlayers = computed(() =>
  allServers.value.reduce((acc, s) => {
    const count = getServerStatus(s).players?.online ?? -1
    return count > 0 ? acc + count : acc
  }, 0),
)

const filteredServers = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const base = allServers.value.filter((s) => {
    if (activeFilter.value === 'partner' && !s.partner) return false
    if (activeFilter.value === 'india' && !s.isIndian) return false
    if (activeFilter.value === 'custom' && !s.custom) return false
    if (!q) return true
    return (
      s.name.toLowerCase().includes(q) ||
      s.host.toLowerCase().includes(q) ||
      s.description.toLowerCase().includes(q) ||
      s.tags.some(t => t.toLowerCase().includes(q))
    )
  })
  return [...base].sort((a, b) => Number(Boolean(b.partner)) - Number(Boolean(a.partner)))
})

function formatAddress(server: PublicServer): string {
  const port = server.port ?? 25565
  return port === 25565 ? server.host : `${server.host}:${port}`
}

function getStatusLabel(server: PublicServer): string {
  const st = getServerStatus(server)
  if (st.pinging) return 'Pinging...'
  if (!st.online) return 'Offline'
  if (st.players.online >= 0) {
    return `${formatCompactNumber(st.players.online)} playing`
  }
  return 'Online'
}

function formatCompactNumber(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

async function copyIp(server: PublicServer) {
  const addr = formatAddress(server)
  try {
    await navigator.clipboard?.writeText(addr)
    copiedId.value = server.id
    setTimeout(() => {
      if (copiedId.value === server.id) copiedId.value = ''
    }, 1800)
  } catch {
    notify({ level: 'info', title: server.name, body: addr })
  }
}

function saveCustomServer() {
  const raw = newServerAddress.value.trim()
  if (!raw) {
    addError.value = 'Enter a valid server address.'
    return
  }
  const [hostPart, portPart] = raw.split(':')
  const host = hostPart.trim()
  const port = portPart ? Number.parseInt(portPart, 10) || 25565 : 25565
  if (!host) {
    addError.value = 'Enter a valid server hostname or IP.'
    return
  }
  addCustomServer({
    name: newServerName.value.trim() || host,
    host,
    port,
    category: 'survival',
    region: 'Global',
    tags: ['Custom'],
    description: 'Added on Android Launcher',
  })
  showAddDialog.value = false
  activeFilter.value = 'custom'
}

function joinServer(server: PublicServer) {
  if (users.value.length === 0) {
    showUserMenu('login')
    return
  }
  if (!instance.value?.path) {
    notify({
      level: 'warning',
      title: 'No Active Instance',
      body: 'Create or select an instance on Profile first.',
    })
    return
  }
  notify({
    level: 'info',
    title: `Joining ${server.name}`,
    body: formatAddress(server),
  })
  void launch('client', {
    server: {
      host: server.host,
      port: server.port || 25565,
    },
  })
}
</script>
