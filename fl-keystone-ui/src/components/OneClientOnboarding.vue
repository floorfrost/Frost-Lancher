<template>
  <div
    data-testid="oneclient-onboarding"
    class="oc-onboarding fixed inset-0 z-[1500] flex flex-col bg-[var(--oc-page)] text-[var(--oc-text)] select-none overflow-hidden"
  >
    <!-- Top Onboarding Navbar (fades in smoothly during the final 30% of Welcome) -->
    <header
      class="oc-onboarding__navbar moveable flex w-full shrink-0 items-center justify-between px-4 md:px-6 transition-opacity duration-200"
      :class="isShortViewport ? 'h-11' : 'h-[56px]'"
      :style="{ opacity: chromeOpacity }"
    >
      <div class="flex items-center gap-3 min-w-0">
        <div v-if="shouldShiftBackControl" class="w-[64px] shrink-0" aria-hidden="true" />
        <img
          :src="resolvedIsDark ? frostLogoDark : frostLogoLight"
          alt="Frost Launcher"
          class="h-8 w-auto object-contain select-none"
        >
      </div>

      <div class="non-moveable flex items-center gap-2">
        <span
          v-if="currentStep.id !== 'welcome'"
          class="hidden sm:inline-flex items-center rounded-full bg-[var(--oc-ghost)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--oc-text-secondary)]"
        >
          {{ stepIndex + 1 }} / {{ steps.length }}
        </span>
        <div v-if="!hideWindowControl" class="flex items-center gap-1">
          <button
            type="button"
            class="oc-onb-winbtn text-[var(--oc-text-secondary)]"
            aria-label="Minimize"
            @click="minimize"
          >
            <v-icon size="16">remove</v-icon>
          </button>
          <button
            type="button"
            class="oc-onb-winbtn text-[var(--oc-text-secondary)]"
            aria-label="Maximize"
            @click="maximize"
          >
            <v-icon size="15">crop_square</v-icon>
          </button>
          <button
            type="button"
            class="oc-onb-winbtn oc-onb-winbtn--close text-[var(--oc-text-secondary)]"
            aria-label="Close"
            @click="close"
          >
            <v-icon size="16">close</v-icon>
          </button>
        </div>
      </div>
    </header>

    <!-- 3px OneClient Progress Bar -->
    <div
      class="h-[3px] w-full shrink-0 bg-[var(--oc-ghost-hover)] transition-opacity duration-200"
      :style="{ opacity: chromeOpacity }"
      aria-hidden="true"
    >
      <div
        class="h-full bg-[var(--oc-brand)] transition-[width] duration-300 ease-out"
        :style="{ width: `${progressPercent}%` }"
      />
    </div>

    <!-- Step Viewport -->
    <div class="relative flex flex-1 min-h-0 flex-col overflow-hidden">
      <transition :name="slideTransitionName" mode="out-in">
        <!-- STEP 0: OneClient Write-On Welcome Sequence -->
        <section
          v-if="currentStep.id === 'welcome'"
          key="welcome"
          data-testid="onboarding-step-welcome"
          class="flex flex-1 min-h-0 flex-col items-center justify-center px-6 py-8 text-center"
        >
          <div class="flex max-w-[680px] flex-col items-center gap-4">
            <h1
              class="m-0 text-3xl sm:text-5xl font-bold tracking-tight text-[var(--oc-text)] will-change-[mask-image]"
              :style="welcomeTitleMaskStyle"
            >
              Welcome to Frost Launcher
            </h1>

            <p
              class="m-0 text-base sm:text-lg text-[var(--oc-text-secondary)] will-change-transform"
              :style="welcomeSubtitleStyle"
            >
              Let's get you set up. It only takes a minute.
            </p>

            <div
              v-if="!isBootstrap && preservedInstanceCount > 0"
              class="mt-1 inline-flex items-center gap-2 rounded-full border border-[var(--oc-border)] bg-[var(--oc-page-elevated)] px-3.5 py-1.5 text-xs font-medium text-[var(--oc-text-secondary)]"
              :style="welcomeSubtitleStyle"
            >
              <v-icon size="15" color="primary">inventory_2</v-icon>
              <span>
                Update ready · {{ preservedInstanceCount }} existing instance{{ preservedInstanceCount === 1 ? '' : 's' }} preserved
              </span>
            </div>

            <div class="mt-4 flex items-center gap-3" :style="welcomeSubtitleStyle">
              <button
                type="button"
                data-testid="onboarding-next"
                class="oc-btn-primary inline-flex h-11 items-center gap-2 px-6 text-[15px] font-semibold cursor-pointer"
                @click="goNext"
              >
                <span>Next</span>
                <v-icon size="18" color="white">arrow_forward</v-icon>
              </button>
            </div>
          </div>
        </section>

        <!-- STEPS 1..N: Split Desktop Layout / Compact Single Column -->
        <section
          v-else
          :key="currentStep.id"
          :data-testid="`onboarding-step-${currentStep.id}`"
          class="flex flex-1 min-h-0 flex-row overflow-hidden"
        >
          <!-- Left Illustration Column (>=1100px desktop) -->
          <div
            v-if="!isCompact"
            class="relative flex flex-1 min-w-0 items-center justify-center overflow-hidden p-10 xl:p-12"
          >
            <OneClientParallaxGrid
              v-if="currentStep.id === 'appearance'"
              :enabled="parallaxBackground"
              class="z-0"
            />
            <img
              :src="currentIllustration"
              :alt="currentStep.title"
              class="relative z-10 max-h-[320px] max-w-[340px] w-full object-contain drop-shadow-xl select-none"
            >
          </div>

          <!-- Right / Main Content Column -->
          <div
            class="flex flex-1 min-w-0 flex-col overflow-hidden px-5 sm:px-8 md:px-10"
            :class="[isCompact ? 'mx-auto max-w-[640px]' : '', isShortViewport ? 'py-2.5' : 'py-4 md:py-6']"
          >
            <div
              class="flex-1 min-h-0 overflow-y-auto pr-1 flex flex-col"
              :class="isShortViewport ? 'justify-start py-0.5' : 'justify-center py-2'"
            >
              <div
                class="w-full max-w-[540px] mx-auto flex flex-col"
                :class="isShortViewport ? 'gap-3' : 'gap-5'"
              >
                <!-- Step Header -->
                <div class="flex flex-col gap-1.5">
                  <h2 class="m-0 text-2xl sm:text-[28px] font-bold leading-tight text-[var(--oc-text)]">
                    {{ currentStep.title }}
                  </h2>
                  <p class="m-0 text-[13px] sm:text-sm text-[var(--oc-text-secondary)]">
                    {{ currentStep.description }}
                  </p>
                </div>

                <!-- STEP: LOCATION (Bootstrap only) -->
                <div v-if="currentStep.id === 'location'" class="flex flex-col gap-2.5">
                  <button
                    type="button"
                    data-testid="onboarding-location-default"
                    class="oc-choice-row"
                    :class="{ 'is-selected': selectedDataPath === defaultPath }"
                    @click="selectedDataPath = defaultPath"
                  >
                    <span class="oc-choice-icon">
                      <v-icon size="18">computer</v-icon>
                    </span>
                    <div class="flex-1 min-w-0 text-left">
                      <div class="text-sm font-semibold text-[var(--oc-text)]">This PC (Recommended)</div>
                      <div class="text-xs text-[var(--oc-text-secondary)] truncate">{{ defaultPath || 'Loading default path...' }}</div>
                    </div>
                    <span class="oc-choice-radio" :class="{ 'is-selected': selectedDataPath === defaultPath }">
                      <span v-if="selectedDataPath === defaultPath" class="oc-choice-radio__dot" />
                    </span>
                  </button>

                  <div class="oc-choice-row flex-wrap" :class="{ 'is-selected': selectedDataPath !== defaultPath }">
                    <span class="oc-choice-icon">
                      <v-icon size="18">folder</v-icon>
                    </span>
                    <div class="flex-1 min-w-0 text-left">
                      <div class="text-sm font-semibold text-[var(--oc-text)]">Custom location</div>
                      <div class="text-xs text-[var(--oc-text-secondary)] truncate">
                        {{ selectedDataPath || 'Choose another drive or directory' }}
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid="onboarding-location-browse"
                      class="oc-btn-secondary px-3 py-1.5 text-xs font-medium cursor-pointer shrink-0"
                      @click="browseDataRoot"
                    >
                      {{ t('shared.browse') }}
                    </button>
                  </div>

                  <div v-if="drives.length > 0" class="flex flex-wrap gap-1.5 pt-1">
                    <button
                      v-for="d in drives"
                      :key="d.mounted"
                      type="button"
                      class="oc-chip-btn"
                      :class="{ 'is-active': selectedDataPath === d.selectedPath }"
                      @click="selectedDataPath = d.selectedPath"
                    >
                      <v-icon size="14">storage</v-icon>
                      <span>{{ d.mounted }}</span>
                    </button>
                  </div>

                  <div
                    v-if="pathError"
                    class="rounded-xl border px-3.5 py-2.5 text-xs"
                    :class="pathError === 'exists'
                      ? 'border-amber-400/40 bg-amber-500/10 text-amber-300'
                      : 'border-rose-500/40 bg-rose-500/10 text-rose-300'"
                  >
                    {{ pathErrorText }}
                  </div>
                </div>

                <!-- STEP: LANGUAGE -->
                <div v-else-if="currentStep.id === 'language'" class="flex flex-col gap-1.5 max-h-[250px] sm:max-h-[310px] overflow-y-auto pr-1">
                  <button
                    v-for="item in languageOptions"
                    :key="item.locale"
                    type="button"
                    :data-testid="`onboarding-lang-${item.locale}`"
                    class="oc-choice-row py-2.5"
                    :class="{ 'is-selected': activeLocale === item.locale }"
                    @click="selectLocale(item.locale)"
                  >
                    <div class="flex-1 min-w-0 text-left">
                      <div class="text-[14px] font-semibold text-[var(--oc-text)]">{{ item.name }}</div>
                      <div class="text-[11px] text-[var(--oc-text-secondary)]">{{ item.locale }}</div>
                    </div>
                    <v-icon v-if="activeLocale === item.locale" size="18" color="primary">check</v-icon>
                  </button>
                </div>

                <!-- STEP: ACCOUNT -->
                <div v-else-if="currentStep.id === 'account'" class="flex flex-col gap-3">
                  <div class="oc-summary-card flex items-center gap-3.5 p-3.5">
                    <div class="shrink-0">
                      <PlayerAvatar
                        v-if="activeMcName"
                        class="overflow-hidden rounded-full block"
                        :src="gameProfile?.textures?.SKIN?.url"
                        :dimension="44"
                      />
                      <div
                        v-else
                        class="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--oc-ghost-hover)] text-[var(--oc-text-secondary)]"
                      >
                        <v-icon size="22">person_outline</v-icon>
                      </div>
                    </div>

                    <div class="flex-1 min-w-0">
                      <div class="text-sm font-semibold text-[var(--oc-text)] truncate">
                        {{ activeMcName || 'No Minecraft profile selected yet' }}
                      </div>
                      <div class="text-xs text-[var(--oc-text-secondary)] truncate">
                        <template v-if="activeMcName">
                          {{ isMicrosoftAccount ? 'Microsoft account active' : 'Offline / Frost profile active' }}
                        </template>
                        <template v-else>
                          Add a Microsoft or Offline account now, or later from the top bar.
                        </template>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid="onboarding-account-add"
                      class="oc-btn-secondary shrink-0 px-3 py-1.5 text-xs font-medium cursor-pointer"
                      @click="openAddAccount"
                    >
                      {{ activeMcName ? 'Switch' : 'Add Account' }}
                    </button>
                  </div>

                  <div
                    v-if="frostUser"
                    class="oc-summary-card flex items-center gap-3 px-3.5 py-2.5 text-xs text-[var(--oc-text-secondary)]"
                  >
                    <v-icon size="16" color="success">verified_user</v-icon>
                    <span class="truncate">Frost account signed in as <strong class="text-[var(--oc-text)]">{{ frostUser.displayName || frostUser.email }}</strong></span>
                  </div>

                  <div
                    v-if="!isBootstrap && preservedInstanceCount > 0"
                    class="oc-summary-card flex items-center gap-3 px-3.5 py-2.5 text-xs text-[var(--oc-text-secondary)]"
                  >
                    <v-icon size="16" color="primary">deployed_code</v-icon>
                    <span>
                      Your <strong class="text-[var(--oc-text)]">{{ preservedInstanceCount }}</strong> existing instance{{ preservedInstanceCount === 1 ? '' : 's' }} and saved worlds are untouched.
                    </span>
                  </div>
                </div>

                <!-- STEP: APPEARANCE & MOTION -->
                <div v-else-if="currentStep.id === 'appearance'" class="flex flex-col gap-3.5">
                  <!-- Theme Mode Segmented Control -->
                  <div class="flex flex-col gap-1.5">
                    <span class="text-xs font-medium text-[var(--oc-text-secondary)]">Theme</span>
                    <div class="oc-onb-seg" role="radiogroup" aria-label="Theme mode">
                      <button
                        v-for="opt in modeOptions"
                        :key="opt.value"
                        type="button"
                        role="radio"
                        :aria-checked="mode === opt.value"
                        :data-testid="`onboarding-mode-${opt.value}`"
                        class="oc-onb-seg__btn"
                        :class="{ 'is-active': mode === opt.value }"
                        @click="mode = opt.value"
                      >
                        {{ opt.label }}
                      </button>
                    </div>
                  </div>

                  <!-- Style Cards -->
                  <div class="flex flex-col gap-1.5">
                    <span class="text-xs font-medium text-[var(--oc-text-secondary)]">Style</span>
                    <div class="grid grid-cols-2 gap-2.5">
                      <button
                        v-for="fam in displayedFamilies"
                        :key="fam.id"
                        type="button"
                        :data-testid="`onboarding-style-${fam.id}`"
                        class="oc-style-option text-left cursor-pointer"
                        :class="{ 'is-selected': familyId === fam.id }"
                        @click="selectFamily(fam.id)"
                      >
                        <div class="flex items-center justify-between gap-2">
                          <span class="text-[13px] font-semibold text-[var(--oc-text)] truncate">
                            {{ fam.familyName }}
                          </span>
                          <span class="flex items-center gap-1 shrink-0">
                            <span
                              class="h-3 w-3 rounded-full border border-white/20"
                              :style="{ backgroundColor: previewVariantFor(fam).colors.page }"
                            />
                            <span
                              class="h-3 w-3 rounded-full border border-white/20"
                              :style="{ backgroundColor: previewVariantFor(fam).colors.accent }"
                            />
                          </span>
                        </div>
                        <div class="mt-0.5 text-[11px] text-[var(--oc-text-secondary)] truncate">
                          {{ fam.id === 'minecraft' ? 'Pixel fonts & crisp corners' : 'Frosted glass & smooth corners' }}
                        </div>
                      </button>
                    </div>
                  </div>

                  <!-- Animations & Parallax Toggles -->
                  <div class="flex flex-col gap-2">
                    <div class="oc-toggle-row">
                      <div class="min-w-0 flex-1">
                        <div class="text-[13px] font-medium text-[var(--oc-text)]">Animations</div>
                        <div class="text-[11px] text-[var(--oc-text-secondary)]">Smooth page transitions & launcher motion</div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        :aria-checked="animationsEnabled"
                        data-testid="onboarding-animations-toggle"
                        class="oc-switch-pill"
                        @click="animationsEnabled = !animationsEnabled"
                      >
                        <span class="text-[11px] text-[var(--oc-text-secondary)]">{{ animationsEnabled ? 'On' : 'Off' }}</span>
                        <span class="oc-switch-track" :class="{ 'is-on': animationsEnabled }">
                          <span class="oc-switch-thumb" />
                        </span>
                      </button>
                    </div>

                    <div class="oc-toggle-row">
                      <div class="min-w-0 flex-1">
                        <div class="text-[13px] font-medium text-[var(--oc-text)]">Parallax background</div>
                        <div class="text-[11px] text-[var(--oc-text-secondary)]">Subtle dot lattice & artwork drift with cursor</div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        :aria-checked="parallaxBackground"
                        data-testid="onboarding-parallax-toggle"
                        class="oc-switch-pill"
                        @click="parallaxBackground = !parallaxBackground"
                      >
                        <span class="text-[11px] text-[var(--oc-text-secondary)]">{{ parallaxBackground ? 'On' : 'Off' }}</span>
                        <span class="oc-switch-track" :class="{ 'is-on': parallaxBackground }">
                          <span class="oc-switch-thumb" />
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                <!-- STEP: SUMMARY ("You're all set") -->
                <div v-else-if="currentStep.id === 'summary'" class="flex flex-col gap-2.5">
                  <div class="oc-summary-card flex flex-col gap-1.5 p-3.5">
                    <div class="flex items-center justify-between text-xs">
                      <span class="text-[var(--oc-text-secondary)]">Language</span>
                      <span class="font-medium text-[var(--oc-text)]">{{ activeLanguageName }}</span>
                    </div>
                    <div class="flex items-center justify-between text-xs">
                      <span class="text-[var(--oc-text-secondary)]">Minecraft Profile</span>
                      <span class="font-medium text-[var(--oc-text)]">{{ activeMcName || 'Guest (sign in later)' }}</span>
                    </div>
                  </div>

                  <div class="oc-summary-card flex flex-col gap-1.5 p-3.5">
                    <template v-if="isBootstrap">
                      <div class="flex items-center justify-between gap-3 text-xs">
                        <span class="text-[var(--oc-text-secondary)] shrink-0">Storage Folder</span>
                        <span class="font-mono text-[11px] text-[var(--oc-text)] truncate">{{ selectedDataPath }}</span>
                      </div>
                    </template>
                    <template v-else>
                      <div class="flex items-center justify-between text-xs">
                        <span class="text-[var(--oc-text-secondary)]">Instances Preserved</span>
                        <span class="font-semibold text-[var(--oc-text)]">
                          {{ preservedInstanceCount }} instance{{ preservedInstanceCount === 1 ? '' : 's' }} ready
                        </span>
                      </div>
                      <div v-if="sampleInstanceNames" class="text-[11px] text-[var(--oc-text-secondary)] truncate">
                        {{ sampleInstanceNames }}
                      </div>
                    </template>
                  </div>

                  <div class="oc-summary-card flex flex-col gap-1.5 p-3.5">
                    <div class="flex items-center justify-between text-xs">
                      <span class="text-[var(--oc-text-secondary)]">Appearance</span>
                      <span class="font-medium text-[var(--oc-text)]">
                        {{ activeFamily.familyName }} · {{ resolvedIsDark ? 'Dark' : 'Light' }}
                      </span>
                    </div>
                    <div class="flex items-center justify-between text-xs">
                      <span class="text-[var(--oc-text-secondary)]">Motion & Parallax</span>
                      <span class="font-medium text-[var(--oc-text)]">
                        Animations {{ animationsEnabled ? 'On' : 'Off' }} · Parallax {{ parallaxBackground ? 'On' : 'Off' }}
                      </span>
                    </div>
                  </div>

                  <div
                    v-if="bootstrapError"
                    class="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-300"
                  >
                    {{ bootstrapError }}
                  </div>
                </div>
              </div>
            </div>

            <!-- Sticky Navigation Footer -->
            <footer
              class="shrink-0 w-full max-w-[540px] mx-auto flex items-center justify-between gap-3 border-t border-[var(--oc-border)]"
              :class="isShortViewport ? 'pt-2.5' : 'pt-4'"
            >
              <button
                type="button"
                data-testid="onboarding-back"
                class="oc-btn-ghost inline-flex h-10 items-center gap-1.5 px-4 text-sm font-medium cursor-pointer"
                @click="goBack"
              >
                <v-icon size="17">arrow_back</v-icon>
                <span>Back</span>
              </button>

              <div class="flex items-center gap-2">
                <button
                  v-if="currentStep.id === 'account' && !activeMcName"
                  type="button"
                  data-testid="onboarding-skip"
                  class="oc-btn-ghost inline-flex h-10 items-center px-4 text-sm font-medium cursor-pointer"
                  @click="goNext"
                >
                  Skip
                </button>

                <button
                  v-if="currentStep.id !== 'summary'"
                  type="button"
                  data-testid="onboarding-next"
                  :disabled="!canProceed"
                  class="oc-btn-primary inline-flex h-10 items-center gap-1.5 px-5 text-sm font-semibold cursor-pointer disabled:opacity-50"
                  @click="goNext"
                >
                  <span>Next</span>
                  <v-icon size="17" color="white">arrow_forward</v-icon>
                </button>

                <button
                  v-else
                  type="button"
                  data-testid="onboarding-finish"
                  :disabled="finishing"
                  class="oc-btn-primary inline-flex h-10 items-center gap-1.5 px-6 text-sm font-semibold cursor-pointer disabled:opacity-60"
                  @click="finish"
                >
                  <span>{{ finishing ? 'Finishing...' : 'Finish' }}</span>
                  <v-icon size="17" color="white">check</v-icon>
                </button>
              </div>
            </footer>
          </div>
        </section>
      </transition>
    </div>

    <!-- Subtle Bottom-Left Copyright Note matching OneClient onboarding_shell.rs -->
    <div
      class="pointer-events-none px-5 pb-2.5 text-[11px] text-[var(--oc-text-secondary)] transition-opacity duration-200"
      :style="{ opacity: chromeOpacity * 0.45 }"
    >
      Frost Launcher · OneClient Experience
    </div>
  </div>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useWindowSize } from '@vueuse/core'
