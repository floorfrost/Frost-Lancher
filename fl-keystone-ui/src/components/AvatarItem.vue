<template>
  <div
    class="frost-meta-card flex flex-grow-0 items-center transition-all duration-200 select-none"
    :class="{ 'cursor-pointer hover:bg-white/12': hasClickHandler }"
    @click="onclick ? onclick($event) : emit('click', $event)"
  >
    <div
      v-if="avatar || icon"
      class="frost-meta-card__icon mr-3 flex items-center justify-center shrink-0"
    >
      <v-img
        v-if="avatar"
        :src="avatar"
        :width="22"
        :height="22"
      />
      <v-icon
        v-else-if="icon"
        :size="22"
        :color="iconColor"
      >
        {{ displayIcon }}
      </v-icon>
    </div>

    <div
      v-if="text"
      class="overflow-hidden whitespace-nowrap"
    >
      <div
        class="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-white/60 leading-none mb-1"
      >
        {{ title }}
      </div>
      <div class="text-[13px] font-semibold text-slate-900 dark:text-white leading-tight">
        {{ text }}
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { kTheme } from '@/composables/theme'
import { useVuetifyColor } from '@/composables/vuetify'
import { injection } from '@/util/inject'

export interface AvatarItemProps {
  color?: string
  avatar?: string
  icon?: string
  title?: string
  text?: string
  responsive?: boolean
  onclick?: (e: Event) => void
}

const props = defineProps<AvatarItemProps>()
const emit = defineEmits(['click'])
const attrs = useAttrs()
const hasClickHandler = computed(() => !!attrs.onClick || !!props.onclick)
const { isDark } = injection(kTheme)

const iconColor = computed(() => {
  if (props.icon === 'schedule' || props.icon === 'update' || props.icon === 'history') {
    return isDark.value ? '#38bdf8' : '#0284c7'
  }
  return isDark.value ? '#ffffff' : '#0f172a'
})

const displayIcon = computed(() => {
  if (props.icon === 'update') return 'history'
  return props.icon
})
</script>

<style scoped>
.frost-meta-card {
  height: 48px;
  padding: 0 16px;
  background: var(--frost-pill-bg);
  backdrop-filter: blur(20px) saturate(190%);
  -webkit-backdrop-filter: blur(20px) saturate(190%);
  border: 1px solid var(--frost-glass-border);
  border-radius: 14px;
  box-shadow: var(--frost-glass-shadow);
  transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
}

.frost-meta-card:hover {
  background: var(--frost-pill-hover-bg);
  border-color: rgba(56, 189, 248, 0.45);
  box-shadow: 0 10px 28px -4px rgba(14, 165, 233, 0.20), 0 0 16px rgba(56, 189, 248, 0.18);
}

.frost-meta-card__icon {
  width: 24px;
  height: 24px;
}
</style>
