<template>
  <div data-testid="android-mods-page" class="px-4 pt-3 pb-24 flex flex-col gap-3.5">
    <!-- Mode Banner Switcher: Installed vs Market (Mods / Modpacks / Packs / Shaders) -->
    <div class="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#090F13] border border-[#3E4850]">
      <button
        type="button"
        data-testid="android-mods-view-installed"
        class="h-9 rounded-lg text-[12px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
        :class="modsMode === 'installed'
          ? 'bg-[#244D65] text-[#C6E7FF]'
          : 'text-[#BDC8D1]'"
        @click="modsMode = 'installed'"
      >
        <span class="material-symbols-outlined text-[16px]">inventory_2</span>
        <span>Installed</span>
      </button>
      <button
        type="button"
        data-testid="android-mods-view-market"
        class="h-9 rounded-lg text-[12px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
        :class="modsMode === 'market'
          ? 'bg-[#29B6F6] text-[#002436]'
          : 'text-[#BDC8D1]'"
        @click="modsMode = 'market'"
      >
        <span class="material-symbols-outlined text-[16px]">download</span>
        <span>Market &amp; Modpacks</span>
      </button>
    </div>

    <!-- Search Input -->
    <div class="relative">
      <span class="material-symbols-outlined text-[20px] text-[#BDC8D1] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">search</span>
      <input
        v-model="searchQuery"
        data-testid="android-mods-search"
        type="search"
        :placeholder="modsMode === 'installed' ? 'Search mods, resource packs, shaders, or worlds...' : 'Search Modrinth or CurseForge...'"
        class="w-full h-11 rounded-lg bg-[#171C20] border border-[#3E4850] pl-10 pr-4 text-[14px] text-[#DEE3E8] placeholder-[#87929B] focus:outline-none focus:border-[#29B6F6]"
      >
    </div>

    <!-- INSTALLED VIEW (Matches Stitch mod_manager.png) -->
    <template v-if="modsMode === 'installed'">
      <!-- 2x2 Category Grid Tabs -->
      <div role="tablist" aria-label="Mod Manager Categories" class="grid grid-cols-2 gap-2.5">
        <button
          v-for="tab in installedTabs"
          :key="tab.id"
          type="button"
          role="tab"
          :aria-selected="activeTab === tab.id"
          :data-testid="`android-mods-tab-${tab.id}`"
          class="min-h-12 px-3 py-2.5 rounded-lg font-medium text-[13px] inline-flex items-center justify-between gap-2 transition-colors border"
          :class="activeTab === tab.id
            ? 'bg-[#29B6F6] text-[#002436] border-[#29B6F6] font-bold'
            : 'bg-[#252B2F] text-[#BDC8D1] border-[#3E4850]'"
          @click="activeTab = tab.id"
        >
          <span class="inline-flex items-center gap-1.5 min-w-0">
            <span class="material-symbols-outlined text-[18px]">{{ tab.icon }}</span>
            <span class="truncate">{{ tab.label }}</span>
          </span>
          <span
            class="px-1.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums flex-shrink-0"
            :class="activeTab === tab.id ? 'bg-[#002436]/20 text-[#002436]' : 'bg-[#171C20] text-[#81CFFF]'"
          >
            {{ tab.count }}
          </span>
        </button>
      </div>

      <!-- Active Category Sub-header -->
      <div class="flex items-center justify-between border-b border-[#3E4850] pb-2">
        <h2 class="text-[15px] font-semibold text-[#DEE3E8]">
          {{ activeTabMeta.label }}
        </h2>
        <div class="flex items-center gap-2">
          <span class="text-[12px] font-medium text-[#81CFFF]">{{ activeTabMeta.summary }}</span>
          <button
            v-if="activeTab !== 'worlds'"
            type="button"
            class="px-2.5 py-1 rounded-full bg-[#244D65] text-[#C6E7FF] text-[11px] font-bold inline-flex items-center gap-1"
            @click="jumpToMarket(activeTab)"
          >
            <span class="material-symbols-outlined text-[14px]">add</span>
            <span>Get More</span>
          </button>
        </div>
      </div>

      <!-- Panel 1: User Mods -->
      <div v-if="activeTab === 'mods'" class="flex flex-col gap-3">
        <article
          v-for="mod in filteredMods"
          :key="mod.path"
          class="rounded-lg bg-[#171C20] border border-[#3E4850] p-3.5 flex flex-col gap-2.5"
        >
          <div class="flex items-start justify-between gap-2.5">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-10 h-10 rounded-lg bg-[#252B2F] border border-[#3E4850] flex items-center justify-center flex-shrink-0 overflow-hidden">
                <img v-if="mod.icon" :src="mod.icon" :alt="mod.name" class="w-full h-full object-cover">
                <span v-else class="material-symbols-outlined text-[20px] text-[#81CFFF]">extension</span>
              </div>
              <div class="min-w-0">
                <h3 class="text-[15px] font-semibold text-[#DEE3E8] truncate">{{ mod.name }}</h3>
                <p class="text-[12px] text-[#BDC8D1] truncate">{{ mod.modrinth ? 'Modrinth' : (mod.curseforge ? 'CurseForge' : 'Local File') }}</p>
              </div>
            </div>
            <span class="px-2 py-0.5 rounded-full bg-[#244D65] text-[#C6E7FF] font-mono text-[11px] font-semibold flex-shrink-0">
              {{ mod.version || 'v1.0' }}
            </span>
          </div>

          <p v-if="mod.description" class="text-[12px] text-[#BDC8D1] line-clamp-2 leading-relaxed">
            {{ mod.description }}
          </p>

          <div class="flex items-center justify-between gap-2 pt-1">
            <span
              class="text-[12px] font-semibold"
              :class="mod.enabled ? 'text-[#34D399]' : 'text-[#87929B]'"
            >
              {{ mod.enabled ? 'Enabled' : 'Disabled' }}
            </span>
            <div class="flex items-center gap-2">
              <button
                type="button"
                class="w-9 h-9 rounded-full bg-[#252B2F] border border-[#3E4850] text-[#EF4444] inline-flex items-center justify-center"
                aria-label="Uninstall mod"
                @click="removeMod(mod)"
              >
                <span class="material-symbols-outlined text-[17px]">delete</span>
              </button>
              <button
                type="button"
                class="h-9 px-4 rounded-full text-[12px] font-bold transition-colors"
                :class="mod.enabled
                  ? 'bg-[#29B6F6] text-[#002436]'
                  : 'bg-[#252B2F] border border-[#3E4850] text-[#DEE3E8]'"
                @click="toggleMod(mod)"
              >
                {{ mod.enabled ? 'Enabled' : 'Enable' }}
              </button>
            </div>
          </div>
        </article>

        <div v-if="filteredMods.length === 0" class="rounded-xl bg-[#171C20] border border-[#3E4850] p-6 text-center flex flex-col items-center gap-3">
          <span class="material-symbols-outlined text-[32px] text-[#81CFFF]">deployed_code</span>
          <p class="text-[13px] text-[#BDC8D1]">No mods installed in this instance yet.</p>
          <button
            type="button"
            class="h-10 px-5 rounded-full bg-[#29B6F6] text-[#002436] text-[13px] font-bold"
            @click="jumpToMarket('mods')"
          >
            Browse Mods on Modrinth &amp; CurseForge
          </button>
        </div>
      </div>

      <!-- Panel 2: Resource Packs -->
      <div v-else-if="activeTab === 'packs'" class="flex flex-col gap-3">
        <article
          v-for="pack in filteredPacks"
          :key="pack.id"
          class="rounded-lg bg-[#171C20] border border-[#3E4850] p-3.5 flex flex-col gap-2.5"
        >
          <div class="flex items-start justify-between gap-2.5">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-10 h-10 rounded-lg bg-[#252B2F] border border-[#3E4850] flex items-center justify-center flex-shrink-0 overflow-hidden">
                <img v-if="pack.icon" :src="pack.icon" :alt="pack.name" class="w-full h-full object-cover">
                <span v-else class="material-symbols-outlined text-[20px] text-[#81CFFF]">palette</span>
              </div>
              <div class="min-w-0">
                <h3 class="text-[15px] font-semibold text-[#DEE3E8] truncate">{{ pack.name }}</h3>
                <p class="text-[12px] text-[#BDC8D1] truncate">{{ pack.id }}</p>
              </div>
            </div>
            <span class="px-2 py-0.5 rounded-full bg-[#244D65] text-[#C6E7FF] font-mono text-[11px] font-semibold flex-shrink-0">
              {{ pack.enabled ? 'Active' : 'Saved' }}
            </span>
          </div>

          <p v-if="pack.description" class="text-[12px] text-[#BDC8D1] line-clamp-2">{{ pack.description }}</p>

          <div class="flex items-center justify-between gap-2 pt-1">
            <span class="text-[12px] font-semibold" :class="pack.enabled ? 'text-[#34D399]' : 'text-[#87929B]'">
              {{ pack.enabled ? 'Applied' : 'Available' }}
            </span>
            <div class="flex items-center gap-2">
              <button
                type="button"
                class="w-9 h-9 rounded-full bg-[#252B2F] border border-[#3E4850] text-[#EF4444] inline-flex items-center justify-center"
                aria-label="Uninstall pack"
                @click="removePack(pack)"
              >
                <span class="material-symbols-outlined text-[17px]">delete</span>
              </button>
              <button
                type="button"
                class="h-9 px-4 rounded-full text-[12px] font-bold"
                :class="pack.enabled
                  ? 'bg-[#29B6F6] text-[#002436]'
                  : 'bg-[#252B2F] border border-[#3E4850] text-[#DEE3E8]'"
                @click="togglePack(pack)"
              >
                {{ pack.enabled ? 'Applied' : 'Apply' }}
              </button>
            </div>
          </div>
        </article>

        <div v-if="filteredPacks.length === 0" class="rounded-xl bg-[#171C20] border border-[#3E4850] p-6 text-center flex flex-col items-center gap-3">
          <span class="material-symbols-outlined text-[32px] text-[#81CFFF]">palette</span>
          <p class="text-[13px] text-[#BDC8D1]">No resource packs installed yet.</p>
          <button
            type="button"
            class="h-10 px-5 rounded-full bg-[#29B6F6] text-[#002436] text-[13px] font-bold"
            @click="jumpToMarket('packs')"
          >
            Download Resource Packs
          </button>
        </div>
      </div>

      <!-- Panel 3: Shaders -->
      <div v-else-if="activeTab === 'shaders'" class="flex flex-col gap-3">
        <div
          v-if="!shaderMod"
          class="rounded-lg bg-[#FFB95A]/10 border border-[#FFB95A]/40 p-3 flex items-center justify-between gap-2 text-[12px] text-[#FFB95A]"
        >
          <span>Install Iris or OptiFine to activate shader packs in-game.</span>
          <button
            type="button"
            class="px-3 py-1 rounded-full bg-[#FFB95A] text-[#462A00] text-[11px] font-bold flex-shrink-0"
            @click="quickSearchMod('iris')"
          >
            Get Iris
          </button>
        </div>

        <article
          v-for="shader in filteredShaders"
          :key="shader.fileName"
          class="rounded-lg bg-[#171C20] border border-[#3E4850] p-3.5 flex flex-col gap-2.5"
        >
          <div class="flex items-start justify-between gap-2.5">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-10 h-10 rounded-lg bg-[#252B2F] border border-[#3E4850] flex items-center justify-center flex-shrink-0">
                <span class="material-symbols-outlined text-[20px] text-[#81CFFF]">flare</span>
              </div>
              <div class="min-w-0">
                <h3 class="text-[15px] font-semibold text-[#DEE3E8] truncate">{{ shader.fileName }}</h3>
                <p class="text-[12px] text-[#BDC8D1]">{{ (shader.size / 1024 / 1024).toFixed(1) }} MB</p>
              </div>
            </div>
            <span class="px-2 py-0.5 rounded-full bg-[#244D65] text-[#C6E7FF] font-mono text-[11px] font-semibold">
              {{ shader.fileName === shaderPack ? 'Selected' : 'Ready' }}
            </span>
          </div>

          <div class="flex items-center justify-between gap-2 pt-1">
            <span
              class="text-[12px] font-semibold"
              :class="shader.fileName === shaderPack ? 'text-[#34D399]' : 'text-[#87929B]'"
            >
              {{ shader.fileName === shaderPack ? 'Active Shader' : 'Inactive' }}
            </span>
            <div class="flex items-center gap-2">
              <button
                type="button"
                class="w-9 h-9 rounded-full bg-[#252B2F] border border-[#3E4850] text-[#EF4444] inline-flex items-center justify-center"
                aria-label="Uninstall shader"
                @click="removeShader(shader)"
              >
                <span class="material-symbols-outlined text-[17px]">delete</span>
              </button>
              <button
                type="button"
                class="h-9 px-4 rounded-full text-[12px] font-bold"
                :class="shader.fileName === shaderPack
                  ? 'bg-[#29B6F6] text-[#002436]'
                  : 'bg-[#252B2F] border border-[#3E4850] text-[#DEE3E8]'"
                @click="toggleShader(shader)"
              >
                {{ shader.fileName === shaderPack ? 'Selected' : 'Apply' }}
              </button>
            </div>
          </div>
        </article>

        <div v-if="filteredShaders.length === 0" class="rounded-xl bg-[#171C20] border border-[#3E4850] p-6 text-center flex flex-col items-center gap-3">
          <span class="material-symbols-outlined text-[32px] text-[#81CFFF]">flare</span>
          <p class="text-[13px] text-[#BDC8D1]">No shader packs installed yet.</p>
          <button
            type="button"
            class="h-10 px-5 rounded-full bg-[#29B6F6] text-[#002436] text-[13px] font-bold"
            @click="jumpToMarket('shaders')"
          >
            Download Shaders
          </button>
        </div>
      </div>

      <!-- Panel 4: Worlds -->
      <div v-else class="flex flex-col gap-3">
        <article
          v-for="world in filteredWorlds"
          :key="world.path"
          class="rounded-lg bg-[#171C20] border border-[#3E4850] overflow-hidden flex flex-col"
        >
          <img
            v-if="world.icon"
            :src="world.icon"
            :alt="world.name"
            class="w-full h-32 object-cover bg-[#090F13]"
          >
          <div class="p-3.5 flex flex-col gap-2.5">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <h3 class="text-[16px] font-semibold text-[#DEE3E8] truncate">{{ world.levelName || world.name }}</h3>
                <p class="text-[12px] text-[#BDC8D1]">World Save · {{ world.mode === 1 ? 'Creative' : (world.mode === 0 ? 'Survival' : 'Adventure') }}</p>
              </div>
              <span class="px-2 py-0.5 rounded-full bg-[#244D65] text-[#C6E7FF] font-mono text-[11px] font-semibold">
                {{ runtime.minecraft || 'Java' }}
              </span>
            </div>

            <div class="flex items-center justify-end">
              <button
                type="button"
                class="h-10 px-5 rounded-full bg-[#29B6F6] text-[#002436] text-[13px] font-bold inline-flex items-center gap-1.5"
                @click="playWorld"
              >
                <span class="material-symbols-outlined text-[18px] material-symbols-outlined-fill">play_arrow</span>
                <span>Play World</span>
              </button>
            </div>
          </div>
        </article>

        <div v-if="filteredWorlds.length === 0" class="rounded-xl bg-[#171C20] border border-[#3E4850] p-6 text-center text-[13px] text-[#BDC8D1]">
          No local world saves found in this instance yet.
        </div>
      </div>
    </template>

    <!-- MARKET & MODPACKS DOWNLOAD VIEW (Modrinth + CurseForge) -->
    <template v-else>
      <!-- Market Category Pills -->
      <div class="flex items-center gap-2 overflow-x-auto stitch-no-scrollbar pb-0.5">
        <button
          v-for="k in marketKindPills"
          :key="k.id"
          type="button"
          :data-testid="`android-market-kind-${k.id}`"
          class="h-9 px-3.5 rounded-full text-[12px] font-semibold whitespace-nowrap border inline-flex items-center gap-1.5"
          :class="marketKind === k.id
            ? 'bg-[#29B6F6] text-[#002436] border-[#29B6F6]'
            : 'bg-[#252B2F] text-[#BDC8D1] border-[#3E4850]'"
          @click="marketKind = k.id"
        >
          <span class="material-symbols-outlined text-[16px]">{{ k.icon }}</span>
          <span>{{ k.label }}</span>
        </button>
      </div>

      <!-- Market Source Toggle -->
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-1.5">
          <button
            v-for="src in (['modrinth', 'curseforge'] as const)"
            :key="src"
            type="button"
            class="h-8 px-3 rounded-full text-[11px] font-bold border capitalize"
            :class="marketSource === src
              ? 'bg-[#244D65] text-[#C6E7FF] border-[#29B6F6]'
              : 'bg-[#171C20] text-[#BDC8D1] border-[#3E4850]'"
            @click="marketSource = src"
          >
            {{ src }}
          </button>
        </div>

        <button
          type="button"
          class="h-8 px-3 rounded-full bg-[#252B2F] border border-[#3E4850] text-[11px] font-semibold text-[#81CFFF] inline-flex items-center gap-1"
          :disabled="marketLoading"
          @click="fetchMarketResults"
        >
          <span class="material-symbols-outlined text-[15px]" :class="{ 'animate-spin': marketLoading }">refresh</span>
          <span>Search</span>
        </button>
      </div>

      <div v-if="marketError" class="rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/40 p-3 text-[12px] text-[#FCA5A5]">
        {{ marketError }}
      </div>

      <div v-if="marketLoading && marketItems.length === 0" class="flex flex-col gap-3">
        <div v-for="n in 4" :key="n" class="h-24 rounded-lg bg-[#171C20] border border-[#3E4850] animate-pulse" />
      </div>

      <div v-else class="flex flex-col gap-3">
        <article
          v-for="item in marketItems"
          :key="`${item.source}-${item.id}`"
          class="rounded-lg bg-[#171C20] border border-[#3E4850] p-3.5 flex flex-col gap-2.5"
        >
          <div class="flex items-start justify-between gap-2.5">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-11 h-11 rounded-lg bg-[#252B2F] border border-[#3E4850] flex items-center justify-center flex-shrink-0 overflow-hidden">
                <img v-if="item.icon" :src="item.icon" :alt="item.title" class="w-full h-full object-cover">
                <span v-else class="material-symbols-outlined text-[20px] text-[#81CFFF]">deployed_code</span>
              </div>
              <div class="min-w-0">
                <h3 class="text-[15px] font-semibold text-[#DEE3E8] truncate">{{ item.title }}</h3>
                <p class="text-[12px] text-[#BDC8D1] truncate">{{ item.author }} · {{ formatDownloads(item.downloads) }} downloads</p>
              </div>
            </div>
            <span class="px-2 py-0.5 rounded-full bg-[#244D65] text-[#C6E7FF] text-[10px] font-bold uppercase flex-shrink-0">
              {{ item.source }}
            </span>
          </div>

          <p class="text-[12px] text-[#BDC8D1] line-clamp-2 leading-relaxed">
            {{ item.description }}
          </p>

          <div class="flex items-center justify-between gap-2 pt-1">
            <span class="text-[11px] text-[#81CFFF] font-mono">
              {{ runtime.minecraft || 'Latest' }} · {{ marketKind }}
            </span>
            <button
              type="button"
              :data-testid="`android-market-install-${item.id}`"
              :disabled="installingId === item.id"
              class="h-9 px-4 rounded-full bg-[#29B6F6] text-[#002436] text-[12px] font-bold inline-flex items-center gap-1.5 disabled:opacity-55"
              @click="installMarketItem(item)"
            >
              <span class="material-symbols-outlined text-[16px]">
                {{ installingId === item.id ? 'hourglass_top' : 'download' }}
              </span>
              <span>{{ installingId === item.id ? 'Installing...' : 'Install' }}</span>
            </button>
          </div>
        </article>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useDebounceFn } from '@vueuse/core'
import { useService } from '@/composables'
import { AndroidMarketKind, requestAndroidLoginPrompt, useAndroidShellState } from '@/composables/androidShellState'
import { CurseforgeBuiltinClassId } from '@/composables/curseforge'
import { kInstance } from '@/composables/instance'
import { kInstanceLaunch } from '@/composables/instanceLaunch'
import { kUserContext } from '@/composables/user'
import { kInstanceModsContext } from '@/composables/instanceMods'
import { useMarketInstall } from '@/composables/marketInstall'
import { useModpackInstaller } from '@/composables/modpackInstaller'
import { InstanceResourcePack, kInstanceResourcePacks } from '@/composables/instanceResourcePack'
import { kInstanceSave } from '@/composables/instanceSave'
import { InstanceShaderFile, kInstanceShaderPacks } from '@/composables/instanceShaderPack'
import { useNotifier } from '@/composables/notifier'
import { clientCurseforgeV1, clientModrinthV2 } from '@/util/clients'
import { injection } from '@/util/inject'
import { ModFile } from '@/util/mod'
import {
  InstanceModsServiceKey,
  InstanceResourcePacksServiceKey,
  InstanceShaderPacksServiceKey,
  MarketType,
} from '@xmcl/runtime-api'

type InstalledTab = 'mods' | 'packs' | 'shaders' | 'worlds'

interface MarketResultItem {
  id: string
  source: 'modrinth' | 'curseforge'
  title: string
  author: string
  description: string
  icon: string
  downloads: number
}

const router = useRouter()
const { path, runtime } = injection(kInstance)
const { launch } = injection(kInstanceLaunch)
const { users } = injection(kUserContext)
const { mods, enable: enableMods, disable: disableMods, revalidate: revalidateMods } = injection(kInstanceModsContext)
const { enabled: enabledPacks, disabled: disabledPacks, enable: enablePacks, disable: disablePacks, revalidate: revalidatePacks } = injection(kInstanceResourcePacks)
const { shaderPack, shaderPacks, shaderMod, revalidate: revalidateShaders } = injection(kInstanceShaderPacks)
const { saves } = injection(kInstanceSave)
const { modsMode, marketKind, openModsMarket } = useAndroidShellState()

const { uninstall: uninstallModFiles, resolveFromMarket: resolveModMarket } = useService(InstanceModsServiceKey)
const { uninstall: uninstallPackFiles, resolveFromMarket: resolvePackMarket } = useService(InstanceResourcePacksServiceKey)
const { uninstall: uninstallShaderFiles, resolveFromMarket: resolveShaderMarket } = useService(InstanceShaderPacksServiceKey)
const installMarketFiles = useMarketInstall()
const installModpack = useModpackInstaller()
const { notify } = useNotifier()

const searchQuery = ref('')
const activeTab = ref<InstalledTab>('mods')
const marketSource = ref<'modrinth' | 'curseforge'>('modrinth')
const marketItems = ref<MarketResultItem[]>([])
const marketLoading = ref(false)
const marketError = ref('')
const installingId = ref('')

// Map active route path (/resourcepacks, /shaderpacks, /save, /store) automatically
watch(
  () => router.currentRoute.value.path,
  (p) => {
    if (p === '/resourcepacks') {
      modsMode.value = 'installed'
      activeTab.value = 'packs'
    } else if (p === '/shaderpacks') {
      modsMode.value = 'installed'
      activeTab.value = 'shaders'
    } else if (p === '/save') {
      modsMode.value = 'installed'
      activeTab.value = 'worlds'
    } else if (p === '/store') {
      modsMode.value = 'market'
      marketKind.value = 'modpack'
    }
  },
  { immediate: true },
)

const allPacks = computed<InstanceResourcePack[]>(() => [...enabledPacks.value, ...disabledPacks.value])

const installedTabs = computed(() => [
  { id: 'mods' as const, label: 'User Mods', icon: 'extension', count: mods.value.length },
  { id: 'packs' as const, label: 'Resource Packs', icon: 'palette', count: allPacks.value.length },
  { id: 'shaders' as const, label: 'Shaders', icon: 'flare', count: shaderPacks.value.length },
  { id: 'worlds' as const, label: 'Worlds', icon: 'public', count: saves.value.length },
])

const activeTabMeta = computed(() => {
  switch (activeTab.value) {
    case 'packs':
      return { label: 'Resource Packs', summary: `${allPacks.value.length} packs` }
    case 'shaders':
      return { label: 'Shader Packs', summary: `${shaderPacks.value.length} shaders` }
    case 'worlds':
      return { label: 'Worlds', summary: `${saves.value.length} saves` }
    default:
      return { label: 'User Mods', summary: `${mods.value.length} installed` }
  }
})

const filteredMods = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return mods.value
  return mods.value.filter(m =>
    m.name.toLowerCase().includes(q) || (m.description || '').toLowerCase().includes(q),
  )
})

const filteredPacks = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return allPacks.value
  return allPacks.value.filter(p =>
    p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q),
  )
})