import { AUTHORITY_MICROSOFT, BaseServiceKey, Drive, InvalidDirectoryErrorCode } from '@xmcl/runtime-api'
import localMapping from '../../../assets/locales.json'
import frostLogoDark from '@/assets/frost-logo-dark.png'
import frostLogoLight from '@/assets/frost-logo-light.png'
import onboardingAccountSvg from '@/assets/onboarding/onboarding-account.svg'
import onboardingCompleteSvg from '@/assets/onboarding/onboarding-complete.svg'
import onboardingFolderSvg from '@/assets/onboarding/onboarding-folder.svg'
import onboardingLanguageSvg from '@/assets/onboarding/onboarding-language.svg'
import onboardingPreferencesSvg from '@/assets/onboarding/onboarding-preferences.svg'
import OneClientParallaxGrid from '@/components/OneClientParallaxGrid.vue'
import PlayerAvatar from '@/components/PlayerAvatar.vue'
import { useGetDataDirErrorText } from '@/composables/dataRootErrors'
import { useFrostAuth } from '@/composables/frostAuth'
import { kInstances } from '@/composables/instances'
import { useOneClientOnboarding } from '@/composables/oneClientOnboarding'
import {
  OneClientThemeFamily,
  OneClientThemeMode,
  useOneClientTheme,
} from '@/composables/oneClientTheme'
import { useService } from '@/composables/service'
import { kSettingsState, useSettings } from '@/composables/setting'
import { kUserContext } from '@/composables/user'
import { useUserMenuControl } from '@/composables/userMenu'
import { useWindowStyle } from '@/composables/windowStyle'
import { injection } from '@/util/inject'

