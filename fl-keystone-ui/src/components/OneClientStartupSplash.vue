<template>
  <div
    data-testid="oneclient-startup-splash"
    class="oc-startup fixed inset-0 z-[1600] flex flex-col bg-[var(--oc-page)] text-[var(--oc-text)] select-none"
    role="status"
    aria-live="polite"
  >
    <!-- Minimal Draggable Top Bar matching OneClient OnboardingNavbar -->
    <header class="oc-startup__bar moveable flex h-12 w-full shrink-0 items-center justify-end px-4">
      <div v-if="!hideWindowControl" class="non-moveable flex items-center gap-1">
        <button
          type="button"
          class="oc-startup__winbtn text-[var(--oc-text-secondary)]"
          aria-label="Minimize"
          @click="minimize"
        >
          <v-icon size="16">remove</v-icon>
        </button>
        <button
          type="button"
          class="oc-startup__winbtn oc-startup__winbtn--close text-[var(--oc-text-secondary)]"
          aria-label="Close"
          @click="close"
        >
          <v-icon size="16">close</v-icon>
        </button>
      </div>
    </header>

    <!-- Centered OneClient Startup Presentation -->
    <main class="flex flex-1 min-h-0 flex-col items-center justify-center px-6 pb-12">
      <div
        class="flex flex-col items-center gap-5 will-change-transform"
        :style="contentStyle"
      >
        <img
          :src="isDark ? frostLogoDark : frostLogoLight"
          alt="Frost Launcher"
          class="h-14 sm:h-16 w-auto object-contain select-none"
        >

        <p class="m-0 text-center text-[15px] text-[var(--oc-text-secondary)]">
          The only Minecraft launcher you'll need.
        </p>

        <div class="mt-2 flex flex-col items-center gap-3">
          <div class="flex items-center gap-2.5">
            <span
              class="h-2 w-2 rounded-full bg-[var(--oc-brand)] transition-opacity"
              :style="{ opacity: pulseOpacity }"
              aria-hidden="true"
            />
            <span class="text-xs font-medium text-[var(--oc-text-secondary)]">
              {{ statusLabel }}
            </span>
          </div>

          <div class="h-1 w-[288px] max-w-[80vw] overflow-hidden rounded-full bg-[var(--oc-ghost-hover)]">
            <div
              class="h-full rounded-full bg-[var(--oc-brand)] transition-[width] duration-300 ease-out"
              :style="{ width: `${progressPct}%` }"
            />
          </div>
        </div>
      </div>
    </main>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import frostLogoDark from '@/assets/frost-logo-dark.png'
import frostLogoLight from '@/assets/frost-logo-light.png'
import { useOneClientTheme } from '@/composables/oneClientTheme'
import { kTheme } from '@/composables/theme'
import { useWindowStyle } from '@/composables/windowStyle'
import { injection } from '@/util/inject'

/**
 * Replicates OneClient's `view/startup.rs` splash animation:
 * 620ms Ease-Out-Cubic upward rise (16px -> 0) + fade, paired with a
 * 1600ms sinusoidal pulse on the status dot and a 288px step progress track.
 */
const props = withDefaults(defineProps<{
  ready: boolean
  firstLaunch?: boolean
}>(), {
  firstLaunch: false,
})

const emit = defineEmits<{
  (e: 'done'): void
}>()

const ENTRANCE_MS = 620
const PULSE_PERIOD_MS = 1600

const { isDark } = injection(kTheme)
const { animationsEnabled } = useOneClientTheme()
const { minimize, close } = windowController
const { hideWindowControl } = useWindowStyle()

const appear = ref(0)
const pulsePhase = ref(0)
const phaseStep = ref(1)
const minElapsed = ref(false)
let doneEmitted = false

let rafId: number | null = null
let stepTimer: ReturnType<typeof setTimeout> | undefined
let minTimer: ReturnType<typeof setTimeout> | undefined
let safetyTimer: ReturnType<typeof setTimeout> | undefined
let startedAt = 0

function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return 1 - Math.pow(1 - c, 3)
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

const animateAllowed = computed(() => animationsEnabled.value && !prefersReducedMotion())

const contentStyle = computed(() => {
  if (!animateAllowed.value) {
    return { opacity: 1, transform: 'translate3d(0, 0, 0)' }
  }
  const rise = (1 - appear.value) * 16
  return {
    opacity: appear.value,
    transform: `translate3d(0, ${rise.toFixed(2)}px, 0)`,
  }
})

const pulseOpacity = computed(() => {
  if (!animateAllowed.value) return 1
  return 0.82 + 0.18 * (0.5 + 0.5 * Math.sin(pulsePhase.value * Math.PI * 2))
})

const progressPct = computed(() => Math.round((phaseStep.value / 3) * 100))

const statusLabel = computed(() => {
  if (phaseStep.value <= 1) return 'Starting Frost Launcher'
  if (phaseStep.value === 2) return 'Preparing profiles & themes'
  return props.firstLaunch ? 'Opening welcome setup' : 'Ready'
})

function emitDoneOnce() {
  if (doneEmitted) return
  doneEmitted = true
  emit('done')
}

function tryFinish() {
  if (doneEmitted) return
  if (props.ready && minElapsed.value) {
    phaseStep.value = 3
    setTimeout(emitDoneOnce, animateAllowed.value ? 220 : 40)
  }
}

watch(() => props.ready, () => {
  tryFinish()
})

onMounted(() => {
  startedAt = performance.now()
  const minHold = animateAllowed.value ? 960 : 120

  stepTimer = setTimeout(() => {
    if (phaseStep.value < 2) phaseStep.value = 2
  }, animateAllowed.value ? 340 : 40)

  minTimer = setTimeout(() => {
    minElapsed.value = true
    tryFinish()
  }, minHold)

  // Guarantee startup never blocks indefinitely if IPC takes too long.
  safetyTimer = setTimeout(() => {
    minElapsed.value = true
    phaseStep.value = 3
    emitDoneOnce()
  }, 2600)

  if (!animateAllowed.value) {
    appear.value = 1
    return
  }

  const tick = (now: number) => {
    const elapsed = now - startedAt
    appear.value = easeOutCubic(elapsed / ENTRANCE_MS)
    pulsePhase.value = (elapsed % PULSE_PERIOD_MS) / PULSE_PERIOD_MS
    if (!doneEmitted) {
      rafId = window.requestAnimationFrame(tick)
    }
  }
  rafId = window.requestAnimationFrame(tick)
})

onUnmounted(() => {
  if (rafId !== null) window.cancelAnimationFrame(rafId)
  if (stepTimer) clearTimeout(stepTimer)
  if (minTimer) clearTimeout(minTimer)
  if (safetyTimer) clearTimeout(safetyTimer)
})
</script>

<style scoped>
.oc-startup__winbtn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: calc(8px * var(--oc-radius-scale, 1));
  background: transparent;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.oc-startup__winbtn:hover {
  background: var(--oc-ghost-hover);
}

.oc-startup__winbtn--close:hover {
  background: #e11d48;
  color: #ffffff !important;
}
</style>
