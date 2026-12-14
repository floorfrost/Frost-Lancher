import { contextBridge, ipcRenderer } from 'electron/renderer'
import {
  multiplayerFirebaseRoomChannels,
  type FirebaseRoomRequest,
  type FirebaseRoomResponse,
  type FirebaseRoomSocketEvent,
  type MultiplayerFirebaseRoomBridge,
} from '../multiplayerFirebaseRoom'

const api: MultiplayerFirebaseRoomBridge = {
  setReady(ready: boolean) {
    ipcRenderer.send(multiplayerFirebaseRoomChannels.ready, ready)
  },
  onRequest(listener: (request: FirebaseRoomRequest) => void) {
    const wrapped = (_event: unknown, request: FirebaseRoomRequest) => listener(request)
    ipcRenderer.on(multiplayerFirebaseRoomChannels.request, wrapped)
    return () => {
      ipcRenderer.removeListener(multiplayerFirebaseRoomChannels.request, wrapped)
    }
  },
  sendResponse(response: FirebaseRoomResponse) {
    ipcRenderer.send(multiplayerFirebaseRoomChannels.response, response)
  },
  emitSocketEvent(event: FirebaseRoomSocketEvent) {
    ipcRenderer.send(multiplayerFirebaseRoomChannels.socketEvent, event)
  },
}

contextBridge.exposeInMainWorld('multiplayerFirebaseRoom', api)
