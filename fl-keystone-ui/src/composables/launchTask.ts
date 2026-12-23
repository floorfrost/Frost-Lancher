import { injection } from '@/util/inject'
import { computed, type InjectionKey, type Ref } from 'vue'
import { type Instance, type PartialRuntimeVersions } from '@xmcl/instance'
import { Tasks, TaskState } from '@xmcl/runtime-api'
import { kTaskManager } from './taskManager'

export const kLaunchTask: InjectionKey<ReturnType<typeof useLaunchTask>> = Symbol('LaunchTask')

export interface LaunchTaskAggregate {
  activeTask: Tasks | undefined
  progress: number
  total: number
  percent: number | undefined
  indeterminate: boolean
  speed: number
}

export function isMatchingLaunchTask(
  task: Tasks,
  path: string,
  version: PartialRuntimeVersions,
  localVersion: string | undefined,
): boolean {
  if (!path) return false

  if (task.type === 'installJre') {
    return true
  }
  if (task.type === 'installVersion' || task.type === 'reinstall') {
    return Boolean(task.version) && (task.version === version.minecraft || (Boolean(localVersion) && task.version === localVersion))
  }
  if (task.type === 'installLibraries') {
    return true
  }
  if (task.type === 'installAssets') {
    return Boolean(task.version) && (
      task.version === version.minecraft ||
      (Boolean(localVersion) && task.version === localVersion) ||
      (Boolean(version.minecraft) && task.version === version.minecraft.substring(version.minecraft.lastIndexOf('.')))
    )
  }
  if (task.type === 'installForge') {
    return (
      (Boolean(version.forge) && task.version === version.forge) ||
      (Boolean(version.minecraft) && task.mcversion === version.minecraft)
    )
  }
  if (task.type === 'installNeoForge') {
    return (
      (Boolean(version.neoForged) && task.version === version.neoForged) ||
      (Boolean(version.minecraft) && task.minecraft === version.minecraft)
    )
  }
  if (task.type === 'installLabyMod') {
    return Boolean(version.labyMod) && task.version === version.labyMod
  }
  if (task.type === 'installOptifine') {
    return Boolean(version.optifine) && task.version === version.optifine
  }
  if (task.type === 'installProfile') {
    return Boolean(localVersion) && task.version === localVersion
  }
  if (task.type === 'installFabric') {
    return Boolean(version.minecraft) && task.minecraft === version.minecraft
  }
  if (task.type === 'installQuilt') {
    return Boolean(version.minecraft) && task.minecraft === version.minecraft
  }
  if (task.type === 'installInstance') {
    return task.instancePath === path
  }
  if (task.type === 'installHorizon' || task.type === 'prepareHorizon') {
    return !version.horizon || task.tag === version.horizon
  }
  return false
}

export function computeLaunchTaskAggregate(runningTasks: readonly Tasks[]): LaunchTaskAggregate {
  if (runningTasks.length === 0) {
    return {
      activeTask: undefined,
      progress: 0,
      total: -1,
      percent: undefined,
      indeterminate: false,
      speed: 0,
    }
  }

  let sumProgress = 0
  let sumTotal = 0
  let speed = 0
  let hasDeterminate = false
  let activeDownloadingSubtask: Tasks | undefined
  let activeDownloadingAny: Tasks | undefined
  let activeSubtask: Tasks | undefined

  for (const t of runningTasks) {
    const p = t.progress
    if (p && typeof p === 'object' && typeof p.total === 'number' && p.total > 0) {
      const done = Math.max(0, Math.min(p.total, p.progress ?? 0))
      sumProgress += done
      sumTotal += p.total
      hasDeterminate = true
      if ('speed' in p && typeof p.speed === 'number' && p.speed > 0) {
        speed += p.speed
      }
      if (done < p.total) {
        if (t.type !== 'installVersion' && !activeDownloadingSubtask) {
          activeDownloadingSubtask = t
        }
        if (!activeDownloadingAny) {
          activeDownloadingAny = t
        }
      }
    }
    if (t.type !== 'installVersion' && !activeSubtask) {
      activeSubtask = t
    }
  }

  const activeTask =
    activeDownloadingSubtask ??
    activeDownloadingAny ??
    activeSubtask ??
    runningTasks[0]

  const progress = hasDeterminate ? sumProgress : 0
  const total = hasDeterminate && sumTotal > 0 ? sumTotal : -1
  const percent =
    hasDeterminate && sumTotal > 0
      ? Math.min(100, Math.max(0, Math.round((sumProgress / sumTotal) * 100)))
      : undefined

  return {
    activeTask,
    progress,
    total,
    percent,
    indeterminate: !hasDeterminate || sumTotal <= 0,
    speed,
  }
}

export function useLaunchTask(path: Ref<string>, version: Ref<Instance['runtime']>, localVersion: Ref<string | undefined>) {
  const { tasks, cancel: cancelTask } = injection(kTaskManager)

  const runningTasks = computed(() =>
    tasks.value.filter(
      (task) =>
        task.state === TaskState.Running &&
        isMatchingLaunchTask(task, path.value, version.value, localVersion.value),
    ),
  )

  const aggregate = computed(() => computeLaunchTaskAggregate(runningTasks.value))

  return {
    task: computed(() => aggregate.value.activeTask),
    runningTasks,
    progress: computed(() => aggregate.value.progress),
    total: computed(() => aggregate.value.total),
    percent: computed(() => aggregate.value.percent),
    indeterminate: computed(() => aggregate.value.indeterminate),
    speed: computed(() => aggregate.value.speed),
    status: computed(() => (runningTasks.value.length > 0 ? TaskState.Running : undefined)),
    cancel: () => {
      for (const running of runningTasks.value) {
        cancelTask(running)
      }
    },
  }
}