type OnboardingStepId = 'welcome' | 'location' | 'language' | 'account' | 'appearance' | 'summary'

interface OnboardingStepDef {
  id: OnboardingStepId
  title: string
  description: string
  illustration: string
}

const props = withDefaults(defineProps<{
  isBootstrap?: boolean
}>(), {
  isBootstrap: false,
})

const emit = defineEmits<{
  (e: 'complete', payload: { isBootstrap: boolean; path: string; theme: OneClientThemeMode }): void
}>()

const WELCOME_DURATION_MS = 2400
const TITLE_SHARE = 0.70
const SOFT_EDGE_PCT = 14

const { locale, t } = useI18n()
const { state } = injection(kSettingsState)
const { locales } = useSettings()
const { instances } = injection(kInstances)
const { gameProfile, userProfile } = injection(kUserContext)
const { frostUser } = useFrostAuth()
const { show: showUserProfileDialog } = useUserMenuControl()
const { validateDataDictionary } = useService(BaseServiceKey)
const getDataDirErrorText = useGetDataDirErrorText()
const { minimize, maximize, close, showOpenDialog } = windowController
const { shouldShiftBackControl, hideWindowControl } = useWindowStyle()
const { completeOnboarding } = useOneClientOnboarding()

const {
  families,
  familyId,
  activeFamily,
  mode,
  resolvedIsDark,
  parallaxBackground,
  animationsEnabled,
  selectFamily,
} = useOneClientTheme()

