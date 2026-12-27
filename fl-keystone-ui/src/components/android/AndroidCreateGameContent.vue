<template>
  <div
    data-testid="android-create-game-sheet"
    class="rounded-2xl bg-[#171C20] border border-[#3E4850] overflow-hidden flex flex-col max-h-[86vh] w-full text-[#DEE3E8] shadow-2xl"
  >
    <!-- Sticky Header -->
    <div class="px-4 py-3.5 bg-[#090F13] border-b border-[#3E4850] flex items-center justify-between gap-2">
      <div class="flex items-center gap-2.5 min-w-0">
        <button
          v-if="isManual && modeChoice"
          type="button"
          data-testid="android-create-back"
          :disabled="loading"
          class="w-8 h-8 rounded-lg bg-[#252B2F] border border-[#3E4850] text-[#BDC8D1] inline-flex items-center justify-center flex-shrink-0 disabled:opacity-50"
          aria-label="Back"
          @click="backToModeChooser"
        >
          <span class="material-symbols-outlined text-[18px]">arrow_back</span>
        </button>
        <div
          v-else
          class="w-8 h-8 rounded-lg bg-[#244D65] text-[#81CFFF] inline-flex items-center justify-center flex-shrink-0"
        >
          <span class="material-symbols-outlined text-[19px]">add</span>
        </div>
        <div class="min-w-0">
          <h2 class="text-[16px] font-bold text-[#DEE3E8] truncate">
            {{
              !isManual
                ? 'Import Modpack'
                : modeChoice === 'frost-client'
                  ? 'Frost Launcher Client'
                  : modeChoice === 'official'
                    ? 'Official Minecraft'
                    : 'Create Game'
            }}
          </h2>
          <p class="text-[11px] text-[#87929B] truncate">
            {{
              !isManual
                ? 'Review imported modpack details'
                : modeChoice === 'frost-client'
                  ? 'Fabric Always • Optimization & Client Included'
                  : modeChoice === 'official'
                    ? 'Original Minecraft vanilla feel'
                    : 'Choose Frost Launcher Client or Official Minecraft'
            }}
          </p>
        </div>
      </div>

      <button
        type="button"
        data-testid="android-create-game-close"
        :disabled="loading"
        class="w-8 h-8 rounded-full bg-[#252B2F] inline-flex items-center justify-center text-[#BDC8D1] disabled:opacity-50"
        aria-label="Close"
        @click="$emit('quit')"
      >
        <span class="material-symbols-outlined text-[18px]">close</span>
      </button>
    </div>

    <!-- Step 1: Dual Mode Chooser -->
    <div
      v-if="isManual && !modeChoice"
      data-testid="android-create-chooser"
      class="p-4 flex-1 overflow-y-auto stitch-no-scrollbar flex flex-col gap-3"
    >
      <button
        type="button"
        data-testid="android-create-choice-frost"
        class="w-full text-left rounded-xl p-4 bg-[#0D2230] border border-[#29B6F6]/60 flex flex-col gap-2.5 active:scale-[0.99] transition-transform"
        @click="selectMode('frost-client')"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="material-symbols-outlined text-[20px] text-[#29B6F6]">ac_unit</span>
            <span class="text-[14px] font-bold text-[#DEE3E8]">Continue with Frost Launcher Client</span>
          </div>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#29B6F6]/20 text-[#81CFFF]">
            Fabric Always
          </span>
        </div>
        <p class="text-[12px] text-[#BDC8D1] leading-snug">
          Dedicated Frost Client setup on Fabric with supported versions, custom name, and FPS optimization included.
        </p>
        <div class="flex flex-wrap gap-1">
          <span
            v-for="ver in FROST_CLIENT_SUPPORTED_VERSIONS"
            :key="ver"
            class="px-1.5 py-0.5 rounded bg-[#171C20] border border-[#29B6F6]/30 text-[10px] font-mono text-[#81CFFF]"
          >
            {{ ver }}
          </span>
        </div>
      </button>

      <button
        type="button"
        data-testid="android-create-choice-vanilla"
        class="w-full text-left rounded-xl p-4 bg-[#252B2F]/80 border border-[#3E4850] flex flex-col gap-2 active:scale-[0.99] transition-transform"
        @click="selectMode('official')"
      >
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="material-symbols-outlined text-[20px] text-[#34D399]">deployed_code</span>
            <span class="text-[14px] font-bold text-[#DEE3E8]">Continue with Official Minecraft</span>
          </div>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#34D399]/15 text-[#34D399]">
            Vanilla Feel
          </span>
        </div>
        <p class="text-[12px] text-[#BDC8D1] leading-snug">
          Original Minecraft vanilla feel with all standard release and snapshot versions plus optional modloaders.
        </p>
      </button>

      <div class="flex items-center justify-between gap-2 pt-2 border-t border-[#3E4850]/70">
        <span class="text-[11px] text-[#87929B]">Have a modpack?</span>
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="h-8 px-2.5 rounded-full bg-[#252B2F] border border-[#3E4850] text-[11px] font-semibold text-[#C6E7FF] inline-flex items-center gap-1"
            @click="$emit('import-file')"
          >
            <span class="material-symbols-outlined text-[14px]">folder_zip</span>
            <span>.mrpack / .zip</span>
          </button>
          <button
            type="button"
            class="h-8 px-2.5 rounded-full bg-[#252B2F] border border-[#3E4850] text-[11px] font-semibold text-[#C6E7FF] inline-flex items-center gap-1"
            @click="$emit('import-url')"
          >
            <span class="material-symbols-outlined text-[14px]">link</span>
            <span>URL</span>
          </button>
        </div>
      </div>
    </div>

    <!-- Step 2: Scrollable Form Body -->
    <div v-else class="p-4 flex-1 overflow-y-auto stitch-no-scrollbar flex flex-col gap-4">
      <!-- Game / Instance Name -->
      <label class="flex flex-col gap-1.5">
        <span class="text-[12px] font-semibold text-[#BDC8D1]">Game / Profile Name</span>
        <input
          v-model="data.name"
          data-testid="android-create-name-input"
          type="text"
          :disabled="loading"
          :placeholder="placeHolderName || `Minecraft ${data.runtime.minecraft || '1.21.4'}`"
          class="w-full h-11 rounded-lg bg-[#252B2F] border border-[#3E4850] px-3.5 text-[14px] text-[#DEE3E8] placeholder-[#87929B] focus:outline-none focus:border-[#29B6F6]"
        >
      </label>

      <!-- Frost Client Mode: Curated Versions & Always Fabric -->
      <div v-if="isManual && modeChoice === 'frost-client'" class="flex flex-col gap-2.5">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[12px] font-semibold text-[#BDC8D1]">Frost Client Version</span>
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#29B6F6]/20 text-[#81CFFF]">
            {{ data.runtime.minecraft === '1.8.9' ? 'Ornithe Fabric' : `Fabric ${data.runtime.fabricLoader || '0.20.1'} (Always)` }}
          </span>
        </div>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="ver in FROST_CLIENT_SUPPORTED_VERSIONS"
            :key="ver"
            type="button"
            :disabled="loading"
            :data-testid="`android-frost-ver-${ver}`"
            class="h-9 px-3 rounded-lg text-[12px] font-mono font-bold border transition-colors disabled:opacity-50"
            :class="data.runtime.minecraft === ver
              ? 'bg-[#29B6F6] border-[#29B6F6] text-[#002436]'
              : 'bg-[#252B2F] border-[#3E4850] text-[#81CFFF]'"
            @click="selectFrostVersion(ver)"
          >
            {{ ver }}
          </button>
        </div>
        <div class="px-3 py-2 rounded-lg bg-[#0D2230] border border-[#29B6F6]/30 text-[11px] text-[#C6E7FF]">
          Pre-bundled with Frost Launcher Client (Fabric) and mobile FPS optimization defaults.
        </div>
      </div>

      <!-- Official Minecraft Mode: Full Versions & Standard Loaders -->
      <template v-else>
      <!-- Minecraft Version Selection -->
      <div class="flex flex-col gap-2">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[12px] font-semibold text-[#BDC8D1]">Minecraft Version</span>
          <div class="flex items-center gap-1">
            <button
              v-for="mode in (['release', 'all'] as const)"
              :key="mode"
              type="button"
              class="h-6 px-2.5 rounded-full text-[11px] font-semibold border transition-colors"
              :class="versionFilterMode === mode
                ? 'bg-[#244D65] border-[#29B6F6] text-[#C6E7FF]'
                : 'bg-[#252B2F] border-[#3E4850] text-[#87929B]'"
              @click="versionFilterMode = mode"
            >
              {{ mode === 'release' ? 'Releases' : 'All' }}
            </button>
          </div>
        </div>

        <!-- Quick Popular Picks -->
        <div class="flex items-center gap-1.5 overflow-x-auto stitch-no-scrollbar pb-0.5">
          <button
            v-for="verId in popularVersions"
            :key="verId"
            type="button"
            :disabled="loading"
            class="h-7 px-2.5 rounded-full text-[11px] font-mono font-semibold whitespace-nowrap border transition-colors disabled:opacity-50"
            :class="data.runtime.minecraft === verId
              ? 'bg-[#29B6F6] border-[#29B6F6] text-[#002436]'
              : 'bg-[#252B2F] border-[#3E4850] text-[#81CFFF]'"
            @click="selectMinecraftVersion(verId)"
          >
            {{ verId }}
          </button>
        </div>

        <!-- Version Search + Select Dropdown -->
        <div class="grid grid-cols-1 gap-2">
          <div class="relative">
            <span class="material-symbols-outlined text-[18px] text-[#87929B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">search</span>
            <input
              v-model="versionSearch"
              type="search"
              placeholder="Filter version (e.g. 1.21.4, 1.20.1, 24w...)"
              class="w-full h-10 rounded-lg bg-[#252B2F] border border-[#3E4850] pl-9 pr-3 text-[13px] text-[#DEE3E8] placeholder-[#87929B] focus:outline-none focus:border-[#29B6F6]"
            >
          </div>

          <div
            data-testid="android-create-mc-list"
            class="max-h-36 overflow-y-auto stitch-no-scrollbar rounded-lg border border-[#3E4850] bg-[#090F13] divide-y divide-[#3E4850]/50"
          >
            <button
              v-for="ver in visibleMinecraftVersions"
              :key="ver.id"
              type="button"
              :disabled="loading"
              :data-testid="`android-mc-ver-${ver.id}`"
              class="w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors"
              :class="data.runtime.minecraft === ver.id
                ? 'bg-[#244D65]/65 text-[#DEE3E8]'
                : 'bg-transparent text-[#BDC8D1] active:bg-[#252B2F]'"
              @click="selectMinecraftVersion(ver.id)"
            >
              <div class="flex items-center gap-2 min-w-0">
                <span class="font-mono text-[13px] font-bold text-[#DEE3E8]">{{ ver.id }}</span>
                <span
                  class="px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase"
                  :class="ver.type === 'release'
                    ? 'bg-[#34D399]/15 text-[#34D399]'
                    : 'bg-[#FFB95A]/15 text-[#FFB95A]'"
                >
                  {{ ver.type }}
                </span>
              </div>
              <span v-if="data.runtime.minecraft === ver.id" class="material-symbols-outlined text-[18px] text-[#29B6F6]">
                check_circle
              </span>
            </button>

            <div v-if="mcLoading && visibleMinecraftVersions.length === 0" class="p-3 text-center text-[12px] text-[#87929B]">
              Loading Minecraft versions...
            </div>
            <div v-else-if="visibleMinecraftVersions.length === 0" class="p-3 text-center text-[12px] text-[#87929B]">
              No matching Minecraft versions.
            </div>
          </div>
        </div>
      </div>

      <!-- Modloader Selection -->
      <div class="flex flex-col gap-2">
        <span class="text-[12px] font-semibold text-[#BDC8D1]">Modloader</span>
        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="loader in loaderChoices"
            :key="loader.id"
            type="button"
            :disabled="loading"
            :data-testid="`android-loader-chip-${loader.id}`"
            class="h-10 px-2.5 rounded-lg text-[12px] font-bold border inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
            :class="selectedLoader === loader.id
              ? 'bg-[#29B6F6] border-[#29B6F6] text-[#002436]'
              : 'bg-[#252B2F] border-[#3E4850] text-[#BDC8D1]'"
            @click="selectLoader(loader.id)"
          >
            <span>{{ loader.label }}</span>
          </button>
        </div>

        <!-- Loader Version Picker -->
        <div v-if="selectedLoader !== 'vanilla'" class="flex flex-col gap-1">
          <div class="flex items-center justify-between text-[11px] text-[#87929B]">
            <span>{{ selectedLoaderLabel }} Build Version</span>
            <span v-if="activeLoaderLoading" class="text-[#81CFFF]">Fetching...</span>
          </div>

          <select
            v-if="activeLoaderOptions.length > 0"
            v-model="activeLoaderVersion"
            :disabled="loading"
            data-testid="android-loader-version-select"
            class="w-full h-10 rounded-lg bg-[#252B2F] border border-[#3E4850] px-3 text-[13px] font-mono text-[#DEE3E8] focus:outline-none focus:border-[#29B6F6]"
          >
            <option
              v-for="opt in activeLoaderOptions"
              :key="opt"
              :value="opt"
              class="bg-[#171C20] text-[#DEE3E8]"
            >
              {{ opt }}
            </option>
          </select>

          <div
            v-else-if="!activeLoaderLoading"
            class="px-3 py-2 rounded-lg bg-[#FFB95A]/10 border border-[#FFB95A]/30 text-[11px] text-[#FFB95A]"
          >
            No {{ selectedLoaderLabel }} build found for Minecraft {{ data.runtime.minecraft }}.
          </div>
        </div>
      </div>
      </template>

      <!-- Memory Presets -->
      <div class="flex flex-col gap-1.5">
        <span class="text-[12px] font-semibold text-[#BDC8D1]">RAM Allocation</span>
        <div class="grid grid-cols-4 gap-1.5">
          <button
            v-for="preset in memoryPresets"
            :key="preset.label"
            type="button"
            :disabled="loading"
            class="h-9 rounded-lg text-[11px] font-mono font-bold border transition-colors disabled:opacity-50"
            :class="selectedMemoryMb === preset.value
              ? 'bg-[#244D65] border-[#29B6F6] text-[#C6E7FF]'
              : 'bg-[#252B2F] border-[#3E4850] text-[#BDC8D1]'"
            @click="applyMemoryPreset(preset.value)"
          >
            {{ preset.label }}
          </button>
        </div>
      </div>

      <!-- Optional Modpack Import Shortcuts -->
      <div class="flex items-center justify-between gap-2 pt-1 border-t border-[#3E4850]/70">
        <span class="text-[11px] text-[#87929B]">Have a modpack?</span>
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="h-8 px-2.5 rounded-full bg-[#252B2F] border border-[#3E4850] text-[11px] font-semibold text-[#C6E7FF] inline-flex items-center gap-1"
            @click="$emit('import-file')"
          >
            <span class="material-symbols-outlined text-[14px]">folder_zip</span>
            <span>.mrpack / .zip</span>
          </button>
          <button
            type="button"
            class="h-8 px-2.5 rounded-full bg-[#252B2F] border border-[#3E4850] text-[11px] font-semibold text-[#C6E7FF] inline-flex items-center gap-1"
            @click="$emit('import-url')"
          >
            <span class="material-symbols-outlined text-[14px]">link</span>
            <span>URL</span>
          </button>
        </div>
      </div>

      <div
        v-if="loading"
        data-testid="android-create-install-progress"
        class="px-3.5 py-3 rounded-xl bg-[#090F13] border border-[#29B6F6]/45 flex flex-col gap-2"
      >
        <div class="flex items-center justify-between gap-2 text-[12px]">
          <span class="font-semibold text-[#C6E7FF] truncate">{{ installStatusText }}</span>
          <span class="font-mono font-bold text-[#29B6F6] tabular-nums flex-shrink-0">{{ installProgress }}%</span>
        </div>
        <div class="w-full h-2 rounded-full bg-[#252B2F] overflow-hidden">
          <div
            class="h-full bg-[#29B6F6] transition-all duration-300"
            :style="{ width: `${Math.max(5, Math.min(100, installProgress))}%` }"
          />
        </div>
        <div class="text-[11px] text-[#87929B]">
          Installing version files, libraries, and lowest graphics defaults...
        </div>
      </div>

      <div
        v-if="errorText"
        class="px-3 py-2 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/40 text-[12px] text-[#FCA5A5]"
      >
        {{ errorText }}
      </div>
    </div>

    <!-- Sticky Action Footer -->
    <div class="px-4 py-3 bg-[#090F13] border-t border-[#3E4850] flex items-center gap-2.5">
      <button
        type="button"
        :disabled="loading"
        class="h-11 px-4 rounded-full bg-[#252B2F] border border-[#3E4850] text-[13px] font-semibold text-[#BDC8D1] disabled:opacity-50"
        @click="$emit('quit')"
      >
        Cancel
      </button>
      <button
        v-if="!isManual || modeChoice"
        type="button"
        data-testid="android-create-submit-btn"
        :disabled="loading || !data.runtime.minecraft"
        class="flex-1 h-11 px-5 rounded-full bg-[#29B6F6] text-[#002436] text-[14px] font-bold inline-flex items-center justify-center gap-1.5 shadow-md disabled:opacity-50 active:opacity-90"
        @click="$emit('create')"
      >
        <span class="material-symbols-outlined text-[19px]">
          {{ loading ? 'hourglass_top' : 'download' }}
        </span>
        <span>{{ loading ? 'Installing...' : 'Create & Download' }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useService } from '@/composables'
import { FROST_CLIENT_SUPPORTED_VERSIONS } from '@/composables/frostClientBundle'
import { kInstanceCreation } from '@/composables/instanceCreation'
import {
  useFabricVersions,
  useForgeVersions,
  useMinecraftVersions,
  useNeoForgedVersions,
  useQuiltVersions,
} from '@/composables/version'
import { injection } from '@/util/inject'
import { VersionInstallServiceKey } from '@xmcl/runtime-api'

type LoaderKind = 'vanilla' | 'fabric' | 'neoforge' | 'forge' | 'quilt'

const props = defineProps<{
  loading: boolean
  errorText?: string
}>()

defineEmits<{
  (e: 'create'): void
  (e: 'quit'): void
  (e: 'import-file'): void
  (e: 'import-url'): void
}>()

const {
  data,
  placeHolderName,
  isManual,
  setUseFrostClient,
  selectFrostClientVersion,
} = injection(kInstanceCreation)
const modeChoice = ref<'frost-client' | 'official' | undefined>(isManual.value ? undefined : 'official')

watch(isManual, (manual) => {
  if (!manual) {
    modeChoice.value = 'official'
  }
})
const versionInstallService = useService(VersionInstallServiceKey) as unknown as {
  on?: (event: string, listener: (payload: any) => void) => unknown
  removeListener?: (event: string, listener: (payload: any) => void) => unknown
}

const versionFilterMode = ref<'release' | 'all'>('release')
const versionSearch = ref('')
const selectedMemoryMb = ref(0)
const installStatusText = ref('Preparing version installation...')
const installProgress = ref(5)

const onInstallProgress = (payload: any) => {
  if (payload?.message) installStatusText.value = String(payload.message)
  if (typeof payload?.progress === 'number') installProgress.value = payload.progress
}
versionInstallService.on?.('install-progress', onInstallProgress)
onBeforeUnmount(() => {
  versionInstallService.removeListener?.('install-progress', onInstallProgress)
})

watch(() => props.loading, (active) => {
  if (active) {
    installStatusText.value = `Installing ${data.runtime.minecraft || 'Minecraft'}...`
    installProgress.value = 5
  }
})

const basePopularVersions = ['1.21.4', '1.21.1', '1.20.4', '1.20.1', '1.19.4', '1.16.5', '1.12.2']

const loaderChoices: Array<{ id: LoaderKind; label: string }> = [
  { id: 'vanilla', label: 'Vanilla' },
  { id: 'fabric', label: 'Fabric' },
  { id: 'neoforge', label: 'NeoForge' },
  { id: 'forge', label: 'Forge' },
  { id: 'quilt', label: 'Quilt' },
]

const memoryPresets = [
  { label: 'Auto', value: 0 },
  { label: '2 GB', value: 2048 },
  { label: '3 GB', value: 3072 },
  { label: '4 GB', value: 4096 },
]

const mcRef = computed(() => data.runtime.minecraft || '1.21.4')
const { versions: allMcVersions, release: latestRelease, isValidating: mcLoading } = useMinecraftVersions()

const popularVersions = computed(() => {
  const latestId = latestRelease.value?.id
  if (latestId && !basePopularVersions.includes(latestId)) {
    return [latestId, ...basePopularVersions]
  }
  return basePopularVersions
})
const { versions: fabricVersions, isValidating: fabricLoading } = useFabricVersions(mcRef)
const { versions: quiltVersions, isValidating: quiltLoading } = useQuiltVersions(mcRef)
const { versions: neoforgeVersions, isValidating: neoforgeLoading } = useNeoForgedVersions(mcRef)
const { versions: forgeVersions, isValidating: forgeLoading } = useForgeVersions(mcRef)

// Ensure default MC version is selected on mount
watch(
  () => data.runtime.minecraft,
  (val) => {
    if (!val) {
      data.runtime.minecraft = '1.21.4'
    }
  },
  { immediate: true },
)

const selectedLoader = ref<LoaderKind>(
  data.runtime.fabricLoader
    ? 'fabric'
    : data.runtime.neoForged
      ? 'neoforge'
      : data.runtime.forge
        ? 'forge'
        : data.runtime.quiltLoader
          ? 'quilt'
          : 'vanilla',
)

const visibleMinecraftVersions = computed(() => {
  const q = versionSearch.value.trim().toLowerCase()
  const base: Array<{ id: string; type: string; time?: string; releaseTime?: string; url?: string }> = allMcVersions.value.length > 0
    ? allMcVersions.value
    : popularVersions.value.map((id) => ({ id, type: 'release', time: '', releaseTime: '', url: '' }))
  return base
    .filter((v) => {
      if (versionFilterMode.value === 'release' && v.type !== 'release') return false
      if (!q) return true
      return v.id.toLowerCase().includes(q)
    })
    .slice(0, 250)
})

const selectedLoaderLabel = computed(() =>
  loaderChoices.find((l) => l.id === selectedLoader.value)?.label || 'Loader',
)

const activeLoaderLoading = computed(() => {
  switch (selectedLoader.value) {
    case 'fabric':
      return fabricLoading.value
    case 'quilt':
      return quiltLoading.value
    case 'neoforge':
      return neoforgeLoading.value
    case 'forge':
      return forgeLoading.value
    default:
      return false
  }
})

const activeLoaderOptions = computed<string[]>(() => {
  switch (selectedLoader.value) {
    case 'fabric':
      return fabricVersions.value.map((v) => v.version)
    case 'quilt':
      return quiltVersions.value.map((v) => v.version)
    case 'neoforge':
      return neoforgeVersions.value
    case 'forge':
      return (forgeVersions.value ?? []).map((v) => v.version)
    default:
      return []
  }
})

const activeLoaderVersion = computed({
  get() {
    switch (selectedLoader.value) {
      case 'fabric':
        return data.runtime.fabricLoader
      case 'quilt':
        return data.runtime.quiltLoader
      case 'neoforge':
        return data.runtime.neoForged
      case 'forge':
        return data.runtime.forge
      default:
        return ''
    }
  },
  set(v: string) {
    data.runtime.fabricLoader = selectedLoader.value === 'fabric' ? v : ''
    data.runtime.quiltLoader = selectedLoader.value === 'quilt' ? v : ''
    data.runtime.neoForged = selectedLoader.value === 'neoforge' ? v : ''
    data.runtime.forge = selectedLoader.value === 'forge' ? v : ''
  },
})

function syncDefaultLoaderBuild() {
  if (selectedLoader.value === 'vanilla') {
    data.runtime.fabricLoader = ''
    data.runtime.quiltLoader = ''
    data.runtime.neoForged = ''
    data.runtime.forge = ''
    return
  }
  const opts = activeLoaderOptions.value
  if (opts.length === 0) {
    activeLoaderVersion.value = ''
    return
  }
  if (!activeLoaderVersion.value || !opts.includes(activeLoaderVersion.value)) {
    activeLoaderVersion.value = opts[0]
  }
}

watch([selectedLoader, activeLoaderOptions], () => {
  syncDefaultLoaderBuild()
})

function selectMinecraftVersion(id: string) {
  data.runtime.minecraft = id
  data.version = ''
}

function selectLoader(id: LoaderKind) {
  selectedLoader.value = id
  syncDefaultLoaderBuild()
}

function selectFrostVersion(ver: string) {
  selectedLoader.value = 'fabric'
  selectFrostClientVersion(ver, fabricVersions.value)
}

function selectMode(choice: 'frost-client' | 'official') {
  modeChoice.value = choice
  if (choice === 'frost-client') {
    selectedLoader.value = 'fabric'
    setUseFrostClient(true, fabricVersions.value)
  } else {
    selectedLoader.value = 'vanilla'
    setUseFrostClient(false, fabricVersions.value)
    syncDefaultLoaderBuild()
  }
}

function backToModeChooser() {
  if (props.loading) return
  modeChoice.value = undefined
}

function applyMemoryPreset(mb: number) {
  selectedMemoryMb.value = mb
  if (mb <= 0) {
    data.assignMemory = undefined
    data.maxMemory = 0
    data.minMemory = 0
  } else {
    data.assignMemory = true
    data.maxMemory = mb
    data.minMemory = Math.min(1024, mb)
  }
}
</script>
