import type { Directive } from 'vue'

export interface RevealOptions {
  /** Optional stagger index (0..8) or explicit delay in ms. */
  delay?: number
  /** Vertical slide distance in px (default 14). */
  distance?: number
}

const callbacks = new WeakMap<Element, () => void>()
const fallbackTimers = new WeakMap<Element, ReturnType<typeof setTimeout>>()
let sharedObserver: IntersectionObserver | null = null

function shouldSkipReveal(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return true
  if (document.documentElement.dataset.motionTier === 'lite') return true
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return true
  return false
}

function getObserver(): IntersectionObserver | null {
  if (typeof IntersectionObserver === 'undefined') return null
  if (!sharedObserver) {
    sharedObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.intersectionRatio > 0 || entry.boundingClientRect.top < window.innerHeight) {
            const cb = callbacks.get(entry.target)
            if (cb) {
              cb()
              callbacks.delete(entry.target)
            }
            sharedObserver?.unobserve(entry.target)
          }
        }
      },
      {
        rootMargin: '140px 0px 140px 0px',
        threshold: 0,
      },
    )
  }
  return sharedObserver
}

function revealNow(el: HTMLElement) {
  const timer = fallbackTimers.get(el)
  if (timer) {
    clearTimeout(timer)
    fallbackTimers.delete(el)
  }
  callbacks.delete(el)
  sharedObserver?.unobserve(el)
  el.classList.add('frost-reveal--visible')
}

export const vReveal: Directive<HTMLElement, number | RevealOptions | undefined> = {
  mounted(el, binding) {
    const val = binding.value
    const rawDelay = typeof val === 'number' ? Math.min(val * 28, 220) : (val?.delay ?? 0)
    const clampedDelay = Math.max(0, Math.min(260, rawDelay))

    if (shouldSkipReveal()) {
      el.classList.add('frost-reveal', 'frost-reveal--visible')
      return
    }

    el.classList.add('frost-reveal')
    if (clampedDelay > 0) {
      el.style.setProperty('--frost-reveal-delay', `${clampedDelay}ms`)
    }
    if (typeof val === 'object' && typeof val?.distance === 'number') {
      el.style.setProperty('--frost-reveal-y', `${val.distance}px`)
    }

    const observer = getObserver()
    if (!observer) {
      revealNow(el)
      return
    }

    callbacks.set(el, () => revealNow(el))
    observer.observe(el)

    // Ensure elements already within/above the viewport never stay hidden
    requestAnimationFrame(() => {
      if (!el.isConnected) return
      const rect = el.getBoundingClientRect()
      if (rect.height > 0 && rect.top < window.innerHeight + 140) {
        revealNow(el)
      }
    })

    // Safety net: never leave content invisible in custom/nested scroll containers
    const safetyTimer = setTimeout(() => {
      revealNow(el)
    }, 900 + clampedDelay)
    fallbackTimers.set(el, safetyTimer)
  },

  unmounted(el) {
    const timer = fallbackTimers.get(el)
    if (timer) {
      clearTimeout(timer)
      fallbackTimers.delete(el)
    }
    callbacks.delete(el)
    sharedObserver?.unobserve(el)
  },
}
