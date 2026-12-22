import { computed, ref } from 'vue'

/**
 * Versioned localStorage flag for the OneClient-style startup & onboarding flow.
 * Bumping this key ensures existing users who update to this release experience the
 * onboarding sequence once while keeping all existing instances, worlds, and accounts intact.
 */
export const ONECLIENT_ONBOARDING_KEY = 'frost_oneclient_onboarding_v1_completed'

function readCompletedFlag(): boolean {
  if (typeof window === 'undefined') return true
  try {
    return window.localStorage.getItem(ONECLIENT_ONBOARDING_KEY) === 'true'
  } catch {
    return false
  }
}

function writeCompletedFlag(completed: boolean): void {
  if (typeof window === 'undefined') return
  try {
    if (completed) {
      window.localStorage.setItem(ONECLIENT_ONBOARDING_KEY, 'true')
    } else {
      window.localStorage.removeItem(ONECLIENT_ONBOARDING_KEY)
    }
  } catch {
    // Ignore storage quota or sandbox restrictions.
  }
}

const completedState = ref<boolean>(readCompletedFlag())
const startupActiveState = ref<boolean>(true)
const bootstrapActiveState = ref<boolean>(false)
const splashCurtainState = ref<boolean>(false)

export function isOneClientOnboardingCompleted(): boolean {
  return completedState.value
}

export function markOneClientOnboardingCompleted(): void {
  completedState.value = true
  writeCompletedFlag(true)
}

export function resetOneClientOnboarding(): void {
  completedState.value = false
  writeCompletedFlag(false)
}

export function syncOneClientOnboardingFromStorage(): boolean {
  const next = readCompletedFlag()
  completedState.value = next
  return next
}

export function useOneClientOnboarding() {
  const onboardingCompleted = computed(() => completedState.value)
  const onboardingActive = computed(() => !completedState.value || bootstrapActiveState.value)
  const isStartupActive = computed({
    get: () => startupActiveState.value,
    set: (val: boolean) => {
      startupActiveState.value = val
    },
  })
  const isBootstrapMode = computed({
    get: () => bootstrapActiveState.value,
    set: (val: boolean) => {
      bootstrapActiveState.value = val
    },
  })
  const splashCurtainActive = computed({
    get: () => splashCurtainState.value,
    set: (val: boolean) => {
      splashCurtainState.value = val
    },
  })

  // Pause auth gate overlay until startup + onboarding + finish reveal curtain settle.
  const isBlockingAuthGate = computed(() =>
    startupActiveState.value || onboardingActive.value || splashCurtainState.value,
  )

  function completeOnboarding(options?: { withCurtain?: boolean }): void {
    markOneClientOnboardingCompleted()
    bootstrapActiveState.value = false
    if (options?.withCurtain !== false) {
      splashCurtainState.value = true
    }
  }

  function finishStartupSplash(): void {
    startupActiveState.value = false
  }

  function triggerSplashCurtain(): void {
    splashCurtainState.value = true
  }

  function clearSplashCurtain(): void {
    splashCurtainState.value = false
  }

  return {
    onboardingCompleted,
    onboardingActive,
    isStartupActive,
    isBootstrapMode,
    splashCurtainActive,
    isBlockingAuthGate,
    completeOnboarding,
    finishStartupSplash,
    triggerSplashCurtain,
    clearSplashCurtain,
    resetOnboarding: resetOneClientOnboarding,
    syncFromStorage: syncOneClientOnboardingFromStorage,
  }
}
