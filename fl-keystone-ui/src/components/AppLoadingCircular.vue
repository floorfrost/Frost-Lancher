<template>
  <div class="fls-container flex flex-col items-center justify-center p-3 select-none">
    <!-- Top Cute Frost Engine Badge -->
    <div
      class="fls-badge flex items-center gap-2 px-3.5 py-1 mb-2.5 rounded-full"
      :class="isJavaIssue ? 'fls-badge--warning' : 'fls-badge--frost'"
    >
      <span class="fls-badge-sparkle">✦</span>
      <span class="fls-badge-text text-xs font-bold tracking-wider uppercase">
        {{ isJavaIssue ? 'Java Diagnostics' : 'Launching Frost Engine' }}
      </span>
      <span class="fls-badge-sparkle">✦</span>
    </div>

    <!-- Magical Frost Portal Stage -->
    <div class="fls-portal-stage relative flex items-center justify-center my-2">
      <!-- Aurora Vortex Ambient Rays -->
      <div class="fls-aurora-vortex" aria-hidden="true" />
      <div class="fls-aurora-glow-inner" aria-hidden="true" />

      <!-- Floating Fairy Snowflakes & Star Sparkles -->
      <div class="fls-sparkles-field" aria-hidden="true">
        <span class="fls-star st1">✦</span>
        <span class="fls-star st2">★</span>
        <span class="fls-star st3">✦</span>
        <span class="fls-star st4">✦</span>
        <span class="fls-flake fk1">❄</span>
        <span class="fls-flake fk2">❄</span>
      </div>

      <!-- Outer Celestial Orbit with Orbiting Star Crystals -->
      <div class="fls-orbit-outer" aria-hidden="true">
        <span class="fls-star-sat sat1">✦</span>
        <span class="fls-star-sat sat2">✦</span>
        <span class="fls-star-sat sat3">✦</span>
        <span class="fls-star-sat sat4">✦</span>
      </div>

      <!-- Mid Dotted Quantum Ring (Counter-Clockwise) -->
      <div class="fls-orbit-mid" aria-hidden="true" />

      <!-- Inner Glowing Dual SVG Progress Ring -->
      <svg class="fls-svg-ring" viewBox="0 0 100 100">
        <defs>
          <linearGradient id="flsRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#38bdf8" />
            <stop offset="35%" stop-color="#c084fc" />
            <stop offset="70%" stop-color="#38bdf8" />
            <stop offset="100%" stop-color="#ffffff" />
          </linearGradient>
          <filter id="flsGlowFilter" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="#38bdf8" flood-opacity="0.85" />
            <feDropShadow dx="0" dy="0" stdDeviation="1.5" flood-color="#c084fc" flood-opacity="0.9" />
          </filter>
        </defs>

        <!-- Base Ambient Track -->
        <circle
          class="fls-track"
          cx="50"
          cy="50"
          r="41"
          fill="none"
          stroke-width="3"
        />

        <!-- Smooth Fluid Gradient Arc -->
        <circle
          class="fls-arc"
          cx="50"
          cy="50"
          r="41"
          fill="none"
          stroke="url(#flsRingGrad)"
          stroke-width="3.8"
          stroke-linecap="round"
          filter="url(#flsGlowFilter)"
        />
      </svg>

      <!-- Center Frosted Glass Sphere Capsule -->
      <div
        class="fls-center-capsule flex items-center justify-center"
        :class="{ 'is-warning': isJavaIssue }"
      >
        <div class="fls-capsule-glass-shine" />

        <!-- 3D Floating Minecraft Frost Crystal Cube -->
        <div v-if="!isJavaIssue" class="fls-cube-stage">
          <div class="fls-cube">
            <div class="fls-cube-face fls-face-top" />
            <div class="fls-cube-face fls-face-front" />
            <div class="fls-cube-face fls-face-right" />
            <div class="fls-cube-face fls-face-back" />
            <div class="fls-cube-face fls-face-left" />
            <div class="fls-cube-face fls-face-bottom" />
            <div class="fls-cube-core-glow" />
          </div>
        </div>

        <v-icon
          v-else
          size="28"
          color="#f87171"
          class="fls-warning-icon"
        >
          warning
        </v-icon>
      </div>
    </div>

    <!-- Glowing Aurora Rainbow Beam Loading Bar -->
    <div class="fls-bar-wrap w-56 h-2 relative overflow-hidden rounded-full my-2.5">
      <div class="fls-bar-track" />
      <div class="fls-bar-indicator" />
    </div>

    <!-- Content Slot (Instance name, step status, hints) -->
    <div class="fls-content-slot w-full flex flex-col items-center">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  texts?: (string | number)[]
  hint?: string
  secondaryHint?: boolean
  isJavaIssue?: boolean
}>()
</script>

