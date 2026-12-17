<template>
  <div
    ref="root"
    class="frost-card-item inline-flex items-center w-full select-none transition-all duration-200"
    :class="{
      'opacity-40 scale-[0.98]': isDragging,
      '!border-sky-400 bg-sky-500/20': isDraggedOver && !isDragging,
    }"
    role="button"
    :aria-label="text || icon"
    :draggable="draggable"
    @dragstart="onDragStart"
    @dragend="onDragEnd"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
    @click="emit('setting')"
    @keydown.enter.prevent="emit('setting')"
    @keydown.space.prevent="emit('setting')"
  >
    <div class="flex items-center gap-3 min-w-0 flex-1">
      <div class="frost-card-item__icon-box flex items-center justify-center shrink-0">
        <v-icon
          v-shared-tooltip="() => tooltip || ''"
          size="20"
          :color="isDark ? 'white' : '#0f172a'"
        >
          {{ displayIcon }}
        </v-icon>
      </div>

      <div class="truncate text-sm select-none">
        <template v-if="parsedCount !== null">
          <span class="text-sky-600 dark:text-sky-400 font-bold text-[15px] mr-1.5">{{ parsedCount }}</span>
          <span class="text-slate-800 dark:text-white/90 font-medium">{{ parsedLabel }}</span>
        </template>
        <template v-else>
          <span class="text-slate-800 dark:text-white/90 font-medium">{{ text }}</span>
        </template>
      </div>
    </div>

    <div
      v-if="!dragover"
      class="frost-card-item__action flex items-center justify-center shrink-0 ml-2"
      @click.stop="emit('install')"
    >
      <v-progress-circular
        v-if="loading"
        indeterminate
        size="18"
        width="2"
        :color="isDark ? 'white' : '#0284c7'"
      />
      <v-icon
        v-else
        size="20"
        :color="isDark ? 'white' : '#0f172a'"
        v-shared-tooltip="() => buttonText || t('shared.install')"
      >
        {{ buttonIcon || 'file_download' }}
      </v-icon>
    </div>
  </div>
</template>

<script setup lang="ts">
import { kDropHandler } from '@/composables/dropHandler'
import { kTheme } from '@/composables/theme'
import { vSharedTooltip } from '@/directives/sharedTooltip'
import { injection } from '@/util/inject'
import { useElementHover } from '@vueuse/core'

const props = defineProps<{
  id?: string
  draggable?: boolean
  icon: string
  tooltip?: string
  text?: string
  highlighted?: boolean
  loading?: boolean
  buttonText?: string
  buttonIcon?: string
}>()

const { isDark } = injection(kTheme)
const root = ref<HTMLElement | null>(null)
const isHovered = useElementHover(root, { 
  delayLeave: 150
})
const isDragging = ref(false)
const isDraggedOver = ref(false)
const emit = defineEmits<{
  (e: 'setting'): void
  (e: 'install'): void
  (e: 'drop', event: DragEvent): void
  (e: 'reorder', fromId: string): void
}>()
const { dragover } = injection(kDropHandler)

const parsedMatch = computed(() => (props.text ? props.text.match(/^(\d+)\s+(.*)$/) : null))
const parsedCount = computed(() => (parsedMatch.value ? parsedMatch.value[1] : null))
const parsedLabel = computed(() => (parsedMatch.value ? parsedMatch.value[2] : props.text))

const displayIcon = computed(() => {
  if (props.icon === 'palette') return 'texture'
  return props.icon || 'extension'
})

function onDragStart(e: DragEvent) {
  if (!props.draggable || !props.id) return
  isDragging.value = true
  e.dataTransfer!.effectAllowed = 'move'
  e.dataTransfer!.setData('application/x-card-id', props.id)
  e.dataTransfer!.setData('text/plain', props.id)
}

function onDragEnd() {
  isDragging.value = false
  isDraggedOver.value = false
}

function onDragOver(e: DragEvent) {
  e.preventDefault()
  if (e.dataTransfer) {
    e.dataTransfer.dropEffect = 'move'
  }
  isDraggedOver.value = true
}

function onDragLeave(e: DragEvent) {
  if (root.value && e.relatedTarget && root.value.contains(e.relatedTarget as Node)) {
    return
  }
  isDraggedOver.value = false
}

function onDrop(e: DragEvent) {
  isDraggedOver.value = false
  isDragging.value = false
  const cardId = e.dataTransfer?.getData('application/x-card-id')
  if (cardId) {
    e.preventDefault()
    e.stopPropagation()
    emit('reorder', cardId)
    return
  }
  emit('drop', e)
}

const { t } = useI18n()
</script>

<style scoped>
.frost-card-item {
  height: 48px;
  padding: 0 12px;
  background: var(--frost-pill-bg);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid var(--frost-glass-border);
  border-radius: 12px;
  cursor: pointer;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.08);
  transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease, border-color 0.2s ease, background-color 0.2s ease;
}

.frost-card-item:hover {
  border-color: rgba(56, 189, 248, 0.80) !important;
  box-shadow: 0 6px 20px rgba(14, 165, 233, 0.22), 0 0 18px rgba(56, 189, 248, 0.25) !important;
  background: var(--frost-pill-hover-bg) !important;
  transform: translate3d(0, -2px, 0);
}

.frost-card-item:active {
  transform: scale(0.985) !important;
}

.frost-card-item__icon-box {
  width: 34px;
  height: 34px;
  border-radius: 8px;
  background: var(--frost-chip-bg);
  border: 1px solid var(--frost-chip-border);
  transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.frost-card-item:hover .frost-card-item__icon-box {
  transform: scale(1.08);
}

.frost-card-item__action {
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: var(--frost-chip-bg);
  border: 1px solid var(--frost-chip-border);
  transition: transform 0.18s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.18s ease, border-color 0.18s ease;
  cursor: pointer;
}

.frost-card-item__action:hover {
  background: rgba(56, 189, 248, 0.25);
  border-color: rgba(56, 189, 248, 0.6);
  transform: scale(1.08);
}
</style>

<style>
html[data-motion-tier='lite'] .frost-card-item {
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}
</style>