const { width: windowWidth, height: windowHeight } = useWindowSize()
const isCompact = computed(() => windowWidth.value < 1100)
const isShortViewport = computed(() => windowHeight.value < 600)

// Step list: bootstrap mode includes Storage Location, update mode preserves existing folders directly.
const steps = computed<OnboardingStepDef[]>(() => {
  const list: OnboardingStepDef[] = [
    {
      id: 'welcome',
      title: 'Welcome to Frost Launcher',
      description: "Let's get you set up. It only takes a minute.",
      illustration: '',
    },
  ]
  if (props.isBootstrap) {
    list.push({
      id: 'location',
      title: 'Storage Location',
      description: 'Choose where Frost Launcher stores Minecraft versions, mods, and instances.',
      illustration: onboardingFolderSvg,
    })
  }
  list.push(
    {
      id: 'language',
      title: 'Language',
      description: 'Select the display language you prefer for the launcher.',
      illustration: onboardingLanguageSvg,
    },
    {
      id: 'account',
      title: 'Account',
      description: 'Review your Minecraft profile or add another account anytime.',
      illustration: onboardingAccountSvg,
    },
    {
      id: 'appearance',
      title: 'Appearance & Motion',
      description: 'Choose your theme, style, and cursor motion preferences.',
      illustration: onboardingPreferencesSvg,
    },
    {
      id: 'summary',
      title: "You're all set",
      description: props.isBootstrap
        ? 'Your launcher setup is ready. Click Finish to start playing.'
        : 'Everything is ready and your existing instances are right where you left them.',
      illustration: onboardingCompleteSvg,
    },
  )
  return list
})

