<template>
  <v-snackbar
    v-model="data.show"
    :location="isBigPicture ? 'bottom end' : 'top end'"
    :timeout="timeout"
    :color="surfaceColor"
    rounded="lg"
    :min-width="isBigPicture ? 380 : 320"
    :max-width="isBigPicture ? 540 : 480"
    elevation="8"
    class="select-none app-notifier"
    :class="{ 'app-notifier--bp': isBigPicture, [`level-${data.level}`]: !!data.level }"
  >
    <div
      class="flex items-center gap-3 py-1"
      :class="{ 'cursor-pointer': !!data.onClick }"
      @click="onNotificationClick"
    >
      <div
        v-if="data.level"
        class="level-badge flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full"
        :style="{ backgroundColor: data.level === 'info' ? 'var(--oc-brand-soft, rgba(var(--v-theme-primary), 0.18))' : `rgba(var(--v-theme-${colors[data.level]}), 0.18)` }"
      >
        <v-icon
          :color="data.level === 'info' ? undefined : colors[data.level]"
          :style="data.level === 'info' ? { color: 'var(--oc-brand-text, rgb(var(--v-theme-primary)))' } : undefined"
          size="small"
        >
          {{ icons[data.level] }}
        </v-icon>
      </div>

      <div class="min-w-0 flex-1">
        <div
          v-if="data.title"
          class="flex items-center gap-2 text-sm font-medium leading-snug"
        >
          <span class="min-w-0 truncate">{{ data.title }}</span>
          <span
            v-if="displayedCount > 1"
            class="count-badge flex-shrink-0 rounded px-1.5 py-0.5 text-xs font-semibold opacity-80"
          >
            × {{ displayedCount }}
          </span>
        </div>
        <div
          v-if="data.body"
          class="text-caption mt-1 leading-relaxed opacity-80"
        >
          {{ data.body }}
        </div>

        <div
          v-if="data.operations.length > 0"
          class="mt-3 flex flex-wrap items-center gap-2"
        >
          <v-btn
            v-for="op in data.operations"
            :key="op.text"
            :color="op.color || colors[data.level || 'info']"
            :prepend-icon="op.icon"
            size="small"
            rounded="pill"
            variant="flat"
            @click.stop="op.handler(); close()"
          >
            {{ op.text }}
          </v-btn>
        </div>
      </div>
    </div>

    <template #actions>
      <div
        v-if="isBigPicture && data.show"
        class="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/10 text-white/80 font-mono text-xs font-semibold select-none mr-1"
      >
        <v-icon size="13" color="primary">schedule</v-icon>
        <span>{{ remainingSeconds }}s</span>
      </div>
      <v-btn
        v-if="data.more"
        v-shared-tooltip="() => t('shared.next')"
        icon="arrow_right"
        variant="text"
        size="small"
        @click.stop="more"
      />
      <v-btn
        icon="close"
        variant="text"
        size="small"
        @click.stop="close"
      />
    </template>

    <!-- 10s Countdown progress bar for Big Picture -->
    <div
      v-if="isBigPicture && data.show"
      class="absolute bottom-0 left-0 right-0 h-1 bg-white/10 overflow-hidden rounded-b-2xl"
    >
      <div
        class="h-full bg-primary transition-all duration-200"
        :style="{ width: `${(remainingSeconds / 10) * 100}%` }"
      />
    </div>
  </v-snackbar>
</template>

<script lang="ts" setup>
import { vSharedTooltip } from '@/directives/sharedTooltip'
import { Level, LocalNotification, kNotificationQueue } from '../composables/notifier'
import { injection } from '@/util/inject'
import { useBigPicture } from '@/composables/bigPicture'

const { isBigPicture } = useBigPicture()

const timeout = computed(() => {
  if (isBigPicture.value) {
    return 10000
  }
  return data.level === 'error' ? -1 : 6000
})

const remainingSeconds = ref(10)
let timerInterval: any = null

function startCountdown() {
  clearCountdown()
  remainingSeconds.value = 10
  const startTime = Date.now()
  timerInterval = setInterval(() => {
    const elapsed = Date.now() - startTime
    const left = Math.max(0, Math.ceil((10000 - elapsed) / 1000))
    remainingSeconds.value = left
    if (elapsed >= 10000) {
      clearCountdown()
      close()
    }
  }, 250)
}

function clearCountdown() {
  if (timerInterval) {
    clearInterval(timerInterval)
    timerInterval = null
  }
}

const data = reactive({
  show: false,
  level: '' as Level | '',
  title: '',
  body: '',
  onClick: undefined as (() => void) | undefined,
  more: (() => { }) as ((() => void) | undefined),
  operations: [] as {
    text: string
    icon?: string
    color?: string
    handler: () => void
  }[],
})
const queue = injection(kNotificationQueue)
const queueLength = computed(() => queue.value.length)
const close = () => {
  clearCountdown()
  data.show = false
  data.onClick = undefined
  // Drop the currently-shown entry from the queue. Without this the watcher
  // below would immediately re-show the same notification.
  if (currentRef.value) {
    const idx = queue.value.indexOf(currentRef.value)
    if (idx >= 0) queue.value.splice(idx, 1)
    currentRef.value = null
  }
}
const onNotificationClick = () => {
  const handler = data.onClick
  if (!handler) return
  close()
  handler()
}
const more = () => {
  if (data.more) {
    data.more()
    close()
  }
}

