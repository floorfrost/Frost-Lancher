<template>
  <div
    ref="wrapperRef"
    class="home-character-stage-wrapper relative flex flex-col items-center justify-center select-none pointer-events-auto"
    :class="{ 'is-launching': isLaunching }"
    :title="t('userSkin.libraryTitle')"
    @click="onClick"
    @contextmenu.prevent.stop="onContextMenu"
  >
    <!-- Stance Switch Shockwave Ring -->
    <span
      v-if="stanceBurstActive"
      :key="stanceBurstKey"
      class="stance-switch-burst pointer-events-none"
      :style="{ '--stance-accent': activeAnimationOption.accentHex }"
      aria-hidden="true"
      @animationend="stanceBurstActive = false"
    />

    <!-- Floating 3D Character Canvas (Contained within stage wrapper) -->
    <div class="character-canvas-box absolute inset-0 pointer-events-none z-10 overflow-visible" aria-hidden="true">
      <canvas
        ref="canvasRef"
        class="character-canvas"
        :class="{
          'gojo-active-canvas': selectedAnimation === 'gojo',
          'slayer-active-canvas': selectedAnimation === 'slayer',
          'frost-active-canvas': selectedAnimation === 'frost',
          'ender-active-canvas': selectedAnimation === 'ender',
        }"
      />
    </div>

    <!-- Local Gojo Divine Aura behind character in stage wrapper -->
    <div
      v-if="selectedAnimation === 'gojo'"
      class="gojo-stage-aura pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
      aria-hidden="true"
    >
      <div class="divine-aura-glow" />
    </div>

    <!-- Wind & Air Draft Field (Valorant Jett Updraft/Float Style) -->
    <div
      v-else-if="selectedAnimation === 'jett'"
      class="jett-wind-field pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
      :class="{ 'is-android-jett': IS_ANDROID }"
      aria-hidden="true"
    >
      <!-- Expanding Wind Rings (Jett Updraft Ground Gust) -->
      <div class="updraft-wind-ring ring-1" />
      <div v-if="!IS_ANDROID" class="updraft-wind-ring ring-2" />

      <!-- Swirling Wind Ribbons SVG -->
      <svg class="wind-ribbons-svg" viewBox="0 0 520 480" fill="none">
        <defs>
          <linearGradient id="windStreamGrad" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stop-color="#38bdf8" stop-opacity="0" />
            <stop offset="30%" stop-color="#bae6fd" stop-opacity="0.85" />
            <stop offset="65%" stop-color="#ffffff" stop-opacity="1" />
            <stop offset="100%" stop-color="#38bdf8" stop-opacity="0" />
          </linearGradient>
          <linearGradient id="windCyanGlow" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stop-color="#0284c7" stop-opacity="0" />
            <stop offset="40%" stop-color="#38bdf8" stop-opacity="0.6" />
            <stop offset="80%" stop-color="#e0f2fe" stop-opacity="0.9" />
            <stop offset="100%" stop-color="#ffffff" stop-opacity="0" />
          </linearGradient>
          <filter v-if="!IS_ANDROID" id="windGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        <!-- Updraft Spiral 1 (Left to Right Swirl around torso & arms) -->
        <path
          d="M 90,440 C 40,330 60,240 140,190 C 220,140 360,180 370,110 C 380,50 310,20 270,10"
          stroke="url(#windStreamGrad)"
          stroke-width="3.5"
          stroke-linecap="round"
          class="wind-stream stream-1"
          :filter="IS_ANDROID ? undefined : 'url(#windGlow)'"
        />

        <!-- Updraft Spiral 2 (Right to Center Swirl around shoulders & head) -->
        <path
          d="M 410,440 C 460,320 420,250 340,210 C 250,160 140,150 150,85 C 160,35 230,15 250,8"
          stroke="url(#windStreamGrad)"
          stroke-width="3"
          stroke-linecap="round"
          class="wind-stream stream-2"
          :filter="IS_ANDROID ? undefined : 'url(#windGlow)'"
        />

        <!-- Tight Inner Wind Helix (Encircling waist & legs) -->
        <path
          d="M 180,420 C 130,350 160,290 260,280 C 350,270 340,200 240,180 C 180,170 190,130 230,110"
          stroke="url(#windCyanGlow)"
          stroke-width="2.5"
          stroke-linecap="round"
          class="wind-stream stream-inner"
          :filter="IS_ANDROID ? undefined : 'url(#windGlow)'"
        />

        <!-- Vertical Air Draft Streaks rising from stage -->
        <path
          d="M 170,450 C 160,350 145,270 155,150"
          stroke="url(#windStreamGrad)"
          stroke-width="3"
          stroke-linecap="round"
          class="wind-stream stream-vert-1"
        />
        <path
          d="M 330,450 C 340,340 355,260 345,140"
          stroke="url(#windStreamGrad)"
          stroke-width="3"
          stroke-linecap="round"
          class="wind-stream stream-vert-2"
        />
        <path
          d="M 250,460 C 250,360 240,280 250,180"
          stroke="url(#windCyanGlow)"
          stroke-width="2"
          stroke-linecap="round"
          class="wind-stream stream-vert-3"
        />
      </svg>

      <!-- Updraft Air Particles -->
      <template v-if="!IS_ANDROID">
        <div class="air-particle p1" />
        <div class="air-particle p2" />
        <div class="air-particle p3" />
        <div class="air-particle p4" />
        <div class="air-particle p5" />
        <div class="air-particle p6" />
        <div class="air-particle p7" />
        <div class="air-particle p8" />
      </template>
    </div>

    <!-- Demon Slayer Hinokami Kagura Fire & Rage Field -->
    <div
      v-else-if="selectedAnimation === 'slayer'"
      class="slayer-fire-field pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
      aria-hidden="true"
    >
      <!-- Pulsing Fire Aura Core behind character -->
      <div class="slayer-fire-aura-core" />
      <div class="slayer-fire-shockwave wave-1" />
      <div class="slayer-fire-shockwave wave-2" />

      <!-- Swirling Hinokami Kagura Flame Ribbons & Arcs (SVG) -->
      <svg class="flame-ribbons-svg" viewBox="0 0 520 480" fill="none">
        <defs>
          <linearGradient id="flameBladeGrad" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stop-color="#ff1100" stop-opacity="0" />
            <stop offset="20%" stop-color="#ff3300" stop-opacity="0.95" />
            <stop offset="55%" stop-color="#ff7700" stop-opacity="1" />
            <stop offset="85%" stop-color="#ffea00" stop-opacity="1" />
            <stop offset="100%" stop-color="#ffffff" stop-opacity="0" />
          </linearGradient>
          <linearGradient id="flameCrimsonAura" x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stop-color="#990000" stop-opacity="0" />
            <stop offset="35%" stop-color="#e62e00" stop-opacity="0.85" />
            <stop offset="75%" stop-color="#ff6600" stop-opacity="0.95" />
            <stop offset="100%" stop-color="#ffd000" stop-opacity="0" />
          </linearGradient>
          <filter id="flameGlowFilter" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="5" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        <!-- Hinokami Kagura Circular Slash Arcs wrapping around the character -->
        <path
          d="M 120,430 C 60,310 90,200 200,140 C 310,80 430,120 440,210 C 450,300 370,390 280,410"
          stroke="url(#flameBladeGrad)"
          stroke-width="4.5"
          stroke-linecap="round"
          class="flame-stream stream-fire-1"
          filter="url(#flameGlowFilter)"
        />
        <path
          d="M 400,420 C 460,300 420,180 320,130 C 220,80 120,140 140,240 C 160,340 250,390 340,380"
          stroke="url(#flameCrimsonAura)"
          stroke-width="3.5"
          stroke-linecap="round"
          class="flame-stream stream-fire-2"
          filter="url(#flameGlowFilter)"
        />
        <path
          d="M 190,380 C 140,300 170,220 270,200 C 370,180 360,110 280,90"
          stroke="url(#flameBladeGrad)"
          stroke-width="3"
          stroke-linecap="round"
          class="flame-stream stream-fire-inner"
          filter="url(#flameGlowFilter)"
        />
        <path
          d="M 180,460 C 170,360 155,270 165,150"
          stroke="url(#flameBladeGrad)"
          stroke-width="3.5"
          stroke-linecap="round"
          class="flame-stream flame-pillar-1"
        />
        <path
          d="M 330,460 C 345,350 360,260 350,140"
          stroke="url(#flameBladeGrad)"
          stroke-width="3.5"
          stroke-linecap="round"
          class="flame-stream flame-pillar-2"
        />
        <path
          d="M 260,470 C 255,370 245,280 255,170"
          stroke="url(#flameCrimsonAura)"
          stroke-width="3"
          stroke-linecap="round"
          class="flame-stream flame-pillar-3"
        />
      </svg>

      <!-- Rising Embers & Spark Motes -->
      <div class="fire-spark fs1" />
      <div class="fire-spark fs2" />
      <div class="fire-spark fs3" />
      <div class="fire-spark fs4" />
      <div class="fire-spark fs5" />
      <div class="fire-spark fs6" />
      <div class="fire-spark fs7" />
      <div class="fire-spark fs8" />
      <div class="fire-spark fs9" />
      <div class="fire-spark fs10" />
    </div>

    <!-- Frost Sovereign Glacial Halo, Snowflake Mandala & Nova Field -->
    <div
      v-else-if="selectedAnimation === 'frost'"
      class="frost-stage-aura pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
      aria-hidden="true"
    >
      <div class="frost-aura-core" />
      <div class="frost-nova-ring ring-1" />
      <div class="frost-nova-ring ring-2" />

      <!-- Rotating Glacial Snowflake Mandala & Frost Ribbons -->
      <svg class="frost-sigil-svg" viewBox="0 0 520 520" fill="none">
        <defs>
          <linearGradient id="frostTendrilGrad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#0284c7" stop-opacity="0" />
            <stop offset="35%" stop-color="#7dd3fc" stop-opacity="0.85" />
            <stop offset="70%" stop-color="#ffffff" stop-opacity="0.95" />
            <stop offset="100%" stop-color="#38bdf8" stop-opacity="0" />
          </linearGradient>
          <filter id="frostGlowFilter" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        <!-- Outer Rotating Glacial Rune Ring -->
        <g class="frost-rune-outer">
          <circle cx="260" cy="245" r="188" stroke="rgba(125, 211, 252, 0.52)" stroke-width="1.5" stroke-dasharray="14 10 4 10" />
          <circle cx="260" cy="245" r="170" stroke="rgba(224, 242, 254, 0.38)" stroke-width="1.2" stroke-dasharray="5 14" />
          <polygon points="260,46 266,57 260,68 254,57" fill="#ffffff" opacity="0.92" filter="url(#frostGlowFilter)" />
          <polygon points="260,422 266,433 260,444 254,433" fill="#ffffff" opacity="0.92" filter="url(#frostGlowFilter)" />
          <polygon points="61,245 72,239 83,245 72,251" fill="#bae6fd" opacity="0.9" filter="url(#frostGlowFilter)" />
          <polygon points="437,245 448,239 459,245 448,251" fill="#bae6fd" opacity="0.9" filter="url(#frostGlowFilter)" />
        </g>

        <!-- Inner Counter-Rotating 6-Pointed Snowflake Mandala -->
        <g class="frost-rune-inner">
          <circle cx="260" cy="245" r="134" stroke="rgba(186, 230, 253, 0.5)" stroke-width="1.4" stroke-dasharray="18 7" />
          <polygon points="260,104 382,315 138,315" stroke="rgba(224, 242, 254, 0.45)" stroke-width="1.4" fill="none" />
          <polygon points="260,386 382,175 138,175" stroke="rgba(56, 189, 248, 0.45)" stroke-width="1.4" fill="none" />
          <line x1="260" y1="96" x2="260" y2="394" stroke="rgba(224, 242, 254, 0.35)" stroke-width="1.2" />
          <line x1="131" y1="171" x2="389" y2="319" stroke="rgba(224, 242, 254, 0.35)" stroke-width="1.2" />
          <line x1="389" y1="171" x2="131" y2="319" stroke="rgba(224, 242, 254, 0.35)" stroke-width="1.2" />
          <polyline points="246,120 260,105 274,120" stroke="rgba(255, 255, 255, 0.55)" stroke-width="1.2" fill="none" />
          <polyline points="246,370 260,385 274,370" stroke="rgba(255, 255, 255, 0.55)" stroke-width="1.2" fill="none" />
        </g>

        <!-- Swirling Frost Energy Ribbons -->
        <path
          d="M 110,430 C 70,310 105,205 215,150 C 325,95 435,145 430,235 C 425,315 345,385 265,405"
          stroke="url(#frostTendrilGrad)"
          stroke-width="3.0"
          stroke-linecap="round"
          class="frost-tendril tendril-1"
          filter="url(#frostGlowFilter)"
        />
        <path
          d="M 405,425 C 455,305 415,185 310,138 C 205,90 110,160 135,255 C 160,345 255,395 340,382"
          stroke="url(#frostTendrilGrad)"
          stroke-width="2.6"
          stroke-linecap="round"
          class="frost-tendril tendril-2"
          filter="url(#frostGlowFilter)"
        />
      </svg>

      <!-- Floating Crystalline Ice Diamonds -->
      <div v-for="n in 10" :key="`fs-${n}`" class="frost-spark" :class="`frs${n}`" />
    </div>

    <!-- Ender Void Astral Rift Field -->
    <div
      v-else-if="selectedAnimation === 'ender'"
      class="ender-stage-aura pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
      aria-hidden="true"
    >
      <div class="ender-aura-core" />
      <div class="ender-rift-ring ring-1" />
      <div class="ender-rift-ring ring-2" />

      <!-- Rotating End-Portal Arcane Sigil & Tendrils -->
      <svg class="ender-sigil-svg" viewBox="0 0 520 520" fill="none">
        <defs>
          <linearGradient id="enderTendrilGrad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stop-color="#6b21a8" stop-opacity="0" />
            <stop offset="35%" stop-color="#c084fc" stop-opacity="0.85" />
            <stop offset="70%" stop-color="#67e8f9" stop-opacity="0.9" />
            <stop offset="100%" stop-color="#e879f9" stop-opacity="0" />
          </linearGradient>
          <filter id="enderGlowFilter" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        <!-- Outer Counter-Rotating End Rune Ring -->
        <g class="ender-rune-outer">
          <circle cx="260" cy="245" r="188" stroke="rgba(192, 132, 252, 0.34)" stroke-width="1.3" stroke-dasharray="10 14 3 14" />
          <circle cx="260" cy="245" r="172" stroke="rgba(103, 232, 249, 0.24)" stroke-width="1" stroke-dasharray="4 18" />
          <polygon points="260,48 265,57 260,66 255,57" fill="#e879f9" opacity="0.78" filter="url(#enderGlowFilter)" />
          <polygon points="260,424 265,433 260,442 255,433" fill="#e879f9" opacity="0.78" filter="url(#enderGlowFilter)" />
          <polygon points="63,245 72,240 81,245 72,250" fill="#67e8f9" opacity="0.75" filter="url(#enderGlowFilter)" />
          <polygon points="439,245 448,240 457,245 448,250" fill="#67e8f9" opacity="0.75" filter="url(#enderGlowFilter)" />
        </g>

        <!-- Inner Astral Geometry Ring -->
        <g class="ender-rune-inner">
          <circle cx="260" cy="245" r="134" stroke="rgba(232, 121, 249, 0.32)" stroke-width="1.2" stroke-dasharray="22 10" />
          <polygon points="260,104 382,315 138,315" stroke="rgba(192, 132, 252, 0.16)" stroke-width="1" fill="none" />
          <polygon points="260,386 382,175 138,175" stroke="rgba(103, 232, 249, 0.14)" stroke-width="1" fill="none" />
        </g>

        <!-- Swirling Void Energy Ribbons -->
        <path
          d="M 110,430 C 70,310 105,205 215,150 C 325,95 435,145 430,235 C 425,315 345,385 265,405"
          stroke="url(#enderTendrilGrad)"
          stroke-width="3.2"
          stroke-linecap="round"
          class="ender-tendril tendril-1"
          filter="url(#enderGlowFilter)"
        />
        <path
          d="M 405,425 C 455,305 415,185 310,138 C 205,90 110,160 135,255 C 160,345 255,395 340,382"
          stroke="url(#enderTendrilGrad)"
          stroke-width="2.8"
          stroke-linecap="round"
          class="ender-tendril tendril-2"
          filter="url(#enderGlowFilter)"
        />
      </svg>

      <!-- Floating End-Dimension Spark Motes -->
      <div v-for="n in 10" :key="`es-${n}`" class="ender-spark" :class="`es${n}`" />
    </div>

    <!-- Realistic Screen-Wide Volumetric Sunlight & God Rays (Additive Blend Mode) -->
    <Teleport to="body">
      <div
        v-if="selectedAnimation === 'gojo'"
        class="gojo-realistic-sunlight pointer-events-none fixed inset-0 overflow-hidden select-none"
        aria-hidden="true"
      >
        <!-- 1. Atmospheric Mie Scattering (Golden Sky Background) -->
        <div class="sun-mie-scattering" />

        <!-- 2. Solar Flare, Anamorphic Glare & Corona at the Top Edge of Screen -->
        <div class="sun-corona-halo" />
        <div class="sun-solar-core" />
        <div class="sun-horizontal-streak" />

        <!-- 3. Feathered Volumetric God Rays SVG with Soft Gaussian Blur -->
        <svg class="volumetric-rays-svg" viewBox="0 0 1200 900" preserveAspectRatio="none" fill="none">
          <defs>
            <!-- Primary Golden White Solar Core Gradient -->
            <linearGradient id="rayGoldenPrimary" x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95" />
              <stop offset="10%" stop-color="#fffbeb" stop-opacity="0.85" />
              <stop offset="25%" stop-color="#fef08a" stop-opacity="0.65" />
              <stop offset="55%" stop-color="#facc15" stop-opacity="0.32" />
              <stop offset="85%" stop-color="#f59e0b" stop-opacity="0.08" />
              <stop offset="100%" stop-color="#f59e0b" stop-opacity="0" />
            </linearGradient>

            <!-- Warm Amber Secondary Ray Gradient -->
            <linearGradient id="rayGoldenWarm" x1="50%" y1="0%" x2="65%" y2="100%">
              <stop offset="0%" stop-color="#ffffff" stop-opacity="0.9" />
              <stop offset="15%" stop-color="#fef9c3" stop-opacity="0.72" />
              <stop offset="42%" stop-color="#fde047" stop-opacity="0.4" />
              <stop offset="78%" stop-color="#d97706" stop-opacity="0.12" />
              <stop offset="100%" stop-color="#d97706" stop-opacity="0" />
            </linearGradient>

            <!-- Ambient Soft Atmospheric Gradient -->
            <linearGradient id="rayAmbientSoft" x1="50%" y1="0%" x2="50%" y2="100%">
              <stop offset="0%" stop-color="#fffef0" stop-opacity="0.75" />
              <stop offset="20%" stop-color="#fef08a" stop-opacity="0.38" />
              <stop offset="60%" stop-color="#eab308" stop-opacity="0.12" />
              <stop offset="100%" stop-color="#ca8a04" stop-opacity="0" />
            </linearGradient>

            <!-- Heavy Horizontal Feathering: turns polygon edges into natural smoke-like beams -->
            <filter id="volumetricSoftBlur" x="-30%" y="-10%" width="160%" height="120%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="18 4" />
            </filter>

            <filter id="volumetricWideBlur" x="-40%" y="-10%" width="180%" height="120%">
              <feGaussianBlur in="SourceGraphic" stdDeviation="32 8" />
            </filter>
          </defs>

          <!-- Broad Atmospheric Light Cone -->
          <polygon points="600,0 -100,900 1300,900" fill="url(#rayAmbientSoft)" filter="url(#volumetricWideBlur)" class="ambient-cone" />

          <!-- Center Pillar of Divine Light (Directly illuminating Gojo) -->
          <polygon points="590,0 610,0 680,900 520,900" fill="url(#rayGoldenPrimary)" filter="url(#volumetricSoftBlur)" class="vol-ray ray-center-main" />

          <!-- Supporting Soft Ray Shafts -->
          <polygon points="585,0 598,0 430,900 320,900" fill="url(#rayGoldenWarm)" filter="url(#volumetricSoftBlur)" class="vol-ray ray-left-inner" />
          <polygon points="578,0 588,0 230,900 120,900" fill="url(#rayGoldenPrimary)" filter="url(#volumetricSoftBlur)" class="vol-ray ray-left-mid" />
          <polygon points="572,0 580,0 70,900 -40,900" fill="url(#rayGoldenWarm)" filter="url(#volumetricSoftBlur)" class="vol-ray ray-left-outer" />

          <polygon points="602,0 615,0 870,900 760,900" fill="url(#rayGoldenWarm)" filter="url(#volumetricSoftBlur)" class="vol-ray ray-right-inner" />
          <polygon points="612,0 622,0 1070,900 960,900" fill="url(#rayGoldenPrimary)" filter="url(#volumetricSoftBlur)" class="vol-ray ray-right-mid" />
          <polygon points="620,0 628,0 1250,900 1140,900" fill="url(#rayGoldenWarm)" filter="url(#volumetricSoftBlur)" class="vol-ray ray-right-outer" />

          <!-- Secondary Diagonal Shimmering Strands -->
          <polygon points="593,0 601,0 550,900 480,900" fill="url(#rayGoldenPrimary)" filter="url(#volumetricSoftBlur)" class="vol-ray ray-sub-1" />
          <polygon points="600,0 607,0 720,900 650,900" fill="url(#rayGoldenWarm)" filter="url(#volumetricSoftBlur)" class="vol-ray ray-sub-2" />
        </svg>

        <!-- 4. Atmospheric Bokeh & Sunlight Dust Motes -->
        <div class="sun-bokeh-mote b1" />
        <div class="sun-bokeh-mote b2" />
        <div class="sun-bokeh-mote b3" />
        <div class="sun-bokeh-mote b4" />
        <div class="sun-bokeh-mote b5" />
        <div class="sun-bokeh-mote b6" />
        <div class="sun-bokeh-mote b7" />
        <div class="sun-bokeh-mote b8" />
        <div class="sun-bokeh-mote b9" />
        <div class="sun-bokeh-mote b10" />
        <div class="sun-bokeh-mote b11" />
        <div class="sun-bokeh-mote b12" />
      </div>
    </Teleport>

    <!-- Demon Slayer Fullscreen Flame & Heat Vignette -->
    <Teleport to="body">
      <div
        v-if="selectedAnimation === 'slayer'"
        class="slayer-screen-fire pointer-events-none fixed inset-0 overflow-hidden select-none"
        aria-hidden="true"
      >
        <!-- Ambient heat haze & fiery rage vignette -->
        <div class="slayer-ambient-heat" />
        <div class="slayer-bottom-inferno" />
        <!-- Floating screen fire motes -->
        <div class="screen-fire-mote fm1" />
        <div class="screen-fire-mote fm2" />
        <div class="screen-fire-mote fm3" />
        <div class="screen-fire-mote fm4" />
        <div class="screen-fire-mote fm5" />
        <div class="screen-fire-mote fm6" />
        <div class="screen-fire-mote fm7" />
        <div class="screen-fire-mote fm8" />
      </div>
    </Teleport>

    <!-- Frost Sovereign Fullscreen Arctic Aurora & Ice Sparkles -->
    <Teleport to="body">
      <div
        v-if="selectedAnimation === 'frost'"
        class="frost-screen-aura pointer-events-none fixed inset-0 overflow-hidden select-none"
        aria-hidden="true"
      >
        <div class="frost-ambient-vignette" />
        <div class="frost-top-aurora" />
        <div class="frost-bottom-mist" />
        <div v-for="n in 10" :key="`fsm-${n}`" class="screen-frost-mote" :class="`frm${n}`" />
      </div>
    </Teleport>

    <!-- Ender Void Fullscreen Dimension Atmosphere -->
    <Teleport to="body">
      <div
        v-if="selectedAnimation === 'ender'"
        class="ender-screen-void pointer-events-none fixed inset-0 overflow-hidden select-none"
        aria-hidden="true"
      >
        <div class="ender-ambient-vignette" />
        <div class="ender-top-nebula" />
        <div class="ender-bottom-rift" />
        <div v-for="n in 10" :key="`esm-${n}`" class="screen-ender-mote" :class="`em${n}`" />
      </div>
    </Teleport>

    <!-- GTA 5 Style Circular Animation Switching Wheel (Opened on right click; disabled on Android) -->
    <HomeAnimationRadialWheel
      v-if="!IS_ANDROID"
      v-model="showRadialWheel"
      :selected="selectedAnimation"
      @select="onSelectAnimationFromWheel"
    />
  </div>
