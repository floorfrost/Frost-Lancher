import type { Ref } from 'vue'
import { useService } from '@/composables'
import { HorizonInstalledMod, HorizonServiceKey } from '@xmcl/runtime-api'

/**
 * Subscribe to installed Horizon `.hmod` packages for the active instance path.
 */
export function useHorizonModsSummary(isHorizon: Ref<boolean>, instancePath: Ref<string>) {
  const { getInstalledMods, on, removeListener } = useService(HorizonServiceKey)
  const horizonMods = ref<HorizonInstalledMod[]>([])
  const horizonEnabledMods = computed(() => horizonMods.value.filter((mod) => mod.enabled))

  async function refreshHorizonMods() {
    if (!isHorizon.value || !instancePath.value) {
      horizonMods.value = []
      return
    }
    horizonMods.value = await getInstalledMods(instancePath.value).catch(() => [])
  }

  function onHorizonModsChanged(event: { instancePath: string }) {
    if (event.instancePath === instancePath.value) {
      void refreshHorizonMods()
    }
  }

  watch([isHorizon, instancePath], () => {
    void refreshHorizonMods()
  }, { immediate: true })

  onMounted(() => {
    on('horizon-mods-changed', onHorizonModsChanged)
  })

  onUnmounted(() => {
    removeListener('horizon-mods-changed', onHorizonModsChanged)
  })

  return {
    horizonMods,
    horizonEnabledMods,
    refreshHorizonMods,
  }
}
