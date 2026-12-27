<template>
  <div style="background: transparent; width: 100%">
    <template v-if="isManual && data.edition === 'java'">
      <v-list-subheader class="mb-2 px-0 frost-client-subheader">
        <div class="w-full flex items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <v-icon size="small" color="primary">
              {{ creationMode === 'official' ? 'deployed_code' : 'ac_unit' }}
            </v-icon>
            <span class="font-bold text-sm">
              {{ creationMode === 'official' ? 'Official Minecraft Versions & Loaders' : t('frostClient.createModeTitle') }}
            </span>
          </div>
          <v-chip v-if="creationMode !== 'official'" size="x-small" color="primary" variant="tonal" class="font-bold">
            {{ t('frostClient.githubSourceBadge') }}
          </v-chip>
        </div>
      </v-list-subheader>

      <!-- Focused Frost Launcher Client setup & optional standalone toggle -->
      <div v-if="creationMode !== 'official'" class="flex flex-col gap-3 mb-4">
        <div
          :data-testid="creationMode === 'frost-client' ? 'add-instance-frost-client-panel' : 'add-instance-frost-client-enable'"
          :role="creationMode === 'frost-client' ? undefined : 'button'"
          :tabindex="creationMode === 'frost-client' ? undefined : 0"
          class="profile-card oc-surface-card frost-choice-card--with p-4 rounded-xl border transition-all select-none"
          :class="[
            creationMode === 'frost-client' ? '' : 'cursor-pointer',
            (creationMode === 'frost-client' || useFrostClient)
              ? 'frost-choice-card--selected oc-surface-card--active'
              : '',
          ]"
          @click="creationMode !== 'frost-client' && setUseFrostClient(true, fabricVersions)"
          @keydown.enter.prevent="creationMode !== 'frost-client' && setUseFrostClient(true, fabricVersions)"
          @keydown.space.prevent="creationMode !== 'frost-client' && setUseFrostClient(true, fabricVersions)"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-start gap-3">
              <div class="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 oc-frost-icon-tile mt-0.5">
                <v-icon size="20">shield</v-icon>
              </div>
              <div>
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="font-bold text-sm">
                    {{ creationMode === 'frost-client' ? 'Frost Launcher Client' : t('frostClient.useWithTitle') }}
                  </span>
                  <v-chip size="x-small" color="primary" variant="flat" class="font-bold uppercase tracking-wider">
                    {{ creationMode === 'frost-client' ? (data.runtime.minecraft === '1.8.9' ? 'Ornithe Fabric' : 'Fabric Always') : t('frostClient.defaultBadge') }}
                  </v-chip>
                </div>
                <div class="text-xs text-medium-emphasis mt-0.5">
                  {{ t('frostClient.useWithDesc') }}
                </div>
              </div>
            </div>
            <template v-if="creationMode !== 'frost-client'">
              <v-icon v-if="useFrostClient" size="20" color="primary">check_circle</v-icon>
              <v-icon v-else size="20" class="opacity-40">radio_button_unchecked</v-icon>
            </template>
          </div>

          <div
            v-if="creationMode === 'frost-client' || useFrostClient"
            class="mt-4 pt-3 border-t oc-divider flex flex-col gap-3"
            @click.stop
          >
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <span class="text-xs font-semibold opacity-85">
                {{ t('frostClient.selectVersionLabel') }}
              </span>
              <div class="flex items-center gap-1.5 flex-wrap">
                <v-chip size="x-small" color="primary" variant="tonal">
                  {{
                    data.runtime.minecraft === '1.8.9'
                      ? t('frostClient.ornitheFabricBadge', { loader: data.runtime.fabricLoader })
                      : t('frostClient.fabricAutoBadge', { loader: data.runtime.fabricLoader })
                  }}
                </v-chip>
                <v-chip v-if="data.runtime.minecraft === '1.8.9'" size="x-small" :color="hasJava25 ? 'primary' : 'warning'" variant="tonal">
                  {{ hasJava25 ? t('frostClient.java25AutoBadge') : t('frostClient.java25RequiredBadge') }}
                </v-chip>
              </div>
            </div>

            <div class="flex flex-wrap gap-2">
              <v-btn
                v-for="ver in FROST_CLIENT_SUPPORTED_VERSIONS"
                :key="ver"
                :data-testid="`frost-client-version-${ver}`"
                size="small"
                rounded="lg"
                :color="data.runtime.minecraft === ver ? 'primary' : undefined"
                :variant="data.runtime.minecraft === ver ? 'flat' : 'outlined'"
                class="font-mono font-semibold"
                @click="selectFrostClientVersion(ver, fabricVersions)"
              >
                {{ ver }}
                <span v-if="ver === '1.8.9'" class="ml-1.5 text-[10px] opacity-80 font-sans">
                  Ornithe
                </span>
              </v-btn>
            </div>
          </div>
        </div>

        <div
          v-if="!creationMode"
          data-testid="add-instance-frost-client-disable"
          role="button"
          tabindex="0"
          class="profile-card oc-surface-card frost-choice-card--without cursor-pointer p-4 rounded-xl border transition-all select-none"
          :class="!useFrostClient ? 'frost-choice-card--selected oc-surface-card--active' : ''"
          @click="setUseFrostClient(false, fabricVersions)"
          @keydown.enter.prevent="setUseFrostClient(false, fabricVersions)"
          @keydown.space.prevent="setUseFrostClient(false, fabricVersions)"
        >
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-start gap-3">
              <div class="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0 oc-neutral-icon-tile mt-0.5">
                <v-icon size="20">tune</v-icon>
              </div>
              <div>
                <div class="font-bold text-sm">{{ t('frostClient.useWithoutTitle') }}</div>
                <div class="text-xs text-medium-emphasis mt-0.5">
                  {{ t('frostClient.useWithoutDesc') }}
                </div>
              </div>
            </div>
            <v-icon v-if="!useFrostClient" size="20" color="primary">check_circle</v-icon>
            <v-icon v-else size="20" class="opacity-40">radio_button_unchecked</v-icon>
          </div>
        </div>
      </div>

      <!-- All Standard Minecraft Versions & Loaders (Official Vanilla feel or fallback toggle off) -->
      <ModloaderSelector
        v-if="creationMode === 'official' || (!creationMode && !useFrostClient)"
        :data="data"
        :versions="versions"
        :show-minecraft="showMinecraft"
        auto-select-latest-on-click
      />
    </template>
    <ModloaderSelector
      v-else
      :data="data"
      :versions="versions"
      :show-minecraft="showMinecraft"
      auto-select-latest-on-click
    />

    <!-- Performance & Quality Profile (Desktop only; Android locks to lowest defaults) -->
    <template v-if="!IS_ANDROID">
    <v-list-subheader class="my-4 flex items-center justify-between">
      <div class="flex items-center gap-2">
        <v-icon size="small" color="primary">tune</v-icon>
        <span class="font-bold text-sm">Performance & Visual Profile</span>
      </div>
      <v-chip size="x-small" color="primary" variant="flat" class="font-bold uppercase tracking-wider">
        Required
      </v-chip>
    </v-list-subheader>

    <div class="grid grid-cols-3 gap-3 mb-3">
      <!-- Performance Card -->
      <div
        data-testid="add-instance-profile-performance"
        class="profile-card oc-surface-card cursor-pointer p-3.5 rounded-xl border transition-all select-none"
        :class="performanceProfile === 'performance' ? 'profile-card--selected oc-surface-card--active' : ''"
        @click="performanceProfile = 'performance'"
      >
        <div class="flex items-center justify-between mb-1.5">
          <div class="flex items-center gap-2">
            <v-icon size="20" color="primary">speed</v-icon>
            <span class="font-bold text-sm">Performance</span>
          </div>
          <v-icon v-if="performanceProfile === 'performance'" size="18" color="primary">check_circle</v-icon>
        </div>
        <div class="text-xs font-semibold oc-brand-label mb-1">
          8 Chunks • Max FPS
        </div>
        <div class="text-[11px] text-medium-emphasis leading-tight">
          8 chunks, animations & clouds OFF, fast graphics for maximum frames.
        </div>
      </div>

      <!-- Balanced Card -->
      <div
        data-testid="add-instance-profile-balanced"
        class="profile-card oc-surface-card cursor-pointer p-3.5 rounded-xl border transition-all select-none"
        :class="performanceProfile === 'balanced' ? 'profile-card--selected oc-surface-card--active' : ''"
        @click="performanceProfile = 'balanced'"
      >
        <div class="flex items-center justify-between mb-1.5">
          <div class="flex items-center gap-2">
            <v-icon size="20" color="primary">balance</v-icon>
            <span class="font-bold text-sm">Balanced</span>
          </div>
          <v-icon v-if="performanceProfile === 'balanced'" size="18" color="primary">check_circle</v-icon>
        </div>
        <div class="text-xs font-semibold oc-brand-label mb-1">
          12 Chunks • Standard
        </div>
        <div class="text-[11px] text-medium-emphasis leading-tight">
          12 chunks, standard lighting and particles for everyday vanilla play.
        </div>
      </div>

      <!-- Quality Card -->
      <div
        data-testid="add-instance-profile-quality"
        class="profile-card oc-surface-card cursor-pointer p-3.5 rounded-xl border transition-all select-none"
        :class="performanceProfile === 'quality' ? 'profile-card--selected oc-surface-card--active' : ''"
        @click="performanceProfile = 'quality'"
      >
        <div class="flex items-center justify-between mb-1.5">
          <div class="flex items-center gap-2">
            <v-icon size="20" color="primary">palette</v-icon>
            <span class="font-bold text-sm">Quality</span>
          </div>
          <v-icon v-if="performanceProfile === 'quality'" size="18" color="primary">check_circle</v-icon>
        </div>
        <div class="text-xs font-semibold oc-brand-label mb-1">
          16 Chunks • High Visuals
        </div>
        <div class="text-[11px] text-medium-emphasis leading-tight">
          16 chunks, all animations ON, fancy graphics, maximum smooth lighting.
        </div>
      </div>
    </div>

    <!-- Active Profile Features Summary Banner -->
    <div
      class="oc-surface-banner p-3 mb-4 rounded-xl border transition-all flex flex-col gap-1.5"
    >
      <div class="flex items-center gap-2 text-xs font-bold">
        <v-icon
          size="16"
          color="primary"
        >
          {{ performanceProfile === 'performance' ? 'speed' : performanceProfile === 'quality' ? 'palette' : 'tune' }}
        </v-icon>
        <span>
          {{ activeProfileConfig.name }} Mode Settings:
        </span>
      </div>
      <div class="flex flex-wrap gap-1.5 mt-0.5">
        <v-chip
          v-for="(feature, idx) in activeProfileConfig.features"
          :key="idx"
          size="x-small"
          variant="tonal"
          color="primary"
          class="text-[10px] font-medium"
        >
          {{ feature }}
        </v-chip>
      </div>
    </div>
    </template>

    <!-- Advanced Settings (Java JVM / Memory — hidden for Horizon Rust engine) -->
    <template v-if="data.edition !== 'horizon'">
    <v-list-subheader data-testid="add-instance-advanced" class="my-4">
      {{ t('setting.advancedSettings') }}
    </v-list-subheader>
    <div class="grid grid-cols-4 gap-4">
      <v-select
        v-model="data.java"
        variant="outlined"
        class="java-select col-span-2"
        item-title="text"
        :label="t('java.location')"
        :placeholder="t('java.allocatedLong')"
        :items="javaItems"
        :menu-props="{}"
        hide-details
        required
      />
      <v-text-field
        v-model="data.minMemory"
        variant="outlined"
        hide-details
        type="number"
        :label="t('java.minMemory')"
        :placeholder="t('java.allocatedShort')"
        required
      />
      <v-text-field
        v-model="data.maxMemory"
        variant="outlined"
        hide-details
        type="number"
        :label="t('java.maxMemory')"
        :placeholder="t('java.allocatedShort')"
        required
      />
    </div>
    </template>

    <v-list-subheader v-if="isManual" class="mt-4">
      <div class="flex items-center gap-2">
        {{ t('instances.linkSharedFolders') }}
        <v-icon size="tiny" v-shared-tooltip="() => t('instances.linkSharedFoldersHint')">
          question_mark
        </v-icon>
      </div>
    </v-list-subheader>
    <v-list-item class="pt-0 pb-4 px-0" v-if="isManual">
      <div class="flex gap-2 items-center flex-wrap">
        <v-checkbox
          data-testid="add-instance-link-saves"
          v-model="linkPreferences.saves"
          hide-details
        >
          <template #label>
            <v-icon start>map </v-icon>
            {{ t('save.name') }}
          </template>
        </v-checkbox>
        <v-checkbox
          data-testid="add-instance-link-resourcepacks"
          v-model="linkPreferences.resourcepacks"
          hide-details
        >
          <template #label>
            <v-icon start>palette </v-icon>
            {{ t('resourcepack.name') }}
          </template>
        </v-checkbox>
        <v-checkbox
          data-testid="add-instance-link-shaderpacks"
          v-model="linkPreferences.shaderpacks"
          hide-details
        >
          <template #label>
            <v-icon start>gradient </v-icon>
            {{ t('shaderPack.name') }}
          </template>
        </v-checkbox>
        <v-checkbox
          data-testid="add-instance-link-options"
          v-model="linkPreferences.options"
          hide-details
        >
          <template #label>
            <v-icon start>videogame_asset </v-icon>
            {{ t('setting.minecraftOptions') }}
          </template>
        </v-checkbox>
        <v-checkbox
          data-testid="add-instance-link-servers"
          v-model="linkPreferences.servers"
          hide-details
        >
          <template #label>
            <v-icon start>dns </v-icon>
            {{ t('server.serversListTitle') }}
          </template>
        </v-checkbox>
      </div>
    </v-list-item>
  </div>
