<template>
  <div class="log-view-container flex flex-col h-full">
    <div class="log-toolbar flex items-center justify-between gap-3 px-4 py-2.5 flex-shrink-0 flex-grow-0">
      <div class="oc-log-search max-w-sm w-full">
        <v-icon size="16" class="text-[var(--oc-text-secondary)] flex-shrink-0">search</v-icon>
        <input
          v-model="searchText"
          type="text"
          :placeholder="t('logView.searchPlaceholder')"
          class="oc-log-search__input"
        >
        <button
          v-if="searchText"
          type="button"
          class="oc-log-search__clear"
          aria-label="Clear search"
          @click="searchText = ''"
        >
          <v-icon size="14">close</v-icon>
        </button>
      </div>
      <div class="oc-log-line-count font-mono text-xs text-[var(--oc-text-secondary)]">
        {{ displayLogs.length }}
      </div>
    </div>
    <div
      ref="scroller"
      class="visible-scroll p-3 text-sm flex-grow overflow-auto"
      @wheel="onWheel"
    >
      <div
        ref="container"
        :style="{
          height: `${totalHeight}px`,
          position: 'relative',
          width: '100%',
          marginTop: `${-offsetTop}px`,
        }"
      >
        <div
          v-for="virtualRow in virtualRows"
          :key="displayLogs[virtualRow.index].raw + virtualRow.index"
          :ref="measureElement"
          :data-index="virtualRow.index"
          :style="{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            transform: `translateY(${virtualRow.start}px)`
          }"
        >
          <div
            :class="levelClasses[displayLogs[virtualRow.index].level]"
            class="log-record"
          >
            <div class="">
              <span
                class="level"
              >{{ levelText[displayLogs[virtualRow.index].level] ? levelText[displayLogs[virtualRow.index].level] : displayLogs[virtualRow.index].level.toUpperCase() }}</span>
              <span v-if="displayLogs[virtualRow.index].date" class="date">{{ displayLogs[virtualRow.index].date }}</span>
              <span v-if="displayLogs[virtualRow.index].source" class="source">{{ displayLogs[virtualRow.index].source }}</span>
              <span v-if="displayLogs[virtualRow.index].groupCount && Number(displayLogs[virtualRow.index].groupCount) > 1" class="group-count">×{{ displayLogs[virtualRow.index].groupCount }}</span>
            </div>
            <span class="content">{{ displayLogs[virtualRow.index].content }}</span>
          </div>
        </div>
      </div>

      <v-fab-transition>
        <button
          v-if="!locked"
          type="button"
          class="oc-btn-primary z-10 absolute right-6 bottom-4 h-10 w-10 inline-flex items-center justify-center rounded-full shadow-lg cursor-pointer"
          @click="scrollToBottom"
        >
          <v-icon size="20">arrow_downward</v-icon>
        </button>
      </v-fab-transition>
    </div>
  </div>
</template>
<script lang="ts" setup>
import { injection } from '@/util/inject'
import { LogRecord } from '../util/log'
import { kTheme } from '@/composables/theme'
import { useDebounceFn, useScroll } from '@vueuse/core'
import { VirtualItem, VirtualizerOptions, useVirtualizer } from '@tanstack/vue-virtual'
import { filter as fuzzyFilter } from 'fuzzy'

interface DisplayLogRecord extends LogRecord {
  groupCount?: number
  _contentParts?: string[]
  _rawParts?: string[]
}

const props = defineProps<{
  logs: LogRecord[]
}>()
const { isDark } = injection(kTheme)

const container = ref<HTMLElement>()
const offsetTop = ref(0)
const scroller = ref<HTMLElement>()
const searchText = ref('')

// Debounced search text for filtering
const debouncedSearchText = ref('')
const updateDebouncedSearch = useDebounceFn((val: string) => {
  debouncedSearchText.value = val
}, 200)
watch(searchText, updateDebouncedSearch)

// Filter logs based on search text using fuzzy search
const filteredLogs = computed(() => {
  if (!debouncedSearchText.value) {
    return props.logs
  }
  const results = fuzzyFilter(debouncedSearchText.value, props.logs, {
    extract: (log: LogRecord) => `${log.level} ${log.source} ${log.content}`
  })
  // eslint-disable-next-line
  return results.filter(r => r.original != null).map(r => r.original as LogRecord)
})

