<template>
  <div data-testid="android-update-logs-page" class="px-4 pt-3 pb-24 flex flex-col gap-3.5">
    <!-- Status Badges Row -->
    <div class="rounded-xl bg-[#171C20] border border-[#3E4850] p-4 flex flex-col gap-2.5">
      <div class="flex flex-wrap items-center gap-2">
        <span class="px-2.5 py-1 rounded-full bg-[#34D399]/15 border border-[#34D399]/35 text-[#34D399] text-[12px] font-bold font-mono">
          Installed v{{ installedVersion }}
        </span>
        <span
          v-if="latestRelease"
          class="px-2.5 py-1 rounded-full text-[12px] font-bold font-mono"
          :class="hasPendingUpdate
            ? 'bg-[#FFB95A]/15 border border-[#FFB95A]/40 text-[#FFB95A]'
            : 'bg-[#244D65] text-[#C6E7FF]'"
        >
          {{ hasPendingUpdate ? `New v${latestRelease.version}` : `Latest v${latestRelease.version}` }}
        </span>
      </div>
      <p class="text-[12px] text-[#BDC8D1] leading-relaxed">
        Release changelog across every Frost Launcher build, synced live with GitHub Releases.
      </p>
      <div v-if="error" class="text-[11px] text-[#FFB95A]">
        Showing bundled changelog archive ({{ error }}).
      </div>
    </div>

    <!-- Search Input -->
    <div class="relative">
      <span class="material-symbols-outlined text-[20px] text-[#BDC8D1] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none">search</span>
      <input
        v-model="query"
        data-testid="android-updates-search"
        type="search"
        placeholder="Search updates, versions, or features..."
        class="w-full h-11 rounded-lg bg-[#171C20] border border-[#3E4850] pl-10 pr-4 text-[14px] text-[#DEE3E8] placeholder-[#87929B] focus:outline-none focus:border-[#29B6F6]"
      >
    </div>

    <!-- Category Filter Pills -->
    <div class="flex items-center gap-2 overflow-x-auto stitch-no-scrollbar pb-0.5">
      <button
        v-for="cat in categoryFilters"
        :key="cat"
        type="button"
        class="h-9 px-3.5 rounded-full text-[12px] font-semibold whitespace-nowrap border transition-colors"
        :class="selectedCategory === cat
          ? 'bg-[#29B6F6] text-[#002436] border-[#29B6F6]'
          : 'bg-[#252B2F] text-[#BDC8D1] border-[#3E4850]'"
        @click="selectedCategory = cat"
      >
        {{ cat }}
      </button>
    </div>

    <!-- Release Cards -->
    <div v-if="filteredReleases.length > 0" class="flex flex-col gap-3">
      <article
        v-for="release in filteredReleases"
        :key="release.version"
        class="rounded-xl bg-[#171C20] border border-[#3E4850] p-4 flex flex-col gap-3"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0 flex flex-col gap-1">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono font-bold text-[16px] text-[#DEE3E8]">v{{ release.version }}</span>
              <span
                v-if="normalizeVersion(release.version) === installedBaseVersion"
                class="px-2 py-0.5 rounded-full bg-[#34D399]/15 text-[#34D399] text-[10px] font-bold"
              >
                Current
              </span>
            </div>
            <h3 class="text-[14px] font-semibold text-[#81CFFF]">{{ release.title }}</h3>
            <span class="text-[11px] text-[#87929B]">Released {{ release.date }}</span>
          </div>

          <a
            :href="release.releaseUrl"
            target="_blank"
            rel="noopener"
            class="h-8 px-2.5 rounded-full bg-[#252B2F] border border-[#3E4850] text-[11px] font-medium text-[#C6E7FF] inline-flex items-center gap-1 flex-shrink-0"
          >
            <span>GitHub</span>
            <span class="material-symbols-outlined text-[14px]">open_in_new</span>
          </a>
        </div>

        <ul class="flex flex-col gap-2">
          <li
            v-for="(item, idx) in release.highlights"
            :key="`${release.version}-${idx}`"
            class="rounded-lg bg-[#252B2F] p-2.5 flex items-start gap-2.5"
          >
            <span
              class="px-2 py-0.5 rounded text-[10px] font-bold flex-shrink-0 mt-0.5"
              :class="badgeClass(item.category)"
            >
              {{ item.category }}
            </span>
            <span class="text-[12px] leading-relaxed text-[#DEE3E8]">{{ item.text }}</span>
          </li>
        </ul>
      </article>
    </div>

    <div
      v-else
      class="rounded-xl bg-[#171C20] border border-[#3E4850] p-6 text-center text-[13px] text-[#BDC8D1]"
    >
      No release notes matched "{{ query }}".
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useAndroidShellState } from '@/composables/androidShellState'
import { useUpdateSettings } from '@/composables/setting'
import {
  compareSemverDesc,
  normalizeVersion,
  resolveInstalledVersion,
  useUpdateNotes,
  type UpdateNoteCategory,
} from '@/composables/updateNotes'

const { version, updateInfo, updateStatus, checkUpdate } = useUpdateSettings()
const { notes, error, refresh } = useUpdateNotes()
const { refreshUpdatesNonce } = useAndroidShellState()

const query = ref('')
const selectedCategory = ref<'All' | UpdateNoteCategory>('All')
const categoryFilters: Array<'All' | UpdateNoteCategory> = ['All', 'Feature', 'Multiplayer', 'UI', 'Fix']

const installedVersion = computed(() => resolveInstalledVersion(version.value))
const installedBaseVersion = computed(() => installedVersion.value.replace(/-android$/i, ''))
const latestRelease = computed(() => notes.value[0])
const hasPendingUpdate = computed(() => {
  if (updateStatus.value !== 'none' && updateInfo.value?.newUpdate) return true
  if (!latestRelease.value || !installedBaseVersion.value || installedBaseVersion.value === '0.0.0') return false
  return compareSemverDesc(latestRelease.value.version, installedBaseVersion.value) < 0
})

const filteredReleases = computed(() => {
  const q = query.value.trim().toLowerCase()
  const cat = selectedCategory.value
  return notes.value
    .map((rel) => {
      const catMatches = cat === 'All'
        ? rel.highlights
        : rel.highlights.filter(i => i.category === cat)
      if (!q) return { ...rel, highlights: catMatches }
      const headerMatch =
        rel.version.toLowerCase().includes(q) ||
        rel.title.toLowerCase().includes(q) ||
        rel.summary.toLowerCase().includes(q)
      if (headerMatch) return { ...rel, highlights: catMatches }
      return {
        ...rel,
        highlights: catMatches.filter(
          i => i.text.toLowerCase().includes(q) || i.category.toLowerCase().includes(q),
        ),
      }
    })
    .filter(rel => rel.highlights.length > 0)
})

function badgeClass(category: UpdateNoteCategory): string {
  switch (category) {
    case 'Multiplayer':
      return 'bg-[#244D65] text-[#C6E7FF]'
    case 'Fix':
      return 'bg-[#FFB95A]/20 text-[#FFB95A]'
    case 'UI':
      return 'bg-[#29B6F6]/20 text-[#81CFFF]'
    default:
      return 'bg-[#34D399]/20 text-[#34D399]'
  }
}

watch(refreshUpdatesNonce, () => {
  void Promise.allSettled([refresh(), checkUpdate()])
})

onMounted(() => {
  void refresh()
})
</script>
