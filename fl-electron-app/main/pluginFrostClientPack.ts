import { kFrostClientPackDirectory } from '@xmcl/runtime/modpack/frostClientPack'
import { IS_DEV } from '@xmcl/runtime/constant'
import { join } from 'path'
import type { LauncherAppPlugin } from '~/app'

export function resolveFrostClientPackDirectory(isDev: boolean, resourcesPath = process.resourcesPath) {
  return isDev
    ? join(__dirname, '..', '..', 'assets', 'frost-client-pack')
    : join(resourcesPath, 'frost-client-pack')
}

export const pluginFrostClientPack: LauncherAppPlugin = (app) => {
  app.registry.register(kFrostClientPackDirectory, resolveFrostClientPackDirectory(IS_DEV))
}
