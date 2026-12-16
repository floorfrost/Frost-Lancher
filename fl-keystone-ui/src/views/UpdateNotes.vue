<template>
  <div
    data-testid="update-notes-page"
    class="update-notes-page h-full min-h-0 w-full overflow-y-auto visible-scroll"
  >
    <div class="update-notes-container mx-auto pa-4 pa-md-6">
      <div class="update-notes-hero mb-4">
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <v-icon color="primary" size="28">rocket_launch</v-icon>
            <h1 class="text-h5 font-weight-bold">
              {{ t('updateNotes.title') }}
            </h1>
            <v-chip size="small" color="success" variant="tonal" label>
              Installed v{{ installedVersion }}
            </v-chip>
            <v-chip
              v-if="latestRelease"
              size="small"
              :color="hasPendingUpdate ? 'warning' : 'primary'"
              variant="tonal"
              label
            >
              {{ hasPendingUpdate ? `New v${latestRelease.version}` : `Latest v${latestRelease.version}` }}
            </v-chip>
          </div>
          <div class="text-body-2 text-medium-emphasis mt-1">
            Release changelog and update history across every Frost Launcher build, synced with GitHub Releases.
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <v-btn
            v-if="hasNewUpdate"
            data-testid="update-notes-install"
            color="primary"
            variant="flat"
            size="small"
            prepend-icon="system_update"
            @click="showUpdateInfo()"
          >
            Update to {{ updateInfo?.name || `v${latestRelease?.version}` }}
          </v-btn>
          <v-btn
            data-testid="update-notes-check"
            color="primary"
            variant="tonal"
            size="small"
            prepend-icon="refresh"
            :loading="checkingUpdate || loading"
            @click="checkAndRefresh"
          >
            {{ t('setting.checkUpdate') }}
          </v-btn>
          <v-btn
            variant="text"
            size="small"
            prepend-icon="open_in_new"
            @click="openAllReleases"
          >
            GitHub
          </v-btn>
        </div>
      </div>

      <v-alert
        v-if="error"
        type="warning"
        variant="tonal"
        density="compact"
        class="mb-4"
        closable
      >
        Showing offline release archive ({{ error }}).
      </v-alert>

      <div class="update-notes-toolbar mb-4">
        <v-text-field
          v-model="query"
          data-testid="update-notes-search"
          label="Search updates, versions, or features..."
          prepend-inner-icon="search"
          clearable
          density="compact"
          variant="outlined"
          hide-details
          class="update-notes-search"
        />
        <div class="flex flex-wrap items-center gap-1.5">
          <v-chip
            v-for="cat in categoryFilters"
            :key="cat"
            size="small"
            label
            :color="selectedCategory === cat ? 'primary' : undefined"
            :variant="selectedCategory === cat ? 'flat' : 'tonal'"
            @click="selectedCategory = cat"
          >
            {{ cat }}
          </v-chip>
        </div>
      </div>

      <div
        v-if="filteredReleases.length > 0"
        data-testid="update-notes-list"
        class="flex flex-col gap-3"
      >
        <v-card
          v-for="(release, rIdx) in filteredReleases"
          :key="release.tag"
          v-reveal="Math.min(rIdx, 6)"
          variant="outlined"
          class="release-card surface-card-subsection"
        >
          <div class="release-card__header">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <span class="text-subtitle-1 font-weight-bold">
                  v{{ release.version }}
                </span>
                <span class="text-subtitle-2 font-weight-medium">
                  — {{ release.title }}
                </span>
                <v-chip
                  v-if="isInstalled(release.version)"
                  size="x-small"
                  color="success"
                  variant="flat"
                  label
                >
                  Installed
                </v-chip>
                <v-chip
                  v-if="release.version === latestRelease?.version"
                  size="x-small"
                  color="primary"
                  variant="tonal"
                  label
                >
                  Latest
                </v-chip>
                <v-chip
                  v-else-if="isNewerThanInstalled(release.version)"
                  size="x-small"
                  color="warning"
                  variant="tonal"
                  label
                >
                  New
                </v-chip>
                <v-chip
                  v-if="release.prerelease"
                  size="x-small"
                  color="info"
                  variant="outlined"
                  label
                >
                  Pre-release
                </v-chip>
              </div>
              <div class="text-caption text-medium-emphasis mt-0.5">
                Released {{ release.date }} · {{ release.summary }}
              </div>
            </div>
            <v-btn
              size="x-small"
              variant="text"
              append-icon="open_in_new"
              @click="openReleaseUrl(release.releaseUrl)"
            >
              Release
            </v-btn>
          </div>

          <v-divider class="my-2.5" />

          <ul class="release-changes">
            <li
              v-for="(item, idx) in release.highlights"
              :key="`${release.version}-${idx}`"
              class="release-changes__item"
            >
              <v-chip
                size="x-small"
                label
                variant="tonal"
                :color="categoryColor(item.category)"
                class="release-changes__badge"
              >
                {{ item.category }}
              </v-chip>
              <span class="text-body-2">{{ item.text }}</span>
            </li>
          </ul>
        </v-card>
      </div>

      <v-card v-else variant="outlined" class="pa-6 text-center text-medium-emphasis">
        No release notes matched "{{ query }}". Clear the filter to view all versions.
      </v-card>
    </div>

    <SettingUpdateInfoDialog />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, provide, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { vReveal } from '@/directives/reveal'
