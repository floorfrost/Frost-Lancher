import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  execFile: vi.fn((_cmd: string, _args: string[], cb: () => void) => cb()),
  focusWindowsWindow: vi.fn(),
}))

vi.mock('child_process', () => ({
  execFile: mocks.execFile,
}))

vi.mock('./gameWindow/windows', () => ({
  focusWindowsWindow: mocks.focusWindowsWindow,
}))

import { focusGameWindow } from './focusGameWindow'

describe('focusGameWindow', () => {
  const originalPlatform = process.platform

  beforeEach(() => {
    vi.clearAllMocks()
    Object.defineProperty(process, 'platform', { value: 'win32', configurable: true })
  })

  afterEach(() => {
    Object.defineProperty(process, 'platform', { value: originalPlatform, configurable: true })
  })

  it('skips spawning PowerShell when Win32 focusWindowsWindow succeeds', async () => {
    mocks.focusWindowsWindow.mockReturnValue(true)

    await focusGameWindow(1234)

    expect(mocks.focusWindowsWindow).toHaveBeenCalledWith(1234)
    expect(mocks.execFile).not.toHaveBeenCalled()
  })

  it('falls back to WScript.Shell AppActivate when Win32 focusWindowsWindow returns false', async () => {
    mocks.focusWindowsWindow.mockReturnValue(false)

    await focusGameWindow(1234)

    expect(mocks.focusWindowsWindow).toHaveBeenCalledWith(1234)
    expect(mocks.execFile).toHaveBeenCalledWith(
      'powershell.exe',
      expect.arrayContaining([expect.stringContaining('AppActivate(1234)')]),
      expect.any(Function),
    )
  })
})