const stepIndex = ref(0)
const slideDirection = ref<1 | -1>(1)

const currentStep = computed<OnboardingStepDef>(() =>
  steps.value[Math.min(stepIndex.value, steps.value.length - 1)],
)

const currentIllustration = computed(() => currentStep.value.illustration)

const progressPercent = computed(() => {
  const total = Math.max(1, steps.value.length)
  return Math.round(((stepIndex.value + 1) / total) * 100)
})

const slideTransitionName = computed(() => {
  if (!animationsEnabled.value || prefersReducedMotion()) return 'oc-onb-none'
  return slideDirection.value >= 0 ? 'oc-onb-forward' : 'oc-onb-back'
})

// Welcome Write-On Animation State (2400ms Ease-In-Out Sine)
const welcomeElapsed = ref(0)
let welcomeRafId: number | null = null
let welcomeStartTs = 0

function easeInOutSine(t: number): number {
  const c = Math.max(0, Math.min(1, t))
  return -(Math.cos(Math.PI * c) - 1) / 2
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

const welcomeTitleProgress = computed(() => {
  if (!animationsEnabled.value || prefersReducedMotion()) return 1
  return Math.min(1, welcomeElapsed.value / TITLE_SHARE)
})

const welcomeRestOpacity = computed(() => {
  if (!animationsEnabled.value || prefersReducedMotion()) return 1
  return Math.max(0, Math.min(1, (welcomeElapsed.value - TITLE_SHARE) / (1 - TITLE_SHARE)))
})

const chromeOpacity = computed(() => {
  if (currentStep.value.id !== 'welcome') return 1
  return welcomeRestOpacity.value
})

const welcomeTitleMaskStyle = computed(() => {
  const p = welcomeTitleProgress.value
  if (p >= 0.999) return {}
  const tail = p * (100 + SOFT_EDGE_PCT)
  const head = Math.max(0, tail - SOFT_EDGE_PCT)
  const gradient = `linear-gradient(to right, rgba(0,0,0,1) 0%, rgba(0,0,0,1) ${head.toFixed(1)}%, rgba(0,0,0,0) ${tail.toFixed(1)}%)`
  return {
    maskImage: gradient,
    WebkitMaskImage: gradient,
  }
})

const welcomeSubtitleStyle = computed(() => ({
  opacity: welcomeRestOpacity.value,
  transform: `translate3d(0, ${((1 - welcomeRestOpacity.value) * 6).toFixed(2)}px, 0)`,
}))

function startWelcomeAnimation() {
  if (welcomeRafId !== null) {
    window.cancelAnimationFrame(welcomeRafId)
    welcomeRafId = null
  }
  if (!animationsEnabled.value || prefersReducedMotion()) {
    welcomeElapsed.value = 1
    return
  }
  welcomeElapsed.value = 0
  welcomeStartTs = performance.now()
  const stepFrame = (now: number) => {
    const raw = Math.min(1, (now - welcomeStartTs) / WELCOME_DURATION_MS)
    welcomeElapsed.value = easeInOutSine(raw)
    if (raw < 1) {
      welcomeRafId = window.requestAnimationFrame(stepFrame)
    } else {
      welcomeRafId = null
    }
  }
  welcomeRafId = window.requestAnimationFrame(stepFrame)
}

watch(() => animationsEnabled.value, (enabled) => {
  if (!enabled) {
    welcomeElapsed.value = 1
  }
})

// Bootstrap storage state (when isBootstrap === true)
const defaultPath = ref('')
const selectedDataPath = ref('')
const drives = ref<Drive[]>([])
const pathError = ref<InvalidDirectoryErrorCode>(undefined)
const pathChecking = ref(false)
const pathErrorText = computed(() => getDataDirErrorText(pathError.value))

watch(selectedDataPath, (nextPath) => {
  if (!props.isBootstrap || !nextPath) return
  pathChecking.value = true
  pathError.value = undefined
  validateDataDictionary(nextPath).then((reason) => {
    pathChecking.value = false
    pathError.value = reason
  }).catch(() => {
    pathChecking.value = false
  })
})

async function browseDataRoot() {
  const { filePaths } = await showOpenDialog({
    title: t('shared.browse'),
    defaultPath: selectedDataPath.value || defaultPath.value,
    properties: ['openDirectory', 'createDirectory'],
  })
  if (filePaths && filePaths.length > 0) {
    selectedDataPath.value = filePaths[0]
  }
}

// Language state
const languageOptions = computed(() => {
  if (locales.value.length > 0) return locales.value
  return Object.entries(localMapping).map(([code, name]) => ({
    locale: code,
    name: String(name),
  }))
})

const activeLocale = computed(() => state.value?.locale || locale.value || 'en')

const activeLanguageName = computed(() => {
  const match = languageOptions.value.find(l => l.locale === activeLocale.value)
  return match?.name || activeLocale.value
})

function selectLocale(code: string) {
  locale.value = code
  state.value?.localeSet(code)
}

// Account & Existing Instances state (zero destructive changes!)
const activeMcName = computed(() => gameProfile.value?.name || '')
const isMicrosoftAccount = computed(() => userProfile.value?.authority === AUTHORITY_MICROSOFT)
const preservedInstanceCount = computed(() => instances.value.length)
const sampleInstanceNames = computed(() =>
  instances.value
    .slice(0, 3)
    .map(i => i.name || i.runtime.minecraft)
    .join(', '),
)

function openAddAccount() {
  showUserProfileDialog('login')
}

// Appearance state
const modeOptions: Array<{ value: OneClientThemeMode; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'System' },
]

