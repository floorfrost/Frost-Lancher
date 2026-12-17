<template>
  <v-card
    v-glass-glow="{ tilt: 2 }"
    class="flex h-full flex-col home-card"
    :class="{ highlighted: highlighted }"
    :style="{
      'backdrop-filter': `blur(${blurCard}px)`,
    }"
    :color="highlighted ? 'yellow darken-2' : cardColor"
    @dragover="emit('dragover', $event)"
    @drop="onDrop"
    @dragenter="dragover += 1"
    @dragleave="dragover -= 1"
    @mouseenter="mouse += 1"
    @mouseleave="mouse -= 1"
  >
    <span class="glass-spotlight-fx" aria-hidden="true" />
    <v-progress-linear
      v-if="refreshing"
      class="absolute left-0 bottom-0 z-20 m-0 p-0"
      indeterminate
    />
    <v-card-item v-if="title">
      <v-card-title>
        <v-icon size="small" start>
          {{ icon }}
        </v-icon>
        {{ title }}
      </v-card-title>
    </v-card-item>
    <v-card-text class="flex-grow relative pb-0">
      <template v-if="refreshing && icons.length === 0">
        <v-skeleton-loader type="paragraph" />
      </template>
      <template v-else-if="slots.default">
        <slot />
      </template>
      <template v-else>
        <span v-if="!error" class="text-content">
          {{ text }}
        </span>
        <span v-else class="color-red">
          <v-icon color="red" size="small"> warning </v-icon>
          {{ error.message || error }}
        </span>
        <div v-if="!globalDragover && icons.length > 0" class="mt-4 flex flex-wrap gap-1.5">
          <v-avatar
            v-for="a of icons"
            :key="a.name"
            v-shared-tooltip="a.name"
            :color="a.color ? a.color : !a.icon ? getColor(a.name) : undefined"
            size="30px"
            class="home-card-avatar"
          >
            <img
              v-if="a.icon"
              :src="a.icon"
              width="30"
              v-fallback-img="BuiltinImages.unknownServer"
              draggable="false"
            />
            <span v-else> {{ a.name[0]?.toUpperCase() }} </span>
          </v-avatar>
        </div>
      </template>
    </v-card-text>
    <v-card-actions class="justify-between" v-if="button || additionButton">
      <v-btn v-if="button" ref="btnElem" :data-testid="button.testid" @click="emit('navigate')" variant="text">
        <v-icon v-if="button.icon" start>
          {{ button.icon }}
        </v-icon>
        <span :style="{ color: isOverflowed ? 'transparent' : '' }">
          {{ button.text }}
        </span>
      </v-btn>
      <v-spacer v-else />
      <v-btn
        v-if="additionButton"
        color="primary"
        :data-testid="additionButton.testid"
        @click="emit('navigate-addition')"
        variant="text"
      >
        <v-icon class="material-icons-outlined" start>
          {{ additionButton.icon || 'add' }}
        </v-icon>
        <span>
          {{ additionButton.text }}
        </span>
      </v-btn>
    </v-card-actions>
  </v-card>
</template>
<script lang="ts" setup>
import { kDropHandler } from '@/composables/dropHandler'
import { kTheme } from '@/composables/theme'
import { BuiltinImages } from '@/constant'
import { vFallbackImg } from '@/directives/fallbackImage'
import { vGlassGlow } from '@/directives/glassGlow'
import { vSharedTooltip } from '@/directives/sharedTooltip'
import { getColor } from '@/util/color'
import { injection } from '@/util/inject'
import type { ComponentPublicInstance } from 'vue'

const btnElem = ref(null as ComponentPublicInstance | null)

const isOverflowed = computed(() => {
  const el = btnElem.value?.$el
  if (!el) {
    return
  }

  const isOverflowed = el.scrollWidth > el.clientWidth
  return isOverflowed
})

defineProps<{
  icon?: string
  title?: string
  subtitle?: string
  text: string
  button?: { text: string; icon?: string; testid?: string }
  additionButton?: { text: string; icon?: string; testid?: string }
  refreshing: boolean
  error?: any
  icons: Array<{ name: string; icon?: string; color?: string }>
}>()
const emit = defineEmits([
  'navigate',
  'drop',
  'dragover',
  'dragenter',
  'dragleave',
  'navigate-addition',
])
const { cardColor, blurCard } = injection(kTheme)

const slots = useSlots()

function onDrop(event: DragEvent) {
  emit('drop', event)
  dragover.value = 0
}

const dragover = ref(0)
const { dragover: globalDragover } = injection(kDropHandler)
const mouse = ref(0)
const highlighted = computed(() => globalDragover.value && dragover.value > 0)
</script>

<style scoped>
.highlighted {
  transform: scale(1.05);
}

.text-content {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-overflow: ellipsis;
}

.home-card {
  container-type: size;
  width: 100%;
  border-radius: 18px !important;
  background: var(--frost-glass-bg) !important;
  backdrop-filter: blur(28px) saturate(190%) !important;
  -webkit-backdrop-filter: blur(28px) saturate(190%) !important;
  border: 1px solid var(--frost-glass-border) !important;
  box-shadow: var(--frost-glass-shadow) !important;
  transition: transform 0.28s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.28s ease, border-color 0.28s ease !important;
  position: relative;
  overflow: hidden;
  animation: homeCardEntrance 0.38s cubic-bezier(0.16, 1, 0.3, 1) both;
}

.home-card::after {
  content: '';
  position: absolute;
  top: -60%;
  left: -70%;
  width: 50%;
  height: 220%;
  background: linear-gradient(65deg, transparent 0%, rgba(255, 255, 255, 0.16) 45%, rgba(56, 189, 248, 0.24) 50%, transparent 100%);
  transform: rotate(25deg);
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.2s ease;
}

.home-card:hover::after {
  opacity: 1;
  left: 150%;
  transition: left 0.75s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.15s ease;
}

.home-card:hover {
  transform: translate3d(0, -4px, 0) scale(1.008) !important;
  border-color: rgba(56, 189, 248, 0.90) !important;
  box-shadow: 0 20px 48px -4px rgba(0, 0, 0, 0.60), 0 0 36px rgba(56, 189, 248, 0.55), 0 0 64px rgba(56, 189, 248, 0.25), inset 0 1px 2px 0 rgba(255, 255, 255, 0.4), inset 0 0 20px rgba(56, 189, 248, 0.16) !important;
}

.home-card-avatar {
  transition: transform 180ms cubic-bezier(0.34, 1.56, 0.64, 1);
}

.home-card-avatar:hover {
  transform: translate3d(0, -3px, 0) scale(1.16);
}

@keyframes homeCardEntrance {
  0% {
    opacity: 0;
    transform: translateY(14px) scale(0.97);
  }
  100% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}

.btn {
  display: none;
}

@container (min-width: 300px) {
  .btn {
    display: block;
  }
}
</style>

<style>
html[data-motion-tier='ultra'] .home-card:hover {
  transform: perspective(900px) rotateX(var(--glass-tilt-x, 0deg)) rotateY(var(--glass-tilt-y, 0deg)) translate3d(0, -4px, 0) !important;
}
</style>
