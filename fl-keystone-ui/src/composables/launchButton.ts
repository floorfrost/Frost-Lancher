import { injection } from '@/util/inject'
import { runLaunchButtonPreflight } from './launchButtonPreflight'
import { isBedrockInstance, isHorizonInstance } from '@xmcl/instance'
import { InjectionKey } from 'vue'
import { useDialog } from './dialog'
import { kInstance } from './instance'
import { kInstanceFiles } from './instanceFiles'
import { kInstanceJava } from './instanceJava'
import { kInstanceJavaDiagnose } from './instanceJavaDiagnose'
import { kInstanceLaunch } from './instanceLaunch'
import { kInstanceVersion } from './instanceVersion'
import { useInstanceLaunchMenuItems } from './instanceLaunchMenuItems'
import { kInstanceVersionInstall } from './instanceVersionInstall'
import { LaunchStatusDialogKey } from './launch'
import { kUserContext } from './user'
import { kLaunchTask } from './launchTask'
import { TaskState, BedrockServiceKey, HorizonServiceKey, type Tasks } from '@xmcl/runtime-api'
import { getErrorMessage } from '@/util/error'
import { useNotifier } from './notifier'
import { useService } from './service'
import { useTask } from './task'
import { withRendererAction, type RendererActionScope } from '@/rendererAction'
import { useHasMinecraftLicense } from './minecraftLicense'

export interface LaunchMenuItem {
  title: string
  description: string
  noDisplay?: boolean
  icon?: string
  rightIcon?: string
  color?: string
  onClick?: () => void
}

export interface LaunchInstallProgress {
  active: boolean
  indeterminate: boolean
  percent?: number
  progressBytes: number
  totalBytes: number
  speed: number
  task?: Tasks
  preparingLabel: string
  canCancel: boolean
}

export const kLaunchButton: InjectionKey<ReturnType<typeof useLaunchButton>> =
  Symbol('LaunchButton')

