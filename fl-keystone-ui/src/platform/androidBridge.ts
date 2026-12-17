import {
  AUTHORITY_DEV,
  GameOptionsState,
  InstanceInstallStatus,
  InstanceModsGroupState,
  InstanceState,
  JavaState,
  LocalCollectionState,
  LocalVersions,
  ModpackState,
  ResourceState,
  Saves,
  ServerInfoState,
  Settings,
  UserState,
  type Bootstrap,
  type Environment,
  type RendererTelemetryChannel,
  type ServiceChannel,
  type ServiceChannels,
  type ServiceKey,
  type SharedState,
  type TaskMonitor,
  type WindowController,
} from '@xmcl/runtime-api'
import type { Instance } from '@xmcl/instance'
import { IS_ANDROID } from '@/composables/platformTarget'

type Listener = (...args: any[]) => void

class SimpleEmitter {
  private listeners = new Map<string, Set<Listener>>()

  on(event: string, listener: Listener) {
    let set = this.listeners.get(event)
    if (!set) {
      set = new Set()
      this.listeners.set(event, set)
    }
    set.add(listener)
    return this
  }

  once(event: string, listener: Listener) {
    const wrapper: Listener = (...args) => {
      this.removeListener(event, wrapper)
      listener(...args)
    }
    return this.on(event, wrapper)
  }

  removeListener(event: string, listener: Listener) {
    this.listeners.get(event)?.delete(listener)
    return this
  }

  emit(event: string, ...args: any[]) {
    const set = this.listeners.get(event)
    if (!set) return
    for (const listener of Array.from(set)) {
      try {
        listener(...args)
      } catch (err) {
        console.warn('[AndroidBridge] listener error:', err)
      }
    }
  }
}

interface NativeFrostAndroid {
  callService?: (reqId: string, serviceKey: string, method: string, argsJson: string) => void
  openUrl?: (url: string) => void
  minimizeApp?: () => void
  getPlatformInfoJson?: () => string
}

interface PendingRequest {
  resolve: (value: any) => void
  reject: (err: any) => void
}

const STORAGE_KEYS = {
  settings: 'frost_android_settings_v1',
  instances: 'frost_android_instances_v1',
  users: 'frost_android_users_v1',
  selectedInstance: 'selectedInstancePath',
  modsPrefix: 'frost_android_mods_v1:',
  resourcePacksPrefix: 'frost_android_rp_v1:',
  shaderPacksPrefix: 'frost_android_sp_v1:',
}

const DEFAULT_INSTANCE_PATH = '/frost/instances/Frost-Android'

function createDefaultInstance(): Instance {
  const now = Date.now()
  return {
    path: DEFAULT_INSTANCE_PATH,
    name: 'Frost Android',
    author: 'Frost Launcher',
    description: 'Minecraft: Java Edition powered by Amethyst runtime',
    version: '1.21.4',
    edition: 'java',
    runtime: {
      minecraft: '1.21.4',
      forge: '',
      neoForged: '',
      fabricLoader: '0.16.10',
      quiltLoader: '',
      optifine: '',
      labyMod: '',
    },
    url: '',
    icon: '',
    fileApi: '',
    minMemory: 512,
    maxMemory: 2048,
    assignMemory: true,
    vmOptions: [],
    mcOptions: [],
    lastAccessDate: now,
    lastPlayedDate: 0,
    playtime: 0,
    creationDate: now,
  }
}

function createDefaultUserState(): UserState {
  const state = new UserState()
  const profileId = '0000000000003000a000000000000001'
  const userId = 'frost-android-offline'
  state.users = {
    [userId]: {
      id: userId,
      username: 'FrostPlayer',
      selectedProfile: profileId,
      invalidated: false,
      authority: AUTHORITY_DEV,
      expiredAt: Number.MAX_SAFE_INTEGER,
      profiles: {
        [profileId]: {
          id: profileId,
          name: 'FrostPlayer',
          textures: {
            SKIN: { url: '' },
          },
        },
      },
    },
  }
  return state
}

function loadJson<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : undefined
  } catch {
    return undefined
  }
}

function saveJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore quota errors
  }
}