</template>

<script lang="ts" setup>
import { computed, inject, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { PlayerAnimation, PlayerObject, SkinViewer } from 'skinview3d'
import {
  AdditiveBlending,
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
} from 'three'
import { injection } from '@/util/inject'
import { kLaunchButton } from '@/composables/launchButton'
import {
  buildEnderVoidOrb,
  buildFrostRoyalCrown,
  buildFrostSovereignCore,
  disposeThreeObjectResources,
  Stage3DEffects,
} from '@/composables/stage3dEffects'
import { kUserContext } from '@/composables/user'
import { useUserSkin } from '@/composables/userSkin'
import { attachCapeToSkinViewer, type CapeAnimationHandle } from '@/composables/animatedCape'
import { useFrostCosmetics } from '@/composables/frostCosmetics'
import { getCappedDevicePixelRatio } from '@/composables/renderPause'
import { useMotionSettings } from '@/composables/motion'
import { IS_ANDROID } from '@/composables/platformTarget'
import { SkinAnimationType, useSkinAnimation } from '@/composables/userSkinAnimation'
import steveSkin from '@/assets/steve_skin.png'
import HomeAnimationRadialWheel from './HomeAnimationRadialWheel.vue'

const { t } = useI18n()
const router = useRouter()
const wrapperRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const showRadialWheel = ref(false)
let viewer: SkinViewer | undefined
let customAnim: PlayerAnimation | undefined
let capeAnimHandle: CapeAnimationHandle | undefined
let stageDisposed = false
const stageEffects = new Stage3DEffects()
let sunLight: DirectionalLight | undefined
let rimLight: DirectionalLight | undefined
let swordPointLight: PointLight | undefined
let fieryRimLight: DirectionalLight | undefined
let fierySideLight: DirectionalLight | undefined
let frostRimLight: DirectionalLight | undefined
let frostAuraLight: PointLight | undefined
let enderRimLight: DirectionalLight | undefined
let enderAuraLight: PointLight | undefined

const launchButtonCtx = inject(kLaunchButton, undefined)
const isLaunching = computed(() => Boolean(launchButtonCtx?.loading.value))
const { shouldPauseRender, particleBudget, prefersReduced } = useMotionSettings()
const stageRenderPaused = computed(() => shouldPauseRender.value || prefersReduced.value)

const { selectedAnimation, activeAnimationOption } = useSkinAnimation()
const stanceBurstKey = ref(0)
const stanceBurstActive = ref(false)

const { userProfile, gameProfile } = injection(kUserContext)
const userId = computed(() => userProfile.value?.id || '')
const { skin, slim, cape } = useUserSkin(userId, gameProfile, userProfile)
const { activeCapeUrl: frostCapeUrl } = useFrostCosmetics()

const activeSkinUrl = computed(() => skin.value || steveSkin)
const activeSlim = computed(() => slim.value)
const activeCapeUrl = computed(() => frostCapeUrl.value || cape.value)

let targetHeadYaw = 0
let targetHeadPitch = 0
let currentHeadYaw = 0
let currentHeadPitch = 0

function onWindowMouseMove(e: MouseEvent) {
  if (shouldPauseRender.value || !canvasRef.value) return
  const rect = canvasRef.value.getBoundingClientRect()
  const charCenterX = rect.left + rect.width / 2
  const charCenterY = rect.top + rect.height * 0.35

  const dx = (e.clientX - charCenterX) / Math.max(1, window.innerWidth * 0.45)
  const dy = (e.clientY - charCenterY) / Math.max(1, window.innerHeight * 0.45)

  targetHeadYaw = Math.max(-0.48, Math.min(0.48, dx * 0.55))
  targetHeadPitch = Math.max(-0.38, Math.min(0.38, dy * 0.4))
}

function onWindowMouseLeave() {
  targetHeadYaw = 0
  targetHeadPitch = 0
}

function applyTrackedHeadPose(
  player: PlayerObject,
  baseX: number,
  baseY: number,
  baseZ: number,
) {
  currentHeadYaw += (targetHeadYaw - currentHeadYaw) * 0.08
  currentHeadPitch += (targetHeadPitch - currentHeadPitch) * 0.08
  player.skin.head.rotation.x = baseX + currentHeadPitch
  player.skin.head.rotation.y = baseY + currentHeadYaw
  player.skin.head.rotation.z = baseZ - currentHeadYaw * 0.12
}

function resetCanonicalBodyAnchors(player: PlayerObject) {
  player.skin.head.position.set(0, 0, 0)
  player.skin.body.position.set(0, -6, 0)
  player.skin.rightLeg.position.set(-1.9, -12, -0.1)
  player.skin.leftLeg.position.set(1.9, -12, -0.1)
}

/**
 * Valorant Jett-style Airborne Floating / Levitation Animation
 */
class JettFloatingAnimation extends PlayerAnimation {
  isHovered: boolean = false

  protected animate(player: PlayerObject): void {
    const t = this.progress
    const speed = isLaunching.value ? 2.2 : 1.5

    // 1. Fluid vertical anti-gravity float (Valorant Jett levitating in mid-air in center of view)
    const hoverY = Math.sin(t * speed) * 2.5 + (isLaunching.value ? 1.5 : 0)
    player.position.y = hoverY

    // 2. Aerodynamic lateral drift & body banking into wind currents
    const driftX = Math.sin(t * (speed * 0.5)) * 1.2
    player.position.x = driftX
    const swayZ = Math.sin(t * (speed * 0.7)) * 0.06
    player.rotation.z = swayZ
    player.rotation.y = 0
    player.rotation.x = -0.04

    // 3. Head tilted slightly down towards viewer, confident airborne poise + smooth cursor tracking
    applyTrackedHeadPose(
      player,
      -0.08 + Math.sin(t * speed) * 0.02,
      Math.sin(t * (speed * 0.5)) * 0.07,
      0,
    )

    // 4. Arms floating naturally in updraft air resistance
    const armBreathe = Math.sin(t * speed) * 0.08
    player.skin.rightArm.rotation.x = 0.14
    player.skin.rightArm.rotation.z = -0.42 + armBreathe
    player.skin.leftArm.rotation.x = 0.14
    player.skin.leftArm.rotation.z = 0.42 - armBreathe

    // 5. Airborne legs trailing in the wind currents (Jett hovering stance)
    player.skin.leftLeg.rotation.x = 0.32 + Math.sin(t * speed) * 0.05
    player.skin.leftLeg.rotation.z = -0.09
    player.skin.rightLeg.rotation.x = -0.18 - Math.sin(t * speed) * 0.05
    player.skin.rightLeg.rotation.z = 0.09

    resetCanonicalBodyAnchors(player)
    stageEffects.update(t, isLaunching.value)
  }
}

/**
 * Gojo Floating Animation — Inspired by Jujutsu Kaisen "Honored One" Awakening Scene
 * Character levitates peacefully reclined in mid-air bathed in divine golden sunlight.
 */
class GojoFloatingAnimation extends PlayerAnimation {
  isHovered: boolean = false

  protected animate(player: PlayerObject): void {
    const t = this.progress
    const speed = this.isHovered ? 1.6 : 1.1

    // 1. Serene celestial levitation (smooth, divine floating in golden light)
    const hoverY = Math.sin(t * speed) * 2.8 + (this.isHovered ? 2.0 : 0)
    player.position.y = hoverY

    // 2. Slow horizontal celestial drift & gentle roll
    const driftX = Math.sin(t * (speed * 0.45)) * 1.4
    player.position.x = driftX

    // 3. Reclined "Honored One" floating posture:
    // In the iconic scene, Gojo is reclined backwards (~42 deg back), chest towards the sun/sky,
    // tilted slightly diagonally as in the reference image.
    const breathTilt = Math.sin(t * speed) * 0.03
    player.rotation.x = -0.74 + breathTilt // tilted backwards ~42 degrees
    player.rotation.y = -0.22              // slight diagonal perspective matching the photo
    player.rotation.z = -0.14 + Math.sin(t * (speed * 0.6)) * 0.03 // relaxed lateral tilt

    // 4. Head tilted back gazing directly into the divine golden rays above + cursor tracking
    applyTrackedHeadPose(player, -0.32 + Math.sin(t * speed) * 0.02, 0.12, -0.06)

    // 5. Arms spread outward & dangling peacefully in the sky
    const armDrift = Math.sin(t * speed) * 0.06
    player.skin.rightArm.rotation.x = 0.22
    player.skin.rightArm.rotation.z = -0.65 + armDrift
    player.skin.leftArm.rotation.x = 0.26
    player.skin.leftArm.rotation.z = 0.65 - armDrift

    // 6. Legs dangling relaxed downwards from the reclined torso (as shown in reference image)
    const legDrift = Math.sin(t * speed) * 0.04
    player.skin.rightLeg.rotation.x = 0.38 + legDrift
    player.skin.rightLeg.rotation.z = 0.08
    player.skin.leftLeg.rotation.x = 0.22 - legDrift
    player.skin.leftLeg.rotation.z = -0.08

    resetCanonicalBodyAnchors(player)
    stageEffects.update(t, isLaunching.value)
  }
}

let flameTexCache: CanvasTexture | null = null
let emberTexCache: CanvasTexture | null = null

function getRealisticFlameTexture(): CanvasTexture {
  if (flameTexCache) return flameTexCache
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 128, 256)

  // Outer blazing flame gradient: white-yellow core -> bright solar orange -> deep crimson wisp -> transparent
  const flameGrad = ctx.createLinearGradient(64, 256, 64, 0)
  flameGrad.addColorStop(0, 'rgba(255, 60, 0, 0.95)')
  flameGrad.addColorStop(0.35, 'rgba(255, 140, 0, 0.9)')
  flameGrad.addColorStop(0.65, 'rgba(255, 220, 50, 0.95)')
  flameGrad.addColorStop(0.9, 'rgba(255, 255, 220, 1.0)')
  flameGrad.addColorStop(1, 'rgba(255, 255, 255, 0.9)')

  // Draw authentic curved flame tongue with curling tip (Hinokami Kagura flame arc)
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(64, 15) // sharp flicking tip
  ctx.bezierCurveTo(95, 70, 115, 140, 102, 200)
  ctx.bezierCurveTo(90, 248, 38, 248, 26, 200)
  ctx.bezierCurveTo(13, 140, 33, 70, 64, 15)
  ctx.closePath()
  ctx.fillStyle = flameGrad
  ctx.shadowColor = '#ff3300'
  ctx.shadowBlur = 18
  ctx.fill()

  // Inner white-hot blazing core
  const coreGrad = ctx.createRadialGradient(64, 175, 4, 64, 150, 45)
  coreGrad.addColorStop(0, 'rgba(255, 255, 255, 1.0)')
  coreGrad.addColorStop(0.4, 'rgba(255, 250, 190, 0.95)')
  coreGrad.addColorStop(0.7, 'rgba(255, 170, 40, 0.7)')
  coreGrad.addColorStop(1, 'rgba(255, 80, 0, 0)')
  ctx.fillStyle = coreGrad
  ctx.fill()
  ctx.restore()

  flameTexCache = new CanvasTexture(canvas)
  return flameTexCache
}

