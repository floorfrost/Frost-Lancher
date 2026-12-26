<template>
  <canvas
    ref="canvasRef"
    class="oc-parallax-grid pointer-events-none select-none"
    aria-hidden="true"
  />
</template>

<script lang="ts" setup>
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { useRenderPause } from '@/composables/renderPause'

/**
 * Interactive radial-falloff dot lattice inspired by OneClient's ParallaxGrid.
 * Tracks pointer movement relative to the window center with smooth damping
 * and stops cleanly when `enabled` is false or reduced motion is preferred.
 */
const props = withDefaults(defineProps<{
  enabled?: boolean
  tint?: string
}>(), {
  enabled: true,
  tint: '',
})

const SPACING = 26
const DOT_RADIUS = 1.6
const DRIFT = 14
const PEAK_ALPHA = 0.7
const LERP = 0.12

const canvasRef = ref<HTMLCanvasElement | null>(null)
const { shouldPauseRender } = useRenderPause()

let targetOffsetX = 0
let targetOffsetY = 0
let currentOffsetX = 0
let currentOffsetY = 0
let rafId: number | null = null
let resizeObserver: ResizeObserver | null = null

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function drawGrid() {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const rect = canvas.getBoundingClientRect()
  const width = Math.max(1, rect.width)
  const height = Math.max(1, rect.height)
  const dpr = window.devicePixelRatio || 1

  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
  }

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, height)

  const computed = getComputedStyle(canvas)
  const dotColor = (props.tint || computed.getPropertyValue('--oc-text-secondary') || '#8A91A6').trim()
  const cx = width * 0.5
  const cy = height * 0.5
  const maxDist = Math.max(1, Math.min(cx, cy))

  const startX = -SPACING * 2 + (currentOffsetX % SPACING)
  const startY = -SPACING * 2 + (currentOffsetY % SPACING)

  ctx.fillStyle = dotColor
  for (let x = startX; x < width + SPACING * 2; x += SPACING) {
    for (let y = startY; y < height + SPACING * 2; y += SPACING) {
      const dist = Math.hypot(x - cx, y - cy) / maxDist
      if (dist >= 1) continue
      const falloff = 1 - dist * dist
      const alpha = PEAK_ALPHA * falloff
      if (alpha <= 0.01) continue
      ctx.globalAlpha = alpha
      ctx.beginPath()
      ctx.arc(x, y, DOT_RADIUS, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.globalAlpha = 1
}

function scheduleTick() {
  if (rafId !== null || shouldPauseRender.value) return
  const tick = () => {
    rafId = null
    if (shouldPauseRender.value) return
    const motionAllowed = props.enabled && !prefersReducedMotion()
    const goalX = motionAllowed ? targetOffsetX : 0
    const goalY = motionAllowed ? targetOffsetY : 0

    currentOffsetX += (goalX - currentOffsetX) * LERP
    currentOffsetY += (goalY - currentOffsetY) * LERP

    const settled = Math.abs(goalX - currentOffsetX) < 0.08 && Math.abs(goalY - currentOffsetY) < 0.08
    if (settled) {
      currentOffsetX = goalX
      currentOffsetY = goalY
    }

    drawGrid()

    if (!settled) {
      rafId = window.requestAnimationFrame(tick)
    }
  }
  rafId = window.requestAnimationFrame(tick)
}

function onPointerMove(e: PointerEvent) {
  if (!props.enabled || shouldPauseRender.value || prefersReducedMotion()) return
  const winW = Math.max(1, window.innerWidth)
  const winH = Math.max(1, window.innerHeight)
  const nx = Math.max(-1, Math.min(1, ((e.clientX / winW) - 0.5) * 2))
  const ny = Math.max(-1, Math.min(1, ((e.clientY / winH) - 0.5) * 2))
  targetOffsetX = -nx * DRIFT
  targetOffsetY = -ny * DRIFT
  scheduleTick()
}

function onPointerLeave() {
  targetOffsetX = 0
  targetOffsetY = 0
  scheduleTick()
}

watch(shouldPauseRender, (paused) => {
  if (paused) {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId)
      rafId = null
    }
  } else {
    scheduleTick()
  }
})

watch(() => props.enabled, (enabled) => {
  if (!enabled) {
    targetOffsetX = 0
    targetOffsetY = 0
  }
  scheduleTick()
})

onMounted(() => {
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  window.addEventListener('pointerleave', onPointerLeave, { passive: true })
  if (typeof ResizeObserver !== 'undefined' && canvasRef.value) {
    resizeObserver = new ResizeObserver(() => {
      drawGrid()
    })
    resizeObserver.observe(canvasRef.value)
  }
  drawGrid()
})

onUnmounted(() => {
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerleave', onPointerLeave)
  if (rafId !== null) {
    window.cancelAnimationFrame(rafId)
    rafId = null
  }
  resizeObserver?.disconnect()
  resizeObserver = null
})
</script>

<style scoped>
.oc-parallax-grid {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
</style>