</template>

<script lang="ts" setup>
import ModloaderSelector from '@/components/ModloaderSelector.vue'
import { FROST_CLIENT_SUPPORTED_VERSIONS } from '@/composables/frostClientBundle'
import {
  PROFILE_CONFIGS,
} from '@/composables/instanceOptimization'
import { useFabricVersions } from '@/composables/version'
import { kInstanceCreation } from '../composables/instanceCreation'
import { kJavaContext } from '../composables/java'
import { kLocalVersions } from '@/composables/versionLocal'
import { IS_ANDROID } from '@/composables/platformTarget'
import { injection } from '@/util/inject'
import { computed, onMounted, watch } from 'vue'
import { vSharedTooltip } from '@/directives/sharedTooltip'

const props = defineProps({
  valid: {
    type: Boolean,
    required: true,
  },
  showMinecraft: {
    type: Boolean,
    default: true,
  },
  creationMode: {
    type: String as () => 'frost-client' | 'official' | 'import' | undefined,
    default: undefined,
  },
})

const {
  data,
  linkPreferences,
  isManual,
  useFrostClient,
  setUseFrostClient,
  selectFrostClientVersion,
  enableFrostClientDefault,
  performanceProfile,
} = injection(kInstanceCreation)

const { t } = useI18n()
const { versions } = injection(kLocalVersions)
const { all: javas } = injection(kJavaContext)
const { versions: fabricVersions } = useFabricVersions(computed(() => data.runtime.minecraft))