<style scoped>
.fls-container {
  width: 100%;
}

/* Cute Badge at Top */
.fls-badge {
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  transition: all 0.3s ease;
}

.fls-badge--frost {
  background: rgba(56, 189, 248, 0.12);
  border: 1.5px solid rgba(186, 230, 253, 0.35);
  box-shadow: 0 0 20px rgba(56, 189, 248, 0.25), inset 0 1px 1px rgba(255, 255, 255, 0.3);
}

.fls-badge--frost .fls-badge-text {
  background: linear-gradient(135deg, #ffffff 0%, #7dd3fc 45%, #c084fc 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  text-shadow: 0 0 12px rgba(56, 189, 248, 0.5);
}

.fls-badge-sparkle {
  color: #7dd3fc;
  font-size: 11px;
  animation: fls-sparkle-spin 3s ease-in-out infinite;
}

.fls-badge--warning {
  background: rgba(245, 158, 11, 0.15);
  border: 1.5px solid rgba(245, 158, 11, 0.4);
  box-shadow: 0 0 16px rgba(245, 158, 11, 0.25);
}

.fls-badge--warning .fls-badge-text {
  color: #fbbf24;
}

.fls-badge--warning .fls-badge-sparkle {
  color: #fbbf24;
}

/* Portal Stage */
.fls-portal-stage {
  width: 124px;
  height: 124px;
}

/* Aurora Vortex Ambient Backlight */
.fls-aurora-vortex {
  position: absolute;
  width: 108px;
  height: 108px;
  border-radius: 50%;
  background: conic-gradient(from 0deg, rgba(56, 189, 248, 0.35), rgba(192, 132, 252, 0.3), rgba(56, 189, 248, 0.4), rgba(255, 255, 255, 0.2), rgba(56, 189, 248, 0.35));
  filter: blur(12px);
  animation: fls-vortex-spin 12s linear infinite;
  pointer-events: none;
}

.fls-aurora-glow-inner {
  position: absolute;
  width: 64px;
  height: 64px;
  border-radius: 50%;
  background: radial-gradient(circle, rgba(255, 255, 255, 0.5) 0%, rgba(56, 189, 248, 0.35) 50%, transparent 80%);
  animation: fls-glow-breathe 2.6s ease-in-out infinite alternate;
  pointer-events: none;
}

/* Floating Fairy Snowflakes & Stars */
.fls-sparkles-field {
  position: absolute;
  inset: -12px;
  pointer-events: none;
  overflow: visible;
}

.fls-star, .fls-flake {
  position: absolute;
  user-select: none;
  opacity: 0;
  animation: fls-float-up 3.2s ease-in-out infinite;
}

.fls-star {
  color: #e0f2fe;
  text-shadow: 0 0 6px #38bdf8, 0 0 12px #c084fc;
}

.fls-flake {
  color: #ffffff;
  text-shadow: 0 0 8px #7dd3fc;
  font-size: 11px;
}

.st1 { left: 10%; bottom: 25%; font-size: 12px; animation-delay: 0s; }
.st2 { right: 12%; bottom: 30%; font-size: 9px; animation-delay: 0.8s; color: #fdf4ff; }
.st3 { left: 45%; bottom: 15%; font-size: 10px; animation-delay: 1.5s; }
.st4 { right: 22%; top: 12%; font-size: 11px; animation-delay: 2.1s; }
.fk1 { left: 24%; top: 18%; animation-delay: 0.4s; }
.fk2 { right: 35%; bottom: 20%; animation-delay: 1.8s; }

/* Outer Celestial Orbit with 4 Star Satellites */
.fls-orbit-outer {
  position: absolute;
  width: 116px;
  height: 116px;
  border-radius: 50%;
  border: 1px solid rgba(56, 189, 248, 0.3);
  box-shadow: 0 0 16px rgba(56, 189, 248, 0.2);
  animation: fls-spin-clockwise 10s linear infinite;
  pointer-events: none;
}

.fls-star-sat {
  position: absolute;
  color: #ffffff;
  font-size: 9px;
  text-shadow: 0 0 6px #7dd3fc, 0 0 12px #38bdf8;
  line-height: 1;
}

.sat1 { top: -5px; left: calc(50% - 4.5px); }
.sat2 { bottom: -5px; left: calc(50% - 4.5px); }
.sat3 { top: calc(50% - 4.5px); left: -5px; }
.sat4 { top: calc(50% - 4.5px); right: -5px; }

/* Mid Dotted Quantum Ring */
.fls-orbit-mid {
  position: absolute;
  width: 94px;
  height: 94px;
  border-radius: 50%;
  border: 1.5px dashed rgba(192, 132, 252, 0.45);
  animation: fls-spin-counter 7s linear infinite;
  pointer-events: none;
}

/* SVG Progress Ring */
.fls-svg-ring {
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
  animation: fls-spin-smooth 2.2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}

.fls-track {
  stroke: rgba(255, 255, 255, 0.08);
}

.fls-arc {
  stroke-dasharray: 257.6;
  stroke-dashoffset: 70;
  animation: fls-arc-morph 2.2s cubic-bezier(0.4, 0, 0.2, 1) infinite;
}

/* Center Frosted Glass Sphere Capsule */
.fls-center-capsule {
  position: absolute;
  width: 58px;
  height: 58px;
  border-radius: 50%;
  background: radial-gradient(135deg, rgba(30, 58, 138, 0.75) 0%, rgba(15, 23, 42, 0.85) 100%);
  border: 1.5px solid rgba(224, 242, 254, 0.55);
  box-shadow:
    inset 0 2px 4px rgba(255, 255, 255, 0.75),
    inset 0 -2px 6px rgba(2, 132, 199, 0.5),
    0 6px 20px rgba(0, 0, 0, 0.55),
    0 0 24px rgba(56, 189, 248, 0.5);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  overflow: visible;
}

.fls-center-capsule.is-warning {
  border-color: rgba(248, 113, 113, 0.6);
  box-shadow:
    inset 0 2px 4px rgba(255, 255, 255, 0.6),
    0 6px 20px rgba(0, 0, 0, 0.55),
    0 0 24px rgba(248, 113, 113, 0.5);
}

.fls-capsule-glass-shine {
  position: absolute;
  top: 2px;
  left: 8px;
  right: 8px;
  height: 40%;
  border-radius: 9999px 9999px 30px 30px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.55) 0%, rgba(255, 255, 255, 0.05) 100%);
  pointer-events: none;
  z-index: 4;
}