function getRealisticEmberTexture(): CanvasTexture {
  if (emberTexCache) return emberTexCache
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 64, 64)

  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 28)
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)')
  grad.addColorStop(0.25, 'rgba(255, 230, 110, 0.95)')
  grad.addColorStop(0.55, 'rgba(255, 110, 10, 0.75)')
  grad.addColorStop(0.85, 'rgba(220, 20, 0, 0.3)')
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)')

  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 64)
  emberTexCache = new CanvasTexture(canvas)
  return emberTexCache
}

function buildRazorBladeGeometries(): {
  spineGeo: BufferGeometry
  edgeGeo: BufferGeometry
} {
  const slices = 14
  const startY = 1.0
  const endY = 17.5
  const tipY = 20.0

  const spinePositions: number[] = []
  const spineIndices: number[] = []

  const edgePositions: number[] = []
  const edgeIndices: number[] = []

  for (let i = 0; i <= slices; i++) {
    const s = i / slices
    const y = startY + (endY - startY) * s
    const zCurve = -0.55 * Math.pow(s, 1.3)
    const w = 1.05 - 0.28 * s
    const t = 0.22 - 0.09 * s

    const ml = [-t * 0.35, y, zCurve - w * 0.45]
    const mr = [t * 0.35, y, zCurve - w * 0.45]
    const sl = [-t * 0.5, y, zCurve - w * 0.05]
    const sr = [t * 0.5, y, zCurve - w * 0.05]
    const edge = [0.0, y, zCurve + w * 0.55]

    spinePositions.push(...ml, ...mr, ...sl, ...sr)
    edgePositions.push(...sl, ...sr, ...edge)

    if (i < slices) {
      const b0 = i * 4
      const b1 = (i + 1) * 4

      spineIndices.push(b0 + 0, b0 + 1, b1 + 1)
      spineIndices.push(b0 + 0, b1 + 1, b1 + 0)

      spineIndices.push(b0 + 2, b0 + 0, b1 + 0)
      spineIndices.push(b0 + 2, b1 + 0, b1 + 2)

      spineIndices.push(b0 + 1, b0 + 3, b1 + 3)
      spineIndices.push(b0 + 1, b1 + 3, b1 + 1)

      const e0 = i * 3
      const e1 = (i + 1) * 3

      edgeIndices.push(e0 + 0, e1 + 0, e1 + 2)
      edgeIndices.push(e0 + 0, e1 + 2, e0 + 2)

      edgeIndices.push(e0 + 1, e0 + 2, e1 + 2)
      edgeIndices.push(e0 + 1, e1 + 2, e1 + 1)
    }
  }

  // Bottom caps at Habaki collar
  spineIndices.push(0, 2, 1)
  spineIndices.push(1, 2, 3)
  edgeIndices.push(0, 1, 2)

  // Japanese Kissaki (needle chisel tip)
  const lastSlice = slices
  const sLast = 1.0
  const zCurveLast = -0.55 * Math.pow(sLast, 1.3)
  const wLast = 1.05 - 0.28 * sLast

  const tipRidge = [0.0, tipY - 0.4, zCurveLast - wLast * 0.1]
  const spineTipIdx = spinePositions.length / 3
  spinePositions.push(...tipRidge)

  const sbLast = lastSlice * 4
  spineIndices.push(sbLast + 0, sbLast + 1, spineTipIdx)
  spineIndices.push(sbLast + 2, sbLast + 0, spineTipIdx)
  spineIndices.push(sbLast + 1, sbLast + 3, spineTipIdx)

  const needleTip = [0.0, tipY, zCurveLast + wLast * 0.45]
  const edgeTipIdx = edgePositions.length / 3
  edgePositions.push(...needleTip)

  const edgeRidgeIdx = edgePositions.length / 3
  edgePositions.push(...tipRidge)

  const ebLast = lastSlice * 3
  edgeIndices.push(ebLast + 0, edgeRidgeIdx, edgeTipIdx)
  edgeIndices.push(ebLast + 2, ebLast + 0, edgeTipIdx)

  edgeIndices.push(edgeRidgeIdx, ebLast + 1, edgeTipIdx)
  edgeIndices.push(ebLast + 1, ebLast + 2, edgeTipIdx)

  const spineGeo = new BufferGeometry()
  spineGeo.setAttribute('position', new Float32BufferAttribute(spinePositions, 3))
  spineGeo.setIndex(spineIndices)
  spineGeo.computeVertexNormals()

  const edgeGeo = new BufferGeometry()
  edgeGeo.setAttribute('position', new Float32BufferAttribute(edgePositions, 3))
  edgeGeo.setIndex(edgeIndices)
  edgeGeo.computeVertexNormals()

  return { spineGeo, edgeGeo }
}

