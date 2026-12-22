import { beforeEach, describe, expect, it } from 'vitest'
import {
  ONECLIENT_ONBOARDING_KEY,
  isOneClientOnboardingCompleted,
  markOneClientOnboardingCompleted,
  resetOneClientOnboarding,
  syncOneClientOnboardingFromStorage,
  useOneClientOnboarding,
} from './oneClientOnboarding'

function createMemoryStorage() {
  const store = new Map<string, string>()
  return {
    getItem(key: string) {
      return store.get(key) ?? null
    },
    setItem(key: string, value: string) {
      store.set(key, String(value))
    },
    removeItem(key: string) {
      store.delete(key)
    },
    clear() {
      store.clear()
    },
  }
}

describe('oneClientOnboarding', () => {
  beforeEach(() => {
    const storage = createMemoryStorage()
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: storage },
      configurable: true,
      writable: true,
    })
    resetOneClientOnboarding()
    const state = useOneClientOnboarding()
    state.isStartupActive.value = true
    state.isBootstrapMode.value = false
    state.clearSplashCurtain()
  })

  it('prompts existing updaters once on first launch without setting flag prematurely', () => {
    expect(syncOneClientOnboardingFromStorage()).toBe(false)
    expect(isOneClientOnboardingCompleted()).toBe(false)

    const { onboardingActive, onboardingCompleted, isBlockingAuthGate } = useOneClientOnboarding()
    expect(onboardingCompleted.value).toBe(false)
    expect(onboardingActive.value).toBe(true)
    expect(isBlockingAuthGate.value).toBe(true)
  })

  it('persists completion flag and activates reveal curtain on finish', () => {
    const {
      onboardingActive,
      onboardingCompleted,
      splashCurtainActive,
      isBlockingAuthGate,
      finishStartupSplash,
      completeOnboarding,
      clearSplashCurtain,
    } = useOneClientOnboarding()

    finishStartupSplash()
    expect(isBlockingAuthGate.value).toBe(true)

    completeOnboarding({ withCurtain: true })
    expect(globalThis.window.localStorage.getItem(ONECLIENT_ONBOARDING_KEY)).toBe('true')
    expect(onboardingCompleted.value).toBe(true)
    expect(onboardingActive.value).toBe(false)
    expect(splashCurtainActive.value).toBe(true)
    // Auth gate waits until splash curtain finishes fading out
    expect(isBlockingAuthGate.value).toBe(true)

    clearSplashCurtain()
    expect(splashCurtainActive.value).toBe(false)
    expect(isBlockingAuthGate.value).toBe(false)
  })

  it('respects stored completion across restarts', () => {
    markOneClientOnboardingCompleted()
    expect(syncOneClientOnboardingFromStorage()).toBe(true)
    const { onboardingActive, isBlockingAuthGate, finishStartupSplash } = useOneClientOnboarding()
    expect(onboardingActive.value).toBe(false)
    finishStartupSplash()
    expect(isBlockingAuthGate.value).toBe(false)
  })
})
