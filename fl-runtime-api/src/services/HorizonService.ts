import { Exception, ExceptionBase } from '../entities/exception'
import { GenericEventEmitter } from '../events'
import { ServiceKey } from './Service'
import type { Task } from '../task'

export type HorizonModKind =
  | 'mod'
  | 'native-mod'
  | 'shader'
  | 'resourcepack'
  | 'shaderpack'
  | 'datapack'

export interface HorizonRelease {
  tag: string
  name: string
  publishedAt: string
  prerelease: boolean
  assetName: string
  assetUrl: string
  assetSize: number
  sha256?: string
  sha256SumsUrl?: string
}

export interface HorizonBuildCapability {
  horizon: string
  launch_api: string
  minecraft: string
  java_major?: number
  options: Array<{ name: string; value: string | null }>
  content?: Record<string, unknown>
}

export interface HorizonInstalledBuild {
  tag: string
  path: string
  clientPath: string
  preparePath: string
  horizonVersion: string
  minecraftVersion: string
  javaMajor: number
  prepared: boolean
}

export interface HorizonRegistryFile {
  name: string
  url: string
  size: number
  sha256: string
  signature?: string
}

export interface HorizonRegistryVersion {
  version: string
  published: string
  changelog: string
  api: string
  side: string
  capabilities: string[]
  game: string
  file: HorizonRegistryFile
}

export interface HorizonRegistryProject {
  id: string
  kind: HorizonModKind
  name: string
  summary: string
  description: string
  authors: string[]
  owners?: string[]
  license: string
  source: string
  icon: string
  downloads?: number
  stars?: number
  updated?: string
  categories: string[]
  tags: string[]
  key?: string
  versions: HorizonRegistryVersion[]
}

export interface HorizonRevokedEntry {
  id: string
  sha256?: string
  reason: string
  date: string
}

export interface HorizonModIndex {
  schema: number
  generated: string
  projects: HorizonRegistryProject[]
  revoked: HorizonRevokedEntry[]
}

export interface HorizonInstalledMod {
  id: string
  fileName: string
  filePath: string
  enabled: boolean
  version?: string
  name?: string
  kind: 'content' | 'wasm' | 'native' | 'unknown'
  sha256?: string
  source?: string
  revokedReason?: string
}

export interface HorizonSessionPayload {
  name: string
  uuid: string
  access_token: string
  user_type: 'msa'
  xuid?: string
}

export interface HorizonLaunchOptions {
  instancePath: string
  tag?: string
  width?: number
  height?: number
  fullscreen?: boolean
  quickPlaySingleplayer?: string
  quickPlayMultiplayer?: string
  session?: HorizonSessionPayload
}

export interface InstallHorizonTask extends Task {
  type: 'installHorizon'
  tag: string
}

export interface PrepareHorizonTask extends Task {
  type: 'prepareHorizon'
  tag: string
}

export interface InstallHorizonModTask extends Task {
  type: 'installHorizonMod'
  modId: string
}

export interface HorizonExceptions extends ExceptionBase {
  type:
    | 'horizonUnsupportedPlatform'
    | 'horizonBuildNotInstalled'
    | 'horizonInstallFailed'
    | 'horizonPrepareFailed'
    | 'horizonLaunchFailed'
    | 'horizonLicenseRequired'
    | 'horizonModInstallFailed'
    | 'horizonModRevoked'
}

export class HorizonException extends Exception<HorizonExceptions> {
  name = 'HorizonException'
}

export interface HorizonRunningProcess {
  instancePath: string
  pid: number
}

export interface HorizonServiceEventMap {
  'horizon-start': HorizonRunningProcess
  'horizon-exit': { instancePath: string; pid?: number; code: number | null; crashReportPath?: string; stderr?: string }
  'horizon-mods-changed': { instancePath: string }
}

export interface HorizonService extends GenericEventEmitter<HorizonServiceEventMap> {
  isSupported(): Promise<boolean>
  getPlatformAssetName(): Promise<string | undefined>
  getReleases(force?: boolean): Promise<HorizonRelease[]>
  getInstalledBuilds(): Promise<HorizonInstalledBuild[]>
  installBuild(tag?: string): Promise<HorizonInstalledBuild>
  removeBuild(tag: string): Promise<void>
  isResourcesPrepared(tag: string): Promise<boolean>
  prepareResources(
    tag: string,
    options?: {
      minecraftDir?: string
      javaHome?: string
    },
  ): Promise<string>
  launch(options: HorizonLaunchOptions): Promise<{ pid: number }>
  isRunning(instancePath?: string): Promise<boolean>
  getRunningProcesses(): Promise<HorizonRunningProcess[]>
  kill(instancePath?: string): Promise<void>
  getModIndex(force?: boolean): Promise<HorizonModIndex>
  getInstalledMods(instancePath: string): Promise<HorizonInstalledMod[]>
  installMod(
    instancePath: string,
    project: HorizonRegistryProject,
    version: HorizonRegistryVersion,
  ): Promise<HorizonInstalledMod>
  setModEnabled(instancePath: string, modId: string, enabled: boolean): Promise<void>
  uninstallMod(instancePath: string, modId: string): Promise<void>
}

export const HorizonServiceKey: ServiceKey<HorizonService> = 'HorizonService'
