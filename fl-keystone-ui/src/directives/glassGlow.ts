import type { Directive } from 'vue'

export interface GlassGlowOptions {
  /** Maximum 3D tilt angle in degrees on hover. Defaults to 0 (spotlight only). */
  tilt?: number
}

interface GlassGlowState {
  onMove: (e: PointerEvent) => void
  onLeave: () => void
  rafId: number | null
}

const stateMap = new WeakMap<HTMLElement, GlassGlowState>()

function getMotionTier(): string {
  if (typeof document === 'undefined') return 'balanced'
  return document.documentElement.dataset.motionTier || 'balanced'
}

function isInteractionPaused(): boolean {
  if (typeof document === 'undefined') return false
  if (document.documentElement.dataset.renderPaused === 'true') return true
  if (getMotionTier() === 'lite') return true
  return typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

export const vGlassGlow: Directive<HTMLElement, GlassGlowOptions | undefined> = {
  mounted(el, binding) {
    let latestEvent: PointerEvent | null = null

    const state: GlassGlowState = {
      rafId: null,
      onMove(e: PointerEvent) {
        if (isInteractionPaused()) return
        latestEvent = e
        if (state.rafId !== null) return
        state.rafId = requestAnimationFrame(() => {
          state.rafId = null
          if (!latestEvent || isInteractionPaused()) return
          const rect = el.getBoundingClientRect()
          if (rect.width <= 0 || rect.height <= 0) return

          const x = latestEvent.clientX - rect.left
          const y = latestEvent.clientY - rect.top
          el.style.setProperty('--glass-glow-x', `${x.toFixed(1)}px`)
          el.style.setProperty('--glass-glow-y', `${y.toFixed(1)}px`)
          el.style.setProperty('--glass-glow-opacity', '1')

          const maxTilt = binding.value?.tilt ?? 0
          if (maxTilt > 0 && getMotionTier() === 'ultra') {
            const nx = (x / rect.width) - 0.5
            const ny = (y / rect.height) - 0.5
            const tiltX = (-ny * maxTilt * 2).toFixed(2)
            const tiltY = (nx * maxTilt * 2).toFixed(2)
            el.style.setProperty('--glass-tilt-x', `${tiltX}deg`)
            el.style.setProperty('--glass-tilt-y', `${tiltY}deg`)
          } else {
            el.style.setProperty('--glass-tilt-x', '0deg')
            el.style.setProperty('--glass-tilt-y', '0deg')
          }
        })
      },
      onLeave() {
        latestEvent = null
        if (state.rafId !== null) {
          cancelAnimationFrame(state.rafId)
          state.rafId = null
        }
        el.style.setProperty('--glass-glow-opacity', '0')
        el.style.setProperty('--glass-tilt-x', '0deg')
        el.style.setProperty('--glass-tilt-y', '0deg')
      },
    }

    el.addEventListener('pointermove', state.onMove, { passive: true })
    el.addEventListener('pointerleave', state.onLeave)
    stateMap.set(el, state)
  },

  unmounted(el) {
    const state = stateMap.get(el)
    if (!state) return
    if (state.rafId !== null) {
      cancelAnimationFrame(state.rafId)
    }
    el.removeEventListener('pointermove', state.onMove)
    el.removeEventListener('pointerleave', state.onLeave)
    stateMap.delete(el)
  },
}
