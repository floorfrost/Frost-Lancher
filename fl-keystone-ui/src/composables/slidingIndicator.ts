import { computed, nextTick, onMounted, onUnmounted, ref, watch, type Ref, type WatchSource } from 'vue'

export interface SlidingIndicatorOptions {
  selector: string
  scale?: Ref<number>
  padding?: number
  scrollContainer?: Ref<HTMLElement | null>
  deps?: WatchSource[]
}

export function useSlidingIndicator(
  containerRef: Ref<HTMLElement | null>,
  options: SlidingIndicatorOptions,
) {
  const rect = ref({
    x: 0,
    y: 0,
    w: 40,
    h: 40,
    visible: false,
  })

  let resizeObserver: ResizeObserver | undefined

  function update() {
    const container = containerRef.value
    if (!container) return
    const activeEl = container.querySelector(options.selector) as HTMLElement | null
    if (!activeEl) {
      rect.value = { ...rect.value, visible: false }
      return
    }

    const s = Math.max(0.1, (options.scale?.value ?? 100) / 100)
    const containerRect = container.getBoundingClientRect()
    const activeRect = activeEl.getBoundingClientRect()

    // If inside a scroll sub-container, hide when scrolled out of its visible bounds
    const scrollEl = options.scrollContainer?.value
    let inBounds = activeRect.width > 0 && activeRect.height > 0
    if (inBounds && scrollEl && scrollEl.contains(activeEl)) {
      const scrollRect = scrollEl.getBoundingClientRect()
      inBounds =
        activeRect.bottom > scrollRect.top + 4 &&
        activeRect.top < scrollRect.bottom - 4
    }

    const pad = options.padding ?? 0
    rect.value = {
      x: (activeRect.left - containerRect.left) / s - container.clientLeft - pad,
      y: (activeRect.top - containerRect.top) / s - container.clientTop - pad,
      w: activeRect.width / s + pad * 2,
      h: activeRect.height / s + pad * 2,
      visible: inBounds,
    }
  }

  const indicatorStyle = computed(() => ({
    transform: `translate3d(${rect.value.x.toFixed(1)}px, ${rect.value.y.toFixed(1)}px, 0)`,
    width: `${rect.value.w.toFixed(1)}px`,
    height: `${rect.value.h.toFixed(1)}px`,
    opacity: rect.value.visible ? 1 : 0,
  }))

  if (options.deps && options.deps.length > 0) {
    watch(
      options.deps,
      async () => {
        await nextTick()
        update()
      },
      { flush: 'post' },
    )
  }

  onMounted(() => {
    nextTick(update)
    if (containerRef.value && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(update)
      resizeObserver.observe(containerRef.value)
    }
    options.scrollContainer?.value?.addEventListener('scroll', update, { passive: true })
  })

  onUnmounted(() => {
    resizeObserver?.disconnect()
    options.scrollContainer?.value?.removeEventListener('scroll', update)
  })

  return {
    indicatorStyle,
    update,
  }
}
