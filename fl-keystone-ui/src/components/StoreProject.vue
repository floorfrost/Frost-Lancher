<template>
  <div
    v-if="!project"
    class="flex w-full flex-col gap-4 overflow-auto p-4 lg:flex-row select-none"
  >
    <v-progress-linear
      class="absolute left-0 top-0 z-10 m-0 p-0"
      :active="refreshing"
      height="3"
      :indeterminate="true"
    />
    <ErrorView
      class="h-full"
      :error="error"
    />
  </div>
  <div
    v-else
    class="relative flex-1 min-h-0 h-full w-full flex flex-col overflow-hidden"
  >
    <v-progress-linear
      class="absolute left-0 top-0 z-10 m-0 p-0"
      :active="refreshing"
      height="3"
      :indeterminate="true"
    />
    <StoreProjectOneClient
      :project="project"
      :members="members"
      :loading-members="loadingMembers"
      :team-error="teamError"
      :versions="versions"
      :installing="installing || !!installDialog"
      :installed="installed"
      :content-type="resolvedContentType"
      @install="onInstall"
      @install-version="onInstallVersion"
      @open="onOpen"
    />
    <StoreProjectInstallVersionDialog
      v-model="installDialog"
      :versions="versions || []"
      :get-version-detail="getVersionDetail"
      @load="emit('load')"
      @install="onInstallVersion"
    />
  </div>
</template>
<script lang="ts" setup>
import ErrorView from '@/components/ErrorView.vue'
import StoreProjectInstallVersionDialog, { StoreProjectVersion, StoreProjectVersionDetail } from './StoreProjectInstallVersionDialog.vue'
import type { TeamMember } from './StoreProjectMembers.vue'
import StoreProjectOneClient from './StoreProjectOneClient.vue'
import { CategoryChipProps } from './CategoryChip.vue'
import { useGamepadAction } from '@/composables/gamepad'
import { resolveStoreProjectType } from '@/composables/useOneClientStoreInstall'
import type { StoreProjectType } from '@/composables/useSearchedItems'

export interface StoreProject {
  id: string
  title: string
  iconUrl: string | undefined
  url: string
  description: string
  categories: Array<CategoryChipProps>
  downloads: number
  follows: number
  createDate: string
  updateDate: string
  links: Array<{ url: string; name: string }>
  info: Array<{ name: string; value: string; url?: string; icon?: string }>
  htmlDescription?: string
  localizedTitle?: string
  localizedDescription?: string
  gallery: Array<{
    rawUrl?: string
    url: string
    description: string
  }>
}

const props = defineProps<{
  project?: StoreProject
  refreshing: boolean
  error: any

  members: TeamMember[]
  loadingMembers: boolean
  teamError: any

  versions: StoreProjectVersion[]

  installed?: boolean
  installing?: boolean
  contentType?: StoreProjectType

  getVersionDetail: (version: StoreProjectVersion) => Promise<StoreProjectVersionDetail>
}>()

const route = useRoute()
const resolvedContentType = computed<StoreProjectType>(() =>
  props.contentType || resolveStoreProjectType(route.query.type),
)

const emit = defineEmits<{
  (event: 'install', version: StoreProjectVersion): void
  (event: 'open'): void
  (event: 'load'): void
}>()

const installDialog = ref(route.query.install === '1')
const onInstall = () => {
  installDialog.value = true
}
const onOpen = () => {
  emit('open')
}
const onInstallVersion = (v: StoreProjectVersion) => {
  installDialog.value = false
  emit('install', v)
}

// Gamepad X installs the project (opens the version picker).
const { t } = useI18n()
useGamepadAction('X', {
  label: () => t('shared.install'),
  handler: onInstall,
})
</script>
