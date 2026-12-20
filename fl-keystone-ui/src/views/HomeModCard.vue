<template>
  <HomeCard
    class="home-mods-card"
    icon="extension"
    :title="t('mod.name', 2)"
    :class="{
      dragover,
    }"
    :text="dragover ? t('mod.dropHint') : isHorizon ? t('horizon.modsInstalledCount', { count: horizonEnabledMods.length }) : t('mod.enabled', { count: enabledMods.length })"
    :icons="icons"
    :refreshing="isValidating"
    :addition-button="noAction ? undefined : { 
      icon: 'file_download',
      text: t('shared.install'),
     }"
    :button="noAction || (!isHorizon && mods.length === 0) ? undefined : {
      text: t('shared.manage'),
      icon: 'settings'
     }"
    :error="error"
    @navigate="push('/mods')"
    @navigate-addition="push('/mods?source=remote')"
    @drop="onDrop"
  />
</template>
<script lang="ts" setup>
import { kInstanceModsContext } from '@/composables/instanceMods'
import { injection } from '@/util/inject'
import HomeCard from '@/components/HomeCard.vue'
import { getDropFilePaths, kDropHandler } from '@/composables/dropHandler'
import { useService } from '@/composables'
import { BuiltinImages } from '@/constant'
import { isHorizonInstance } from '@xmcl/instance'
import { InstanceModsServiceKey } from '@xmcl/runtime-api'
import { kInstance } from '@/composables/instance'
import { useHorizonModsSummary } from '@/composables/horizonMods'

const props = defineProps<{ row: number; rowCount: number; noAction?: boolean }>()

const { mods, enabledMods, isValidating, error } = injection(kInstanceModsContext)
const { push } = useRouter()
const { t } = useI18n()

const { dragover } = injection(kDropHandler)
const { install } = useService(InstanceModsServiceKey)
const { path, instance } = injection(kInstance)
const isHorizon = computed(() => isHorizonInstance(instance.value))
const { horizonEnabledMods } = useHorizonModsSummary(isHorizon, path)

const icons = computed(() => {
  if (isHorizon.value) {
    return horizonEnabledMods.value
      .map((m) => ({ name: `${m.name || m.id}${m.version ? ` (${m.version})` : ''}`, icon: BuiltinImages.horizon }))
      .slice(0, props.row * props.rowCount)
  }
  return mods.value.filter(i => i.enabled).map((m) => ({ name: m.name + ' (' + m.version + ')', icon: m.icon }))
    .slice(0, props.row * props.rowCount)
})

function onDrop(e: DragEvent) {
  if (e.dataTransfer) {
    const filePaths = getDropFilePaths(e.dataTransfer.files)
    if (filePaths.length === 0) return
    install({
      path: path.value,
      files: filePaths,
    })
    e.preventDefault()
  }
}

</script>
