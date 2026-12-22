<template>
  <div class="min-h-[420px]">
    <Transition name="fade-transition" mode="out-in">
      <v-virtual-scroll
        v-if="content === '' && files.length !== 0"
        :key="0"
        class="visible-scroll oc-log-list h-full max-h-[70vh] overflow-auto select-none px-5 py-4"
        :bench="10"
        :items="files.map((name, index) => ({ name, id: `${name}-${index}` }))"
        :item-height="60"
      >
        <template #default="{ item }">
          <div class="pb-2">
            <HomeLogDialogTabItem
              :source="item"
              :is-crash="!log"
              :open-file="openFile"
              :remove-file="removeFile"
              :show-file="showFile"
              :disabled="pending"
            />
          </div>
        </template>
      </v-virtual-scroll>
      <div v-else-if="content === '' && files.length === 0" :key="2" class="h-[420px] px-6">
        <div class="flex h-full flex-col items-center justify-center gap-3 text-center">
          <template v-if="!pending">
            <div class="oc-log-empty-icon" aria-hidden="true">
              <v-icon size="28">{{ log ? 'description' : 'bug_report' }}</v-icon>
            </div>
            <div class="text-sm font-medium text-[var(--oc-text-secondary)]">
              {{ t('logsCrashes.placeholder') }}
            </div>
          </template>
          <v-progress-circular v-else :size="56" color="primary" indeterminate />
        </div>
      </div>
      <div
        v-else
        :key="1"
        class="log-viewer flex flex-col overflow-hidden"
      >
        <div class="log-viewer__header flex items-center gap-2.5 px-4 py-2.5">
          <button
            v-shared-tooltip="() => t('shared.back')"
            type="button"
            class="oc-btn-secondary h-8 w-8 inline-flex items-center justify-center cursor-pointer"
            :aria-label="t('shared.back')"
            @click="goBack"
          >
            <v-icon size="18">arrow_back</v-icon>
          </button>
          <v-icon size="18" class="text-[var(--oc-brand)]">{{ log ? 'description' : 'bug_report' }}</v-icon>
          <span class="font-medium text-sm text-[var(--oc-text)] truncate flex-1">{{ showedFile }}</span>
          <button
            v-shared-tooltip="() => t('logsCrashes.showFile')"
            type="button"
            class="oc-btn-ghost h-8 w-8 inline-flex items-center justify-center cursor-pointer"
            :aria-label="t('logsCrashes.showFile')"
            @click="showFile(showedFile)"
          >
            <v-icon size="17">folder_open</v-icon>
          </button>
          <button
            v-shared-tooltip="() => copied ? t('shared.copied') : t('shared.copy')"
            type="button"
            class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            :class="{ 'is-copied': copied }"
            @click="copyContent"
          >
            <v-icon size="15">{{ copied ? 'check' : 'content_copy' }}</v-icon>
            <span>{{ copied ? t('shared.copied') : t('shared.copy') }}</span>
          </button>
        </div>
        <LogView v-if="log" class="visible-scroll h-[62vh] overflow-hidden" :logs="logs" />
        <div v-else class="grid grid-cols-12 gap-4 p-4 h-[62vh] overflow-hidden">
          <pre
            class="visible-scroll col-span-12 lg:col-span-8 overflow-auto p-4 m-0 text-xs leading-relaxed log-pre min-w-0 min-h-0 max-h-full"
            >{{ content }}</pre
          >
          <div class="oc-crash-ai-panel visible-scroll col-span-12 lg:col-span-4 min-w-0 min-h-0 max-h-full overflow-auto">
            <AppCrashAIHint :useCNAI="useCNAI" :getPrompt="getPrompt" :getAgentPrompt="getAgentPrompt" @close="hideDialog" />
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script lang="ts" setup>
import { parseLog } from '@/util/log'
import LogView from '@/components/LogView.vue'
import HomeLogDialogTabItem from './HomeLogDialogTabItem.vue'
import AppCrashAIHint from '@/components/AppCrashAIHint.vue'
import { kEnvironment } from '@/composables/environment'
import { kInstance } from '@/composables/instance'
import { kSettingsState } from '@/composables/setting'
import { useDialog } from '@/composables/dialog'
import { getCrashPrompt, getCrashAgentPrompt, toVirtualInstancePath } from '@/util/crashPrompt'
import { injection } from '@/util/inject'
import { vSharedTooltip } from '@/directives/sharedTooltip'