import { useDialog } from '@/composables/dialog'
import { kUpdateSettings, useUpdateSettings } from '@/composables/setting'
import {
  compareSemverDesc,
  normalizeVersion,
  resolveInstalledVersion,
  useUpdateNotes,
  type UpdateNoteCategory,
} from '@/composables/updateNotes'
import SettingUpdateInfoDialog from './SettingUpdateInfoDialog.vue'

const { t } = useI18n()
const updateSettings = useUpdateSettings()
provide(kUpdateSettings, updateSettings)

const { show: showUpdateInfo } = useDialog('update-info')
const { version, updateInfo, updateStatus, checkingUpdate, checkUpdate } = updateSettings
const { notes, loading, error, refresh } = useUpdateNotes()

const query = ref('')
const selectedCategory = ref<'All' | UpdateNoteCategory>('All')
const categoryFilters: Array<'All' | UpdateNoteCategory> = ['All', 'Feature', 'Multiplayer', 'Fix', 'UI']

const installedVersion = computed(() => resolveInstalledVersion(version.value))
const latestRelease = computed(() => notes.value[0])
const hasNewUpdate = computed(() => updateStatus.value !== 'none' && !!updateInfo.value?.newUpdate)
const hasPendingUpdate = computed(() =>
  hasNewUpdate.value || (latestRelease.value ? isNewerThanInstalled(latestRelease.value.version) : false),
)

function isInstalled(targetVersion: string): boolean {
  return normalizeVersion(targetVersion) === installedVersion.value
}

function isNewerThanInstalled(targetVersion: string): boolean {
  if (!installedVersion.value || installedVersion.value === '0.0.0') return false
  return compareSemverDesc(targetVersion, installedVersion.value) < 0
}

function categoryColor(category: UpdateNoteCategory): string {
  switch (category) {
    case 'Multiplayer':
      return 'primary'
    case 'Fix':
      return 'warning'
    case 'UI':
      return 'info'
    default:
      return 'success'
  }
}

const filteredReleases = computed(() => {
  const q = (query.value || '').trim().toLowerCase()
  const cat = selectedCategory.value
  return notes.value
    .map((rel) => {
      const catMatches = cat === 'All'
        ? rel.highlights
        : rel.highlights.filter((item) => item.category === cat)
      if (!q) {
        return { ...rel, highlights: catMatches }
      }
      const releaseMatches =
        rel.version.toLowerCase().includes(q) ||
        rel.title.toLowerCase().includes(q) ||
        rel.summary.toLowerCase().includes(q)
      if (releaseMatches) {
        return { ...rel, highlights: catMatches }
      }
      const itemMatches = catMatches.filter(
        (item) => item.text.toLowerCase().includes(q) || item.category.toLowerCase().includes(q),
      )
      return { ...rel, highlights: itemMatches }
    })
    .filter((rel) => rel.highlights.length > 0)
})

async function checkAndRefresh() {
  await Promise.allSettled([refresh(), checkUpdate()])
}

function openAllReleases() {
  window.open('https://github.com/floorfrost/Frost-Lancher/releases', 'browser')
}

function openReleaseUrl(url: string) {
  window.open(url, 'browser')
}

onMounted(() => {
  void refresh()
})
</script>

<style scoped>
.update-notes-container {
  max-width: 980px;
}

.update-notes-hero {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 18px;
  border-radius: 10px;
  border: 1px solid rgba(var(--v-border-color), 0.75);
  background: rgba(var(--v-theme-surface), 0.7);
}

.update-notes-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
}

.update-notes-search {
  min-width: 240px;
  flex: 1 1 280px;
}

.release-card {
  padding: 14px 16px;
}

.release-card__header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
}

.release-changes {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.release-changes__item {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
}

.release-changes__badge {
  flex-shrink: 0;
  margin-top: 2px;
  min-width: 78px;
  justify-content: center;
}
</style>