export function useLaunchButton() {
  const { show: showLaunchStatusDialog } = useDialog(LaunchStatusDialogKey)

  const { path } = injection(kInstance)
  const { instance } = injection(kInstance)
  const { hasMinecraftLicense } = useHasMinecraftLicense()
  const isBedrock = computed(() => isBedrockInstance(instance.value))
  const isHorizon = computed(() => isHorizonInstance(instance.value))
  const horizonLocked = computed(() => isHorizon.value && !hasMinecraftLicense.value)

  const {
    getInstallation,
    install: installBedrock,
    isRunning: isRunningBedrock,
    killGame: killBedrock,
  } = useService(BedrockServiceKey)
  const {
    getInstalledBuilds: getHorizonBuilds,
    isResourcesPrepared: isHorizonPrepared,
    prepareResources: prepareHorizonResources,
    isRunning: isHorizonRunning,
    kill: killHorizon,
    on: onHorizonEvent,
    removeListener: offHorizonEvent,
  } = useService(HorizonServiceKey)
  const bedrockInstalled = ref(true)
  const checkingBedrock = ref(false)
  const bedrockGameRunning = ref(false)
  const horizonReady = ref(false)
  const checkingHorizon = ref(false)
  const horizonGameRunning = ref(false)

  async function checkHorizonInstallation() {
    if (!isHorizon.value) return
    checkingHorizon.value = true
    try {
      const tag = instance.value.runtime.horizon || 'nightly'
      const builds = await getHorizonBuilds()
      const matched = builds.find((b) => b.tag === tag) ?? (tag === 'nightly' ? builds[0] : undefined)
      if (!matched) {
        horizonReady.value = false
      } else {
        horizonReady.value = matched.prepared || (await isHorizonPrepared(matched.tag))
      }
    } catch {
      horizonReady.value = false
    } finally {
      checkingHorizon.value = false
    }
  }

  async function updateHorizonRunningStatus() {
    if (!isHorizon.value || !path.value) {
      horizonGameRunning.value = false
      return
    }
    try {
      const running = await isHorizonRunning(path.value)
      if (horizonGameRunning.value && !running) {
        windowController.show()
      }
      horizonGameRunning.value = running
    } catch {
      horizonGameRunning.value = false
    }
  }

  async function checkBedrockInstallation() {
    if (!isBedrock.value) return
    checkingBedrock.value = true
    try {
      const status = await getInstallation()
      bedrockInstalled.value = status.installed
    } catch {
      bedrockInstalled.value = false
    } finally {
      checkingBedrock.value = false
    }
  }

  async function updateBedrockRunningStatus() {
    if (!isBedrock.value) {
      bedrockGameRunning.value = false
      return
    }
    try {
      const running = await isRunningBedrock()
      if (bedrockGameRunning.value && !running) {
        windowController.show()
      }
      bedrockGameRunning.value = running
    } catch {
      bedrockGameRunning.value = false
    }
  }

  let checkInterval: any = null

  watch(
    instance,
    () => {
      checkBedrockInstallation()
      updateBedrockRunningStatus()
      checkHorizonInstallation()
      updateHorizonRunningStatus()
    },
    { immediate: true },
  )

  let horizonCheckInterval: any = null
  watch(
    isHorizon,
    (active) => {
      if (horizonCheckInterval) {
        clearInterval(horizonCheckInterval)
        horizonCheckInterval = null
      }
      if (active) {
        updateHorizonRunningStatus()
        horizonCheckInterval = setInterval(updateHorizonRunningStatus, 2000)
      } else {
        horizonGameRunning.value = false
      }
    },
    { immediate: true },
  )

  const handleHorizonExit = ({ instancePath }: { instancePath: string }) => {
    if (instancePath === path.value) {
      horizonGameRunning.value = false
      windowController.show()
    }
  }
  onHorizonEvent('horizon-exit', handleHorizonExit)

  watch(
    isBedrock,
    (active) => {
      if (checkInterval) {
        clearInterval(checkInterval)
        checkInterval = null
      }
      if (active) {
        updateBedrockRunningStatus()
        checkInterval = setInterval(updateBedrockRunningStatus, 2000)
      } else {
        bedrockGameRunning.value = false
      }
    },
    { immediate: true },
  )

  onBeforeUnmount(() => {
    if (checkInterval) {
      clearInterval(checkInterval)
    }
    if (horizonCheckInterval) {
      clearInterval(horizonCheckInterval)
    }
    offHorizonEvent('horizon-exit', handleHorizonExit)
  })

  const {
    task: horizonInstallTask,
    progress: horizonInstallProgress,
    total: horizonInstallTotal,
  } = useTask((t) => t.type === 'installHorizon')
  const {
    task: horizonPrepareTask,
    progress: horizonPrepareProgress,
    total: horizonPrepareTotal,
  } = useTask((t) => t.type === 'prepareHorizon')
  const isHorizonBusy = computed(() => horizonInstallTask.value !== undefined || horizonPrepareTask.value !== undefined)
  const horizonProgressPct = computed(() => {
    if (horizonPrepareTask.value && horizonPrepareTotal.value > 0) {
      return Math.round((horizonPrepareProgress.value / horizonPrepareTotal.value) * 100)
    }
    if (horizonInstallTask.value && horizonInstallTotal.value > 0) {
      return Math.round((horizonInstallProgress.value / horizonInstallTotal.value) * 100)
    }
    return 0
  })

  watch(isHorizonBusy, (busy) => {
    if (!busy) {
      checkHorizonInstallation()
    }
  })

  const {
    task: installTask,
    progress: bedrockInstallProgress,
    total: installTotal,
  } = useTask((t) => t.type === 'installBedrock')
  const isInstalling = computed(() => installTask.value !== undefined)
  const installPercentage = computed(() => {
    if (installTotal.value > 0) {
      return Math.round((bedrockInstallProgress.value / installTotal.value) * 100)
    }
    return 0
  })

  watch(isInstalling, (v) => {
    if (!v) {
      checkBedrockInstallation()
    }
  })

  const { status: javaStatus, isValidating: refreshingJava } = injection(kInstanceJava)
  const { isValidating: refreshingFiles } = injection(kInstanceFiles)
  const { userProfile } = injection(kUserContext)

  const {
    fix: fixVersionIssues,
    instruction,
    loading: loadingVersionIssues,
    isInstanceFixing,
  } = injection(kInstanceVersionInstall)
  const { issue: javaIssue } = injection(kInstanceJavaDiagnose)
  const { isValidating: isRefreshingVersion } = injection(kInstanceVersion)
  const { launch, launching, gameProcesses, count, abort } = injection(kInstanceLaunch)
  const {
    status,
    cancel,
    task: activeLaunchTask,
    progress: launchTaskProgress,
    total: launchTaskTotal,
    percent: launchTaskPercent,
    indeterminate: launchTaskIndeterminate,
    speed: launchTaskSpeed,
  } = injection(kLaunchTask)
  const { instanceInstallStatus, isResumingInstall } = injection(kInstanceFiles)

  const fixingInstance = computed(() => isInstanceFixing(path.value))
  const resumingFiles = computed(() => isResumingInstall(path.value) ?? false)
  const { launchMenuItems, issues, fixInstanceFileIssue, loadingInstanceFiles } =
    useInstanceLaunchMenuItems()

  const noUserLaunched = computed(() => {
    return gameProcesses.value.every(
      (p) => p.options.user.selectedProfile !== userProfile.value.selectedProfile,
    )
  })
  const hasGameRunning = computed(() => count.value > 0)
  const hasTaskRunning = computed(() => status.value === TaskState.Running)

  const { t, locale } = useI18n()

  const installProgress = computed<LaunchInstallProgress>(() => {
    if (isHorizon.value && isHorizonBusy.value) {
      const tTask = horizonPrepareTask.value ?? horizonInstallTask.value
      const totalBytes = horizonPrepareTask.value ? horizonPrepareTotal.value : horizonInstallTotal.value
      const progressBytes = horizonPrepareTask.value ? horizonPrepareProgress.value : horizonInstallProgress.value
      const hasTotal = totalBytes > 0
      return {
        active: true,
        indeterminate: !hasTotal,
        percent: hasTotal ? Math.min(100, Math.max(0, horizonProgressPct.value)) : undefined,
        progressBytes: Math.max(0, progressBytes),
        totalBytes,
        speed: 0,
        task: tTask,
        preparingLabel: t('launch.preparingInstall'),
        canCancel: false,
      }
    }
    if (isBedrock.value && isInstalling.value) {
      const hasTotal = installTotal.value > 0
      return {
        active: true,
        indeterminate: !hasTotal,
        percent: hasTotal ? Math.min(100, Math.max(0, installPercentage.value)) : undefined,
        progressBytes: Math.max(0, bedrockInstallProgress.value),
        totalBytes: installTotal.value,
        speed: 0,
        task: installTask.value,
        preparingLabel: t('launch.preparingInstall'),
        canCancel: false,
      }
    }
    if (hasTaskRunning.value || fixingInstance.value || resumingFiles.value) {
      const running = hasTaskRunning.value
      return {
        active: true,
        indeterminate: !running || launchTaskIndeterminate.value,
        percent: running ? launchTaskPercent.value : undefined,
        progressBytes: running ? launchTaskProgress.value : 0,
        totalBytes: running ? launchTaskTotal.value : -1,
        speed: running ? launchTaskSpeed.value : 0,
        task: running ? activeLaunchTask.value : undefined,
        preparingLabel: t('launch.preparingInstall'),
        canCancel: running,
      }
    }
    return {
      active: false,
      indeterminate: false,
      percent: undefined,
      progressBytes: 0,
      totalBytes: -1,
      speed: 0,
      task: undefined,
      preparingLabel: '',
      canCancel: false,
    }
  })
  const { notify } = useNotifier()
  const transition = computed(() => {
    const currentPath = path.value
    return (
      currentPath !== instruction.value?.instance ||
      currentPath !== instanceInstallStatus.value?.instance ||
      currentPath !== javaStatus.value?.instance
    )
  })

  const launchButtonFacade = shallowRef<{
    text: string
    color: string
    icon?: string
    leftIcon?: string
    right?: boolean
    menu?: LaunchMenuItem[]
    actionName?: string
    onClick: (instancePath: string, action?: RendererActionScope) => void | Promise<void>
  }>({
    text: t('launch.launch'),
    color: 'primary',
    leftIcon: 'play_arrow',
    actionName: 'user_action.minecraft.launch',
    onClick: async (instancePath, action) => {
      await fixInstanceFileIssue(instancePath, action)
      if (path.value !== instancePath) return
      if (javaIssue.value) {
        showLaunchStatusDialog({ javaIssue: javaIssue.value })
      } else {
        await launch('client', undefined, action)
        showLaunchStatusDialog()
      }
    },
  })

  watch(
    [
      launching,
      hasGameRunning,
      noUserLaunched,
      hasTaskRunning,
      fixingInstance,
      resumingFiles,
      launchTaskPercent,
      issues,

      javaIssue,
      locale,
      isBedrock,
      bedrockInstalled,
      isHorizon,
      horizonLocked,
      horizonReady,
      isHorizonBusy,
      horizonProgressPct,
      horizonGameRunning,
      isInstalling,
      installPercentage,
      bedrockGameRunning,
      // Rebuild the facade when the diagnosis items themselves change (e.g. the
      // unresolved-file count drops from 3 to 1). The `issues` bitmask stays
      // the same in that case, so without this the cached `menu` text is stale.
      launchMenuItems,
    ],
    ([launching, hasGameRunning, noUserLaunched, hasTaskRunning, fixingInstance, resumingFiles, taskPercent, issues]) => {
      console.log('update launch button facade')
      if (isHorizon.value) {
        if (launching) {
          launchButtonFacade.value = {
            icon: 'close',
            text: t('launch.cancel'),
            color: 'blue',
            right: true,
            menu: [],
            onClick: () => {
              abort()
            },
          }
        } else if (isHorizonBusy.value) {
          launchButtonFacade.value = {
            text: `${horizonPrepareTask.value ? t('horizon.prepareResources') : t('shared.install')} ${horizonProgressPct.value}%`,
            color: 'primary',
            leftIcon: 'get_app',
            onClick: () => {},
          }
        } else if (horizonGameRunning.value) {
          launchButtonFacade.value = {
            icon: 'close',
            text: t('launch.kill'),
            color: 'blue',
            right: true,
            menu: [],
            onClick: async () => {
              try {
                await killHorizon(path.value)
                await updateHorizonRunningStatus()
              } catch (e) {
                console.error(e)
              }
            },
          }
        } else if (horizonLocked.value) {
          launchButtonFacade.value = {
            text: t('launch.launch'),
            color: 'warning',
            leftIcon: 'lock',
            icon: 'lock',
            menu: [
              {
                title: t('horizon.licenseRequiredTitle'),
                description: t('horizon.onlineAccountLockTooltip'),
                icon: 'lock',
                color: 'warning',
              },
            ],
            onClick: () => {
              notify({
                level: 'warning',
                title: t('horizon.licenseRequiredTitle'),
                body: t('horizon.onlineAccountLockTooltip'),
              })
            },
          }
        } else if (!horizonReady.value) {
          launchButtonFacade.value = {
            text: t('shared.install'),
            color: 'primary',
            leftIcon: 'get_app',
            menu: [
              {
                title: t('horizon.engineTitle'),
                description: t('horizon.installHint', { minecraft: instance.value.runtime.minecraft || '26.4.1' }),
                icon: 'bolt',
              },
            ],
            actionName: 'user_action.instance.install',
            onClick: async (_, action) => {
              const tag = instance.value.runtime.horizon || 'nightly'
              try {
                await (action ? action.run(() => prepareHorizonResources(tag)) : prepareHorizonResources(tag))
                await checkHorizonInstallation()
              } catch (e) {
                notify({ level: 'error', title: t('horizon.installFailed'), body: getErrorMessage(e) })
              }
            },
          }
        } else {
          launchButtonFacade.value = {
            text: t('launch.launch'),
            color: 'primary',
            leftIcon: 'play_arrow',
            menu: [
              {
                title: t('horizon.preparedBadge'),
                description: t('horizon.launchHint'),
                icon: 'rocket_launch',
                color: 'success',
              },
            ],
            actionName: 'user_action.minecraft.launch',
            onClick: async (_, action) => {
              await launch('client', undefined, action)
              await updateHorizonRunningStatus()
            },
          }
        }
        return
      }
      if (isBedrock.value) {
        // Bedrock instances have no Java/version/file install pipeline. Always
        // present a plain launch button (or a cancel button while spawning).
        if (launching) {
          launchButtonFacade.value = {
            icon: 'close',
            text: t('launch.cancel'),
            color: 'blue',
            right: true,
            menu: [],
            onClick: () => {
              abort()
            },
          }
        } else if (isInstalling.value) {
          launchButtonFacade.value = {
            text: `${t('shared.install')} ${installPercentage.value}%`,
            color: 'primary',
            leftIcon: 'get_app',
            onClick: () => {},
          }
        } else if (bedrockGameRunning.value) {
          launchButtonFacade.value = {
            icon: 'close',
            text: t('launch.kill'),
            color: 'blue',
            right: true,
            menu: [],
            onClick: async () => {
              try {
                await killBedrock()
                await updateBedrockRunningStatus()
              } catch (e) {
                console.error(e)
              }
            },
          }
        } else if (!bedrockInstalled.value) {
          launchButtonFacade.value = {
            text: t('shared.install'),
            color: 'primary',
            leftIcon: 'get_app',
            actionName: 'user_action.instance.install',
            onClick: async (_, action) => {
              try {
                await (action ? action.run(() => installBedrock()) : installBedrock())
                await (action
                  ? action.run(() => checkBedrockInstallation())
                  : checkBedrockInstallation())
              } catch (e) {
                console.error(e)
              }
            },
          }
        } else {
          launchButtonFacade.value = {
            text: t('launch.launch'),
            color: 'primary',
            leftIcon: 'play_arrow',
            actionName: 'user_action.minecraft.launch',
            onClick: async (_, action) => {
              await launch('client', undefined, action)
            },
          }
        }
        return
      }
      if (hasTaskRunning || fixingInstance || resumingFiles) {
        const pct = hasTaskRunning ? taskPercent : undefined
        launchButtonFacade.value = {
          icon: hasTaskRunning ? 'pause' : 'get_app',
          text:
            pct !== undefined
              ? t('launch.installingPercent', { percent: pct })
              : `${t('launch.installing')}...`,
          color: 'blue',
          onClick: () => {
            if (hasTaskRunning) cancel()
          },
        }
      } else if (launching) {
        launchButtonFacade.value = {
          icon: 'close',
          text: t('launch.cancel'),
          color: 'blue',
          right: true,
          menu: [],
          onClick: () => {
            abort()
          },
        }
      } else if (hasGameRunning) {
        if (noUserLaunched) {
          launchButtonFacade.value = {
            text: t('launch.launch'),
            color: !javaIssue.value ? 'primary' : 'primary darken-1',
            leftIcon: 'play_arrow',
            actionName: 'user_action.minecraft.launch',
            onClick: async (instancePath, action) => {
              await fixInstanceFileIssue(instancePath, action)
              if (path.value !== instancePath) return
              if (javaIssue.value) {
                showLaunchStatusDialog({ javaIssue: javaIssue.value })
              } else {
                await launch('client', undefined, action)
                showLaunchStatusDialog()
              }
            },
          }
        } else {
          launchButtonFacade.value = {
            icon: 'close',
            text: t('launch.kill'),
            color: 'blue',
            right: true,
            menu: [],
            onClick: () => {
              showLaunchStatusDialog({ isKill: true })
            },
          }
        }
      } else if (issues) {
        launchButtonFacade.value = {
          icon: 'get_app',
          text: t('shared.install'),
          color: 'blue',
          menu: launchMenuItems.value.filter((i) => !i.noDisplay),
          actionName: 'user_action.instance.repair',
          onClick: async (instancePath, action) => {
            await Promise.allSettled([
              fixVersionIssues(instancePath, action),
              fixInstanceFileIssue(instancePath, action),
            ])
          },
        }
      } else {
        launchButtonFacade.value = {
          text: t('launch.launch'),
          color: !javaIssue.value ? 'primary' : 'primary darken-1',
          leftIcon: 'play_arrow',
          actionName: 'user_action.minecraft.launch',
          onClick: async (instancePath, action) => {
            await fixInstanceFileIssue(instancePath, action)
            if (path.value !== instancePath) return
            if (javaIssue.value) {
              showLaunchStatusDialog({ javaIssue: javaIssue.value })
            } else {
              await launch('client', undefined, action)
              showLaunchStatusDialog()
            }
          },
        }
      }
    },
    {
      immediate: true,
    },
  )

  /**
   * The launch button color.
   */
  const color = computed(() => launchButtonFacade.value.color)
  const icon = computed(() => launchButtonFacade.value.icon)
  const text = computed(() => launchButtonFacade.value.text)
  const loading = computed(
    () =>
      launching.value ||
      (!isHorizon.value &&
        !isBedrock.value &&
        (loadingVersionIssues.value ||
          refreshingFiles.value ||
          refreshingJava.value ||
          isRefreshingVersion.value ||
          loadingInstanceFiles.value ||
          fixingInstance.value)) ||
      checkingBedrock.value ||
      checkingHorizon.value,
  )

  const leftIcon = computed(() => launchButtonFacade.value.leftIcon)
  const menuItems = computed<LaunchMenuItem[]>(() =>
    !isHorizon.value && !isBedrock.value && transition.value ? [] : launchButtonFacade.value.menu || [],
  )

  const listeners = new Set<() => void | Promise<void>>()
  function usePreclickListener(listener: () => void) {
    listeners.add(listener)
    onBeforeUnmount(() => {
      listeners.delete(listener)
    })
  }

  /**
   * The button click listener.
   *
   * 1. User need to login
   * 2. User need to install java
   * 3. User need to install version and files
   *
   * Preclick listeners may reject to abort the launch chain (e.g. the
   * unauthenticated-warning dialog rejects when the user picks "Cancel").
   * Such rejections are intentional and not propagated.
   */
  async function onClick() {
    if (
      !hasTaskRunning.value &&
      (loading.value || (!isHorizon.value && !isBedrock.value && transition.value)) &&
      !launching.value
    ) {
      return
    }
    const instancePath = path.value
    if (!instancePath) return
    if (!await runLaunchButtonPreflight(launching.value && !hasTaskRunning.value, abort, listeners)) return
    if (path.value !== instancePath) return
    const facade = launchButtonFacade.value
    if (facade.actionName) {
      await withRendererAction(
        facade.actionName,
        (action) => Promise.resolve(facade.onClick(instancePath, action)),
        { 'instance.edition': instance.value.edition },
      )
    } else {
      await facade.onClick(instancePath)
    }
  }

  return {
    usePreclickListener,
    count,
    onClick,
    color,
    icon,
    text,
    loading,
    leftIcon,
    horizonLocked,
    menuItems,
    installProgress,
  }
}
