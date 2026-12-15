import { contextBridge, ipcRenderer } from 'electron/renderer'
import {
  multiplayerFirebaseRelayChannels,
  type FirebaseRelayEnableGuestOptions,
  type FirebaseRelayEnableHostOptions,
  type FirebaseRelayRendererCommand,
  type FirebaseRelayRendererEvent,
  type FirebaseRelayStatus,
  type MultiplayerFirebaseRelayBridge,
} from '../multiplayerFirebaseRelay'

const api: MultiplayerFirebaseRelayBridge = {
  setReady(ready: boolean) {
    ipcRenderer.send(multiplayerFirebaseRelayChannels.ready, ready)
  },
  onCommand(listener: (command: FirebaseRelayRendererCommand) => void) {
    const wrapped = (_event: unknown, command: FirebaseRelayRendererCommand) => listener(command)
    ipcRenderer.on(multiplayerFirebaseRelayChannels.rendererCommand, wrapped)
    return () => {
      ipcRenderer.removeListener(multiplayerFirebaseRelayChannels.rendererCommand, wrapped)
    }
  },
  emitEvent(event: FirebaseRelayRendererEvent) {
    ipcRenderer.send(multiplayerFirebaseRelayChannels.rendererEvent, event)
  },
  enableHost: (options: FirebaseRelayEnableHostOptions) =>
    ipcRenderer.invoke(multiplayerFirebaseRelayChannels.enableHost, options),
  disableHost: () => ipcRenderer.invoke(multiplayerFirebaseRelayChannels.disableHost),
  enableGuest: (options: FirebaseRelayEnableGuestOptions) =>
    ipcRenderer.invoke(multiplayerFirebaseRelayChannels.enableGuest, options),
  disableGuest: () => ipcRenderer.invoke(multiplayerFirebaseRelayChannels.disableGuest),
  getStatus: () => ipcRenderer.invoke(multiplayerFirebaseRelayChannels.getStatus),
  onStatus(listener: (status: FirebaseRelayStatus) => void) {
    const wrapped = (_event: unknown, status: FirebaseRelayStatus) => listener(status)
    ipcRenderer.on(multiplayerFirebaseRelayChannels.statusEvent, wrapped)
    return () => {
      ipcRenderer.removeListener(multiplayerFirebaseRelayChannels.statusEvent, wrapped)
    }
  },
}

contextBridge.exposeInMainWorld('multiplayerFirebaseRelay', api)
