<template>
  <div ref="containerRef" class="aurora-bg-container" />
</template>

<script lang="ts" setup>
import { getCappedDevicePixelRatio } from '@/composables/renderPause'
import { useMotionSettings } from '@/composables/motion'
import { kTheme } from '@/composables/theme'
import { injection } from '@/util/inject'
import {
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
} from 'three'
import { onMounted, onUnmounted, ref, watch } from 'vue'

const containerRef = ref<HTMLElement | null>(null)
const { isDark } = injection(kTheme)
const { shouldPauseRender, particleBudget, prefersReduced } = useMotionSettings()

const VERTEX_SHADER = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`

const FRAGMENT_SHADER = `
  precision highp float;

  varying vec2 vUv;
  uniform float uTime;
  uniform vec2 uResolution;
  uniform vec2 uMouse;
  uniform float uLightTheme;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 4; i++) {
      v += amp * noise(p);
      p = rot * p * 2.02;
      amp *= 0.5;
    }
    return v;
  }

  float auroraRibbon(vec2 uv, float t, float offset, float freq) {
    float wave = sin(uv.x * freq + t * 0.42 + offset) * 0.14
               + cos(uv.x * (freq * 1.7) - t * 0.28 + offset * 2.0) * 0.07;
    float turb = (fbm(vec2(uv.x * 2.1 + t * 0.14 + offset, uv.y * 1.6 - t * 0.08)) - 0.5) * 0.22;
    float dist = abs(uv.y - (0.56 + wave + turb));
    float ribbon = smoothstep(0.32, 0.0, dist);
    float curtain = smoothstep(0.18, 0.82, uv.y) * smoothstep(1.05, 0.45, uv.y);
    return ribbon * curtain;
  }

  void main() {
    vec2 aspect = vec2(uResolution.x / max(1.0, uResolution.y), 1.0);
    vec2 uv = vUv;
    vec2 centered = (uv - 0.5) * aspect;
    vec2 mouseShift = (uMouse - 0.5) * 0.06;

    float t = uTime;

    // Deep Arctic sky base
    vec3 darkBase = mix(vec3(0.015, 0.032, 0.078), vec3(0.045, 0.095, 0.195), smoothstep(0.0, 1.0, uv.y));
    vec3 lightBase = mix(vec3(0.84, 0.92, 0.99), vec3(0.70, 0.85, 0.98), smoothstep(0.0, 1.0, uv.y));
    vec3 col = mix(darkBase, lightBase, uLightTheme);

    // Three layered flowing aurora curtains
    float r1 = auroraRibbon(uv + mouseShift * 0.8, t, 0.0, 3.2);
    float r2 = auroraRibbon(uv - mouseShift * 0.5 + vec2(0.0, 0.08), t * 1.18, 2.4, 4.4);
    float r3 = auroraRibbon(uv + mouseShift * 0.3 - vec2(0.0, 0.06), t * 0.86, 4.7, 2.6);

    vec3 cyanIce = vec3(0.18, 0.78, 0.98);
    vec3 auroraTeal = vec3(0.14, 0.90, 0.76);
    vec3 auroraViolet = vec3(0.56, 0.34, 0.96);

    vec3 auroraCol = cyanIce * r1 * 0.78 + auroraTeal * r2 * 0.55 + auroraViolet * r3 * 0.45;
    float verticalShimmer = 0.75 + 0.25 * sin(uv.x * 26.0 + fbm(vec2(uv.x * 5.0, t * 0.3)) * 5.0 + t * 0.7);
    auroraCol *= verticalShimmer;

    // Subtle crisp starlight sparkle on dark theme
    float starGrid = noise(centered * 55.0 + vec2(t * 0.015, 0.0));
    float stars = pow(smoothstep(0.84, 0.995, starGrid), 3.0) * (1.0 - uLightTheme * 0.85);
    col += vec3(0.75, 0.92, 1.0) * stars * 0.45;

    // Combine aurora softly so foreground frosted glass cards stay legible
    col += auroraCol * mix(0.82, 0.42, uLightTheme);

    // Gentle radial vignette
    float vig = smoothstep(1.35, 0.28, length(centered));
    col *= mix(0.76, 1.0, vig);

    gl_FragColor = vec4(col, 1.0);
  }