const java25Runtime = computed(() => javas.value.find((java) => java.valid && java.majorVersion >= 25))
const hasJava25 = computed(() => Boolean(java25Runtime.value))

let autoPickedJava189 = ''

onMounted(() => {
  if (props.creationMode === 'frost-client') {
    setUseFrostClient(true, fabricVersions.value)
  } else if (props.creationMode === 'official') {
    setUseFrostClient(false, fabricVersions.value)
  } else if (!props.creationMode) {
    enableFrostClientDefault(fabricVersions.value)
  }
})

watch(() => props.creationMode, (mode) => {
  if (mode === 'frost-client') {
    setUseFrostClient(true, fabricVersions.value)
  } else if (mode === 'official') {
    setUseFrostClient(false, fabricVersions.value)
  }
})

watch([isManual, () => data.edition], ([manual, edition]) => {
  if (manual && edition === 'java' && useFrostClient.value) {
    selectFrostClientVersion(data.runtime.minecraft, fabricVersions.value)
  }
})

watch(
  [isManual, () => data.edition, useFrostClient, () => data.runtime.minecraft, java25Runtime],
  ([manual, edition, enabled, mc, j25]) => {
    const needsJava25 = manual && edition === 'java' && enabled && mc === '1.8.9'
    if (needsJava25) {
      if (!data.java && j25) {
        data.java = j25.path
        autoPickedJava189 = j25.path
      }
    } else if (autoPickedJava189 && data.java === autoPickedJava189) {
      data.java = ''
      autoPickedJava189 = ''
    }
  },
  { immediate: true },
)

