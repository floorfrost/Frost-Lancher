<template>
  <!-- Install Status when installing / fixing / downloading -->
  <div
    v-if="installProgress.active"
    data-testid="launch-install-status"
    class="frost-glass-task-pill w-[272px] max-w-full cursor-pointer select-none text-slate-600 dark:text-gray-300 transition-all flex flex-col gap-1.5"
    @click="showTask()"
  >
    <div class="flex items-center justify-between gap-2 text-xs leading-tight">
      <span class="inline-flex items-center gap-1.5 font-bold text-slate-900 dark:text-white/95 shrink-0">
        <span class="h-2 w-2 rounded-full bg-sky-400 animate-pulse" aria-hidden="true" />
        <span>
          {{
            !installProgress.indeterminate && installProgress.percent !== undefined
              ? t('launch.installingPercent', { percent: installProgress.percent })
              : `${t('launch.installing')}...`
          }}
        </span>
      </span>
      <span class="tabular-nums text-[11px] font-medium text-slate-600 dark:text-white/75 truncate">
        {{ progressMetaText }}
      </span>
    </div>

    <v-progress-linear
      rounded
      color="primary"
      :indeterminate="installProgress.indeterminate"
      :model-value="installProgress.percent ?? 0"
      height="6"
    />

    <span
      v-shared-tooltip="() => installWhatText"
      class="truncate text-[11px] font-medium text-slate-700 dark:text-white/80 leading-tight"
    >
      {{ installWhatText }}
    </span>
  </div>
  <!-- Launch Button Status Menu -->
  <v-menu
    v-else
    v-model="showMenu"
    offset-y
    left
    transition="scroll-y-transition"
    :top="inFoucsMode"
    :bottom="!inFoucsMode"
  >
    <template #activator="{ props }">
      <div
        v-bind="props"
        class="frost-glass-status-pill flex items-center justify-center cursor-pointer select-none"
        @mouseenter="onMouseEnter"
        @mouseleave="onMouseLeave"
      >
        <Transition name="frost-status-swap" mode="out-in">
          <HomeLaunchButtonStatusItem
            :key="menuItems[0]?.title || 'status'"
            class="flex-shrink-1 flex-grow-0"
            :active="active || showMenu"
            :item="menuItems[0]"
          />
        </Transition>
      </div>
    </template>
    <div
      v-show="menuItems.length > 1"
      class="select-none"
      @mouseenter="$emit('mouseenter', $event)"
      @mouseleave="$emit('mouseleave', $event)"
    >
      <v-list
        nav
        color="rgba(0,0,0,0.5)"
      >
        <template v-for="(item, index) in menuItems.slice(1)" :key="index">
          <HomeLaunchButtonStatusItem
            :item="item"
            :active="true"
            @mouseenter="onMouseEnter"
            @mouseleave="onMouseLeave"
          />
        </template>
      </v-list>
    </div>
  </v-menu>
</template>
<script lang="ts" setup>
import { kLaunchButton } from '@/composables/launchButton'
import { useLocalizedTaskFunc } from '@/composables/task'
import { useDialog } from '@/composables/dialog'
import { useInFocusMode } from '@/composables/uiLayout'
import { vSharedTooltip } from '@/directives/sharedTooltip'
import { injection } from '@/util/inject'
import { getExpectedSize } from '@/util/size'
import HomeLaunchButtonStatusItem from './HomeLaunchButtonStatusItem.vue'

defineProps<{ active?: boolean }>()

// Install status
const { t } = useI18n()
const { loading, menuItems, installProgress } = injection(kLaunchButton)
const localizeTask = useLocalizedTaskFunc()
const { show: showTask } = useDialog('task')

const localizedTask = computed(() =>
  installProgress.value.task ? localizeTask(installProgress.value.task) : undefined,
)

const installWhatText = computed(() => {
  const info = localizedTask.value
  if (!info) {
    return installProgress.value.preparingLabel
  }
  if (info.subtitle && info.subtitle !== info.title) {
    return `${info.title} · ${info.subtitle}`
  }
  return info.title || installProgress.value.preparingLabel
})

const progressMetaText = computed(() => {
  const p = installProgress.value
  if (p.totalBytes > 0) {
    const sizeText = `${getExpectedSize(p.progressBytes)} / ${getExpectedSize(p.totalBytes)}`
    if (p.speed > 0) {
      return `${sizeText} · ${getExpectedSize(p.speed)}/s`
    }
    return sizeText
  }
  return ''
})

// Launch button status menu
const inFoucsMode = useInFocusMode()

let handle: any
const showMenu = ref(false)

function onMouseEnter() {
  if (handle) clearTimeout(handle)
  if (loading.value) return
  showMenu.value = true
}

function onMouseLeave() {
  if (handle) clearTimeout(handle)
  handle = setTimeout(() => {
    showMenu.value = false
  }, 100)
}
</script>

<style scoped>
.frost-glass-status-pill {
  padding: 6px 16px;
  background: var(--frost-pill-bg);
  backdrop-filter: blur(20px) saturate(190%);
  -webkit-backdrop-filter: blur(20px) saturate(190%);
  border: 1px solid var(--frost-glass-border);
  border-radius: 9999px;
  box-shadow: var(--frost-glass-shadow);
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
}

.frost-glass-status-pill:hover {
  transform: translate3d(0, -1px, 0);
  background: var(--frost-pill-hover-bg);
  border-color: rgba(56, 189, 248, 0.65);
  box-shadow: 0 8px 24px -4px rgba(14, 165, 233, 0.22), 0 0 16px rgba(56, 189, 248, 0.18);
}

.frost-glass-status-pill:active {
  transform: scale(0.97);
}

.frost-glass-task-pill {
  padding: 6px 16px;
  background: var(--frost-pill-bg);
  backdrop-filter: blur(20px) saturate(190%);
  -webkit-backdrop-filter: blur(20px) saturate(190%);
  border: 1px solid var(--frost-glass-border);
  border-radius: 12px;
  box-shadow: var(--frost-glass-shadow);
}
</style>

<style>
html[data-motion-tier='lite'] .frost-glass-status-pill,
html[data-motion-tier='lite'] .frost-glass-task-pill {
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
</style>
