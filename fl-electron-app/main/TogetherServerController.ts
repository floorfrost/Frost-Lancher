import { execFile, spawn, type ChildProcess } from 'child_process'
import { createWriteStream } from 'fs'
import { connect } from 'net'
import { ensureDir, pathExists, readFile, readdir, readJson, remove, stat, writeFile, writeJson } from 'fs-extra'
import { networkInterfaces } from 'os'
import { basename, join } from 'path'
import { pipeline } from 'stream/promises'
import { Readable } from 'stream'
import { shell, type IpcMain, type WebContents } from 'electron'
import { createUpnpClient } from '@xmcl/nat-api'
import { JavaService } from '@xmcl/runtime/java'
import { PeerService } from '@xmcl/runtime/peer'
import type ElectronLauncherApp from './ElectronLauncherApp'
import {
  togetherServerChannels,
  type TogetherServerAddon,
  type TogetherServerConfig,
  type TogetherServerCreateProfileOptions,
  type TogetherServerInstallAddonOptions,
  type TogetherServerProfileSummary,
  type TogetherServerSoftware,
  type TogetherServerState,
  type TogetherTurnConfig,
} from '../togetherServer'

const DEFAULT_CONFIG: TogetherServerConfig = {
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
}

const MAX_LOG_LINES = 800

const PAPERMC_USER_AGENT = 'FrostLauncher/0.78.4 (https://github.com/frost-launcher)'

export interface PaperV3ProjectsResponse {
  versions?: Record<string, string[]>
}

export interface PaperV3BuildEntry {
  id: number
  channel?: string
  downloads?: {
    'server:default'?: {
      name: string
      url: string
    }
  }
}

export function extractPaperV3Versions(data: PaperV3ProjectsResponse, limit = 40): string[] {
  const flat = Object.values(data.versions ?? {}).flat()
  const stable = flat.filter((v) => !/-(rc|pre)/i.test(v))
  return (stable.length > 0 ? stable : flat).slice(0, limit)
}

export function selectPaperV3Build(builds: PaperV3BuildEntry[]): {
  id: number
  name: string
  url: string
} | undefined {
  const chosen =
    builds.find((b) => b.channel === 'STABLE' && b.downloads?.['server:default']?.url) ??
    builds.find((b) => b.downloads?.['server:default']?.url)
  const dl = chosen?.downloads?.['server:default']
  if (!chosen || !dl?.url || !dl.name) return undefined
  return { id: chosen.id, name: dl.name, url: dl.url }
}

export function sanitizeServerProfileId(rawName: string, existingIds: Set<string>): string {
  const base = rawName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'server'
  if (!existingIds.has(base)) return base
  let counter = 2
  while (existingIds.has(`${base}-${counter}`)) counter++
  return `${base}-${counter}`
}

function assertValidProfileId(id: string): string {
  const clean = id.trim()
  if (!clean || clean === '.' || clean === '..' || /[\\/]/.test(clean)) {
    throw new Error('Invalid server profile ID.')
  }
  return clean
}

function parseMinorVersion(mcVersion: string): number {
  const parts = mcVersion.split('.').map((p) => Number.parseInt(p, 10))
  if (parts[0] === 1 && Number.isFinite(parts[1])) {
    const patch = Number.isFinite(parts[2]) ? parts[2] : 0
    return parts[1] * 100 + patch
  }
  if (Number.isFinite(parts[0]) && parts[0] >= 26) {
    return parts[0] * 100
  }
  return 2100
}

export function getRequiredJavaMajor(mcVersion: string): number {
  const minor = parseMinorVersion(mcVersion)
  if (minor >= 2600) return 25
  if (minor >= 2005) return 21
  if (minor >= 1800) return 17
  if (minor >= 1700) return 16
  return 8
}

function parseServerProperties(content: string): Record<string, string> {
  const map: Record<string, string> = {}
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const idx = line.indexOf('=')
    if (idx !== -1) {
      map[line.slice(0, idx)] = line.slice(idx + 1)
    }
  }
  return map
}

function stringifyServerProperties(props: Record<string, string | number | boolean>): string {
  return Object.entries(props)
    .map(([k, v]) => `${k}=${v}`)
    .join('\n') + '\n'
}

function getLocalLanAddress(port: number): string | undefined {
  const nets = networkInterfaces()
  for (const entries of Object.values(nets)) {
    for (const entry of entries ?? []) {
      if (entry.family === 'IPv4' && !entry.internal && !entry.address.startsWith('169.254.')) {
        return `${entry.address}:${port}`
      }
    }
  }
  return undefined
}

function isPublicIpv4(ip: string): boolean {
  const parts = ip.trim().split('.').map((n) => Number.parseInt(n, 10))
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) return false
  if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return false
  if (parts[0] === 192 && parts[1] === 168) return false
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return false
  if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return false
  return true
}

