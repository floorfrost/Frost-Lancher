import {
  AUTHORITY_DEV,
  AUTHORITY_MICROSOFT,
  GameOptionsState,
  InstanceInstallStatus,
  InstanceModsGroupState,
  InstanceState,
  JavaState,
  LocalCollectionState,
  LocalVersions,
  MarketType,
  ModpackState,
  ResourceState,
  Saves,
  ServerInfoState,
  Settings,
  UserException,
  UserState,
  getModrinthPrimaryFile,
  normalizeUserId,
  type AuthorityMetadata,
  type AuthlibInjectorApiProfile,
  type Bootstrap,
  type Environment,
  type GameProfileAndTexture,
  type InstallMarketOptionWithInstance,
  type InstallMarketOptions,
  type LoginOptions,
  type VersionHeader,
  type RendererTelemetryChannel,
  type ServiceChannel,
  type ServiceChannels,
  type ServiceKey,
  type SharedState,
  type TaskMonitor,
  type UserProfile,
  type WindowController,
} from '@xmcl/runtime-api'
import type { Instance, InstanceFile, PartialRuntimeVersions } from '@xmcl/instance'
import { HashAlgo, getCurseforgeFileDownloadUrls, type File as CurseforgeFile } from '@xmcl/curseforge'
import type { ProjectVersion } from '@xmcl/modrinth'
import { ResourceAction, ResourceDomain } from '@xmcl/resource'
import { MicrosoftAuthenticator, YggdrasilError, YggdrasilThirdPartyClient, offline } from '@xmcl/user'
import { IS_ANDROID, hasNativeAndroidBridge } from '@/composables/platformTarget'
import { ANDROID_LOWEST_GRAPHICS_SETTINGS } from '@/composables/instanceOptimization'
import { clientCurseforgeV1, clientModrinthV2 } from '@/util/clients'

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

  hasListeners(event: string) {
    return (this.listeners.get(event)?.size ?? 0) > 0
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
  userSecrets: 'frost_android_user_secrets_v1',
  yggdrasilServices: 'frost_android_yggdrasil_v1',
  localVersions: 'frost_android_local_versions_v1',
  selectedInstance: 'selectedInstancePath',
  modsPrefix: 'frost_android_mods_v1:',
  resourcePacksPrefix: 'frost_android_rp_v1:',
  shaderPacksPrefix: 'frost_android_sp_v1:',
  resourceMetaPrefix: 'frost_android_res_meta_v1:',
  installManifestPrefix: 'frost_android_install_manifest_v1:',
  modpackCachePrefix: 'frost_android_modpack_v1:',
  gameOptionsPrefix: 'frost_android_options_v1:',
}

export const LITTLESKIN_AUTHORITY = 'https://littleskin.cn/api/yggdrasil'
export const ELYBY_AUTHORITY = 'https://authserver.ely.by/api/authlib-injector'
export const MICROSOFT_CLIENT_ID = '1363d629-5b06-48a9-a5fb-c65de945f13e'

export function getDefaultAndroidAuthorities(): AuthorityMetadata[] {
  return [
    {
      authority: AUTHORITY_MICROSOFT,
      kind: 'builtin',
      flow: ['device-code'],
      emailOnly: true,
    },
    {
      authority: AUTHORITY_DEV,
      kind: 'builtin',
      flow: ['anonymous'],
    },
    {
      authority: LITTLESKIN_AUTHORITY,
      kind: 'yggdrasil',
      flow: ['password'],
      emailOnly: false,
      authlibInjector: {
        meta: {
          serverName: 'LittleSkin',
          implementationName: 'blessing-skin-server',
          implementationVersion: '6.0',
          links: {
            homepage: 'https://littleskin.cn',
            register: 'https://littleskin.cn/auth/register',
          },
          'feature.non_email_login': true,
        },
        skinDomains: ['littleskin.cn', '.littleskin.cn'],
        signaturePublickey: '',
      },
    },
    {
      authority: ELYBY_AUTHORITY,
      kind: 'yggdrasil',
      flow: ['password'],
      emailOnly: false,
      authlibInjector: {
        meta: {
          serverName: 'Ely.by',
          implementationName: 'elyby-accounts',
          implementationVersion: '1.0',
          links: {
            homepage: 'https://account.ely.by',
            register: 'https://account.ely.by/register',
          },
          'feature.non_email_login': true,
        },
        skinDomains: ['ely.by', '.ely.by'],
        signaturePublickey: '',
      },
    },
  ]
}

export type ResolvedAndroidMarketFile = InstanceFile & { downloads: string[]; icon?: string }

interface MarketClients {
  modrinth?: Pick<typeof clientModrinthV2, 'getProjectVersionsById'>
  curseforge?: Pick<typeof clientCurseforgeV1, 'getFiles'>
}

function buildModrinthInstanceFile(
  domain: string,
  version: ProjectVersion,
  filename?: string,
  icon?: string,
): ResolvedAndroidMarketFile {
  const file = version.files.find((f) => f.filename === filename) || getModrinthPrimaryFile(version)
  return {
    path: domain ? `${domain}/${file.filename}` : file.filename,
    hashes: file.hashes,
    downloads: [file.url],
    size: file.size,
    modrinth: {
      projectId: version.project_id,
      versionId: version.id,
    },
    icon,
  }
}

function buildCurseforgeInstanceFile(
  domain: string,
  cfFile: CurseforgeFile,
  icon?: string,
): ResolvedAndroidMarketFile {
  const hashes: Record<string, string> = {}
  for (const h of cfFile.hashes || []) {
    if (h.algo === HashAlgo.Sha1) hashes.sha1 = h.value
    else if (h.algo === HashAlgo.Md5) hashes.md5 = h.value
  }
  return {
    path: domain ? `${domain}/${cfFile.fileName}` : cfFile.fileName,
    hashes,
    downloads: getCurseforgeFileDownloadUrls(cfFile.id, cfFile.fileName, cfFile.downloadUrl),
    size: cfFile.fileLength,
    curseforge: {
      projectId: cfFile.modId,
      fileId: cfFile.id,
    },
    icon,
  }
}

export async function resolveMarketFilesForDomain(
  domain: string,
  options: InstallMarketOptions,
  clients: MarketClients = {},
): Promise<ResolvedAndroidMarketFile[]> {
  const modrinth = clients.modrinth || clientModrinthV2
  const curseforge = clients.curseforge || clientCurseforgeV1
  if (options.market === MarketType.Modrinth) {
    const versions = Array.isArray(options.version) ? options.version : [options.version]
    const dict = Object.fromEntries(versions.map((v) => [v.versionId, v]))
    const resolved = await modrinth.getProjectVersionsById(versions.map((v) => v.versionId))
    return resolved.map((ver) =>
      buildModrinthInstanceFile(domain, ver, dict[ver.id]?.filename, dict[ver.id]?.icon),
    )
  }
  const files = Array.isArray(options.file) ? options.file : [options.file]
  const dict = Object.fromEntries(files.map((f) => [f.fileId, f]))
  const resolved = await curseforge.getFiles(files.map((f) => f.fileId))
  return resolved.map((cf) => buildCurseforgeInstanceFile(domain, cf, dict[cf.id]?.icon))
}

function getTargetVersionId(runtime: PartialRuntimeVersions, selectedVersion = ''): string {
  if (selectedVersion) return selectedVersion
  const mc = runtime.minecraft || '1.21.4'
  if (runtime.neoForged) return `${mc}-neoforge-${runtime.neoForged}`
  if (runtime.forge) return `${mc}-forge-${runtime.forge}`
  if (runtime.fabricLoader) return `${mc}-fabric-${runtime.fabricLoader}`
  if (runtime.quiltLoader) return `${mc}-quilt-${runtime.quiltLoader}`
  return mc
}

function decodeBase64Json<T>(b64: string): T | undefined {
  try {
    const normalized = b64.replace(/-/g, '+').replace(/_/g, '/')
    const json = atob(normalized)
    return JSON.parse(json) as T
  } catch {
    return undefined
  }
}

