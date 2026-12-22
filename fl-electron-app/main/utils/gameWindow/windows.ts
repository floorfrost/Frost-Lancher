import { getKoffi } from './koffi'
import type { MonitorBounds } from './shared'
import { waitForWindow } from './shared'

const koffi = getKoffi()
const user32 = koffi.load('user32.dll')
const handle = koffi.pointer(koffi.opaque())
const enumWindowsProc = koffi.proto('__stdcall', null, 'bool', [handle, 'intptr_t'])
const enumWindows = user32.func('__stdcall', 'EnumWindows', 'bool', [koffi.pointer(enumWindowsProc), 'intptr_t'])
const getWindowThreadProcessId = user32.func('__stdcall', 'GetWindowThreadProcessId', 'uint32_t', [handle, koffi.out(koffi.pointer('uint32_t'))])
const isWindowVisible = user32.func('__stdcall', 'IsWindowVisible', 'bool', [handle])
const setWindowPos = user32.func('__stdcall', 'SetWindowPos', 'bool', [handle, handle, 'int', 'int', 'int', 'int', 'uint32_t'])

export async function moveWindowsWindow(pid: number, bounds: MonitorBounds) {
  const window = await waitForWindow<bigint>(() => {
    let result: bigint | undefined
    enumWindows((candidate: bigint) => {
      const candidatePid = [0]
      getWindowThreadProcessId(candidate, candidatePid)
      if (candidatePid[0] === pid && isWindowVisible(candidate)) {
        result = candidate
        return false
      }
      return true
    }, 0)
    return result
  })

  const noZOrder = 0x0004
  const noActivate = 0x0010
  const frameChanged = 0x0020
  const showWindow = 0x0040
  if (!setWindowPos(window, null, bounds.x, bounds.y, bounds.width, bounds.height, noZOrder | noActivate | frameChanged | showWindow)) {
    throw new Error('SetWindowPos failed')
  }
}

let setForegroundWindow: any
let showWindow: any
let bringWindowToTop: any
let isIconic: any

function getFocusFunctions() {
  if (!setForegroundWindow) {
    try {
      setForegroundWindow = user32.func('__stdcall', 'SetForegroundWindow', 'bool', [handle])
      showWindow = user32.func('__stdcall', 'ShowWindow', 'bool', [handle, 'int'])
      bringWindowToTop = user32.func('__stdcall', 'BringWindowToTop', 'bool', [handle])
    } catch {
      // ignore if mock or unsupported
    }
    try {
      isIconic = user32.func('__stdcall', 'IsIconic', 'bool', [handle])
    } catch {
      // optional on minimal mocks
    }
  }
  return { setForegroundWindow, showWindow, bringWindowToTop, isIconic }
}

export function focusWindowsWindow(pid: number): boolean {
  try {
    const { setForegroundWindow, showWindow, bringWindowToTop, isIconic } = getFocusFunctions()
    let result: bigint | undefined
    enumWindows((candidate: bigint) => {
      const candidatePid = [0]
      getWindowThreadProcessId(candidate, candidatePid)
      if (candidatePid[0] === pid && isWindowVisible(candidate)) {
        result = candidate
        return false
      }
      return true
    }, 0)

    if (result) {
      // Only SW_RESTORE when minimized; calling SW_RESTORE on a maximized window un-maximizes it.
      if (showWindow && (!isIconic || isIconic(result))) showWindow(result, 9) // SW_RESTORE
      if (bringWindowToTop) bringWindowToTop(result)
      if (setForegroundWindow) setForegroundWindow(result)
      return true
    }
  } catch {
    // fallback
  }
  return false
}