export class TogetherServerController {
  private activeId = 'default'
  private owner: WebContents | undefined
  private config: TogetherServerConfig = { ...DEFAULT_CONFIG }
  private status: TogetherServerState['status'] = 'stopped'
  private installed = false
  private error: string | undefined
  private proc: ChildProcess | undefined
  private exposedPort: number | undefined
  private upnpMappedPort: number | undefined
  private directAddress: string | undefined
  private lanAddress: string | undefined
  private logLines: string[] = []
  private stdoutRemainder = ''
  private stderrRemainder = ''
  private loaded = false
  private operation: Promise<void> = Promise.resolve()
  private readinessTimer: ReturnType<typeof setInterval> | undefined

  constructor(
    ipc: IpcMain,
    private readonly app: ElectronLauncherApp,
  ) {
    ipc.handle(togetherServerChannels.getState, () => this.getState())
    ipc.handle(togetherServerChannels.getLogs, () => [...this.logLines])
    ipc.handle(togetherServerChannels.listProfiles, () => this.listProfiles())
    ipc.handle(togetherServerChannels.selectProfile, (_, id: string) => this.selectProfile(id))
    ipc.handle(togetherServerChannels.createProfile, (_, opts: TogetherServerCreateProfileOptions) =>
      this.createProfile(opts),
    )
    ipc.handle(togetherServerChannels.deleteProfile, (_, id: string) => this.deleteProfile(id))
    ipc.handle(togetherServerChannels.getTurnConfig, () => this.getTurnConfig())
    ipc.handle(togetherServerChannels.saveTurnConfig, (_, cfg: TogetherTurnConfig | null) =>
      this.saveTurnConfig(cfg),
    )
    ipc.handle(togetherServerChannels.listVersions, (_, software: TogetherServerSoftware) =>
      this.listVersions(software),
    )
    ipc.handle(
      togetherServerChannels.installSoftware,
      (_, opts: { software: TogetherServerSoftware; mcVersion: string }) =>
        this.installSoftware(opts),
    )
    ipc.handle(togetherServerChannels.updateConfig, (_, patch: Partial<TogetherServerConfig>) =>
      this.updateConfig(patch),
    )
    ipc.handle(togetherServerChannels.start, () => this.start())
    ipc.handle(togetherServerChannels.stop, () => this.stop())
    ipc.handle(togetherServerChannels.restart, () => this.restart())
    ipc.handle(togetherServerChannels.sendCommand, (_, cmd: string) => this.sendCommand(cmd))
    ipc.handle(togetherServerChannels.listAddons, () => this.listAddons())
    ipc.handle(togetherServerChannels.installAddon, (_, opts: TogetherServerInstallAddonOptions) =>
      this.installAddon(opts),
    )
    ipc.handle(
      togetherServerChannels.removeAddon,
      (_, opts: { filename: string; folder: 'plugins' | 'mods' }) => this.removeAddon(opts),
    )
    ipc.handle(togetherServerChannels.openFolder, async () => {
      await this.ensureLoaded()
      await ensureDir(this.serverDir)
      await shell.openPath(this.serverDir)
    })
  }

  private get rootDir(): string {
    return join(this.app.appDataPath, 'together-servers')
  }

  private get turnConfigPath(): string {
    return join(this.app.appDataPath, 'together-turn.json')
  }

  async getTurnConfig(): Promise<TogetherTurnConfig | null> {
    const data = await readJson(this.turnConfigPath).catch(() => null)
    if (data && typeof data === 'object' && typeof (data as TogetherTurnConfig).urls === 'string') {
      return data as TogetherTurnConfig
    }
    return null
  }

  async saveTurnConfig(config: TogetherTurnConfig | null): Promise<TogetherTurnConfig | null> {
    if (!config || !config.urls?.trim()) {
      await remove(this.turnConfigPath).catch(() => {})
      return null
    }
    const clean: TogetherTurnConfig = {
      urls: config.urls.trim(),
      ...(config.username?.trim() ? { username: config.username.trim() } : {}),
      ...(config.credential ? { credential: config.credential } : {}),
    }
    await writeJson(this.turnConfigPath, clean, { spaces: 2 })
    return clean
  }

  private get activeMetaPath(): string {
    return join(this.rootDir, 'active.json')
  }

  private get serverDir(): string {
    return join(this.rootDir, this.activeId)
  }

  private get configPath(): string {
    return join(this.serverDir, 'frost-server.json')
  }

  attach(webContents: WebContents) {
    this.owner = webContents
  }

  detach(webContentsId: number) {
    if (this.owner?.id === webContentsId) {
      this.owner = undefined
    }
  }

  async dispose() {
    await this.stop().catch(() => {})
  }

  private async saveActiveMeta() {
    await ensureDir(this.rootDir)
    await writeJson(this.activeMetaPath, { activeId: this.activeId }, { spaces: 2 })
  }

  private async loadProfileIntoMemory(profileId: string) {
    this.activeId = profileId
    const saved = await readJson(this.configPath).catch(() => undefined)
    const savedObj = saved && typeof saved === 'object' ? (saved as Partial<TogetherServerConfig>) : {}
    this.config = {
      ...DEFAULT_CONFIG,
      ...savedObj,
      id: profileId,
      name: savedObj.name?.trim() || savedObj.motd?.trim() || (profileId === 'default' ? 'Default Together Server' : profileId),
    }
    this.installed = Boolean(
      this.config.jarName && (await pathExists(join(this.serverDir, this.config.jarName))),
    )
  }