const displayedFamilies = computed(() => families.value.slice(0, 4))

function previewVariantFor(fam: OneClientThemeFamily) {
  return resolvedIsDark.value ? fam.dark : fam.light
}

const canProceed = computed(() => {
  if (currentStep.value.id === 'location') {
    return !!selectedDataPath.value && (!pathError.value || pathError.value === 'exists') && !pathChecking.value
  }
  return true
})

function goNext() {
  if (!canProceed.value) return
  if (stepIndex.value < steps.value.length - 1) {
    slideDirection.value = 1
    stepIndex.value += 1
  }
}

function goBack() {
  if (stepIndex.value > 0) {
    slideDirection.value = -1
    stepIndex.value -= 1
  }
}

const finishing = ref(false)
const bootstrapError = ref('')

async function finish() {
  if (finishing.value) return
  finishing.value = true
  bootstrapError.value = ''

  try {
    if (props.isBootstrap && typeof bootstrap !== 'undefined') {
      await bootstrap.bootstrap(selectedDataPath.value)
    }
    state.value?.localeSet(activeLocale.value)
    completeOnboarding({ withCurtain: true })
    emit('complete', {
      isBootstrap: props.isBootstrap,
      path: selectedDataPath.value,
      theme: mode.value,
    })
  } catch (err) {
    bootstrapError.value = err instanceof Error ? err.message : String(err)
    finishing.value = false
  }
}

