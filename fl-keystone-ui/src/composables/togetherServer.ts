import { onMounted, onScopeDispose, readonly, ref, shallowRef } from 'vue'
import type {
  TogetherServerAddon,
  TogetherServerConfig,
  TogetherServerCreateProfileOptions,
  TogetherServerProfileSummary,
  TogetherServerSoftware,
  TogetherServerState,
  TogetherTurnConfig,
} from '../../../fl-electron-app/togetherServer'

export interface ModrinthAddonSearchHit {
  project_id: string
  slug: string
  title: string
  description: string
  icon_url?: string
  downloads: number
  author: string
}

const DEFAULT_STATE: TogetherServerState = {
  id: 'default',
  name: 'Default Together Server',
  software: 'paper',
  mcVersion: '1.21.4',
  ramGb: 2,
  port: 25565,
  motd: 'Frost Together Server',
  maxPlayers: 10,
  onlineMode: false,
  jarName: '',
  status: 'stopped',
  installed: false,
  serverDir: '',
}

export function resolveAddonLoaders(
  kind: 'plugins' | 'mods',
  software: TogetherServerSoftware,
): string[] {
  if (kind === 'mods') return ['fabric']
  if (software === 'purpur') return ['purpur', 'paper', 'spigot', 'bukkit']
  if (software === 'spigot') return ['spigot', 'bukkit']
  return ['paper', 'spigot', 'bukkit']
}

export interface ModrinthVersionFile {
  url: string
  filename: string
  primary?: boolean
}

export interface ModrinthDependencyRef {
  version_id?: string | null
  project_id?: string | null
  dependency_type?: string
}

export interface ModrinthVersionEntry {
  id?: string
  project_id?: string
  files: ModrinthVersionFile[]
  dependencies?: ModrinthDependencyRef[]
}

export function pickModrinthJarFile(version?: ModrinthVersionEntry): ModrinthVersionFile | undefined {
  if (!version?.files?.length) return undefined
  const jarFiles = version.files.filter((f) => f.filename.toLowerCase().endsWith('.jar'))
  return (
    jarFiles.find((f) => f.primary) ??
    jarFiles[0] ??
    version.files.find((f) => f.primary) ??
    version.files[0]
  )
}

export function extractRequiredModrinthDeps(version?: ModrinthVersionEntry): ModrinthDependencyRef[] {
  return (version?.dependencies ?? []).filter(
    (d) => d.dependency_type === 'required' && (Boolean(d.version_id) || Boolean(d.project_id)),
  )
}

export function buildModrinthSearchParams(
  query: string,
  kind: 'plugins' | 'mods',
  software: TogetherServerSoftware,
  mcVersion: string,
): URLSearchParams {
  const facets: string[][] = []
  const loaders = resolveAddonLoaders(kind, software).map((l) => `categories:${l}`)
  facets.push([kind === 'plugins' ? 'project_type:plugin' : 'project_type:mod'])
  facets.push(loaders)
  if (mcVersion) {
    facets.push([`versions:${mcVersion}`])
  }
  const params = new URLSearchParams({
    query: query.trim(),
    limit: '15',
    facets: JSON.stringify(facets),
  })
  return params
}