  private async ensureLoaded() {
    if (this.loaded) return
    this.loaded = true
    await ensureDir(this.rootDir)
    const activeMeta = await readJson(this.activeMetaPath).catch(() => undefined)
    const savedId =
      activeMeta && typeof activeMeta === 'object' && typeof (activeMeta as { activeId?: unknown }).activeId === 'string'
        ? (activeMeta as { activeId: string }).activeId
        : ''
    if (savedId && !/[\\/]/.test(savedId) && (await pathExists(join(this.rootDir, savedId)))) {
      await this.loadProfileIntoMemory(savedId)
      return
    }
    if (await pathExists(join(this.rootDir, 'default'))) {
      await this.loadProfileIntoMemory('default')
      return
    }
    const existing = await this.#listProfiles()
    if (existing.length > 0) {
      await this.loadProfileIntoMemory(existing[0].id)
      return
    }
    await ensureDir(join(this.rootDir, 'default'))
    await this.loadProfileIntoMemory('default')
  }

  private buildState(): TogetherServerState {
    return {
      ...this.config,
      id: this.activeId,
      name: this.config.name || this.config.motd || 'Default Together Server',
      status: this.status,
      installed: this.installed,
      pid: this.proc?.pid,
      serverDir: this.serverDir,
      directAddress: this.directAddress,
      lanAddress: this.lanAddress,
      error: this.error,
    }
  }

  private async mapUpnpDirectPort(port: number) {
    let client: Awaited<ReturnType<typeof createUpnpClient>> | undefined
    try {
      client = await createUpnpClient()
      await client.map({
        public: port,
        private: port,
        protocol: 'tcp',
        description: 'Frost Together Server',
        ttl: 3600,
      })
      this.upnpMappedPort = port
      const extIp = await client.externalIp().catch(() => '')
      if (isPublicIpv4(extIp) && this.proc) {
        this.directAddress = `${extIp.trim()}:${port}`
        this.appendLog(`[Frost Server] UPnP forwarded TCP port ${port} (${this.directAddress}).`)
        this.emitState()
      } else if (this.proc) {
        this.appendLog(`[Frost Server] UPnP mapped port ${port} (router behind carrier-grade NAT; use WebRTC P2P or TURN).`)
      }
    } catch {
      // Router does not support UPnP; WebRTC tunnel remains primary
    } finally {
      client?.destroy()
    }
  }

  private async unmapUpnpDirectPort() {
    const port = this.upnpMappedPort
    this.upnpMappedPort = undefined
    this.directAddress = undefined
    this.lanAddress = undefined
    if (port === undefined) return
    let client: Awaited<ReturnType<typeof createUpnpClient>> | undefined
    try {
      client = await createUpnpClient()
      await client.unmap({ public: port, protocol: 'tcp' })
    } catch {
      // Ignore unmap cleanup failures
    } finally {
      client?.destroy()
    }
  }

  private emitState() {
    if (this.owner && !this.owner.isDestroyed()) {
      this.owner.send(togetherServerChannels.stateEvent, this.buildState())
    }
  }

  private appendLog(line: string) {
    if (!line) return
    this.logLines.push(line)
    if (this.logLines.length > MAX_LOG_LINES) {
      this.logLines.splice(0, this.logLines.length - MAX_LOG_LINES)
    }
    if (this.owner && !this.owner.isDestroyed()) {
      this.owner.send(togetherServerChannels.logEvent, line)
    }
  }

  private appendChunk(stream: 'stdout' | 'stderr', chunk: string) {
    const clean = chunk.replaceAll('\r', '')
    const prev = stream === 'stdout' ? this.stdoutRemainder : this.stderrRemainder
    const lines = (prev + clean).split('\n')
    const remainder = lines.pop() ?? ''
    if (stream === 'stdout') this.stdoutRemainder = remainder
    else this.stderrRemainder = remainder
    for (const line of lines) {
      if (line.length > 0) {
        this.appendLog(line)
        if (
          this.status === 'starting' &&
          (line.includes('Done (') || line.includes('For help, type "help"'))
        ) {
          this.markServerRunning()
        }
      }
    }
  }

  private async saveConfig() {
    await ensureDir(this.serverDir)
    await writeJson(this.configPath, this.config, { spaces: 2 })
  }

  private async syncServerFiles() {
    await ensureDir(this.serverDir)
    await writeFile(join(this.serverDir, 'eula.txt'), '# Accepted via Frost Together\neula=true\n')
    const propsPath = join(this.serverDir, 'server.properties')
    const existing = await readFile(propsPath, 'utf-8').then(parseServerProperties).catch(() => ({}))
    const merged: Record<string, string | number | boolean> = {
      ...existing,
      'server-ip': '',
      'server-port': this.config.port,
      port: this.config.port,
      motd: this.config.motd || 'Frost Together Server',
      'max-players': this.config.maxPlayers,
      'online-mode': this.config.onlineMode,
    }
    await writeFile(propsPath, stringifyServerProperties(merged))
  }