function createSharedStateWrapper<T extends object>(
  raw: T,
  id: string,
  onCommit: (method: string, args: any[]) => Promise<void> | void,
  onRevalidate?: () => Promise<void> | void,
): SharedState<T> & { commit: (method: string, ...args: any[]) => Promise<void> } {
  const emitter = new SimpleEmitter()
  const state = raw as SharedState<T> & Record<string, any>
  Object.defineProperty(state, '__androidEmitter', {
    value: emitter,
    enumerable: false,
    configurable: true,
  })
  return Object.assign(state, {
    id,
    subscribe(key: string, listener: (payload: any) => void) {
      emitter.on(key, listener)
      return this
    },
    unsubscribe(key: string, listener: (payload: any) => void) {
      emitter.removeListener(key, listener)
      return this
    },
    subscribeAll(listener: (mutation: string, payload: any) => void) {
      emitter.on('*', listener)
      return this
    },
    unsubscribeAll(listener: (mutation: string, payload: any) => void) {
      emitter.removeListener('*', listener)
      return this
    },
    async commit(method: string, ...args: any[]) {
      await onCommit(method, args)
      const payload = args.length <= 1 ? args[0] : args
      emitter.emit(method, payload)
      emitter.emit('*', method, payload)
    },
    revalidate() {
      void onRevalidate?.()
    },
    unref() {
      // No-op in single-WebView Android bridge
    },
  }) as unknown as SharedState<T> & { commit: (method: string, ...args: any[]) => Promise<void> }
}

