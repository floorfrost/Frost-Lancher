import { computed, onScopeDispose, ref, watch } from 'vue'
import type { InstanceFile } from '@xmcl/instance'
import { InstanceInstallServiceKey, InstanceModsServiceKey } from '@xmcl/runtime-api'
import { useEventListener } from '@vueuse/core'
import { getErrorMessage } from '@/util/error'
function pathBaseName(filePath: string): string {
  return filePath.split(/[\\/]/).pop() || ''
}
import { injection } from '@/util/inject'
import {
  computeFrostClientInstanceUpdate,
  fetchFrostClientManifest,
  type FrostClientManifest,
  type FrostClientModAsset,
  type FrostClientUpdateInfo,
} from './frostClientBundle'
import { kInstance } from './instance'
import { kInstanceModsContext } from './instanceMods'
import { useNotifier } from './notifier'
import { useOneClientOnboarding } from './oneClientOnboarding'
import { useRenderPause, type RenderPauseCoordinatorLike } from './renderPause'
import { useService } from './service'

const CHECK_INTERVAL_MS = 10 * 60 * 1000
const FOCUS_THROTTLE_MS = 60 * 1000

const remoteManifest = ref<FrostClientManifest | undefined>(undefined)
const checking = ref(false)
const updating = ref(false)
const updateError = ref('')
const dialogVisible = ref(false)
const dismissedKeys = ref<Set<string>>(new Set())
const completedKeys = ref<Set<string>>(new Set())

let lastCheckAt = 0
let watcherBound = false

let activeInstancePathRef = ref('')
let activeInstanceNameRef = ref('')
let activeMinecraftVersionRef = ref('')
let activeModsRef = ref<FrostClientUpdateInfo['oldModFiles']>([])
let activeModsValidatingRef = ref(false)
let installInstanceFilesFn: ((options: { path: string; oldFiles: InstanceFile[]; files: InstanceFile[] }) => Promise<void>) | undefined
let uninstallModsFn: ((options: { path: string; files: string[] }) => Promise<void>) | undefined
let revalidateModsFn: (() => void) | undefined
let updateMetadataFn: (() => Promise<void>) | undefined
let notifyFn: ReturnType<typeof useNotifier>['notify'] | undefined
let blockingUiRef = ref(false)

function toInstanceFile(asset: FrostClientModAsset): InstanceFile {
  return {
    path: `mods/${asset.fileName}`,
    hashes: asset.sha1 ? { sha1: asset.sha1 } : {},
    downloads: [asset.url],
    ...(typeof asset.size === 'number' ? { size: asset.size } : {}),
  }
}

export function frostClientDismissKey(info: FrostClientUpdateInfo): string {
  return `${info.instancePath}::${info.targetVersion}::${info.targetAsset.sha1.toLowerCase()}`
}

export const pendingFrostClientUpdate = computed<FrostClientUpdateInfo | undefined>(() => {
  const manifest = remoteManifest.value
  const instancePath = activeInstancePathRef.value
  const mcVersion = activeMinecraftVersionRef.value
  if (!manifest || !instancePath || !mcVersion || activeModsValidatingRef.value) {
    return undefined
  }
  const candidate = computeFrostClientInstanceUpdate({
    instancePath,
    instanceName: activeInstanceNameRef.value,
    minecraftVersion: mcVersion,
    installedMods: activeModsRef.value,
    manifest,
  })
  if (!candidate) return undefined
  if (completedKeys.value.has(frostClientDismissKey(candidate))) return undefined
  return candidate
})

export async function checkFrostClientUpdate(forceRefresh = true): Promise<FrostClientManifest | undefined> {
  if (checking.value) return remoteManifest.value
  const now = Date.now()
  if (!forceRefresh && remoteManifest.value && now - lastCheckAt < FOCUS_THROTTLE_MS) {
    return remoteManifest.value
  }
  checking.value = true
  try {
    const manifest = await fetchFrostClientManifest(undefined, 8000, { forceRefresh })
    remoteManifest.value = manifest
    lastCheckAt = Date.now()
    return manifest
  } catch {
    return remoteManifest.value
  } finally {
    checking.value = false
  }
}

export function openFrostClientUpdatePrompt() {
  if (!pendingFrostClientUpdate.value) return
  updateError.value = ''
  dialogVisible.value = true
}

export function dismissFrostClientUpdatePrompt() {
  if (updating.value) return
  const info = pendingFrostClientUpdate.value
  if (info) {
    const next = new Set(dismissedKeys.value)
    next.add(frostClientDismissKey(info))
    dismissedKeys.value = next
  }
  updateError.value = ''
  dialogVisible.value = false
}

