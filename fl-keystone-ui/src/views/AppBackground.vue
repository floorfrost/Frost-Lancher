<template>
  <div class="absolute z-0 h-full w-full overflow-hidden pointer-events-none">
    <div
      class="h-full w-full transition-transform duration-150 ease-out"
      :style="parallaxWrapperStyle"
    >
    <div
      v-if="(!effectiveVideo || !videoReady) && !displayImageUrl"
      class="absolute z-0 h-full w-full bg-cover bg-center"
      :style="{ backgroundImage: `url(${bgPoster})`, filter: IS_ANDROID ? undefined : `blur(${blur}px)` }"
    />
    <transition
      name="fade-transition"
      mode="out-in"
    >
      <img
        v-if="displayImageUrl"
        :key="displayImageUrl"
        :src="displayImageUrl"
        class="absolute z-0 h-full w-full object-cover"
        :style="{ filter: heroImageFilter, 'object-fit': backgroundImageFit || 'cover' }"
      >
      <video
        v-else-if="!IS_ANDROID && effectiveVideo"
        ref="videoRef"
        :key="`video-${effectiveVideo}`"
        class="absolute z-0 h-full w-full object-cover"
        :style="{ filter: `blur(${blur}px)`, 'object-fit': backgroundImageFit }"
        :src="effectiveVideo"
        :poster="bgPoster"
        autoplay
        loop
        muted
        playsinline
        @canplay="onVideoCanPlay"
        @error="onVideoError"
      />
      <Particles
        v-else-if="!IS_ANDROID && backgroundType === BackgroundType.PARTICLE"
        :color="isDark ? '#dedede' : '#0284c7'"
        class="absolute z-0 h-full w-full"
        :style="{ filter: `blur(${blur}px)` }"
        :click-mode="particleMode"
      />
      <Halo
        v-else-if="!IS_ANDROID && backgroundType === BackgroundType.HALO"
        class="absolute z-0 h-full w-full"
        :style="{ filter: `blur(${blur}px)` }"
      />
      <Aurora
        v-else-if="!IS_ANDROID && backgroundType === BackgroundType.AURORA"
        class="absolute z-0 h-full w-full"
        :style="{ filter: `blur(${blur}px)` }"
      />
    </transition>
    </div>

    <!-- Clean-room OneClient-inspired spotlight vignette & page backdrop scrim -->
    <div
      v-if="effectiveShell"
      class="oc-vignette-overlay absolute inset-0 z-2 pointer-events-none"
      aria-hidden="true"
    />
    <div
      v-if="effectiveShell"
      class="oc-page-scrim absolute inset-0 z-2 pointer-events-none transition-opacity duration-300"
      :style="{ opacity: isOverHeroArt ? 0 : 1 }"
      aria-hidden="true"
    />

    <transition
      name="fade-transition"
    >
      <div
        v-if="effectiveVideo && !effectiveShell"
        class="z-1 pointer-events-none absolute inset-0 transition-colors duration-300"
        :class="isDark ? 'bg-black/25' : 'bg-white/62 backdrop-brightness-115 backdrop-saturate-110'"
      />
      <div
        v-else-if="!effectiveShell && ((backgroundColorOverlay && !isHome) || backgroundType === BackgroundType.NONE) && !customBackgroundVideo"
        class="z-3 absolute h-full w-full"
        :style="{ 'background': backgroundColor }"
      />
    </transition>
  </div>
</template>
<script lang="ts" setup>
import bgPoster from '@/assets/bg_fallback.jpg'
import Aurora from '@/components/Aurora.vue'
import Halo from '@/components/Halo.vue'
import Particles from '@/components/Particles.vue'
import { injection } from '@/util/inject'
import { IS_ANDROID } from '@/composables/platformTarget'
import { kTheme, BackgroundType } from '@/composables/theme'
import { useRenderPause } from '@/composables/renderPause'
import { kCustomCss } from '@/composables/customCss'
import { kInstance } from '@/composables/instance'
import { getDefaultPresetForInstance, resolveInstanceBackgroundUrl } from '@/composables/instanceBackgroundPresets'
import { useOneClientLayout } from '@/composables/oneClientLayout'
import { useOneClientTheme } from '@/composables/oneClientTheme'
import { kSidebarSettings } from '@/composables/sidebarSettings'
import { inject } from 'vue'

const customCss = inject(kCustomCss)
const customBackgroundVideo = computed(() => customCss?.customBackgroundVideo.value || '')

const { isDark, sideBarColor, backgroundColorOverlay, backgroundColor, blur, backgroundImage, backgroundType, particleMode, backgroundImageFit, volume } = injection(kTheme)
const { shouldPauseRender } = useRenderPause()
const videoRef = ref(null as null | HTMLVideoElement)
const videoReady = ref(false)
const isMuted = computed(() => volume.value <= 0)

const route = useRoute()
const isHome = computed(() => route.path === '/')

const sidebarSettings = inject(kSidebarSettings, null)
const effectiveShell = computed(() => !IS_ANDROID && (sidebarSettings?.style.value ?? 'oneclient') === 'oneclient')
const perInstanceBgEnabled = computed(() => sidebarSettings?.perInstanceBackground.value ?? true)
const activeInstance = inject(kInstance, undefined)

const resolvedExplicitImageUrl = computed(() =>
  backgroundImage.value?.type === 'image' && backgroundType.value === BackgroundType.IMAGE
    ? resolveInstanceBackgroundUrl(backgroundImage.value.url)
    : undefined,
)

