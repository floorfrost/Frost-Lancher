<template>
  <div
    ref="scrollElement"
    class="overflow-auto max-h-[70vh] px-[24px] pt-[24px] pb-[16px]"
  >
    <v-form
      :model-value="valid"
      class="z-1 relative"
      @update:model-value="onUpdate($event !== false)"
    >
      <div class="grid grid-cols-4 gap-4 mb-4">
        <v-text-field
          v-model="content.name"
          data-testid="add-instance-name"
          variant="outlined"
          autofocus
          :class="content.edition === 'bedrock' ? 'col-span-4' : 'col-span-2'"
          :loading="loading"
          :disabled="loading"
          persistent-hint
          persistent-placeholder
          :hint="t('instance.nameHint')"
          :placeholder="placeHolderName"
          :label="t('shared.name')"
          :rules="nameRules"
          required
        />
        <v-text-field
          v-if="content.edition !== 'bedrock'"
          v-model="content.author"
          :loading="loading"
          :disabled="loading"
          variant="outlined"
          class="col-span-2"
          persistent-hint
          :hint="t('modpack.authorHint')"
          :label="t('shared.author')"
        />
        <v-text-field
          v-model="content.description"
          :loading="loading"
          :disabled="loading"
          class="col-span-4"
          variant="outlined"
          persistent-hint
          :hint="t('modpack.descriptionHint')"
          :label="t('shared.description')"
        />
      </div>
    </v-form>

    <!-- Per-Instance Background Selector (25 royalty-free voxel presets + custom image) -->
    <div class="relative z-1 mb-4 rounded-xl border border-black/10 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.03] p-4">
      <div class="flex items-center justify-between gap-2 mb-3">
        <div class="flex items-center gap-2">
          <v-icon size="18" color="primary">wallpaper</v-icon>
          <span class="text-sm font-bold">Instance Background</span>
        </div>
        <span class="text-[11px] text-medium-emphasis">
          Shown behind Home & version card
        </span>
      </div>
      <InstanceBackgroundPicker
        :model-value="backgroundChoice"
        :instance-name-preview="content.name || placeHolderName"
        :subtitle-preview="`Minecraft ${content.runtime.minecraft || 'Latest'}`"
        :minecraft-version="content.runtime.minecraft"
        :edition="content.edition"
        :allow-global="false"
        @update:model-value="onUpdateBackground"
      />
    </div>

    <StepperAdvanceContent
      v-if="content.edition !== 'bedrock'"
      :valid="valid"
      :creation-mode="creationMode"
      class="z-1 relative"
      @update:valid="onUpdate"
    />
    <slot name="collection" />
    <v-list-subheader v-if="loading || error || files.length > 0">
      {{ t('instanceTemplate.preview') }}
    </v-list-subheader>
    <v-skeleton-loader
      v-if="loading"
      type="list-item-avatar-two-line,list-item-avatar-two-line,list-item-avatar-two-line,list-item-avatar-two-line,list-item-avatar-two-line"
    />
    <ErrorView
      v-else-if="error"
      class="px-7"
      :error="error"
      no-refresh
    />
    <InstanceManifestFileTree
      v-else
      :model-value="[]"
      :scroll-element="scrollElement"
    />
  </div>
</template>

<script lang=ts setup>
import { provideFileNodes } from '@/composables/instanceFileNodeData'
import { kInstances } from '@/composables/instances'
import { basename } from '@/util/basename'
import { injection } from '@/util/inject'
import { required } from '@/util/props'
import { kInstanceCreation } from '../composables/instanceCreation'
import { getEffectiveInstanceName, validateInstanceName } from '@/util/instanceName'
import type { InstanceBackgroundChoice } from '@/composables/instanceBackgroundPresets'
import ErrorView from './ErrorView.vue'
import InstanceBackgroundPicker from './InstanceBackgroundPicker.vue'
import InstanceManifestFileTree from './InstanceManifestFileTree.vue'
import StepperAdvanceContent from './StepperAdvanceContent.vue'

defineProps({
  valid: required(Boolean),
  creationMode: {
    type: String as () => 'frost-client' | 'official' | 'import' | undefined,
    default: undefined,
  },
})
const emit = defineEmits(['update:valid'])
const { t } = useI18n()
const { data: content, files, loading, error, placeHolderName, backgroundChoice } = injection(kInstanceCreation)
const { instances } = injection(kInstances)

const nameValidationErrors: Record<string, string> = {
  invalidChars: 'instance.nameInvalidChars',
  reservedName: 'instance.nameReservedName',
  pathTraversal: 'instance.namePathTraversal',
  whitespaceOnly: 'instance.nameWhitespaceOnly',
  trailingDotOrSpace: 'instance.nameTrailingDotOrSpace',
}
const nameRules = computed(() => [
  (v: any) => {
    const effectiveName = getEffectiveInstanceName(v, placeHolderName.value)
    if (!effectiveName) return t('instance.nameWhitespaceOnly')
    return !instances.value.some(i => i.name === effectiveName) || t('instance.duplicatedName')
  },
  (v: any) => {
    if (!v) return true // empty is allowed, will use placeholder
    const result = validateInstanceName(v)
    if (result === true) return true
    return t(nameValidationErrors[result] ?? 'instance.nameInvalidChars')
  },
  (v: any) => !/\p{Script=Cyrillic}/u.test(v) || t('instance.nameNoCyrillic'),
])

const scrollElement = ref<HTMLElement | null>(null)

const onUpdate = ($event: any) => {
  emit('update:valid', $event)
}

const onUpdateBackground = (choice: InstanceBackgroundChoice) => {
  backgroundChoice.value = choice
}

provideFileNodes(computed(() => files.value.map(f => ({
  path: f.path,
  name: basename(f.path, '/'),
  size: f.size ?? 0,
})) ?? []))

</script>
