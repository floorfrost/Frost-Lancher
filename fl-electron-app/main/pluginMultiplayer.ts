import type { LauncherAppPlugin } from '@xmcl/runtime/app'
import {
  kMultiplayerHostFactory,
  type MultiplayerHost,
} from '@xmcl/runtime/peer'
import type { MultiplayerIceServerCredential } from '@xmcl/runtime-api'
import { createTogetherMultiplayer } from '@xmcl/multiplayer-core/multiplayer'
import { createTogetherRoomApi, type TogetherRoomApi } from '@xmcl/multiplayer-core/room'
import { readJson } from 'fs-extra'
import { join } from 'path'
import type ElectronLauncherApp from './ElectronLauncherApp'
import type { ElectronController } from './ElectronController'
import defaultApp from './defaultApp'
import { createMainLocalNetwork, createMainSharedFiles } from './mainMultiplayerAdapters'
import { createMultiplayerTelemetryReporter } from './multiplayerTelemetry'
import { isManagedFirebaseRoomSocketUrl } from '../multiplayerFirebaseRoom'

export const pluginMultiplayer: LauncherAppPlugin = (rawApp) => {
  const app = rawApp as ElectronLauncherApp
  const hosts = new Set<MultiplayerHost>()
  const pending = new Set<Promise<MultiplayerHost>>()
  let cleanupNodeDataChannel: (() => Promise<void>) | undefined

  const createHost = async (options: Parameters<import('@xmcl/runtime/peer').MultiplayerHostFactory>[0]) => {
    const electronSession = app.session.getSession(defaultApp.url)
    const localNetwork = createMainLocalNetwork((family, error) => {
      options.log({
        level: 'warn',
        event: 'together.lan.family_start_failed',
        data: {
          family,
          error: error instanceof Error ? error.message : String(error),
        },
      })
    })
    const sharedFiles = createMainSharedFiles()
    const telemetry = createMultiplayerTelemetryReporter({
      baseUrl: options.init.signalingBaseUrl,
      deviceId: options.init.sessionId,
      launcherSessionId: options.init.launcherSessionId,
      getAccountId: options.getTelemetryAccountId,
      launcherVersion: app.version,
      launcherBuild: String(app.build),
      isEnabled: options.isTelemetryEnabled,
      fetch: (url, init) => electronSession.fetch(url, init),
      warn: (message) => app.getLogger('MultiplayerTelemetry').warn(message),
    })

    let providerClosed: Promise<void> | undefined
    const controller = app.controller as ElectronController
    const peerConnectionProvider = options.transport === 'node-datachannel'
      ? await import('@xmcl/wrtc-multiplayer').then(({
          cleanupNodeDataChannel: cleanup,
          createNodeDataChannelPeerConnectionProvider,
        }) => {
          cleanupNodeDataChannel = cleanup
          return createNodeDataChannelPeerConnectionProvider(options.init.appDataPath)
        })
      : await controller.browserRtc.getProvider().then((provider) => {
          providerClosed = provider.closed
          return provider
        })
    const xmclRoomApi = createTogetherRoomApi({
      getBaseUrl: () => options.init.signalingBaseUrl,
      fetch: (url, init) => electronSession.fetch(url, init),
    })
    const buildDefaultIceCredential = async (): Promise<MultiplayerIceServerCredential> => {
      const servers: RTCIceServer[] = [
        {
          urls: [
            'stun:stun.l.google.com:19302',
            'stun:stun1.l.google.com:19302',
            'stun:stun2.l.google.com:19302',
            'stun:stun.cloudflare.com:3478',
          ],
        },
      ]
      try {
        const turnCfg = await readJson(join(options.init.appDataPath, 'together-turn.json')) as {
          urls?: string
          username?: string
          credential?: string
        }
        if (turnCfg?.urls?.trim()) {
          servers.push({
            urls: turnCfg.urls.split(',').map((u) => u.trim()).filter(Boolean),
            ...(turnCfg.username?.trim() ? { username: turnCfg.username.trim() } : {}),
            ...(turnCfg.credential ? { credential: turnCfg.credential } : {}),
          })
        }
      } catch {
        // No custom TURN relay configured
      }
      return {
        stuns: [
          'stun:stun.l.google.com:19302',
          'stun:stun1.l.google.com:19302',
          'stun:stun2.l.google.com:19302',
          'stun:stun.cloudflare.com:3478',
        ],
        servers,
      }
    }
    const firebaseRoomApi = controller.firebaseRoom.createRoomApi(async () => {
      if (options.getTelemetryAccountId()) {
        try {
          return await xmclRoomApi.getIceServerCredential()
        } catch {}
      }
      return buildDefaultIceCredential()
    })
    const roomApi: TogetherRoomApi = {
      createRoom: async (displayName, maxPeers) => {
        if (await controller.firebaseRoom.waitUntilReady(1_500)) {
          return firebaseRoomApi.createRoom(displayName, maxPeers)
        }
        return xmclRoomApi.createRoom(displayName, maxPeers)
      },
      joinRoom: async (roomId, displayName, createIfMissing) => {
        if (await controller.firebaseRoom.waitUntilReady(1_500)) {
          return firebaseRoomApi.joinRoom(roomId, displayName, createIfMissing)
        }
        return xmclRoomApi.joinRoom(roomId, displayName, createIfMissing)
      },
      closeRoom: (roomId) => (
        controller.firebaseRoom.isAvailable()
          ? firebaseRoomApi.closeRoom(roomId)
          : xmclRoomApi.closeRoom(roomId)
      ),
      getIceServerCredential: () => (
        controller.firebaseRoom.isAttached()
          ? firebaseRoomApi.getIceServerCredential()
          : xmclRoomApi.getIceServerCredential()
      ),
    }
    const multiplayer = createTogetherMultiplayer({
      localNetwork,
      sharedFiles,
      peerConnectionProvider,
      waitForIceServersBeforePeer: options.transport === 'node-datachannel',
      evictRoomPeerOnFailure: false,
      logger: { emit: options.log },
      createTelemetryAttempt: telemetry.beginAttempt,
      setDownloadPort: async (port) => options.setDownloadPort(port),
      roomApi,
      createRoomSocket: (url) => (
        controller.firebaseRoom.isAvailable() && isManagedFirebaseRoomSocketUrl(url)
          ? controller.firebaseRoom.createRoomSocket(url)
          : new WebSocket(url)
      ),
    })

    try {
      multiplayer.setState(options.state)
      await multiplayer.start(options.init.sessionId)
    } catch (error) {
      await multiplayer.dispose().catch(() => {})
      await localNetwork.dispose().catch(() => {})
      await telemetry.dispose()
      throw error
    }

    let disposePromise: Promise<void> | undefined
    const closed = Promise.withResolvers<void>()
    const host = {
      ...multiplayer,
      closed: closed.promise,
      dispose() {
        disposePromise ??= multiplayer.dispose().finally(async () => {
          try {
            await localNetwork.dispose()
          } finally {
            try {
              await telemetry.dispose()
            } finally {
              hosts.delete(host)
              closed.resolve()
            }
          }
        })
        return disposePromise
      },
    } satisfies MultiplayerHost
    hosts.add(host)
    void providerClosed?.then(() => host.dispose())
    return host
  }

  app.registry.register(kMultiplayerHostFactory, (options) => {
    const operation = createHost(options)
    pending.add(operation)
    void operation.finally(() => pending.delete(operation)).catch(() => {})
    return operation
  })

  app.registryDisposer(async () => {
    while (pending.size > 0) {
      await Promise.allSettled(Array.from(pending))
    }
    await Promise.allSettled(Array.from(hosts, (host) => host.dispose()))
    hosts.clear()
    await cleanupNodeDataChannel?.()
  })
}