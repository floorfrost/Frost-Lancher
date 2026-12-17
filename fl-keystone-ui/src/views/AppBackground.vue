<template>
  <div class="absolute z-0 h-full w-full overflow-hidden pointer-events-none">
    <div
      v-if="!effectiveVideo || !videoReady"
      class="absolute z-0 h-full w-full bg-cover bg-center"
      :style="{ backgroundImage: `url(${bgPoster})`, filter: IS_ANDROID ? undefined : `blur(${blur}px)` }"
    />
    <transition
      name="fade-transition"
    >
      <video
        v-if="!IS_ANDROID && effectiveVideo"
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
      <img
        v-else-if="backgroundImage?.type === 'image' && backgroundType === BackgroundType.IMAGE"
        :key="backgroundImage.url"
        :src="backgroundImage.url"
        class="absolute z-0 h-full w-full"
        :style="{ filter: IS_ANDROID ? undefined : `blur(${blur}px)`, 'object-fit': backgroundImageFit }"
      >
    </transition>

    <transition
      name="fade-transition"
    >
      <div
        v-if="effectiveVideo"
        class="z-1 pointer-events-none absolute inset-0 transition-colors duration-300"
        :class="isDark ? 'bg-black/25' : 'bg-white/62 backdrop-brightness-115 backdrop-saturate-110'"
      />
      <div
        v-else-if="((backgroundColorOverlay && !isHome) || backgroundType === BackgroundType.NONE) && !customBackgroundVideo"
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
import { inject } from 'vue'

const customCss = inject(kCustomCss)
const customBackgroundVideo = computed(() => customCss?.customBackgroundVideo.value || '')

const { isDark, sideBarColor, backgroundColorOverlay, backgroundColor, blur, backgroundImage, backgroundType, particleMode, backgroundImageFit, volume } = injection(kTheme)
const { shouldPauseRender } = useRenderPause()
const videoRef = ref(null as null | HTMLVideoElement)
const videoReady = ref(false)
const isMuted = computed(() => volume.value <= 0)

const defaultBgVideo = ref('')
if (!IS_ANDROID) {
  void import('@/assets/bg1.mp4').then((m) => {
    defaultBgVideo.value = m.default
  })
}

const effectiveVideo = computed(() => {
  if (IS_ANDROID) return ''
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

const route = useRoute()
const isHome = computed(() => route.path === '/')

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
</style>