function buildNichirinKatana(): {
  katanaGroup: Group
  flameMeshes: Mesh[]
  embers: Mesh[]
} {
  const katana = new Group()
  katana.name = 'nichirinKatana'

  const goldMat = new MeshStandardMaterial({
    color: 0xefa824,
    metalness: 0.92,
    roughness: 0.22,
  })

  // 1. Tsuka (Handle): Oval core wrapped with Tsukamaki braided diamond wrap
  const gripCoreGeo = new BoxGeometry(0.72, 5.6, 0.92)
  const samegawaMat = new MeshStandardMaterial({
    color: 0xede8e1, // White rayskin underlay
    roughness: 0.85,
  })
  const gripCore = new Mesh(gripCoreGeo, samegawaMat)
  gripCore.position.set(0, -2.6, 0)
  katana.add(gripCore)

  // Tsukamaki Ito (Black diamond wrap braids)
  const wrapMat = new MeshStandardMaterial({
    color: 0x141416,
    roughness: 0.9,
  })
  for (let i = 0; i < 7; i++) {
    const wrapGeo = new BoxGeometry(0.8, 0.42, 1.0)
    const wrapMesh = new Mesh(wrapGeo, wrapMat)
    wrapMesh.position.set(0, -5.0 + i * 0.75, 0)
    katana.add(wrapMesh)
  }

  // Golden Menuki ornament under wrap
  const menukiGeo = new BoxGeometry(0.84, 0.6, 0.3)
  const menukiMesh = new Mesh(menukiGeo, goldMat)
  menukiMesh.position.set(0, -2.6, 0.36)
  katana.add(menukiMesh)

  // Kashira (Sculpted Golden Pommel Cap)
  const pommelGeo = new BoxGeometry(0.88, 0.65, 1.08)
  const pommelMesh = new Mesh(pommelGeo, goldMat)
  pommelMesh.position.set(0, -5.5, 0)
  katana.add(pommelMesh)

  // Fuchi (Hilt collar near guard)
  const fuchiGeo = new BoxGeometry(0.86, 0.35, 1.06)
  const fuchiMesh = new Mesh(fuchiGeo, goldMat)
  fuchiMesh.position.set(0, 0.0, 0)
  katana.add(fuchiMesh)

  // 2. Tsuba (Multi-layered Flame Guard - Rengoku / Tanjiro Sun Guard)
  // Lower Seppa (brass spacer)
  const seppa1Geo = new BoxGeometry(1.6, 0.12, 1.8)
  const seppa1Mesh = new Mesh(seppa1Geo, goldMat)
  seppa1Mesh.position.set(0, 0.22, 0)
  katana.add(seppa1Mesh)

  // Flame guard core: blackened steel plate
  const tsubaCoreGeo = new BoxGeometry(2.5, 0.28, 2.5)
  const tsubaCoreMat = new MeshStandardMaterial({
    color: 0x180603,
    emissive: 0x551100,
    emissiveIntensity: 0.5,
    roughness: 0.45,
  })
  const tsubaCore = new Mesh(tsubaCoreGeo, tsubaCoreMat)
  tsubaCore.position.set(0, 0.36, 0)
  katana.add(tsubaCore)

  // Flamed Golden Border rim (flame petal notches)
  const tsubaRimGeo = new BoxGeometry(3.1, 0.18, 3.1)
  const tsubaRimMesh = new Mesh(tsubaRimGeo, goldMat)
  tsubaRimMesh.position.set(0, 0.36, 0)
  katana.add(tsubaRimMesh)

  // Upper Seppa
  const seppa2Geo = new BoxGeometry(1.6, 0.12, 1.8)
  const seppa2Mesh = new Mesh(seppa2Geo, goldMat)
  seppa2Mesh.position.set(0, 0.5, 0)
  katana.add(seppa2Mesh)

  // Habaki (Blade collar)
  const habakiGeo = new BoxGeometry(0.78, 1.1, 1.25)
  const habakiMesh = new Mesh(habakiGeo, goldMat)
  habakiMesh.position.set(0, 1.0, 0)
  katana.add(habakiMesh)

  // 3. Nichirin Razor Blade (Japanese Shinogi-Zukuri with Knife Edge & Chisel Tip)
  const { spineGeo, edgeGeo } = buildRazorBladeGeometries()

  const spineMat = new MeshStandardMaterial({
    color: 0x0c0e14, // deep obsidian black folded Nichirin steel
    metalness: 0.98,
    roughness: 0.16,
    emissive: 0x220500,
    emissiveIntensity: 0.35,
  })
  const spineMesh = new Mesh(spineGeo, spineMat)
  katana.add(spineMesh)

  const edgeMat = new MeshStandardMaterial({
    color: 0xffffff, // mirror-polish razor silver cutting edge
    metalness: 0.96,
    roughness: 0.05,
    emissive: 0xff3b00, // fiery Hamon wave temper glow
    emissiveIntensity: 0.9,
  })
  const edgeMesh = new Mesh(edgeGeo, edgeMat)
  katana.add(edgeMesh)

  // 4. Volumetric Hinokami Kagura Fire - CUTTING EDGE ONLY (Sharp tip kept completely clean)
  const flameTex = getRealisticFlameTexture()
  const flameMeshes: Mesh[] = []

  const flameMat = new MeshBasicMaterial({
    map: flameTex,
    transparent: true,
    blending: AdditiveBlending,
    side: DoubleSide,
    depthWrite: false,
  })

  // Razor Cutting Edge Flame Planes (stops before Kissaki so sharp tip remains clean & visible)
  for (let i = 0; i < 9; i++) {
    const fGeo = new PlaneGeometry(2.0 + (i % 2) * 0.35, 3.8 + (i % 3) * 0.5)
    const fMesh = new Mesh(fGeo, flameMat)
    const yPos = 2.4 + i * 1.45
    fMesh.position.set(0, yPos, 0.68 + (i / 9) * 0.06)
    fMesh.rotation.z = -0.14
    katana.add(fMesh)
    flameMeshes.push(fMesh)
  }

  // 5. Realistic Floating Fire Embers / Spark Cinders rising along cutting edge
  const emberTex = getRealisticEmberTexture()
  const emberMat = new MeshBasicMaterial({
    map: emberTex,
    transparent: true,
    blending: AdditiveBlending,
    side: DoubleSide,
    depthWrite: false,
  })

  const embers: Mesh[] = []
  for (let i = 0; i < 14; i++) {
    const emberGeo = new PlaneGeometry(0.75, 0.75)
    const emberMesh = new Mesh(emberGeo, emberMat)
    emberMesh.position.set(
      Math.sin(i * 1.7) * 0.7,
      2.0 + (i / 14) * 13.5,
      0.6 + Math.cos(i * 1.7) * 0.5,
    )
    katana.add(emberMesh)
    embers.push(emberMesh)
  }

  // Ensure nothing in the katana is ever frustum-culled
  katana.traverse((obj: any) => {
    if (obj.isMesh) {
      obj.frustumCulled = false
    }
  })

  return { katanaGroup: katana, flameMeshes, embers }
}

/**
 * Demon Slayer Flame Breathing (Hinokami Kagura) Animation
 * Character in battle stance with fiery Nichirin katana and blazing aura
 */
class SlayerFlameAnimation extends PlayerAnimation {
  isHovered: boolean = false
  katanaGroup: Group | null = null
  flameMeshes: Mesh[] = []
  embers: Mesh[] = []
  private attachedPlayer: PlayerObject | null = null

  private ensureKatana(player: PlayerObject) {
    if (this.katanaGroup && (this.katanaGroup.parent as any) === player.skin.rightArm) {
      return
    }
    const existing = (player.skin.rightArm as any).getObjectByName('nichirinKatana')
    if (existing) {
      ;(player.skin.rightArm as any).remove(existing)
    }

    const built = buildNichirinKatana()
    this.katanaGroup = built.katanaGroup
    this.flameMeshes = built.flameMeshes
    this.embers = built.embers
    this.attachedPlayer = player

    // Position katana in right hand (y = -10.5 on rightArm)
    this.katanaGroup.position.set(0, -10.5, 0.4)
    // Angle katana diagonally forward across the chest in authentic Demon Slayer battle guard
    this.katanaGroup.rotation.set(0.68, -0.35, -0.08)
    ;(player.skin.rightArm as any).add(this.katanaGroup)
  }

  public detach() {
    if (this.attachedPlayer && this.katanaGroup) {
      ;(this.attachedPlayer.skin.rightArm as any).remove(this.katanaGroup)
      this.katanaGroup = null
      this.attachedPlayer = null
    }
  }

  protected animate(player: PlayerObject): void {
    this.ensureKatana(player)

    const t = this.progress
    const speed = 1.4

    // 1. Total Concentration Breathing & Dynamic Martial Crouch
    const breath = Math.sin(t * speed * 2) * 0.025
    const rageTremor = Math.sin(t * 30) * 0.004

    player.position.y = -3.2 + Math.sin(t * speed) * 0.15
    player.position.x = Math.sin(t * (speed * 0.5)) * 0.25

    // 2. Dynamic 3D Samurai battle angle
    player.rotation.y = -0.38
    player.rotation.x = 0.12 + breath
    player.rotation.z = -0.02

    // 3. Fierce Head Stare focused forward along the blade + dynamic cursor tracking
    applyTrackedHeadPose(player, 0.08 + Math.sin(t * speed) * 0.015, 0.35, -0.03)

    // 4. Authentic Two-Handed Katana Guard (Chudan-no-Kamae):
    // Right arm holds upper hilt in front of chest/torso
    // Left arm joins from below to hold lower hilt
    // Both arms bent naturally, presenting the flaming blade diagonally forward
    player.skin.rightArm.rotation.x = -0.74 + breath + rageTremor
    player.skin.rightArm.rotation.y = -0.32
    player.skin.rightArm.rotation.z = -0.16

    player.skin.leftArm.rotation.x = -0.66 + breath + rageTremor
    player.skin.leftArm.rotation.y = 0.42
    player.skin.leftArm.rotation.z = 0.26

    // 5. Solid Battle Lunge Legs
    player.skin.rightLeg.rotation.x = 0.42 + breath * 0.4
    player.skin.rightLeg.rotation.y = -0.12
    player.skin.rightLeg.rotation.z = 0.1
    player.skin.leftLeg.rotation.x = -0.44 - breath * 0.4
    player.skin.leftLeg.rotation.y = 0.12
    player.skin.leftLeg.rotation.z = -0.1

    resetCanonicalBodyAnchors(player)

    // 6. Dynamic Blade Edge & Tip Flame Animation (Licking strictly from sharp points)
    const flameSpeed = t * 12

    for (let i = 0; i < this.flameMeshes.length; i++) {
      const f = this.flameMeshes[i]
      const phase = flameSpeed + i * 1.35
      const wave = Math.sin(phase * 1.6)
      const cosWave = Math.cos(phase * 1.3)

      f.scale.x = 1.05 + wave * 0.25
      f.scale.y = 1.15 + cosWave * 0.25
      f.rotation.z = -0.14 + wave * 0.15
      f.position.x = wave * 0.12
    }

    // 7. Realistic Rising Ember Sparks drifting from the cutting edge
    for (let i = 0; i < this.embers.length; i++) {
      const ember = this.embers[i]
      const eTime = t * 7 + i * ((Math.PI * 2) / this.embers.length)
      ember.position.y = ((ember.position.y - 1.0 + 0.3) % 15.0) + 1.0
      ember.position.x = Math.sin(eTime) * (0.6 + (i % 3) * 0.2)
      ember.position.z = 0.65 + Math.cos(eTime) * (0.5 + (i % 2) * 0.2)
      const pulse = Math.sin(eTime * 2.2) * 0.35 + 0.75
      ember.scale.setScalar(pulse)
      ember.rotation.z = eTime * 0.4
    }

    stageEffects.update(t, isLaunching.value)
  }
}

/**
 * Frost Sovereign Stance — Glacial Monarch wearing a floating 3D Royal Frost Crown
 * and channeling a faceted Glacial Star Core above their palm.
 */
class FrostSovereignAnimation extends PlayerAnimation {
  crownGroup: Group | null = null
  crownSpires: Mesh[] = []
  coreGroup: Group | null = null
  coreDiamond: Mesh | null = null
  coreInnerRing: Mesh | null = null
  coreOuterRing: Mesh | null = null
  coreSplinters: Mesh[] = []
  private attachedPlayer: PlayerObject | null = null

  private ensureArtifacts(player: PlayerObject) {
    if (
      this.crownGroup &&
      (this.crownGroup.parent as any) === player.skin.head &&
      this.coreGroup &&
      (this.coreGroup.parent as any) === player.skin.rightArm
    ) {
      return
    }

    const head = player.skin.head as any
    const rightArm = player.skin.rightArm as any
    const existingCrown = head?.getObjectByName('frostRoyalCrown')
    if (existingCrown) head.remove(existingCrown)
    const existingCore = rightArm?.getObjectByName('frostSovereignCore')
    if (existingCore) rightArm.remove(existingCore)

    const crown = buildFrostRoyalCrown()
    this.crownGroup = crown.crownGroup
    this.crownSpires = crown.spires
    this.crownGroup.position.set(0, 9.8, 0)
    head?.add(this.crownGroup)

    const core = buildFrostSovereignCore()
    this.coreGroup = core.coreGroup
    this.coreDiamond = core.diamond
    this.coreInnerRing = core.innerRing
    this.coreOuterRing = core.outerRing
    this.coreSplinters = core.splinters
    this.coreGroup.position.set(0.0, -14.2, 3.6)
    rightArm?.add(this.coreGroup)

    this.attachedPlayer = player
  }

  public detach() {
    if (this.attachedPlayer) {
      const head = this.attachedPlayer.skin.head as any
      const rightArm = this.attachedPlayer.skin.rightArm as any
      if (this.crownGroup) {
        head?.remove(this.crownGroup)
        disposeThreeObjectResources(this.crownGroup)
      }
      if (this.coreGroup) {
        rightArm?.remove(this.coreGroup)
        disposeThreeObjectResources(this.coreGroup)
      }
    }
    this.crownGroup = null
    this.crownSpires = []
    this.coreGroup = null
    this.coreDiamond = null
    this.coreInnerRing = null
    this.coreOuterRing = null
    this.coreSplinters = []
    this.attachedPlayer = null
  }

