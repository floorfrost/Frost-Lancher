<template>
  <div data-testid="horizon-mods-panel" class="flex flex-col h-full overflow-hidden p-5 gap-4">
    <div class="flex items-center justify-between gap-3 flex-wrap">
      <div class="flex items-center gap-3">
        <img :src="BuiltinImages.horizon" width="36" height="36" class="rounded-xl" alt="Horizon" />
        <div>
          <div class="text-lg font-bold flex items-center gap-2">
            {{ t('horizon.modRegistryTitle') }}
            <v-chip size="x-small" color="cyan" variant="tonal">
              {{ t('horizon.modsInstalledCount', { count: enabledCount }) }}
            </v-chip>
          </div>
          <div class="text-xs opacity-70">
            {{ t('horizon.engineSubtitle', { minecraft: targetMinecraft }) }}
          </div>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <v-btn-toggle
          v-model="activeTab"
          mandatory
          color="primary"
          variant="outlined"
          rounded="pill"
          density="compact"
          divided
        >
          <v-btn value="installed" size="small">
            {{ t('horizon.modsTabInstalled') }} ({{ installedMods.length }})
          </v-btn>
          <v-btn value="browse" size="small">
            {{ t('horizon.modsTabBrowse') }}
          </v-btn>
        </v-btn-toggle>
        <v-btn icon variant="text" size="small" :loading="loading" @click="refreshAll(true)">
          <v-icon>refresh</v-icon>
        </v-btn>
      </div>
    </div>

    <!-- Installed Mods View -->
    <div v-if="activeTab === 'installed'" class="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
      <div v-if="installedMods.length === 0" class="flex flex-col items-center justify-center py-16 opacity-70 gap-3 text-center">
        <v-icon size="48" color="primary">extension</v-icon>
        <div class="text-sm">{{ t('horizon.modsInstalledTitle') }}</div>
        <v-btn color="primary" variant="tonal" rounded="pill" size="small" @click="activeTab = 'browse'">
          {{ t('horizon.modsTabBrowse') }}
        </v-btn>
      </div>

      <v-card
        v-for="mod in installedMods"
        :key="mod.id"
        variant="tonal"
        rounded="xl"
        class="p-3 flex items-center justify-between gap-3"
      >
        <div class="flex items-center gap-3 min-w-0">
          <v-switch
            :model-value="mod.enabled"
            color="primary"
            density="compact"
            hide-details
            @update:model-value="(val) => onToggleMod(mod, Boolean(val))"
          />
          <div class="min-w-0">
            <div class="font-semibold text-sm truncate flex items-center gap-2">
              <span>{{ mod.name || mod.id }}</span>
              <v-chip size="x-small" variant="outlined" color="cyan">
                {{ mod.kind === 'native' ? t('horizon.modKindNative') : t('horizon.modKindContent') }}
              </v-chip>
              <v-chip
                size="x-small"
                :color="mod.enabled ? 'success' : 'default'"
                variant="tonal"
              >
                {{ mod.enabled ? t('horizon.modsEnabled') : t('horizon.modsDisabled') }}
              </v-chip>
            </div>
            <div class="text-xs opacity-65 truncate">
              {{ mod.fileName }}<template v-if="mod.version"> · v{{ mod.version }}</template>
            </div>
          </div>
        </div>

        <v-btn
          icon
          variant="text"
          color="error"
          size="small"
          @click="onUninstallMod(mod)"
        >
          <v-icon size="18">delete</v-icon>
        </v-btn>
      </v-card>
    </div>

    <!-- Browse Horizon Registry View -->
    <div v-else class="flex-1 overflow-hidden flex flex-col gap-3">
      <div class="flex items-center gap-3 flex-wrap">
        <v-text-field
          v-model="searchQuery"
          :placeholder="t('horizon.modSearchPlaceholder')"
          prepend-inner-icon="search"
          variant="outlined"
          density="compact"
          rounded="pill"
          clearable
          hide-details
          class="flex-1 min-w-[240px]"
        />
        <div class="flex items-center gap-1.5 flex-wrap">
          <v-chip
            v-for="opt in kindOptions"
            :key="opt.value"
            size="small"
            variant="tonal"
            :color="kindFilter === opt.value ? 'primary' : undefined"
            class="cursor-pointer"
            @click="kindFilter = opt.value"
          >
            {{ opt.label }}
          </v-chip>
        </div>
      </div>

      <v-alert
        v-if="kindFilter === 'native-mod' || kindFilter === 'all'"
        type="info"
        variant="tonal"
        density="compact"
        rounded="lg"
      >
        {{ t('horizon.nativeModNotice') }}
      </v-alert>

      <div class="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
        <div v-if="loading && !index" class="flex items-center justify-center py-12">
          <v-progress-circular indeterminate color="primary" />
        </div>
        <div v-else-if="filteredProjects.length === 0" class="text-center py-12 opacity-70 text-sm">
          {{ t('horizon.modNoMatches') }}
        </div>
        <v-card
          v-for="proj in filteredProjects.slice(0, 80)"
          :key="proj.id"
          variant="tonal"
          rounded="xl"
          class="p-3 flex items-center justify-between gap-3"
        >
          <div class="flex items-center gap-3 min-w-0">
            <v-avatar size="40" rounded="lg" class="bg-black/20 flex-shrink-0">
              <img v-if="proj.icon" :src="proj.icon" :alt="proj.name" class="object-cover w-full h-full" />
              <v-icon v-else>extension</v-icon>
            </v-avatar>
            <div class="min-w-0">
              <div class="font-semibold text-sm truncate flex items-center gap-2">
                <span>{{ proj.name }}</span>
                <v-chip size="x-small" :color="proj.kind === 'native-mod' ? 'amber' : 'cyan'" variant="tonal">
                  {{ proj.kind === 'native-mod' ? t('horizon.modKindNative') : proj.kind }}
                </v-chip>
                <v-chip v-if="isInstalled(proj.id)" size="x-small" color="success" variant="tonal">
                  {{ t('horizon.installedBadge') }}
                </v-chip>
                <v-chip v-if="isProjectRevoked(proj)" size="x-small" color="error" variant="tonal">
                  {{ t('horizon.revokedBadge') }}
                </v-chip>
              </div>
              <div class="text-xs opacity-75 truncate">{{ proj.summary }}</div>
              <div class="text-[11px] opacity-60">
                {{ t('horizon.modAuthor', { authors: proj.authors.join(', ') }) }}
                <template v-if="proj.downloads"> · {{ proj.downloads }} downloads</template>
              </div>
            </div>
          </div>

          <v-btn
            color="primary"
            variant="tonal"
            rounded="pill"
            size="small"
            :loading="installingId === proj.id"
            :disabled="!bestVersion(proj) || isProjectRevoked(proj)"
            @click="onInstallProject(proj)"
          >
            <v-icon start size="16">{{ isInstalled(proj.id) ? 'refresh' : 'download' }}</v-icon>
            {{ t('shared.install') }}
          </v-btn>
        </v-card>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { useService } from '@/composables'
