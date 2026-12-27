import { useService } from '@/composables'
import { injection } from '@/util/inject'
import {
  generateBaseName,
  generateDistinctName,
  getEffectiveInstanceName,
} from '@/util/instanceName'
import {
  InstanceInstallServiceKey,
  InstanceModsServiceKey,
  InstanceOptionsServiceKey,
  InstanceResourcePacksServiceKey,
  InstanceSavesServiceKey,
  InstanceServerInfoServiceKey,
  InstanceServiceKey,
  InstanceShaderPacksServiceKey,
  InstanceThemeServiceKey,
  VersionMetadataServiceKey,
} from '@xmcl/runtime-api'
import {
  type InstanceBackgroundChoice,
  createPresetMediaData,
  getDefaultPresetForInstance,
  invalidateInstanceBackgroundCache,
} from './instanceBackgroundPresets'
import { serialize } from '@/util/theme.v1'
import { getDefaultTheme } from './theme'
import { applyAndroidLowestGraphicsProfile, applyInstanceOptimizationProfile, type PerformanceProfile } from './instanceOptimization'
import { IS_ANDROID } from './platformTarget'
import type { GameProfile } from '@xmcl/user'
import { useLocalStorage } from '@vueuse/core'
import { InjectionKey, Ref, reactive } from 'vue'
import { kLatestMinecraftVersion } from './version'
import { useNotifier } from './notifier'
import { CreateInstanceOptions, Instance, InstanceData, InstanceFile } from '@xmcl/instance'
import { withRendererAction } from '@/rendererAction'
import { getErrorMessage } from '@/util/error'
import {
  DEFAULT_FROST_CLIENT_MANIFEST,
  DEFAULT_FROST_CLIENT_MC_VERSION,
  fetchFrostClientManifest,
  getRecommendedFrostFabricLoader,
  isFrostClientSupportedVersion,
  normalizeFrostClientMcVersion,
  resolveFrostClientBundleFiles,
  type FrostClientManifest,
} from './frostClientBundle'

export type InstanceCreation = ReturnType<typeof useInstanceCreation>

export const kInstanceCreation: InjectionKey<InstanceCreation> = Symbol('CreateOption')

/**
 * Launcher-wide preferences that decide whether a manually created instance
 * should link its `saves` / `resourcepacks` / `shaderpacks` folder to the
 * global shared folder instead of using an ordinary instance-owned directory.
 *
 * These are creation-time defaults for the manual Add Instance form only. They
 * are NOT part of the runtime instance schema and are never applied to imported
 * modpacks/templates.
 */
export interface InstanceCreationLinkPreferences {
  version: number
  saves: boolean
  resourcepacks: boolean
  shaderpacks: boolean
  options: boolean
  servers: boolean
}

const DEFAULT_LINK_PREFERENCES: InstanceCreationLinkPreferences = {
  version: 1,
  saves: false,
  resourcepacks: false,
  shaderpacks: false,
  options: false,
  servers: false,
}

/**
 * The runtime link operations, one per supported shared folder/file. Each
 * mirrors the corresponding local-view link switch (`linkSharedSave` /
 * `linkShared` / `linkGameOptions` / servers `link`), so creation-time links
 * share the exact merge/backup semantics.
 */
export interface InstanceLinkOperations {
  linkSaves: (instancePath: string) => Promise<void>
  linkResourcePacks: (instancePath: string) => Promise<void>
  linkShaderPacks: (instancePath: string) => Promise<void>
  linkOptions: (instancePath: string) => Promise<void>
  linkServers: (instancePath: string) => Promise<void>
}

/**
 * Apply the checked shared-folder links for a freshly created instance.
 *
 * Each link is applied independently and failure-tolerantly: one failing
 * operation neither aborts the others nor claims success. The returned array
 * lists the folders that failed so the caller can report them per folder while
 * leaving the instance usable with an ordinary directory for the failures.
 */