  protected animate(player: PlayerObject): void {
    this.ensureArtifacts(player)

    const t = this.progress
    const speed = isLaunching.value ? 1.85 : 1.15

    // 1. Regal figure-8 glacial levitation
    const frostWave = Math.pow(Math.max(0, Math.sin(t * 0.5)), 8)
    player.position.y = Math.sin(t * speed) * 2.15 + Math.sin(t * speed * 0.5) * 0.45 + (isLaunching.value ? 1.7 : 0)
    player.position.x = Math.sin(t * (speed * 0.42)) * 0.85

    player.rotation.y = -0.2 + Math.sin(t * 0.42) * 0.09
    player.rotation.x = -0.09 + Math.sin(t * speed) * 0.025
    player.rotation.z = Math.sin(t * (speed * 0.5)) * 0.032

    applyTrackedHeadPose(player, -0.04 + Math.sin(t * speed) * 0.02, 0.16, 0)

    // Right arm raised gracefully channeling the Glacial Star Core; left arm swept outward
    const pulse = Math.sin(t * speed * 1.3) * 0.07
    player.skin.rightArm.rotation.set(-1.14 + pulse * 0.7, -0.18, -0.3)
    player.skin.leftArm.rotation.set(0.22 - pulse * 0.6, 0.12, 0.44 + pulse * 0.35)

    // Sovereign mid-air stride
    player.skin.rightLeg.rotation.set(-0.26 + pulse * 0.45, 0.04, 0.07)
    player.skin.leftLeg.rotation.set(0.32 - pulse * 0.45, -0.04, -0.09)

    resetCanonicalBodyAnchors(player)

    // Animate floating Royal Frost Crown above head
    if (this.crownGroup) {
      this.crownGroup.position.set(0, 9.8 + Math.sin(t * 2.0) * 0.35, 0)
      this.crownGroup.rotation.y = t * 0.55
      this.crownGroup.rotation.z = Math.sin(t * 1.1) * 0.045
      for (let i = 0; i < this.crownSpires.length; i++) {
        this.crownSpires[i].rotation.y = t * 1.5 + i
      }
    }

    // Animate Glacial Star Core above channeling palm
    if (this.coreGroup && this.coreDiamond && this.coreInnerRing && this.coreOuterRing) {
      const hover = Math.sin(t * 2.2) * 0.5
      this.coreGroup.position.set(0.0, -14.2 + hover, 3.6)
      const scale = 1.08 + frostWave * 0.14 + (isLaunching.value ? 0.1 : 0)
      this.coreGroup.scale.setScalar(scale)

      this.coreDiamond.rotation.y = t * 1.4
      this.coreDiamond.rotation.z = Math.sin(t * 0.9) * 0.15
      this.coreInnerRing.rotation.z = t * 1.9
      this.coreInnerRing.rotation.y = t * 0.95
      this.coreOuterRing.rotation.z = -t * 1.35
      this.coreOuterRing.rotation.x = -Math.PI * 0.32 + Math.sin(t * 0.8) * 0.22

      for (let i = 0; i < this.coreSplinters.length; i++) {
        const s = this.coreSplinters[i]
        const a = t * 2.2 + (i * Math.PI * 2) / this.coreSplinters.length
        s.position.set(Math.cos(a) * 3.7, Math.sin(t * 2.7 + i) * 0.8, Math.sin(a) * 3.7)
        s.rotation.y = a * 1.5
        s.rotation.z = Math.sin(t * 2 + i) * 0.3
      }
    }

    if (frostAuraLight) {
      frostAuraLight.intensity = 2.0 + frostWave * 1.4 + Math.sin(t * 2.0) * 0.25
    }

    stageEffects.update(t, isLaunching.value)
  }
}

/**
 * Ender Void Stance — Zero-gravity astral levitation channeling a glowing Eye of Ender Singularity
 */
class EnderVoidAnimation extends PlayerAnimation {
  orbGroup: Group | null = null
  orbCore: Mesh | null = null
  orbInnerRing: Mesh | null = null
  orbOuterRing: Mesh | null = null
  orbShards: Mesh[] = []
  private attachedPlayer: PlayerObject | null = null

  private ensureOrb(player: PlayerObject) {
    if (this.orbGroup && (this.orbGroup.parent as any) === player.skin.rightArm) {
      return
    }
    const existing = (player.skin.rightArm as any).getObjectByName('enderVoidOrb')
    if (existing) {
      ;(player.skin.rightArm as any).remove(existing)
    }
    const built = buildEnderVoidOrb()
    this.orbGroup = built.orbGroup
    this.orbCore = built.core
    this.orbInnerRing = built.innerRing
    this.orbOuterRing = built.outerRing
    this.orbShards = built.shards
    this.attachedPlayer = player

    // Float cleanly just below/ahead of the raised channeling hand (arm local -Y points down-arm)
    this.orbGroup.position.set(0.4, -14.2, 2.2)
    ;(player.skin.rightArm as any).add(this.orbGroup)
  }

  public detach() {
    if (this.attachedPlayer && this.orbGroup) {
      ;(this.attachedPlayer.skin.rightArm as any).remove(this.orbGroup)
      disposeThreeObjectResources(this.orbGroup)
      this.orbGroup = null
      this.orbCore = null
      this.orbInnerRing = null
      this.orbOuterRing = null
      this.orbShards = []
      this.attachedPlayer = null
    }
  }

  protected animate(player: PlayerObject): void {
    this.ensureOrb(player)

    const t = this.progress
    const speed = isLaunching.value ? 1.9 : 1.18

    // 1. Majestic figure-8 weightless levitation
    const phaseWave = Math.pow(Math.max(0, Math.sin(t * 0.55)), 8)
    player.position.y = Math.sin(t * speed) * 2.4 + Math.sin(t * speed * 0.5) * 0.6 + (isLaunching.value ? 1.8 : 0)
    player.position.x = Math.sin(t * (speed * 0.5)) * 1.15

    // 2. Weightless sovereign body tilt
    player.rotation.y = 0.24 + Math.sin(t * 0.45) * 0.12
    player.rotation.x = -0.14 + Math.sin(t * speed) * 0.03
    player.rotation.z = Math.cos(t * 0.6) * 0.045

    // 3. Calm gaze + cursor tracking
    applyTrackedHeadPose(player, -0.04 + Math.sin(t * speed) * 0.02, -0.16, 0)

    // 4. Right arm raised forward channeling the Eye of Ender Orb; left arm poised gracefully out
    const floatBreath = Math.sin(t * speed) * 0.07
    player.skin.rightArm.rotation.set(-1.18 + floatBreath * 0.7, -0.18, -0.32)
    player.skin.leftArm.rotation.set(0.18 - floatBreath * 0.8, 0.14, 0.54 + floatBreath * 0.4)

    // 5. Staggered mid-air mage stride
    player.skin.rightLeg.rotation.set(-0.34 + floatBreath * 0.5, 0.05, 0.08)
    player.skin.leftLeg.rotation.set(0.32 - floatBreath * 0.5, -0.05, -0.09)

    resetCanonicalBodyAnchors(player)

    // 6. Animate Eye of Ender Singularity Orb & Orbiting Micro-Shards
    if (this.orbGroup && this.orbCore && this.orbInnerRing && this.orbOuterRing) {
      const orbHover = Math.sin(t * 2.4) * 0.55
      this.orbGroup.position.set(0.4, -14.2 + orbHover, 2.3)
      const orbScale = 1.0 + phaseWave * 0.14 + (isLaunching.value ? 0.1 : 0)
      this.orbGroup.scale.setScalar(orbScale)

      this.orbCore.rotation.y = -Math.PI * 0.5 + Math.sin(t * 0.9) * 0.32
      this.orbInnerRing.rotation.z = t * 2.2
      this.orbInnerRing.rotation.y = t * 1.1
      this.orbOuterRing.rotation.z = -t * 1.6
      this.orbOuterRing.rotation.x = -Math.PI * 0.3 + Math.sin(t * 0.9) * 0.25

      for (let i = 0; i < this.orbShards.length; i++) {
        const s = this.orbShards[i]
        const a = t * 2.6 + (i * Math.PI * 2) / this.orbShards.length
        s.position.set(Math.cos(a) * 3.6, Math.sin(t * 3 + i) * 0.85, Math.sin(a) * 3.6)
        s.rotation.y = a * 2
        s.rotation.x = t * 1.8
      }
    }

    if (enderAuraLight) {
      enderAuraLight.intensity = 2.2 + phaseWave * 1.6 + Math.sin(t * 2.4) * 0.3
    }

    stageEffects.update(t, isLaunching.value)
  }
}

function updateCameraFraming() {
  if (!viewer) return
  const width = wrapperRef.value?.clientWidth || 540
  const height = wrapperRef.value?.clientHeight || 520

  viewer.setSize(width, height)

  const fov = 40
  const rad = (fov / 2) * Math.PI / 180

  const isSlayer = selectedAnimation.value === 'slayer'
  // Consistent character height units across all animations so the skin model scale matches Gojo and Jett
  const charHeightUnits = 32
  const targetCharHeightPx = IS_ANDROID
    ? Math.max(128, Math.min(176, Math.round(height * 0.54)))
    : 340

  const visibleHeight = (charHeightUnits / targetCharHeightPx) * height
  const distance = visibleHeight / (2 * Math.tan(rad))

  // Center camera smoothly on mobile so the full character + Jett aura fit inside the hero card
  const targetY = IS_ANDROID
    ? -2.2
    : (isSlayer ? -3.8 : (selectedAnimation.value === 'gojo' ? -2.5 : -2))

  viewer.camera.fov = fov
  viewer.camera.near = 0.1
  viewer.camera.far = 10000
  viewer.camera.updateProjectionMatrix()

  if (viewer.controls) {
    viewer.controls.maxDistance = 2500
    viewer.controls.target.set(0, targetY, 0)
    viewer.controls.enabled = false
  }

  viewer.camera.position.set(0, targetY, distance)
  viewer.camera.lookAt(0, targetY, 0)
}

function hideAllStanceLights() {
  if (sunLight) sunLight.visible = false
  if (rimLight) rimLight.visible = false
  if (swordPointLight) swordPointLight.visible = false
  if (fieryRimLight) fieryRimLight.visible = false
  if (fierySideLight) fierySideLight.visible = false
  if (frostRimLight) frostRimLight.visible = false
  if (frostAuraLight) frostAuraLight.visible = false
  if (enderRimLight) enderRimLight.visible = false
  if (enderAuraLight) enderAuraLight.visible = false
}

function updateLighting() {
  if (!viewer) return
  hideAllStanceLights()

  if (selectedAnimation.value === 'gojo') {
    if (!sunLight) {
      // Main overhead warm sunlight
      sunLight = new DirectionalLight(0xfff7d6, 3.2)
      sunLight.position.set(0, 75, 25)
      ;(viewer.scene as any).add(sunLight)
    }
    if (!rimLight) {
      // Golden rim light from behind/above to create sharp luminous edge lighting on Gojo's body & head
      rimLight = new DirectionalLight(0xffc837, 2.4)
      rimLight.position.set(0, 50, -35)
      ;(viewer.scene as any).add(rimLight)
    }
    sunLight.visible = true
    rimLight.visible = true

    viewer.globalLight.color.setHex(0xfffaed)
    viewer.globalLight.intensity = 2.4
  } else if (selectedAnimation.value === 'slayer') {
    // KEEP SKIN COLOR 100% NATURAL: Pure clean white ambient light
    viewer.globalLight.color.setHex(0xffffff)
    viewer.globalLight.intensity = 3.0

    if (!swordPointLight) {
      // Soft amber glow localized around the blade only, not washing out face/skin
      swordPointLight = new PointLight(0xff8833, 1.8, 20)
      swordPointLight.position.set(0, 0, 10)
      ;(viewer.scene as any).add(swordPointLight)
    }
    if (!fieryRimLight) {
      // Positioned behind the character to create back rim light only
      fieryRimLight = new DirectionalLight(0xff4400, 1.6)
      fieryRimLight.position.set(0, 25, -50)
      ;(viewer.scene as any).add(fieryRimLight)
    }
    swordPointLight.visible = true
    fieryRimLight.visible = true
  } else if (selectedAnimation.value === 'frost') {
    viewer.globalLight.color.setHex(0xf0f9ff)
    viewer.globalLight.intensity = 2.75

    if (!frostRimLight) {
      frostRimLight = new DirectionalLight(0x38bdf8, 2.4)
      frostRimLight.position.set(0, 35, -45)
      ;(viewer.scene as any).add(frostRimLight)
    }
    if (!frostAuraLight) {
      frostAuraLight = new PointLight(0x7dd3fc, 2.0, 42)
      frostAuraLight.position.set(6, 4, 14)
      ;(viewer.scene as any).add(frostAuraLight)
    }
    frostRimLight.visible = true
    frostAuraLight.visible = true
  } else if (selectedAnimation.value === 'ender') {
    viewer.globalLight.color.setHex(0xfaf5ff)
    viewer.globalLight.intensity = 2.65

    if (!enderRimLight) {
      enderRimLight = new DirectionalLight(0xc084fc, 2.5)
      enderRimLight.position.set(0, 30, -45)
      ;(viewer.scene as any).add(enderRimLight)
    }
    if (!enderAuraLight) {
      enderAuraLight = new PointLight(0xe879f9, 2.2, 42)
      enderAuraLight.position.set(-6, 2, 14)
      ;(viewer.scene as any).add(enderAuraLight)
    }
    enderRimLight.visible = true
    enderAuraLight.visible = true
  } else {
    viewer.globalLight.color.setHex(0xffffff)
    viewer.globalLight.intensity = 3.0
  }
}

