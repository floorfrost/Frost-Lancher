<template>
  <div v-if="currentUrl" data-testid="audio-player" class="oc-audio-player non-moveable flex flex-grow-0 items-center gap-0">
    <div
      class="frost-audio-eq mr-1 shrink-0"
      :class="{ 'is-playing': playing }"
      aria-hidden="true"
    >
      <span class="frost-audio-eq__bar b1" />
      <span class="frost-audio-eq__bar b2" />
      <span class="frost-audio-eq__bar b3" />
      <span class="frost-audio-eq__bar b4" />
    </div>
    <span
      class="oc-audio-title max-w-[82px] xl:max-w-[116px] 2xl:max-w-40 overflow-hidden whitespace-nowrap text-xs font-medium cursor-pointer select-none hover:opacity-90 transition-opacity"
      role="button"
      tabindex="0"
      data-testid="audio-title-toggle"
      :aria-label="playing ? `Pause ${displayTitle}` : `Play ${displayTitle}`"
      @click="play"
      @keydown.enter.prevent="play"
      @keydown.space.prevent="play"
    >
      <Transition name="frost-status-swap" mode="out-in">
        <span :key="displayTitle" class="bar_content frost-ambient-anim" :class="{ 'bar_content--paused': !playing }">
          {{ displayTitle }}
        </span>
      </Transition>
    </span>
    <v-btn icon variant="text" size="x-small" density="compact" aria-label="Previous track" @click="prev">
      <v-icon size="16" class="mr-0"> skip_previous </v-icon>
    </v-btn>
    <v-btn
      icon
      variant="text"
      size="x-small"
      density="compact"
      data-testid="audio-play-toggle"
      :aria-label="playing ? 'Pause music' : 'Play music'"
      @click="play"
    >
      <v-icon size="16" class="mr-0">
        {{ playing ? 'pause' : 'play_arrow' }}
      </v-icon>
    </v-btn>
    <v-btn icon variant="text" size="x-small" density="compact" aria-label="Next track" @click="next">
      <v-icon size="16" class="mr-0"> skip_next </v-icon>
    </v-btn>
    <v-btn
      icon
      variant="text"
      size="x-small"
      density="compact"
      :aria-label="shuffle ? 'Shuffle on' : 'Repeat mode'"
      @click="shuffle = !shuffle"
    >
      <v-icon size="15" class="mr-0">
        {{ shuffle ? 'shuffle' : 'repeat' }}
      </v-icon>
    </v-btn>
    <v-menu location="top">
      <template #activator="{ props }">
        <v-btn icon variant="text" size="x-small" density="compact" aria-label="Volume" v-bind="props" @wheel="onWheel">
          <v-icon size="15" class="mr-0"> volume_up </v-icon>
        </v-btn>
      </template>
      <v-slider
        v-model="volume"
        direction="vertical"
        hide-details
        :step="0.01"
        :max="1"
        :min="0"
        density="compact"
        @wheel="onWheel"
      />
    </v-menu>
    <audio ref="audio" :src="currentUrl" :preload="userWantsPlaying ? 'auto' : 'metadata'" />
  </div>
</template>
<script lang="ts" setup>
import { injection } from '@/util/inject'
import { useLocalStorage, useMediaControls } from '@vueuse/core'
import { getBackgroundMusicDisplayName, kTheme } from '@/composables/theme'
import { useRenderPause } from '@/composables/renderPause'

defineProps<{}>()

const DEFAULT_VOLUME = 0.45

const { currentTheme } = injection(kTheme)
const index = ref(0)
const currentBackgroundMusics = computed(() => currentTheme.value?.backgroundMusic || [])
const currentUrl = computed(() => currentBackgroundMusics.value[index.value]?.url)
const currentMimeType = computed(() => currentBackgroundMusics.value[index.value]?.mimeType)
const displayTitle = computed(() => (currentUrl.value ? getBackgroundMusicDisplayName(currentUrl.value) : ''))

const audio = ref<HTMLAudioElement | null>(null)
const { playing, volume, ended } = useMediaControls(audio)

const shuffle = useLocalStorage('audioShuffle', false)
// Always start paused/OFF on launcher startup until user explicitly presses Play.
const userWantsPlaying = ref(false)

let unlockListenerAttached = false
function detachUnlockListeners() {
  if (!unlockListenerAttached) return
  unlockListenerAttached = false
  window.removeEventListener('pointerdown', onFirstInteraction)
  window.removeEventListener('keydown', onFirstInteraction)
}

function onFirstInteraction() {
  detachUnlockListeners()
  if (userWantsPlaying.value && !playing.value) {
    tryPlay()
  }
}

function attachUnlockListeners() {
  if (unlockListenerAttached) return
  unlockListenerAttached = true
  window.addEventListener('pointerdown', onFirstInteraction, { once: true })
  window.addEventListener('keydown', onFirstInteraction, { once: true })
}