onMounted(() => {
  startWelcomeAnimation()

  if (props.isBootstrap && typeof bootstrap !== 'undefined') {
    bootstrap.preset().then(({ defaultPath: def, locale: presetLocale, drives: foundDrives }) => {
      const normalizedLocale = presetLocale?.startsWith('en') ? 'en' : presetLocale
      if (normalizedLocale) {
        locale.value = normalizedLocale
      }
      defaultPath.value = def
      selectedDataPath.value = def
      drives.value = foundDrives
    }).catch((err) => {
      console.error('Failed to load bootstrap preset during OneClient onboarding', err)
    })
  }
})

onUnmounted(() => {
  if (welcomeRafId !== null) {
    window.cancelAnimationFrame(welcomeRafId)
    welcomeRafId = null
  }
})
</script>

<style scoped>
.oc-onb-winbtn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: calc(8px * var(--oc-radius-scale, 1));
  background: transparent;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.oc-onb-winbtn:hover {
  background: var(--oc-ghost-hover);
}

.oc-onb-winbtn--close:hover {
  background: #e11d48;
  color: #ffffff !important;
}

.oc-choice-row {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px 14px;
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease;
}

.oc-choice-row:hover {
  background: var(--oc-card);
  border-color: var(--oc-border-hover);
}