function detachPlayerArtifacts() {
  if (
    customAnim instanceof SlayerFlameAnimation ||
    customAnim instanceof FrostSovereignAnimation ||
    customAnim instanceof EnderVoidAnimation
  ) {
    customAnim.detach()
  }
  const rightArm = viewer?.playerObject?.skin?.rightArm as any
  if (rightArm) {
    for (const objName of ['nichirinKatana', 'frostSovereignCore', 'enderVoidOrb']) {
      const existing = rightArm.getObjectByName(objName)
      if (existing) rightArm.remove(existing)
    }
  }
  const head = viewer?.playerObject?.skin?.head as any
  const existingCrown = head?.getObjectByName('frostRoyalCrown')
  if (existingCrown) head.remove(existingCrown)
}

function applyAnimation() {
  if (!viewer) return

  detachPlayerArtifacts()

  const stance: SkinAnimationType = IS_ANDROID ? 'jett' : selectedAnimation.value
  if (stance === 'gojo') {
    customAnim = new GojoFloatingAnimation()
  } else if (stance === 'slayer') {
    customAnim = new SlayerFlameAnimation()
  } else if (stance === 'frost') {
    customAnim = new FrostSovereignAnimation()
  } else if (stance === 'ender') {
    customAnim = new EnderVoidAnimation()
  } else {
    customAnim = new JettFloatingAnimation()
  }
  viewer.animation = customAnim
  stageEffects.attach(viewer.scene, stance)
  updateCameraFraming()
  updateLighting()
}

function initViewer() {
  if (!canvasRef.value) return
  if (viewer) {
    viewer.dispose()
    viewer = undefined
  }

  try {
    const width = wrapperRef.value?.clientWidth || 540
    const height = wrapperRef.value?.clientHeight || 520

    viewer = new SkinViewer({
      canvas: canvasRef.value,
      width,
      height,
      skin: activeSkinUrl.value,
      model: activeSlim.value ? 'slim' : 'default',
      pixelRatio: getCappedDevicePixelRatio(particleBudget.value.maxDpr),
      renderPaused: stageRenderPaused.value,
    })

    if (activeCapeUrl.value) {
      capeAnimHandle = attachCapeToSkinViewer(viewer, activeCapeUrl.value, {
        isDisposed: () => stageDisposed,
        isPaused: () => stageRenderPaused.value,
      })
    }

    if (viewer.controls) {
      viewer.controls.enableRotate = false
      viewer.controls.enableZoom = false
      viewer.controls.enablePan = false
    }

    // Disable frustum culling completely so Three.js never clips or culls head or body parts
    viewer.playerObject.traverse((obj) => {
      if ((obj as any).isMesh) {
        obj.frustumCulled = false
      }
    })

    applyAnimation()
  } catch (err) {
    console.warn('Failed to initialize floating skin viewer:', err)
  }
}

function handleResize() {
  if (!viewer || !canvasRef.value) return
  updateCameraFraming()
}

function onClick() {
  router.push('/me')
}

function onContextMenu(e: MouseEvent) {
  if (IS_ANDROID) return
  e.preventDefault()
  showRadialWheel.value = true
}

function onSelectAnimationFromWheel(type: SkinAnimationType) {
  if (IS_ANDROID) return
  selectedAnimation.value = type
}

watch(selectedAnimation, () => {
  stanceBurstKey.value += 1
  stanceBurstActive.value = !prefersReduced.value
  applyAnimation()
})

watch(stageRenderPaused, (paused) => {
  if (viewer) {
    viewer.renderPaused = paused
  }
})

watch(particleBudget, (budget) => {
  if (viewer?.renderer) {
    viewer.renderer.setPixelRatio(getCappedDevicePixelRatio(budget.maxDpr))
  }
})

watch([activeSkinUrl, activeSlim, activeCapeUrl], async () => {
  if (viewer && !stageDisposed) {
    const activeViewer = viewer
    await activeViewer.loadSkin(activeSkinUrl.value, { model: activeSlim.value ? 'slim' : 'default' })
    if (stageDisposed || viewer !== activeViewer) return
    capeAnimHandle?.stop()
    capeAnimHandle = attachCapeToSkinViewer(activeViewer, activeCapeUrl.value, {
      isDisposed: () => stageDisposed,
      isPaused: () => stageRenderPaused.value,
    })
    activeViewer.playerObject.traverse((obj) => {
      if ((obj as any).isMesh) {
        obj.frustumCulled = false
      }
    })
    updateCameraFraming()
    updateLighting()
  }
})

onMounted(() => {
  initViewer()
  window.addEventListener('resize', handleResize)
  if (!IS_ANDROID) {
    window.addEventListener('mousemove', onWindowMouseMove, { passive: true })
    document.addEventListener('mouseleave', onWindowMouseLeave)
  }
})

onUnmounted(() => {
  stageDisposed = true
  capeAnimHandle?.stop()
  capeAnimHandle = undefined
  window.removeEventListener('resize', handleResize)
  window.removeEventListener('mousemove', onWindowMouseMove)
  document.removeEventListener('mouseleave', onWindowMouseLeave)
  if (viewer) {
    stageEffects.detach()
    detachPlayerArtifacts()
    for (const light of [sunLight, rimLight, swordPointLight, fieryRimLight, fierySideLight, frostRimLight, frostAuraLight, enderRimLight, enderAuraLight]) {
      if (light) {
        ;(viewer.scene as any).remove(light)
      }
    }
    sunLight = undefined
    rimLight = undefined
    swordPointLight = undefined
    fieryRimLight = undefined
    fierySideLight = undefined
    frostRimLight = undefined
    frostAuraLight = undefined
    enderRimLight = undefined
    enderAuraLight = undefined
    viewer.dispose()
    viewer = undefined
  }
})
</script>

<style scoped>
.home-character-stage-wrapper {
  cursor: pointer;
  position: relative;
  width: 540px;
  height: 520px;
  max-width: 100%;
  transition: transform 0.55s cubic-bezier(0.16, 1, 0.3, 1);
}

.home-character-stage-wrapper.is-launching {
  transform: translateY(-8px) scale(1.045);
}

.character-canvas-box {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  overflow: visible;
}

.character-canvas {
  width: 100%;
  height: 100%;
  outline: none;
  transition: filter 0.4s ease;
}

.gojo-active-canvas {
  filter: drop-shadow(0 -4px 18px rgba(254, 240, 138, 0.4)) drop-shadow(0 0 32px rgba(250, 204, 21, 0.22));
}

.slayer-active-canvas {
  filter: drop-shadow(0 4px 16px rgba(255, 68, 0, 0.22));
}

.frost-active-canvas {
  filter: drop-shadow(0 0 22px rgba(56, 189, 248, 0.42)) drop-shadow(0 6px 24px rgba(14, 165, 233, 0.25));
}

.ender-active-canvas {
  filter: drop-shadow(0 0 22px rgba(192, 132, 252, 0.45)) drop-shadow(0 6px 26px rgba(168, 85, 247, 0.28));
}

.is-launching .character-canvas {
  filter: drop-shadow(0 0 34px rgba(56, 189, 248, 0.55)) brightness(1.08);
}

/* Valorant Jett Wind & Air Draft Effects */
.jett-wind-field {
  width: 100%;
  height: 100%;
}

.updraft-wind-ring {
  position: absolute;
  top: 50%;
  margin-top: 145px;
  width: 265px;
  height: 55px;
  border: 2px solid rgba(56, 189, 248, 0.7);
  border-radius: 50%;
  pointer-events: none;
  filter: drop-shadow(0 0 10px rgba(56, 189, 248, 0.8));
  animation: updraftRingPulse 3.2s cubic-bezier(0.16, 1, 0.3, 1) infinite;
}

.ring-2 {
  animation-delay: 1.6s;
}

@keyframes updraftRingPulse {
  0% {
    transform: scale(0.4);
    opacity: 0.9;
  }
  60% {
    opacity: 0.35;
  }
  100% {
    transform: scale(1.65);
    opacity: 0;
  }
}

.wind-ribbons-svg {
  width: 500px;
  height: 520px;
  overflow: visible;
}

.is-android-jett .wind-ribbons-svg {
  width: 240px;
  height: 250px;
}

.is-android-jett .updraft-wind-ring {
  width: 150px;
  height: 32px;
}

.wind-stream {
  stroke-dasharray: 140 200;
  animation: windFlow 3.6s linear infinite;
}

.stream-1 {
  stroke-dasharray: 160 220;
  animation: windFlow 3.2s linear infinite;
}

.stream-2 {
  stroke-dasharray: 130 190;
  animation: windFlow 3.8s linear infinite reverse;
}

.stream-inner {
  stroke-dasharray: 100 150;
  animation: windFlow 2.6s linear infinite;
}

.stream-vert-1 {
  stroke-dasharray: 90 140;
  animation: windFlowVert 2.4s ease-in-out infinite;
}

.stream-vert-2 {
  stroke-dasharray: 100 160;
  animation: windFlowVert 2.7s ease-in-out infinite 0.6s;
}

.stream-vert-3 {
  stroke-dasharray: 80 120;
  animation: windFlowVert 2.2s ease-in-out infinite 1.1s;
}

@keyframes windFlow {
  from {
    stroke-dashoffset: 700;
  }
  to {
    stroke-dashoffset: 0;
  }
}

@keyframes windFlowVert {
  0% {
    stroke-dashoffset: 350;
    opacity: 0.15;
  }
  50% {
    opacity: 0.75;
  }
  100% {
    stroke-dashoffset: 0;
    opacity: 0.05;
  }
}

/* Floating Air Particles */
.air-particle {
  position: absolute;
  width: 3px;
  height: 14px;
  background: linear-gradient(to top, rgba(56, 189, 248, 0.8), rgba(255, 255, 255, 0.95));
  border-radius: 4px;
  filter: blur(0.5px);
  opacity: 0;
  animation: airParticleRise 3s ease-in-out infinite;
}

.p1 { left: 22%; bottom: 70px; animation-duration: 2.8s; animation-delay: 0.2s; }
.p2 { left: 36%; bottom: 50px; animation-duration: 3.4s; animation-delay: 1.1s; height: 18px; }
.p3 { left: 68%; bottom: 80px; animation-duration: 2.6s; animation-delay: 0.8s; }
.p4 { left: 78%; bottom: 60px; animation-duration: 3.1s; animation-delay: 1.7s; height: 12px; }
.p5 { left: 30%; bottom: 90px; animation-duration: 2.5s; animation-delay: 1.4s; }
.p6 { left: 64%; bottom: 40px; animation-duration: 3.6s; animation-delay: 0.5s; }
.p7 { left: 45%; bottom: 65px; animation-duration: 2.9s; animation-delay: 0.9s; height: 16px; }
.p8 { left: 55%; bottom: 55px; animation-duration: 3.3s; animation-delay: 1.9s; }

@keyframes airParticleRise {
  0% {
    transform: translateY(20px) scale(0.6);
    opacity: 0;
  }
  30% {
    opacity: 0.9;
  }
  80% {
    opacity: 0.5;
  }
  100% {
    transform: translateY(-200px) scale(1.15);
    opacity: 0;
  }
}

/* Local Divine Aura Glow in Stage Wrapper */
.gojo-stage-aura {
  width: 100%;
  height: 100%;
}

.divine-aura-glow {
  position: absolute;
  top: 36%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 360px;
  height: 360px;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(254, 240, 138, 0.42) 0%,
    rgba(250, 204, 21, 0.22) 42%,
    rgba(245, 158, 11, 0.06) 65%,
    transparent 80%
  );
  filter: blur(32px);
  pointer-events: none;
  animation: divineAuraBreathe 4.5s ease-in-out infinite alternate;
}

@keyframes divineAuraBreathe {
  0% {
    transform: translate(-50%, -50%) scale(0.92);
    opacity: 0.65;
  }
  100% {
    transform: translate(-50%, -50%) scale(1.15);
    opacity: 0.95;
  }
}

/* Realistic Screen-Wide Volumetric Sunlight (Additive Screen Blend) */
.gojo-realistic-sunlight {
  position: fixed;
  inset: 0;
  width: 100vw;
  height: 100vh;
  pointer-events: none;
  z-index: 10;
  overflow: hidden;
  mix-blend-mode: screen;
}

/* Blinding White-Hot Sun Core at the Top Center of Screen */
.sun-solar-core {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translate(-50%, -45%);
  width: 520px;
  height: 170px;
  max-width: 90vw;
  background: radial-gradient(
    ellipse at center bottom,
    #ffffff 0%,
    rgba(255, 255, 245, 0.98) 22%,
    rgba(254, 240, 138, 0.82) 48%,
    rgba(250, 204, 21, 0.42) 72%,
    transparent 100%
  );
  border-radius: 50%;
  filter: blur(14px);
  pointer-events: none;
  animation: solarCorePulse 5s ease-in-out infinite alternate;
}

@keyframes solarCorePulse {
  0% {
    opacity: 0.85;
    transform: translate(-50%, -45%) scale(0.96);
  }
  100% {
    opacity: 1;
    transform: translate(-50%, -45%) scale(1.06);
  }
}

/* Horizontal Anamorphic Lens Flare Streak (Cinematic Movie Glare) */
.sun-horizontal-streak {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translate(-50%, 0);
  width: 920px;
  max-width: 96vw;
  height: 3.5px;
  background: linear-gradient(
    90deg,
    transparent 0%,
    rgba(250, 204, 21, 0.18) 18%,
    rgba(255, 255, 255, 0.95) 48%,
    #ffffff 50%,
    rgba(255, 255, 255, 0.95) 52%,
    rgba(250, 204, 21, 0.18) 82%,
    transparent 100%
  );
  filter: blur(2px);
  pointer-events: none;
  opacity: 0.88;
}

