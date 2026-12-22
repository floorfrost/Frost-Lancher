import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const enumWindows = vi.fn((callback: (window: bigint) => boolean) => callback(1n))
  const getWindowThreadProcessId = vi.fn((_window: bigint, pid: number[]) => { pid[0] = 42 })
  const isWindowVisible = vi.fn(() => true)
  const setWindowPos = vi.fn(() => true)
  const setForegroundWindow = vi.fn(() => true)
  const showWindow = vi.fn(() => true)
  const bringWindowToTop = vi.fn(() => true)
  const isIconic = vi.fn(() => false)
  const func = vi.fn((_convention: string, name: string) => ({
    EnumWindows: enumWindows,
    GetWindowThreadProcessId: getWindowThreadProcessId,
    IsWindowVisible: isWindowVisible,
    SetWindowPos: setWindowPos,
    SetForegroundWindow: setForegroundWindow,
    ShowWindow: showWindow,
    BringWindowToTop: bringWindowToTop,
    IsIconic: isIconic,
  })[name])
  const load = vi.fn(() => ({ func }))
  const pointer = vi.fn((type: unknown) => ({ type }))
  const koffi = {
    load,
    opaque: vi.fn(() => ({})),
    pointer,
    proto: vi.fn(() => ({})),
    out: vi.fn((type: unknown) => type),
  }
  return {
    bringWindowToTop,
    enumWindows,
    getWindowThreadProcessId,
    isIconic,
    isWindowVisible,
    koffi,
    load,
    pointer,
    setForegroundWindow,
    setWindowPos,
    showWindow,
  }
})

vi.mock('./koffi', () => ({ getKoffi: () => mocks.koffi }))

import { focusWindowsWindow, moveWindowsWindow } from './windows'

describe('moveWindowsWindow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('reuses native types and bindings across repeated moves', async () => {
    const bounds = { x: -1920, y: 120, width: 1920, height: 1080 }

    await moveWindowsWindow(42, bounds)
    await moveWindowsWindow(42, bounds)

    expect(mocks.load).not.toHaveBeenCalled()
    expect(mocks.pointer).not.toHaveBeenCalled()
    expect(mocks.enumWindows).toHaveBeenCalledTimes(2)
    expect(mocks.setWindowPos).toHaveBeenCalledTimes(2)
  })
})

describe('focusWindowsWindow', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('restores a minimized window before bringing it to the foreground', () => {
    mocks.isIconic.mockReturnValue(true)

    expect(focusWindowsWindow(42)).toBe(true)
    expect(mocks.showWindow).toHaveBeenCalledWith(1n, 9)
    expect(mocks.bringWindowToTop).toHaveBeenCalledWith(1n)
    expect(mocks.setForegroundWindow).toHaveBeenCalledWith(1n)
  })

  it('does not call SW_RESTORE on a non-minimized maximized/fullscreen window', () => {
    mocks.isIconic.mockReturnValue(false)

    expect(focusWindowsWindow(42)).toBe(true)
    expect(mocks.showWindow).not.toHaveBeenCalled()
    expect(mocks.bringWindowToTop).toHaveBeenCalledWith(1n)
    expect(mocks.setForegroundWindow).toHaveBeenCalledWith(1n)
  })
})