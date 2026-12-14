export type TogetherServerSoftware = 'paper' | 'spigot' | 'fabric' | 'purpur' | 'vanilla'

export type TogetherServerStatus =
  | 'stopped'
  | 'installing'
  | 'starting'
  | 'running'
  | 'stopping'

export interface TogetherServerConfig {
  id?: string
  name?: string
  software: TogetherServerSoftware
  mcVersion: string
  ramGb: number
  port: number
  motd: string
  maxPlayers: number
  onlineMode: boolean
  jarName: string
}

export interface TogetherServerState extends TogetherServerConfig {
  id: string
  name: string
  status: TogetherServerStatus
  installed: boolean
  pid?: number
  serverDir: string
  directAddress?: string
  lanAddress?: string
  error?: string
}

export interface TogetherTurnConfig {
  urls: string
  username?: string
  credential?: string
}

export interface TogetherServerProfileSummary {
  id: string
  name: string
  software: TogetherServerSoftware
  mcVersion: string
  installed: boolean
  hasWorldData: boolean
  updatedAt: number
  serverDir: string
}

export interface TogetherServerCreateProfileOptions {
  name: string
  software?: TogetherServerSoftware
  mcVersion?: string
  ramGb?: number
}

export interface TogetherServerAddon {
  name: string
  folder: 'plugins' | 'mods'
  size: number
  modifiedAt: number
}

export interface TogetherServerInstallAddonOptions {
  url: string
  filename: string
  folder: 'plugins' | 'mods'
}

export const togetherServerChannels = {
  getState: 'together-server:get-state',
  getLogs: 'together-server:get-logs',
  listProfiles: 'together-server:list-profiles',
  selectProfile: 'together-server:select-profile',
  createProfile: 'together-server:create-profile',
  deleteProfile: 'together-server:delete-profile',
  getTurnConfig: 'together-server:get-turn-config',
  saveTurnConfig: 'together-server:save-turn-config',
  listVersions: 'together-server:list-versions',
  installSoftware: 'together-server:install-software',
  updateConfig: 'together-server:update-config',
  start: 'together-server:start',
  stop: 'together-server:stop',
  restart: 'together-server:restart',
  sendCommand: 'together-server:send-command',
  listAddons: 'together-server:list-addons',
  installAddon: 'together-server:install-addon',
  removeAddon: 'together-server:remove-addon',
  openFolder: 'together-server:open-folder',
  stateEvent: 'together-server:state-event',
  logEvent: 'together-server:log-event',
} as const

export interface TogetherServerBridge {
  getState(): Promise<TogetherServerState>
  getLogs(): Promise<string[]>
  listProfiles(): Promise<TogetherServerProfileSummary[]>
  selectProfile(id: string): Promise<TogetherServerState>
  createProfile(options: TogetherServerCreateProfileOptions): Promise<TogetherServerState>
  deleteProfile(id: string): Promise<TogetherServerProfileSummary[]>
  getTurnConfig(): Promise<TogetherTurnConfig | null>
  saveTurnConfig(config: TogetherTurnConfig | null): Promise<TogetherTurnConfig | null>
  listVersions(software: TogetherServerSoftware): Promise<string[]>
  installSoftware(options: { software: TogetherServerSoftware; mcVersion: string }): Promise<TogetherServerState>
  updateConfig(patch: Partial<Pick<TogetherServerConfig, 'ramGb' | 'port' | 'motd' | 'maxPlayers' | 'onlineMode' | 'name'>>): Promise<TogetherServerState>
  start(): Promise<TogetherServerState>
  stop(): Promise<TogetherServerState>
  restart(): Promise<TogetherServerState>
  sendCommand(command: string): Promise<void>
  listAddons(): Promise<TogetherServerAddon[]>
  installAddon(options: TogetherServerInstallAddonOptions): Promise<TogetherServerAddon[]>
  removeAddon(options: { filename: string; folder: 'plugins' | 'mods' }): Promise<TogetherServerAddon[]>
  openFolder(): Promise<void>
  onState(listener: (state: TogetherServerState) => void): () => void
  onLog(listener: (line: string) => void): () => void
}