const filteredShaders = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return shaderPacks.value
  return shaderPacks.value.filter(s => s.fileName.toLowerCase().includes(q))
})

const filteredWorlds = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return saves.value
  return saves.value.filter(w =>
    (w.levelName || w.name).toLowerCase().includes(q),
  )
})

const marketKindPills: Array<{ id: AndroidMarketKind; label: string; icon: string }> = [
  { id: 'mod', label: 'Mods', icon: 'extension' },
  { id: 'modpack', label: 'Modpacks', icon: 'deployed_code' },
  { id: 'resourcepack', label: 'Resource Packs', icon: 'palette' },
  { id: 'shader', label: 'Shaders', icon: 'flare' },
]

function toggleMod(mod: ModFile) {
  if (mod.enabled) {
    void disableMods({ path: path.value, files: [mod.path] })
  } else {
    void enableMods({ path: path.value, files: [mod.path] })
  }
}

async function removeMod(mod: ModFile) {
  await uninstallModFiles({ path: path.value, files: [mod.path] })
  await revalidateMods()
}

function togglePack(pack: InstanceResourcePack) {
  if (pack.enabled) {
    void disablePacks([pack])
  } else {
    void enablePacks([pack])
  }
}

async function removePack(pack: InstanceResourcePack) {
  await uninstallPackFiles({ path: path.value, files: [pack.path] })
  await revalidatePacks()
}