/* Broad Golden Corona bleeding down the sky */
.sun-corona-halo {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translate(-50%, -35%);
  width: 1040px;
  height: 480px;
  max-width: 100vw;
  background: radial-gradient(
    ellipse at center top,
    rgba(254, 240, 138, 0.62) 0%,
    rgba(250, 204, 21, 0.36) 35%,
    rgba(245, 158, 11, 0.12) 65%,
    transparent 85%
  );
  border-radius: 50%;
  filter: blur(36px);
  pointer-events: none;
  animation: coronaBreathe 6s ease-in-out infinite alternate;
}

@keyframes coronaBreathe {
  0% {
    opacity: 0.72;
    transform: translate(-50%, -35%) scale(0.95);
  }
  100% {
    opacity: 1;
    transform: translate(-50%, -35%) scale(1.08);
  }
}

/* Mie Scattering Upper Atmosphere Glow */
.sun-mie-scattering {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 72vh;
  background: radial-gradient(
    ellipse at 50% 0%,
    rgba(254, 240, 138, 0.28) 0%,
    rgba(250, 204, 21, 0.14) 40%,
    rgba(245, 158, 11, 0.03) 72%,
    transparent 100%
  );
  pointer-events: none;
}

/* Full-Screen Volumetric God Rays SVG */
.volumetric-rays-svg {
  position: absolute;
  top: 0;
  left: 0;
  width: 100vw;
  height: 100vh;
  overflow: visible;
  pointer-events: none;
}

.ambient-cone {
  animation: ambientConeShimmer 6.5s ease-in-out infinite alternate;
}

@keyframes ambientConeShimmer {
  0% { opacity: 0.65; }
  100% { opacity: 0.95; }
}

.vol-ray {
  transform-origin: 50% 0%;
  animation: rayAtmosphereShimmer 6s ease-in-out infinite alternate;
}

.ray-center-main {
  animation-duration: 5.2s;
  animation-delay: 0s;
}

.ray-left-inner {
  animation-duration: 6.4s;
  animation-delay: 0.8s;
}

.ray-left-mid {
  animation-duration: 7.1s;
  animation-delay: 1.6s;
}

.ray-left-outer {
  animation-duration: 8.0s;
  animation-delay: 2.4s;
}

.ray-right-inner {
  animation-duration: 5.8s;
  animation-delay: 0.5s;
}

.ray-right-mid {
  animation-duration: 7.5s;
  animation-delay: 1.2s;
}

.ray-right-outer {
  animation-duration: 8.2s;
  animation-delay: 2.0s;
}

.ray-sub-1 {
  animation-duration: 6.0s;
  animation-delay: 1.0s;
}

.ray-sub-2 {
  animation-duration: 6.6s;
  animation-delay: 1.8s;
}

@keyframes rayAtmosphereShimmer {
  0% {
    opacity: 0.55;
    transform: rotate(-0.35deg) scaleY(0.98);
  }
  50% {
    opacity: 0.95;
  }
  100% {
    opacity: 0.68;
    transform: rotate(0.35deg) scaleY(1.02);
  }
}

/* Atmospheric Bokeh & Sunlight Dust Motes */
.sun-bokeh-mote {
  position: absolute;
  border-radius: 50%;
  background: radial-gradient(circle, #ffffff 10%, #fef08a 60%, rgba(250, 204, 21, 0.4) 100%);
  box-shadow: 0 0 8px rgba(254, 240, 138, 0.9), 0 0 16px rgba(245, 158, 11, 0.5);
  pointer-events: none;
  animation: bokehDrift infinite cubic-bezier(0.4, 0, 0.6, 1);
}

.b1 { width: 5px; height: 5px; left: 30%; top: 20%; animation-duration: 6.8s; animation-delay: 0.2s; }
.b2 { width: 8px; height: 8px; left: 46%; top: 14%; animation-duration: 8.2s; animation-delay: 1.1s; filter: blur(0.5px); }
.b3 { width: 4px; height: 4px; left: 60%; top: 26%; animation-duration: 6.0s; animation-delay: 0.6s; }
.b4 { width: 10px; height: 10px; left: 72%; top: 34%; animation-duration: 9.5s; animation-delay: 2.0s; filter: blur(1px); opacity: 0.7; }
.b5 { width: 6px; height: 6px; left: 36%; top: 45%; animation-duration: 7.4s; animation-delay: 1.4s; }
.b6 { width: 5px; height: 5px; left: 52%; top: 48%; animation-duration: 6.5s; animation-delay: 2.8s; }
.b7 { width: 7px; height: 7px; left: 22%; top: 32%; animation-duration: 8.0s; animation-delay: 1.8s; filter: blur(0.5px); }
.b8 { width: 4px; height: 4px; left: 65%; top: 40%; animation-duration: 6.2s; animation-delay: 0.4s; }
.b9 { width: 9px; height: 9px; left: 42%; top: 30%; animation-duration: 8.8s; animation-delay: 3.2s; filter: blur(0.8px); }
.b10 { width: 5px; height: 5px; left: 78%; top: 22%; animation-duration: 7.0s; animation-delay: 2.3s; }
.b11 { width: 3px; height: 3px; left: 56%; top: 38%; animation-duration: 5.5s; animation-delay: 0.9s; }
.b12 { width: 6px; height: 6px; left: 28%; top: 50%; animation-duration: 7.8s; animation-delay: 3.5s; }

@keyframes bokehDrift {
  0% {
    transform: translateY(-20px) translateX(0) scale(0.7);
    opacity: 0;
  }
  25% {
    opacity: 0.95;
    transform: translateY(0) translateX(12px) scale(1.1);
  }
  75% {
    opacity: 0.7;
    transform: translateY(50px) translateX(-10px) scale(0.9);
  }
  100% {
    transform: translateY(100px) translateX(15px) scale(0.5);
    opacity: 0;
  }
}

/* Demon Slayer Flame Breathing & Hinokami Kagura Rage Effects */
.slayer-fire-field {
  width: 100%;
  height: 100%;
}

.slayer-fire-aura-core {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 290px;
  height: 390px;
  transform: translate(-50%, -50%);
  background: radial-gradient(ellipse at center, rgba(255, 68, 0, 0.55) 0%, rgba(255, 140, 0, 0.3) 45%, rgba(255, 0, 0, 0.12) 70%, transparent 85%);
  border-radius: 50%;
  filter: blur(28px);
  animation: fireAuraPulse 2.4s ease-in-out infinite alternate;
  pointer-events: none;
  mix-blend-mode: screen;
}

@keyframes fireAuraPulse {
  0% {
    transform: translate(-50%, -50%) scale(0.92);
    opacity: 0.75;
  }
  100% {
    transform: translate(-50%, -50%) scale(1.14);
    opacity: 1;
  }
}

.slayer-fire-shockwave {
  position: absolute;
  top: 50%;
  margin-top: 140px;
  width: 280px;
  height: 60px;
  border: 2px solid rgba(255, 69, 0, 0.85);
  border-radius: 50%;
  pointer-events: none;
  filter: drop-shadow(0 0 12px rgba(255, 69, 0, 0.9));
  animation: fireShockwave 2.8s cubic-bezier(0.16, 1, 0.3, 1) infinite;
}

.wave-2 {
  animation-delay: 1.4s;
}

@keyframes fireShockwave {
  0% {
    transform: scale(0.4);
    opacity: 0.95;
    border-color: rgba(255, 230, 0, 0.95);
  }
  60% {
    opacity: 0.45;
    border-color: rgba(255, 69, 0, 0.7);
  }
  100% {
    transform: scale(1.75);
    opacity: 0;
  }
}

.flame-ribbons-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  overflow: visible;
}

.flame-stream {
  stroke-dasharray: 240 180;
  animation: flameStreamDash 2.4s linear infinite;
}

.stream-fire-1 {
  stroke-dasharray: 280 200;
  animation-duration: 2.2s;
}

.stream-fire-2 {
  stroke-dasharray: 260 190;
  animation-duration: 2.6s;
  animation-direction: reverse;
}

.stream-fire-inner {
  stroke-dasharray: 200 150;
  animation-duration: 1.8s;
}

.flame-pillar-1 {
  stroke-dasharray: 180 140;
  animation-duration: 1.6s;
}

.flame-pillar-2 {
  stroke-dasharray: 190 140;
  animation-duration: 1.9s;
}

.flame-pillar-3 {
  stroke-dasharray: 170 130;
  animation-duration: 1.7s;
}

@keyframes flameStreamDash {
  0% {
    stroke-dashoffset: 700;
    opacity: 0.2;
  }
  40% {
    opacity: 1;
  }
  80% {
    opacity: 0.9;
  }
  100% {
    stroke-dashoffset: 0;
    opacity: 0.2;
  }
}

.fire-spark {
  position: absolute;
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #fff3a8;
  box-shadow: 0 0 10px 2px #ff4500, 0 0 18px 4px #ff9900;
  pointer-events: none;
  animation: fireSparkFloat 3.0s ease-in-out infinite;
}

.fs1 { left: 42%; top: 78%; animation-delay: 0.1s; }
.fs2 { left: 56%; top: 82%; animation-delay: 0.7s; }
.fs3 { left: 35%; top: 70%; animation-delay: 1.3s; }
.fs4 { left: 63%; top: 72%; animation-delay: 0.4s; }
.fs5 { left: 48%; top: 60%; animation-delay: 1.9s; }
.fs6 { left: 38%; top: 52%; animation-delay: 1.1s; }
.fs7 { left: 58%; top: 48%; animation-delay: 2.2s; }
.fs8 { left: 45%; top: 40%; animation-delay: 0.8s; }
.fs9 { left: 52%; top: 32%; animation-delay: 1.6s; }
.fs10 { left: 40%; top: 25%; animation-delay: 2.5s; }

@keyframes fireSparkFloat {
  0% {
    transform: translateY(0) translateX(0) scale(0.6);
    opacity: 0;
  }
  20% {
    opacity: 1;
    transform: translateY(-25px) translateX(-8px) scale(1.1);
  }
  60% {
    opacity: 0.85;
    transform: translateY(-75px) translateX(12px) scale(0.9);
  }
  100% {
    transform: translateY(-130px) translateX(-15px) scale(0.3);
    opacity: 0;
  }
}

/* Fullscreen Ambient Heat & Flame Vignette */
.slayer-screen-fire {
  z-index: 1;
}

.slayer-ambient-heat {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 65%, transparent 40%, rgba(255, 30, 0, 0.08) 75%, rgba(180, 10, 0, 0.18) 100%);
  pointer-events: none;
  mix-blend-mode: screen;
}

.slayer-bottom-inferno {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 220px;
  background: linear-gradient(to top, rgba(255, 68, 0, 0.14) 0%, rgba(255, 30, 0, 0.05) 50%, transparent 100%);
  pointer-events: none;
  mix-blend-mode: screen;
}

.screen-fire-mote {
  position: absolute;
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #ffe066;
  box-shadow: 0 0 10px 2px #ff3b00;
  pointer-events: none;
  animation: screenEmberRise 6s linear infinite;
}

.fm1 { left: 15%; bottom: -10px; animation-delay: 0.2s; animation-duration: 5.5s; }
.fm2 { left: 28%; bottom: -10px; animation-delay: 1.8s; animation-duration: 6.2s; }
.fm3 { left: 45%; bottom: -10px; animation-delay: 0.9s; animation-duration: 5.8s; }
.fm4 { left: 62%; bottom: -10px; animation-delay: 2.7s; animation-duration: 6.5s; }
.fm5 { left: 78%; bottom: -10px; animation-delay: 1.2s; animation-duration: 5.2s; }
.fm6 { left: 88%; bottom: -10px; animation-delay: 3.4s; animation-duration: 6.0s; }
.fm7 { left: 36%; bottom: -10px; animation-delay: 4.1s; animation-duration: 5.6s; }
.fm8 { left: 52%; bottom: -10px; animation-delay: 2.1s; animation-duration: 6.8s; }

@keyframes screenEmberRise {
  0% {
    transform: translateY(0) translateX(0) scale(0.5);
    opacity: 0;
  }
  15% {
    opacity: 0.9;
  }
  80% {
    opacity: 0.7;
    transform: translateY(-70vh) translateX(30px) scale(1.0);
  }
  100% {
    transform: translateY(-105vh) translateX(-20px) scale(0.2);
    opacity: 0;
  }
}

/* Frost Sovereign Glacial Halo & Nova Rings */
.frost-stage-aura,
.ender-stage-aura {
  width: 100%;
  height: 100%;
}

.frost-aura-core {
  position: absolute;
  top: 47%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 390px;
  height: 390px;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(224, 242, 254, 0.36) 0%,
    rgba(56, 189, 248, 0.24) 40%,
    rgba(14, 165, 233, 0.1) 62%,
    rgba(12, 74, 110, 0.08) 76%,
    transparent 86%
  );
  filter: blur(32px);
  animation: frostAuraBreathe 3.6s ease-in-out infinite alternate;
}

.frost-sigil-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  overflow: visible;
}

.frost-rune-outer {
  transform-origin: 260px 245px;
  animation: enderRuneSpin 40s linear infinite;
}

.frost-rune-inner {
  transform-origin: 260px 245px;
  animation: enderRuneSpin 26s linear infinite reverse;
}

.frost-tendril {
  stroke-dasharray: 220 180;
  animation: flameStreamDash 3.6s linear infinite;
}

.frost-spark {
  position: absolute;
  width: 5px;
  height: 5px;
  transform: rotate(45deg);
  border-radius: 1px;
  background: #ffffff;
  box-shadow: 0 0 10px 2px #38bdf8, 0 0 18px 3px #bae6fd;
  pointer-events: none;
  animation: frostSparkDrift 3.8s ease-in-out infinite;
}

