<template>
  <div>
    <!-- Mod Loader Selection -->
    <div class="text-xs font-semibold uppercase tracking-wider text-[var(--oc-text-secondary)] my-3">{{ t('modrinth.categories.modloader') }}</div>
    <div class="flex flex-wrap gap-2.5 mb-5 items-center justify-center">
      <button
        v-for="loader in loaders"
        :key="loader.id"
        v-shared-tooltip="() => loader.id === 'horizon' && !hasMinecraftLicense ? t('horizon.onlineAccountLockTooltip') : undefined"
        type="button"
        :data-testid="`modloader-tab-${loader.id}`"
        class="oc-modloader-tile relative flex-1 min-w-[82px] max-w-[120px] flex flex-col items-center justify-center py-3.5 px-2 cursor-pointer transition-all"
        :class="{ 'is-active': currentTab === loader.id }"
        data-gamepad-focusable
        @click="selectLoader(loader.id)"
      >
        <v-icon
          v-if="loader.id === 'horizon' && !hasMinecraftLicense"
          data-testid="modloader-horizon-lock"
          size="14"
          color="warning"
          class="absolute top-1.5 end-1.5"
        >
          lock
        </v-icon>
        <img :src="loader.icon" width="34" height="34" class="mb-2 transition-transform" />
        <span class="text-xs font-semibold">{{ loader.name }}</span>
      </button>
    </div>

    <!-- Versions -->
    <VersionInputMinecraft
      v-if="showMinecraft && currentTab !== 'horizon'"
      data-testid="version-input-minecraft"
      class="mb-4"
      :value="data.runtime.minecraft"
      :versions="versions"
      @input="onSelectMinecraft"
    />
    <v-expand-transition>
      <div v-if="currentTab !== 'vanilla'">
        <VersionInputHorizon
          v-if="currentTab === 'horizon'"
          :value="data.runtime.horizon"
          @input="onSelectHorizon"
          @minecraft="onHorizonMinecraft"
        />
        <VersionInputNeoForged
          v-else-if="currentTab === 'neoforge'"
          data-testid="version-input-neoforge"
          :value="data.runtime.neoForged"
          :minecraft="data.runtime.minecraft"
          :versions="versions"
          :auto-select-latest="autoSelectLatestOnClick"
          @input="onSelectNeoForged"
        />
        <VersionInputForge
          v-else-if="currentTab === 'forge'"
          data-testid="version-input-forge"
          :value="data.runtime.forge"
          :minecraft="data.runtime.minecraft"
          :versions="versions"
          :auto-select-latest="autoSelectLatestOnClick"
          @input="onSelectForge"
        />
        <VersionInputFabric
          v-else-if="currentTab === 'fabric'"
          data-testid="version-input-fabric"
          :value="data.runtime.fabricLoader"
          :minecraft="data.runtime.minecraft"
          :versions="versions"
          :auto-select-latest="autoSelectLatestOnClick"
          @input="onSelectFabric"
        />
        <VersionInputQuilt
          v-else-if="currentTab === 'quilt'"
          data-testid="version-input-quilt"
          :value="data.runtime.quiltLoader"
          :minecraft="data.runtime.minecraft"
          :versions="versions"
          :auto-select-latest="autoSelectLatestOnClick"
          @input="onSelectQuilt"
        />
        <VersionInputOptifine
          v-else-if="currentTab === 'optifine'"
          :value="data.runtime.optifine"
          :forge="data.runtime.forge || ''"
          :minecraft="data.runtime.minecraft"
          :versions="versions"
          :auto-select-latest="autoSelectLatestOnClick"
          @input="onSelectOptifine"
        />
        <VersionInputLabymod
          v-else-if="currentTab === 'labymod'"
          :value="data.runtime.labyMod"
          :minecraft="data.runtime.minecraft"
          :versions="versions"
          :auto-select-latest="autoSelectLatestOnClick"
          @input="onSelectLabyMod"
        />
      </div>
    </v-expand-transition>

    <VersionInputLocal
      v-if="showLocal && currentTab !== 'horizon'"
      class="mt-4"
      :value="data.version"
      :versions="versions"
      :placeholder="localPlaceholder"
      @input="onSelectLocalVersion"
    />
  </div>
</template>

<script lang=ts setup>
import VersionInputFabric from '@/components/VersionInputFabric.vue'
import VersionInputForge from '@/components/VersionInputForge.vue'
import VersionInputHorizon from '@/components/VersionInputHorizon.vue'
import VersionInputLabymod from '@/components/VersionInputLabymod.vue'
import VersionInputLocal from '@/components/VersionInputLocal.vue'
import VersionInputMinecraft from '@/components/VersionInputMinecraft.vue'
import VersionInputNeoForged from '@/components/VersionInputNeoForged.vue'
import VersionInputOptifine from '@/components/VersionInputOptifine.vue'
import VersionInputQuilt from '@/components/VersionInputQuilt.vue'
import { useInstanceEditVersions } from '@/composables/instanceEdit'
import { useHasMinecraftLicense } from '@/composables/minecraftLicense'
import { vSharedTooltip } from '@/directives/sharedTooltip'
import { BuiltinImages } from '@/constant'
import { VersionHeader } from '@xmcl/runtime-api'
import type { InstanceData, InstanceEdition } from '@xmcl/instance'
import { ref, toRef, watch } from 'vue'

