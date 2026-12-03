import type { LaunchService as ILaunchService } from '@xmcl/runtime-api'
import { LauncherAppPlugin } from '~/app'
import { LaunchService } from './LaunchService'
import { createFrostPresenceTracker, loadFrostPresenceConfig } from './frostPresence'

/**
 * Launcher plugin that keeps Frost Verify API informed while a player runs Minecraft from Frost Launcher.
 */
export const pluginFrostPresence: LauncherAppPlugin = async (app) => {
  const logger = app.getLogger('FrostPresence')
  const launchService: ILaunchService = await app.registry.get(LaunchService)

  const tracker = createFrostPresenceTracker({
    appVersion: app.version,
    fetchFn: (input, init) => app.fetch(input, init as any),
    getConfig: () => loadFrostPresenceConfig(app.appDataPath),
    logger,
  })

  launchService.on('minecraft-start', (event) => {
    void tracker.onStart(event)
  })

  launchService.on('minecraft-exit', (event) => {
    void tracker.onExit(event.launchId)
  })

  app.registryDisposer(() => tracker.dispose())
}
