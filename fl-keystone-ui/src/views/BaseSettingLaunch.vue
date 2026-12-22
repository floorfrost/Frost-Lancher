<template>
  <SettingCard :title="t('setting.minecraftOptions')" icon="videogame_asset">
    <SettingItemCheckbox
      :model-value="!!isGameOptionsLinkedCache"
      :disabled="isGameOptionsLinkedCache === undefined"
      :title="t('instance.useSharedOptions')"
      :description="t('instance.useSharedOptionsDesc')"
      @update:model-value="
        !isGameOptionsLinkedCache
          ? show('options.txt')
          : unlinkGameOptions(path).then(() => mutateOptions())
      "
    />

    <v-divider class="my-3" />

    <SettingItemCheckbox
      v-model="syncGameLanguage"
      :title="t('instanceSetting.syncGameLanguage')"
      :description="t('instanceSetting.syncGameLanguageDescription')"
    >
      <BaseSettingGlobalLabel
        :global="isGlobalSyncGameLanguage"
        @clear="resetSyncGameLanguage"
      />
    </SettingItemCheckbox>

    <v-divider class="my-4" />

    <BaseSettingResolution />

    <v-divider class="my-4" />

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div>
        <div class="font-weight-medium mb-2 flex items-center">
          <v-icon start size="small">play_arrow</v-icon>
          {{ t("instance.preExecCommand") }}
          <BaseSettingGlobalLabel
            :global="isGlobalPreExecuteCommand"
            @clear="resetPreExecuteCommand"
            @click="gotoSetting"
          />
        </div>
        <v-text-field
          v-model="preExecuteCommand"
          variant="outlined"
          density="compact"
          hide-details
          :placeholder="t('instance.preExecCommandHint')"
        />
      </div>
      <div>
        <div class="font-weight-medium mb-2 flex items-center">
          <v-icon start size="small">tune</v-icon>
          {{ t("instance.mcOptions") }}
          <BaseSettingGlobalLabel
            :global="isGlobalMcOptions"
            @clear="resetMcOptions"
            @click="gotoSetting"
          />
        </div>
        <v-text-field
          v-model="mcOptions"
          variant="outlined"
          density="compact"
          hide-details
          :placeholder="t('instance.mcOptionsHint')"
        />
      </div>
    </div>
  </SettingCard>

  <SettingCard :title="t('instance.launchArguments')" icon="preview">
    <div class="flex flex-wrap items-center gap-2">
      <span class="font-weight-medium">{{ t('shared.server') }}</span>
      <v-divider vertical class="mx-1" />
      <v-btn
        :disabled="!serverVersionId"
        icon
        variant="text"
        density="comfortable"
        size="small"
        @click="copyToClipboard('server')"
      >
        <v-icon v-if="!copiedServer">content_copy</v-icon>
        <v-icon v-else color="primary">check</v-icon>
      </v-btn>
      <v-btn
        :disabled="!serverVersionId"
        icon
        variant="text"
        density="comfortable"
        size="small"
        @click="showPreview('server')"
      >
        <v-icon>print</v-icon>
      </v-btn>
      <span class="mx-2" />
      <span class="font-weight-medium">{{ t('shared.client') }}</span>
      <v-divider vertical class="mx-1" />
      <v-btn
        :disabled="!versionId"
        icon
        variant="text"
        density="comfortable"
        size="small"
        @click="copyToClipboard('client')"
      >
        <v-icon v-if="!copiedClient">content_copy</v-icon>
        <v-icon v-else color="primary">check</v-icon>
      </v-btn>
      <v-btn
        :disabled="!versionId"
        icon
        variant="text"
        density="comfortable"
        size="small"
        @click="showPreview('client')"
      >
        <v-icon>print</v-icon>
      </v-btn>
    </div>
  </SettingCard>

  <v-dialog v-model="isPreviewShown" :width="720">
    <div class="oc-launch-args-dialog flex max-h-[85vh] flex-col overflow-hidden">
      <div class="oc-launch-args-dialog__header flex items-center justify-between gap-3 px-5 py-3.5">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="oc-launch-args-dialog__icon">
            <v-icon size="18">terminal</v-icon>
          </div>
          <span class="text-[15px] font-semibold text-[var(--oc-text)] truncate">
            {{ t('instance.launchArguments') }}
          </span>
          <span class="oc-launch-args-dialog__count font-mono">
            {{ preview.length }}
          </span>
        </div>
        <div class="flex items-center gap-1.5">
          <button
            v-shared-tooltip="() => previewCopied ? 'Copied' : 'Copy'"
            type="button"
            class="oc-btn-secondary h-8 w-8 inline-flex items-center justify-center cursor-pointer"
            @click="copyPreview"
          >
            <v-icon size="16">{{ previewCopied ? 'check' : 'content_copy' }}</v-icon>
          </button>
          <button
            type="button"
            class="oc-btn-ghost h-8 w-8 inline-flex items-center justify-center cursor-pointer"
            @click="isPreviewShown = false"
          >
            <v-icon size="18">close</v-icon>
          </button>
        </div>
      </div>

      <div class="oc-launch-args-dialog__body visible-scroll flex-1 overflow-auto p-3 font-mono text-xs">
        <div
          v-for="(arg, i) in preview"
          :key="i"
          class="oc-launch-args-dialog__row group flex items-start gap-3 px-2.5 py-1.5 transition-colors"
        >
          <span
            class="select-none text-right opacity-50"
            style="min-width: 2.5rem"
          >{{ i + 1 }}</span>
          <span
            class="break-all leading-relaxed"
            :style="{ color: argColor(arg) }"
          >{{ arg }}</span>
        </div>
      </div>
    </div>
  </v-dialog>
  <v-dialog v-model="model" width="440">
    <v-card>
      <v-card-item>
        <template #prepend>
          <v-avatar color="primary" variant="tonal">
            <v-icon>link</v-icon>
          </v-avatar>
        </template>
        <v-card-title class="text-base font-medium">
          {{ t('instance.linkFileTitle', { file: target }) }}
        </v-card-title>
      </v-card-item>
      <v-card-text class="pt-0 text-sm opacity-80">
        {{ t('instance.linkFileDesc', { file: target }) }}
      </v-card-text>
      <v-card-actions class="px-4 pb-4">
        <v-btn variant="text" @click="cancel">
          {{ t('shared.cancel') }}
        </v-btn>
        <v-spacer />
        <v-btn
          color="primary"
          variant="flat"
          rounded="pill"
          prepend-icon="link"
          @click="confirm"
        >
          {{ t('shared.yes') }}
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script lang="ts" setup>
import SettingCard from '@/components/SettingCard.vue'
import SettingItemCheckbox from '@/components/SettingItemCheckbox.vue'
import { useService } from '@/composables'
import { useSimpleDialog } from '@/composables/dialog'
import { kInstance } from '@/composables/instance'
import { vSharedTooltip } from '@/directives/sharedTooltip'
import { injection } from '@/util/inject'
import {
  InstanceOptionsServiceKey,
  LaunchException,
  isException,
} from '@xmcl/runtime-api'
import useSWRV from 'swrv'
import { InstanceEditInjectionKey } from '../composables/instanceEdit'
import { useLaunchPreview } from '../composables/launchPreview'
import { useNotifier } from '../composables/notifier'
import BaseSettingGlobalLabel from '@/components/BaseSettingGlobalLabel.vue'
import BaseSettingResolution from './BaseSettingResolution.vue'
import { useLaunchException } from '@/composables/launchException'
import { kInstanceVersion } from '@/composables/instanceVersion'