import { kInstance } from '@/composables/instance'
import { useNotifier } from '@/composables/notifier'
import { BuiltinImages } from '@/constant'
import { getErrorMessage } from '@/util/error'
import { injection } from '@/util/inject'
import {
  HorizonInstalledMod,
  HorizonModIndex,
  HorizonModKind,
  HorizonRegistryProject,
  HorizonRegistryVersion,
  HorizonServiceKey,
} from '@xmcl/runtime-api'

const { t } = useI18n()
const { path, instance } = injection(kInstance)
const { notify } = useNotifier()
const {
  getModIndex,
  getInstalledMods,
  installMod,
  setModEnabled,
  uninstallMod,
  on,
  removeListener,
} = useService(HorizonServiceKey)

const route = useRoute()
const activeTab = ref<'installed' | 'browse'>(route.query.source === 'remote' ? 'browse' : 'installed')
watch(() => route.query.source, (source) => {
  if (source === 'remote') {
    activeTab.value = 'browse'
  }
})
const searchQuery = ref('')
const kindFilter = ref<'all' | HorizonModKind>('mod')
const loading = ref(false)
const installingId = ref('')
const index = ref<HorizonModIndex | undefined>()
const installedMods = ref<HorizonInstalledMod[]>([])

const targetMinecraft = computed(() => instance.value.runtime.minecraft || '26.4.1')
const enabledCount = computed(() => installedMods.value.filter((m) => m.enabled).length)