`

let renderer: WebGLRenderer | undefined
let scene: Scene | undefined
let camera: OrthographicCamera | undefined
let material: ShaderMaterial | undefined
let geometry: PlaneGeometry | undefined
let resizeObserver: ResizeObserver | undefined
let rafId: number | null = null
let startTime = 0
let lastAuroraRenderTime = 0
let targetMouseX = 0.5
let targetMouseY = 0.5
let currentMouseX = 0.5
let currentMouseY = 0.5

const prefersReducedMotion = () =>
  prefersReduced.value || (typeof window !== 'undefined' && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches))

function renderFrame(elapsedSeconds: number) {
  if (!renderer || !scene || !camera || !material) return
  currentMouseX += (targetMouseX - currentMouseX) * 0.05
  currentMouseY += (targetMouseY - currentMouseY) * 0.05
  material.uniforms.uTime.value = elapsedSeconds
  material.uniforms.uMouse.value.set(currentMouseX, currentMouseY)
  renderer.render(scene, camera)
}

function tick(now: number) {
  if (!startTime) startTime = now
  const minInterval = particleBudget.value.fps >= 45 ? 0 : (1000 / Math.max(15, particleBudget.value.fps))
  if (minInterval === 0 || now - lastAuroraRenderTime >= minInterval) {
    lastAuroraRenderTime = now
    renderFrame((now - startTime) * 0.001)
  }
  if (!prefersReducedMotion() && !shouldPauseRender.value) {
    rafId = requestAnimationFrame(tick)
  } else {
    rafId = null
  }
}

function updateSize() {
  if (!containerRef.value || !renderer || !material) return
  const width = Math.max(1, containerRef.value.clientWidth || window.innerWidth)
  const height = Math.max(1, containerRef.value.clientHeight || window.innerHeight)
  renderer.setSize(width, height, false)
  material.uniforms.uResolution.value.set(width, height)
}

function onMouseMove(e: MouseEvent) {
  if (shouldPauseRender.value) return
  const w = Math.max(1, window.innerWidth)
  const h = Math.max(1, window.innerHeight)
  targetMouseX = e.clientX / w
  targetMouseY = 1.0 - e.clientY / h
}

watch(shouldPauseRender, (paused) => {
  if (paused) {
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
  } else if (!prefersReducedMotion() && rafId === null && renderer) {
    rafId = requestAnimationFrame(tick)
  }
})

onMounted(() => {
  const container = containerRef.value
  if (!container) return
  try {
    renderer = new WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'low-power' })
    renderer.setPixelRatio(getCappedDevicePixelRatio(particleBudget.value.maxDpr))
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.domElement.style.display = 'block'
    container.appendChild(renderer.domElement)

    scene = new Scene()
    camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
    geometry = new PlaneGeometry(2, 2)
    material = new ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uResolution: { value: new Vector2(window.innerWidth, window.innerHeight) },
        uMouse: { value: new Vector2(0.5, 0.5) },
        uLightTheme: { value: isDark.value ? 0.0 : 1.0 },
      },
      depthWrite: false,
      depthTest: false,
    })

    const quad = new Mesh(geometry, material)
    scene.add(quad)

    updateSize()
    resizeObserver = new ResizeObserver(updateSize)
    resizeObserver.observe(container)

    window.addEventListener('mousemove', onMouseMove, { passive: true })

    if (prefersReducedMotion()) {
      renderFrame(2.5)
    } else if (!shouldPauseRender.value) {
      rafId = requestAnimationFrame(tick)
    }
  } catch (err) {
    console.warn('Aurora shader background unavailable:', err)
  }
})

watch(particleBudget, (budget) => {
  if (renderer) {
    renderer.setPixelRatio(getCappedDevicePixelRatio(budget.maxDpr))
    updateSize()
  }
})

watch(isDark, (dark) => {
  if (material) {
    material.uniforms.uLightTheme.value = dark ? 0.0 : 1.0
    if (prefersReducedMotion()) {
      renderFrame(2.5)
    }
  }
})

onUnmounted(() => {
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
  window.removeEventListener('mousemove', onMouseMove)
  resizeObserver?.disconnect()
  geometry?.dispose()
  material?.dispose()
  if (renderer) {
    renderer.dispose()
    renderer.domElement.remove()
  }
  renderer = undefined
  scene = undefined
  camera = undefined
  material = undefined
  geometry = undefined
})
</script>

<style scoped>
.aurora-bg-container {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
}
</style>