const { t } = useI18n()
const { preview, refresh, command, error } = useLaunchPreview()
const { notify } = useNotifier()
const {
  save,
  isGlobalMcOptions,
  resetMcOptions,
  mcOptions,
  isGlobalPreExecuteCommand,
  resetPreExecuteCommand,
  preExecuteCommand,
  syncGameLanguage,
  isGlobalSyncGameLanguage,
  resetSyncGameLanguage,
} = injection(InstanceEditInjectionKey)
const isPreviewShown = ref(false)
const previewText = computed(() => preview.value.join('\n'))
const previewCopied = ref(false)
const copyPreview = () => {
  windowController.writeClipboard(previewText.value)
  previewCopied.value = true
  setTimeout(() => { previewCopied.value = false }, 2000)
}
function argColor(arg: string) {
  if (arg.startsWith('-D') || arg.startsWith('-X')) {
    return 'rgb(var(--v-theme-info))'
  }
  if (arg.startsWith('--')) {
    return 'rgb(var(--v-theme-warning))'
  }
  if (arg.startsWith('-')) {
    return 'rgb(var(--v-theme-success))'
  }
  return undefined
}
const { push } = useRouter()

const { path } = injection(kInstance)
const { isGameOptionsLinked, linkGameOptions, unlinkGameOptions } =
  useService(InstanceOptionsServiceKey)