.frs1 { left: 32%; top: 76%; animation-delay: 0.2s; }
.frs2 { left: 64%; top: 78%; animation-delay: 0.9s; }
.frs3 { left: 26%; top: 62%; animation-delay: 1.6s; }
.frs4 { left: 72%; top: 64%; animation-delay: 0.5s; }
.frs5 { left: 40%; top: 54%; animation-delay: 2.2s; }
.frs6 { left: 58%; top: 48%; animation-delay: 1.3s; }
.frs7 { left: 30%; top: 40%; animation-delay: 2.6s; }
.frs8 { left: 68%; top: 36%; animation-delay: 1.0s; }
.frs9 { left: 46%; top: 28%; animation-delay: 1.8s; }
.frs10 { left: 54%; top: 22%; animation-delay: 3.0s; }

@keyframes frostSparkDrift {
  0% {
    transform: translateY(-10px) rotate(45deg) scale(0.5);
    opacity: 0;
  }
  25% {
    opacity: 0.95;
    transform: translateY(16px) rotate(90deg) scale(1.1);
  }
  70% {
    opacity: 0.75;
    transform: translateY(68px) translateX(-8px) rotate(135deg) scale(0.85);
  }
  100% {
    transform: translateY(112px) translateX(6px) rotate(180deg) scale(0.2);
    opacity: 0;
  }
}

.frost-screen-aura {
  z-index: 1;
  mix-blend-mode: screen;
}

.frost-ambient-vignette {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 48%, transparent 38%, rgba(14, 165, 233, 0.1) 74%, rgba(3, 105, 161, 0.2) 100%);
}

.frost-top-aurora {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 36vh;
  background: radial-gradient(ellipse at 50% 0%, rgba(125, 211, 252, 0.18) 0%, rgba(224, 242, 254, 0.08) 45%, transparent 100%);
}

.frost-bottom-mist {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 220px;
  background: linear-gradient(to top, rgba(56, 189, 248, 0.15) 0%, rgba(186, 230, 253, 0.05) 55%, transparent 100%);
}

.screen-frost-mote {
  position: absolute;
  width: 4px;
  height: 4px;
  border-radius: 1px;
  transform: rotate(45deg);
  background: #e0f2fe;
  box-shadow: 0 0 10px 2px #38bdf8, 0 0 16px 2px #ffffff;
  animation: screenFrostFall 7.2s linear infinite;
}

.frm1 { left: 10%; top: -10px; animation-delay: 0.2s; animation-duration: 6.8s; }
.frm2 { left: 22%; top: -10px; animation-delay: 1.9s; animation-duration: 7.4s; }
.frm3 { left: 34%; top: -10px; animation-delay: 0.7s; animation-duration: 6.2s; }
.frm4 { left: 48%; top: -10px; animation-delay: 3.1s; animation-duration: 7.6s; }
.frm5 { left: 60%; top: -10px; animation-delay: 1.3s; animation-duration: 6.5s; }
.frm6 { left: 74%; top: -10px; animation-delay: 2.6s; animation-duration: 7.1s; }
.frm7 { left: 86%; top: -10px; animation-delay: 0.9s; animation-duration: 6.0s; }
.frm8 { left: 93%; top: -10px; animation-delay: 3.8s; animation-duration: 7.3s; }
.frm9 { left: 16%; top: -10px; animation-delay: 4.4s; animation-duration: 6.9s; }
.frm10 { left: 80%; top: -10px; animation-delay: 2.1s; animation-duration: 6.4s; }

@keyframes screenFrostFall {
  0% {
    transform: translateY(0) translateX(0) rotate(45deg) scale(0.5);
    opacity: 0;
  }
  15% {
    opacity: 0.88;
  }
  80% {
    opacity: 0.65;
    transform: translateY(72vh) translateX(24px) rotate(225deg) scale(1.0);
  }
  100% {
    transform: translateY(105vh) translateX(-16px) rotate(315deg) scale(0.2);
    opacity: 0;
  }
}

@keyframes frostAuraBreathe {
  0% {
    transform: translate(-50%, -50%) scale(0.92);
    opacity: 0.65;
  }
  100% {
    transform: translate(-50%, -50%) scale(1.12);
    opacity: 0.95;
  }
}

.frost-nova-ring {
  position: absolute;
  top: 50%;
  margin-top: 138px;
  width: 270px;
  height: 58px;
  border: 1.8px solid rgba(125, 211, 252, 0.78);
  border-radius: 50%;
  filter: drop-shadow(0 0 10px rgba(56, 189, 248, 0.8));
  animation: updraftRingPulse 3.1s cubic-bezier(0.16, 1, 0.3, 1) infinite;
}

/* Ender Void Astral Rift & Arcane Portal Sigil */
.ender-aura-core {
  position: absolute;
  top: 47%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 390px;
  height: 390px;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    rgba(232, 121, 249, 0.34) 0%,
    rgba(168, 85, 247, 0.24) 38%,
    rgba(103, 232, 249, 0.1) 58%,
    rgba(59, 7, 100, 0.08) 74%,
    transparent 86%
  );
  filter: blur(32px);
  animation: frostAuraBreathe 3.2s ease-in-out infinite alternate;
}

.ender-sigil-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  overflow: visible;
}

.ender-rune-outer {
  transform-origin: 260px 245px;
  animation: enderRuneSpin 36s linear infinite;
}

.ender-rune-inner {
  transform-origin: 260px 245px;
  animation: enderRuneSpin 24s linear infinite reverse;
}

@keyframes enderRuneSpin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}

.ender-tendril {
  stroke-dasharray: 220 180;
  animation: flameStreamDash 3.4s linear infinite;
}

.tendril-2 {
  stroke-dasharray: 200 170;
  animation-duration: 3.9s;
  animation-direction: reverse;
}

.ender-spark {
  position: absolute;
  width: 4.5px;
  height: 4.5px;
  border-radius: 1.2px;
  background: #f5d0fe;
  box-shadow: 0 0 10px 2px #c084fc, 0 0 18px 3px #67e8f9;
  pointer-events: none;
  animation: enderSparkDrift 3.6s ease-in-out infinite;
}

.es1 { left: 34%; top: 76%; animation-delay: 0.1s; }
.es2 { left: 62%; top: 80%; animation-delay: 0.8s; }
.es3 { left: 26%; top: 64%; animation-delay: 1.5s; }
.es4 { left: 72%; top: 66%; animation-delay: 0.5s; }
.es5 { left: 42%; top: 56%; animation-delay: 2.1s; }
.es6 { left: 56%; top: 50%; animation-delay: 1.2s; }
.es7 { left: 30%; top: 42%; animation-delay: 2.5s; }
.es8 { left: 68%; top: 38%; animation-delay: 0.9s; }
.es9 { left: 46%; top: 32%; animation-delay: 1.8s; }
.es10 { left: 54%; top: 24%; animation-delay: 2.9s; }

@keyframes enderSparkDrift {
  0% {
    transform: translateY(8px) rotate(0deg) scale(0.5);
    opacity: 0;
  }
  25% {
    opacity: 0.95;
    transform: translateY(-22px) rotate(45deg) scale(1.1);
  }
  70% {
    opacity: 0.75;
    transform: translateY(-76px) translateX(10px) rotate(135deg) scale(0.85);
  }
  100% {
    transform: translateY(-126px) translateX(-8px) rotate(180deg) scale(0.2);
    opacity: 0;
  }
}

.ender-rift-ring {
  position: absolute;
  top: 50%;
  margin-top: 138px;
  width: 285px;
  height: 62px;
  border: 1.8px solid rgba(192, 132, 252, 0.82);
  border-radius: 50%;
  filter: drop-shadow(0 0 12px rgba(192, 132, 252, 0.85));
  animation: updraftRingPulse 2.9s cubic-bezier(0.16, 1, 0.3, 1) infinite;
}

.frost-nova-ring.ring-2,
.ender-rift-ring.ring-2 {
  animation-delay: 1.45s;
}

/* Fullscreen Ender Void Atmospheric Nebula & Motes */
.ender-screen-void {
  z-index: 1;
  mix-blend-mode: screen;
}

.ender-ambient-vignette {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 48%, transparent 38%, rgba(126, 34, 206, 0.1) 74%, rgba(59, 7, 100, 0.22) 100%);
}

.ender-top-nebula {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 36vh;
  background: radial-gradient(ellipse at 50% 0%, rgba(192, 132, 252, 0.16) 0%, rgba(103, 232, 249, 0.06) 45%, transparent 100%);
}

.ender-bottom-rift {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  height: 220px;
  background: linear-gradient(to top, rgba(147, 51, 234, 0.16) 0%, rgba(192, 132, 252, 0.05) 55%, transparent 100%);
}

.screen-ender-mote {
  position: absolute;
  width: 4px;
  height: 4px;
  border-radius: 1px;
  background: #e879f9;
  box-shadow: 0 0 10px 2px #a855f7, 0 0 16px 2px #67e8f9;
  animation: screenEmberRise 6.8s linear infinite;
}

.em1 { left: 10%; bottom: -10px; animation-delay: 0.2s; animation-duration: 6.4s; }
.em2 { left: 22%; bottom: -10px; animation-delay: 1.9s; animation-duration: 7.1s; }
.em3 { left: 34%; bottom: -10px; animation-delay: 0.7s; animation-duration: 5.9s; }
.em4 { left: 48%; bottom: -10px; animation-delay: 3.1s; animation-duration: 7.4s; }
.em5 { left: 60%; bottom: -10px; animation-delay: 1.3s; animation-duration: 6.2s; }
.em6 { left: 74%; bottom: -10px; animation-delay: 2.6s; animation-duration: 6.9s; }
.em7 { left: 86%; bottom: -10px; animation-delay: 0.9s; animation-duration: 5.7s; }
.em8 { left: 93%; bottom: -10px; animation-delay: 3.8s; animation-duration: 7.0s; }
.em9 { left: 16%; bottom: -10px; animation-delay: 4.4s; animation-duration: 6.6s; }
.em10 { left: 80%; bottom: -10px; animation-delay: 2.1s; animation-duration: 6.1s; }

.stance-switch-burst {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 240px;
  height: 240px;
  border-radius: 50%;
  border: 2px solid var(--stance-accent, #38bdf8);
  box-shadow: 0 0 28px var(--stance-accent, #38bdf8), inset 0 0 18px var(--stance-accent, #38bdf8);
  transform: translate3d(-50%, -50%, 0) scale(0.45);
  z-index: 12;
  animation: stanceBurstExpand 560ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

@keyframes stanceBurstExpand {
  0% {
    opacity: 0.95;
    transform: translate3d(-50%, -50%, 0) scale(0.45);
  }
  100% {
    opacity: 0;
    transform: translate3d(-50%, -50%, 0) scale(1.65);
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-character-stage-wrapper,
  .character-canvas,
  .updraft-wind-ring,
  .wind-stream,
  .air-particle,
  .divine-aura-glow,
  .sun-solar-core,
  .slayer-fire-aura-core,
  .slayer-fire-shockwave,
  .flame-stream,
  .fire-spark,
  .screen-fire-mote,
  .frost-aura-core,
  .frost-nova-ring,
  .frost-rune-outer,
  .frost-rune-inner,
  .frost-tendril,
  .frost-spark,
  .screen-frost-mote,
  .ender-aura-core,
  .ender-rift-ring,
  .ender-rune-outer,
  .ender-rune-inner,
  .ender-tendril,
  .ender-spark,
  .screen-ender-mote {
    animation: none !important;
    transition: none !important;
  }
}
</style>

<style>
html[data-motion-tier='lite'] .character-canvas,
html[data-motion-tier='lite'] .updraft-wind-ring,
html[data-motion-tier='lite'] .divine-aura-glow,
html[data-motion-tier='lite'] .sun-solar-core,
html[data-motion-tier='lite'] .slayer-fire-aura-core,
html[data-motion-tier='lite'] .slayer-fire-shockwave,
html[data-motion-tier='lite'] .frost-aura-core,
html[data-motion-tier='lite'] .ender-aura-core,
html[data-motion-tier='lite'] .ender-rift-ring {
  filter: none !important;
}

html[data-motion-tier='lite'] .screen-fire-mote,
html[data-motion-tier='lite'] .screen-frost-mote,
html[data-motion-tier='lite'] .screen-ender-mote,
html[data-motion-tier='lite'] .air-particle,
html[data-motion-tier='lite'] .fire-spark,
html[data-motion-tier='lite'] .frost-spark,
html[data-motion-tier='lite'] .ender-spark,
html[data-motion-tier='lite'] .bokeh-orb {
  display: none !important;
}

html[data-render-paused='true'] .updraft-wind-ring,
html[data-render-paused='true'] .wind-stream,
html[data-render-paused='true'] .air-particle,
html[data-render-paused='true'] .divine-aura-glow,
html[data-render-paused='true'] .sun-solar-core,
html[data-render-paused='true'] .slayer-fire-aura-core,
html[data-render-paused='true'] .slayer-fire-shockwave,
html[data-render-paused='true'] .flame-stream,
html[data-render-paused='true'] .fire-spark,
html[data-render-paused='true'] .screen-fire-mote,
html[data-render-paused='true'] .frost-aura-core,
html[data-render-paused='true'] .frost-nova-ring,
html[data-render-paused='true'] .frost-rune-outer,
html[data-render-paused='true'] .frost-rune-inner,
html[data-render-paused='true'] .frost-tendril,
html[data-render-paused='true'] .frost-spark,
html[data-render-paused='true'] .screen-frost-mote,
html[data-render-paused='true'] .ender-aura-core,
html[data-render-paused='true'] .ender-rift-ring,
html[data-render-paused='true'] .ender-rune-outer,
html[data-render-paused='true'] .ender-rune-inner,
html[data-render-paused='true'] .ender-tendril,
html[data-render-paused='true'] .ender-spark,
html[data-render-paused='true'] .screen-ender-mote {
  animation-play-state: paused !important;
}
</style>
