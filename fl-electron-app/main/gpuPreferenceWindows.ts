export const enum WindowsGpuPerformanceType {
  AUTO = 0,
  POWER_SAVING = 1,
  HIGH_PERFORMANCE = 2,
}

export const WINDOWS_GPU_PREFERENCES_REGISTRY_KEY =
  'HKEY_CURRENT_USER\\SOFTWARE\\Microsoft\\DirectX\\UserGpuPreferences'

/**
 * Parses the numeric `GpuPreference=<n>` value from `reg query` output.
 */
export function parseWindowsGpuPreference(regOutput: string): number | undefined {
  const match = /GpuPreference=(\d+)/i.exec(regOutput)
  if (!match) return undefined
  const parsed = Number.parseInt(match[1], 10)
  return Number.isFinite(parsed) ? parsed : undefined
}

/**
 * Returns true when the queried registry output is missing or not set to High Performance (2),
 * ensuring stale Power Saving (1) entries are repaired.
 */
export function shouldUpdateWindowsGpuPreference(regOutput: string | undefined): boolean {
  if (!regOutput) return true
  return parseWindowsGpuPreference(regOutput) !== WindowsGpuPerformanceType.HIGH_PERFORMANCE
}

/**
 * Builds `reg.exe` arguments to assign a Windows per-app GPU preference under HKCU.
 */
export function buildWindowsGpuPreferenceAddArgs(
  executablePath: string,
  preference: WindowsGpuPerformanceType = WindowsGpuPerformanceType.HIGH_PERFORMANCE,
): string[] {
  return [
    'add',
    WINDOWS_GPU_PREFERENCES_REGISTRY_KEY,
    '/v',
    executablePath,
    '/t',
    'REG_SZ',
    '/d',
    `GpuPreference=${preference};`,
    '/f',
  ]
}