/* 3D Isometric Minecraft Crystal Cube */
.fls-cube-stage {
  perspective: 400px;
  width: 26px;
  height: 26px;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 3;
}

.fls-cube {
  position: relative;
  width: 24px;
  height: 24px;
  transform-style: preserve-3d;
  animation: fls-cube-tumble 5s ease-in-out infinite;
}

.fls-cube-face {
  position: absolute;
  width: 24px;
  height: 24px;
  border: 1px solid rgba(255, 255, 255, 0.6);
  box-shadow: inset 0 0 6px rgba(56, 189, 248, 0.6);
  backdrop-filter: blur(2px);
}

.fls-face-top {
  transform: rotateX(90deg) translateZ(12px);
  background: rgba(224, 242, 254, 0.85);
  border-color: rgba(255, 255, 255, 0.95);
  box-shadow: inset 0 0 8px rgba(255, 255, 255, 0.9);
}

.fls-face-bottom {
  transform: rotateX(-90deg) translateZ(12px);
  background: rgba(3, 105, 161, 0.9);
}

.fls-face-front {
  transform: rotateY(0deg) translateZ(12px);
  background: rgba(56, 189, 248, 0.75);
}

.fls-face-back {
  transform: rotateY(180deg) translateZ(12px);
  background: rgba(2, 132, 199, 0.75);
}

