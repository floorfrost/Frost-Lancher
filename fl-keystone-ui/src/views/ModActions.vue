<template>
  <div
    v-roving-tabindex
    role="toolbar"
    aria-orientation="horizontal"
    :aria-label="t('mod.name', 2)"
    class="flex items-center justify-end gap-2"
  >
    <button
      v-if="i18nEnabled"
      v-shared-tooltip="() => 'Alt'"
      type="button"
      class="oc-btn-secondary w-10 h-10 p-0 inline-flex items-center justify-center cursor-pointer"
      :class="{ '!border-[var(--oc-brand)] !text-[var(--oc-brand)]': isEnabledState }"
      :aria-pressed="isEnabledState"
      aria-label="Translate"
      @click="isEnabledState = !isEnabledState"
    >
      <v-icon size="19">translate</v-icon>
    </button>
    <button
      v-shared-tooltip="() => t('mod.showDirectory')"
      type="button"
      data-testid="mods-open-folder"
      class="oc-btn-secondary w-10 h-10 p-0 inline-flex items-center justify-center cursor-pointer"
      :aria-label="t('mod.showDirectory')"
      @click="showDirectory(path)"
    >
      <v-icon size="19">folder</v-icon>
    </button>
  </div>
</template>
<script lang="ts" setup>
import { useAutoI18nEnabled, useService } from '@/composables'
import { kInstance } from '@/composables/instance'
import { kLocalizedContent } from '@/composables/localizedContent'
import { vRovingTabindex } from '@/directives/rovingTabindex'
import { vSharedTooltip } from '@/directives/sharedTooltip'
import { injection } from '@/util/inject'
import { InstanceModsServiceKey } from '@xmcl/runtime-api'

const i18nEnabled = useAutoI18nEnabled()
const { showDirectory } = useService(InstanceModsServiceKey)
const { path } = injection(kInstance)
const { isEnabledState } = injection(kLocalizedContent)
const { t } = useI18n()
</script>
