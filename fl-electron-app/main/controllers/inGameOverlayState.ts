export interface OverlayWindowLike {
  isDestroyed(): boolean
  isVisible(): boolean
  isFocused(): boolean
  isMinimized(): boolean
  restore(): void
  show(): void
  hide(): void
  focus(): void
  moveTop?(): void
  setAlwaysOnTop(flag: boolean, level?: 'normal' | 'floating' | 'torn-off-menu' | 'modal-panel' | 'main-menu' | 'status' | 'pop-up-menu' | 'screen-saver'): void
  webContents: {
    isDestroyed?(): boolean
    send(channel: string, ...args: unknown[]): void
  }
}

export interface GlobalShortcutLike {
  isRegistered(accelerator: string): boolean
  register(accelerator: string, callback: () => void): boolean
  unregister(accelerator: string): void
}

export interface OverlayLoggerLike {
  log(message: unknown, ...args: unknown[]): void
  warn(message: unknown, ...args: unknown[]): void
}

export interface InGameOverlayCoordinatorOptions {
  shortcut?: string
  isAppReady: () => boolean
  globalShortcut: GlobalShortcutLike
  getWindow: () => OverlayWindowLike | undefined
  getLaunchPids: () => number[]
  getHorizonPids: () => number[]
  focusGameWindow: (pid: number) => Promise<void>
  logger: OverlayLoggerLike
}

const DEFAULT_SHORTCUT = 'CommandOrControl+F'

function safeSend(window: OverlayWindowLike, channel: string, ...args: unknown[]) {
  try {
    if (window.webContents.isDestroyed?.()) return
    window.webContents.send(channel, ...args)
  } catch {
    // ignore mid-send
  }
}

/**
 * Coordinates the global Ctrl+F in-game overlay across Java (`LaunchService`) and Horizon (`HorizonService`) game processes.
 */
export function createInGameOverlayCoordinator(options: InGameOverlayCoordinatorOptions) {
  const shortcut = options.shortcut ?? DEFAULT_SHORTCUT
  let isOverlayActive = false
  let recentPids: number[] = []

  const getRunningPids = (): number[] => {
    const livePids: number[] = []
    for (const pid of [...options.getLaunchPids(), ...options.getHorizonPids()]) {
      if (typeof pid === 'number' && Number.isFinite(pid) && pid > 0 && !livePids.includes(pid)) {
        livePids.push(pid)
      }
    }
    const liveSet = new Set(livePids)
    recentPids = recentPids.filter((pid) => liveSet.has(pid))
    for (const pid of livePids) {
      if (!recentPids.includes(pid)) {
        recentPids.push(pid)
      }
    }
    return [...recentPids]
  }

  const handleShortcut = async () => {
    const window = options.getWindow()
    if (!window || window.isDestroyed()) return

    const runningPids = getRunningPids()
    if (runningPids.length === 0) {
      syncShortcut()
      return
    }

    // If launcher is already visible, focused, and on top, toggle hide to return to game
    if (window.isVisible() && window.isFocused() && isOverlayActive) {
      isOverlayActive = false
      window.setAlwaysOnTop(false)
      safeSend(window, 'in-game-overlay-close')
      const pid = runningPids[runningPids.length - 1]
      if (pid) {
        await options.focusGameWindow(pid)
      }
      window.hide()
      return
    }

    // Bring launcher smoothly to front on top of the active game
    isOverlayActive = true
    if (window.isMinimized()) {
      window.restore()
    }
    window.setAlwaysOnTop(true, 'screen-saver')
    window.moveTop?.()
    window.show()
    window.focus()

    safeSend(window, 'in-game-overlay-open', { defaultTab: 'resourcepacks' })
  }

  const syncShortcut = () => {
    if (!options.isAppReady()) return
    const hasRunningGame = getRunningPids().length > 0
    try {
      if (hasRunningGame) {
        if (!options.globalShortcut.isRegistered(shortcut)) {
          const success = options.globalShortcut.register(shortcut, () => {
            void handleShortcut()
          })
          if (success) {
            options.logger.log(`In-Game Overlay global shortcut registered: ${shortcut}`)
          } else {
            options.logger.warn(`Failed to register global shortcut ${shortcut}`)
          }
        }
      } else if (options.globalShortcut.isRegistered(shortcut)) {
        options.globalShortcut.unregister(shortcut)
      }
    } catch (err) {
      options.logger.warn('Error while syncing in-game overlay shortcut: %o', err)
    }
  }

  const onGameStart = (pid?: number) => {
    if (typeof pid === 'number' && Number.isFinite(pid) && pid > 0) {
      recentPids = recentPids.filter((item) => item !== pid)
      recentPids.push(pid)
    }
    syncShortcut()
  }

  const onGameExit = (pid?: number) => {
    if (typeof pid === 'number') {
      recentPids = recentPids.filter((item) => item !== pid)
    }
    const remaining = getRunningPids()
    syncShortcut()
    if (remaining.length === 0) {
      const window = options.getWindow()
      if (window && !window.isDestroyed()) {
        if (isOverlayActive) {
          isOverlayActive = false
          window.setAlwaysOnTop(false)
        }
        if (!window.isVisible()) {
          safeSend(window, 'in-game-overlay-close')
          window.show()
        }
      } else {
        isOverlayActive = false
      }
    }
  }

  const closeOverlay = async () => {
    const window = options.getWindow()
    if (window && !window.isDestroyed()) {
      isOverlayActive = false
      window.setAlwaysOnTop(false)

      const runningPids = getRunningPids()
      if (runningPids.length > 0) {
        // Game is running: refocus game window and hide overlay window
        const pid = runningPids[runningPids.length - 1]
        if (pid) {
          await options.focusGameWindow(pid)
        }
        window.hide()
      }
      // If no game is running, do not hide the window, keeping launcher open
    }
    return true
  }

  const setAlwaysOnTop = (flag: boolean) => {
    const window = options.getWindow()
    if (window && !window.isDestroyed()) {
      isOverlayActive = flag
      window.setAlwaysOnTop(flag, flag ? 'screen-saver' : undefined)
    }
    return true
  }

  const dispose = () => {
    try {
      options.globalShortcut.unregister(shortcut)
    } catch {
      // ignore
    }
  }

  return {
    getRunningPids,
    syncShortcut,
    onGameStart,
    onGameExit,
    handleShortcut,
    closeOverlay,
    setAlwaysOnTop,
    dispose,
    get isOverlayActive() {
      return isOverlayActive
    },
  }
}