function toggleShader(shader: InstanceShaderFile) {
  shaderPack.value = shader.fileName === shaderPack.value ? '' : shader.fileName
}

async function removeShader(shader: InstanceShaderFile) {
  await uninstallShaderFiles({ path: path.value, files: [shader.path] })
  await revalidateShaders()
}

async function playWorld() {
  if (users.value.length === 0) {
    const signedIn = await requestAndroidLoginPrompt()
    if (!signedIn || users.value.length === 0) return
  }
  void launch('client')
}

function jumpToMarket(tab: InstalledTab) {
  if (tab === 'packs') openModsMarket('resourcepack')
  else if (tab === 'shaders') openModsMarket('shader')
  else openModsMarket('mod')
}

function quickSearchMod(q: string) {
  searchQuery.value = q
  openModsMarket('mod')
}

function formatDownloads(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

function resolveCurseforgeClassId(kind: AndroidMarketKind): number {
  switch (kind) {
    case 'modpack':
      return CurseforgeBuiltinClassId.modpack
    case 'resourcepack':
      return CurseforgeBuiltinClassId.resourcePack
    case 'shader':
      return CurseforgeBuiltinClassId.shaderPack
    default:
      return CurseforgeBuiltinClassId.mod
  }
}

async function fetchMarketResults() {
  marketLoading.value = true
  marketError.value = ''
  try {
    const q = searchQuery.value.trim()
    if (marketSource.value === 'modrinth') {
      const facets: string[][] = [[`project_type:${marketKind.value}`]]
      if (runtime.value.minecraft && marketKind.value !== 'modpack') {
        facets.push([`versions:${runtime.value.minecraft}`])
      }
      const res = await clientModrinthV2.searchProjects({
        query: q,
        limit: 20,
        offset: 0,
        index: q ? 'relevance' : 'downloads',
        facets: JSON.stringify(facets),
      })
      marketItems.value = (res.hits || []).map(hit => ({
        id: hit.project_id,
        source: 'modrinth',
        title: hit.title,
        author: hit.author,
        description: hit.description,
        icon: hit.icon_url || '',
        downloads: hit.downloads,
      }))
    } else {
      const res = await clientCurseforgeV1.searchMods({
        classId: resolveCurseforgeClassId(marketKind.value),
        searchFilter: q || undefined,
        gameVersion: runtime.value.minecraft || undefined,
        pageSize: 20,
        index: 0,
      })
      marketItems.value = (res.data || []).map(item => ({
        id: String(item.id),
        source: 'curseforge',
        title: item.name,
        author: item.authors?.[0]?.name || 'CurseForge',
        description: item.summary,
        icon: item.logo?.url || '',
        downloads: item.downloadCount,
      }))
    }
  } catch (err) {
    marketError.value = err instanceof Error ? err.message : 'Failed to load market results.'
  } finally {
    marketLoading.value = false
  }
}

const debouncedFetchMarket = useDebounceFn(() => {
  if (modsMode.value === 'market') {
    void fetchMarketResults()
  }
}, 320)

watch([modsMode, marketKind, marketSource], ([mode]) => {
  if (mode === 'market') {
    void fetchMarketResults()
  }
})

watch(searchQuery, () => {
  if (modsMode.value === 'market') {
    void debouncedFetchMarket()
  }
})

async function installMarketItem(item: MarketResultItem) {
  if (installingId.value) return
  installingId.value = item.id
  try {
    const mc = runtime.value.minecraft || undefined
    if (item.source === 'modrinth') {
      const loaderList = marketKind.value === 'mod'
        ? (runtime.value.fabricLoader
            ? ['fabric']
            : runtime.value.neoForged
              ? ['neoforge']
              : runtime.value.forge
                ? ['forge']
                : runtime.value.quiltLoader
                  ? ['quilt']
                  : undefined)
        : undefined
      let versions = await clientModrinthV2.getProjectVersions(item.id, {
        gameVersions: mc ? [mc] : undefined,
        loaders: loaderList,
      })
      if (!versions.length) {
        versions = await clientModrinthV2.getProjectVersions(item.id, {})
      }
      const latest = versions[0]
      if (!latest) throw new Error('No compatible version found.')

      if (marketKind.value === 'modpack') {
        await installModpack({
          market: MarketType.Modrinth,
          projectId: item.id,
          versionId: latest.id,
          icon: item.icon,
        })
      } else {
        const resolveFn = marketKind.value === 'resourcepack'
          ? resolvePackMarket
          : marketKind.value === 'shader'
            ? resolveShaderMarket
            : resolveModMarket
        const files = await resolveFn({
          market: MarketType.Modrinth,
          version: { versionId: latest.id, icon: item.icon },
          instancePath: path.value,
        })
        await installMarketFiles(path.value, [], files)
        if (marketKind.value === 'resourcepack') await revalidatePacks()
        else if (marketKind.value === 'shader') await revalidateShaders()
        else await revalidateMods()
      }
    } else {
      const modId = Number.parseInt(item.id, 10)
      let filesRes = await clientCurseforgeV1.getModFiles({
        modId,
        gameVersion: mc,
      })
      if (!filesRes.data.length) {
        filesRes = await clientCurseforgeV1.getModFiles({ modId })
      }
      const latestFile = filesRes.data[0]
      if (!latestFile) throw new Error('No compatible CurseForge file found.')

      if (marketKind.value === 'modpack') {
        await installModpack({
          market: MarketType.CurseForge,
          modId,
          fileId: latestFile.id,
          icon: item.icon,
        })
      } else {
        const resolveFn = marketKind.value === 'resourcepack'
          ? resolvePackMarket
          : marketKind.value === 'shader'
            ? resolveShaderMarket
            : resolveModMarket
        const files = await resolveFn({
          market: MarketType.CurseForge,
          file: { fileId: latestFile.id, icon: item.icon },
          instancePath: path.value,
        })
        await installMarketFiles(path.value, [], files)
        if (marketKind.value === 'resourcepack') await revalidatePacks()
        else if (marketKind.value === 'shader') await revalidateShaders()
        else await revalidateMods()
      }
    }

    notify({
      level: 'success',
      title: `Installed ${item.title}`,
      body: marketKind.value === 'modpack' ? 'Modpack instance ready.' : 'Added to active instance.',
    })
  } catch (err) {
    notify({
      level: 'error',
      title: `Failed to install ${item.title}`,
      body: err instanceof Error ? err.message : String(err),
    })
  } finally {
    installingId.value = ''
  }
}
</script>