const props = defineProps<{
  files: string[]
  log?: boolean
  getFileContent(file: string): Promise<string>
  getLaunchId?(file: string): Promise<string | undefined>
  removeFile(file: string): Promise<void>
  showFile(file: string): void
  visible: boolean
  refreshing: boolean
}>()

const { t } = useI18n()
const { hide: hideDialog } = useDialog('log')
const { path } = injection(kInstance)
const content = ref('')
const loading = ref(false)
const showedFile = ref('')
const launchId = ref('')
const goBack = () => {
  content.value = ''
  showedFile.value = ''
  launchId.value = ''
}
const openFile = async (name: string) => {
  loading.value = true
  showedFile.value = name
  const [nextContent, nextLaunchId] = await Promise.all([
    props.getFileContent(name),
    props.getLaunchId?.(name).catch(() => undefined) ?? Promise.resolve(undefined),
  ]).finally(() => {
    loading.value = false
  })
  content.value = nextContent
  launchId.value = nextLaunchId ?? ''
}
const pending = computed(() => props.refreshing || loading.value)
const logs = computed(() => {
  const lines = content.value.split(/[\r?\n]/g)
  const logLines = [] as string[]
  for (const line of lines) {
    if (line.startsWith('[')) {
      logLines.push(line)
    } else {
      logLines[logLines.length - 1] += '\n' + line
    }
  }
  return logLines.map(parseLog)
})

const copied = ref(false)
function copyContent() {
  windowController.writeClipboard(content.value)
  copied.value = true
  setTimeout(() => {
    copied.value = false
  }, 2000)
}

const env = injection(kEnvironment)
const useCNAI = computed(() => {
  return env.value?.gfw || env.value?.region === 'zh-CN'
})

const { state } = injection(kSettingsState)
function getPrompt(raw?: boolean) {
  if (raw) {
    return content.value
  }
  return getCrashPrompt(useCNAI.value, content.value, '', state.value?.locale || 'en-US')
}
function getAgentPrompt() {
  const currentPath = showedFile.value || ''
  if (!currentPath) return getCrashAgentPrompt(content.value, '')

  const virtualDir = props.log ? 'logs' : 'crash-reports'

  const currentFilePath = toVirtualInstancePath(`${path.value}/${currentPath}`, path.value)
  const virtualPath = currentFilePath === currentPath
    ? `${virtualDir}/${currentPath}`
    : currentFilePath

  return getCrashAgentPrompt(content.value, '', virtualPath, undefined, launchId.value || undefined)
}

watch(
  () => props.visible,
  (v) => {
    if (!v) {
      goBack()
    }
  },
)
</script>

<style scoped>
.oc-log-list {
  background: var(--oc-page, #11171c);
}

.oc-log-empty-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  border-radius: calc(14px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated, #151c22);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  color: var(--oc-text-secondary, #8a91a6);
}

.log-viewer__header {
  background: var(--oc-page-elevated, #151c22);
  border-bottom: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
}

.oc-btn-secondary.is-copied {
  color: #34d399;
  border-color: rgba(52, 211, 153, 0.45);
}

.log-pre {
  background: var(--oc-component, #1e2730);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  color: var(--oc-text, inherit);
  font-family: var(--oc-font-mono, monospace);
  white-space: pre-wrap;
  word-break: break-word;
}

.oc-crash-ai-panel {
  background: var(--oc-page-elevated, #151c22);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  padding: 16px;
}
</style>
