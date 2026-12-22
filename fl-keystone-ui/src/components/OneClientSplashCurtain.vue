<template>
  <div
    v-if="active"
    data-testid="oneclient-splash-curtain"
    class="oc-splash-curtain pointer-events-none fixed inset-0 z-[1550] bg-[var(--oc-page)]"
    :style="{ opacity }"
    aria-hidden="true"
  />
</template>

<script lang="ts" setup>
import { onUnmounted, ref, watch } from 'vue'
import { useOneClientTheme } from '@/composables/oneClientTheme'

/**
 * 460ms Ease-Out-Cubic fullscreen curtain matching OneClient's `SplashCurtain`
 * so the transition from Onboarding Summary -> Home Hero feels seamless.
 */
const props = defineProps<{
  active: boolean
}>()

const emit = defineEmits<{
  (e: 'done'): void
}>()

const FADE_MS = 460
const FALLBACK_MS = 2000

const { animationsEnabled } = useOneClientTheme()
const opacity = ref(1)

let rafId: number | null = null
let fallbackTimer: ReturnType<typeof setTimeout> | undefined

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return 1 - Math.pow(1 - c, 3)
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function cleanup() {
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId)
    rafId = null
  }
  if (fallbackTimer) {
    clearTimeout(fallbackTimer)
    fallbackTimer = undefined
  }
}

watch(() => props.active, (isActive) => {
  cleanup()
  if (!isActive) {
    opacity.value = 1
    return
  }

  opacity.value = 1
  if (!animationsEnabled.value || prefersReducedMotion()) {
    fallbackTimer = setTimeout(() => emit('done'), 20)
    return
  }

  fallbackTimer = setTimeout(() => {
    cleanup()
    emit('done')
  }, FALLBACK_MS)

  let start = 0
  const tick = (now: number) => {
    if (!start) start = now
    const progress = (now - start) / FADE_MS
    if (progress >= 1) {
      opacity.value = 0
      cleanup()
      emit('done')
      return
    }
    opacity.value = 1 - easeOutCubic(progress)
    rafId = window.requestAnimationFrame(tick)
  }

  // Defer one frame so Home Hero renders beneath before curtain lifts.
  rafId = window.requestAnimationFrame(() => {
    rafId = window.requestAnimationFrame(tick)
  })
}, { immediate: true })

onUnmounted(cleanup)
</script>
