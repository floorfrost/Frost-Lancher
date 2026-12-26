import { LauncherApp, LauncherAppPlugin } from '@xmcl/runtime/app'
import { LaunchService } from '@xmcl/runtime/launch'
import { AnyError } from '@xmcl/utils'
import { execFile } from 'child_process'
import os from 'os'
import { kSettings } from '~/settings'
import {
  WINDOWS_GPU_PREFERENCES_REGISTRY_KEY,
  WindowsGpuPerformanceType,
  buildWindowsGpuPreferenceAddArgs,
  shouldUpdateWindowsGpuPreference,
} from './gpuPreferenceWindows'

export const pluginPowerMonitor: LauncherAppPlugin = async (app) => {
  if (app.platform.os !== 'windows') return

  const { log, warn, error } = app.getLogger('GPUOptimizer')
  const launchServicePromise = app.registry.get(LaunchService)

  launchServicePromise.then((launchService) => {
    const isSyntheticTestLaunch = () => Boolean(process.env.XMCL_E2E || process.env.XMCL_E2E_NO_LAUNCH)

    launchService.on('minecraft-start', ({ pid, side }) => {
      if (isSyntheticTestLaunch() || side !== 'client' || typeof pid !== 'number' || pid <= 0) return
      try {
        // Raising only the game above NORMAL avoids starving launcher UI, overlay, and local Yggdrasil I/O.
        os.setPriority(pid, os.constants.priority.PRIORITY_ABOVE_NORMAL)
      } catch {
        // Best-effort: non-fatal if OS/sandbox restricts process priority changes
      }
    })
  }).catch((e) => {
    warn('Failed to attach Windows process priority optimization: %o', e)
  })

  const info = await app.host.getGPUInfo('basic').catch(() => undefined) as any
  const gpus = info?.gpuDevice?.filter((v: any) => v?.vendorId !== 5140)
    .map((v: any) => v.vendorId) || []
  if (gpus.length < 2) {
    log(`Detected GPUs: [${gpus.join(', ')}]`)
    return
  }

  log(`Detected GPUs [${gpus.join(', ')}]. Ensuring Minecraft JVM uses high performance GPU`)

  const verifiedJavaPaths = new Set<string>()

  launchServicePromise.then((servi) => {
    servi.registerMiddleware({
      name: 'gpu-optimization',
      async onBeforeLaunch(input, payload) {
        if (payload.side === 'server') return
        const javaPath = payload.options.javaPath
        if (!javaPath || verifiedJavaPaths.has(javaPath)) return
        const settings = await app.registry.get(kSettings)
        if (!settings.enableDedicatedGPUOptimization) return

        const currentResult = await queryGPUStatus(javaPath).catch(() => undefined)
        if (!shouldUpdateWindowsGpuPreference(currentResult)) {
          verifiedJavaPaths.add(javaPath)
          log(`JVM GPU setting already high performance: ${javaPath}`)
          return
        }

        try {
          await addRegistryKey(javaPath, WindowsGpuPerformanceType.HIGH_PERFORMANCE)
          verifiedJavaPaths.add(javaPath)
          log(`Assigned Minecraft JVM to high performance GPU: ${javaPath}`)
        } catch (e) {
          if (e instanceof Error) {
            e.name = 'GPUOptimizationError'
            error(e)
          } else {
            error(new AnyError('GPUOptimizationError', 'Failed to assign Minecraft JVM to high performance GPU', { cause: e }))
          }
        }
      },
    })
  }).catch((e) => {
    warn('Failed to attach Windows GPU preference middleware: %o', e)
  })
}

function queryGPUStatus(javaPath: string) {
  return new Promise<string>((resolve, reject) => {
    execFile('reg', ['query', WINDOWS_GPU_PREFERENCES_REGISTRY_KEY, '/v', javaPath], { windowsHide: true }, (err, out, stderr) => {
      if (err) {
        reject(new Error(stderr || err.message))
      } else {
        resolve(out)
      }
    })
  })
}

function addRegistryKey(javaPath: string, type: WindowsGpuPerformanceType) {
  return new Promise<string>((resolve, reject) => {
    // HKCU UserGpuPreferences is user-writable; running reg.exe directly avoids UAC prompt failures.
    execFile('reg', buildWindowsGpuPreferenceAddArgs(javaPath, type), { windowsHide: true }, (err, out, stderr) => {
      if (err) {
        reject(new Error(stderr || err.message))
      } else {
        resolve(out)
      }
    })
  })
}