export async function applyFrostClientUpdate(): Promise<boolean> {
  const info = pendingFrostClientUpdate.value
  if (!info || updating.value || !installInstanceFilesFn) return false

  updating.value = true
  updateError.value = ''
  try {
    const oldFiles: InstanceFile[] = info.oldModFiles.map((mod) => {
      const name = mod.fileName || pathBaseName(mod.path)
      const hashes: Record<string, string> = mod.hash ? { sha1: mod.hash } : {}
      return {
        path: `mods/${name}`,
        hashes,
        ...(typeof mod.size === 'number' ? { size: mod.size } : {}),
      }
    })
    const newFiles: InstanceFile[] = [
      toInstanceFile(info.targetAsset),
      ...info.missingDeps.map(toInstanceFile),
    ]

    // Download & commit the updated client first, replacing the previous files safely
    await installInstanceFilesFn({
      path: info.instancePath,
      oldFiles,
      files: newFiles,
    })

    // Ensure every old polyplus jar with a different filename is removed from mods/
    const staleOldPaths = info.oldModFiles
      .map((mod) => mod.path)
      .filter((modPath) => {
        const name = pathBaseName(modPath)
        return Boolean(name) && name !== info.targetAsset.fileName
      })
    if (staleOldPaths.length > 0 && uninstallModsFn) {
      await uninstallModsFn({ path: info.instancePath, files: staleOldPaths }).catch(() => {})
    }

    const nextCompleted = new Set(completedKeys.value)
    nextCompleted.add(frostClientDismissKey(info))
    completedKeys.value = nextCompleted

    await updateMetadataFn?.().catch(() => {})
    revalidateModsFn?.()

    dialogVisible.value = false
    notifyFn?.({
      level: 'success',
      icon: 'system_update',
      title: `Frost Launcher Client v${info.targetVersion} installed`,
      body: `${info.instanceName} · Minecraft ${info.minecraftVersion}`,
    })
    return true
  } catch (err) {
    updateError.value = getErrorMessage(err) || 'Failed to update Frost Launcher Client.'
    return false
  } finally {
    updating.value = false
  }
}

export function useFrostClientUpdateState() {
  return {
    pendingUpdate: pendingFrostClientUpdate,
    dialogVisible,
    checking,
    updating,
    updateError,
    checkNow: checkFrostClientUpdate,
    openPrompt: openFrostClientUpdatePrompt,
    dismiss: dismissFrostClientUpdatePrompt,
    applyUpdate: applyFrostClientUpdate,
  }
}

export function useFrostClientUpdateWatcher(coordinatorOverride?: RenderPauseCoordinatorLike) {
  if (watcherBound) return
  watcherBound = true

  const { shouldPauseRender } = useRenderPause(coordinatorOverride)

  const { instance, path, runtime } = injection(kInstance)
  const { mods, isValidating, revalidate, updateMetadata } = injection(kInstanceModsContext)
  const { installInstanceFiles } = useService(InstanceInstallServiceKey)
  const { uninstall } = useService(InstanceModsServiceKey)
  const { notify } = useNotifier()
  const { isStartupActive, onboardingActive, isBlockingAuthGate } = useOneClientOnboarding()

  installInstanceFilesFn = installInstanceFiles
  uninstallModsFn = uninstall
  revalidateModsFn = revalidate
  updateMetadataFn = updateMetadata
  notifyFn = notify

  watch(
    () => [path.value, instance.value?.name ?? '', runtime.value?.minecraft ?? ''],
    ([p, name, mc]) => {
      activeInstancePathRef.value = p
      activeInstanceNameRef.value = name
      activeMinecraftVersionRef.value = mc
    },
    { immediate: true },
  )

  watch(
    () => mods.value,
    (list) => {
      activeModsRef.value = list.map((m) => ({
        modId: m.modId,
        fileName: m.fileName,
        path: m.path,
        version: m.version,
        hash: m.hash,
        size: m.size,
        enabled: m.enabled,
      }))
    },
    { immediate: true },
  )

  watch(
    () => isValidating.value,
    (val) => {
      activeModsValidatingRef.value = val
    },
    { immediate: true },
  )

  watch(
    () => [isStartupActive.value, onboardingActive.value, isBlockingAuthGate.value],
    ([startup, onboarding, authGate]) => {
      blockingUiRef.value = Boolean(startup || onboarding || authGate)
    },
    { immediate: true },
  )

  watch(
    [pendingFrostClientUpdate, blockingUiRef],
    ([info, blocked]) => {
      if (updating.value) return
      if (!info) {
        if (dialogVisible.value) dialogVisible.value = false
        return
      }
      if (blocked) return
      const key = frostClientDismissKey(info)
      if (!dismissedKeys.value.has(key)) {
        updateError.value = ''
        dialogVisible.value = true
      }
    },
    { immediate: true },
  )

  watch(
    () => path.value,
    (nextPath) => {
      if (!nextPath) return
      void checkFrostClientUpdate(false)
    },
  )

  void checkFrostClientUpdate(true)

  const timer = setInterval(() => {
    if (shouldPauseRender.value) return
    void checkFrostClientUpdate(true)
  }, CHECK_INTERVAL_MS)

  useEventListener('focus', () => {
    if (shouldPauseRender.value) return
    void checkFrostClientUpdate(false)
  })

  onScopeDispose(() => {
    clearInterval(timer)
    watcherBound = false
  })
}
