<template>
  <canvas
    ref="canvasRef"
    class="frost-particles-canvas pointer-events-none fixed inset-0 z-[1]"
  />
</template>

<script setup lang="ts">
import { kTheme } from '@/composables/theme'
import { useMotionSettings } from '@/composables/motion'
import { getCappedDevicePixelRatio } from '@/composables/renderPause'
import { injection } from '@/util/inject'
import { onMounted, onUnmounted, ref, watch } from 'vue'

const canvasRef = ref<HTMLCanvasElement | null>(null)
const { isDark } = injection(kTheme)
const { shouldPauseRender, particleBudget, prefersReduced } = useMotionSettings()

interface Particle {
  x: number
  y: number
  radius: number
  baseAlpha: number
  alpha: number
  vy: number
  vx: number
  angle: number
  swaySpeed: number
  swayAmount: number
  pulseSpeed: number
  color: string
}

interface ParticleProfile {
  colors: string[]
  glowRgb: string
  vxRange: [number, number]
  vyRange: [number, number]
  swaySpeedRange: [number, number]
  swayAmountRange: [number, number]
}

const FROST_DARK_PROFILE: ParticleProfile = {
  colors: ['224, 242, 254', '186, 230, 253', '255, 255, 255', '240, 249, 255', '147, 197, 253'],
  glowRgb: '186, 230, 253',
  vxRange: [-0.125, 0.125],
  vyRange: [0.4, 0.95],
  swaySpeedRange: [0.008, 0.023],
  swayAmountRange: [0.4, 1.0],
}

const FROST_LIGHT_PROFILE: ParticleProfile = {
  ...FROST_DARK_PROFILE,
  colors: ['14, 165, 233', '56, 189, 248', '2, 132, 199', '125, 211, 252'],
  glowRgb: '56, 189, 248',
}

let animationId: number | null = null
let lastRenderTime = 0
let width = 0
let height = 0
let particles: Particle[] = []

let mouseX = -1000
let mouseY = -1000
let targetParallaxX = 0
let targetParallaxY = 0
let currentParallaxX = 0
let currentParallaxY = 0

function randomIn([min, max]: [number, number]): number {
  return min + Math.random() * (max - min)
}

function getActiveProfile(): ParticleProfile {
  return isDark.value ? FROST_DARK_PROFILE : FROST_LIGHT_PROFILE
}

