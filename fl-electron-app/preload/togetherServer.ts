import { contextBridge, ipcRenderer } from 'electron/renderer'
import {
  togetherServerChannels,
  type TogetherServerBridge,
  type TogetherServerConfig,
  type TogetherServerCreateProfileOptions,
  type TogetherServerInstallAddonOptions,
  type TogetherServerSoftware,
  type TogetherServerState,
  type TogetherTurnConfig,
} from '../togetherServer'

const api: TogetherServerBridge = {
  getState: () => ipcRenderer.invoke(togetherServerChannels.getState),
  getLogs: () => ipcRenderer.invoke(togetherServerChannels.getLogs),
  listProfiles: () => ipcRenderer.invoke(togetherServerChannels.listProfiles),
  selectProfile: (id: string) => ipcRenderer.invoke(togetherServerChannels.selectProfile, id),
  createProfile: (options: TogetherServerCreateProfileOptions) =>
    ipcRenderer.invoke(togetherServerChannels.createProfile, options),
  deleteProfile: (id: string) => ipcRenderer.invoke(togetherServerChannels.deleteProfile, id),
  getTurnConfig: () => ipcRenderer.invoke(togetherServerChannels.getTurnConfig),
  saveTurnConfig: (config: TogetherTurnConfig | null) =>
    ipcRenderer.invoke(togetherServerChannels.saveTurnConfig, config),
  listVersions: (software: TogetherServerSoftware) =>
    ipcRenderer.invoke(togetherServerChannels.listVersions, software),
  installSoftware: (options: { software: TogetherServerSoftware; mcVersion: string }) =>
    ipcRenderer.invoke(togetherServerChannels.installSoftware, options),
  updateConfig: (patch: Partial<Pick<TogetherServerConfig, 'ramGb' | 'port' | 'motd' | 'maxPlayers' | 'onlineMode' | 'name'>>) =>
    ipcRenderer.invoke(togetherServerChannels.updateConfig, patch),
  start: () => ipcRenderer.invoke(togetherServerChannels.start),
  stop: () => ipcRenderer.invoke(togetherServerChannels.stop),
  restart: () => ipcRenderer.invoke(togetherServerChannels.restart),
  sendCommand: (command: string) => ipcRenderer.invoke(togetherServerChannels.sendCommand, command),
  listAddons: () => ipcRenderer.invoke(togetherServerChannels.listAddons),
  installAddon: (options: TogetherServerInstallAddonOptions) =>
    ipcRenderer.invoke(togetherServerChannels.installAddon, options),
  removeAddon: (options: { filename: string; folder: 'plugins' | 'mods' }) =>
    ipcRenderer.invoke(togetherServerChannels.removeAddon, options),
  openFolder: () => ipcRenderer.invoke(togetherServerChannels.openFolder),
  onState(listener: (state: TogetherServerState) => void) {
    const wrapped = (_: unknown, state: TogetherServerState) => listener(state)
    ipcRenderer.on(togetherServerChannels.stateEvent, wrapped)
    return () => ipcRenderer.removeListener(togetherServerChannels.stateEvent, wrapped)
  },
  onLog(listener: (line: string) => void) {
    const wrapped = (_: unknown, line: string) => listener(line)
    ipcRenderer.on(togetherServerChannels.logEvent, wrapped)
    return () => ipcRenderer.removeListener(togetherServerChannels.logEvent, wrapped)
  },
}

contextBridge.exposeInMainWorld('togetherServer', api)