const kindOptions = computed(() => [
  { value: 'mod' as const, label: t('horizon.modKindContent') },
  { value: 'native-mod' as const, label: t('horizon.modKindNative') },
  { value: 'shader' as const, label: 'Shaders' },
  { value: 'resourcepack' as const, label: 'Resource Packs' },
  { value: 'datapack' as const, label: 'Data Packs' },
  { value: 'all' as const, label: t('modrinth.environments.all') },
])

function isCompatibleGame(game: string): boolean {
  const target = targetMinecraft.value
  if (!target || game === target) return true
  if (target === '26.4.1' && (game === '26.4' || game === '26.3')) return true
  return false
}

function bestVersion(project: HorizonRegistryProject): HorizonRegistryVersion | undefined {
  return project.versions.find((v) => isCompatibleGame(v.game)) ?? project.versions[0]
}

function isInstalled(projectId: string): boolean {
  return installedMods.value.some((m) => m.id === projectId)
}

function isProjectRevoked(project: HorizonRegistryProject): boolean {
  if (!index.value) return false
  const ver = bestVersion(project)
  return index.value.revoked.some(
    (r) => r.id === project.id && (!r.sha256 || r.sha256 === ver?.file.sha256),
  )
}

const filteredProjects = computed(() => {
  if (!index.value) return []
  const q = searchQuery.value.trim().toLowerCase()
  return index.value.projects.filter((p) => {
    if (kindFilter.value !== 'all' && p.kind !== kindFilter.value) return false
    if (!q) return true
    return (
      p.name.toLowerCase().includes(q) ||
      p.id.toLowerCase().includes(q) ||
      p.summary.toLowerCase().includes(q) ||
      p.tags.some((tag) => tag.toLowerCase().includes(q))
    )
  })
})

async function refreshAll(force = false) {
  if (!path.value) return
  loading.value = true
  try {
    const [mods, idx] = await Promise.all([
      getInstalledMods(path.value).catch(() => [] as HorizonInstalledMod[]),
      getModIndex(force).catch(() => index.value),
    ])
    installedMods.value = mods
    index.value = idx
  } finally {
    loading.value = false
  }
}

async function onInstallProject(project: HorizonRegistryProject) {
  const ver = bestVersion(project)
  if (!ver || !path.value) return
  installingId.value = project.id
  try {
    await installMod(path.value, project, ver)
    await refreshAll(false)
  } catch (e) {
    notify({ level: 'error', title: t('horizon.installFailed'), body: getErrorMessage(e) })
  } finally {
    installingId.value = ''
  }
}

async function onToggleMod(mod: HorizonInstalledMod, enabled: boolean) {
  if (!path.value) return
  try {
    await setModEnabled(path.value, mod.id, enabled)
    await refreshAll(false)
  } catch (e) {
    notify({ level: 'error', title: t('horizon.installFailed'), body: getErrorMessage(e) })
  }
}

async function onUninstallMod(mod: HorizonInstalledMod) {
  if (!path.value) return
  try {
    await uninstallMod(path.value, mod.id)
    await refreshAll(false)
  } catch (e) {
    notify({ level: 'error', title: t('horizon.installFailed'), body: getErrorMessage(e) })
  }
}

const onModsChanged = ({ instancePath }: { instancePath: string }) => {
  if (instancePath === path.value) {
    getInstalledMods(path.value).then((mods) => {
      installedMods.value = mods
    }).catch(() => {})
  }
}

watch(path, () => {
  refreshAll(false)
}, { immediate: true })

onMounted(() => {
  on('horizon-mods-changed', onModsChanged)
})

onBeforeUnmount(() => {
  removeListener('horizon-mods-changed', onModsChanged)
})
</script>
