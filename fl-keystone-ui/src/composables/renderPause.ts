import { kInstanceLaunch } from '@/composables/instanceLaunch'
import { computed, inject, onScopeDispose, ref } from 'vue'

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
 * video) should pause because the window is hidden or a game is running.
 */
export function useRenderPause() {
  const launchContext = inject(kInstanceLaunch, undefined)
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

  const hasRunningGame = computed(() => (launchContext?.gameProcesses.value.length ?? 0) > 0)
  const shouldPauseRender = computed(() => isDocumentHidden.value || hasRunningGame.value)

  return {
    isDocumentHidden,
    hasRunningGame,
    shouldPauseRender,
  }
}