const { data: isGameOptionsLinkedCache, mutate: mutateOptions } = useSWRV(
  computed(() => `${path.value}/options.txt`),
  (key) => isGameOptionsLinked(key.substring(0, key.lastIndexOf('/'))),
)

const { model, show, target, confirm, cancel } = useSimpleDialog<'options.txt'>(
  (type) => {
    if (type === 'options.txt') {
      linkGameOptions(path.value).then(() => mutateOptions())
    }
  },
)

async function showPreview(side = 'client' as 'client' | 'server') {
  try {
    await save()
  } catch (e) {
    onError(e)
    notify({ level: 'error', icon: 'error', title: title.value, body: description.value })
    return
  }
  await refresh(side)
  if (!error.value) {
    isPreviewShown.value = true
  } else {
    if (isException(LaunchException, error.value)) {
      onException(error.value.exception)
    } else {
      onError(error.value)
    }
    notify({ level: 'error', icon: 'error', title: title.value, body: description.value })
  }
}

const { versionId, serverVersionId } = injection(kInstanceVersion)
const copiedClient = ref(false)
const copiedServer = ref(false)
const title = ref('')
const description = ref('')
const unexpected = ref(false)
const extraText = ref('')
const { onError, onException } = useLaunchException(title, description, unexpected, extraText)
async function copyToClipboard(side = 'client' as 'client' | 'server') {
  try {
    await save()
  } catch (e) {
    onError(e)
    notify({ level: 'error', icon: 'error', title: title.value, body: description.value })
    return
  }
  await refresh(side)
  if (!error.value) {
    windowController.writeClipboard(command.value)
    if (side === 'client') {
      copiedClient.value = true
      setTimeout(() => {
        copiedClient.value = false
      }, 4000)
    } else {
      copiedServer.value = true
      setTimeout(() => {
        copiedServer.value = false
      }, 4000)
    }
  } else {
    if (isException(LaunchException, error.value)) {
      onException(error.value.exception)
    } else {
      onError(error.value)
    }
    notify({ level: 'error', icon: 'error', title: title.value, body: description.value })
  }
}
const gotoSetting = () => {
  push('/setting')
}
</script>

<style scoped>
.oc-launch-args-dialog {
  background: var(--oc-page, #11171c);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  border-radius: calc(14px * var(--oc-radius-scale, 1));
  box-shadow: 0 24px 60px -12px rgba(0, 0, 0, 0.6);
  color: var(--oc-text, inherit);
}

.oc-launch-args-dialog__header {
  background: var(--oc-page-elevated, #151c22);
  border-bottom: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
}

.oc-launch-args-dialog__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: calc(7px * var(--oc-radius-scale, 1));
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.18));
  color: var(--oc-brand, rgb(var(--v-theme-primary)));
}

.oc-launch-args-dialog__count {
  padding: 2px 8px;
  border-radius: 9999px;
  background: var(--oc-component, #1e2730);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  font-size: 11px;
  font-weight: 600;
  color: var(--oc-text-secondary, rgba(var(--v-theme-on-surface), 0.7));
}

.oc-launch-args-dialog__body {
  background: var(--oc-page, #11171c);
}

.oc-launch-args-dialog__row {
  border-radius: calc(6px * var(--oc-radius-scale, 1));
}

.oc-launch-args-dialog__row:hover {
  background: var(--oc-ghost, rgba(255, 255, 255, 0.05));
}
</style>

<style>
.v-textarea.v-text-field--enclosed .v-text-field__slot textarea {
  word-break: break-all;
}
</style>
