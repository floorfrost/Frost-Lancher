import { runRendererAction, withRendererAction, type RendererActionScope } from '@/rendererAction'
import { isRuntimeServiceError, trackRendererException } from '@/telemetry'
import { AnyError, getErrorMessage, isDownloadError } from '@/util/error'
import type { JavaVersion, ResolvedVersion } from '@xmcl/core'
import type { InstallIssue } from '@xmcl/installer'
import { getAutoSelectedJava, InstanceServiceKey, JavaRecord, VersionInstallServiceKey } from '@xmcl/runtime-api'
import { Mutex } from 'async-mutex'
import { InjectionKey, Ref, ShallowRef } from 'vue'
import { InstanceResolveVersion } from './instanceVersion'
import { useNotifier } from './notifier'
import { useService } from './service'
import { Instance, PartialRuntimeVersions, RuntimeVersions } from '@xmcl/instance'
import { useInstanceLoading } from './instanceLoading'

export interface InstanceInstallInstruction extends InstallIssue {
  instance: string
  runtime: PartialRuntimeVersions
  java?: JavaVersion
  version: string
  resolvedVersion?: string
}

export const kInstanceVersionInstall = Symbol('InstanceVersionInstall') as InjectionKey<
  ReturnType<typeof useInstanceVersionInstallInstruction>
>
const kAbort = Symbol('Aborted')

function getLoaderType(runtime: PartialRuntimeVersions) {
  if (runtime.neoForged) return 'neoforge'
  if (runtime.forge) return 'forge'
  if (runtime.fabricLoader) return 'fabric'
  if (runtime.quiltLoader) return 'quilt'
  if (runtime.optifine) return 'optifine'
  if (runtime.labyMod) return 'labymod'
  return 'vanilla'
}

export function getJavaPathOrInstall(
  instances: Instance[],
  javas: JavaRecord[],
  resolved: ResolvedVersion,
  instance: string,
) {
  const inst = instances.find((i) => i.path === instance)
  if (inst?.java) {
    return inst.java
  }
  const selected = getAutoSelectedJava(
    javas,
    inst?.runtime.minecraft ?? resolved.minecraftVersion,
    inst?.runtime.forge,
    resolved,
  )
  return selected.java?.path ?? selected.javaVersion
}

function useInstanceVersionInstall() {
  const { install: installVersion } = useService(VersionInstallServiceKey)

  async function install(
    runtime: PartialRuntimeVersions,
    instancePath = '',
    selectedVersion = '',
    parentAction?: RendererActionScope,
  ) {
    return runRendererAction(
      parentAction,
      'user_action.instance.install',
      async (action) => {
        try {
          const result = await action.run(() =>
            installVersion({
              type: 'instance',
              instancePath,
              runtime,
              selectedVersion,
            }),
          )
          console.log('[install-plan]', result)
          return result.version
        } catch (e) {
          if (isRuntimeServiceError(e)) {
            throw e
          }
          const exception =
            e instanceof Error
              ? e
              : new AnyError(
                  'InstallMinecraftClientError',
                  getErrorMessage(e),
                  undefined,
                  e && typeof e === 'object' && !Array.isArray(e) ? e : undefined,
                )
          if (exception.name === 'Error') {
            exception.name = 'InstallMinecraftClientError'
          }
          void trackRendererException(exception)
          throw exception
        }
      },
      {
        'game.side': 'client',
        'loader.type': getLoaderType(runtime),
      },
    )
  }

  async function installServer(
    runtime: RuntimeVersions,
    path: string,
    parentAction?: RendererActionScope,
  ) {
    return runRendererAction(
      parentAction,
      'user_action.instance.install',
      (action) => action.run(() => installVersion({ type: 'server', runtime, path })),
      {
        'game.side': 'server',
        'loader.type': getLoaderType(runtime),
      },
    )
  }

  return {
    install,
    installServer,
  }
}