.fls-face-left {
  transform: rotateY(-90deg) translateZ(12px);
  background: rgba(14, 165, 233, 0.75);
}

.fls-face-right {
  transform: rotateY(90deg) translateZ(12px);
  background: rgba(125, 211, 252, 0.8);
}

.fls-cube-core-glow {
  position: absolute;
  inset: 4px;
  border-radius: 50%;
  background: radial-gradient(circle, #ffffff 0%, #38bdf8 60%, transparent 100%);
  filter: drop-shadow(0 0 8px #38bdf8);
  animation: fls-glow-breathe 2s ease-in-out infinite alternate;
}

.fls-warning-icon {
  filter: drop-shadow(0 0 8px rgba(248, 113, 113, 0.8));
  animation: fls-icon-bob 2.4s ease-in-out infinite;
  z-index: 3;
}

/* Glowing Aurora Loading Bar */
.fls-bar-wrap {
  background: rgba(15, 23, 42, 0.65);
  border: 1px solid rgba(186, 230, 253, 0.25);
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.6), 0 0 14px rgba(56, 189, 248, 0.2);
}

.fls-bar-track {
  position: absolute;
  inset: 0;
  background: rgba(255, 255, 255, 0.04);
}

.fls-bar-indicator {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 50%;
  background: linear-gradient(90deg, transparent 0%, rgba(56, 189, 248, 0.5) 15%, #38bdf8 40%, #ffffff 70%, #c084fc 88%, transparent 100%);
  border-radius: 9999px;
  filter: drop-shadow(0 0 8px #38bdf8) drop-shadow(0 0 3px #c084fc);
  animation: fls-bar-sweep 1.9s ease-in-out infinite;
}

/* Keyframe Animations */
@keyframes fls-vortex-spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}

@keyframes fls-sparkle-spin {
  0%, 100% { transform: scale(1) rotate(0deg); opacity: 0.7; }
  50% { transform: scale(1.3) rotate(180deg); opacity: 1; }
}

@keyframes fls-glow-breathe {
  0% { opacity: 0.5; transform: scale(0.9); }
  100% { opacity: 1; transform: scale(1.15); }
}

@keyframes fls-float-up {
  0% { transform: translateY(0) scale(0.3) rotate(0deg); opacity: 0; }
  25% { opacity: 0.95; transform: translateY(-8px) scale(1) rotate(45deg); }
  75% { opacity: 0.7; transform: translateY(-22px) scale(0.85) rotate(90deg); }
  100% { transform: translateY(-36px) scale(0.2) rotate(135deg); opacity: 0; }
}

@keyframes fls-spin-clockwise {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@keyframes fls-spin-counter {
  from { transform: rotate(360deg); }
  to { transform: rotate(0deg); }
}

@keyframes fls-spin-smooth {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}

@keyframes fls-arc-morph {
  0% { stroke-dashoffset: 215; }
  50% { stroke-dashoffset: 40; }
  100% { stroke-dashoffset: 215; }
}

@keyframes fls-cube-tumble {
  0% {
    transform: rotateX(-22deg) rotateY(35deg) translateY(0);
  }
  50% {
    transform: rotateX(-15deg) rotateY(215deg) translateY(-5px);
  }
  100% {
    transform: rotateX(-22deg) rotateY(395deg) translateY(0);
  }
}

@keyframes fls-icon-bob {
  0%, 100% { transform: translateY(0) scale(1); }
  50% { transform: translateY(-3px) scale(1.1); }
}

@keyframes fls-bar-sweep {
  0% { left: -50%; }
  100% { left: 100%; }
}
</style>
