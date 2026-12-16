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
import { SkinAnimationType, useSkinAnimation } from '@/composables/userSkinAnimation'
import { injection } from '@/util/inject'
import { onMounted, onUnmounted, ref, watch } from 'vue'

const canvasRef = ref<HTMLCanvasElement | null>(null)
const { isDark } = injection(kTheme)
const { selectedAnimation } = useSkinAnimation()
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
  streakLen: number
}

interface StanceParticleProfile {
  colors: string[]
  glowRgb: string
  vxRange: [number, number]
  vyRange: [number, number]
  swaySpeedRange: [number, number]
  swayAmountRange: [number, number]
  streakLen: number
}

const STANCE_PROFILES: Record<SkinAnimationType, StanceParticleProfile> = {
  frost: {
    colors: ['224, 242, 254', '186, 230, 253', '255, 255, 255', '240, 249, 255', '147, 197, 253'],
    glowRgb: '186, 230, 253',
    vxRange: [-0.125, 0.125],
    vyRange: [0.4, 0.95],
    swaySpeedRange: [0.008, 0.023],
    swayAmountRange: [0.4, 1.0],
    streakLen: 0,
  },
  slayer: {
    colors: ['255, 138, 76', '251, 146, 60', '253, 224, 71', '248, 113, 113', '255, 237, 213'],
    glowRgb: '251, 146, 60',
    vxRange: [-0.18, 0.18],
    vyRange: [-0.95, -0.38],
    swaySpeedRange: [0.014, 0.03],
    swayAmountRange: [0.45, 1.1],
    streakLen: 0,
  },
  jett: {
    colors: ['224, 242, 254', '125, 211, 252', '255, 255, 255', '186, 230, 253'],
    glowRgb: '56, 189, 248',
    vxRange: [0.65, 1.35],
    vyRange: [-0.35, -0.05],
    swaySpeedRange: [0.01, 0.024],
    swayAmountRange: [0.2, 0.55],
    streakLen: 9,
  },
  gojo: {
    colors: ['254, 249, 195', '253, 224, 71', '255, 255, 255', '254, 240, 138'],
    glowRgb: '250, 204, 21',
    vxRange: [-0.08, 0.08],
    vyRange: [-0.48, -0.18],
    swaySpeedRange: [0.006, 0.016],
    swayAmountRange: [0.25, 0.6],
    streakLen: 0,
  },
  ender: {
    colors: ['192, 132, 252', '216, 180, 254', '232, 121, 249', '103, 232, 249', '167, 139, 250'],
    glowRgb: '192, 132, 252',
    vxRange: [-0.22, 0.22],
    vyRange: [-0.75, -0.25],
    swaySpeedRange: [0.012, 0.028],
    swayAmountRange: [0.55, 1.2],
    streakLen: 0,
  },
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

function getActiveProfile(): StanceParticleProfile {
  const stance = selectedAnimation.value
  const base = STANCE_PROFILES[stance] || STANCE_PROFILES.frost
  if (stance === 'frost' && !isDark.value) {
    return {
      ...base,
      colors: ['14, 165, 233', '56, 189, 248', '2, 132, 199', '125, 211, 252'],
      glowRgb: '56, 189, 248',
    }
  }
  return base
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

function spawnCoordinate(w: number, h: number, profile: StanceParticleProfile, initial: boolean): { x: number; y: number } {
  if (initial) {
    return { x: Math.random() * w, y: Math.random() * h }
  }
  const avgVx = (profile.vxRange[0] + profile.vxRange[1]) * 0.5
  const avgVy = (profile.vyRange[0] + profile.vyRange[1]) * 0.5
  if (Math.abs(avgVx) > Math.abs(avgVy)) {
    return { x: avgVx > 0 ? -16 : w + 16, y: Math.random() * h }
  }
  return { x: Math.random() * w, y: avgVy >= 0 ? -12 : h + 12 }
}

function createParticle(w: number, h: number, initial = false): Particle {
  const profile = getActiveProfile()
  const radius = Math.random() * 2.2 + 1.2
  // Keep alpha subtle as requested: "halka-halka dikhe bas, zyada nahi dikhne chahiye"
  const baseAlpha = Math.random() * 0.32 + 0.18
  const color = profile.colors[Math.floor(Math.random() * profile.colors.length)]
  const { x, y } = spawnCoordinate(w, h, profile, initial)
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
    streakLen: profile.streakLen ? profile.streakLen * (0.7 + Math.random() * 0.6) : 0,
  }
}

function resize() {
  if (!canvasRef.value) return
  const dpr = getCappedDevicePixelRatio(particleBudget.value.maxDpr)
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
  const frameIntervalMs = 1000 / Math.max(10, particleBudget.value.fps)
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

    if (p.streakLen > 0) {
      const tailX = renderX - p.streakLen
      const tailY = renderY + p.streakLen * 0.22
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(renderX, renderY)
      ctx.lineTo(tailX, tailY)
      ctx.strokeStyle = `rgba(${profile.glowRgb}, ${alpha * 0.34})`
      ctx.lineWidth = Math.max(3.0, p.radius * 2.1)
      ctx.stroke()

      ctx.beginPath()
      ctx.moveTo(renderX, renderY)
      ctx.lineTo(tailX, tailY)
      ctx.strokeStyle = `rgba(${p.color}, ${alpha})`
      ctx.lineWidth = Math.max(1.1, p.radius * 0.75)
      ctx.stroke()
    } else {
      ctx.beginPath()
      ctx.arc(renderX, renderY, p.radius * 2.2, 0, Math.PI * 2)
      ctx.fillStyle = `rgba(${profile.glowRgb}, ${alpha * 0.28})`
      ctx.fill()

      ctx.beginPath()
      ctx.arc(renderX, renderY, p.radius, 0, Math.PI * 2)
      ctx.fillStyle = `rgba(${p.color}, ${alpha})`
      ctx.fill()
    }
  }

  if (animateFrame && !prefersReducedMotion() && !shouldPauseRender.value) {
    scheduleNextFrame()
  } else {
    animationId = null
  }
}

function retargetParticlesForStance() {
  const profile = getActiveProfile()
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i]
    p.color = profile.colors[Math.floor(Math.random() * profile.colors.length)]
    p.vx = randomIn(profile.vxRange)
    p.vy = randomIn(profile.vyRange)
    p.swaySpeed = randomIn(profile.swaySpeedRange)
    p.swayAmount = randomIn(profile.swayAmountRange)
    p.streakLen = profile.streakLen ? profile.streakLen * (0.7 + Math.random() * 0.6) : 0
  }
  if (prefersReducedMotion()) {
    render(false)
  }
}

watch(selectedAnimation, retargetParticlesForStance)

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
