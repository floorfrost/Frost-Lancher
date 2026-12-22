import type { ElectronController } from '@/ElectronController'
import { focusGameWindow } from '@/utils/focusGameWindow'
import { HorizonService } from '@xmcl/runtime/horizon'
import { LaunchService } from '@xmcl/runtime/launch'
import { app, globalShortcut, ipcMain } from 'electron'
import { createInGameOverlayCoordinator } from './inGameOverlayState'
import type { ControllerPlugin } from './plugin'

export const inGameOverlayPlugin: ControllerPlugin = function (this: ElectronController) {
  let launchService: LaunchService | undefined
  let horizonService: HorizonService | undefined

  const coordinator = createInGameOverlayCoordinator({
    isAppReady: () => app.isReady(),
    globalShortcut,
    getWindow: () => this.mainWin,
    getLaunchPids: () => launchService?.getProcesses() ?? [],
    getHorizonPids: () => horizonService?.getProcesses() ?? [],
    focusGameWindow,
    logger: {
      log: (message, ...args) => this.logger?.log(message, ...args),
      warn: (message, ...args) => this.logger?.warn(message, ...args),
    },
  })

  this.app.waitEngineReady().then(async () => {
    const [launch, horizon] = await Promise.all([
      this.app.registry.get(LaunchService).catch((err) => {
        this.logger.warn('Failed to get LaunchService for inGameOverlayPlugin: %o', err)
        return undefined
      }),
      this.app.registry.get(HorizonService).catch((err) => {
        this.logger.warn('Failed to get HorizonService for inGameOverlayPlugin: %o', err)
        return undefined
      }),
    ])

    launchService = launch
    horizonService = horizon

    launchService
      ?.on('minecraft-start', ({ pid }) => {
        coordinator.onGameStart(pid)
      })
      .on('minecraft-exit', ({ pid }) => {
        coordinator.onGameExit(pid)
      })

    horizonService
      ?.on('horizon-start', ({ pid }) => {
        coordinator.onGameStart(pid)
      })
      .on('horizon-exit', ({ pid }) => {
        coordinator.onGameExit(pid)
      })

    coordinator.syncShortcut()
  })

  app.whenReady().then(() => {
    coordinator.syncShortcut()
  })

  app.on('will-quit', () => {
    coordinator.dispose()
  })

  ipcMain.handle('in-game-overlay-close', () => coordinator.closeOverlay())

  ipcMain.handle('set-always-on-top', (_, flag: boolean) => coordinator.setAlwaysOnTop(flag))
}
