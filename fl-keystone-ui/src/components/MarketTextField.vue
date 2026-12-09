<template>
  <v-text-field
    id="search-text-field"
    ref="searchTextField"
    v-model="_keyword"
    class="max-w-80 min-w-40 market-search-field"
    :placeholder="placeholder"
    variant="outlined"
    density="compact"
    hide-details
    :prepend-inner-icon="icon"
    @focus="searchTextFieldFocused = true"
    @blur="onBlur"
    @click="onClickField"
  >
    <template #append-inner>
      <span
        v-if="!_keyword && !searchTextFieldFocused"
        class="ctrl-f-badge flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono text-sky-700/80 dark:text-cyan-200/60 border border-sky-500/25 dark:border-cyan-400/20 select-none mr-1"
      >
        Ctrl+F
      </span>
      <v-slide-x-transition>
        <v-btn
          v-if="clearable"
          icon
          variant="text"
          size="small"
          @click="clear"
        >
          <v-icon size="small">
            close
          </v-icon>
        </v-btn>
      </v-slide-x-transition>
      <v-chip
        v-if="gameVersion"
        label
        variant="outlined"
        size="small"
        closable
        @click:close="emit('clear-version')"
      >
        {{ gameVersion }}
      </v-chip>
      <v-chip
        v-if="category"
        label
        variant="outlined"
        size="small"
        closable
        @click:close="emit('clear-category')"
      >
        <v-icon size="small">
          filter_alt
        </v-icon>
      </v-chip>
    </template>
  </v-text-field>
</template>

<script lang="ts" setup>
import { clearSearch } from './marketTextField'
import { useTextFieldBehavior } from '@/composables/textfieldBehavior'

const props = defineProps<{
  value?: string
  clearable?: boolean
  placeholder?: string
  gameVersion?: string
  category?: boolean
  localOnly?: boolean
  icon?: string
}>()

const _keyword = computed({
  get: () => props.value as string ?? '',
  set: (v) => { search(v) },
})

const emit = defineEmits<{
  (event: 'input', value: string | undefined): void
  (event: 'click', e: MouseEvent): void
  (event: 'clear'): void
  (event: 'clear-version'): void
  (event: 'clear-category'): void
  (event: 'blur', e: FocusEvent): void
  (event: 'update:localOnly', v: boolean): void
}>()

const search = (v: string | undefined) => {
  if (v !== props.value) {
    emit('input', v)
  }
}

const clear = () => {
  clearSearch(_keyword, emit)
}

function onBlur(e: FocusEvent) {
  emit('blur', e)
}

function onClickField(e: MouseEvent) {
  searchTextFieldFocused.value = true
}

const searchTextField = shallowRef(undefined as any | undefined)
const searchTextFieldFocused = inject('focused', ref(false))

const transitioning = inject('transitioning', ref(false))
let pendingFocus = false
watch(transitioning, (v) => {
  if (!v && pendingFocus) {
    if (!searchTextFieldFocused.value) {
      searchTextField.value?.focus()
      pendingFocus = false
    }
  }
}, { immediate: true })

useTextFieldBehavior(searchTextField, searchTextFieldFocused)
defineExpose({
  focus() {
    if (!searchTextFieldFocused.value) {
      if (!transitioning.value) {
        searchTextField.value?.focus()
      } else {
        pendingFocus = true
      }
    }
  },
})
onMounted(() => {
  if (!searchTextFieldFocused.value) {
    pendingFocus = true
  }
})
</script>

<style scoped>
.market-search-field {
  transition: all 0.28s cubic-bezier(0.16, 1, 0.3, 1);
}

.market-search-field:focus-within {
  transform: translateY(-1px) scale(1.02);
  filter: drop-shadow(0 0 14px rgba(56, 189, 248, 0.45));
}

.market-search-field :deep(.v-field) {
  border-radius: 12px;
  background: var(--frost-glass-bg) !important;
  backdrop-filter: blur(12px);
  transition: all 0.25s ease;
}

.market-search-field:focus-within :deep(.v-field__outline) {
  --v-field-border-opacity: 0.95 !important;
  color: #38bdf8 !important;
}

.ctrl-f-badge {
  background: rgba(56, 189, 248, 0.08);
  letter-spacing: 0.5px;
}
</style>
