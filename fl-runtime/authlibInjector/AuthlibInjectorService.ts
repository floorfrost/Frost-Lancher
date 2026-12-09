import { LibraryInfo, MinecraftFolder } from '@xmcl/core'
import { download, ProgressTrackerSingle } from '@xmcl/file-transfer'
import {
  AuthlibInjectorServiceKey,
  type AuthlibInjectorService as IAuthlibInjectorService,
  Settings,
  InstallAuthlibInjectorTask,
  InstallAuthlibInjectorTrackerEvents,
} from '@xmcl/runtime-api'
import { readFile, stat, writeFile } from 'fs-extra'
import { Inject, LauncherAppKey, type PathResolver, kGameDataPath } from '~/app'
import { GFW, kGFW, kTasks, type Tasks } from '~/infra'
import { kDownloadOptions } from '~/network'
import { AbstractService, ExposeServiceKey, Lock } from '~/service'
import { getApiSets, kSettings, shouldOverrideApiSet } from '~/settings'
import { AnyError } from '@xmcl/utils'
import { LauncherApp } from '../app/LauncherApp'
import { validateSha256 } from '../util/fs'
import { Tracker, onDownloadSingle } from '@xmcl/installer'
import { getTracker } from '~/util/taskHelper'

const AUTHLIB_ORG_NAME = 'org.to2mbn:authlibinjector'
const AUTHLIB_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000
const AUTHLIB_METADATA_TIMEOUT_MS = 3_000

/**
 * Majorly support the third party skin using authlib injector
 */
@ExposeServiceKey(AuthlibInjectorServiceKey)
export class AuthlibInjectorService extends AbstractService implements IAuthlibInjectorService {
  #abortController = new AbortController()

  constructor(
    @Inject(LauncherAppKey) app: LauncherApp,
    @Inject(kSettings) private settings: Settings,
    @Inject(kGameDataPath) private getPath: PathResolver,
    @Inject(kTasks) private tasks: Tasks,
    @Inject(kGFW) private gfw: GFW,
  ) {
    super(app)
  }

  async abortAuthlibInjectorInstall(): Promise<void> {
    this.#abortController.abort()
  }

  @Lock('authlib-injector')
  async getOrInstallAuthlibInjector(): Promise<string> {
    const jsonPath = this.getPath('authlib-injection.json')
    const root = this.getPath()
    const mc = new MinecraftFolder(root)
    this.#abortController = new AbortController()

    const doDownload = async (content: any) => {
      const name = `${AUTHLIB_ORG_NAME}:${content.version}`
      const info = LibraryInfo.resolve(name)
      const path = mc.getLibraryByPath(info.path)

      // Skip download if the file already exists with matching checksum
      if (content.checksums?.sha256) {
        const valid = await validateSha256(path, content.checksums.sha256)
        if (valid) {
          this.log(`Authlib injector ${content.version} already exists and checksum matches, skipping download`)
          return path
        }
      }

      const url = new URL(content.download_url)
      // Only fall back to third-party mirrors when the user's api-set
      // preference allows it (bmcl, or "auto" inside the GFW). Official /
      // outside-GFW users download straight from the original host.
      const allSets = shouldOverrideApiSet(this.settings, this.gfw.inside)
        ? getApiSets(this.settings)
        : []
      const urls = allSets
        .map(
          (s) =>
            new URL(
              url.pathname.startsWith('/mirrors')
                ? url.pathname
                : `/mirrors/authlib-injector${url.pathname}`,
              new URL(s.url).origin,
            ),
        )
        .map((u) => u.toString())

      if (urls.indexOf(url.toString()) === -1) {
        urls.unshift(url.toString())
      }

      const downloadOptions = await this.app.registry.get(kDownloadOptions)
      if (this.#abortController.signal.aborted) {
        throw new AnyError('AbortError', 'The authlib injector installation is aborted by user.')
      }

      const task = this.tasks.create<InstallAuthlibInjectorTask>({
        type: 'installAuthlibInjector',
        key: 'install-authlib-injector',
        version: content.version,
      })

      this.#abortController.signal.addEventListener('abort', () => task.controller.abort())

      const tracker: Tracker<InstallAuthlibInjectorTrackerEvents> = getTracker(task)

      try {
        await download({
          url: urls,
          destination: path,
          signal: task.controller.signal,
          tracker: onDownloadSingle(tracker, 'download', {}),
          ...downloadOptions,
        })
        task.complete()
      } catch (error) {
        task.fail(error)
        throw error
      }

      return path
    }

    let path: string
    const localCache = await this.#tryReadValidLocal(jsonPath, mc)
    if (localCache?.fresh) {
      return localCache.path
    }

    try {
      const timeoutSignal = AbortSignal.timeout(AUTHLIB_METADATA_TIMEOUT_MS)
      const signal = typeof AbortSignal.any === 'function'
        ? AbortSignal.any([this.#abortController.signal, timeoutSignal])
        : this.#abortController.signal
      const response = await this.app.fetch(
        'https://authlib-injector.yushi.moe/artifact/latest.json',
        {
          signal,
        },
      )
      const body = await response.json()
      await writeFile(jsonPath, JSON.stringify(body))
      path = await doDownload(body)
    } catch (e) {
      if (localCache) {
        return localCache.path
      }
      const content = await readFile(jsonPath, 'utf-8')
        .then(JSON.parse)
        .catch(() => undefined)
      if (content) {
        path = await doDownload(content)
      } else {
        throw e
      }
    }

    return path
  }

  async #tryReadValidLocal(jsonPath: string, mc: MinecraftFolder) {
    const [fstat, content] = await Promise.all([
      stat(jsonPath).catch(() => undefined),
      readFile(jsonPath, 'utf-8').then(JSON.parse).catch(() => undefined),
    ])
    if (!fstat || !content?.version || !content?.checksums?.sha256) {
      return undefined
    }
    const info = LibraryInfo.resolve(`${AUTHLIB_ORG_NAME}:${content.version}`)
    const jarPath = mc.getLibraryByPath(info.path)
    if (!(await validateSha256(jarPath, content.checksums.sha256))) {
      return undefined
    }
    return {
      path: jarPath,
      fresh: Date.now() - fstat.mtimeMs < AUTHLIB_CACHE_MAX_AGE_MS,
    }
  }

  async isAuthlibInjectorReady() {
    const jsonPath = this.getPath('authlib-injection.json')
    const content = await readFile(jsonPath, 'utf-8')
      .then(JSON.parse)
      .catch(() => undefined)
    if (!content) return false
    const info = LibraryInfo.resolve(`${AUTHLIB_ORG_NAME}:${content.version}`)
    const mc = new MinecraftFolder(this.getPath())
    const libPath = mc.getLibraryByPath(info.path)
    return validateSha256(libPath, content.checksums.sha256)
  }
}