  async getState(): Promise<TogetherServerState> {
    await this.ensureLoaded()
    return this.buildState()
  }

  async listProfiles(): Promise<TogetherServerProfileSummary[]> {
    await this.ensureLoaded()
    return this.#listProfiles()
  }

  async #listProfiles(): Promise<TogetherServerProfileSummary[]> {
    await ensureDir(this.rootDir)
    const entries = await readdir(this.rootDir, { withFileTypes: true }).catch(() => [])
    const summaries: TogetherServerProfileSummary[] = []
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const dir = join(this.rootDir, entry.name)
      const cfgPath = join(dir, 'frost-server.json')
      const hasConfig = await pathExists(cfgPath)
      const hasWorldData = await pathExists(join(dir, 'world'))
      const dirFiles = await readdir(dir).catch(() => [])
      const hasJar = dirFiles.some((f) => f.endsWith('.jar'))
      if (!hasConfig && !hasWorldData && !hasJar && entry.name !== this.activeId) continue

      const saved = hasConfig ? await readJson(cfgPath).catch(() => undefined) : undefined
      const savedObj = saved && typeof saved === 'object' ? (saved as Partial<TogetherServerConfig>) : {}
      const jarName = savedObj.jarName || ''
      const installed = Boolean((jarName && (await pathExists(join(dir, jarName)))) || hasJar)
      const cfgStat = await stat(hasConfig ? cfgPath : dir).catch(() => undefined)
      summaries.push({
        id: entry.name,
        name: savedObj.name?.trim() || savedObj.motd?.trim() || (entry.name === 'default' ? 'Default Together Server' : entry.name),
        software: savedObj.software ?? DEFAULT_CONFIG.software,
        mcVersion: savedObj.mcVersion ?? DEFAULT_CONFIG.mcVersion,
        installed,
        hasWorldData,
        updatedAt: cfgStat?.mtimeMs ?? 0,
        serverDir: dir,
      })
    }
    summaries.sort((a, b) => b.updatedAt - a.updatedAt)
    return summaries
  }

  async selectProfile(id: string): Promise<TogetherServerState> {
    return this.enqueue(async () => {
      await this.ensureLoaded()
      const cleanId = assertValidProfileId(id)
      if (this.proc) {
        throw new Error('Stop the running server before switching servers.')
      }
      const targetDir = join(this.rootDir, cleanId)
      if (!(await pathExists(targetDir))) {
        throw new Error(`Saved server "${cleanId}" no longer exists.`)
      }
      await this.loadProfileIntoMemory(cleanId)
      await this.saveActiveMeta()
      this.logLines = []
      this.error = undefined
      this.emitState()
      return this.buildState()
    })
  }

  async createProfile(options: TogetherServerCreateProfileOptions): Promise<TogetherServerState> {
    return this.enqueue(async () => {
      await this.ensureLoaded()
      if (this.proc) {
        throw new Error('Stop the running server before creating a new server.')
      }
      await ensureDir(this.rootDir)
      const entries = await readdir(this.rootDir, { withFileTypes: true }).catch(() => [])
      const existingIds = new Set(entries.filter((e) => e.isDirectory()).map((e) => e.name))
      const displayName = options.name.trim().slice(0, 60) || 'Frost Server'
      const newId = sanitizeServerProfileId(displayName, existingIds)
      this.activeId = newId
      this.config = {
        ...DEFAULT_CONFIG,
        id: newId,
        name: displayName,
        motd: displayName,
        software: options.software ?? DEFAULT_CONFIG.software,
        mcVersion: options.mcVersion ?? DEFAULT_CONFIG.mcVersion,
        ramGb: typeof options.ramGb === 'number' && Number.isFinite(options.ramGb)
          ? Math.max(1, Math.min(32, Math.round(options.ramGb * 2) / 2))
          : DEFAULT_CONFIG.ramGb,
        jarName: '',
      }
      this.installed = false
      this.logLines = []
      this.error = undefined
      await this.saveConfig()
      await this.saveActiveMeta()
      this.emitState()
      return this.buildState()
    })
  }

  async deleteProfile(id: string): Promise<TogetherServerProfileSummary[]> {
    return this.enqueue(async () => {
      await this.ensureLoaded()
      const cleanId = assertValidProfileId(id)
      if (cleanId === this.activeId && this.proc) {
        throw new Error('Stop the running server before deleting it.')
      }
      await remove(join(this.rootDir, cleanId))
      const remaining = await this.#listProfiles()
      if (cleanId === this.activeId) {
        const nextId = remaining[0]?.id ?? 'default'
        await ensureDir(join(this.rootDir, nextId))
        await this.loadProfileIntoMemory(nextId)
        await this.saveActiveMeta()
        this.logLines = []
        this.error = undefined
        this.emitState()
      }
      return remaining
    })
  }

  async updateConfig(
    patch: Partial<Pick<TogetherServerConfig, 'ramGb' | 'port' | 'motd' | 'maxPlayers' | 'onlineMode' | 'name'>>,
  ): Promise<TogetherServerState> {
    await this.ensureLoaded()
    if (typeof patch.name === 'string' && patch.name.trim()) {
      this.config.name = patch.name.trim().slice(0, 60)
    }
    if (typeof patch.ramGb === 'number' && Number.isFinite(patch.ramGb)) {
      this.config.ramGb = Math.max(1, Math.min(32, Math.round(patch.ramGb * 2) / 2))
    }
    if (typeof patch.port === 'number' && Number.isInteger(patch.port) && patch.port >= 1024 && patch.port <= 65535) {
      this.config.port = patch.port
    }
    if (typeof patch.motd === 'string') {
      this.config.motd = patch.motd.slice(0, 120)
    }
    if (typeof patch.maxPlayers === 'number' && Number.isInteger(patch.maxPlayers)) {
      this.config.maxPlayers = Math.max(2, Math.min(100, patch.maxPlayers))
    }
    if (typeof patch.onlineMode === 'boolean') {
      this.config.onlineMode = patch.onlineMode
    }
    await this.saveConfig()
    await this.syncServerFiles()
    this.emitState()
    return this.buildState()
  }

  async listVersions(software: TogetherServerSoftware): Promise<string[]> {
    const fetchJson = async <T>(url: string): Promise<T> => {
      const res = await fetch(url, { headers: { 'User-Agent': PAPERMC_USER_AGENT } })
      if (!res.ok) throw new Error(`HTTP ${res.status} fetching versions from ${url}`)
      return (await res.json()) as T
    }

    if (software === 'paper') {
      const data = await fetchJson<PaperV3ProjectsResponse>('https://fill.papermc.io/v3/projects/paper')
      return extractPaperV3Versions(data, 40)
    }
    if (software === 'purpur') {
      const data = await fetchJson<{ versions: string[] }>('https://api.purpurmc.org/v2/purpur')
      return data.versions.slice().reverse().slice(0, 40)
    }
    if (software === 'fabric') {
      const data = await fetchJson<Array<{ version: string; stable: boolean }>>('https://meta.fabricmc.net/v2/versions/game')
      return data.filter((v) => v.stable).map((v) => v.version).slice(0, 40)
    }
    const manifest = await fetchJson<{ versions: Array<{ id: string; type: string }> }>(
      'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json',
    )
    return manifest.versions.filter((v) => v.type === 'release').map((v) => v.id).slice(0, 40)
  }

  private async downloadFile(url: string, destination: string): Promise<void> {
    const res = await fetch(url, { headers: { 'User-Agent': PAPERMC_USER_AGENT } })
    if (!res.ok || !res.body) {
      throw new Error(`Failed to download ${url}: HTTP ${res.status}`)
    }
    await ensureDir(join(destination, '..'))
    const temp = `${destination}.tmp-${Date.now()}`
    try {
      const nodeStream = Readable.fromWeb(res.body as unknown as import('stream/web').ReadableStream)
      await pipeline(nodeStream, createWriteStream(temp))
      await remove(destination).catch(() => {})
      const { rename } = await import('fs/promises')
      await rename(temp, destination)
    } catch (error) {
      await remove(temp).catch(() => {})
      throw error
    }
  }

  private async resolveJavaPath(mcVersion: string): Promise<string> {
    const javaService = await this.app.registry.get(JavaService)
    const state = await javaService.getJavaState()
    const valid = state.all.filter((j) => j.valid)
    const requiredMajor = getRequiredJavaMajor(mcVersion)

    const matching = valid
      .filter((j) => j.majorVersion >= requiredMajor)
      .sort((a, b) => a.majorVersion - b.majorVersion)
    if (matching.length > 0) return matching[0].path

    if (valid.length > 0) {
      throw new Error(
        `Minecraft ${mcVersion} requires Java ${requiredMajor}+, but only Java ${valid.map((j) => j.majorVersion).join(', ')} was found. Open Settings → Java or install Java ${requiredMajor}.`,
      )
    }

    return 'java'
  }

  private async enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.operation.catch(() => {}).then(fn)
    this.operation = next.then(() => {}, () => {})
    return next
  }

  async installSoftware(options: {
    software: TogetherServerSoftware
    mcVersion: string
  }): Promise<TogetherServerState> {
    return this.enqueue(() => this.#installSoftware(options))
  }

  async #installSoftware(options: {
    software: TogetherServerSoftware
    mcVersion: string
  }): Promise<TogetherServerState> {
    await this.ensureLoaded()
    if (this.proc) {
      throw new Error('Stop the running server before changing server software.')
    }
    const { software, mcVersion } = options
    this.status = 'installing'
    this.error = undefined
    this.emitState()
    this.appendLog(`[Frost Server] Installing ${software.toUpperCase()} for Minecraft ${mcVersion}...`)

    try {
      await ensureDir(this.serverDir)
      await ensureDir(join(this.serverDir, software === 'fabric' ? 'mods' : 'plugins'))
      let jarName = ''

      if (software === 'paper') {
        const buildsRes = await fetch(
          `https://fill.papermc.io/v3/projects/paper/versions/${encodeURIComponent(mcVersion)}/builds`,
          { headers: { 'User-Agent': PAPERMC_USER_AGENT } },
        )
        if (!buildsRes.ok) throw new Error(`PaperMC version ${mcVersion} unavailable (HTTP ${buildsRes.status})`)
        const buildsJson = (await buildsRes.json()) as PaperV3BuildEntry[]
        const selected = selectPaperV3Build(Array.isArray(buildsJson) ? buildsJson : [])
        if (!selected) throw new Error(`No Paper builds found for Minecraft ${mcVersion}`)
        jarName = selected.name
        this.appendLog(`[Frost Server] Downloading ${jarName} (build #${selected.id})...`)
        await this.downloadFile(selected.url, join(this.serverDir, jarName))
      } else if (software === 'purpur') {
        jarName = `purpur-${mcVersion}.jar`
        const downloadUrl = `https://api.purpurmc.org/v2/purpur/${encodeURIComponent(mcVersion)}/latest/download`
        this.appendLog(`[Frost Server] Downloading ${jarName}...`)
        await this.downloadFile(downloadUrl, join(this.serverDir, jarName))
      } else if (software === 'fabric') {
        const [loadersRes, installersRes] = await Promise.all([
          fetch(`https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(mcVersion)}`),
          fetch('https://meta.fabricmc.net/v2/versions/installer'),
        ])
        if (!loadersRes.ok || !installersRes.ok) {
          throw new Error(`Fabric metadata unavailable for Minecraft ${mcVersion}`)
        }
        const loaders = (await loadersRes.json()) as Array<{ loader: { version: string; stable: boolean } }>
        const installers = (await installersRes.json()) as Array<{ version: string; stable: boolean }>
        const loaderVer = (loaders.find((l) => l.loader.stable) ?? loaders[0])?.loader.version
        const installerVer = (installers.find((i) => i.stable) ?? installers[0])?.version
        if (!loaderVer || !installerVer) throw new Error(`No Fabric loader found for ${mcVersion}`)
        jarName = `fabric-server-mc.${mcVersion}-loader.${loaderVer}.jar`
        const downloadUrl = `https://meta.fabricmc.net/v2/versions/loader/${encodeURIComponent(mcVersion)}/${encodeURIComponent(loaderVer)}/${encodeURIComponent(installerVer)}/server/jar`
        this.appendLog(`[Frost Server] Downloading ${jarName}...`)
        await this.downloadFile(downloadUrl, join(this.serverDir, jarName))
      } else if (software === 'vanilla') {
        const manifestRes = await fetch('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json')
        if (!manifestRes.ok) throw new Error('Failed to fetch Mojang version manifest')
        const manifest = (await manifestRes.json()) as { versions: Array<{ id: string; url: string }> }
        const entry = manifest.versions.find((v) => v.id === mcVersion)
        if (!entry) throw new Error(`Minecraft ${mcVersion} not found in Mojang manifest`)
        const versionMeta = (await (await fetch(entry.url)).json()) as {
          downloads?: { server?: { url: string } }
        }
        const serverUrl = versionMeta.downloads?.server?.url
        if (!serverUrl) throw new Error(`Minecraft ${mcVersion} has no official server jar`)
        jarName = `vanilla-server-${mcVersion}.jar`
        this.appendLog(`[Frost Server] Downloading ${jarName}...`)
        await this.downloadFile(serverUrl, join(this.serverDir, jarName))
      } else if (software === 'spigot') {
        const buildDir = join(this.serverDir, '.buildtools')
        await ensureDir(buildDir)
        const buildToolsJar = join(buildDir, 'BuildTools.jar')
        this.appendLog('[Frost Server] Downloading Spigot BuildTools.jar...')
        await this.downloadFile(
          'https://hub.spigotmc.org/jenkins/job/BuildTools/lastSuccessfulBuild/artifact/target/BuildTools.jar',
          buildToolsJar,
        )
        const javaPath = await this.resolveJavaPath(mcVersion)
        this.appendLog(`[Frost Server] Building Spigot ${mcVersion} via BuildTools (this can take 2-3 minutes)...`)
        await new Promise<void>((resolve, reject) => {
          const buildProc = spawn(javaPath, ['-jar', buildToolsJar, '--rev', mcVersion, '--compile', 'spigot'], {
            cwd: buildDir,
            windowsHide: true,
          })
          buildProc.stdout?.on('data', (d) => this.appendChunk('stdout', d.toString()))
          buildProc.stderr?.on('data', (d) => this.appendChunk('stderr', d.toString()))
          buildProc.on('error', reject)
          buildProc.on('exit', (code) => {
            if (code === 0) resolve()
            else reject(new Error(`Spigot BuildTools exited with code ${code}`))
          })
        })
        const builtJar = join(buildDir, `spigot-${mcVersion}.jar`)
        if (!(await pathExists(builtJar))) {
          throw new Error(`BuildTools finished but spigot-${mcVersion}.jar was not found.`)
        }
        jarName = `spigot-${mcVersion}.jar`
        const { copyFile } = await import('fs/promises')
        await copyFile(builtJar, join(this.serverDir, jarName))
      }

      this.config.software = software
      this.config.mcVersion = mcVersion
      this.config.jarName = jarName
      this.installed = true
      await this.saveConfig()
      await this.syncServerFiles()
      this.appendLog(`[Frost Server] Ready! Installed ${jarName}.`)
    } catch (error) {
      this.error = error instanceof Error ? error.message : String(error)
      this.appendLog(`[Frost Server] Install failed: ${this.error}`)
      throw error
    } finally {
      if (!this.proc) this.status = 'stopped'
      this.emitState()
    }

    return this.buildState()
  }

  private markServerRunning() {
    if (this.status !== 'starting' || !this.proc) return
    this.stopReadinessProbe()
    this.status = 'running'
    this.emitState()
    void this.setPortExposed(this.config.port)
  }

  private startReadinessProbe(child: ChildProcess, port: number) {
    this.stopReadinessProbe()
    this.readinessTimer = setInterval(() => {
      if (this.proc !== child || this.status !== 'starting') {
        this.stopReadinessProbe()
        return
      }
      const probe = connect({ host: '127.0.0.1', port })
      probe.setTimeout(350)
      probe.once('connect', () => {
        probe.destroy()
        this.markServerRunning()
      })
      const cleanup = () => {
        probe.destroy()
      }
      probe.once('timeout', cleanup)
      probe.once('error', cleanup)
    }, 500)
  }

  private stopReadinessProbe() {
    if (this.readinessTimer) {
      clearInterval(this.readinessTimer)
      this.readinessTimer = undefined
    }
  }

  private async setPortExposed(port: number | undefined) {
    try {
      const peer = await this.app.registry.get(PeerService)
      if (this.exposedPort !== undefined && this.exposedPort !== port) {
        await peer.unexposePort(this.exposedPort)
        this.exposedPort = undefined
      }
      if (port !== undefined && this.exposedPort !== port) {
        await peer.exposePort(port, 0)
        this.exposedPort = port
      }
    } catch {
      // PeerService might not be initialized yet
    }
  }

  async start(): Promise<TogetherServerState> {
    return this.enqueue(() => this.#start())
  }

  async #start(): Promise<TogetherServerState> {
    await this.ensureLoaded()
    if (this.proc) return this.buildState()
    if (!this.config.jarName || !(await pathExists(join(this.serverDir, this.config.jarName)))) {
      await this.#installSoftware({
        software: this.config.software,
        mcVersion: this.config.mcVersion,
      })
    }

    this.error = undefined
    this.status = 'starting'
    this.stdoutRemainder = ''
    this.stderrRemainder = ''
    this.emitState()

    try {
      await this.syncServerFiles()
      const javaPath = await this.resolveJavaPath(this.config.mcVersion)
      const xmxMb = Math.max(512, Math.round(this.config.ramGb * 1024))
      const xmsMb = Math.min(xmxMb, Math.max(512, Math.round(this.config.ramGb * 512)))
      const args = [
        `-Xms${xmsMb}M`,
        `-Xmx${xmxMb}M`,
        '-jar',
        this.config.jarName,
        'nogui',
      ]

      const addonsDirName = this.config.software === 'fabric' ? 'mods' : 'plugins'
      const addonFiles = (await readdir(join(this.serverDir, addonsDirName)).catch(() => []))
        .filter((f) => f.endsWith('.jar'))
      this.appendLog(
        `[Frost Server] Starting ${this.config.software.toUpperCase()} ${this.config.mcVersion} (${this.config.ramGb} GB RAM, port ${this.config.port}, Java: ${basename(javaPath)})...`,
      )
      if (addonFiles.length > 0) {
        this.appendLog(`[Frost Server] Found ${addonFiles.length} ${addonsDirName} jar(s): ${addonFiles.join(', ')}`)
      }
      const child = spawn(javaPath, args, {
        cwd: this.serverDir,
        windowsHide: true,
      })
      this.proc = child
      this.directAddress = undefined
      this.lanAddress = getLocalLanAddress(this.config.port)
      this.emitState()

      this.startReadinessProbe(child, this.config.port)
      void this.mapUpnpDirectPort(this.config.port)

      child.stdout?.on('data', (chunk) => this.appendChunk('stdout', chunk.toString()))
      child.stderr?.on('data', (chunk) => this.appendChunk('stderr', chunk.toString()))
      child.on('error', (err) => {
        this.error = err.message
        this.appendLog(`[Frost Server] Process error: ${err.message}`)
      })
      child.on('exit', (code, signal) => {
        if (this.proc === child) {
          if (this.stdoutRemainder.trim()) {
            this.appendLog(this.stdoutRemainder.trim())
            this.stdoutRemainder = ''
          }
          if (this.stderrRemainder.trim()) {
            this.appendLog(this.stderrRemainder.trim())
            this.stderrRemainder = ''
          }
          const wasStarting = this.status === 'starting'
          this.stopReadinessProbe()
          this.proc = undefined
          this.status = 'stopped'
          void this.setPortExposed(undefined)
          void this.unmapUpnpDirectPort()
          if (wasStarting || (code !== null && code !== 0)) {
            const recentError = this.logLines
              .slice(-8)
              .reverse()
              .find((l) => /error|exception|unsupported|failed|fatal|requires java/i.test(l))
              || this.logLines[this.logLines.length - 1]
            this.error = `Server stopped before becoming ready (exit code ${code ?? 'null'}).${recentError ? ` ${recentError}` : ' Open ≡ → Console for details.'}`
          }
          this.appendLog(`[Frost Server] Server stopped (code=${code ?? 'null'}, signal=${signal ?? 'none'}).`)
          this.emitState()
        }
      })
    } catch (error) {
      this.stopReadinessProbe()
      this.proc = undefined
      this.status = 'stopped'
      this.error = error instanceof Error ? error.message : String(error)
      await this.setPortExposed(undefined)
      await this.unmapUpnpDirectPort()
      this.emitState()
      throw error
    }

    return this.buildState()
  }

  async stop(): Promise<TogetherServerState> {
    return this.enqueue(() => this.#stop())
  }

  async #stop(): Promise<TogetherServerState> {
    await this.ensureLoaded()
    const child = this.proc
    if (!child) {
      this.status = 'stopped'
      await this.setPortExposed(undefined)
      await this.unmapUpnpDirectPort()
      this.emitState()
      return this.buildState()
    }

    this.stopReadinessProbe()
    this.status = 'stopping'
    this.emitState()
    this.appendLog('[Frost Server] Stopping server...')

    await new Promise<void>((resolve) => {
      let settled = false
      const finish = () => {
        if (settled) return
        settled = true
        clearTimeout(forceTimer)
        resolve()
      }
      child.once('exit', finish)
      try {
        child.stdin?.write('stop\n')
      } catch {
        child.kill()
      }
      const forceTimer = setTimeout(() => {
        if (this.proc !== child) {
          finish()
          return
        }
        if (process.platform === 'win32' && typeof child.pid === 'number') {
          execFile('taskkill', ['/F', '/T', '/PID', String(child.pid)], { windowsHide: true }, () => finish())
        } else {
          child.kill('SIGKILL')
          finish()
        }
      }, 10_000)
    })

    if (this.proc === child) this.proc = undefined
    this.status = 'stopped'
    await this.setPortExposed(undefined)
    await this.unmapUpnpDirectPort()
    this.emitState()
    return this.buildState()
  }

  async restart(): Promise<TogetherServerState> {
    return this.enqueue(async () => {
      await this.#stop()
      return await this.#start()
    })
  }

  async sendCommand(command: string): Promise<void> {
    const trimmed = command.trim()
    if (!trimmed) return
    if (!this.proc?.stdin?.writable) {
      throw new Error('Server is not running.')
    }
    this.appendLog(`> ${trimmed}`)
    this.proc.stdin.write(`${trimmed}\n`)
  }

  async listAddons(): Promise<TogetherServerAddon[]> {
    await this.ensureLoaded()
    const results: TogetherServerAddon[] = []
    for (const folder of ['plugins', 'mods'] as const) {
      const dir = join(this.serverDir, folder)
      if (!(await pathExists(dir))) continue
      const entries = await readdir(dir)
      for (const name of entries) {
        if (!name.toLowerCase().endsWith('.jar')) continue
        const info = await stat(join(dir, name)).catch(() => undefined)
        if (!info || !info.isFile()) continue
        results.push({
          name,
          folder,
          size: info.size,
          modifiedAt: info.mtimeMs,
        })
      }
    }
    return results.sort((a, b) => b.modifiedAt - a.modifiedAt)
  }

  async installAddon(options: TogetherServerInstallAddonOptions): Promise<TogetherServerAddon[]> {
    await this.ensureLoaded()
    const safeName = basename(options.filename).replace(/[^a-zA-Z0-9._-]/g, '_')
    const folder = options.folder === 'mods' ? 'mods' : 'plugins'
    const dir = join(this.serverDir, folder)
    await ensureDir(dir)
    this.appendLog(`[Frost Server] Downloading ${safeName} into ${folder}/...`)
    await this.downloadFile(options.url, join(dir, safeName))
    this.appendLog(`[Frost Server] Installed ${safeName} (${folder}/).`)
    return this.listAddons()
  }

  async removeAddon(options: { filename: string; folder: 'plugins' | 'mods' }): Promise<TogetherServerAddon[]> {
    await this.ensureLoaded()
    const safeName = basename(options.filename)
    const folder = options.folder === 'mods' ? 'mods' : 'plugins'
    await remove(join(this.serverDir, folder, safeName))
    return this.listAddons()
  }
}
