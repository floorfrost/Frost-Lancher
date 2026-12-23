<template>
  <div
    class="oc-loader flex w-full flex-col items-center justify-center px-6 pt-6 pb-5 select-none"
    :class="{ 'is-animated': animateAllowed, 'is-square': isSquareCorners }"
  >
    <!-- OneClient Emblem & Ring Stage -->
    <div class="oc-loader__stage relative flex items-center justify-center">
      <div
        v-if="!isJavaIssue"
        class="oc-loader__halo"
        aria-hidden="true"
      />

      <svg
        class="oc-loader__svg"
        :class="{ 'is-warning': isJavaIssue }"
        viewBox="0 0 84 84"
        aria-hidden="true"
      >
        <circle
          class="oc-loader__track"
          cx="42"
          cy="42"
          r="36"
          fill="none"
          stroke-width="3"
        />
        <circle
          class="oc-loader__arc"
          :class="{ 'is-warning': isJavaIssue, 'is-static': !animateAllowed }"
          cx="42"
          cy="42"
          r="36"
          fill="none"
          stroke-width="3.2"
          :stroke-linecap="isSquareCorners ? 'butt' : 'round'"
        />
      </svg>

      <div
        class="oc-loader__core flex items-center justify-center"
        :class="{ 'is-warning': isJavaIssue }"
      >
        <svg
          v-if="!isJavaIssue"
          class="oc-loader__icon"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M12 2.75L20 7.35V16.65L12 21.25L4 16.65V7.35L12 2.75Z"
            fill="currentColor"
            fill-opacity="0.16"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linejoin="round"
          />
          <path
            d="M4 7.35L12 12L20 7.35M12 12V21.25"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        <v-icon
          v-else
          size="24"
          color="#f59e0b"
        >
          warning
        </v-icon>
      </div>
    </div>

    <!-- Status Copy & Stage Details Slot -->
    <div class="oc-loader__slot mt-4 flex w-full flex-col items-center text-center">
      <slot />
    </div>

    <!-- OneClient Minimalist Progress Track -->
    <div
      v-if="!isJavaIssue"
      class="oc-loader__bar-wrap mt-4 h-1 w-[264px] max-w-full overflow-hidden bg-[var(--oc-ghost-hover)]"
      aria-hidden="true"
    >
      <div
        class="oc-loader__bar-indicator h-full bg-[var(--oc-brand)]"
        :class="{ 'is-static': !animateAllowed }"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useMediaQuery } from '@vueuse/core'
import { computed } from 'vue'
import { useOneClientTheme } from '@/composables/oneClientTheme'

defineProps<{
  texts?: (string | number)[]
  hint?: string
  secondaryHint?: boolean
  isJavaIssue?: boolean
}>()

const { animationsEnabled, activeVariant } = useOneClientTheme()
const prefersReduced = useMediaQuery('(prefers-reduced-motion: reduce)')

const animateAllowed = computed(() => animationsEnabled.value && !prefersReduced.value)
const isSquareCorners = computed(() => activeVariant.value.radiusScale === 0)
</script>

<style scoped>
.oc-loader__stage {
  width: 84px;
  height: 84px;
}

.oc-loader__halo {
  position: absolute;
  inset: 4px;
  border-radius: calc(9999px * min(1, var(--oc-radius-scale, 1)));
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.22));
  opacity: 0.45;
  pointer-events: none;
}

.oc-loader.is-animated .oc-loader__halo {
  animation: ocLoaderHalo 1.8s ease-in-out infinite;
}

.oc-loader__svg {
  width: 84px;
  height: 84px;
  transform: rotate(-90deg);
}

.oc-loader.is-animated .oc-loader__svg:not(.is-warning) {
  animation: ocLoaderSpin 1.35s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}

.oc-loader__track {
  stroke: var(--oc-ghost-hover, rgba(255, 255, 255, 0.12));
}

.oc-loader__arc {
  stroke: var(--oc-brand, #2b4bff);
  stroke-dasharray: 226.2;
  stroke-dashoffset: 162;
}

.oc-loader.is-animated .oc-loader__arc:not(.is-warning) {
  animation: ocLoaderArc 1.35s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}

.oc-loader__arc.is-warning {
  stroke: #f59e0b;
  stroke-dashoffset: 0;
}

.oc-loader__arc.is-static:not(.is-warning) {
  stroke-dashoffset: 148;
}

.oc-loader__core {
  position: absolute;
  width: 48px;
  height: 48px;
  border-radius: calc(13px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated, #151c22);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  box-shadow: 0 8px 20px -8px rgba(0, 0, 0, 0.35);
}

.oc-loader__core.is-warning {
  background: rgba(245, 158, 11, 0.12);
  border-color: rgba(245, 158, 11, 0.35);
}

.oc-loader__icon {
  color: var(--oc-brand, #2b4bff);
}

.oc-loader.is-animated .oc-loader__icon {
  animation: ocLoaderIconPulse 1.8s ease-in-out infinite;
}

.oc-loader__bar-wrap {
  border-radius: calc(9999px * min(1, var(--oc-radius-scale, 1)));
}

.oc-loader__bar-indicator {
  width: 42%;
  border-radius: calc(9999px * min(1, var(--oc-radius-scale, 1)));
  transform: translate3d(-100%, 0, 0);
}

.oc-loader.is-animated .oc-loader__bar-indicator {
  animation: ocLoaderSweep 1.45s cubic-bezier(0.22, 1, 0.36, 1) infinite;
}

.oc-loader__bar-indicator.is-static {
  width: 100%;
  opacity: 0.72;
  transform: translate3d(0, 0, 0);
}

@keyframes ocLoaderSpin {
  from {
    transform: rotate(-90deg);
  }
  to {
    transform: rotate(270deg);
  }
}

@keyframes ocLoaderArc {
  0% {
    stroke-dashoffset: 196;
  }
  50% {
    stroke-dashoffset: 72;
  }
  100% {
    stroke-dashoffset: 196;
  }
}

@keyframes ocLoaderHalo {
  0%, 100% {
    opacity: 0.32;
    transform: scale(0.95);
  }
  50% {
    opacity: 0.72;
    transform: scale(1.03);
  }
}

@keyframes ocLoaderIconPulse {
  0%, 100% {
    transform: scale(1);
    opacity: 0.92;
  }
  50% {
    transform: scale(1.06);
    opacity: 1;
  }
}

@keyframes ocLoaderSweep {
  0% {
    transform: translate3d(-110%, 0, 0);
  }
  100% {
    transform: translate3d(255%, 0, 0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .oc-loader__halo,
  .oc-loader__svg,
  .oc-loader__arc,
  .oc-loader__icon,
  .oc-loader__bar-indicator {
    animation: none !important;
  }
}
</style>
