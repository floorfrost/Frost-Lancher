<template>
  <div
    data-testid="version-input-horizon"
    class="rounded-xl border border-cyan-400/25 bg-cyan-500/5 p-4 flex flex-col gap-3"
  >
    <div class="flex items-start justify-between gap-3 flex-wrap">
      <div class="flex items-center gap-3">
        <img :src="BuiltinImages.horizon" width="32" height="32" class="rounded-lg" alt="Horizon" />
        <div>
          <div class="text-sm font-bold flex items-center gap-2">
            {{ t('horizon.engineTitle') }}
            <v-chip size="x-small" color="cyan" variant="tonal" class="font-semibold">
              Rust + wgpu
            </v-chip>
          </div>
          <div class="text-xs opacity-75">
            {{ t('horizon.engineSubtitle', { minecraft: selectedMinecraft }) }}
          </div>
        </div>
      </div>

      <v-btn
        size="small"
        variant="text"
        :loading="loading"
        @click="refresh(true)"
      >
        <v-icon start size="16">refresh</v-icon>
        {{ t('shared.refresh') }}
      </v-btn>
    </div>

    <v-select
      :model-value="value || 'nightly'"
      :items="buildOptions"
      item-title="title"
      item-value="value"
      :label="t('horizon.buildLabel')"
      :loading="loading"
      variant="outlined"
      density="comfortable"
      hide-details
      @update:model-value="onPickBuild"
    >
      <template #item="{ props: itemProps, item }">
        <v-list-item v-bind="itemProps">
          <template #append>
            <v-chip
              v-if="isBuildInstalled(item)"
              size="x-small"
              color="success"
              variant="tonal"
            >
              {{ t('horizon.installedBadge') }}
            </v-chip>
          </template>
        </v-list-item>
      </template>
    </v-select>

    <div class="text-xs opacity-70 leading-relaxed">
      {{ t('horizon.requirementsHint') }}
    </div>
  </div>
</template>

<script lang="ts" setup>
import { useService } from '@/composables'
import { BuiltinImages } from '@/constant'
import { HorizonInstalledBuild, HorizonRelease, HorizonServiceKey } from '@xmcl/runtime-api'

const props = defineProps<{
  value: string
}>()

const emit = defineEmits<{
  (e: 'input', value: string): void
  (e: 'minecraft', value: string): void
}>()

const { t } = useI18n()
const { getReleases, getInstalledBuilds } = useService(HorizonServiceKey)

const loading = ref(false)
const releases = ref<HorizonRelease[]>([])
const installedBuilds = ref<HorizonInstalledBuild[]>([])

const selectedMinecraft = computed(() => {
  const activeTag = props.value || 'nightly'
  const installed = installedBuilds.value.find((b) => b.tag === activeTag)
  return installed?.minecraftVersion || '26.4.1'
})

watch(selectedMinecraft, (mc) => {
  emit('minecraft', mc)
}, { immediate: true })

const buildOptions = computed(() => {
  const installedTags = new Set(installedBuilds.value.map((b) => b.tag))
  const seen = new Set<string>()
  const items: Array<{ title: string; value: string; installed: boolean }> = []

  for (const r of releases.value) {
    seen.add(r.tag)
    const label = r.tag === 'nightly' ? `${t('horizon.nightlyLatest')} (nightly)` : r.tag
    items.push({
      title: label,
      value: r.tag,
      installed: installedTags.has(r.tag),
    })
  }

  for (const b of installedBuilds.value) {
    if (!seen.has(b.tag)) {
      seen.add(b.tag)
      items.push({
        title: `${b.tag} (${b.minecraftVersion})`,
        value: b.tag,
        installed: true,
      })
    }
  }

  if (items.length === 0) {
    items.push({
      title: `${t('horizon.nightlyLatest')} (nightly)`,
      value: 'nightly',
      installed: installedTags.has('nightly'),
    })
  }

  return items
})

async function refresh(force = false) {
  loading.value = true
  try {
    const [builds, remote] = await Promise.all([
      getInstalledBuilds().catch(() => [] as HorizonInstalledBuild[]),
      getReleases(force).catch(() => [] as HorizonRelease[]),
    ])
    installedBuilds.value = builds
    releases.value = remote
  } finally {
    loading.value = false
  }
}

function onPickBuild(tag: string) {
  emit('input', tag || 'nightly')
}

function isBuildInstalled(item: { installed?: boolean; raw?: { installed?: boolean } }) {
  return Boolean(item.raw?.installed ?? item.installed)
}

onMounted(() => {
  refresh(false)
})
</script>