export function useTogetherServer() {
  const supported = typeof togetherServer !== 'undefined'
  const state = ref<TogetherServerState>({ ...DEFAULT_STATE })
  const profiles = ref<TogetherServerProfileSummary[]>([])
  const logs = shallowRef<string[]>([])
  const versions = ref<string[]>([])
  const loadingVersions = ref(false)
  const addons = ref<TogetherServerAddon[]>([])
  const addonResults = ref<ModrinthAddonSearchHit[]>([])
  const searchingAddons = ref(false)
  const installingAddonId = ref('')
  const serverError = ref('')
  const busy = ref(false)
  const needsRestart = ref(false)
  const turnConfig = ref<TogetherTurnConfig | null>(null)

  let unsubState: (() => void) | undefined
  let unsubLog: (() => void) | undefined

  async function refresh() {
    if (!supported) return
    try {
      const [s, l, a, p, t] = await Promise.all([
        togetherServer.getState(),
        togetherServer.getLogs(),
        togetherServer.listAddons(),
        togetherServer.listProfiles(),
        togetherServer.getTurnConfig(),
      ])
      state.value = s
      logs.value = l
      addons.value = a
      profiles.value = p
      turnConfig.value = t
    } catch (err) {
      serverError.value = err instanceof Error ? err.message : String(err)
    }
  }

  async function refreshProfiles() {
    if (!supported) return
    try {
      profiles.value = await togetherServer.listProfiles()
    } catch (err) {
      serverError.value = err instanceof Error ? err.message : String(err)
    }
  }

  async function refreshVersions(software: TogetherServerSoftware) {
    if (!supported) return
    loadingVersions.value = true
    try {
      versions.value = await togetherServer.listVersions(software)
    } catch (err) {
      serverError.value = err instanceof Error ? err.message : String(err)
    } finally {
      loadingVersions.value = false
    }
  }

  onMounted(() => {
    if (!supported) return
    unsubState = togetherServer.onState((next) => {
      state.value = next
    })
    unsubLog = togetherServer.onLog((line) => {
      logs.value = [...logs.value.slice(-799), line]
    })
    void refresh().then(() => refreshVersions(state.value.software))
  })

  onScopeDispose(() => {
    unsubState?.()
    unsubLog?.()
  })

  async function runAction<T>(
    fn: (bridge: NonNullable<typeof togetherServer>) => Promise<T>,
  ): Promise<T | undefined> {
    if (typeof togetherServer === 'undefined') return undefined
    const bridge = togetherServer
    busy.value = true
    serverError.value = ''
    try {
      return await fn(bridge)
    } catch (err) {
      serverError.value = err instanceof Error ? err.message : String(err)
      return undefined
    } finally {
      busy.value = false
    }
  }

  const installSoftware = (software: TogetherServerSoftware, mcVersion: string) =>
    runAction(async (bridge) => {
      state.value = await bridge.installSoftware({ software, mcVersion })
      addons.value = await bridge.listAddons()
      profiles.value = await bridge.listProfiles()
    })

  const selectProfile = (id: string) =>
    runAction(async (bridge) => {
      needsRestart.value = false
      state.value = await bridge.selectProfile(id)
      logs.value = await bridge.getLogs()
      addons.value = await bridge.listAddons()
      profiles.value = await bridge.listProfiles()
      await refreshVersions(state.value.software)
    })

  const createProfile = (options: TogetherServerCreateProfileOptions) =>
    runAction(async (bridge) => {
      needsRestart.value = false
      state.value = await bridge.createProfile(options)
      logs.value = []
      addons.value = []
      profiles.value = await bridge.listProfiles()
      await refreshVersions(state.value.software)
    })

  const deleteProfile = (id: string) =>
    runAction(async (bridge) => {
      needsRestart.value = false
      profiles.value = await bridge.deleteProfile(id)
      state.value = await bridge.getState()
      logs.value = await bridge.getLogs()
      addons.value = await bridge.listAddons()
    })

  const updateConfig = (
    patch: Partial<Pick<TogetherServerConfig, 'ramGb' | 'port' | 'motd' | 'maxPlayers' | 'onlineMode' | 'name'>>,
  ) =>
    runAction(async (bridge) => {
      state.value = await bridge.updateConfig(patch)
      profiles.value = await bridge.listProfiles()
    })

  const startServer = () =>
    runAction(async (bridge) => {
      needsRestart.value = false
      state.value = await bridge.start()
      profiles.value = await bridge.listProfiles()
    })

  const stopServer = () =>
    runAction(async (bridge) => {
      needsRestart.value = false
      state.value = await bridge.stop()
    })

  const restartServer = () =>
    runAction(async (bridge) => {
      needsRestart.value = false
      state.value = await bridge.restart()
    })

  const sendCommand = async (command: string) => {
    if (!supported) return
    serverError.value = ''
    try {
      await togetherServer.sendCommand(command)
    } catch (err) {
      serverError.value = err instanceof Error ? err.message : String(err)
    }
  }

  const clearLogs = () => {
    logs.value = []
  }

  async function searchModrinthAddons(query: string, kind: 'plugins' | 'mods') {
    searchingAddons.value = true
    serverError.value = ''
    try {
      const params = buildModrinthSearchParams(
        query,
        kind,
        state.value.software,
        state.value.mcVersion,
      )
      const res = await fetch(`https://api.modrinth.com/v2/search?${params.toString()}`, {
        headers: { 'User-Agent': 'Frost-Launcher' },
      })
      if (!res.ok) throw new Error(`Modrinth search failed (HTTP ${res.status})`)
      const json = (await res.json()) as { hits?: ModrinthAddonSearchHit[] }
      addonResults.value = json.hits ?? []
    } catch (err) {
      serverError.value = err instanceof Error ? err.message : String(err)
    } finally {
      searchingAddons.value = false
    }
  }

  async function resolveModrinthVersion(
    projectId: string,
    loaders: string[],
    mcVersion: string,
    versionId?: string | null,
  ): Promise<ModrinthVersionEntry | undefined> {
    if (versionId) {
      const exactRes = await fetch(`https://api.modrinth.com/v2/version/${encodeURIComponent(versionId)}`, {
        headers: { 'User-Agent': 'Frost-Launcher' },
      })
      if (exactRes.ok) {
        return (await exactRes.json()) as ModrinthVersionEntry
      }
    }
    const params = new URLSearchParams({
      loaders: JSON.stringify(loaders),
      game_versions: JSON.stringify([mcVersion]),
    })
    let res = await fetch(`https://api.modrinth.com/v2/project/${encodeURIComponent(projectId)}/version?${params.toString()}`, {
      headers: { 'User-Agent': 'Frost-Launcher' },
    })
    let versionsList: ModrinthVersionEntry[] = res.ok ? await res.json() : []
    if (!versionsList.length) {
      const loaderOnlyParams = new URLSearchParams({
        loaders: JSON.stringify(loaders),
      })
      res = await fetch(`https://api.modrinth.com/v2/project/${encodeURIComponent(projectId)}/version?${loaderOnlyParams.toString()}`, {
        headers: { 'User-Agent': 'Frost-Launcher' },
      })
      if (res.ok) versionsList = await res.json()
    }
    if (!versionsList.length) {
      res = await fetch(`https://api.modrinth.com/v2/project/${encodeURIComponent(projectId)}/version`, {
        headers: { 'User-Agent': 'Frost-Launcher' },
      })
      if (!res.ok) throw new Error(`Modrinth version lookup failed (HTTP ${res.status})`)
      versionsList = await res.json()
    }
    return versionsList[0]
  }

  async function installResolvedVersion(
    projectId: string,
    label: string,
    kind: 'plugins' | 'mods',
    loaders: string[],
    mcVersion: string,
    visited: Set<string>,
    depth: number,
    versionId?: string | null,
  ) {
    if (visited.has(projectId) || depth > 2) return
    visited.add(projectId)
    const version = await resolveModrinthVersion(projectId, loaders, mcVersion, versionId)
    const requiredDeps = extractRequiredModrinthDeps(version)
    for (const dep of requiredDeps) {
      const depProjectId = dep.project_id
      if (depProjectId && !visited.has(depProjectId)) {
        await installResolvedVersion(
          depProjectId,
          depProjectId,
          kind,
          loaders,
          mcVersion,
          visited,
          depth + 1,
          dep.version_id,
        )
      }
    }
    const file = pickModrinthJarFile(version)
    if (!file?.url || !file.filename) {
      throw new Error(`No downloadable .jar found for ${label}.`)
    }
    const alreadyInstalled = addons.value.some(
      (a) => a.folder === kind && a.name.toLowerCase() === file.filename.toLowerCase(),
    )
    if (!alreadyInstalled && typeof togetherServer !== 'undefined') {
      addons.value = await togetherServer.installAddon({
        url: file.url,
        filename: file.filename,
        folder: kind,
      })
    }
  }

  async function installModrinthAddon(hit: ModrinthAddonSearchHit, kind: 'plugins' | 'mods') {
    if (!supported) return
    installingAddonId.value = hit.project_id
    serverError.value = ''
    try {
      const loaders = resolveAddonLoaders(kind, state.value.software)
      await installResolvedVersion(
        hit.project_id,
        hit.title,
        kind,
        loaders,
        state.value.mcVersion,
        new Set<string>(),
        0,
      )
      if (state.value.status === 'running' || state.value.status === 'starting') {
        needsRestart.value = true
      }
    } catch (err) {
      serverError.value = err instanceof Error ? err.message : String(err)
    } finally {
      installingAddonId.value = ''
    }
  }

  const removeAddon = (addon: TogetherServerAddon) =>
    runAction(async (bridge) => {
      addons.value = await bridge.removeAddon({
        filename: addon.name,
        folder: addon.folder,
      })
      if (state.value.status === 'running' || state.value.status === 'starting') {
        needsRestart.value = true
      }
    })

  const openFolder = () => {
    if (supported) void togetherServer.openFolder()
  }

  const saveTurnConfig = (config: TogetherTurnConfig | null) =>
    runAction(async (bridge) => {
      turnConfig.value = await bridge.saveTurnConfig(config)
    })

  return {
    supported,
    state: readonly(state),
    profiles: readonly(profiles),
    logs,
    versions: readonly(versions),
    loadingVersions: readonly(loadingVersions),
    addons: readonly(addons),
    addonResults: readonly(addonResults),
    searchingAddons: readonly(searchingAddons),
    installingAddonId: readonly(installingAddonId),
    serverError,
    busy: readonly(busy),
    needsRestart: readonly(needsRestart),
    turnConfig: readonly(turnConfig),
    refresh,
    refreshProfiles,
    selectProfile,
    createProfile,
    deleteProfile,
    refreshVersions,
    installSoftware,
    updateConfig,
    startServer,
    stopServer,
    restartServer,
    sendCommand,
    clearLogs,
    searchModrinthAddons,
    installModrinthAddon,
    removeAddon,
    openFolder,
    saveTurnConfig,
  }
}
