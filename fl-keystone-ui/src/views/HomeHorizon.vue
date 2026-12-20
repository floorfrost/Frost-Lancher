<template>
  <div
    data-testid="home-horizon"
    class="mx-3 mb-4 rounded-2xl border border-cyan-400/25 bg-cyan-500/5 p-5 flex flex-col gap-4"
  >
    <div class="flex items-center justify-between gap-4 flex-wrap">
      <div class="flex items-center gap-3">
        <img :src="BuiltinImages.horizon" width="44" height="44" class="rounded-xl" alt="Horizon" />
        <div>
          <div class="text-base font-bold flex items-center gap-2">
            {{ t('horizon.engineTitle') }}
            <v-chip size="x-small" color="cyan" variant="tonal" class="font-semibold">
              {{ buildTag }}
            </v-chip>
            <v-chip
              v-if="installedBuild"
              size="x-small"
              :color="installedBuild.prepared ? 'success' : 'warning'"
              variant="tonal"
            >
              {{ installedBuild.prepared ? t('horizon.preparedBadge') : t('horizon.installedBadge') }}
            </v-chip>
            <v-chip
              v-if="!hasMinecraftLicense"
              v-shared-tooltip="() => t('horizon.onlineAccountLockTooltip')"
              data-testid="home-horizon-lock"
              size="x-small"
              color="warning"
              variant="tonal"
              class="font-semibold cursor-help"
            >
              <v-icon size="13">lock</v-icon>
            </v-chip>
          </div>
          <div class="text-xs opacity-75">
            {{ t('horizon.engineSubtitle', { minecraft: installedBuild?.minecraftVersion || instance.runtime.minecraft || '26.4.1' }) }}
          </div>
        </div>
      </div>

      <div class="flex items-center gap-2 flex-wrap">
        <v-btn
          v-if="!installedBuild"
          data-testid="home-horizon-install"
          color="primary"
          variant="flat"
          rounded="pill"
          size="small"
          :loading="busy"
          :disabled="!supported"
          @click="onInstallBuild"
        >
          <v-icon start size="18">get_app</v-icon>
          {{ t('horizon.installEngine') }}
        </v-btn>
        <v-btn
          v-else-if="!installedBuild.prepared"
          data-testid="home-horizon-prepare"
          color="primary"
          variant="tonal"
          rounded="pill"
          size="small"
          :loading="busy"
          :disabled="!hasMinecraftLicense"
          @click="onPrepare"
        >
          <v-icon start size="18">build</v-icon>
          {{ t('horizon.prepareResources') }}
        </v-btn>
        <v-btn
          variant="tonal"
          color="cyan"
          rounded="pill"
          size="small"
          @click="push('/mods')"
        >
          <v-icon start size="18">extension</v-icon>
          {{ t('horizon.modsTabInstalled') }}
        </v-btn>
        <v-btn
          icon
          variant="text"
          size="small"
          :loading="loading"
          @click="refresh"
        >
          <v-icon size="18">refresh</v-icon>
        </v-btn>
      </div>
    </div>

    <v-alert
      v-if="!supported"
      type="info"
      variant="tonal"
      density="compact"
      rounded="lg"
    >
      {{ t('horizon.unsupportedPlatform') }}
    </v-alert>
    <v-alert
      v-else-if="!hasMinecraftLicense"
      v-shared-tooltip="() => t('horizon.onlineAccountLockTooltip')"
      data-testid="home-horizon-license-required"
      type="warning"
      variant="tonal"
      density="compact"
      rounded="lg"
    >
      {{ t('horizon.licenseRequired') }}
    </v-alert>
    <div v-else class="text-xs opacity-70">
      {{ installedBuild?.prepared ? t('horizon.launchHint') : t('horizon.installHint', { minecraft: installedBuild?.minecraftVersion || '26.4.1' }) }}
    </div>
  </div>
</template>

<script lang="ts" setup>
import { useService } from '@/composables'
import { kInstance } from '@/composables/instance'
import { useHasMinecraftLicense } from '@/composables/minecraftLicense'
import { useNotifier } from '@/composables/notifier'
import { useTask } from '@/composables/task'
import { vSharedTooltip } from '@/directives/sharedTooltip'
import { BuiltinImages } from '@/constant'
import { getErrorMessage } from '@/util/error'
import { injection } from '@/util/inject'
import { HorizonInstalledBuild, HorizonServiceKey } from '@xmcl/runtime-api'

const { t } = useI18n()
const { push } = useRouter()
const { instance } = injection(kInstance)
const { hasMinecraftLicense } = useHasMinecraftLicense()
const { notify } = useNotifier()
const {
  isSupported,
  getInstalledBuilds,
  installBuild,
  prepareResources,
} = useService(HorizonServiceKey)

const supported = ref(true)
const loading = ref(false)
const builds = ref<HorizonInstalledBuild[]>([])

const { task: installTask } = useTask((tk) => tk.type === 'installHorizon')
const { task: prepareTask } = useTask((tk) => tk.type === 'prepareHorizon')
const busy = computed(() => Boolean(installTask.value || prepareTask.value || loading.value))

const buildTag = computed(() => instance.value.runtime.horizon || 'nightly')
const installedBuild = computed(() =>
  builds.value.find((b) => b.tag === buildTag.value) ??
  (buildTag.value === 'nightly' ? builds.value[0] : undefined),
)

async function refresh() {
  loading.value = true
  try {
    supported.value = await isSupported().catch(() => false)
    builds.value = await getInstalledBuilds().catch(() => [])
  } finally {
    loading.value = false
  }
}

async function onInstallBuild() {
  try {
    await installBuild(buildTag.value)
    await refresh()
  } catch (e) {
    notify({ level: 'error', title: t('horizon.installFailed'), body: getErrorMessage(e) })
  }
}

async function onPrepare() {
  try {
    await prepareResources(buildTag.value)
    await refresh()
  } catch (e) {
    notify({ level: 'error', title: t('horizon.installFailed'), body: getErrorMessage(e) })
  }
}

watch(instance, () => {
  refresh()
}, { immediate: true })

watch([installTask, prepareTask], ([it, pt]) => {
  if (!it && !pt) {
    refresh()
  }
})
</script>