function prefersReducedMotion(): boolean {
  return prefersReduced.value || (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
}

function onMouseMove(e: MouseEvent) {
  if (shouldPauseRender.value) return
  mouseX = e.clientX
  mouseY = e.clientY
  const w = width || window.innerWidth || 1
  const h = height || window.innerHeight || 1
  targetParallaxX = (e.clientX / w - 0.5) * 32
  targetParallaxY = (e.clientY / h - 0.5) * 20
}

function onMouseLeave() {
  targetParallaxX = 0
  targetParallaxY = 0
  mouseX = -1000
  mouseY = -1000
}

function spawnCoordinate(w: number, h: number, initial: boolean): { x: number; y: number } {
  if (initial) {
    return { x: Math.random() * w, y: Math.random() * h }
  }
  return { x: Math.random() * w, y: -12 }
}

function createParticle(w: number, h: number, initial = false): Particle {
  const profile = getActiveProfile()
  const radius = Math.random() * 2.2 + 1.2
  // Keep alpha subtle as requested: "halka-halka dikhe bas, zyada nahi dikhne chahiye"
  const baseAlpha = Math.random() * 0.32 + 0.18
  const color = profile.colors[Math.floor(Math.random() * profile.colors.length)]
  const { x, y } = spawnCoordinate(w, h, initial)
  return {
    x,
    y,
    radius,
    baseAlpha,
    alpha: baseAlpha,
    vy: randomIn(profile.vyRange),
    vx: randomIn(profile.vxRange),
    angle: Math.random() * Math.PI * 2,
    swaySpeed: randomIn(profile.swaySpeedRange),
    swayAmount: randomIn(profile.swayAmountRange),
    pulseSpeed: Math.random() * 0.02 + 0.01,
    color,
  }
}

function resize() {
  if (!canvasRef.value) return
  const dpr = Math.min(getCappedDevicePixelRatio(particleBudget.value.maxDpr), 1)
  width = window.innerWidth
  height = window.innerHeight
  canvasRef.value.width = width * dpr
  canvasRef.value.height = height * dpr
  canvasRef.value.style.width = `${width}px`
  canvasRef.value.style.height = `${height}px`

  const ctx = canvasRef.value.getContext('2d')
  if (ctx) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
}

function initParticles() {
  particles = []
  const count = particleBudget.value.count
  for (let i = 0; i < count; i++) {
    particles.push(createParticle(width, height, true))
  }
}

function scheduleNextFrame() {
  animationId = requestAnimationFrame((ts) => render(true, ts))
}

function render(animateFrame = true, timestamp = 0) {
  if (!canvasRef.value) return
  const frameIntervalMs = 1000 / Math.max(10, Math.min(particleBudget.value.fps, 30))
  if (animateFrame && timestamp > 0 && lastRenderTime > 0 && timestamp - lastRenderTime < frameIntervalMs) {
    if (!prefersReducedMotion() && !shouldPauseRender.value) {
      scheduleNextFrame()
    } else {
      animationId = null
    }
    return
  }

  const dtScale = animateFrame && timestamp > 0 && lastRenderTime > 0
    ? Math.min(2.5, Math.max(0.5, (timestamp - lastRenderTime) / 16.667))
    : 1
  if (animateFrame && timestamp > 0) {
    lastRenderTime = timestamp
  }

  const ctx = canvasRef.value.getContext('2d')
  if (!ctx) return

  const profile = getActiveProfile()
  ctx.clearRect(0, 0, width, height)

  const parallaxLerp = Math.min(0.25, 0.05 * dtScale)
  currentParallaxX += (targetParallaxX - currentParallaxX) * parallaxLerp
  currentParallaxY += (targetParallaxY - currentParallaxY) * parallaxLerp

  for (let i = 0; i < particles.length; i++) {
    const p = particles[i]
    if (animateFrame) {
      p.angle += p.swaySpeed * dtScale
      p.x += (Math.sin(p.angle) * p.swayAmount + p.vx) * dtScale
      p.y += p.vy * dtScale
      p.alpha = p.baseAlpha + Math.sin(p.angle * 2) * 0.08

      // Gentle cursor breeze repulsion
      if (mouseX > -500 && mouseY > -500) {
        const dx = p.x - mouseX
        const dy = p.y - mouseY
        const distSq = dx * dx + dy * dy
        if (distSq < 10000 && distSq > 0) {
          const dist = Math.sqrt(distSq)
          const force = (1 - dist / 100) * 0.7 * dtScale
          p.x += (dx / dist) * force
          p.y += (dy / dist) * (force * 0.4)
        }
      }

      if (p.y > height + 20 || p.y < -20 || p.x < -30 || p.x > width + 30) {
        particles[i] = createParticle(width, height, false)
        continue
      }
    }

    const depth = Math.min(1.6, p.radius / 1.8)
    const renderX = p.x + currentParallaxX * depth
    const renderY = p.y + currentParallaxY * depth
    const alpha = Math.max(0.12, Math.min(0.7, p.alpha))

    ctx.beginPath()
    ctx.arc(renderX, renderY, p.radius * 2.2, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(${profile.glowRgb}, ${alpha * 0.28})`
    ctx.fill()

    ctx.beginPath()
    ctx.arc(renderX, renderY, p.radius, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(${p.color}, ${alpha})`
    ctx.fill()
  }

  if (animateFrame && !prefersReducedMotion() && !shouldPauseRender.value) {
    scheduleNextFrame()
  } else {
    animationId = null
  }
}

function retargetParticlesForTheme() {
  const profile = getActiveProfile()
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i]
    p.color = profile.colors[Math.floor(Math.random() * profile.colors.length)]
  }
  if (prefersReducedMotion()) {
    render(false)
  }
}

watch(isDark, retargetParticlesForTheme)

watch(particleBudget, () => {
  resize()
  initParticles()
  if (prefersReducedMotion()) {
    render(false)
  }
})

watch(shouldPauseRender, (paused) => {
  if (paused) {
    if (animationId !== null) {
      cancelAnimationFrame(animationId)
      animationId = null
    }
  } else if (!prefersReducedMotion() && animationId === null && canvasRef.value) {
    lastRenderTime = 0
    scheduleNextFrame()
  }
})

onMounted(() => {
  resize()
  initParticles()
  window.addEventListener('resize', resize)
  window.addEventListener('mousemove', onMouseMove, { passive: true })
  document.addEventListener('mouseleave', onMouseLeave)
  if (prefersReducedMotion()) {
    render(false)
  } else if (!shouldPauseRender.value) {
    lastRenderTime = 0
    scheduleNextFrame()
  }
})

onUnmounted(() => {
  if (animationId !== null) {
    cancelAnimationFrame(animationId)
    animationId = null
  }
  window.removeEventListener('resize', resize)
  window.removeEventListener('mousemove', onMouseMove)
  document.removeEventListener('mouseleave', onMouseLeave)
})
</script>

<style scoped>
.frost-particles-canvas {
  width: 100vw;
  height: 100vh;
  pointer-events: none;
  contain: strict;
}
</style>