export function useInstanceVersionInstallInstruction(
  path: Ref<string>,
  instances: Ref<Instance[]>,
  resolvedVersion: Ref<InstanceResolveVersion | undefined>,
  refreshResolvedVersion: () => void,
  javas: Ref<JavaRecord[]>,
) {
  const { diagnose } = useService(VersionInstallServiceKey)
  const { editInstance } = useService(InstanceServiceKey)
  const { notify } = useNotifier()
  const { t } = useI18n()

  const { install, installServer } = useInstanceVersionInstall()

  let abortController = new AbortController()
  const instruction: ShallowRef<InstanceInstallInstruction | undefined> = shallowRef(undefined)
  const { begin: beginLoading, isLoading: loading } = useInstanceLoading(path)

  const instanceLock: Record<string, Mutex> = {}

  async function update(
    version: InstanceResolveVersion | undefined,
    jres: JavaRecord[] = javas.value,
    action?: RendererActionScope,
  ) {
    if (!version) return
    const loadingInstance = version.instance
    const endLoading = beginLoading(loadingInstance)
    abortController.abort()
    abortController = new AbortController()
    const timeStart = performance.now()
    try {
      const lock = getInstanceLock(path.value)
      await lock.runExclusive(async () => {
        try {
          const _path = version.instance
          const _selectedVersion = version.version
          const runtiems = { ...version.requirements }
          const resolved = 'id' in version ? { ...version } : undefined
          if (_path !== path.value) {
            return
          }
          console.log(
            '[installProfile]',
            'start to get install profile',
            'resolved:',
            resolved ? resolved.id : 'unresolved',
          )
          const result = await getInstallInstruction(
            _path,
            runtiems,
            _selectedVersion,
            resolved,
            jres,
            abortController.signal,
            action,
          )
          console.log(
            '[installProfile]',
            'got install profile',
            'resolved:',
            result.resolvedVersion ? result.resolvedVersion : 'unresolved',
          )
          if (_path !== path.value) {
            return
          }
          instruction.value = result
        } catch (e) {
          if (e === kAbort) {
            return
          }
          // getInstallInstruction can fail when the version is left in an
          // inconsistent state — e.g. the user killed the install/download
          // task mid-way, leaving a partially written or corrupted version.
          // Without a fallback, instruction stays undefined and the launch
          // button's `transition` flag keeps it loading forever. Fall back to a
          // base (unresolved) instruction so the button recovers and the user
          // can retry the install.
          console.error('Failed to compute install instruction', e)
          if (version.instance === path.value) {
            instruction.value = markRaw({
              instance: version.instance,
              runtime: { ...version.requirements },
              version: version.version,
            })
          }
        }
      })
      const timeEnd = performance.now()
      console.log('[installProfile]', 'Full install profile update', timeEnd - timeStart, 'ms')
    } catch (e) {
      if (e === kAbort) {
        const timeEnd = performance.now()
        console.log('[installProfile]', 'Aborted install profile update', timeEnd - timeStart, 'ms')
        return
      }
      throw e
    } finally {
      endLoading()
    }
  }

  function getInstanceLock(path: string) {
    const lock = instanceLock[path]
    if (lock) {
      return lock
    }
    const newLock = new Mutex()
    instanceLock[path] = newLock
    return newLock
  }

  /**
   * @param instance The instance path
   * @param runtime The runtime version
   * @param version The version id selected in instance json
   * @param resolved The resolved version
   * @param javas The java versions
   */
  async function getInstallInstruction(
    instance: string,
    runtime: PartialRuntimeVersions,
    version: string,
    resolved: ResolvedVersion | undefined,
    javas: JavaRecord[],
    abortSignal?: AbortSignal,
    action?: RendererActionScope,
  ): Promise<InstanceInstallInstruction> {
    const result: InstanceInstallInstruction = {
      instance,
      runtime: { ...runtime },
      version,
    }
    if (!resolved) {
      return result
    }

    result.resolvedVersion = resolved.id

    const javaInstallOrPath = getJavaPathOrInstall(instances.value, javas, resolved, instance)
    if (typeof javaInstallOrPath === 'object') {
      result.java = javaInstallOrPath
    }

    const issue = await (action
      ? action.run(() => diagnose({ version: resolved.id, side: 'client' }))
      : diagnose({ version: resolved.id, side: 'client' }))
    if (abortSignal?.aborted) {
      throw kAbort
    }
    Object.assign(result, issue)
    // {
    //   minecraft: runtime.minecraft,
    //   ...parseOptifineVersion(runtime.optifine || issue.optifine),
    // }

    return markRaw(result)
  }

  const fixingInstance = shallowRef<Record<string, boolean>>({})
  function isInstanceFixing(instancePath: string) {
    return fixingInstance.value[instancePath] === true
  }

  function setFixing(instancePath: string, active: boolean) {
    fixingInstance.value = {
      ...fixingInstance.value,
      [instancePath]: active,
    }
  }

  function notifyInstallError(e: unknown, action: RendererActionScope) {
    action.fail(e)
    const err = e as Error
    const code =
      typeof e === 'object' && e && 'code' in e && typeof e.code === 'string'
        ? e.code
        : undefined
    const isPermissionError = code === 'EPERM' || code === 'EACCES'
    const isDiskFull = code === 'ENOSPC'
    const isDownloadFailure = isDownloadError(e)
    const isBackendUnresponsiveError =
      (err?.message?.includes('reply was never sent') ?? false) ||
      (err?.message?.includes('render frame was disposed') ?? false)

    if (err.name && !isPermissionError && !isDiskFull && !isDownloadFailure) {
      if (isBackendUnresponsiveError) {
        err.name = 'LauncherBackendUnresponsiveError'
      } else if (err.name === 'Error') {
        err.name = 'InstallInstallInstructionError'
      }
      void trackRendererException(err)
    }

    if (isBackendUnresponsiveError) {
      notify({
        title: t('errors.InstallBackendUnresponsive.title'),
        body: t('errors.InstallBackendUnresponsive.body'),
        level: 'error',
      })
    } else if (isPermissionError) {
      notify({
        title: t('errors.InstallPermissionDenied.title'),
        body: t('errors.InstallPermissionDenied.body'),
        level: 'error',
      })
    } else if (isDiskFull) {
      notify({
        title: t('errors.DiskIsFull'),
        level: 'error',
      })
    } else if (!isDownloadFailure) {
      notify({
        title: t('errors.InstallInstructionFailed.title'),
        body: t('errors.InstallInstructionFailed.body', {
          name: err?.name ?? 'Error',
          message: err?.message ?? '',
        }),
        level: 'error',
      })
    }
  }

  function isSameRuntime(a: PartialRuntimeVersions, b?: PartialRuntimeVersions) {
    return (
      a.minecraft === b?.minecraft &&
      a.forge === b?.forge &&
      a.fabricLoader === b?.fabricLoader &&
      a.optifine === b?.optifine &&
      a.neoForged === b?.neoForged &&
      a.labyMod === b?.labyMod &&
      a.quiltLoader === b?.quiltLoader
    )
  }

  async function handleInstallInstruction(
    instruction: InstanceInstallInstruction,
    parentAction?: RendererActionScope,
  ) {
    return runRendererAction(
      parentAction,
      'user_action.instance.install',
      async (action) => {
        const commit = (version: string) => {
          const inst = instances.value.find((i) => i.path === instruction.instance)
          if (!isSameRuntime(instruction.runtime, inst?.runtime)) return
          if (instruction.version !== inst?.version) return

          return action.run(() =>
            editInstance({
              instancePath: instruction.instance,
              version,
            }),
          )
        }

        try {
          const version = await install(
            instruction.runtime,
            instruction.instance,
            instruction.version,
            action,
          )
          if (version !== instruction.resolvedVersion) {
            await commit(version)
          }
          if (instruction.assetsIndex) {
            refreshResolvedVersion()
          }
        } catch (e) {
          notifyInstallError(e, action)
        }
      },
      {
        'game.side': 'client',
        'loader.type': getLoaderType(instruction.runtime),
      },
    )
  }

  async function handleDirectInstall(
    instancePath: string,
    runtime: PartialRuntimeVersions,
    parentAction?: RendererActionScope,
  ) {
    return runRendererAction(
      parentAction,
      'user_action.instance.install',
      async (action) => {
        try {
          const version = await install(runtime, instancePath, '', action)
          const inst = instances.value.find((i) => i.path === instancePath)
          if (isSameRuntime(runtime, inst?.runtime) && version && version !== inst?.version) {
            await action.run(() =>
              editInstance({
                instancePath,
                version,
              }),
            )
          }
          refreshResolvedVersion()
        } catch (e) {
          notifyInstallError(e, action)
        }
      },
      {
        'game.side': 'client',
        'loader.type': getLoaderType(runtime),
      },
    )
  }

  async function fix(
    instancePath = path.value,
    parentAction?: RendererActionScope,
    fallbackRuntime?: PartialRuntimeVersions,
  ) {
    const inst = instruction.value
    const matchedInstruction = inst && inst.instance === instancePath ? inst : undefined
    if (!matchedInstruction && !fallbackRuntime) {
      return
    }
    const targetRuntime = matchedInstruction?.runtime ?? fallbackRuntime!
    const last = resolvedVersion.value
    const lock = getInstanceLock(instancePath)
    setFixing(instancePath, true)
    try {
      await runRendererAction(
        parentAction,
        'user_action.instance.repair',
        async (action) => {
          await lock
            .runExclusive(() =>
              matchedInstruction
                ? handleInstallInstruction(matchedInstruction, action)
                : handleDirectInstall(instancePath, targetRuntime, action),
            )
            .catch((error) => {
              action.fail(error)
            })
          if (last === resolvedVersion.value) {
            await update(last, javas.value, action)
          }
          refreshResolvedVersion()
        },
        {
          'loader.type': getLoaderType(targetRuntime),
        },
      )
    } finally {
      setFixing(instancePath, false)
    }
  }

  async function installRuntime(instancePath: string, runtime: RuntimeVersions) {
    const lock = getInstanceLock(instancePath)
    setFixing(instancePath, true)
    try {
      return await withRendererAction(
        'user_action.instance.install',
        (action) =>
          lock.runExclusive(async () => {
            const version = await install(runtime, instancePath, '', action)
            await action.run(() =>
              editInstance({
                instancePath,
                runtime,
                version,
              }),
            )
            refreshResolvedVersion()
            return version
          }),
        {
          'game.side': 'client',
          'loader.type': getLoaderType(runtime),
        },
      )
    } finally {
      setFixing(instancePath, false)
    }
  }

  watch(
    [resolvedVersion, javas],
    ([v]) => {
      instruction.value = undefined
      update(v, javas.value)
    },
    { immediate: true },
  )

  return {
    instruction,
    fix,
    loading,
    getInstanceLock,
    isInstanceFixing,

    getInstallInstruction,
    handleInstallInstruction,

    install,
    installRuntime,
    installServer,
  }
}