const props = withDefaults(defineProps<{
  data: Pick<InstanceData, 'runtime' | 'version'> & { edition?: InstanceEdition }
  versions: VersionHeader[]
  showMinecraft?: boolean
  showLocal?: boolean
  localPlaceholder?: string
  autoSelectLatestOnClick?: boolean
}>(), {
  showMinecraft: true,
  showLocal: true,
  localPlaceholder: undefined,
  autoSelectLatestOnClick: false,
})

const { t } = useI18n()
const { hasMinecraftLicense } = useHasMinecraftLicense()

const versions = toRef(props, 'versions')

const {
  onSelectMinecraft,
  onSelectNeoForged,
  onSelectForge,
  onSelectFabric,
  onSelectQuilt,
  onSelectOptifine,
  onSelectLabyMod,
  onSelectHorizon,
  onSelectLocalVersion,
} = useInstanceEditVersions(props.data, versions)

const loaders = [
  { id: 'vanilla', name: 'Vanilla', icon: BuiltinImages.minecraft },
  { id: 'forge', name: 'Forge', icon: BuiltinImages.forge },
  { id: 'fabric', name: 'Fabric', icon: BuiltinImages.fabric },
  { id: 'quilt', name: 'Quilt', icon: BuiltinImages.quilt },
  { id: 'neoforge', name: 'NeoForged', icon: BuiltinImages.neoForged },
  { id: 'optifine', name: 'OptiFine', icon: BuiltinImages.optifine },
  { id: 'labymod', name: 'LabyMod', icon: BuiltinImages.labyMod },
  { id: 'horizon', name: 'Horizon (Rust)', icon: BuiltinImages.horizon },
]

const currentTab = ref('vanilla')
const pendingLoader = ref<string | undefined>()

watch([() => props.data.runtime, () => props.data.version, () => props.data.edition], ([rt, version, edition]) => {
  if (pendingLoader.value === currentTab.value) {
    const hasRuntimeVersion = rt.horizon || rt.labyMod || rt.quiltLoader || rt.fabricLoader || rt.neoForged || rt.forge || rt.optifine || version
    if (!hasRuntimeVersion) return
    pendingLoader.value = undefined
  }
  if (edition === 'horizon' || rt.horizon) currentTab.value = 'horizon'
  else if (rt.labyMod) currentTab.value = 'labymod'
  else if (rt.quiltLoader) currentTab.value = 'quilt'
  else if (rt.fabricLoader) currentTab.value = 'fabric'
  else if (rt.neoForged) currentTab.value = 'neoforge'
  else if (rt.forge) currentTab.value = 'forge'
  else if (rt.optifine) currentTab.value = 'optifine'
  else if (version) currentTab.value = 'local'
  else currentTab.value = 'vanilla'
}, { deep: true, immediate: true })

function clearVersionSelection() {
  props.data.runtime.forge = ''
  props.data.runtime.fabricLoader = ''
  props.data.runtime.quiltLoader = ''
  props.data.runtime.neoForged = ''
  props.data.runtime.labyMod = ''
  props.data.runtime.optifine = ''
  props.data.runtime.horizon = ''
  props.data.version = ''
}

function resetToVanilla() {
  currentTab.value = 'vanilla'
  pendingLoader.value = undefined
  clearVersionSelection()
  if ('edition' in props.data && props.data.edition === 'horizon') {
    props.data.edition = 'java'
  }
}

function onHorizonMinecraft(mcVersion: string) {
  if (currentTab.value === 'horizon' && mcVersion) {
    props.data.runtime.minecraft = mcVersion
  }
}

function selectLoader(loader: string) {
  if (loader === 'vanilla') {
    resetToVanilla()
    return
  }
  // Toggle off when clicking the already-selected loader, reverting to vanilla.
  if (currentTab.value === loader) {
    resetToVanilla()
    return
  }
  currentTab.value = loader
  pendingLoader.value = loader
  clearVersionSelection()
  if (loader === 'horizon') {
    if ('edition' in props.data) {
      props.data.edition = 'horizon'
    }
    onSelectHorizon('nightly')
    return
  }
  if ('edition' in props.data && props.data.edition === 'horizon') {
    props.data.edition = 'java'
  }
  if (loader === 'forge') {
    onSelectForge('')
  } else if (loader === 'fabric') {
    onSelectFabric('')
  } else if (loader === 'quilt') {
    onSelectQuilt('')
  } else if (loader === 'neoforge') {
    onSelectNeoForged('')
  } else if (loader === 'optifine') {
    onSelectOptifine('')
  } else if (loader === 'labymod') {
    onSelectLabyMod('')
  }
}
</script>

<style scoped>
.oc-modloader-tile {
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  background: var(--oc-component, rgba(var(--v-theme-on-surface), 0.04));
  border: 1px solid var(--oc-border, rgba(var(--v-theme-on-surface), 0.1));
  color: var(--oc-text, inherit);
}

.oc-modloader-tile:hover {
  background: var(--oc-card, rgba(var(--v-theme-on-surface), 0.08));
  border-color: var(--oc-border-hover, rgba(var(--v-theme-on-surface), 0.2));
}

.oc-modloader-tile:hover img {
  transform: scale(1.08);
}

.oc-modloader-tile.is-active {
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.18));
  border: 1.5px solid var(--oc-brand, rgb(var(--v-theme-primary)));
  color: var(--oc-text, inherit);
}
</style>