export function installAndroidBridge(): void {
  if (!IS_ANDROID || typeof window === 'undefined') return

  document.documentElement.dataset.flTarget = 'android'
  document.documentElement.dataset.motionTier = 'lite'

  const win = window as unknown as Record<string, any>
  const nativeBridge: NativeFrostAndroid | undefined = win.FrostAndroid

  const pendingNative = new Map<string, PendingRequest>()
  const serviceEmitters = new Map<string, SimpleEmitter>()
  const taskEmitter = new SimpleEmitter()
  const windowEmitter = new SimpleEmitter()
  let requestSeq = 1

  const getServiceEmitter = (key: string) => {
    let emitter = serviceEmitters.get(key)
    if (!emitter) {
      emitter = new SimpleEmitter()
      serviceEmitters.set(key, emitter)
    }
    return emitter
  }

  win.__frostAndroidBridge = {
    resolve(reqId: string, ok: boolean, payloadJson: string) {
      const entry = pendingNative.get(reqId)
      if (!entry) return
      pendingNative.delete(reqId)
      try {
        const parsed = payloadJson ? JSON.parse(payloadJson) : undefined
        if (ok) {
          entry.resolve(parsed)
        } else {
          entry.reject(new Error(typeof parsed?.message === 'string' ? parsed.message : String(parsed || 'Android bridge error')))
        }
      } catch (err) {
        entry.reject(err)
      }
    },
    emit(channel: string, payloadJson: string) {
      try {
        const payload = payloadJson ? JSON.parse(payloadJson) : undefined
        if (channel === 'task-activated') {
          taskEmitter.emit('task-activated', payload)
          return
        }
        if (channel === 'navigate' || channel === 'maximize' || channel === 'minimize') {
          windowEmitter.emit(channel, payload)
          return
        }
        if (channel.startsWith('service:')) {
          const [, svcKey, eventName] = channel.split(':')
          if (svcKey && eventName) {
            const args = Array.isArray(payload) ? payload : [payload]
            getServiceEmitter(svcKey).emit(eventName, ...args)
          }
        }
      } catch (err) {
        console.warn('[AndroidBridge] emit parse error:', err)
      }
    },
  }

  async function tryNativeCall(serviceKey: string, method: string, args: any[]): Promise<{ handled: boolean; value?: any }> {
    if (!nativeBridge?.callService) {
      return { handled: false }
    }
    const reqId = `req_${requestSeq++}`
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        if (pendingNative.has(reqId)) {
          pendingNative.delete(reqId)
          resolve({ handled: false })
        }
      }, 15000)

      pendingNative.set(reqId, {
        resolve: (val) => {
          window.clearTimeout(timer)
          if (val && typeof val === 'object' && val.__unhandled === true) {
            resolve({ handled: false })
          } else {
            resolve({ handled: true, value: val })
          }
        },
        reject: (err) => {
          window.clearTimeout(timer)
          reject(err)
        },
      })

      try {
        nativeBridge.callService!(reqId, serviceKey, method, JSON.stringify(args))
      } catch {
        window.clearTimeout(timer)
        pendingNative.delete(reqId)
        resolve({ handled: false })
      }
    })
  }

  // Persistent SharedStates
  const settingsRaw = new Settings()
  Object.assign(settingsRaw, {
    theme: 'dark',
    locale: 'en',
    locales: [
      { locale: 'en', name: 'English' },
      { locale: 'hi', name: 'हिन्दी' },
      { locale: 'zh-CN', name: '简体中文' },
    ],
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    databaseReady: true,
    globalMinMemory: 512,
    globalMaxMemory: 2048,
    globalAssignMemory: true,
    ...loadJson<Partial<Settings>>(STORAGE_KEYS.settings),
  })
  const settingsState = createSharedStateWrapper(settingsRaw, 'Settings', (method, args) => {
    const payload = args[0]
    if (method === 'localeSet' && typeof payload === 'string') settingsRaw.locale = payload
    else if (method === 'themeSet' && payload) settingsRaw.theme = payload
    else if (method === 'globalInstanceSetting' && payload && typeof payload === 'object') {
      Object.assign(settingsRaw, payload)
    } else if (method === 'apiSetsPreferenceSet') {
      settingsRaw.apiSetsPreference = payload
    }
    saveJson(STORAGE_KEYS.settings, settingsRaw)
  })

  const instanceStateRaw = new InstanceState()
  const savedInstances = loadJson<Instance[]>(STORAGE_KEYS.instances)
  const initialInstances = savedInstances?.length ? savedInstances : [createDefaultInstance()]
  instanceStateRaw.instances = initialInstances
  instanceStateRaw.all = Object.fromEntries(initialInstances.map((i) => [i.path, i]))
  if (!localStorage.getItem(STORAGE_KEYS.selectedInstance) && initialInstances[0]) {
    localStorage.setItem(STORAGE_KEYS.selectedInstance, initialInstances[0].path)
  }
  const instancesState = createSharedStateWrapper(instanceStateRaw, 'InstanceState', () => {
    saveJson(STORAGE_KEYS.instances, instanceStateRaw.instances)
  })

  const savedUsers = loadJson<Record<string, any>>(STORAGE_KEYS.users)
  const userStateRaw = createDefaultUserState()
  if (savedUsers && Object.keys(savedUsers).length > 0) {
    userStateRaw.users = savedUsers
  }
  const userState = createSharedStateWrapper(userStateRaw, 'UserState', () => {
    saveJson(STORAGE_KEYS.users, userStateRaw.users)
  })

  const javaStateRaw = new JavaState()
  javaStateRaw.all = [
    {
      path: '/data/user/0/com.floorfrost.launcher/files/runtimes/jre-21/bin/java',
      version: '21.0.5',
      majorVersion: 21,
      valid: true,
      arch: 'arm64',
    },
    {
      path: '/data/user/0/com.floorfrost.launcher/files/runtimes/jre-17/bin/java',
      version: '17.0.13',
      majorVersion: 17,
      valid: true,
      arch: 'arm64',
    },
    {
      path: '/data/user/0/com.floorfrost.launcher/files/runtimes/jre-8/bin/java',
      version: '1.8.0_432',
      majorVersion: 8,
      valid: true,
      arch: 'arm64',
    },
  ]
  const javaState = createSharedStateWrapper(javaStateRaw, 'JavaState', () => {})

  const localVersionsRaw = new LocalVersions()
  localVersionsRaw.local = [
    {
      id: '1.21.4-fabric-0.16.10',
      minecraft: '1.21.4',
      fabric: '0.16.10',
      forge: '',
      neoForged: '',
      quilt: '',
      optifine: '',
      labyMod: '',
      folder: '/frost/versions/1.21.4-fabric-0.16.10',
      pathChain: ['/frost/versions/1.21.4-fabric-0.16.10', '/frost/versions/1.21.4'],
      inheritances: ['1.21.4-fabric-0.16.10', '1.21.4'],
      libraries: [],
      arguments: { game: [], jvm: [] },
      mainClass: 'net.fabricmc.loader.impl.launch.knot.KnotClient',
      minimumLauncherVersion: 21,
      releaseTime: '2024-12-03T10:00:00Z',
      time: '2024-12-03T10:00:00Z',
      type: 'release',
      assets: '19',
    } as any,
  ]
  const localVersionsState = createSharedStateWrapper(localVersionsRaw, 'LocalVersions', () => {})

  const resourceStateMap = new Map<string, SharedState<ResourceState> & { commit: (method: string, ...args: any[]) => Promise<void> }>()
  const getResourceWatchState = (storagePrefix: string, path: string): SharedState<ResourceState> => {
    const key = `${storagePrefix}${path}`
    const existing = resourceStateMap.get(key)
    if (existing) return existing
    const raw = new ResourceState()
    raw.files = loadJson<any[]>(key) ?? []
    const shared = createSharedStateWrapper(raw, key, () => {
      saveJson(key, raw.files)
    })
    resourceStateMap.set(key, shared)
    return shared
  }

  const modGroupState = createSharedStateWrapper(new InstanceModsGroupState(), 'InstanceModsGroupState', () => {})
  const modpackState = createSharedStateWrapper(new ModpackState(), 'ModpackState', () => {})
  const gameOptionsState = createSharedStateWrapper(new GameOptionsState(), 'GameOptionsState', () => {})
  const savesState = createSharedStateWrapper(new Saves(), 'Saves', () => {})
  const serverInfoState = createSharedStateWrapper(new ServerInfoState(), 'ServerInfoState', () => {})
  const collectionState = createSharedStateWrapper(new LocalCollectionState(), 'LocalCollectionState', () => {})
  const installStatusState = createSharedStateWrapper(new InstanceInstallStatus(), 'InstanceInstallStatus', () => {})

  let cachedMcVersions: any
  async function fetchMinecraftVersions() {
    if (cachedMcVersions) return cachedMcVersions
    try {
      const res = await fetch('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json')
      if (res.ok) {
        cachedMcVersions = await res.json()
        return cachedMcVersions
      }
    } catch {
      // offline fallback below
    }
    return {
      latest: { release: '1.21.4', snapshot: '25w02a' },
      versions: [
        {
          id: '1.21.4',
          type: 'release',
          time: '2024-12-03T10:00:00Z',
          releaseTime: '2024-12-03T10:00:00Z',
          url: '',
        },
        {
          id: '1.20.4',
          type: 'release',
          time: '2023-12-07T10:00:00Z',
          releaseTime: '2023-12-07T10:00:00Z',
          url: '',
        },
      ],
    }
  }

  async function handleFallbackServiceCall(serviceKey: string, method: string, args: any[]): Promise<any> {
    switch (serviceKey) {
      case 'BaseService': {
        if (method === 'getSettings') return settingsState
        if (method === 'getEnvironment') {
          const env: Environment = {
            os: 'linux',
            arch: 'arm64',
            osRelease: 'Android',
            env: 'android',
            version: '0.78.8-android',
            build: 1,
            region: navigator.language || 'en',
            gfw: false,
            gpu: true,
            steamDeck: false,
          }
          return env
        }
        if (method === 'getGameDataDirectory') return '/frost'
        if (method === 'getMemoryStatus') {
          const deviceMemGb = (navigator as any).deviceMemory || 4
          const total = deviceMemGb * 1024 * 1024 * 1024
          return { total, free: Math.round(total * 0.45) }
        }
        if (method === 'getNetworkStatus') return { pools: {}, downloadSpeed: 0 }
        if (method === 'handleUrl' && typeof args[0] === 'string') {
          nativeBridge?.openUrl?.(args[0])
          return true
        }
        if (method === 'validateDataDictionary') return undefined
        return undefined
      }

      case 'InstanceService': {
        if (method === 'getSharedInstancesState') return instancesState
        if (method === 'createInstance') {
          const option = args[0] || {}
          const base = createDefaultInstance()
          const name = String(option.name || `Frost-${Date.now()}`).trim()
          const path = String(option.path || `/frost/instances/${name.replace(/[^a-zA-Z0-9._-]/g, '_')}`)
          const created: Instance = {
            ...base,
            ...option,
            name,
            path,
            edition: 'java',
            runtime: { ...base.runtime, ...option.runtime },
            creationDate: Date.now(),
            lastAccessDate: Date.now(),
          }
          instanceStateRaw.instanceAdd(created)
          saveJson(STORAGE_KEYS.instances, instanceStateRaw.instances)
          await instancesState.commit('instanceAdd', created)
          return path
        }
        if (method === 'editInstance') {
          const opts = args[0]
          if (opts?.instancePath) {
            const payload = { ...opts, path: opts.instancePath }
            instanceStateRaw.instanceEdit(payload)
            saveJson(STORAGE_KEYS.instances, instanceStateRaw.instances)
            await instancesState.commit('instanceEdit', payload)
          }
          return
        }
        if (method === 'deleteInstance' && typeof args[0] === 'string') {
          instanceStateRaw.instanceRemove(args[0])
          saveJson(STORAGE_KEYS.instances, instanceStateRaw.instances)
          await instancesState.commit('instanceRemove', args[0])
          return
        }
        return undefined
      }

      case 'InstanceModsService': {
        if (method === 'watch') return getResourceWatchState(STORAGE_KEYS.modsPrefix, String(args[0] || DEFAULT_INSTANCE_PATH))
        if (method === 'searchInstalled') return []
        return undefined
      }

      case 'InstanceModsGroupService': {
        if (method === 'getGroupState') return modGroupState
        return {}
      }

      case 'InstanceResourcePacksService': {
        if (method === 'watch') return getResourceWatchState(STORAGE_KEYS.resourcePacksPrefix, String(args[0] || DEFAULT_INSTANCE_PATH))
        return undefined
      }

      case 'InstanceShaderPacksService': {
        if (method === 'watch') return getResourceWatchState(STORAGE_KEYS.shaderPacksPrefix, String(args[0] || DEFAULT_INSTANCE_PATH))
        return undefined
      }

      case 'InstanceSavesService': {
        if (method === 'watch') return savesState
        return undefined
      }

      case 'InstanceOptionsService': {
        if (method === 'watch') return gameOptionsState
        return undefined
      }

      case 'InstanceServerInfoService': {
        if (method === 'watch') return serverInfoState
        return undefined
      }

      case 'InstanceInstallService': {
        if (method === 'watchInstanceInstall') return installStatusState
        return undefined
      }

      case 'ModpackService': {
        if (method === 'getModpackState') return modpackState
        return undefined
      }

      case 'CollectionService': {
        if (method === 'getCollectionsState') return collectionState
        return undefined
      }

      case 'UserService': {
        if (method === 'getUserState') return userState
        if (method === 'getSupportedAuthorityMetadata') return []
        if (method === 'login') {
          const opts = args[0] || {}
          const id = `offline-${Date.now()}`
          const profileId = crypto?.randomUUID?.()?.replace(/-/g, '') || `${Date.now()}`
          const profile = {
            id,
            username: String(opts.username || 'FrostPlayer'),
            selectedProfile: profileId,
            invalidated: false,
            authority: opts.authority || AUTHORITY_DEV,
            expiredAt: Number.MAX_SAFE_INTEGER,
            profiles: {
              [profileId]: {
                id: profileId,
                name: String(opts.username || 'FrostPlayer'),
                textures: { SKIN: { url: '' } },
              },
            },
          }
          userStateRaw.userProfile(profile)
          saveJson(STORAGE_KEYS.users, userStateRaw.users)
          await userState.commit('userProfile', profile)
          return profile
        }
        if (method === 'removeUser' && typeof args[0] === 'string') {
          userStateRaw.userProfileRemove(args[0])
          saveJson(STORAGE_KEYS.users, userStateRaw.users)
          await userState.commit('userProfileRemove', args[0])
          return
        }
        return undefined
      }

      case 'JavaService': {
        if (method === 'getJavaState') return javaState
        return undefined
      }

      case 'VersionService': {
        if (method === 'getLocalVersions') return localVersionsState
        return undefined
      }

      case 'VersionMetadataService': {
        if (method === 'getLatestMinecraftRelease') return '1.21.4'
        if (method === 'getMinecraftVersions') return fetchMinecraftVersions()
        if (method === 'getFabricVersions') return { gameVersions: ['1.21.4', '1.21.1', '1.20.4', '1.20.1'], loaderVersions: [] }
        if (method === 'getQuiltVersions') return { gameVersions: ['1.21.4', '1.20.4'], loaderVersions: [] }
        if (method === 'getForgeVersions' || method === 'getNeoForgedVersions' || method === 'getOptifineVersions') return []
        return undefined
      }

      case 'ThemeService': {
        if (method === 'getStoredThemes') return []
        return undefined
      }

      case 'BedrockService': {
        if (method === 'isSupported') return false
        if (method === 'getInstallation') return undefined
        return []
      }

      case 'LaunchService': {
        if (method === 'getGameProcesses') return []
        return undefined
      }

      case 'LocalSkinService':
      case 'ProjectMappingService':
      case 'BackupService':
      case 'MinecraftFriendsService':
      case 'RemoteServerService': {
        if (method === 'getCustomSkins' || method === 'getBackups' || method === 'listServers' || method === 'lookupBatch') {
          return []
        }
        return undefined
      }

      default:
        return undefined
    }
  }

  if (!win.serviceChannels) {
    const serviceChannels: ServiceChannels = {
      open<T>(serviceKey: ServiceKey<T>): ServiceChannel<T> {
        const keyStr = String(serviceKey)
        const emitter = getServiceEmitter(keyStr)
        const invoke = async (method: string, payload: any[]) => {
          const nativeRes = await tryNativeCall(keyStr, method, payload)
          if (nativeRes.handled) {
            return nativeRes.value
          }
          return handleFallbackServiceCall(keyStr, method, payload)
        }
        return {
          key: serviceKey,
          on(channel: any, listener: any) {
            emitter.on(String(channel), listener)
            return this
          },
          once(channel: any, listener: any) {
            emitter.once(String(channel), listener)
            return this
          },
          removeListener(channel: any, listener: any) {
            emitter.removeListener(String(channel), listener)
            return this
          },
          call(method, ...payload) {
            return invoke(String(method), payload) as any
          },
          callWithTrace(_traceContext, method, ...payload) {
            return invoke(String(method), payload) as any
          },
        } as ServiceChannel<T>
      },
    }
    win.serviceChannels = serviceChannels
  }

  if (!win.windowController) {
    const windowController: WindowController = {
      on(channel, listener) {
        windowEmitter.on(String(channel), listener)
        return this
      },
      once(channel, listener) {
        windowEmitter.once(String(channel), listener)
        return this
      },
      removeListener(channel, listener) {
        windowEmitter.removeListener(String(channel), listener)
        return this
      },
      async show() {},
      async close() {
        nativeBridge?.minimizeApp?.()
      },
      async hide() {
        nativeBridge?.minimizeApp?.()
      },
      async minimize() {
        nativeBridge?.minimizeApp?.()
      },
      maximize() {},
      flashFrame() {},
      focus() {},
      writeClipboard(text: string) {
        void navigator.clipboard?.writeText(text).catch(() => {})
      },
      writeClipboardImage() {},
      getPathForFile(file: File) {
        return (file as File & { path?: string }).path || file.name || ''
      },
      async queryAudioPermission() {
        return false
      },
      async getMonitors() {
        return [
          {
            id: 'android-display',
            label: 'Android Display',
            width: window.screen?.width || 1080,
            height: window.screen?.height || 2400,
            primary: true,
          },
        ]
      },
      setTranslucent() {},
      async closeInGameOverlay() { return true },
      async setAlwaysOnTop() { return true },
      async showOpenDialog() {
        return { canceled: true, filePaths: [] }
      },
      async showSaveDialog() {
        return { canceled: true, filePath: undefined }
      },
      findInPage() {},
      stopFindInPage() {},
      startProfiling() {},
      stopProfiling() {},
    }
    win.windowController = windowController
  }

  if (!win.taskMonitor) {
    const taskMonitor: TaskMonitor = {
      async poll() {
        return []
      },
      async check() {
        return false
      },
      async cancel() {},
      async clear() {},
      on(channel, listener) {
        taskEmitter.on(String(channel), listener)
        return this
      },
      once(channel, listener) {
        taskEmitter.once(String(channel), listener)
        return this
      },
      removeListener(channel, listener) {
        taskEmitter.removeListener(String(channel), listener)
        return this
      },
    }
    win.taskMonitor = taskMonitor
  }

  if (!win.rendererTelemetry) {
    const rendererTelemetry: RendererTelemetryChannel = {
      async trackException() {},
      async flush() {},
      async startAction() { return undefined },
      async endAction() { return false },
    }
    win.rendererTelemetry = rendererTelemetry
  }

  if (!win.bootstrap) {
    const bootstrap: Bootstrap = {
      async preset() {
        return {} as any
      },
      async bootstrap() {},
    }
    win.bootstrap = bootstrap
  }

  if (!win.flights) {
    win.flights = {
      androidRuntime: true,
    }
  }
}

installAndroidBridge()