const activeProfileConfig = computed(() => {
  return PROFILE_CONFIGS[performanceProfile.value] || PROFILE_CONFIGS.performance
})

const javaItems = computed(() =>
  javas.value.map((java) => ({
    text: `Java ${java.majorVersion} (${java.version})`,
    value: java.path,
  })),
)
</script>

<style>
.java-select .v-select__selection {
  white-space: nowrap;
  overflow-x: hidden;
  overflow-y: hidden;
  max-width: 240px;
}

.link-folders--disabled {
  opacity: 0.5;
}

.oc-surface-card {
  color: var(--oc-text, inherit);
  background: var(--oc-card, rgba(var(--v-theme-surface), 0.56));
  border-color: var(--oc-border, rgba(var(--v-border-color), var(--v-border-opacity)));
}

.oc-surface-card:hover {
  border-color: var(--oc-border-hover, rgba(var(--v-theme-primary), 0.45));
}

.oc-surface-card--active {
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.14));
  border-color: var(--oc-brand, rgb(var(--v-theme-primary)));
}

.oc-surface-banner {
  color: var(--oc-text, inherit);
  background: var(--oc-card, rgba(var(--v-theme-surface), 0.45));
  border-color: var(--oc-border, rgba(var(--v-border-color), var(--v-border-opacity)));
}

.oc-frost-icon-tile {
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.18));
  color: var(--oc-brand-text, rgb(var(--v-theme-primary)));
}

.oc-brand-label {
  color: var(--oc-brand-text, rgb(var(--v-theme-primary)));
}

.oc-neutral-icon-tile {
  background: var(--oc-component, rgba(var(--v-theme-on-surface), 0.08));
  color: var(--oc-text-secondary, inherit);
}

.oc-divider {
  border-color: var(--oc-border, rgba(var(--v-border-color), var(--v-border-opacity))) !important;
}

.profile-card {
  position: relative;
}

.profile-card--selected {
  outline: 2px solid var(--oc-brand, rgb(var(--v-theme-primary)));
}

.frost-choice-card--with.frost-choice-card--selected,
.frost-choice-card--without.frost-choice-card--selected {
  outline: 2px solid var(--oc-brand, rgb(var(--v-theme-primary)));
}

.frost-client-subheader .v-list-subheader__text {
  width: 100%;
}
</style>