const autoOneClientPresetUrl = computed(() => {
  if (!effectiveShell.value || !perInstanceBgEnabled.value) return ''
  if (customBackgroundVideo.value) return ''
  if (backgroundImage.value?.url) return ''
  if (
    backgroundType.value === BackgroundType.PARTICLE ||
    backgroundType.value === BackgroundType.HALO ||
    backgroundType.value === BackgroundType.AURORA ||
    backgroundType.value === BackgroundType.NONE
  ) {
    return ''
  }
  const inst = activeInstance?.instance.value
  if (!inst) return ''
  return getDefaultPresetForInstance(inst).url
})

const displayImageUrl = computed(() => resolvedExplicitImageUrl.value || autoOneClientPresetUrl.value || '')

const defaultBgVideo = ref('')
if (!IS_ANDROID) {
  void import('@/assets/bg1.mp4').then((m) => {
    defaultBgVideo.value = m.default
  })
}

const effectiveVideo = computed(() => {
  if (IS_ANDROID) return ''
  if (displayImageUrl.value) return ''
  if (customBackgroundVideo.value) return customBackgroundVideo.value
  if (backgroundImage.value?.type === 'image' && backgroundType.value === BackgroundType.IMAGE) {
    return ''
  }
  if (
    backgroundType.value === BackgroundType.PARTICLE ||
    backgroundType.value === BackgroundType.HALO ||
    backgroundType.value === BackgroundType.AURORA ||
    backgroundType.value === BackgroundType.NONE
  ) {
    return ''
  }
  if (backgroundType.value === BackgroundType.VIDEO && backgroundImage.value?.type === 'video' && backgroundImage.value.url) {
    return backgroundImage.value.url
  }
  return defaultBgVideo.value
})

function syncVideoPlayback() {
  const el = videoRef.value
  if (!el) return
  el.muted = isMuted.value
  el.volume = volume.value
  if (shouldPauseRender.value || !effectiveVideo.value) {
    el.pause()
  } else {
    el.play().catch(() => {})
  }
}

function onVideoCanPlay() {
  videoReady.value = true
  syncVideoPlayback()
}

onMounted(() => {
  nextTick(syncVideoPlayback)
})

watch(effectiveVideo, () => {
  videoReady.value = false
  nextTick(syncVideoPlayback)
})

function onVideoError(e: Event) {
  videoReady.value = false
  console.error('Background video load error:', e)
}

const { homeDrawerView } = useOneClientLayout()
const { parallaxBackground } = useOneClientTheme()
const isOverHeroArt = computed(() => effectiveShell.value && route.path === '/' && homeDrawerView.value === 'hero')
const heroImageFilter = computed(() => {
  if (IS_ANDROID) return undefined
  const parts: string[] = []
  if (blur.value > 0) parts.push(`blur(${blur.value}px)`)
  if (isOverHeroArt.value) parts.push('saturate(1.18) contrast(1.06) brightness(1.06)')
  return parts.join(' ') || undefined
})

const parallaxOffset = ref({ x: 0, y: 0 })
function onPointerMove(e: PointerEvent) {
  if (!isOverHeroArt.value || shouldPauseRender.value || !parallaxBackground.value) return
  const w = window.innerWidth || 1
  const h = window.innerHeight || 1
  const nx = (e.clientX / w) * 2 - 1
  const ny = (e.clientY / h) * 2 - 1
  parallaxOffset.value = { x: -nx * 10, y: -ny * 7 }
}

onMounted(() => {
  if (typeof window !== 'undefined' && !IS_ANDROID) {
    window.addEventListener('pointermove', onPointerMove, { passive: true })
  }
})
onUnmounted(() => {
  if (typeof window !== 'undefined' && !IS_ANDROID) {
    window.removeEventListener('pointermove', onPointerMove)
  }
})

const parallaxWrapperStyle = computed(() => {
  if (!effectiveShell.value || !isOverHeroArt.value || !parallaxBackground.value) return {}
  return {
    transform: `scale(1.06) translate3d(${parallaxOffset.value.x.toFixed(1)}px, ${parallaxOffset.value.y.toFixed(1)}px, 0)`,
  }
})

watch(volume, (newVolume) => {
  if (videoRef.value) {
    videoRef.value.volume = newVolume
  }
})

watch([shouldPauseRender, videoRef], syncVideoPlayback)


</script>
<style scoped>
.img-container {
  background: radial-gradient(ellipse at top right, transparent, v-bind(sideBarColor) 72%);
  position: absolute;
  min-width: 100%;
  min-height: 100%;
  z-index: 4;
}

.oc-vignette-overlay {
  background:
    linear-gradient(
      90deg,
      color-mix(in srgb, var(--oc-page), transparent 42%) 0%,
      color-mix(in srgb, var(--oc-page), transparent 78%) 36%,
      transparent 62%
    ),
    linear-gradient(
      180deg,
      color-mix(in srgb, var(--oc-page), transparent 64%) 0%,
      transparent 16%,
      transparent 74%,
      color-mix(in srgb, var(--oc-page), transparent 56%) 100%
    );
}

:global(html.dark) .oc-vignette-overlay {
  background:
    linear-gradient(
      90deg,
      rgba(9, 13, 18, 0.52) 0%,
      rgba(9, 13, 18, 0.20) 34%,
      rgba(9, 13, 18, 0) 58%
    ),
    linear-gradient(
      180deg,
      rgba(9, 13, 18, 0.34) 0%,
      rgba(9, 13, 18, 0) 16%,
      rgba(9, 13, 18, 0) 74%,
      rgba(9, 13, 18, 0.42) 100%
    );
}

.oc-page-scrim {
  background: linear-gradient(
    180deg,
    color-mix(in srgb, var(--oc-page), transparent 22%) 0%,
    var(--oc-page) 160px,
    var(--oc-page) 100%
  );
}
</style>
