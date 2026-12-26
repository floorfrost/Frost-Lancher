import { ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => {
  const listeners = {
    connected: undefined as ((index: number) => void) | undefined,
    disconnected: undefined as ((index: number) => void) | undefined,
  }
  return {
    gamepads: undefined as any,
    pause: vi.fn(),
    resume: vi.fn(),
    listeners,
  }
})

vi.mock('@vueuse/core', () => ({
  createGlobalState: <T extends (...args: any[]) => any>(factory: T) => {
    let instance: ReturnType<T> | undefined
    return () => (instance ??= factory())
  },
  useLocalStorage: (_key: string, defaultValue: unknown) => ref(defaultValue),
  useGamepad: () => {
    state.gamepads ??= ref([])
    return {
      gamepads: state.gamepads,
      onConnected: (cb: (index: number) => void) => {
        state.listeners.connected = cb
      },
      onDisconnected: (cb: (index: number) => void) => {
        state.listeners.disconnected = cb
      },
      pause: state.pause,
      resume: state.resume,
    }
  },
}))

const { useGamepad } = await import('./gamepad')

function makePad(pressedButtons: number[] = []): Gamepad {
  const buttons = Array.from({ length: 16 }, (_, i) => ({
    pressed: pressedButtons.includes(i),
    touched: pressedButtons.includes(i),
    value: pressedButtons.includes(i) ? 1 : 0,
  }))
  return {
    id: 'Xbox Wireless Controller (STANDARD GAMEPAD)',
    index: 0,
    connected: true,
    mapping: 'standard',
    axes: [0, 0, 0, 0],
    buttons,
    timestamp: performance.now(),
    vibrationActuator: null,
  } as unknown as Gamepad
}

describe('useGamepad setRenderPaused', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubGlobal('document', { activeElement: null, body: {}, querySelectorAll: () => [] })
    vi.stubGlobal('navigator', { getGamepads: () => [] })
  })

  afterEach(() => {
    state.gamepads.value = []
    vi.unstubAllGlobals()
  })

  it('pauses polling while paused and ignores held buttons on resume frame', () => {
    const onConfirm = vi.fn()
    const onEnablePrompt = vi.fn()
    const gamepad = useGamepad({
      actions: {
        navigateTab: vi.fn(),
        openTasks: vi.fn(),
        quickAction: vi.fn(),
        back: vi.fn(),
      },
      onEnablePrompt,
    })
    gamepad.registerContext('test-ctx', { onConfirm })

    gamepad.setRenderPaused(true)
    expect(state.pause).toHaveBeenCalledTimes(1)

    // Controller connects while game runs -> should stay paused
    state.gamepads.value = [makePad([])]
    state.listeners.connected?.(0)
    expect(state.pause).toHaveBeenCalledTimes(2)
    expect(state.resume).not.toHaveBeenCalled()

    // Exited game with button A (index 0) still held down
    gamepad.setRenderPaused(false)
    expect(state.resume).toHaveBeenCalledTimes(1)

    // First resumed frame carries held A: should be absorbed without firing onConfirm
    state.gamepads.value = [makePad([0])]
    expect(onConfirm).not.toHaveBeenCalled()

    // Release and press A cleanly -> fires onConfirm
    state.gamepads.value = [makePad([])]
    expect(onConfirm).not.toHaveBeenCalled()
    state.gamepads.value = [makePad([0])]
    expect(onConfirm).toHaveBeenCalledTimes(1)

    gamepad.unregisterContext('test-ctx')
  })

  it('resumes polling via navigator.getGamepads fallback when connected during pause', () => {
    const gamepad = useGamepad()
    gamepad.setRenderPaused(true)
    state.gamepads.value = []
    vi.stubGlobal('navigator', { getGamepads: () => [makePad([])] })

    gamepad.setRenderPaused(false)
    expect(state.resume).toHaveBeenCalledTimes(1)
  })
})