export async function applyInstanceLinkPreferences(
  instancePath: string,
  preferences: Pick<
    InstanceCreationLinkPreferences,
    'saves' | 'resourcepacks' | 'shaderpacks' | 'options' | 'servers'
  >,
  operations: InstanceLinkOperations,
): Promise<string[]> {
  const tasks: Array<{ folder: string; run: () => Promise<void> }> = []
  if (preferences.saves)
    tasks.push({ folder: 'saves', run: () => operations.linkSaves(instancePath) })
  if (preferences.resourcepacks)
    tasks.push({ folder: 'resourcepacks', run: () => operations.linkResourcePacks(instancePath) })
  if (preferences.shaderpacks)
    tasks.push({ folder: 'shaderpacks', run: () => operations.linkShaderPacks(instancePath) })
  if (preferences.options)
    tasks.push({ folder: 'options', run: () => operations.linkOptions(instancePath) })
  if (preferences.servers)
    tasks.push({ folder: 'servers', run: () => operations.linkServers(instancePath) })
  const failed: string[] = []
  for (const task of tasks) {
    try {
      await task.run()
    } catch (e) {
      console.error(e)
      failed.push(task.folder)
    }
  }
  return failed
}

/**
 * Hook to create a general instance
 */
export function useInstanceCreation(gameProfile: Ref<GameProfile>, instances: Ref<Instance[]>) {
  const { createInstance: create } = useService(InstanceServiceKey)
  const { installInstanceFiles, resumeInstanceInstall } = useService(InstanceInstallServiceKey)
  const { linkSharedSave } = useService(InstanceSavesServiceKey)
  const { linkShared: linkSharedResourcePacks } = useService(InstanceResourcePacksServiceKey)
  const { linkShared: linkSharedShaderPacks } = useService(InstanceShaderPacksServiceKey)
  const { linkGameOptions, editGameSetting } = useService(InstanceOptionsServiceKey)
  const { setInstanceTheme, addMedia: addInstanceThemeMedia } = useService(InstanceThemeServiceKey)
  const { installFromMarket } = useService(InstanceModsServiceKey)
  const performanceProfile = ref<PerformanceProfile>('performance')
  const backgroundChoice = ref<InstanceBackgroundChoice>({
    mode: 'auto',
    presetId: '',
    customFilePath: '',
  })
  const selectedOptimizationMods = ref<string[]>(['sodium', 'iris', 'lithium', 'ferrite-core', 'immediatelyfast', 'entityculling'])
  const { link: linkServersList } = useService(InstanceServerInfoServiceKey)
  const { notify } = useNotifier()
  const { t } = useI18n()
  const { release } = injection(kLatestMinecraftVersion)
  watch(release, (v) => {
    if (v && data.runtime.minecraft === '') {
      data.runtime.minecraft = v
    }
  })
  const placeHolderName = computed(() => {
    if (data.edition === 'bedrock') {
      return generateDistinctName(
        'Bedrock',
        instances.value.map((i) => i.name),
      )
    }
    if (data.edition === 'horizon' || data.runtime.horizon) {
      return generateDistinctName(
        'Horizon',
        instances.value.map((i) => i.name),
      )
    }
    return generateDistinctName(
      generateBaseName(data.runtime),
      instances.value.map((i) => i.name),
    )
  })
  const getNewRuntime = () => ({
    minecraft: release.value || '',
    forge: '',
    fabricLoader: '',
    optifine: '',
    quiltLoader: '',
    neoForged: '',
    labyMod: '',
    horizon: '',
  })
  const data = reactive<InstanceData>({
    name: '',
    runtime: getNewRuntime(),
    version: '',
    edition: 'java',
    java: '',
    showLog: undefined,
    hideLauncher: undefined,
    vmOptions: [] as string[],
    mcOptions: [] as string[],
    maxMemory: undefined,
    minMemory: undefined,
    author: gameProfile.value.name,
    fileApi: '',
    description: '',
    resolution: undefined,
    url: '',
    icon: '',
    server: null,
    assignMemory: undefined,
    fastLaunch: undefined,
  })
  // TODO: check if we can use shallowRef
  const files: Ref<InstanceFile[]> = ref([])
  const filesResolved = ref(true)
  const loading = ref(false)
  const error = shallowRef<any>(null)
  let createdPath = ''
  let creating = false

  /**
   * Persisted launcher-wide manual-create link preferences. Missing or
   * malformed data falls back to all-unchecked. These are read/written directly
   * by the Advanced section checkboxes; they are only *applied* on a genuinely
   * manual creation (see `isManual`).
   */
  const linkPreferences = useLocalStorage<InstanceCreationLinkPreferences>(
    'addInstanceLinkPreferences',
    () => ({ ...DEFAULT_LINK_PREFERENCES }),
    { mergeDefaults: true, writeDefaults: false },
  )

  /**
   * Whether the current form represents a genuinely manual new-instance flow.
   * Any import/template flow calls `update()` which flips this to `false`, so
   * remembered link preferences never leak into imported modpacks. `reset()`
   * restores it to `true` for the next manual creation.
   */
  const isManual = ref(true)
  const defaultFrostClient = ref(false)
  const useFrostClient = ref(false)
  const frostClientManifest = shallowRef<FrostClientManifest>(DEFAULT_FROST_CLIENT_MANIFEST)
  let manifestPromise: Promise<FrostClientManifest> | undefined
  const canCreate = computed(() => isManual.value || filesResolved.value)

  function ensureFrostClientManifest() {
    if (!manifestPromise) {
      manifestPromise = fetchFrostClientManifest().then((manifest) => {
        frostClientManifest.value = manifest
        return manifest
      })
    }
    return manifestPromise
  }

  function selectFrostClientVersion(
    mcVersion?: string,
    availableLoaders?: Array<{ version: string; stable?: boolean }>,
  ) {
    const mc = isFrostClientSupportedVersion(mcVersion ?? '')
      ? mcVersion!
      : normalizeFrostClientMcVersion(data.runtime.minecraft)
    data.runtime.minecraft = mc
    data.runtime.forge = ''
    data.runtime.neoForged = ''
    data.runtime.quiltLoader = ''
    data.runtime.optifine = ''
    data.runtime.labyMod = ''
    data.runtime.horizon = ''
    data.runtime.fabricLoader = getRecommendedFrostFabricLoader(
      mc,
      frostClientManifest.value,
      availableLoaders,
    )
    data.version = ''
  }

  function setUseFrostClient(
    enabled: boolean,
    availableLoaders?: Array<{ version: string; stable?: boolean }>,
  ) {
    const wasEnabled = useFrostClient.value
    useFrostClient.value = enabled
    if (enabled && isManual.value && data.edition === 'java') {
      void ensureFrostClientManifest()
      selectFrostClientVersion(data.runtime.minecraft, availableLoaders)
    } else if (!enabled && isManual.value && data.edition === 'java') {
      if (wasEnabled || data.runtime.fabricLoader) {
        data.runtime.fabricLoader = ''
      }
      data.runtime.forge = ''
      data.runtime.neoForged = ''
      data.runtime.quiltLoader = ''
      data.runtime.optifine = ''
      data.runtime.labyMod = ''
      data.runtime.horizon = ''
      data.version = ''
      if (release.value) {
        data.runtime.minecraft = release.value
      }
    }
  }

  function enableFrostClientDefault(
    availableLoaders?: Array<{ version: string; stable?: boolean }>,
  ) {
    defaultFrostClient.value = true
    void ensureFrostClientManifest()
    if (isManual.value && data.edition === 'java') {
      setUseFrostClient(true, availableLoaders)
    }
  }

  function prepareImport() {
    createdPath = ''
    isManual.value = false
    useFrostClient.value = false
    error.value = null
    files.value = []
    filesResolved.value = false
  }

  async function update(template: CreateInstanceOptions, filesPromise: Promise<InstanceFile[]>) {
    prepareImport()
    data.name = template.name
    data.version = template.version ?? ''
    if (template.runtime) {
      data.runtime = { ...data.runtime, ...template.runtime }
    }
    data.edition = template.edition ?? 'java'
    data.java = template.java ?? ''
    data.showLog = template.showLog
    data.hideLauncher = template.hideLauncher
    data.vmOptions = [...(template.vmOptions ?? [])]
    data.mcOptions = [...(template.mcOptions ?? [])]
    data.maxMemory = template.maxMemory ?? 0
    data.minMemory = template.minMemory ?? 0
    data.author = template.author ?? ''
    data.description = template.description ?? ''
    data.url = template.url ?? ''
    data.icon = template.icon ?? ''
    data.server = template.server ? { ...template.server } : null
    data.upstream = template.upstream

    try {
      loading.value = true
      files.value = await filesPromise
      filesResolved.value = true
    } catch (e) {
      error.value = e
      throw e
    } finally {
      loading.value = false
    }
  }

  function reset() {
    createdPath = ''
    data.name = ''
    data.runtime = getNewRuntime()
    data.version = ''
    data.edition = 'java'
    data.java = ''
    data.showLog = false
    data.hideLauncher = true
    data.vmOptions = []
    data.mcOptions = []
    data.maxMemory = 0
    data.minMemory = 0
    data.author = gameProfile.value.name
    data.description = ''
    data.upstream = undefined
    data.resolution = undefined
    data.url = ''
    data.icon = ''
    data.server = null
    data.description = ''
    error.value = null
    files.value = []
    filesResolved.value = true
    loading.value = false
    isManual.value = true
    useFrostClient.value = defaultFrostClient.value
    if (defaultFrostClient.value) {
      selectFrostClientVersion(DEFAULT_FROST_CLIENT_MC_VERSION)
    }
    performanceProfile.value = 'performance'
    backgroundChoice.value = {
      mode: 'auto',
      presetId: '',
      customFilePath: '',
    }
  }
  return {
    data,
    files,
    loading,
    error,
    placeHolderName,
    linkPreferences,
    performanceProfile,
    backgroundChoice,
    selectedOptimizationMods,
    isManual,
    useFrostClient,
    frostClientManifest,
    setUseFrostClient,
    selectFrostClientVersion,
    enableFrostClientDefault,
    canCreate,
    prepareImport,
    update,
    /**
     * Commit this creation. It will create and select the instance.
     */
    async create(onCreated?: (newPath: string) => void) {
      if (creating) return
      creating = true
      return withRendererAction(
        'user_action.instance.create',
        async (action) => {
          try {
            loading.value = true
            if (!canCreate.value) {
              throw error.value ?? new Error('Instance files are not resolved')
            }
            error.value = null
            if (createdPath) {
              // A retry of the same form must finish the retained instance, not create another.
              const retainedPath = createdPath
              onCreated?.(retainedPath)
              const errors = await action.run(() => resumeInstanceInstall(retainedPath))
              if (errors?.length) {
                throw new AggregateError(errors, 'Failed to resume instance installation')
              }
              reset()
              return retainedPath
            }
            // Snapshot the manual-create link intent BEFORE `reset()` runs (reset
            // flips `isManual` back to true and the folder links must never be
            // synthesized for an import/template flow).
            const shouldApplyLinks = isManual.value && data.edition !== 'bedrock'
            const linkSnapshot: InstanceCreationLinkPreferences = { ...linkPreferences.value }
            const name = getEffectiveInstanceName(data.name, placeHolderName.value)
            if (!name) {
              error.value = new Error('Instance name is required')
              action.fail(error.value)
              return
            }
            data.name = name
            // Convert reactive refs into plain serializable objects for service calls.
            const pendingFiles = JSON.parse(JSON.stringify(files.value)) as InstanceFile[]
            if (isManual.value && data.edition === 'java' && useFrostClient.value) {
              const manifest = await ensureFrostClientManifest().catch(() => frostClientManifest.value)
              const targetMc = normalizeFrostClientMcVersion(data.runtime.minecraft)
              if (!data.runtime.fabricLoader) {
                data.runtime.fabricLoader = getRecommendedFrostFabricLoader(targetMc, manifest)
              }
              const frostFiles = resolveFrostClientBundleFiles(targetMc, manifest)
              const existingPaths = new Set(pendingFiles.map((f) => f.path))
              for (const file of frostFiles) {
                if (!existingPaths.has(file.path)) {
                  pendingFiles.push(file)
                  existingPaths.add(file.path)
                }
              }
            }
            const pendingUpstream = data.upstream
              ? JSON.parse(JSON.stringify(data.upstream))
              : undefined
            const payload = JSON.parse(
              JSON.stringify({
                ...data,
                resourcepacks: pendingFiles.some((f) => f.path.startsWith('resourcepacks')),
                shaderpacks: pendingFiles.some((f) => f.path.startsWith('shaderpacks')),
              }),
            ) as CreateInstanceOptions
            if (!payload.minMemory) payload.minMemory = undefined
            if (!payload.maxMemory) payload.maxMemory = undefined
            if (payload.vmOptions?.length === 0) payload.vmOptions = undefined
            if (payload.mcOptions?.length === 0) payload.mcOptions = undefined
            delete payload.hideLauncher
            delete payload.showLog
            const newPath = await action.run(() => create(payload))
            createdPath = newPath
            if (backgroundChoice.value.mode === 'custom' && backgroundChoice.value.customFilePath) {
              try {
                const media = await addInstanceThemeMedia(newPath, backgroundChoice.value.customFilePath)
                const theme = getDefaultTheme()
                theme.backgroundType = 'image' as any
                theme.backgroundImage = media
                theme.backgroundImageDark = media
                await setInstanceTheme(newPath, JSON.parse(JSON.stringify(serialize(theme))))
                invalidateInstanceBackgroundCache(newPath)
              } catch (e) {
                console.error('Failed to apply custom instance background:', e)
              }
            } else if (backgroundChoice.value.mode === 'preset' && backgroundChoice.value.presetId) {
              try {
                const media = createPresetMediaData(backgroundChoice.value.presetId)
                const theme = getDefaultTheme()
                theme.backgroundType = 'image' as any
                theme.backgroundImage = media
                theme.backgroundImageDark = media
                await setInstanceTheme(newPath, JSON.parse(JSON.stringify(serialize(theme))))
                invalidateInstanceBackgroundCache(newPath)
              } catch (e) {
                console.error('Failed to apply preset instance background:', e)
              }
            }
            // Keep the pending instance reachable even if file installation fails.
            onCreated?.(newPath)
            if (pendingFiles.length > 0) {
              await action.run(() =>
                installInstanceFiles(
                  pendingUpstream
                    ? {
                        path: newPath,
                        files: pendingFiles,
                        upstream: pendingUpstream,
                      }
                    : {
                        path: newPath,
                        oldFiles: [],
                        files: pendingFiles,
                      },
                ),
              )
            }
            // Manual-create only: link the selected shared folders using the same
            // runtime services as the local link switches. Each link is applied
            // independently so one failure does not hide the others, and the
            // instance stays usable with an ordinary folder for any failed link.
            if (
              shouldApplyLinks &&
              (linkSnapshot.saves ||
                linkSnapshot.resourcepacks ||
                linkSnapshot.shaderpacks ||
                linkSnapshot.options ||
                linkSnapshot.servers)
            ) {
              const failed = await applyInstanceLinkPreferences(newPath, linkSnapshot, {
                linkSaves: (path) => action.run(() => linkSharedSave(path)),
                linkResourcePacks: (path) => action.run(() => linkSharedResourcePacks(path)),
                linkShaderPacks: (path) => action.run(() => linkSharedShaderPacks(path)),
                linkOptions: (path) => action.run(() => linkGameOptions(path)),
                linkServers: (path) => action.run(() => linkServersList(path)),
              })
              if (failed.length > 0) {
                action.fail(new Error(`Failed to link ${failed.length} shared instance folders`))
              }
              for (const folder of failed) {
                notify({ level: 'error', title: t('instances.linkFailed', { folder }) })
              }
            }
            // Manual-create only: apply lowest graphics defaults on Android or selected profile on desktop
            if (isManual.value && data.edition !== 'bedrock') {
              if (IS_ANDROID) {
                await applyAndroidLowestGraphicsProfile({
                  instancePath: newPath,
                  editGameSetting,
                }).catch(() => {})
              } else {
                await applyInstanceOptimizationProfile({
                  instancePath: newPath,
                  profile: performanceProfile.value,
                  editGameSetting,
                }).catch(() => {})
              }
            }
            reset()
            return newPath
          } catch (e) {
            action.fail(e)
            error.value = e
            notify({ level: 'error', title: t('installInstance.name'), body: getErrorMessage(e) })
            throw e
          } finally {
            loading.value = false
          }
        },
        {
          'instance.edition': data.edition,
        },
      ).finally(() => {
        creating = false
      })
    },
    /**
     * Reset the change
     */
    reset,
  }
}
