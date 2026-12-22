import { HorizonServiceKey, LaunchServiceKey } from '@xmcl/runtime-api'
import type { HorizonService, LaunchService } from '@xmcl/runtime-api'
import { hasInjectionContext, inject, InjectionKey, onScopeDispose, shallowRef } from 'vue'
import { RendererCommandHost, useRendererCommandHost } from './commandHost'
import { kServiceFactory, useService } from './service'

export const kInstanceLaunchCoordinator: InjectionKey<ReturnType<typeof useInstanceLaunchCoordinator>> = Symbol('InstanceLaunchCoordinator')

export function useInstanceLaunchCoordinator(
  commandHost: RendererCommandHost = useRendererCommandHost(),
  launchService: LaunchService = useService(LaunchServiceKey),
  horizonService: HorizonService | undefined = hasInjectionContext()
    ? inject(kServiceFactory, undefined)?.getService(HorizonServiceKey)
    : undefined,
) {
  const operations = new Map<string, Promise<unknown>>()
  const processInstances = new Map<string, string>()
  const exitedBeforeInitialization = new Set<number>()
  const exitedHorizonBeforeInit = new Set<number>()
  let initialized = false
  let horizonInitialized = false
  const launchingInstances = shallowRef<Record<string, boolean>>({})
  const runningInstances = shallowRef<Record<string, number>>({})

  const javaKey = (pid: number) => `java:${pid}`
  const horizonKey = (pid: number) => `horizon:${pid}`

  function isLaunching(instancePath: string) {
    return launchingInstances.value[instancePath] === true
  }

  function isRunning(instancePath: string) {
    return (runningInstances.value[instancePath] ?? 0) > 0
  }

  function markRunning(instancePath: string, key: string) {
    if (processInstances.has(key)) return
    processInstances.set(key, instancePath)
    runningInstances.value = {
      ...runningInstances.value,
      [instancePath]: (runningInstances.value[instancePath] ?? 0) + 1,
    }
  }

  function markStopped(key: string) {
    const instancePath = processInstances.get(key)
    if (!instancePath) return
    processInstances.delete(key)
    const count = (runningInstances.value[instancePath] ?? 1) - 1
    const next = { ...runningInstances.value }
    if (count > 0) {
      next[instancePath] = count
    } else {
      delete next[instancePath]
    }
    runningInstances.value = next
  }

  const onMinecraftStart = ({ pid, gameDirectory }: { pid: number; gameDirectory: string }) => {
    exitedBeforeInitialization.delete(pid)
    markRunning(gameDirectory, javaKey(pid))
  }
  const onMinecraftExit = ({ pid }: { pid: number }) => {
    if (!initialized && !processInstances.has(javaKey(pid))) exitedBeforeInitialization.add(pid)
    markStopped(javaKey(pid))
  }
  launchService.on('minecraft-start', onMinecraftStart)
  launchService.on('minecraft-exit', onMinecraftExit)
  void launchService.getGameProcesses().then((processes) => {
    for (const process of processes) {
      if (exitedBeforeInitialization.has(process.pid)) continue
      markRunning(process.options.gameDirectory, javaKey(process.pid))
    }
  }).catch(console.error).finally(() => {
    initialized = true
    exitedBeforeInitialization.clear()
  })

  const onHorizonStart = ({ pid, instancePath }: { pid: number; instancePath: string }) => {
    exitedHorizonBeforeInit.delete(pid)
    markRunning(instancePath, horizonKey(pid))
  }
  const onHorizonExit = ({ pid, instancePath }: { pid?: number; instancePath: string }) => {
    if (typeof pid === 'number') {
      if (!horizonInitialized && !processInstances.has(horizonKey(pid))) {
        exitedHorizonBeforeInit.add(pid)
      }
      markStopped(horizonKey(pid))
      return
    }
    for (const [key, path] of processInstances.entries()) {
      if (key.startsWith('horizon:') && path === instancePath) {
        markStopped(key)
      }
    }
  }
  if (horizonService) {
    horizonService.on('horizon-start', onHorizonStart)
    horizonService.on('horizon-exit', onHorizonExit)
    if (typeof horizonService.getRunningProcesses === 'function') {
      void horizonService.getRunningProcesses().then((processes) => {
        for (const process of processes) {
          if (exitedHorizonBeforeInit.has(process.pid)) continue
          markRunning(process.instancePath, horizonKey(process.pid))
        }
      }).catch(console.error).finally(() => {
        horizonInitialized = true
        exitedHorizonBeforeInit.clear()
      })
    } else {
      horizonInitialized = true
    }
  }

  onScopeDispose(() => {
    launchService.removeListener('minecraft-start', onMinecraftStart)
    launchService.removeListener('minecraft-exit', onMinecraftExit)
    if (horizonService) {
      horizonService.removeListener('horizon-start', onHorizonStart)
      horizonService.removeListener('horizon-exit', onHorizonExit)
    }
  })

  function launch(instancePath: string, runner?: () => Promise<unknown>) {
    const existed = operations.get(instancePath)
    if (existed) return existed

    launchingInstances.value = { ...launchingInstances.value, [instancePath]: true }
    const operation = (runner ? runner() : commandHost.dispatch('instance.launch', { instance: instancePath }))
      .then((pid) => {
        if (typeof pid === 'number') markRunning(instancePath, javaKey(pid))
        return pid
      })
      .finally(() => {
        if (operations.get(instancePath) === operation) {
          operations.delete(instancePath)
          const next = { ...launchingInstances.value }
          delete next[instancePath]
          launchingInstances.value = next
        }
      })
    operations.set(instancePath, operation)
    return operation
  }

  return {
    isLaunching,
    isRunning,
    launch,
    launchingInstances,
    runningInstances,
  }
}