.oc-choice-row.is-selected {
  border-color: var(--oc-brand);
  background: var(--oc-card);
}

.oc-choice-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: calc(9px * var(--oc-radius-scale, 1));
  background: var(--oc-ghost);
  color: var(--oc-text);
  flex-shrink: 0;
}

.oc-choice-row.is-selected .oc-choice-icon {
  background: var(--oc-brand-soft);
  color: var(--oc-brand);
}

.oc-choice-radio {
  width: 18px;
  height: 18px;
  border-radius: 9999px;
  border: 2px solid var(--oc-border-hover);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.oc-choice-radio.is-selected {
  border-color: var(--oc-brand);
}

.oc-choice-radio__dot {
  width: 8px;
  height: 8px;
  border-radius: 9999px;
  background: var(--oc-brand);
}

.oc-chip-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 5px 10px;
  border-radius: calc(8px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
  font-size: 12px;
  color: var(--oc-text-secondary);
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.oc-chip-btn.is-active {
  border-color: var(--oc-brand);
  background: var(--oc-brand-soft);
  color: var(--oc-text);
}

.oc-summary-card {
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
}

.oc-onb-seg {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 4px;
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
}

.oc-onb-seg__btn {
  height: 32px;
  border-radius: calc(8px * var(--oc-radius-scale, 1));
  font-size: 13px;
  font-weight: 500;
  color: var(--oc-text-secondary);
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.oc-onb-seg__btn.is-active {
  background: var(--oc-brand);
  color: var(--oc-on-brand);
}

.oc-style-option {
  padding: 10px 12px;
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
  transition: border-color 0.14s ease, background-color 0.14s ease;
}

.oc-style-option:hover {
  background: var(--oc-card);
  border-color: var(--oc-border-hover);
}

.oc-style-option.is-selected {
  border-color: var(--oc-brand);
  background: var(--oc-brand-soft);
}

.oc-toggle-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
}

.oc-switch-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  flex-shrink: 0;
}

.oc-switch-track {
  position: relative;
  width: 36px;
  height: 20px;
  border-radius: 9999px;
  background: var(--oc-ghost-hover);
  transition: background-color 0.16s ease;
}

.oc-switch-track.is-on {
  background: var(--oc-brand);
}

.oc-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 9999px;
  background: #ffffff;
  transition: transform 0.16s ease;
}

.oc-switch-track.is-on .oc-switch-thumb {
  transform: translateX(16px);
}

/* OneClient 320ms Ease-Out-Cubic 44px Horizontal Step Transitions */
.oc-onb-forward-enter-active,
.oc-onb-forward-leave-active,
.oc-onb-back-enter-active,
.oc-onb-back-leave-active {
  transition:
    opacity 320ms cubic-bezier(0.215, 0.61, 0.355, 1),
    transform 320ms cubic-bezier(0.215, 0.61, 0.355, 1);
}

.oc-onb-forward-enter-from {
  opacity: 0;
  transform: translate3d(44px, 0, 0);
}

.oc-onb-forward-leave-to {
  opacity: 0;
  transform: translate3d(-44px, 0, 0);
}

.oc-onb-back-enter-from {
  opacity: 0;
  transform: translate3d(-44px, 0, 0);
}

.oc-onb-back-leave-to {
  opacity: 0;
  transform: translate3d(44px, 0, 0);
}
</style>
