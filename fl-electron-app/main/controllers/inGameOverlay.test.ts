import { describe, expect, it, vi } from 'vitest'
import { createInGameOverlayCoordinator, type GlobalShortcutLike, type OverlayWindowLike } from './inGameOverlayState'

function createHarness(options?: {
  launchPids?: number[]
  horizonPids?: number[]
  appReady?: boolean
  windowVisible?: boolean
  windowFocused?: boolean
  windowMinimized?: boolean
}) {
  const registered = new Map<string, () => void>()
  const globalShortcut: GlobalShortcutLike = {
    isRegistered: vi.fn((accel: string) => registered.has(accel)),
    register: vi.fn((accel: string, cb: () => void) => {
      registered.set(accel, cb)
      return true
    }),
    unregister: vi.fn((accel: string) => {
      registered.delete(accel)
    }),
  }

  let visible = options?.windowVisible ?? true
  let focused = options?.windowFocused ?? false
  let minimized = options?.windowMinimized ?? false
  const sent: Array<{ channel: string; args: unknown[] }> = []

  const window: OverlayWindowLike = {
    isDestroyed: vi.fn(() => false),
    isVisible: vi.fn(() => visible),
    isFocused: vi.fn(() => focused),
    isMinimized: vi.fn(() => minimized),
    restore: vi.fn(() => {
      minimized = false
    }),
    show: vi.fn(() => {
      visible = true
    }),
    hide: vi.fn(() => {
      visible = false
      focused = false
    }),
    focus: vi.fn(() => {
      focused = true
    }),
    moveTop: vi.fn(),
    setAlwaysOnTop: vi.fn(),
    webContents: {
      isDestroyed: vi.fn(() => false),
      send: vi.fn((channel: string, ...args: unknown[]) => {
        sent.push({ channel, args })
      }),
    },
  }

  let launchPids = [...(options?.launchPids ?? [])]
  let horizonPids = [...(options?.horizonPids ?? [])]
  const focusGameWindow = vi.fn(async () => {})
  const logger = { log: vi.fn(), warn: vi.fn() }

  const coordinator = createInGameOverlayCoordinator({
    isAppReady: () => options?.appReady ?? true,
    globalShortcut,
    getWindow: () => window,
    getLaunchPids: () => launchPids,
    getHorizonPids: () => horizonPids,
    focusGameWindow,
    logger,
  })

  return {
    coordinator,
    globalShortcut,
    registered,
    window,
    sent,
    focusGameWindow,
    setLaunchPids: (pids: number[]) => {
      launchPids = [...pids]
    },
    setHorizonPids: (pids: number[]) => {
      horizonPids = [...pids]
    },
    setWindowFocus: (nextFocused: boolean) => {
      focused = nextFocused
    },
    triggerCtrlF: () => coordinator.handleShortcut(),
  }
}

describe('inGameOverlay coordinator', () => {
  it('does not hijack Ctrl+F globally when no game is running', async () => {
    const h = createHarness()

    h.coordinator.syncShortcut()
    expect(h.globalShortcut.register).not.toHaveBeenCalled()

    await h.triggerCtrlF()
    expect(h.window.setAlwaysOnTop).not.toHaveBeenCalled()
    expect(h.sent).toEqual([])
  })

  it('registers Ctrl+F and toggles the overlay when a Horizon instance is running', async () => {
    const h = createHarness({ windowVisible: true, windowFocused: false })

    h.setHorizonPids([4321])
    h.coordinator.onGameStart(4321)

    expect(h.globalShortcut.register).toHaveBeenCalledWith('CommandOrControl+F', expect.any(Function))
    expect(h.coordinator.getRunningPids()).toEqual([4321])

    // First Ctrl+F while Horizon is focused -> show overlay on top
    await h.triggerCtrlF()
    expect(h.coordinator.isOverlayActive).toBe(true)
    expect(h.window.setAlwaysOnTop).toHaveBeenCalledWith(true, 'screen-saver')
    expect(h.window.moveTop).toHaveBeenCalled()
    expect(h.window.show).toHaveBeenCalled()
    expect(h.window.focus).toHaveBeenCalled()
    expect(h.sent).toEqual([{ channel: 'in-game-overlay-open', args: [{ defaultTab: 'resourcepacks' }] }])

    // Second Ctrl+F while overlay is visible and focused -> return to Horizon game window
    await h.triggerCtrlF()
    expect(h.coordinator.isOverlayActive).toBe(false)
    expect(h.window.setAlwaysOnTop).toHaveBeenLastCalledWith(false)
    expect(h.sent).toContainEqual({ channel: 'in-game-overlay-close', args: [] })
    expect(h.focusGameWindow).toHaveBeenCalledWith(4321)
    expect(h.window.hide).toHaveBeenCalled()
  })

  it('refocuses Horizon window and hides overlay on closeOverlay when running, or keeps window open when idle', async () => {
    const h = createHarness({ horizonPids: [9001] })
    h.coordinator.onGameStart(9001)
    await h.triggerCtrlF()

    await h.coordinator.closeOverlay()
    expect(h.focusGameWindow).toHaveBeenCalledWith(9001)
    expect(h.window.hide).toHaveBeenCalledTimes(1)

    h.setHorizonPids([])
    h.coordinator.onGameExit(9001)
    expect(h.window.show).toHaveBeenCalled()
    expect(h.globalShortcut.unregister).toHaveBeenCalledWith('CommandOrControl+F')

    await h.coordinator.closeOverlay()
    expect(h.window.hide).toHaveBeenCalledTimes(1)
  })

  it('tracks both Java and Horizon processes and targets the most recently launched PID', async () => {
    const h = createHarness({ launchPids: [100], horizonPids: [200] })
    h.coordinator.onGameStart(100)
    h.coordinator.onGameStart(200)

    expect(h.coordinator.getRunningPids()).toEqual([100, 200])

    await h.triggerCtrlF()
    await h.coordinator.closeOverlay()
    expect(h.focusGameWindow).toHaveBeenLastCalledWith(200)

    // Exit Horizon while Java is still running -> shortcut stays registered and focuses Java
    h.setHorizonPids([])
    h.coordinator.onGameExit(200)
    expect(h.globalShortcut.unregister).not.toHaveBeenCalled()
    expect(h.coordinator.getRunningPids()).toEqual([100])

    await h.triggerCtrlF()
    await h.coordinator.closeOverlay()
    expect(h.focusGameWindow).toHaveBeenLastCalledWith(100)

    // Exit final Java process -> shortcut unregistered and launcher restored
    h.setLaunchPids([])
    h.coordinator.onGameExit(100)
    expect(h.globalShortcut.unregister).toHaveBeenCalledWith('CommandOrControl+F')
    expect(h.window.show).toHaveBeenCalled()
  })
})
