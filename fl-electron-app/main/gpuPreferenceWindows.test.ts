import { describe, expect, it } from 'vitest'
import {
  WINDOWS_GPU_PREFERENCES_REGISTRY_KEY,
  WindowsGpuPerformanceType,
  buildWindowsGpuPreferenceAddArgs,
  parseWindowsGpuPreference,
  shouldUpdateWindowsGpuPreference,
} from './gpuPreferenceWindows'

describe('gpuPreferenceWindows', () => {
  it('parses GpuPreference values from reg query output', () => {
    const highPerfOut = `
HKEY_CURRENT_USER\\SOFTWARE\\Microsoft\\DirectX\\UserGpuPreferences
    C:\\Java\\javaw.exe    REG_SZ    GpuPreference=2;
`
    const powerSavingOut = `
HKEY_CURRENT_USER\\SOFTWARE\\Microsoft\\DirectX\\UserGpuPreferences
    C:\\Java\\javaw.exe    REG_SZ    GpuPreference=1;
`
    expect(parseWindowsGpuPreference(highPerfOut)).toBe(WindowsGpuPerformanceType.HIGH_PERFORMANCE)
    expect(parseWindowsGpuPreference(powerSavingOut)).toBe(WindowsGpuPerformanceType.POWER_SAVING)
    expect(parseWindowsGpuPreference('')).toBeUndefined()
  })

  it('requires update when preference is missing, auto, or pinned to power saving', () => {
    expect(shouldUpdateWindowsGpuPreference(undefined)).toBe(true)
    expect(shouldUpdateWindowsGpuPreference('GpuPreference=0;')).toBe(true)
    expect(shouldUpdateWindowsGpuPreference('GpuPreference=1;')).toBe(true)
    expect(shouldUpdateWindowsGpuPreference('GpuPreference=2;')).toBe(false)
  })

  it('builds non-elevated HKCU reg add arguments for high performance GPU', () => {
    expect(buildWindowsGpuPreferenceAddArgs('C:\\Java\\javaw.exe')).toEqual([
      'add',
      WINDOWS_GPU_PREFERENCES_REGISTRY_KEY,
      '/v',
      'C:\\Java\\javaw.exe',
      '/t',
      'REG_SZ',
      '/d',
      'GpuPreference=2;',
      '/f',
    ])
  })
})