// Group consecutive logs with identical metadata (level, date, source) to reduce repetition
const displayLogs = computed<DisplayLogRecord[]>(() => {
  const logs = filteredLogs.value
  if (logs.length === 0) {
    return logs
  }

  const result: DisplayLogRecord[] = []
  let currentGroup: DisplayLogRecord | null = null

  for (const log of logs) {
    if (currentGroup &&
        currentGroup.level === log.level &&
        currentGroup.date === log.date &&
        currentGroup.source === log.source) {
      // Same metadata - add to current group
      currentGroup.groupCount = (currentGroup.groupCount || 1) + 1
      // Collect parts in arrays, join later
      if (!currentGroup._contentParts) {
        currentGroup._contentParts = [currentGroup.content]
        currentGroup._rawParts = [currentGroup.raw]
      }
      currentGroup._contentParts.push(log.content)

      currentGroup._rawParts!.push(log.raw)
    } else {
      // Finalize previous group's concatenation if needed
      if (currentGroup && currentGroup._contentParts) {
        currentGroup.content = currentGroup._contentParts.join('\n')
        currentGroup.raw = currentGroup._rawParts!.join('\n')
      }
      // Different metadata - start new group
      currentGroup = { ...log, groupCount: 1 }
      result.push(currentGroup)
    }
  }

  // Finalize last group
  if (currentGroup && currentGroup._contentParts) {
    currentGroup.content = currentGroup._contentParts.join('\n')
    currentGroup.raw = currentGroup._rawParts!.join('\n')
  }

  return result
})

watch(container, container => {
  if (container) {
    nextTick().then(() => { offsetTop.value = container.offsetTop })
  }
})
const virtualizerOptions = computed(() => ({
  count: displayLogs.value.length,
  getScrollElement: () => scroller.value || null,
  estimateSize: () => 56,
  overscan: 10,
  paddingStart: offsetTop.value,
} satisfies Partial<VirtualizerOptions<HTMLElement, HTMLElement>>))
const totalHeight = computed(() => virtualizer.value.getTotalSize())
const virtualRows = computed(() => virtualizer.value.getVirtualItems() as (Omit<VirtualItem, 'key'> & { key: number })[])

const measureElement = (el: any) => {
  if (!el) return

  virtualizer.value.measureElement(el)
}

const { arrivedState } = useScroll(scroller)

const virtualizer = useVirtualizer(virtualizerOptions)

const { t } = useI18n()
const levelText: Record<string, string> = reactive({
  info: computed(() => t('logLevel.info')),
  error: computed(() => t('logLevel.error')),
  warn: computed(() => t('logLevel.warning')),
})
const levelClasses: Record<string, string> = reactive({
  info: computed(() => 'text-[var(--oc-text)]'),
  warn: computed(() => isDark.value ? 'text-amber-400' : 'text-amber-600'),
  error: computed(() => isDark.value ? 'text-rose-400' : 'text-rose-600'),
})

const locked = ref(true)
watch(computed(() => arrivedState.bottom), (bottom) => {
  if (bottom) {
    locked.value = true
  }
})

watch(() => displayLogs.value.length, () => {
  if (locked.value) {
    nextTick(() => {
      scrollToBottom()
    })
  }
})

// Follow the end when locked. Watch totalHeight (not displayLogs.length)
// because consecutive identical logs are merged into a single group: a new log
// can grow an existing group's content/height without changing the row count,
// and we still want to track the end in that case.
watch(totalHeight, () => {
  if (locked.value) {
    nextTick(() => {
      scrollToBottom()
    })
  }
})

function onWheel(e: WheelEvent) {
  if (e.deltaY < 0) {
    locked.value = false
  }
}

function scrollToBottom() {
  virtualizer.value.scrollToIndex(displayLogs.value.length - 1, { align: 'end' })
}

</script>

<style scoped>
.log-view-container {
  @apply relative;
  background: var(--oc-page, #11171c);
}

.log-toolbar {
  background: var(--oc-page-elevated, #151c22);
  border-bottom: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
}

.oc-log-search {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 34px;
  padding: 0 11px;
  border-radius: calc(9px * var(--oc-radius-scale, 1));
  background: var(--oc-component, #1e2730);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  transition: border-color 0.14s ease;
}

.oc-log-search:focus-within {
  border-color: var(--oc-brand, #2b4bff);
}

.oc-log-search__input {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  color: var(--oc-text, inherit);
}

.oc-log-search__input::placeholder {
  color: var(--oc-text-secondary, #8a91a6);
}

.oc-log-search__clear {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--oc-text-secondary, #8a91a6);
  cursor: pointer;
}

.level {
  @apply select-none rounded border border-current border-solid px-1.5 py-0.5 mr-1.5 text-[11px] font-semibold;
}

.source {
  color: var(--oc-brand, #60a5fa);
  @apply rounded border border-current border-dotted px-1.5 py-0.5 select-none mr-1.5 text-[11px];
}

.date {
  color: var(--oc-text-secondary, #9ca3af);
  @apply px-1.5 py-0.5 rounded border border-current border-dashed select-none mr-1.5 text-[11px];
}

.group-count {
  @apply text-purple-400 font-bold mr-1 select-none;
}

.content {
  @apply whitespace-pre-wrap break-words font-mono text-xs;
}

.log-record {
  @apply px-2.5 py-0.5 leading-6 border-l-3 border-current rounded-r;
}

.log-record:hover {
  background: var(--oc-ghost, rgba(255, 255, 255, 0.05));
  cursor: text;
}

</style>
