import { useLocalStorage, useMediaQuery } from '@vueuse/core'
import { computed, watchEffect, type ComputedRef } from 'vue'
import { IS_ANDROID } from './platformTarget'
import { useRenderPause, type RenderPauseCoordinatorLike } from './renderPause'

export type MotionPreset = 'auto' | 'ultra' | 'balanced' | 'lite'
export type ResolvedMotionTier = 'ultra' | 'balanced' | 'lite'

export interface HardwareProbe {
  hardwareConcurrency?: number
  deviceMemory?: number
  prefersReducedMotion?: boolean
}

export interface MotionParticleBudget {
  count: number
  fps: number
  maxDpr: number
}

const STORAGE_KEY = 'frostMotionPreset'

/**
 * Pure heuristic that maps host CPU/RAM/accessibility signals into an optimal
 * animation tier so low-spec PCs stay fluid without sacrificing visual polish.
 */
export function detectHardwareMotionTier(probe?: HardwareProbe): ResolvedMotionTier {
  const prefersReduced = probe?.prefersReducedMotion ?? (
    typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  )
  if (prefersReduced) {
    return 'lite'
  }

  const cores = probe?.hardwareConcurrency ?? (
    typeof navigator !== 'undefined' && typeof navigator.hardwareConcurrency === 'number'
      ? navigator.hardwareConcurrency
      : 8
  )
  const memory = probe?.deviceMemory ?? (
    typeof navigator !== 'undefined' && typeof (navigator as { deviceMemory?: number }).deviceMemory === 'number'
      ? (navigator as { deviceMemory?: number }).deviceMemory
      : undefined
  )

  if (cores <= 2 || (memory !== undefined && memory <= 2)) {
    return 'lite'
  }
  if (cores <= 4 || (memory !== undefined && memory <= 4)) {
    return 'balanced'
  }
  return 'ultra'
}

/**
 * Resolves the active tier from the user's selected preset and host capabilities.
 */
export function resolveMotionTier(
  preset: MotionPreset,
  probe?: HardwareProbe,
): ResolvedMotionTier {
  if (probe?.prefersReducedMotion) {
    return 'lite'
  }
  if (preset === 'auto') {
    return detectHardwareMotionTier(probe)
  }
  return preset
}

/**
 * Computes canvas particle & WebGL pixel-ratio budgets per resolved motion tier.
 */
export function getMotionParticleBudget(tier: ResolvedMotionTier): MotionParticleBudget {
  if (IS_ANDROID) {
    return { count: 0, fps: 18, maxDpr: 1 }
  }
  switch (tier) {
    case 'lite':
      return { count: 10, fps: 18, maxDpr: 1 }
    case 'balanced':
      return { count: 24, fps: 30, maxDpr: 1.25 }
    case 'ultra':
    default:
      return { count: 40, fps: 45, maxDpr: 1.5 }
  }
}

const storedMotionPreset = useLocalStorage<MotionPreset>(STORAGE_KEY, 'auto', {
  writeDefaults: false,
})

function normalizePreset(value: unknown): MotionPreset {
  if (value === 'ultra' || value === 'balanced' || value === 'lite' || value === 'auto') {
    return value
  }
  return 'auto'
}

/**
 * Central Frost Launcher motion and performance settings composable.
 * Respects OS reduced-motion preferences, hardware specs, and active Minecraft processes.
 */
export function useMotionSettings(coordinatorOverride?: RenderPauseCoordinatorLike) {
  const prefersReduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  const { shouldPauseRender, hasRunningGame, isDocumentHidden } = useRenderPause(coordinatorOverride)

  const preset = computed<MotionPreset>({
    get: () => (IS_ANDROID ? 'lite' : normalizePreset(storedMotionPreset.value)),
    set: (val) => {
      if (IS_ANDROID) return
      storedMotionPreset.value = normalizePreset(val)
    },
  })

  const hardwareTier = computed<ResolvedMotionTier>(() =>
    IS_ANDROID ? 'lite' : detectHardwareMotionTier({ prefersReducedMotion: prefersReduced.value }),
  )

  const effectiveTier = computed<ResolvedMotionTier>(() =>
    IS_ANDROID ? 'lite' : resolveMotionTier(preset.value, { prefersReducedMotion: prefersReduced.value }),
  )

  const particleBudget: ComputedRef<MotionParticleBudget> = computed(() =>
    getMotionParticleBudget(effectiveTier.value),
  )

  const enableTilt = computed(() => effectiveTier.value === 'ultra' && !prefersReduced.value)
  const enableHeavyBlur = computed(() => effectiveTier.value !== 'lite')
  const enableStagger = computed(() => effectiveTier.value !== 'lite' && !prefersReduced.value)
  const enableAmbientLoops = computed(() => !shouldPauseRender.value && !prefersReduced.value)

  return {
    preset,
    hardwareTier,
    effectiveTier,
    prefersReduced,
    shouldPauseRender,
    hasRunningGame,
    isDocumentHidden,
    particleBudget,
    enableTilt,
    enableHeavyBlur,
    enableStagger,
    enableAmbientLoops,
  }
}

/**
 * Syncs resolved motion tier and render-pause state onto `<html>` dataset attributes
 * so global CSS rules can pause infinite loops and scale blur/motion zero-cost.
 */
export function useSyncMotionRootAttributes(coordinatorOverride?: RenderPauseCoordinatorLike) {
  const settings = useMotionSettings(coordinatorOverride)

  watchEffect(() => {
    if (typeof document === 'undefined') return
    const root = document.documentElement
    root.dataset.motionPreset = settings.preset.value
    root.dataset.motionTier = settings.effectiveTier.value
    root.dataset.renderPaused = settings.shouldPauseRender.value ? 'true' : 'false'
    root.dataset.reducedMotion = settings.prefersReduced.value ? 'true' : 'false'
  })

  return settings
}