async function tryPlay() {
  await nextTick()
  const el = audio.value
  if (!el || !currentUrl.value) return
  el.muted = false
  if (el.error || el.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) {
    el.load()
  }
  try {
    await el.play()
    detachUnlockListeners()
  } catch (err) {
    // Preserve intent and resume automatically on the first user gesture if blocked by autoplay policy.
    if (err instanceof DOMException && err.name === 'NotAllowedError') {
      attachUnlockListeners()
    } else {
      console.warn('[AppAudioPlayer] Failed to start audio playback:', err)
    }
  }
}

onMounted(() => {
  const v = localStorage.getItem('audioVolume')
  const parsed = v !== null ? parseFloat(v) : Number.NaN
  volume.value = Number.isFinite(parsed) ? parsed : DEFAULT_VOLUME
  if (userWantsPlaying.value) {
    nextTick(() => tryPlay())
  }
})

onBeforeUnmount(() => {
  detachUnlockListeners()
})

watch(currentBackgroundMusics, (musics) => {
  if (index.value >= musics.length) {
    index.value = 0
  }
})

watch(currentUrl, (url) => {
  if (url && userWantsPlaying.value) {
    nextTick(() => {
      audio.value?.load()
      tryPlay()
    })
  }
})

const { hasRunningGame } = useRenderPause()

let lastState = undefined as boolean | undefined
watch(
  hasRunningGame,
  (running, wasRunning) => {
    if (running && !wasRunning) {
      lastState = playing.value
      audio.value?.pause()
    } else if (!running && wasRunning) {
      if (lastState) {
        tryPlay()
      }
    }
  },
)

watch(volume, (v) => {
  localStorage.setItem('audioVolume', v.toString())
})

const play = () => {
  const nextPlaying = !playing.value
  userWantsPlaying.value = nextPlaying
  if (nextPlaying) {
    if (!Number.isFinite(volume.value) || volume.value <= 0) {
      volume.value = DEFAULT_VOLUME
    }
    tryPlay()
  } else {
    detachUnlockListeners()
    audio.value?.pause()
  }
}
const next = async () => {
  if (currentBackgroundMusics.value.length === 0) return
  audio.value?.pause()
  // play next
  if (!shuffle.value || currentBackgroundMusics.value.length <= 1) {
    index.value = (index.value + 1) % currentBackgroundMusics.value.length
  } else {
    // should not play the same music
    let nextIndex = index.value
    while (nextIndex === index.value) {
      nextIndex = Math.floor(Math.random() * currentBackgroundMusics.value.length)
    }
    index.value = nextIndex
  }
  await nextTick()
  if (userWantsPlaying.value) {
    tryPlay()
  }
}
const prev = async () => {
  audio.value?.pause()
  // play prev
  index.value =
    (index.value - 1 + currentBackgroundMusics.value.length) % currentBackgroundMusics.value.length
  await nextTick()
  if (userWantsPlaying.value) {
    tryPlay()
  }
}

watch(ended, (isEnded) => {
  if (isEnded) {
    if (currentBackgroundMusics.value.length > 1) {
      next()
    } else if (audio.value && userWantsPlaying.value) {
      audio.value.currentTime = 0
      tryPlay()
    }
  }
})

const onWheel = (e: WheelEvent) => {
  volume.value = Math.max(0, Math.min(1, volume.value - e.deltaY / 1000))
}
</script>
<style scoped>
.bar_content {
  display: block;
  width: fit-content;

  transform: translateX(160px); /* Animation start out of the screen */

  /* Add the animation */
  animation: move 20s linear infinite /* infinite make reapeat the animation indefinitely */;
}
.bar_content--paused {
  width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  transform: translateX(0);
  animation: none;
}
/* Create the animation */
@keyframes move {
  to {
    transform: translateX(-100%);
  }
}

/* Lightweight GPU-composited 4-bar equalizer */
.frost-audio-eq {
  display: inline-flex;
  align-items: flex-end;
  gap: 2px;
  height: 12px;
  padding: 0 2px;
}

.frost-audio-eq__bar {
  width: 2px;
  height: 12px;
  border-radius: 9999px;
  background: currentColor;
  opacity: 0.45;
  transform-origin: bottom center;
  transform: scaleY(0.28);
  transition: opacity 180ms ease, transform 180ms ease;
}

.frost-audio-eq.is-playing .frost-audio-eq__bar {
  opacity: 0.92;
  background: var(--oc-brand, var(--color-primary, #2b4bff));
  animation: frostAudioEq 0.78s ease-in-out infinite alternate;
}

.frost-audio-eq.is-playing .frost-audio-eq__bar.b1 { animation-delay: 0s; animation-duration: 0.64s; }
.frost-audio-eq.is-playing .frost-audio-eq__bar.b2 { animation-delay: 0.16s; animation-duration: 0.82s; }
.frost-audio-eq.is-playing .frost-audio-eq__bar.b3 { animation-delay: 0.08s; animation-duration: 0.72s; }
.frost-audio-eq.is-playing .frost-audio-eq__bar.b4 { animation-delay: 0.24s; animation-duration: 0.88s; }

@keyframes frostAudioEq {
  0% { transform: scaleY(0.26); }
  50% { transform: scaleY(0.95); }
  100% { transform: scaleY(0.45); }
}
</style>