// Reference to the notification object currently being shown. Held so that
// (a) new duplicates can merge into its `count` while it is still visible and
// (b) `close()` can remove it from the queue.
const currentRef = shallowRef<LocalNotification | null>(null)
// Live count from the underlying queue entry — updates reactively when the
// notifier merges more duplicates into the same record while the toast is up.
const displayedCount = computed(() => currentRef.value?.count ?? 1)

function consume() {
  // Show the most recently added notification (LIFO) but keep it in the queue
  // until the user dismisses it, so further duplicates can merge in.
  const last = queue.value[queue.value.length - 1]
  if (last) {
    currentRef.value = last
    data.level = last.level ?? ''
    data.title = last.title
    data.show = true
    data.onClick = last.onClick
    data.more = last.more
    data.body = last.body ?? ''
    data.operations = last.operations ?? []
    if (isBigPicture.value) {
      startCountdown()
    }
  }
}
watch(queueLength, (newLength, oldLength) => {
  if (newLength > oldLength && !data.show) {
    consume()
  }
})

// Pull next item from the queue when the user dismisses the current one
watch(() => data.show, (shown) => {
  if (!shown) {
    clearCountdown()
    if (queue.value.length > 0) {
      setTimeout(consume, 200)
    }
  }
})

const { t } = useI18n()

onMounted(() => {
  if (queue.value.length > 0 && !data.show) {
    consume()
  }
})
onUnmounted(() => {
  clearCountdown()
})

const icons = {
  success: 'check_circle',
  info: 'info',
  warning: 'warning',
  error: 'error',
}
const colors = {
  success: 'success',
  error: 'error',
  info: 'primary',
  warning: 'warning',
}

// Subtle surface tint based on level so the snackbar feels themed but not loud
const surfaceColor = computed(() => 'surface')
</script>

<style scoped>
.app-notifier :deep(.v-snackbar__wrapper) {
  background: var(--oc-page-elevated, var(--surface-bg, rgb(var(--v-theme-surface)))) !important;
  color: var(--oc-text, rgb(var(--v-theme-on-surface))) !important;
  backdrop-filter: blur(18px) saturate(160%);
  border: 1px solid var(--oc-border, rgba(var(--v-border-color), var(--v-border-opacity))) !important;
  border-left: 3px solid rgb(var(--v-theme-primary)) !important;
  border-radius: calc(14px * var(--oc-radius-scale, 1)) !important;
  box-shadow: var(--surface-shadow, 0 18px 40px -12px rgba(0, 0, 0, 0.55)) !important;
  /* Keep title + actions on one row; the inner content already truncates. */
  flex-wrap: nowrap;
  animation: frostToastSpring 280ms cubic-bezier(0.34, 1.42, 0.64, 1) both;
}

.app-notifier.level-error :deep(.v-snackbar__wrapper) {
  border-left-color: rgb(var(--v-theme-error)) !important;
}

.app-notifier.level-warning :deep(.v-snackbar__wrapper) {
  border-left-color: rgb(var(--v-theme-warning)) !important;
}

.app-notifier.level-success :deep(.v-snackbar__wrapper) {
  border-left-color: rgb(var(--v-theme-success)) !important;
}

@keyframes frostToastSpring {
  0% {
    opacity: 0;
    transform: translate3d(16px, -6px, 0) scale(0.94);
  }
  100% {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

.level-badge {
  animation: frostBadgePop 340ms cubic-bezier(0.34, 1.56, 0.64, 1) 80ms both;
}

@keyframes frostBadgePop {
  0% {
    transform: scale(0.6);
  }
  100% {
    transform: scale(1);
  }
}

.app-notifier :deep(.v-snackbar__content) {
  padding: 12px 14px;
  /* Allow the flex item to shrink below its intrinsic width so the actions
     column (close button) is never pushed to the next line. */
  min-width: 0;
}

.app-notifier :deep(.v-snackbar__actions) {
  flex-shrink: 0;
  flex-wrap: nowrap;
}

.count-badge {
  background: rgba(var(--v-theme-on-surface), 0.08);
}

/* Big Picture Console Notification Style */
.app-notifier--bp :deep(.v-snackbar__wrapper) {
  background: rgba(18, 22, 28, 0.96) !important;
  backdrop-filter: blur(20px);
  border: 1px solid rgba(255, 255, 255, 0.15) !important;
  border-left: 5px solid rgba(var(--v-theme-primary), 0.9) !important;
  border-radius: 18px !important;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.7), 0 0 24px rgba(0, 0, 0, 0.4) !important;
  margin-bottom: 24px !important;
  margin-right: 24px !important;
}

.app-notifier--bp.level-error :deep(.v-snackbar__wrapper) {
  border-left-color: rgba(var(--v-theme-error), 0.9) !important;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.7), 0 0 24px rgba(239, 68, 68, 0.25) !important;
}

.app-notifier--bp.level-warning :deep(.v-snackbar__wrapper) {
  border-left-color: rgba(var(--v-theme-warning), 0.9) !important;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.7), 0 0 24px rgba(245, 158, 11, 0.25) !important;
}

.app-notifier--bp.level-success :deep(.v-snackbar__wrapper) {
  border-left-color: rgba(var(--v-theme-success), 0.9) !important;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.7), 0 0 24px rgba(34, 197, 94, 0.25) !important;
}

.app-notifier--bp :deep(.level-badge) {
  width: 42px !important;
  height: 42px !important;
  border-radius: 14px !important;
}

.app-notifier--bp .text-sm {
  font-size: 15px !important;
  font-weight: 700 !important;
  letter-spacing: 0.01em;
}

.app-notifier--bp .text-caption {
  font-size: 13px !important;
  opacity: 0.85 !important;
}
</style>