function toGameProfileAndTexture(rawProfile: {
  id: string
  name: string
  properties?: Record<string, string> | Array<{ name: string; value: string }>
}): GameProfileAndTexture {
  const propsRecord: Record<string, string> = Array.isArray(rawProfile.properties)
    ? Object.fromEntries(rawProfile.properties.map((p) => [p.name, p.value]))
    : (rawProfile.properties || {})
  let skinUrl = ''
  let model: string | undefined
  let capeUrl: string | undefined
  if (propsRecord.textures) {
    const parsed = decodeBase64Json<{
      textures?: {
        SKIN?: { url?: string; metadata?: { model?: string } }
        CAPE?: { url?: string }
      }
    }>(propsRecord.textures)
    skinUrl = parsed?.textures?.SKIN?.url || ''
    model = parsed?.textures?.SKIN?.metadata?.model
    capeUrl = parsed?.textures?.CAPE?.url
  }
  return {
    id: rawProfile.id,
    name: rawProfile.name,
    properties: propsRecord,
    textures: {
      SKIN: model ? { url: skinUrl, metadata: { model } } : { url: skinUrl },
      ...(capeUrl ? { CAPE: { url: capeUrl } } : {}),
    },
  }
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
      horizon: '',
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
  state.users = {}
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
  prototypeObj?: object,
): SharedState<T> & { commit: (method: string, ...args: any[]) => Promise<void> } {
  const emitter = new SimpleEmitter()
  // Expose a plain shallow object clone so `useState` in syncableState.ts hooks
  // all prototype mutation methods via `.commit(method, ...args)` while keeping
  // `raw` updated for persistence.
  const state = { ...(raw as Record<string, any>) } as SharedState<T> & Record<string, any>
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
      const payload = args.length <= 1 ? args[0] : args
      const protoFn = (prototypeObj as any)?.[method] ?? (Object.getPrototypeOf(raw) as any)?.[method]
      if (typeof protoFn === 'function') {
        protoFn.apply(raw, args)
      }
      await onCommit(method, args)
      if (!emitter.hasListeners('*') && typeof protoFn === 'function') {
        protoFn.apply(state, args)
      } else {
        Object.assign(state, raw)
      }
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
  if (win.__frostAndroidBridge && win.serviceChannels) return
  const getNativeBridge = (): NativeFrostAndroid | undefined => win.FrostAndroid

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
        let parsed: any
        if (payloadJson) {
          try {
            parsed = JSON.parse(payloadJson)
          } catch (parseErr) {
            // Fallback for older native builds returning raw file paths without JSON quotes
            if (ok && (payloadJson.startsWith('/') || payloadJson.startsWith('http'))) {
              parsed = payloadJson
            } else {
              throw parseErr
            }
          }
        }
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
            if (svcKey === 'LaunchService' && eventName === 'launch-error') {
              const exited = Array.from(activeGameProcesses.keys())
              activeGameProcesses.clear()
              for (const pid of exited) {
                getServiceEmitter('LaunchService').emit('minecraft-exit', { pid })
              }
            }
            const args = Array.isArray(payload) ? payload : [payload]
            getServiceEmitter(svcKey).emit(eventName, ...args)
          }
        }
      } catch (err) {
        console.warn('[AndroidBridge] emit parse error:', err)
      }
    },
  }

  async function tryNativeCall(
    serviceKey: string,
    method: string,
    args: any[],
    timeoutMs = 120000,
  ): Promise<{ handled: boolean; value?: any }> {
    if (!getNativeBridge()?.callService) {
      return { handled: false }
    }
    const reqId = `req_${requestSeq++}`
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        if (pendingNative.has(reqId)) {
          pendingNative.delete(reqId)
          resolve({ handled: false })
        }
      }, timeoutMs)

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
        getNativeBridge()!.callService!(reqId, serviceKey, method, JSON.stringify(args))
      } catch {
        window.clearTimeout(timer)
        pendingNative.delete(reqId)
        resolve({ handled: false })
      }
    })
  }

  const androidFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    if (getNativeBridge()?.callService) {
      const headerEntries: Record<string, string> = {}
      if (init?.headers) {
        new Headers(init.headers).forEach((v, k) => {
          headerEntries[k] = v
        })
      }
      const res = await tryNativeCall(
        'AndroidHttp',
        'fetch',
        [
          {
            url,
            method: init?.method || 'GET',
            headers: headerEntries,
            body: typeof init?.body === 'string' ? init.body : undefined,
          },
        ],
        30000,
      )
      if (res.handled && res.value && typeof res.value.status === 'number') {
        const status = res.value.status as number
        const noBody = status === 204 || status === 205 || status === 304
        return new Response(noBody ? null : String(res.value.body ?? ''), {
          status,
          statusText: String(res.value.statusText || ''),
          headers: res.value.headers || {},
        })
      }
    }
    return window.fetch(input, init)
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
  const settingsState = createSharedStateWrapper(settingsRaw, 'Settings', () => {
    saveJson(STORAGE_KEYS.settings, settingsRaw)
  }, undefined, Settings.prototype)

  const instanceStateRaw = new InstanceState()
  const savedInstances = loadJson<Instance[]>(STORAGE_KEYS.instances)
  const initialInstances = savedInstances?.length
    ? savedInstances
    : (hasNativeAndroidBridge() ? [] : [createDefaultInstance()])
  instanceStateRaw.instances = initialInstances.map((i) => ({ ...i }))
  instanceStateRaw.all = Object.fromEntries(initialInstances.map((i) => [i.path, { ...i }]))
  if (!hasNativeAndroidBridge() && !localStorage.getItem(STORAGE_KEYS.selectedInstance) && initialInstances[0]) {
    localStorage.setItem(STORAGE_KEYS.selectedInstance, initialInstances[0].path)
  }
  const instancesState = createSharedStateWrapper(
    instanceStateRaw,
    'InstanceState',
    () => {
      saveJson(STORAGE_KEYS.instances, instanceStateRaw.instances)
    },
    async () => {
      const nativeRes = await tryNativeCall('InstanceService', 'getSharedInstancesState', [], 15000)
      if (nativeRes.handled && Array.isArray(nativeRes.value?.instances)) {
        const list = nativeRes.value.instances as Instance[]
        instanceStateRaw.instances = list.map((i) => ({ ...i }))
        instanceStateRaw.all = Object.fromEntries(list.map((i) => [i.path, { ...i }]))
        ;(instancesState as any).instances = list.map((i) => ({ ...i }))
        ;(instancesState as any).all = Object.fromEntries(list.map((i) => [i.path, { ...i }]))
        saveJson(STORAGE_KEYS.instances, instanceStateRaw.instances)
      }
    },
    InstanceState.prototype,
  )

  const savedUsers = loadJson<Record<string, UserProfile>>(STORAGE_KEYS.users)
  const userStateRaw = createDefaultUserState()
  if (savedUsers && Object.keys(savedUsers).length > 0) {
    const cleanedUsers = { ...savedUsers }
    if (Object.keys(cleanedUsers).length === 1 && cleanedUsers['frost-android-offline']) {
      delete cleanedUsers['frost-android-offline']
      try {
        if (localStorage.getItem('selectedUserId') === 'frost-android-offline') {
          localStorage.removeItem('selectedUserId')
        }
      } catch {
        // ignore storage errors
      }
      saveJson(STORAGE_KEYS.users, cleanedUsers)
    }
    userStateRaw.users = cleanedUsers
  }
  const userSecrets = loadJson<Record<string, { accessToken: string; refreshToken?: string; clientToken?: string }>>(
    STORAGE_KEYS.userSecrets,
  ) || {}
  const saveSecret = (userId: string, secret: { accessToken: string; refreshToken?: string; clientToken?: string }) => {
    userSecrets[userId] = secret
    saveJson(STORAGE_KEYS.userSecrets, userSecrets)
  }
  const userState = createSharedStateWrapper(
    userStateRaw,
    'UserState',
    () => {
      saveJson(STORAGE_KEYS.users, userStateRaw.users)
    },
    undefined,
    UserState.prototype,
  )

  let authoritiesCache: AuthorityMetadata[] = (() => {
    const defaults = getDefaultAndroidAuthorities()
    const stored = loadJson<AuthorityMetadata[]>(STORAGE_KEYS.yggdrasilServices)
    if (!stored?.length) return defaults
    const map = new Map<string, AuthorityMetadata>()
    for (const a of defaults) map.set(a.authority, a)
    for (const a of stored) map.set(a.authority, a)
    return Array.from(map.values())
  })()
  const saveAuthorities = () => {
    saveJson(
      STORAGE_KEYS.yggdrasilServices,
      authoritiesCache.filter((a) => a.kind === 'yggdrasil'),
    )
  }

  let activeLoginAbort: AbortController | undefined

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
  const javaState = createSharedStateWrapper(javaStateRaw, 'JavaState', () => {}, undefined, JavaState.prototype)

  const localVersionsRaw = new LocalVersions()
  const savedLocalVersions = loadJson<VersionHeader[]>(STORAGE_KEYS.localVersions)
  localVersionsRaw.local = hasNativeAndroidBridge()
    ? (savedLocalVersions ?? [])
    : (savedLocalVersions?.length
      ? savedLocalVersions
      : [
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
        ])
  const localVersionsState = createSharedStateWrapper(
    localVersionsRaw,
    'LocalVersions',
    () => {
      saveJson(STORAGE_KEYS.localVersions, localVersionsRaw.local)
    },
    undefined,
    LocalVersions.prototype,
  )

  type StoredResourceMeta = Record<string, {
    modrinth?: { projectId: string; versionId: string }
    curseforge?: { projectId: number; fileId: number }
    icons?: string[]
  }>
  const loadResourceMeta = (instancePath: string): StoredResourceMeta =>
    loadJson<StoredResourceMeta>(`${STORAGE_KEYS.resourceMetaPrefix}${instancePath}`) || {}
  const saveResourceMeta = (instancePath: string, meta: StoredResourceMeta) => {
    saveJson(`${STORAGE_KEYS.resourceMetaPrefix}${instancePath}`, meta)
  }

  const mergeResourceMetadata = (instancePath: string, files: any[]) => {
    const metaMap = loadResourceMeta(instancePath)
    return files.map((f) => {
      const cleanName = String(f.fileName || '').replace(/\.disabled$/, '')
      const relKey = `${f.domain || 'mods'}/${cleanName}`
      const savedMeta = metaMap[relKey] || metaMap[cleanName]
      if (!savedMeta) return f
      return {
        ...f,
        metadata: {
          ...f.metadata,
          ...(savedMeta.modrinth ? { modrinth: savedMeta.modrinth } : {}),
          ...(savedMeta.curseforge ? { curseforge: savedMeta.curseforge } : {}),
        },
        ...(savedMeta.icons?.length && !f.icons?.length ? { icons: savedMeta.icons } : {}),
      }
    })
  }

  const resourceStateMap = new Map<
    string,
    {
      raw: ResourceState
      shared: SharedState<ResourceState> & { commit: (method: string, ...args: any[]) => Promise<void> }
      instancePath: string
      domain: string
    }
  >()
  const getResourceWatchState = (
    storagePrefix: string,
    instancePath: string,
    domain: string,
    initialFiles?: any[],
  ) => {
    const key = `${storagePrefix}${instancePath}`
    const existing = resourceStateMap.get(key)
    if (existing) {
      if (initialFiles) {
        const merged = mergeResourceMetadata(instancePath, initialFiles)
        existing.raw.files = merged.map((f) => ({ ...f }))
        ;(existing.shared as any).files = merged.map((f) => ({ ...f }))
        saveJson(key, existing.raw.files)
      }
      return existing.shared
    }
    const raw = new ResourceState()
    raw.files = mergeResourceMetadata(instancePath, initialFiles ?? loadJson<any[]>(key) ?? [])
    const shared = createSharedStateWrapper(
      raw,
      key,
      () => {
        saveJson(key, raw.files)
      },
      async () => {
        const serviceKey =
          domain === 'resourcepacks'
            ? 'InstanceResourcePacksService'
            : domain === 'shaderpacks'
              ? 'InstanceShaderPacksService'
              : 'InstanceModsService'
        const nativeRes = await tryNativeCall(serviceKey, 'watch', [instancePath], 15000)
        if (nativeRes.handled && Array.isArray(nativeRes.value?.files)) {
          const merged = mergeResourceMetadata(instancePath, nativeRes.value.files)
          raw.files = merged.map((f) => ({ ...f }))
          ;(shared as any).files = merged.map((f) => ({ ...f }))
          saveJson(key, raw.files)
        }
      },
      ResourceState.prototype,
    )
    resourceStateMap.set(key, { raw, shared, instancePath, domain })
    return shared
  }

  const modGroupState = createSharedStateWrapper(new InstanceModsGroupState(), 'InstanceModsGroupState', () => {}, undefined, InstanceModsGroupState.prototype)
  const modpackState = createSharedStateWrapper(new ModpackState(), 'ModpackState', () => {}, undefined, ModpackState.prototype)
  const gameOptionsRaw = new GameOptionsState()
  const gameOptionsState = createSharedStateWrapper(gameOptionsRaw, 'GameOptionsState', () => {}, undefined, GameOptionsState.prototype)
  const savesState = createSharedStateWrapper(new Saves(), 'Saves', () => {}, undefined, Saves.prototype)
  const serverInfoState = createSharedStateWrapper(new ServerInfoState(), 'ServerInfoState', () => {}, undefined, ServerInfoState.prototype)
  const collectionState = createSharedStateWrapper(new LocalCollectionState(), 'LocalCollectionState', () => {}, undefined, LocalCollectionState.prototype)
  const installStatusRaw = new InstanceInstallStatus()
  installStatusRaw.unresolvedFiles = []
  const installStatusState = createSharedStateWrapper(installStatusRaw, 'InstanceInstallStatus', () => {}, undefined, InstanceInstallStatus.prototype)
  const activeGameProcesses = new Map<number, { pid: number; launchId: string; options: any; side: string; ready: boolean }>()
  const syncedNativeVersions = new Set<string>()

  let cachedMcVersions: any
  async function fetchMinecraftVersions() {
    if (cachedMcVersions) return cachedMcVersions
    try {
      const res = await androidFetch('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json')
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
          id: '1.21.1',
          type: 'release',
          time: '2024-08-08T10:00:00Z',
          releaseTime: '2024-08-08T10:00:00Z',
          url: '',
        },
        {
          id: '1.20.4',
          type: 'release',
          time: '2023-12-07T10:00:00Z',
          releaseTime: '2023-12-07T10:00:00Z',
          url: '',
        },
        {
          id: '1.20.1',
          type: 'release',
          time: '2023-06-12T10:00:00Z',
          releaseTime: '2023-06-12T10:00:00Z',
          url: '',
        },
      ],
    }
  }

  let cachedFabricVersions: { gameVersions: string[]; loaderVersions: any[] } | undefined
  async function fetchFabricVersions() {
    if (cachedFabricVersions) return cachedFabricVersions
    try {
      const res = await androidFetch('https://meta.fabricmc.net/v2/versions')
      if (res.ok) {
        const data = await res.json()
        cachedFabricVersions = {
          gameVersions: Array.isArray(data.game) ? data.game.map((g: any) => String(g.version)) : [],
          loaderVersions: Array.isArray(data.loader) ? data.loader : [],
        }
        return cachedFabricVersions
      }
    } catch {
      // fallback below
    }
    return {
      gameVersions: ['1.21.4', '1.21.1', '1.20.4', '1.20.1'],
      loaderVersions: [{ separator: '.', build: 16, maven: 'net.fabricmc:fabric-loader:0.16.10', version: '0.16.10', stable: true }],
    }
  }

  let cachedQuiltVersions: { gameVersions: string[]; loaderVersions: any[] } | undefined
  async function fetchQuiltVersions() {
    if (cachedQuiltVersions) return cachedQuiltVersions
    try {
      const [gRes, lRes] = await Promise.all([
        androidFetch('https://meta.quiltmc.org/v3/versions/game'),
        androidFetch('https://meta.quiltmc.org/v3/versions/loader'),
      ])
      if (gRes.ok && lRes.ok) {
        const games = await gRes.json()
        const loaders = await lRes.json()
        cachedQuiltVersions = {
          gameVersions: Array.isArray(games) ? games.map((g: any) => String(g.version)) : [],
          loaderVersions: Array.isArray(loaders) ? loaders : [],
        }
        return cachedQuiltVersions
      }
    } catch {
      // fallback below
    }
    return {
      gameVersions: ['1.21.4', '1.21.1', '1.20.4'],
      loaderVersions: [{ separator: '.', build: 27, maven: 'org.quiltmc:quilt-loader:0.27.1', version: '0.27.1' }],
    }
  }

  const neoForgeCache = new Map<string, string[]>()
  async function fetchNeoForgedVersions(mcVersion: string) {
    if (!mcVersion) return []
    if (neoForgeCache.has(mcVersion)) return neoForgeCache.get(mcVersion)!
    try {
      const res = await androidFetch('https://maven.neoforged.net/api/maven/versions/releases/net/neoforged/neoforged')
      if (res.ok) {
        const json = await res.json()
        const parts = mcVersion.split('.')
        const prefix = parts.length >= 2 && parts[0] === '1'
          ? `${parts[1]}.${parts[2] ?? '0'}.`
          : `${mcVersion}.`
        const matched = (Array.isArray(json.versions) ? json.versions : [])
          .filter((v: string) => typeof v === 'string' && v.startsWith(prefix))
          .reverse()
        neoForgeCache.set(mcVersion, matched)
        return matched
      }
    } catch {
      // ignore offline error
    }
    return []
  }

  let cachedForgePromos: Record<string, string> | undefined
  async function fetchForgeVersions(mcVersion: string) {
    if (!mcVersion) return []
    try {
      if (!cachedForgePromos) {
        const res = await androidFetch('https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json')
        if (res.ok) {
          const data = await res.json()
          cachedForgePromos = data?.promos || {}
        }
      }
      if (cachedForgePromos) {
        const list: any[] = []
        const latest = cachedForgePromos[`${mcVersion}-latest`]
        const recommended = cachedForgePromos[`${mcVersion}-recommended`]
        if (recommended) {
          list.push({ version: recommended, mcversion: mcVersion, type: 'recommended' })
        }
        if (latest && latest !== recommended) {
          list.push({ version: latest, mcversion: mcVersion, type: 'latest' })
        }
        return list
      }
    } catch {
      // ignore offline error
    }
    return []
  }

  const parseXErrReason = (xErr: number): Extract<UserException['exception'], { type: 'userExchangeXboxTokenFailed' }>['reason'] | undefined => {
    const map: Record<number, Extract<UserException['exception'], { type: 'userExchangeXboxTokenFailed' }>['reason']> = {
      2148916227: 'BANNED',
      2148916233: 'NO_XBOX_PROFILE',
      2148916235: 'REGION_LOCKED',
      2148916236: 'ADULT_VERIFICATION_REQUIRED',
      2148916237: 'ADULT_VERIFICATION_REQUIRED',
      2148916238: 'CHILD_ACCOUNT',
    }
    return map[xErr]
  }

  const syncUserToNative = async (profile: UserProfile) => {
    const secret = userSecrets[profile.id]
    const activeGameProfile = profile.profiles[profile.selectedProfile]
    await tryNativeCall(
      'UserService',
      'syncAccount',
      [
        {
          userId: profile.id,
          username: activeGameProfile?.name || profile.username,
          profileId: activeGameProfile?.id || profile.selectedProfile || '0000000000003000a000000000000001',
          accessToken: secret?.accessToken || '0',
          clientToken: secret?.clientToken || '0',
          authority: profile.authority,
          isMicrosoft: profile.authority === AUTHORITY_MICROSOFT,
          expiredAt: profile.expiredAt,
        },
      ],
      10000,
    ).catch(() => {})
  }

  const exchangeMicrosoftForMinecraft = async (msAccessToken: string, refreshToken: string | undefined, hintUsername: string, signal: AbortSignal): Promise<UserProfile> => {
    const authenticator = new MicrosoftAuthenticator({ fetch: androidFetch })
    let xstsRes
    try {
      const tokens = await authenticator.acquireXBoxToken(msAccessToken, signal)
      xstsRes = tokens.minecraftXstsResponse
    } catch (e: any) {
      if (typeof e?.XErr !== 'undefined') {
        const xErr = Number(e.XErr)
        throw new UserException({
          type: 'userExchangeXboxTokenFailed',
          xErr,
          reason: parseXErrReason(xErr),
        }, e.message || 'Xbox Live authorization failed')
      }
      // Fallback without WebCrypto device token if WebView crypto.subtle is restricted
      try {
        const xbl = await authenticator.authenticateXboxLive(msAccessToken, signal)
        xstsRes = await authenticator.authorizeXboxLive(xbl.Token, 'rp://api.minecraftservices.com/', signal)
      } catch (inner: any) {
        if (typeof inner?.XErr !== 'undefined') {
          const xErr = Number(inner.XErr)
          throw new UserException({
            type: 'userExchangeXboxTokenFailed',
            xErr,
            reason: parseXErrReason(xErr),
          }, inner.message || 'Xbox Live authorization failed')
        }
        throw inner
      }
    }

    const uhs = xstsRes?.DisplayClaims?.xui?.[0]?.uhs || ''
    const mcAuth = await authenticator.loginMinecraftWithXBox(uhs, xstsRes.Token, signal)
    const profileResp = await androidFetch('https://api.minecraftservices.com/minecraft/profile', {
      headers: { Authorization: `Bearer ${mcAuth.access_token}` },
      signal,
    })
    if (profileResp.status === 404) {
      throw new UserException({
        type: 'fetchMinecraftProfileFailed',
        errorType: 'ProfileNotFoundError',
        error: 'NOT_FOUND',
        errorMessage: 'Minecraft profile not found on this Microsoft account',
        developerMessage: 'ProfileNotFoundError',
      }, 'Minecraft profile not found')
    }
    if (!profileResp.ok) {
      throw new UserException({
        type: 'fetchMinecraftProfileFailed',
        errorType: `HTTP_${profileResp.status}`,
        error: `HTTP_${profileResp.status}`,
        errorMessage: await profileResp.text(),
        developerMessage: 'Failed to fetch Minecraft profile',
      }, 'Failed to fetch Minecraft profile')
    }
    const mcProfile = (await profileResp.json()) as {
      id: string
      name: string
      skins?: Array<{ id: string; state: 'ACTIVE' | 'INACTIVE'; url: string; variant: 'CLASSIC' | 'SLIM' }>
      capes?: Array<{ id: string; state: 'ACTIVE' | 'INACTIVE'; url: string; alias?: string }>
    }
    const activeSkin = mcProfile.skins?.find((s) => s.state === 'ACTIVE') || mcProfile.skins?.[0]
    const profileId = mcProfile.id
    const userId = normalizeUserId(profileId, AUTHORITY_MICROSOFT)
    const userProfile: UserProfile = {
      id: userId,
      username: hintUsername || mcProfile.name,
      invalidated: false,
      authority: AUTHORITY_MICROSOFT,
      expiredAt: Date.now() + (mcAuth.expires_in || 86400) * 1000,
      selectedProfile: profileId,
      profiles: {
        [profileId]: {
          id: profileId,
          name: mcProfile.name,
          textures: {
            SKIN: activeSkin?.url
              ? { url: activeSkin.url, ...(activeSkin.variant === 'SLIM' ? { metadata: { model: 'slim' } } : {}) }
              : { url: '' },
          },
          skins: mcProfile.skins,
          capes: mcProfile.capes,
        },
      },
    }
    saveSecret(userId, { accessToken: mcAuth.access_token, refreshToken })
    return userProfile
  }

  const loginWithMicrosoft = async (opts: LoginOptions, signal: AbortSignal): Promise<UserProfile> => {
    const userEmitter = getServiceEmitter('UserService')
    const dcBody = new URLSearchParams({
      client_id: MICROSOFT_CLIENT_ID,
      scope: 'XboxLive.signin XboxLive.offline_access offline_access',
    })
    const dcResp = await androidFetch('https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: dcBody.toString(),
      signal,
    })
    if (!dcResp.ok) {
      throw new UserException({
        type: 'userAcquireMicrosoftTokenFailed',
        reason: 'NETWORK_ERROR',
      }, `Device code request failed (${dcResp.status})`)
    }
    const dc = (await dcResp.json()) as {
      device_code: string
      user_code: string
      verification_uri: string
      expires_in: number
      interval?: number
      message?: string
    }

    userEmitter.emit('microsoft-authorize-url', dc.verification_uri)
    userEmitter.emit('device-code', {
      userCode: dc.user_code,
      deviceCode: dc.device_code,
      verificationUri: dc.verification_uri,
      expiresIn: dc.expires_in,
      interval: dc.interval ?? 5,
      message: dc.message || '',
    })
    getNativeBridge()?.openUrl?.(dc.verification_uri)

    const deadline = Date.now() + (dc.expires_in || 600) * 1000
    let intervalMs = Math.max(3000, (dc.interval || 5) * 1000)

    while (Date.now() < deadline) {
      if (signal.aborted) {
        throw new UserException({ type: 'userAcquireMicrosoftTokenFailed', reason: 'USER_CANCELED' }, 'Login cancelled')
      }
      await new Promise((resolve) => window.setTimeout(resolve, intervalMs))
      if (signal.aborted) {
        throw new UserException({ type: 'userAcquireMicrosoftTokenFailed', reason: 'USER_CANCELED' }, 'Login cancelled')
      }
      const tokenBody = new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        client_id: MICROSOFT_CLIENT_ID,
        device_code: dc.device_code,
      })
      const tokenResp = await androidFetch('https://login.microsoftonline.com/consumers/oauth2/v2.0/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: tokenBody.toString(),
        signal,
      })
      const tokenJson = (await tokenResp.json().catch(() => ({}))) as {
        access_token?: string
        refresh_token?: string
        error?: string
        error_description?: string
      }
      if (tokenResp.ok && tokenJson.access_token) {
        return exchangeMicrosoftForMinecraft(tokenJson.access_token, tokenJson.refresh_token, opts.username || '', signal)
      }
      if (tokenJson.error === 'authorization_pending') {
        continue
      }
      if (tokenJson.error === 'slow_down') {
        intervalMs += 3000
        continue
      }
      if (tokenJson.error === 'expired_token') {
        throw new UserException({ type: 'loginTimeout' }, 'Device code expired, please try again')
      }
      if (tokenJson.error === 'access_denied') {
        throw new UserException({ type: 'userAcquireMicrosoftTokenFailed', reason: 'USER_CANCELED' }, 'Access denied')
      }
      throw new UserException({
        type: 'userAcquireMicrosoftTokenFailed',
      }, tokenJson.error_description || tokenJson.error || 'Microsoft token error')
    }
    throw new UserException({ type: 'loginTimeout' }, 'Microsoft sign-in timed out')
  }

  const loginWithYggdrasil = async (opts: LoginOptions, signal: AbortSignal): Promise<UserProfile> => {
    const authority = opts.authority
    const client = new YggdrasilThirdPartyClient(authority, { fetch: androidFetch })
    const clientToken = crypto?.randomUUID?.()?.replace(/-/g, '') || `${Date.now()}`
    try {
      const auth = await client.login({
        username: opts.username,
        password: opts.password ?? '',
        requestUser: true,
        clientToken,
      }, signal)

      const profilesRecord: Record<string, GameProfileAndTexture> = {}
      const list = auth.availableProfiles?.length
        ? auth.availableProfiles
        : auth.selectedProfile
          ? [auth.selectedProfile]
          : []
      for (const p of list) {
        try {
          const full = await client.lookup(p.id, true, signal)
          profilesRecord[p.id] = toGameProfileAndTexture(full)
        } catch {
          profilesRecord[p.id] = toGameProfileAndTexture(p)
        }
      }
      const selectedId = auth.selectedProfile?.id || list[0]?.id || ''
      const rawUserId = auth.user?.id || selectedId || opts.username
      const userId = normalizeUserId(rawUserId, authority)
      const userProfile: UserProfile = {
        id: userId,
        username: opts.username,
        invalidated: false,
        authority,
        expiredAt: Date.now() + 86400_000,
        selectedProfile: selectedId,
        profiles: profilesRecord,
      }
      saveSecret(userId, { accessToken: auth.accessToken, clientToken: auth.clientToken || clientToken })
      return userProfile
    } catch (e: any) {
      if (e instanceof YggdrasilError) {
        const invalid = e.error === 'ForbiddenOperationException' || e.error === 'IllegalArgumentException' || e.statusCode === 403
        throw new UserException({ type: invalid ? 'loginInvalidCredentials' : 'loginGeneral' }, e.errorMessage || e.message)
      }
      throw new UserException({ type: 'loginGeneral' }, e?.message || 'Yggdrasil authentication failed')
    }
  }

  const getWatchedForRelativePath = (instancePath: string, relPath: string) => {
    if (relPath.startsWith('resourcepacks/')) {
      return { prefix: STORAGE_KEYS.resourcePacksPrefix, domain: ResourceDomain.ResourcePacks }
    }
    if (relPath.startsWith('shaderpacks/')) {
      return { prefix: STORAGE_KEYS.shaderPacksPrefix, domain: ResourceDomain.ShaderPacks }
    }
    return { prefix: STORAGE_KEYS.modsPrefix, domain: ResourceDomain.Mods }
  }

  const recordResourceMarketMetadata = (instancePath: string, files: InstanceFile[]) => {
    const meta = loadResourceMeta(instancePath)
    let changed = false
    for (const f of files) {
      if (f.modrinth || f.curseforge || (f as ResolvedAndroidMarketFile).icon) {
        const cleanRel = String(f.path || '').replace(/^\/+/, '')
        const cleanName = cleanRel.split('/').pop() || cleanRel
        const icon = (f as ResolvedAndroidMarketFile).icon
        const entry = {
          ...(f.modrinth ? { modrinth: f.modrinth } : {}),
          ...(f.curseforge ? { curseforge: f.curseforge } : {}),
          ...(icon ? { icons: [icon] } : {}),
        }
        meta[cleanRel] = entry
        meta[cleanName] = entry
        changed = true
      }
    }
    if (changed) saveResourceMeta(instancePath, meta)
  }

  const installInstanceFiles = async (options: { path: string; oldFiles?: InstanceFile[]; files?: InstanceFile[] }) => {
    const instancePath = options.path || DEFAULT_INSTANCE_PATH
    const oldFiles = options.oldFiles || []
    const files = (options.files || []) as ResolvedAndroidMarketFile[]
    recordResourceMarketMetadata(instancePath, files)

    const nativeRes = await tryNativeCall(
      'InstanceInstallService',
      'installInstanceFiles',
      [{ path: instancePath, oldFiles, files }],
      180000,
    )
    if (!nativeRes.handled && getNativeBridge()?.callService) {
      throw new Error('Android native installer could not complete file download')
    }

    // Group updates per resource domain so UI lists refresh immediately
    const removedByPrefix = new Map<string, string[]>()
    for (const oldFile of oldFiles) {
      const rel = String(oldFile.path || '').replace(/^\/+/, '')
      const { prefix } = getWatchedForRelativePath(instancePath, rel)
      const fullPath = rel.startsWith('/') ? rel : `${instancePath}/${rel}`
      const arr = removedByPrefix.get(prefix) || []
      arr.push(fullPath)
      removedByPrefix.set(prefix, arr)
    }
    for (const [prefix, paths] of removedByPrefix) {
      const entry = resourceStateMap.get(`${prefix}${instancePath}`)
      if (entry) {
        await entry.shared.commit('filesUpdates', paths.map((p) => [p, ResourceAction.Remove]))
      }
    }

    const upsertsByDomain = new Map<string, { prefix: string; domain: ResourceDomain; items: any[] }>()
    for (const file of files) {
      const rel = String(file.path || '').replace(/^\/+/, '')
      const { prefix, domain } = getWatchedForRelativePath(instancePath, rel)
      const fileName = rel.split('/').pop() || rel
      const cleanName = fileName.replace(/\.(disabled|jar|zip)$/i, '')
      const fullPath = `${instancePath}/${rel}`
      const resourceObj = {
        path: fullPath,
        fileName,
        name: cleanName,
        size: file.size || 0,
        ino: Math.abs(fullPath.split('').reduce((a, c) => ((a << 5) - a + c.charCodeAt(0)) | 0, 0)),
        mtime: Date.now(),
        hash: file.hashes?.sha1 || file.hashes?.md5 || `${Date.now()}`,
        domain,
        storedDate: Date.now(),
        ...(file.icon ? { icons: [file.icon] } : {}),
        metadata: {
          ...(file.modrinth ? { modrinth: file.modrinth } : {}),
          ...(file.curseforge ? { curseforge: file.curseforge } : {}),
        },
      }
      const bucket = upsertsByDomain.get(prefix) || { prefix, domain, items: [] }
      bucket.items.push(resourceObj)
      upsertsByDomain.set(prefix, bucket)
    }

    for (const { prefix, items } of upsertsByDomain.values()) {
      const entry = resourceStateMap.get(`${prefix}${instancePath}`)
      if (entry) {
        await entry.shared.commit('filesUpdates', items.map((item) => [item, ResourceAction.Upsert]))
      } else {
        const key = `${prefix}${instancePath}`
        const current = loadJson<any[]>(key) || []
        const byPath = new Map(current.map((c) => [c.path, c]))
        for (const item of items) byPath.set(item.path, item)
        saveJson(key, Array.from(byPath.values()))
      }
    }
  }

  const syncResourceStateWithNative = async (serviceKey: string, prefix: string, domain: ResourceDomain, instancePath: string) => {
    const nativeRes = await tryNativeCall(serviceKey, 'watch', [instancePath], 15000)
    const files = nativeRes.handled && Array.isArray(nativeRes.value?.files)
      ? nativeRes.value.files
      : undefined
    return getResourceWatchState(prefix, instancePath, domain, files)
  }

  const handleResourceDomainService = async (
    domain: 'mods' | 'resourcepacks' | 'shaderpacks',
    resourceDomain: ResourceDomain,
    prefix: string,
    serviceKey: string,
    method: string,
    args: any[],
  ) => {
    if (method === 'watch') {
      const instancePath = String(args[0] || DEFAULT_INSTANCE_PATH)
      return syncResourceStateWithNative(serviceKey, prefix, resourceDomain, instancePath)
    }
    if (method === 'resolveFromMarket') {
      const opts = args[0] as InstallMarketOptionWithInstance
      return resolveMarketFilesForDomain(domain, opts)
    }
    if (method === 'installFromMarket') {
      const opts = args[0] as InstallMarketOptionWithInstance
      const files = await resolveMarketFilesForDomain(domain, opts)
      await installInstanceFiles({ path: opts.instancePath, oldFiles: [], files })
      return files.map((f) => `${opts.instancePath}/${f.path}`)
    }
    if (method === 'enable' || method === 'disable') {
      await tryNativeCall(serviceKey, method, args, 30000)
      const opts = args[0] as { path?: string; files?: Array<string | { path: string }> } | undefined
      if (opts?.path) {
        await syncResourceStateWithNative(serviceKey, prefix, resourceDomain, opts.path)
      }
      return
    }
    if (method === 'uninstall') {
      await tryNativeCall(serviceKey, method, args, 30000)
      const opts = args[0] as { path?: string; files?: Array<string | { path: string }> } | undefined
      if (opts?.path) {
        const watched = resourceStateMap.get(`${prefix}${opts.path}`)
        const pathsToRemove = (opts.files || [])
          .map((f) => (typeof f === 'string' ? f : f.path))
          .filter(Boolean)
        if (watched && pathsToRemove.length > 0) {
          await watched.shared.commit('filesUpdates', pathsToRemove.map((p) => [p, ResourceAction.Remove]))
        }
      }
      return
    }
    if (method === 'searchInstalled') {
      const query = String(args[0] || '').toLowerCase()
      const results: any[] = []
      for (const entry of resourceStateMap.values()) {
        for (const f of entry.raw.files) {
          if (!query || f.fileName?.toLowerCase().includes(query) || f.name?.toLowerCase().includes(query)) {
            results.push(f)
          }
        }
      }
      return results
    }
    return undefined
  }

  const installVersionForInstance = async (runtime: PartialRuntimeVersions, instancePath = '', selectedVersion = '') => {
    const versionId = getTargetVersionId(runtime, selectedVersion)
    const mcVersion = runtime.minecraft || '1.21.4'
    const installEmitter = getServiceEmitter('VersionInstallService')
    installEmitter.emit('install-progress', {
      message: `Preparing Minecraft ${mcVersion} metadata...`,
      progress: 5,
    })

    let mcVersionUrl = ''
    try {
      const mcManifest = await fetchMinecraftVersions()
      const vanillaEntry = Array.isArray(mcManifest?.versions)
        ? mcManifest.versions.find((v: any) => v.id === mcVersion)
        : undefined
      if (vanillaEntry?.url) {
        mcVersionUrl = String(vanillaEntry.url)
      }
    } catch {
      // Native installer fetches piston-meta directly as fallback
    }

    if (hasNativeAndroidBridge()) {
      const nativeRes = await tryNativeCall(
        'VersionInstallService',
        'installVersion',
        [
          {
            runtime,
            versionId,
            minecraftVersion: mcVersion,
            mcVersionUrl,
            gameDirectory: instancePath,
          },
        ],
        1800000,
      )
      if (!nativeRes.handled) {
        throw new Error('Android native version installer did not respond.')
      }
      if (nativeRes.value?.ok === false) {
        throw new Error(nativeRes.value.message || `Failed to install version ${versionId}.`)
      }
      const installedId = String(nativeRes.value?.version || versionId)
      syncedNativeVersions.add(installedId)
      syncedNativeVersions.add(versionId)

      const refreshed = await tryNativeCall('VersionService', 'getLocalVersions', [], 15000)
      if (refreshed.handled && Array.isArray(refreshed.value?.local)) {
        await localVersionsState.commit('localVersions', refreshed.value.local)
      }
      const matched = localVersionsRaw.local.find((v) => v.id === installedId)
      return { version: installedId, localVersion: matched }
    }

    // Browser preview fallback (without Android WebView bridge)
    let versionJsonStr = ''
    let vanillaOk = false
    try {
      if (mcVersionUrl) {
        const vResp = await androidFetch(mcVersionUrl)
        if (vResp.ok) {
          const vanillaJson = await vResp.text()
          vanillaOk = true
          if (!runtime.fabricLoader && !runtime.quiltLoader && !runtime.forge && !runtime.neoForged) {
            versionJsonStr = vanillaJson
          }
        }
      }
      if (runtime.fabricLoader) {
        const resp = await androidFetch(`https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(mcVersion)}/${encodeURIComponent(runtime.fabricLoader)}/profile/json`)
        if (resp.ok) versionJsonStr = await resp.text()
      } else if (runtime.quiltLoader) {
        const resp = await androidFetch(`https://meta.quiltmc.org/v3/versions/loader/${encodeURIComponent(mcVersion)}/${encodeURIComponent(runtime.quiltLoader)}/profile/json`)
        if (resp.ok) versionJsonStr = await resp.text()
      }
    } catch (err) {
      console.warn('[AndroidBridge] Failed to fetch version metadata for', versionId, err)
    }
    if (versionJsonStr || vanillaOk) {
      syncedNativeVersions.add(versionId)
    }
    const header: VersionHeader = {
      id: versionId,
      minecraft: mcVersion,
      fabric: runtime.fabricLoader || '',
      forge: runtime.forge || '',
      neoForged: runtime.neoForged || '',
      quilt: runtime.quiltLoader || '',
      optifine: runtime.optifine || '',
      labyMod: runtime.labyMod || '',
      folder: `/frost/versions/${versionId}`,
      pathChain: versionId === mcVersion ? [`/frost/versions/${versionId}`] : [`/frost/versions/${versionId}`, `/frost/versions/${mcVersion}`],
      inheritances: versionId === mcVersion ? [versionId] : [versionId, mcVersion],
      libraries: [],
      arguments: { game: [], jvm: [] },
      mainClass: runtime.fabricLoader || runtime.quiltLoader
        ? 'net.fabricmc.loader.impl.launch.knot.KnotClient'
        : 'net.minecraft.client.main.Main',
      minimumLauncherVersion: 21,
      releaseTime: new Date().toISOString(),
      time: new Date().toISOString(),
      type: 'release',
      assets: '19',
      path: instancePath,
    } as any
    await localVersionsState.commit('localVersionAdd', header)
    return { version: versionId, localVersion: header }
  }

  async function handleServiceCall(serviceKey: string, method: string, args: any[]): Promise<any> {
    switch (serviceKey) {
      case 'BaseService': {
        if (method === 'getSettings') return settingsState
        if (method === 'getEnvironment') {
          const nativeRes = await tryNativeCall(serviceKey, method, args, 5000)
          if (nativeRes.handled && nativeRes.value) return nativeRes.value
          const env: Environment = {
            os: 'linux',
            arch: 'arm64',
            osRelease: 'Android',
            env: 'android',
            version: '0.78.10-android',
            build: 1,
            region: navigator.language || 'en',
            gfw: false,
            gpu: true,
            steamDeck: false,
          }
          return env
        }
        if (method === 'getGameDataDirectory') {
          const nativeRes = await tryNativeCall(serviceKey, method, args, 5000)
          return nativeRes.handled ? nativeRes.value : '/frost'
        }
        if (method === 'getMemoryStatus') {
          const nativeRes = await tryNativeCall(serviceKey, method, args, 5000)
          if (nativeRes.handled && nativeRes.value) return nativeRes.value
          const deviceMemGb = (navigator as any).deviceMemory || 4
          const total = deviceMemGb * 1024 * 1024 * 1024
          return { total, free: Math.round(total * 0.45) }
        }
        if (method === 'getNetworkStatus') return { pools: {}, downloadSpeed: 0 }
        if (method === 'handleUrl' && typeof args[0] === 'string') {
          const nb = getNativeBridge()
          if (nb?.openUrl) nb.openUrl(args[0])
          else window.open(args[0], '_blank')
          return true
        }
        if (method === 'validateDataDictionary') return undefined
        return undefined
      }

      case 'InstanceService': {
        if (method === 'getSharedInstancesState') {
          await instancesState.revalidate()
          return instancesState
        }
        if (method === 'createInstance') {
          const option = args[0] || {}
          const nativeRes = await tryNativeCall(serviceKey, method, [option], 15000)
          const base = createDefaultInstance()
          const name = String(option.name || `Frost-${Date.now()}`).trim()
          const path = String(
            (nativeRes.handled && typeof nativeRes.value === 'string' && nativeRes.value) ||
            option.path ||
            `/frost/instances/${name.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
          )
          const runtime = {
            minecraft: option.runtime?.minecraft || '1.21.4',
            forge: option.runtime?.forge || '',
            neoForged: option.runtime?.neoForged || '',
            fabricLoader: option.runtime?.fabricLoader || '',
            quiltLoader: option.runtime?.quiltLoader || '',
            optifine: option.runtime?.optifine || '',
            labyMod: option.runtime?.labyMod || '',
          }
          const resolvedVerId = getTargetVersionId(runtime, option.version || '')
          let installedVerId = resolvedVerId
          try {
            const installRes = await installVersionForInstance(runtime, path, resolvedVerId)
            if (installRes?.version) {
              installedVerId = installRes.version
            }
          } catch (installErr) {
            if (nativeRes.handled) {
              await tryNativeCall(serviceKey, 'deleteInstance', [path], 15000).catch(() => {})
            }
            throw installErr
          }

          if (installedVerId !== resolvedVerId && nativeRes.handled) {
            await tryNativeCall(serviceKey, 'editInstance', [{ instancePath: path, version: installedVerId }], 15000).catch(() => {})
          }
          await tryNativeCall('InstanceOptionsService', 'editGameSetting', [{
            instancePath: path,
            ...ANDROID_LOWEST_GRAPHICS_SETTINGS,
          }], 10000).catch(() => {})

          const created: Instance = {
            ...base,
            ...option,
            name,
            path,
            version: installedVerId,
            edition: 'java',
            runtime,
            creationDate: Date.now(),
            lastAccessDate: Date.now(),
          }
          await instancesState.commit('instanceAdd', created)
          return path
        }
        if (method === 'editInstance') {
          const opts = args[0]
          if (opts?.instancePath) {
            await tryNativeCall(serviceKey, method, [opts], 15000)
            const payload = { ...opts, path: opts.instancePath }
            await instancesState.commit('instanceEdit', payload)
          }
          return
        }
        if (method === 'deleteInstance' && typeof args[0] === 'string') {
          await tryNativeCall(serviceKey, method, args, 15000)
          await instancesState.commit('instanceRemove', args[0])
          return
        }
        return undefined
      }

      case 'InstanceModsService':
        return handleResourceDomainService('mods', ResourceDomain.Mods, STORAGE_KEYS.modsPrefix, serviceKey, method, args)

      case 'InstanceModsGroupService': {
        if (method === 'getGroupState') return modGroupState
        return {}
      }

      case 'InstanceResourcePacksService':
        return handleResourceDomainService('resourcepacks', ResourceDomain.ResourcePacks, STORAGE_KEYS.resourcePacksPrefix, serviceKey, method, args)

      case 'InstanceShaderPacksService':
        return handleResourceDomainService('shaderpacks', ResourceDomain.ShaderPacks, STORAGE_KEYS.shaderPacksPrefix, serviceKey, method, args)

      case 'InstanceSavesService': {
        if (method === 'watch') return savesState
        return undefined
      }

      case 'InstanceOptionsService': {
        if (method === 'watch') {
          const instancePath = String(args[0] || '')
          if (instancePath) {
            const nativeRes = await tryNativeCall(serviceKey, 'getGameOptions', [instancePath], 10000)
            if (nativeRes.handled && nativeRes.value && typeof nativeRes.value === 'object') {
              await gameOptionsState.commit('gameOptionsSet', nativeRes.value)
            }
          }
          return gameOptionsState
        }
        if (method === 'getGameOptions') {
          const instancePath = String(args[0] || '')
          const nativeRes = await tryNativeCall(serviceKey, 'getGameOptions', [instancePath], 10000)
          if (nativeRes.handled && nativeRes.value) return nativeRes.value
          return loadJson(`${STORAGE_KEYS.gameOptionsPrefix}${instancePath}`) || { ...ANDROID_LOWEST_GRAPHICS_SETTINGS }
        }
        if (method === 'editGameSetting' || method === 'editGameOptions') {
          const opts = args[0] || {}
          if (opts.instancePath || opts.path) {
            const targetPath = String(opts.instancePath || opts.path)
            await tryNativeCall(serviceKey, 'editGameSetting', [{ ...opts, instancePath: targetPath }], 10000)
            const prev = loadJson<Record<string, any>>(`${STORAGE_KEYS.gameOptionsPrefix}${targetPath}`) || {}
            saveJson(`${STORAGE_KEYS.gameOptionsPrefix}${targetPath}`, { ...prev, ...opts })
          }
          await gameOptionsState.commit('gameOptionsSet', opts)
          return
        }
        if (method === 'getShaderOptions' || method === 'getIrisShaderOptions' || method === 'getOculusShaderOptions') {
          return { shaderPack: gameOptionsRaw.shaderPack || '' }
        }
        if (method === 'editShaderOptions' || method === 'editIrisShaderOptions' || method === 'editOculusShaderOptions') {
          const opts = args[0] || {}
          if (typeof opts.shaderPack === 'string') {
            await gameOptionsState.commit('shaderPackSet', opts.shaderPack)
          }
          return
        }
        return undefined
      }

      case 'InstanceServerInfoService': {
        if (method === 'watch') return serverInfoState
        return undefined
      }

      case 'InstanceInstallService': {
        if (method === 'watchInstanceInstall') {
          const targetInstance = String(args[0] || DEFAULT_INSTANCE_PATH)
          installStatusRaw.instance = targetInstance
          installStatusRaw.unresolvedFiles = []
          installStatusRaw.pendingFileCount = 0
          ;(installStatusState as any).instance = targetInstance
          ;(installStatusState as any).unresolvedFiles = []
          ;(installStatusState as any).pendingFileCount = 0
          return installStatusState
        }
        if (method === 'installInstanceFiles') {
          await installInstanceFiles(args[0])
          return
        }
        if (method === 'getInstanceInstallManifest') {
          const p = String(args[0] || '')
          return loadJson(`${STORAGE_KEYS.installManifestPrefix}${p}`)
        }
        if (method === 'stageInstanceFiles' || method === 'setInstanceInstallManifest') {
          const opts = args[0] || {}
          const manifest = {
            instance: opts.path,
            files: opts.files || [],
            oldFiles: opts.oldFiles || [],
          }
          saveJson(`${STORAGE_KEYS.installManifestPrefix}${opts.path}`, manifest)
          return manifest
        }
        if (method === 'applyInstanceInstallManifest') {
          const p = String(args[0] || '')
          const manifest = loadJson<{ instance: string; files: InstanceFile[]; oldFiles: InstanceFile[] }>(
            `${STORAGE_KEYS.installManifestPrefix}${p}`,
          )
          if (manifest) {
            await installInstanceFiles({ path: p, files: manifest.files, oldFiles: manifest.oldFiles })
            localStorage.removeItem(`${STORAGE_KEYS.installManifestPrefix}${p}`)
          }
          return
        }
        if (method === 'discardInstanceInstallManifest') {
          localStorage.removeItem(`${STORAGE_KEYS.installManifestPrefix}${String(args[0] || '')}`)
          return
        }
        return undefined
      }

      case 'ModpackService': {
        if (method === 'getModpackState') return modpackState
        if (method === 'installModapckFromMarket') {
          const opts = args[0] as InstallMarketOptions
          const resolved = await resolveMarketFilesForDomain('', opts)
          const first = resolved[0]
          if (!first || !first.downloads[0]) {
            throw new Error('Marketplace did not return a modpack download URL')
          }
          const nativeRes = await tryNativeCall(
            'ModpackService',
            'downloadModpack',
            [{ url: first.downloads[0], fileName: first.path, hashes: first.hashes }],
            180000,
          )
          const localPath = (nativeRes.handled && typeof nativeRes.value === 'string' && nativeRes.value)
            ? nativeRes.value
            : `/frost/modpacks/${first.path}`
          saveJson(`${STORAGE_KEYS.modpackCachePrefix}${localPath}`, {
            fileName: first.path,
            url: first.downloads[0],
            icon: first.icon,
            modrinth: first.modrinth,
            curseforge: first.curseforge,
          })
          return [localPath]
        }
        if (method === 'importModpack') {
          const modpackPath = String(args[0] || '')
          const iconUrl = typeof args[1] === 'string' ? args[1] : undefined
          const upstream = args[2]
          const targetInstancePath = typeof args[3] === 'string' ? args[3] : undefined

          const nativeRes = await tryNativeCall(
            'ModpackService',
            'importModpack',
            [{ path: modpackPath, icon: iconUrl, upstream, instancePath: targetInstancePath }],
            180000,
          )
          if (nativeRes.handled && nativeRes.value?.instancePath) {
            const res = nativeRes.value as {
              instancePath: string
              version?: string
              name?: string
              runtime?: PartialRuntimeVersions
              curseforgeFiles?: Array<{ projectId: number; fileId: number }>
              instance?: Instance
            }
            if (res.curseforgeFiles?.length) {
              const cfFiles = await resolveMarketFilesForDomain('mods', {
                market: MarketType.CurseForge,
                file: res.curseforgeFiles.map((f) => ({ fileId: f.fileId })),
              })
              await installInstanceFiles({ path: res.instancePath, oldFiles: [], files: cfFiles })
            }
            if (res.instance) {
              const existing = instanceStateRaw.all[res.instancePath]
              if (existing) await instancesState.commit('instanceEdit', { ...res.instance, path: res.instancePath })
              else await instancesState.commit('instanceAdd', res.instance)
            } else {
              await instancesState.revalidate()
            }
            return {
              instancePath: res.instancePath,
              version: res.version || '',
              runtime: res.runtime || { minecraft: '1.21.4' },
            }
          }

          // Fallback when running in pure Vite browser preview without native ZIP extractor
          const cached = loadJson<{ fileName?: string; icon?: string }>(`${STORAGE_KEYS.modpackCachePrefix}${modpackPath}`)
          const fallbackName = (cached?.fileName || modpackPath.split('/').pop() || 'Modpack').replace(/\.(mrpack|zip)$/i, '')
          const path = targetInstancePath || `/frost/instances/${fallbackName.replace(/[^a-zA-Z0-9._-]/g, '_')}`
          const runtime: PartialRuntimeVersions = { minecraft: '1.21.4', fabricLoader: '0.16.10' }
          if (!instanceStateRaw.all[path]) {
            await instancesState.commit('instanceAdd', {
              ...createDefaultInstance(),
              name: fallbackName,
              path,
              icon: iconUrl || cached?.icon || '',
              upstream,
              runtime: { ...createDefaultInstance().runtime, ...runtime },
            })
          }
          return { instancePath: path, version: '', runtime }
        }
        return undefined
      }

      case 'CollectionService': {
        if (method === 'getCollectionsState') return collectionState
        return undefined
      }

      case 'UserService': {
        if (method === 'getUserState') return userState
        if (method === 'getSupportedAuthorityMetadata') return authoritiesCache
        if (method === 'addYggdrasilService') {
          const rawUrl = String(args[0] || '').trim()
          if (!rawUrl) return
          const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`
          let injectorMeta: AuthlibInjectorApiProfile | undefined
          try {
            const resp = await androidFetch(normalized)
            if (resp.ok) {
              injectorMeta = (await resp.json()) as AuthlibInjectorApiProfile
            }
          } catch {
            // Keep minimal metadata so the authority can still be selected
          }
          const newAuth: AuthorityMetadata = {
            authority: normalized,
            kind: 'yggdrasil',
            flow: ['password'],
            emailOnly: false,
            authlibInjector: injectorMeta || {
              meta: {
                serverName: new URL(normalized).host,
                implementationName: 'authlib-injector',
                implementationVersion: '1.0',
                links: { homepage: normalized, register: normalized },
                'feature.non_email_login': true,
              },
              skinDomains: [],
              signaturePublickey: '',
            },
          }
          authoritiesCache = [
            ...authoritiesCache.filter((a) => a.authority !== normalized),
            newAuth,
          ]
          saveAuthorities()
          getServiceEmitter('UserService').emit('auth-profile-added', normalized)
          return
        }
        if (method === 'removeYggdrasilService') {
          const url = String(args[0] || '')
          authoritiesCache = authoritiesCache.filter((a) => a.authority !== url || a.kind === 'builtin')
          saveAuthorities()
          return
        }
        if (method === 'abortLogin') {
          activeLoginAbort?.abort()
          activeLoginAbort = undefined
          return
        }
        if (method === 'login') {
          const opts = (args[0] || {}) as LoginOptions
          activeLoginAbort?.abort()
          const controller = new AbortController()
          activeLoginAbort = controller
          const authority = opts.authority || AUTHORITY_DEV

          let profile: UserProfile
          if (authority === AUTHORITY_DEV) {
            const off = offline(String(opts.username || 'FrostPlayer'), opts.properties?.uuid || undefined)
            const pid = off.selectedProfile.id
            const userId = normalizeUserId(off.user.id, AUTHORITY_DEV)
            profile = {
              id: userId,
              username: String(opts.username || 'FrostPlayer'),
              selectedProfile: pid,
              invalidated: false,
              authority: AUTHORITY_DEV,
              expiredAt: Number.MAX_SAFE_INTEGER,
              profiles: {
                [pid]: {
                  id: pid,
                  name: off.selectedProfile.name,
                  textures: { SKIN: { url: '' } },
                },
              },
            }
            saveSecret(userId, { accessToken: '0', clientToken: off.clientToken })
          } else if (authority === AUTHORITY_MICROSOFT) {
            profile = await loginWithMicrosoft(opts, controller.signal)
          } else {
            profile = await loginWithYggdrasil(opts, controller.signal)
          }

          await userState.commit('userProfile', profile)
          await syncUserToNative(profile)
          getServiceEmitter('UserService').emit('user-login-success', profile)
          if (activeLoginAbort === controller) activeLoginAbort = undefined
          return profile
        }
        if (method === 'refreshUser') {
          const userId = String(args[0] || '')
          const existing = userStateRaw.users[userId]
          if (!existing) throw new Error('User not found')
          await syncUserToNative(existing)
          return existing
        }
        if (method === 'selectUserGameProfile') {
          const userArg = args[0]
          const profileId = String(args[1] || '')
          const userId = typeof userArg === 'string' ? userArg : userArg?.id
          const existing = userId ? userStateRaw.users[userId] : undefined
          if (existing && existing.profiles[profileId]) {
            const updated: UserProfile = { ...existing, selectedProfile: profileId }
            await userState.commit('userProfile', updated)
            await syncUserToNative(updated)
          }
          return
        }
        if (method === 'removeUserGameProfile') {
          const userArg = args[0]
          const profileId = String(args[1] || '')
          const userId = typeof userArg === 'string' ? userArg : userArg?.id
          const existing = userId ? userStateRaw.users[userId] : undefined
          if (existing && existing.profiles[profileId]) {
            const nextProfiles = { ...existing.profiles }
            delete nextProfiles[profileId]
            const nextSelected = existing.selectedProfile === profileId
              ? Object.keys(nextProfiles)[0] || ''
              : existing.selectedProfile
            await userState.commit('userProfile', {
              ...existing,
              profiles: nextProfiles,
              selectedProfile: nextSelected,
            })
          }
          return
        }
        if (method === 'removeUser') {
          const targetId = typeof args[0] === 'string' ? args[0] : args[0]?.id
          if (targetId) {
            delete userSecrets[targetId]
            saveJson(STORAGE_KEYS.userSecrets, userSecrets)
            await userState.commit('userProfileRemove', targetId)
          }
          return
        }
        return undefined
      }

      case 'JavaService': {
        if (method === 'getJavaState') {
          const nativeRes = await tryNativeCall(serviceKey, method, args, 10000)
          if (nativeRes.handled && Array.isArray(nativeRes.value?.all) && nativeRes.value.all.length > 0) {
            javaStateRaw.all = nativeRes.value.all
            ;(javaState as any).all = nativeRes.value.all
          }
          return javaState
        }
        if (method === 'resolveJava') {
          const target = String(args[0] || '')
          return javaStateRaw.all.find((j) => j.path === target) || javaStateRaw.all[0]
        }
        return undefined
      }

      case 'AuthlibInjectorService': {
        if (method === 'getOrInstallAuthlibInjector') return ''
        return undefined
      }

      case 'VersionService': {
        if (method === 'getLocalVersions') {
          const nativeRes = await tryNativeCall(serviceKey, method, args, 10000)
          if (nativeRes.handled && Array.isArray(nativeRes.value?.local)) {
            await localVersionsState.commit('localVersions', nativeRes.value.local)
          }
          return localVersionsState
        }
        if (method === 'resolveLocalVersion') {
          const versionId = String(args[0] || '')
          const found = localVersionsRaw.local.find((v) => v.id === versionId)
          if (found) return found
          return {
            id: versionId || '1.21.4',
            minecraftVersion: versionId.split('-')[0] || '1.21.4',
            inheritances: [versionId || '1.21.4'],
            libraries: [],
            arguments: { game: [], jvm: [] },
            mainClass: 'net.minecraft.client.main.Main',
            pathChain: [`/frost/versions/${versionId || '1.21.4'}`],
            assets: '19',
          }
        }
        if (method === 'refreshVersions' || method === 'refreshVersion') {
          const nativeRes = await tryNativeCall(serviceKey, 'getLocalVersions', [], 10000)
          if (nativeRes.handled && Array.isArray(nativeRes.value?.local)) {
            await localVersionsState.commit('localVersions', nativeRes.value.local)
          }
          return
        }
        return undefined
      }

      case 'VersionInstallService': {
        if (method === 'diagnose') return undefined
        if (method === 'install' || method === 'installInstance') {
          const req = args[0] || {}
          if (req.type === 'instance') {
            return installVersionForInstance(req.runtime || {}, req.instancePath || '', req.selectedVersion || '')
          }
          return { version: '' }
        }
        return undefined
      }

      case 'VersionMetadataService': {
        if (method === 'getLatestMinecraftRelease') {
          const manifest = await fetchMinecraftVersions()
          return manifest?.latest?.release || '1.21.4'
        }
        if (method === 'getMinecraftVersions') return fetchMinecraftVersions()
        if (method === 'getFabricVersions') return fetchFabricVersions()
        if (method === 'getQuiltVersions') return fetchQuiltVersions()
        if (method === 'getNeoForgedVersions') return fetchNeoForgedVersions(String(args[0] || ''))
        if (method === 'getForgeVersions') return fetchForgeVersions(String(args[0] || ''))
        if (method === 'getOptifineVersions') return []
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
        if (method === 'getGameProcesses') return Array.from(activeGameProcesses.values())
        if (method === 'getGameProcess') return activeGameProcesses.get(Number(args[0]))
        if (method === 'kill') {
          const pid = Number(args[0])
          activeGameProcesses.delete(pid)
          getServiceEmitter('LaunchService').emit('minecraft-exit', { pid })
          return
        }
        if (method === 'launch') {
          const launchOpts = { ...args[0] }
          const targetInst = instanceStateRaw.instances.find((i) => i.path === launchOpts.gameDirectory)
            || instanceStateRaw.all[launchOpts.gameDirectory]
            || instanceStateRaw.instances[0]
          const runtime = targetInst?.runtime || { minecraft: '1.21.4' }
          const versionId = getTargetVersionId(runtime, launchOpts.version || targetInst?.version || '')
          launchOpts.version = versionId
          launchOpts.minecraftVersion = runtime.minecraft || '1.21.4'
          launchOpts.runtime = runtime

          const selectedUserId = localStorage.getItem('selectedUserId') || ''
          const profile = userStateRaw.users[selectedUserId] || Object.values(userStateRaw.users)[0]
          if (profile) {
            await syncUserToNative(profile)
            const activeGameProfile = profile.profiles[profile.selectedProfile]
            const secret = userSecrets[profile.id]
            launchOpts.accountUsername = activeGameProfile?.name || profile.username
            launchOpts.accountProfileId = activeGameProfile?.id || profile.selectedProfile
            launchOpts.accountAccessToken = secret?.accessToken || '0'
            launchOpts.accountClientToken = secret?.clientToken || '0'
            launchOpts.accountAuthority = profile.authority
            launchOpts.isMicrosoft = profile.authority === AUTHORITY_MICROSOFT
          }

          const nativeRes = await tryNativeCall(serviceKey, 'launch', [launchOpts], 180000)
          if (!nativeRes.handled) {
            throw new Error('Amethyst native runtime is only available inside the Android APK build.')
          }
          if (nativeRes.value?.ok === false) {
            throw new Error(nativeRes.value.message || 'Failed to start Minecraft runtime.')
          }

          const pid = Number(nativeRes.value?.pid || Date.now())
          const launchId = String(launchOpts.operationId || `android-${pid}`)
          activeGameProcesses.set(pid, {
            pid,
            launchId,
            options: launchOpts,
            side: 'client',
            ready: false,
          })
          getServiceEmitter('LaunchService').emit('minecraft-start', {
            pid,
            launchId,
            operationId: launchOpts.operationId,
            options: launchOpts,
            side: 'client',
          })
          return pid
        }
        return undefined
      }

      case 'AgentService': {
        if (method === 'getProviderSettings') {
          return { configured: false, mode: 'builtin', endpoint: '', model: 'Frost Agent', apiKey: '' }
        }
        if (method === 'getConversation') {
          return { key: String(args[0] || ''), messages: [], context: {} }
        }
        if (method === 'listConversations') return []
        return undefined
      }

      case 'LocalSkinService': {
        if (method === 'getState') {
          return { skins: [], equippedSkinIds: {} }
        }
        if (method === 'getCustomSkins') return []
        return undefined
      }

      case 'ServerStatusService': {
        if (method === 'pingServer') {
          const opts = args[0] || {}
          const host = String(opts.host || '').trim()
          const port = Number(opts.port) || 25565
          const nativeRes = await tryNativeCall(serviceKey, method, [{ host, port }], 8000)
          if (nativeRes.handled && nativeRes.value) {
            return nativeRes.value
          }
          const offlineFallback = {
            version: { name: '', protocol: -1 },
            players: { max: -1, online: -1 },
            description: '',
            favicon: '',
            ping: -1,
          }
          if (!host) return offlineFallback
          const startedAt = Date.now()
          try {
            const addr = port !== 25565 ? `${host}:${port}` : host
            const res = await fetch(`https://api.mcstatus.io/v2/status/java/${encodeURIComponent(addr)}`)
            if (!res.ok) return offlineFallback
            const data = await res.json()
            if (!data?.online) return offlineFallback
            const elapsed = Math.max(12, Math.min(999, Date.now() - startedAt))
            return {
              version: {
                name: String(data.version?.name_clean || data.version?.name_raw || ''),
                protocol: Number(data.version?.protocol ?? -1),
              },
              players: {
                max: Number(data.players?.max ?? 0),
                online: Number(data.players?.online ?? 0),
                sample: Array.isArray(data.players?.list)
                  ? data.players.list.slice(0, 12).map((p: any) => ({
                      name: String(p.name_clean || p.name_raw || ''),
                      id: String(p.uuid || ''),
                    }))
                  : undefined,
              },
              description: String(data.motd?.clean || data.motd?.raw || ''),
              favicon: typeof data.icon === 'string' ? data.icon : '',
              ping: Number.isFinite(data.latency) ? Math.round(data.latency) : elapsed,
            }
          } catch {
            return offlineFallback
          }
        }
        return undefined
      }

      case 'ProjectMappingService':
      case 'BackupService':
      case 'MinecraftFriendsService':
      case 'RemoteServerService': {
        if (method === 'getBackups' || method === 'listServers' || method === 'lookupBatch') {
          return []
        }
        return undefined
      }

      default: {
        const nativeRes = await tryNativeCall(serviceKey, method, args, 30000)
        return nativeRes.handled ? nativeRes.value : undefined
      }
    }
  }

  if (!win.serviceChannels) {
    const serviceChannels: ServiceChannels = {
      open<T>(serviceKey: ServiceKey<T>): ServiceChannel<T> {
        const keyStr = String(serviceKey)
        const emitter = getServiceEmitter(keyStr)
        const invoke = (method: string, payload: any[]) => handleServiceCall(keyStr, method, payload)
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
        getNativeBridge()?.minimizeApp?.()
      },
      async hide() {
        getNativeBridge()?.minimizeApp?.()
      },
      async minimize() {
        getNativeBridge()?.minimizeApp?.()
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
