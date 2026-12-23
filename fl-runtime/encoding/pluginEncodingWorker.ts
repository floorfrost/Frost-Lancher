import { LauncherAppPlugin } from '~/app'
import { createLazyWorker } from '@xmcl/worker'
import { EncodingWorker, kEncodingWorker } from './encodingWorker'
// eslint-disable-next-line import/default
import createEncodingWorker from './encodingWorkerEntry?worker'
import { Exception } from '@xmcl/runtime-api'

export const pluginEncodingWorker: LauncherAppPlugin = async (app) => {
  const logger = app.getLogger('EncodingWorker')

  const [encodingWorker, dispose] = createLazyWorker<EncodingWorker>(
    createEncodingWorker,
    { methods: ['decode', 'guessEncodingByBuffer'] },
    logger,
    Exception,
    {
      name: 'EncodingWorker',
      resourceLimits: {
        maxYoungGenerationSizeMb: 8,
        maxOldGenerationSizeMb: 128,
      },
    },
    8000,
  )
  app.registry.register(kEncodingWorker, encodingWorker)
  app.registryDisposer(dispose)
}
