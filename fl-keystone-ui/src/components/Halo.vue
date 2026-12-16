<template>
  <div
    ref="halo"
    :style="{ filter: blurFilter }"
  />
</template>

<script lang="ts">
import { computed, defineComponent, onMounted, onUnmounted, ref, watch } from 'vue'
import { useMotionSettings } from '@/composables/motion'
import {
  Camera, Color, LinearFilter, Mesh,
  PlaneGeometry, RGBAFormat, Scene,
  ShaderMaterial,
  TextureLoader, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from 'three'

// TODO: fix this after refactor halo
// TODO: verify RGBAFormat vs RGBFormat
window.THREE = {
  LinearFilter,
  WebGLRenderTarget,
  RGBFormat: RGBAFormat,
  RGBAFormat,
  Vector3,
  Color,
  Vector2,
  WebGLRenderer,
  Scene,
  ShaderMaterial,
  TextureLoader,
  Mesh,
  PlaneGeometry,
  Camera,
} as any

// @ts-ignore
// eslint-disable-next-line import/first
import initHalo from './halo'
// eslint-disable-next-line import/first
import { injection } from '@/util/inject'
// eslint-disable-next-line import/first
import { kTheme } from '@/composables/theme'

export default defineComponent({
  setup() {
    const halo = ref(null as any)
    const { isDark } = injection(kTheme)
    const { shouldPauseRender, effectiveTier, prefersReduced } = useMotionSettings()
    const blurFilter = computed(() => {
      if (effectiveTier.value === 'lite') return 'none'
      if (effectiveTier.value === 'balanced') return 'blur(5px)'
      return 'blur(10px)'
    })
    let effect: any
    onMounted(() => {
      effect = initHalo({
        el: halo.value,
        THREE: window.THREE,
        lightTheme: isDark.value ? 0 : 1,
      })
      const syncSpeed = () => {
        const paused = shouldPauseRender.value || prefersReduced.value
        effect?.setOptions?.({
          speed: paused ? 0 : effectiveTier.value === 'lite' ? 0.5 : 1.0,
          mouseEase: effectiveTier.value !== 'lite',
        })
      }
      syncSpeed()
      watch(isDark, (dark) => {
        effect?.setOptions?.({ lightTheme: dark ? 0 : 1 })
      })
      watch([shouldPauseRender, effectiveTier, prefersReduced], syncSpeed)
    })
    onUnmounted(() => {
      effect?.destroy?.()
      effect = undefined
    })
    return { halo, blurFilter }
  },
})

</script>
