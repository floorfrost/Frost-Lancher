import { kInstanceLaunch } from '@/composables/instanceLaunch'
import { kInstanceLaunchCoordinator } from '@/composables/instanceLaunchCoordinator'
import { computed, inject, onScopeDispose, ref, type Ref } from 'vue'

export interface RenderPauseCoordinatorLike {
  runningInstances: Ref<Record<string, number>>
}

/**
 * Cap WebGL pixel ratio to avoid multi-megapixel overdraw on high-DPI monitors
 * while keeping crisp rendering on standard and 150% displays.
 */
export function getCappedDevicePixelRatio(maxRatio = 1.5): number {
  if (typeof window === 'undefined') return 1
  return Math.min(window.devicePixelRatio || 1, maxRatio)
}

/**
 * Tracks whether expensive background visuals (3D stages, particles, shaders,
 * video) should pause because the window is hidden or any game (Java or Horizon) is running.
 */
export function useRenderPause(coordinatorOverride?: RenderPauseCoordinatorLike) {
  const launchContext = inject(kInstanceLaunch, undefined)
  const launchCoordinator = coordinatorOverride ?? inject(kInstanceLaunchCoordinator, undefined)
  const isDocumentHidden = ref(typeof document !== 'undefined' ? document.hidden : false)

  if (typeof document !== 'undefined') {
    const onVisibilityChange = () => {
      isDocumentHidden.value = document.hidden
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    onScopeDispose(() => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
    })
  }

  const hasRunningGame = computed(() =>
    (launchContext?.gameProcesses?.value.length ?? 0) > 0 ||
    Object.values(launchCoordinator?.runningInstances?.value ?? {}).some((count) => count > 0),
  )
  const shouldPauseRender = computed(() => isDocumentHidden.value || hasRunningGame.value)

  return {
    isDocumentHidden,
    hasRunningGame,
    shouldPauseRender,
  }
}
