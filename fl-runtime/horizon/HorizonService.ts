import { download } from '@xmcl/file-transfer'
import { MinecraftFolder } from '@xmcl/core'
import { Tracker, onDownloadSingle } from '@xmcl/installer'
import {
  AUTHORITY_MICROSOFT,
  HorizonBuildCapability,
  HorizonException,
  HorizonInstalledBuild,
  HorizonInstalledMod,
  HorizonLaunchOptions,
  HorizonModIndex,
  HorizonRegistryProject,
  HorizonRegistryVersion,
  HorizonRelease,
  HorizonRunningProcess,
  HorizonService as IHorizonService,
  HorizonServiceKey,
  HorizonSessionPayload,
  InstallHorizonModTask,
  InstallHorizonTask,
  PrepareHorizonTask,
} from '@xmcl/runtime-api'
import { open, openEntryReadStream, readAllEntries } from '@xmcl/unzip'
import { ChildProcess, execFile, spawn } from 'child_process'
import { createHash } from 'crypto'
import { createReadStream, createWriteStream } from 'fs'
import { chmod, ensureDir, pathExists, readdir, readFile, readJson, remove, rename, stat, writeFile, writeJson } from 'fs-extra'
import { dirname, join, resolve, sep } from 'path'
import { pipeline } from 'stream/promises'
import { extract as tarExtract } from 'tar-stream'
import { promisify } from 'util'
import { createGunzip } from 'zlib'
import { Inject, LauncherAppKey, type PathResolver, kGameDataPath } from '~/app'
import { type Tasks, kTasks } from '~/infra'
import { VersionInstallService } from '~/install'
import { JavaService } from '~/java'
import { kDownloadOptions } from '~/network'
import { AbstractService, ExposeServiceKey } from '~/service'
import { UserService, type UserTokenStorage, kUserTokenStorage } from '~/user'
import { getTracker } from '~/util/taskHelper'
import { LauncherApp } from '../app/LauncherApp'
import {
  getHorizonContentSubdir,
  getHorizonPlatformAsset,
  HORIZON_MOD_INDEX_URL,
  HORIZON_RELEASES_API,
  parseHorizonModManifestToml,
  parseHorizonModsTxt,
  parseHorizonReleases,
  parseSha256Sums,
  removeHorizonModFromTxt,
  resolveHorizonPackageRoot,
  sanitizeHorizonSegment,
  setHorizonModEnabledInTxt,
  validateModRegistryFile,
} from './horizonRegistry'

const execFileAsync = promisify(execFile)

const BUILD_META_FILE = 'horizon-build-meta.json'
const INSTALLED_MODS_META_FILE = 'horizon-mods.meta.json'
const MOD_INDEX_CACHE_TTL_MS = 10 * 60 * 1000

interface BuildMeta {
  tag: string
  horizonVersion: string
  minecraftVersion: string
  javaMajor: number
}

interface InstalledModMetaRecord {
  id: string
  name: string
  version: string
  fileName: string
  kind: 'content' | 'wasm' | 'native' | 'unknown'
  sha256: string
  source?: string
}

async function hashFile(filePath: string, algorithm: 'sha256' | 'sha1'): Promise<string> {
  return new Promise((resolveHash, rejectHash) => {
    const hash = createHash(algorithm)
    const stream = createReadStream(filePath)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('end', () => resolveHash(hash.digest('hex').toLowerCase()))
    stream.on('error', rejectHash)
  })
}

function assertSafeChildPath(root: string, relPath: string): string {
  const normalizedRoot = resolve(root)
  const cleanRel = relPath.replace(/\\/g, '/').replace(/^\/+/, '')
  if (!cleanRel || cleanRel.split('/').some((seg) => seg === '..' || seg === '.')) {
    throw new Error(`Unsafe archive path: ${relPath}`)
  }
  const target = resolve(normalizedRoot, cleanRel)
  if (!target.startsWith(normalizedRoot + sep)) {
    throw new Error(`Archive path escapes destination: ${relPath}`)
  }
  return target
}

async function extractArchive(archivePath: string, destination: string): Promise<string[]> {
  await ensureDir(destination)
  const extractedFiles: string[] = []
  if (archivePath.endsWith('.zip')) {
    const zip = await open(archivePath)
    try {
      const entries = await readAllEntries(zip)
      for (const entry of entries) {
        if (entry.fileName.endsWith('/')) continue
        const target = assertSafeChildPath(destination, entry.fileName)
        await ensureDir(dirname(target))
        const readable = await openEntryReadStream(zip, entry)
        await pipeline(readable, createWriteStream(target))
        extractedFiles.push(entry.fileName)
      }
    } finally {
      zip.close()
    }
    return extractedFiles
  }

  if (archivePath.endsWith('.tar.gz') || archivePath.endsWith('.tgz')) {
    await new Promise<void>((resolveExtract, rejectExtract) => {
      const extract = tarExtract()
      extract.on('entry', (header, stream, next) => {
        if (header.type !== 'file') {
          stream.resume()
          stream.on('end', next)
          return
        }
        let target: string
        try {
          target = assertSafeChildPath(destination, header.name)
        } catch (err) {
          stream.destroy(err as Error)
          return
        }
        ensureDir(dirname(target))
          .then(() => pipeline(stream, createWriteStream(target, { mode: header.mode ?? 0o755 })))
          .then(() => {
            extractedFiles.push(header.name)
            next()
          }, (err) => next(err))
      })
      extract.on('finish', resolveExtract)
      extract.on('error', rejectExtract)

      pipeline(createReadStream(archivePath), createGunzip(), extract).catch(rejectExtract)
    })
    return extractedFiles
  }

  throw new Error(`Unsupported archive format: ${archivePath}`)
}

@ExposeServiceKey(HorizonServiceKey)
export class HorizonService extends AbstractService implements IHorizonService {
  private releaseCache?: { at: number; items: HorizonRelease[] }
  private modIndexCache?: { at: number; index: HorizonModIndex }
  private runningProcesses = new Map<string, ChildProcess>()

  constructor(
    @Inject(LauncherAppKey) app: LauncherApp,
    @Inject(kTasks) private tasks: Tasks,
    @Inject(kGameDataPath) private getPath: PathResolver,
    @Inject(kUserTokenStorage) private userTokenStorage: UserTokenStorage,
    @Inject(UserService) private userService: UserService,
    @Inject(VersionInstallService) private versionInstallService: VersionInstallService,
    @Inject(JavaService) private javaService: JavaService,
  ) {
    super(app)
  }

  #horizonRoot() {
    return this.getPath('horizon')
  }

  #buildsRoot() {
    return join(this.#horizonRoot(), 'builds')
  }

  #preparedRoot() {
    return join(this.#horizonRoot(), 'prepared')
  }

  #cacheRoot() {
    return join(this.#horizonRoot(), '.cache')
  }

  #clientBinaryName() {
    return this.app.platform.os === 'windows' ? 'horizon-client.exe' : 'horizon-client'
  }

  #prepareBinaryName() {
    return this.app.platform.os === 'windows' ? 'horizon-prepare.exe' : 'horizon-prepare'
  }

  async isSupported(): Promise<boolean> {
    return Boolean(await this.getPlatformAssetName())
  }

  async getPlatformAssetName(): Promise<string | undefined> {
    return getHorizonPlatformAsset(process.platform, this.app.platform.arch)
  }

  async getReleases(force?: boolean): Promise<HorizonRelease[]> {
    const assetName = await this.getPlatformAssetName()
    if (!assetName) return []

    if (!force && this.releaseCache && Date.now() - this.releaseCache.at < MOD_INDEX_CACHE_TTL_MS) {
      return this.releaseCache.items
    }

    const cachePath = join(this.#cacheRoot(), 'releases.json')
    if (!force && (await pathExists(cachePath))) {
      try {
        const cached = (await readJson(cachePath)) as { at: number; items: HorizonRelease[] }
        if (cached?.items?.length && Date.now() - cached.at < MOD_INDEX_CACHE_TTL_MS) {
          this.releaseCache = cached
          return cached.items
        }
      } catch {
        // Ignore stale or invalid cache
      }
    }

    const resp = await this.app.fetch(HORIZON_RELEASES_API, {
      headers: { Accept: 'application/vnd.github+json' },
    })
    if (!resp.ok) {
      if (this.releaseCache?.items?.length) return this.releaseCache.items
      throw new HorizonException(
        { type: 'horizonInstallFailed' },
        `Failed to fetch Horizon releases (${resp.status})`,
      )
    }
    const raw = (await resp.json()) as any[]
    const items = parseHorizonReleases(raw, assetName)
    this.releaseCache = { at: Date.now(), items }
    await ensureDir(this.#cacheRoot()).catch(() => undefined)
    await writeJson(cachePath, this.releaseCache).catch(() => undefined)
    return items
  }

  async #probeBuildCapability(binaryPath: string, cwd: string): Promise<HorizonBuildCapability> {
    const { stdout } = await execFileAsync(binaryPath, ['--launch-api'], {
      cwd,
      windowsHide: true,
      maxBuffer: 4 * 1024 * 1024,
    })
    return JSON.parse(stdout.toString().trim()) as HorizonBuildCapability
  }

  async #listInstalledBuildRecords(): Promise<Array<Omit<HorizonInstalledBuild, 'prepared'>>> {
    const root = this.#buildsRoot()
    if (!(await pathExists(root))) return []
    const entries = await readdir(root)
    const builds: Array<Omit<HorizonInstalledBuild, 'prepared'>> = []

    for (const entry of entries) {
      if (entry.startsWith('.')) continue
      const buildDir = join(root, entry)
      const clientPath = join(buildDir, this.#clientBinaryName())
      const preparePath = join(buildDir, this.#prepareBinaryName())
      if (!(await pathExists(clientPath)) || !(await pathExists(preparePath))) continue

      let meta: BuildMeta | undefined
      try {
        meta = (await readJson(join(buildDir, BUILD_META_FILE))) as BuildMeta
      } catch {
        try {
          const cap = await this.#probeBuildCapability(preparePath, buildDir)
          meta = {
            tag: entry,
            horizonVersion: cap.horizon || entry,
            minecraftVersion: cap.minecraft || '26.4.1',
            javaMajor: cap.java_major ?? 25,
          }
          await writeJson(join(buildDir, BUILD_META_FILE), meta).catch(() => undefined)
        } catch {
          continue
        }
      }

      if (!meta) continue
      builds.push({
        tag: meta.tag,
        path: buildDir,
        clientPath,
        preparePath,
        horizonVersion: meta.horizonVersion,
        minecraftVersion: meta.minecraftVersion,
        javaMajor: meta.javaMajor,
      })
    }

    builds.sort((a, b) => (a.tag === 'nightly' ? -1 : b.tag === 'nightly' ? 1 : b.tag.localeCompare(a.tag)))
    return builds
  }

  async #isPreparedDirReady(preparePath: string, buildDir: string, tag: string): Promise<boolean> {
    const preparedDir = this.#preparedDirForTag(tag)
    if (!(await pathExists(preparedDir))) return false
    try {
      await execFileAsync(preparePath, ['--check', '--output', preparedDir], {
        cwd: buildDir,
        windowsHide: true,
        timeout: 15_000,
      })
      return true
    } catch {
      return false
    }
  }

  async getInstalledBuilds(): Promise<HorizonInstalledBuild[]> {
    const records = await this.#listInstalledBuildRecords()
    return Promise.all(
      records.map(async (record) => ({
        ...record,
        prepared: await this.#isPreparedDirReady(record.preparePath, record.path, record.tag).catch(() => false),
      })),
    )
  }

  async installBuild(tag = 'nightly'): Promise<HorizonInstalledBuild> {
    const assetName = await this.getPlatformAssetName()
    if (!assetName) {
      throw new HorizonException(
        { type: 'horizonUnsupportedPlatform' },
        `Horizon does not ship official builds for ${process.platform} (${this.app.platform.arch}).`,
      )
    }

    const normalizedTag = !tag || tag === 'latest' ? 'nightly' : tag
    const releases = await this.getReleases()
    const release = releases.find((r) => r.tag === normalizedTag) ?? (normalizedTag === 'nightly' ? releases[0] : undefined)
    if (!release) {
      throw new HorizonException(
        { type: 'horizonInstallFailed' },
        `Horizon release "${normalizedTag}" not found for ${assetName}.`,
      )
    }

    const cacheDir = this.#cacheRoot()
    await ensureDir(cacheDir)
    const archivePath = join(cacheDir, `${sanitizeHorizonSegment(release.tag)}-${release.assetName}`)
    const downloadOptions = await this.app.registry.get(kDownloadOptions)

    const task = this.tasks.create<InstallHorizonTask>({
      type: 'installHorizon',
      key: `install-horizon-${release.tag}`,
      tag: release.tag,
    })

    const tempArchivePath = join(cacheDir, `.part-${Date.now()}-${release.assetName}`)
    try {
      let expectedSha256: string | undefined
      if (release.sha256SumsUrl) {
        const sumsResp = await this.app.fetch(release.sha256SumsUrl).catch(() => undefined)
        if (sumsResp?.ok) {
          const sums = parseSha256Sums(await sumsResp.text())
          expectedSha256 = sums[release.assetName]
        }
      }

      let hasValidCachedArchive = false
      if (await pathExists(archivePath)) {
        try {
          const info = await stat(archivePath)
          const sizeOk = !release.assetSize || info.size === release.assetSize
          const hashOk = !expectedSha256 || (await hashFile(archivePath, 'sha256')) === expectedSha256
          if (sizeOk && hashOk) {
            hasValidCachedArchive = true
          } else {
            await remove(archivePath).catch(() => undefined)
          }
        } catch {
          await remove(archivePath).catch(() => undefined)
        }
      }

      if (!hasValidCachedArchive) {
        const tracker = getTracker(task)
        await download({
          url: release.assetUrl,
          destination: tempArchivePath,
          expectedTotal: release.assetSize > 0 ? release.assetSize : undefined,
          signal: task.controller.signal,
          tracker: onDownloadSingle(tracker as Tracker<any>, 'download', {}),
          ...downloadOptions,
        })

        if (release.assetSize > 0) {
          const info = await stat(tempArchivePath)
          if (info.size !== release.assetSize) {
            throw new Error(
              `Incomplete Horizon archive download (${release.assetName}): expected ${release.assetSize} bytes, got ${info.size} bytes.`,
            )
          }
        }

        if (expectedSha256) {
          const actual = await hashFile(tempArchivePath, 'sha256')
          if (actual !== expectedSha256) {
            throw new Error(`Checksum mismatch for ${release.assetName}: expected ${expectedSha256}, got ${actual}`)
          }
        }

        await remove(archivePath).catch(() => undefined)
        await rename(tempArchivePath, archivePath)
      }

      const buildsRoot = this.#buildsRoot()
      await ensureDir(buildsRoot)
      const dirName = sanitizeHorizonSegment(release.tag)
      const stagingDir = join(buildsRoot, `.staging-${dirName}-${Date.now()}`)
      const finalDir = join(buildsRoot, dirName)

      try {
        let extractedFiles: string[]
        try {
          extractedFiles = await extractArchive(archivePath, stagingDir)
        } catch (extractErr) {
          // Discard corrupted cached archive so retries re-fetch cleanly.
          await remove(archivePath).catch(() => undefined)
          throw extractErr
        }

        const clientName = this.#clientBinaryName()
        const prepareName = this.#prepareBinaryName()
        const packageSubdir = resolveHorizonPackageRoot(extractedFiles, clientName, prepareName)
        if (packageSubdir === undefined) {
          throw new Error(
            `Extracted Horizon archive does not contain ${clientName} and ${prepareName}.`,
          )
        }
        const packageDir = packageSubdir ? join(stagingDir, packageSubdir) : stagingDir
        const clientPath = join(packageDir, clientName)
        const preparePath = join(packageDir, prepareName)

        if (process.platform !== 'win32') {
          for (const exeName of [clientName, prepareName, 'horizon-ctl', 'horizon-server']) {
            const candidate = join(packageDir, exeName)
            if (await pathExists(candidate)) {
              await chmod(candidate, 0o755).catch(() => undefined)
            }
          }
        }

        const cap = await this.#probeBuildCapability(preparePath, packageDir)
        const meta: BuildMeta = {
          tag: release.tag,
          horizonVersion: cap.horizon || release.tag,
          minecraftVersion: cap.minecraft || '26.4.1',
          javaMajor: cap.java_major ?? 25,
        }
        await writeJson(join(packageDir, BUILD_META_FILE), meta, { spaces: 2 })
        await remove(finalDir)
        await rename(packageDir, finalDir)
        const finalClientPath = join(finalDir, clientName)
        const finalPreparePath = join(finalDir, prepareName)
        task.complete()
        return {
          tag: meta.tag,
          path: finalDir,
          clientPath: finalClientPath,
          preparePath: finalPreparePath,
          horizonVersion: meta.horizonVersion,
          minecraftVersion: meta.minecraftVersion,
          javaMajor: meta.javaMajor,
          prepared: await this.#isPreparedDirReady(finalPreparePath, finalDir, meta.tag).catch(() => false),
        }
      } finally {
        await remove(stagingDir).catch(() => undefined)
      }
    } catch (err) {
      await remove(tempArchivePath).catch(() => undefined)
      task.fail(err)
      this.error(err as Error)
      if (err instanceof HorizonException) throw err
      throw new HorizonException({ type: 'horizonInstallFailed' }, (err as Error).message, { cause: err })
    }
  }

  async removeBuild(tag: string): Promise<void> {
    const dir = join(this.#buildsRoot(), sanitizeHorizonSegment(tag))
    await remove(dir)
  }

  #preparedDirForTag(tag: string) {
    return join(this.#preparedRoot(), sanitizeHorizonSegment(tag))
  }

  async #resolveBuild(tag = 'nightly'): Promise<HorizonInstalledBuild | undefined> {
    const builds = await this.getInstalledBuilds()
    const normalized = !tag || tag === 'latest' ? 'nightly' : tag
    return builds.find((b) => b.tag === normalized) ?? builds[0]
  }

  async isResourcesPrepared(tag: string): Promise<boolean> {
    const records = await this.#listInstalledBuildRecords()
    const normalized = !tag || tag === 'latest' ? 'nightly' : tag
    const build = records.find((b) => b.tag === normalized) ?? (normalized === 'nightly' ? records[0] : undefined)
    if (!build) return false
    return this.#isPreparedDirReady(build.preparePath, build.path, build.tag)
  }

  async prepareResources(
    tag = 'nightly',
    options?: { minecraftDir?: string; javaHome?: string },
  ): Promise<string> {
    let build = await this.#resolveBuild(tag)
    if (!build) {
      build = await this.installBuild(tag)
    }

    const preparedDir = this.#preparedDirForTag(build.tag)
    if (await this.isResourcesPrepared(build.tag)) {
      return preparedDir
    }

    const task = this.tasks.create<PrepareHorizonTask>({
      type: 'prepareHorizon',
      key: `prepare-horizon-${build.tag}`,
      tag: build.tag,
    })

    try {
      await ensureDir(preparedDir)
      const mcVersion = build.minecraftVersion
      const mcFolder = new MinecraftFolder(options?.minecraftDir || this.getPath())

      // Ensure Mojang client files, libraries, assets and Java are installed through Frost Launcher's coordinator.
      await this.versionInstallService.install({
        type: 'instance',
        instancePath: this.#horizonRoot(),
        runtime: { minecraft: mcVersion },
      })

      const versionJsonPath = mcFolder.getVersionJson(mcVersion)
      const versionJson = (await readJson(versionJsonPath)) as {
        downloads?: { server?: { url: string; sha1: string } }
        javaVersion?: { majorVersion: number; component: string }
      }
      const serverDownload = versionJson.downloads?.server
      if (!serverDownload?.url) {
        throw new Error(`Minecraft ${mcVersion} version JSON does not include a server jar download URL.`)
      }

      const cacheDir = this.#cacheRoot()
      await ensureDir(cacheDir)
      const serverJarPath = join(cacheDir, `server-${mcVersion}.jar`)
      const needsServerDownload =
        !(await pathExists(serverJarPath)) ||
        (serverDownload.sha1 && (await hashFile(serverJarPath, 'sha1')) !== serverDownload.sha1.toLowerCase())

      if (needsServerDownload) {
        const tempServerJar = `${serverJarPath}.part-${Date.now()}`
        const downloadOptions = await this.app.registry.get(kDownloadOptions)
        try {
          await download({
            url: serverDownload.url,
            destination: tempServerJar,
            signal: task.controller.signal,
            ...downloadOptions,
          })
          if (serverDownload.sha1) {
            const actualSha1 = await hashFile(tempServerJar, 'sha1')
            if (actualSha1 !== serverDownload.sha1.toLowerCase()) {
              throw new Error(`Server jar SHA-1 mismatch for ${mcVersion}`)
            }
          }
          await remove(serverJarPath).catch(() => undefined)
          await rename(tempServerJar, serverJarPath)
        } catch (err) {
          await remove(tempServerJar).catch(() => undefined)
          throw err
        }
      }

      let javaHome = options?.javaHome
      if (!javaHome) {
        const javaRecord =
          this.javaService.state.all.find((j) => j.valid && j.majorVersion === build.javaMajor) ??
          this.javaService.state.all.find((j) => j.valid && j.majorVersion >= build.javaMajor)
        let resolvedJavaPath = javaRecord?.path
        if (!resolvedJavaPath) {
          const installed = await this.versionInstallService.install({
            type: 'java',
            target: versionJson.javaVersion ?? { majorVersion: build.javaMajor, component: 'java-runtime-gamma' },
          })
          resolvedJavaPath = installed.path
        }
        if (!resolvedJavaPath) {
          throw new Error(`Java ${build.javaMajor} is required to prepare Horizon resources.`)
        }
        javaHome = dirname(dirname(resolvedJavaPath))
      }

      const args = [
        '--prepare',
        '--server-jar',
        serverJarPath,
        '--version-json',
        versionJsonPath,
        '--client-jar',
        mcFolder.getVersionJar(mcVersion),
        '--libraries-dir',
        mcFolder.libraries,
        '--assets-dir',
        mcFolder.assets,
        '--java-home',
        javaHome,
        '--output',
        preparedDir,
        '--complete',
        '--progress',
        'json',
      ]

      await new Promise<void>((resolvePrep, rejectPrep) => {
        const child = spawn(build.preparePath, args, {
          cwd: build.path,
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe'],
        })

        let stdoutBuf = ''
        let stderrText = ''
        let lastErrorMsg = ''

        child.stdout.on('data', (chunk: Buffer) => {
          stdoutBuf += chunk.toString('utf8')
          const lines = stdoutBuf.split(/\r?\n/)
          stdoutBuf = lines.pop() ?? ''
          for (const line of lines) {
            const trimmed = line.trim()
            if (!trimmed) continue
            try {
              const evt = JSON.parse(trimmed) as { message?: string; fraction?: number; error?: string }
              if (typeof evt.fraction === 'number') {
                task.progress = { progress: Math.round(evt.fraction * 100), total: 100 }
              }
              if (evt.message) {
                this.log(`[horizon-prepare] ${evt.message}`)
              }
              if (evt.error) {
                lastErrorMsg = evt.error
              }
            } catch {
              this.log(`[horizon-prepare] ${trimmed}`)
            }
          }
        })

        child.stderr.on('data', (chunk: Buffer) => {
          stderrText += chunk.toString('utf8')
        })

        child.on('error', rejectPrep)
        child.on('close', (code) => {
          if (code === 0) {
            resolvePrep()
          } else {
            rejectPrep(
              new Error(lastErrorMsg || stderrText.trim() || `horizon-prepare exited with code ${code}`),
            )
          }
        })
      })

      task.complete()
      return preparedDir
    } catch (err) {
      task.fail(err)
      this.error(err as Error)
      if (err instanceof HorizonException) throw err
      throw new HorizonException({ type: 'horizonPrepareFailed' }, (err as Error).message, { cause: err })
    }
  }

  async #resolveMicrosoftSession(): Promise<HorizonSessionPayload> {
    await this.userService.initialize()
    const users = Object.values(this.userService.state.users)
    const msaUsers = users.filter((u) => u.authority === AUTHORITY_MICROSOFT && u.selectedProfile)
    if (msaUsers.length === 0) {
      throw new HorizonException(
        { type: 'horizonLicenseRequired' },
        'Horizon requires a signed-in Microsoft account that owns Minecraft: Java Edition.',
      )
    }
    const user = await this.userService.refreshUser(msaUsers[0].id).catch(() => msaUsers[0])
    const profile = user.profiles[user.selectedProfile]
    if (!profile) {
      throw new HorizonException(
        { type: 'horizonLicenseRequired' },
        'No active Minecraft Java Edition profile found on the signed-in Microsoft account.',
      )
    }
    const accessToken = await this.userTokenStorage.get(user).catch(() => undefined)
    if (!accessToken) {
      throw new HorizonException(
        { type: 'horizonLicenseRequired' },
        'Microsoft account session token is missing or expired. Please refresh your sign-in.',
      )
    }
    return {
      name: profile.name,
      uuid: profile.id,
      access_token: accessToken,
      user_type: 'msa',
    }
  }

  async launch(options: HorizonLaunchOptions): Promise<{ pid: number }> {
    if (this.runningProcesses.has(options.instancePath)) {
      throw new HorizonException({ type: 'horizonLaunchFailed' }, 'Horizon is already running for this instance.')
    }

    const session = options.session ?? (await this.#resolveMicrosoftSession())
    let build = await this.#resolveBuild(options.tag || 'nightly')
    if (!build) {
      build = await this.installBuild(options.tag || 'nightly')
    }
    const preparedDir = await this.prepareResources(build.tag)

    const cap = await this.#probeBuildCapability(build.clientPath, build.path).catch(() => undefined)
    const allowedOptions = new Set(cap?.options?.map((o) => o.name) ?? [])
    const supports = (flag: string) => allowedOptions.size === 0 || allowedOptions.has(flag)

    await ensureDir(options.instancePath)
    const args: string[] = [
      '--resources',
      preparedDir,
      '--game-dir',
      options.instancePath,
    ]
    if (supports('--home')) {
      args.push('--home', options.instancePath)
    }
    if (options.width && supports('--width')) {
      args.push('--width', String(Math.round(options.width)))
    }
    if (options.height && supports('--height')) {
      args.push('--height', String(Math.round(options.height)))
    }
    if (options.fullscreen && supports('--fullscreen')) {
      args.push('--fullscreen')
    }
    if (options.quickPlaySingleplayer && supports('--quickPlaySingleplayer')) {
      args.push('--quickPlaySingleplayer', options.quickPlaySingleplayer)
    }
    if (options.quickPlayMultiplayer && supports('--quickPlayMultiplayer')) {
      args.push('--quickPlayMultiplayer', options.quickPlayMultiplayer)
    }
    if (supports('--session-stdin')) {
      args.push('--session-stdin')
    }

    this.log(`Launching Horizon (${build.tag}) for instance ${options.instancePath}`)
    const child = spawn(build.clientPath, args, {
      cwd: options.instancePath,
      stdio: ['pipe', 'pipe', 'pipe'],
      detached: false,
    })

    if (!child.pid) {
      throw new HorizonException({ type: 'horizonLaunchFailed' }, 'Failed to spawn horizon-client process.')
    }

    const pid = child.pid
    this.runningProcesses.set(options.instancePath, child)
    if (supports('--session-stdin')) {
      child.stdin.write(`${JSON.stringify(session)}\n`)
    }
    child.stdin.end()

    let stderrText = ''
    let exited = false
    const emitExit = (code: number | null) => {
      if (exited) return
      exited = true
      if (this.runningProcesses.get(options.instancePath) === child) {
        this.runningProcesses.delete(options.instancePath)
      }
      const lines = stderrText.trim().split(/\r?\n/)
      const lastLine = lines[lines.length - 1] ?? ''
      const crashMatch = lastLine.match(/Horizon:\s*crash report saved to\s+(.+)$/i)
      this.emit('horizon-exit', {
        instancePath: options.instancePath,
        pid,
        code,
        crashReportPath: crashMatch?.[1]?.trim(),
        stderr: stderrText.slice(-4096),
      })
    }

    child.stdout.on('data', (d: Buffer) => {
      this.log(`[horizon-client] ${d.toString('utf8').trimEnd()}`)
    })
    child.stderr.on('data', (d: Buffer) => {
      const text = d.toString('utf8')
      stderrText += text
      this.warn(`[horizon-client] ${text.trimEnd()}`)
    })
    child.on('error', (err) => {
      stderrText += `\n${err.message}`
      emitExit(null)
    })
    child.on('close', (code) => {
      emitExit(code)
    })

    this.emit('horizon-start', {
      instancePath: options.instancePath,
      pid,
    })

    return { pid }
  }

  /** Return PIDs of currently running Horizon client processes. */
  getProcesses(): number[] {
    const pids: number[] = []
    for (const proc of this.runningProcesses.values()) {
      if (typeof proc.pid === 'number') {
        pids.push(proc.pid)
      }
    }
    return pids
  }

  async getRunningProcesses(): Promise<HorizonRunningProcess[]> {
    const processes: HorizonRunningProcess[] = []
    for (const [instancePath, proc] of this.runningProcesses.entries()) {
      if (typeof proc.pid === 'number') {
        processes.push({ instancePath, pid: proc.pid })
      }
    }
    return processes
  }

  async isRunning(instancePath?: string): Promise<boolean> {
    if (instancePath) {
      return this.runningProcesses.has(instancePath)
    }
    return this.runningProcesses.size > 0
  }

  async kill(instancePath?: string): Promise<void> {
    if (instancePath) {
      const proc = this.runningProcesses.get(instancePath)
      if (proc) {
        proc.kill()
        this.runningProcesses.delete(instancePath)
      }
      return
    }
    for (const [path, proc] of this.runningProcesses.entries()) {
      proc.kill()
      this.runningProcesses.delete(path)
    }
  }

  async getModIndex(force?: boolean): Promise<HorizonModIndex> {
    if (!force && this.modIndexCache && Date.now() - this.modIndexCache.at < MOD_INDEX_CACHE_TTL_MS) {
      return this.modIndexCache.index
    }

    const cachePath = join(this.#cacheRoot(), 'horizon-mod-index.json')
    if (!force && (await pathExists(cachePath))) {
      try {
        const cached = (await readJson(cachePath)) as { at: number; index: HorizonModIndex }
        if (cached?.index?.schema === 1 && Date.now() - cached.at < MOD_INDEX_CACHE_TTL_MS) {
          this.modIndexCache = cached
          return cached.index
        }
      } catch {
        // Ignore bad cache
      }
    }

    const resp = await this.app.fetch(HORIZON_MOD_INDEX_URL)
    if (!resp.ok) {
      if (this.modIndexCache?.index) return this.modIndexCache.index
      throw new HorizonException(
        { type: 'horizonModInstallFailed' },
        `Failed to fetch Horizon mod index (${resp.status})`,
      )
    }
    const index = (await resp.json()) as HorizonModIndex
    if (index.schema !== 1 || !Array.isArray(index.projects)) {
      throw new HorizonException(
        { type: 'horizonModInstallFailed' },
        `Unsupported Horizon mod index schema: ${String(index.schema)}`,
      )
    }
    this.modIndexCache = { at: Date.now(), index }
    await ensureDir(this.#cacheRoot()).catch(() => undefined)
    await writeJson(cachePath, this.modIndexCache).catch(() => undefined)
    return index
  }

  async getInstalledMods(instancePath: string): Promise<HorizonInstalledMod[]> {
    const modsDir = join(instancePath, 'horizon-mods')
    const txtPath = join(instancePath, 'horizon-mods.txt')
    const metaPath = join(instancePath, INSTALLED_MODS_META_FILE)

    const txtContent = (await pathExists(txtPath)) ? await readFile(txtPath, 'utf8') : ''
    const enabledMap = parseHorizonModsTxt(txtContent)

    let metaRecords: Record<string, InstalledModMetaRecord> = {}
    if (await pathExists(metaPath)) {
      try {
        metaRecords = (await readJson(metaPath)) as Record<string, InstalledModMetaRecord>
      } catch {
        metaRecords = {}
      }
    }

    if (!(await pathExists(modsDir))) return []
    const entries = await readdir(modsDir, { withFileTypes: true })
    const result: HorizonInstalledMod[] = []

    for (const entry of entries) {
      const fullPath = join(modsDir, entry.name)
      if (!entry.isFile() && !entry.isDirectory()) continue
      if (entry.isFile() && !entry.name.endsWith('.hmod')) continue

      let parsed: { id: string; name: string; version: string; kind: HorizonInstalledMod['kind'] } | undefined
      const metaByFile = Object.values(metaRecords).find((m) => m.fileName === entry.name)
      if (metaByFile) {
        parsed = {
          id: metaByFile.id,
          name: metaByFile.name,
          version: metaByFile.version,
          kind: metaByFile.kind,
        }
      } else if (entry.isDirectory() && (await pathExists(join(fullPath, 'horizon-mod.toml')))) {
        const toml = await readFile(join(fullPath, 'horizon-mod.toml'), 'utf8').catch(() => '')
        parsed = parseHorizonModManifestToml(toml)
      } else if (entry.isFile() && entry.name.endsWith('.hmod')) {
        try {
          const zip = await open(fullPath)
          try {
            const zipEntries = await readAllEntries(zip)
            const manifestEntry = zipEntries.find((e) => e.fileName === 'horizon-mod.toml')
            if (manifestEntry) {
              const stream = await openEntryReadStream(zip, manifestEntry)
              const chunks: Buffer[] = []
              for await (const chunk of stream) chunks.push(Buffer.from(chunk))
              parsed = parseHorizonModManifestToml(Buffer.concat(chunks).toString('utf8'))
            }
          } finally {
            zip.close()
          }
        } catch {
          // Non-fatal fallback to filename
        }
      }

      const id = parsed?.id || entry.name.replace(/\.hmod$/i, '')
      result.push({
        id,
        fileName: entry.name,
        filePath: fullPath,
        enabled: enabledMap[id] ?? false,
        name: parsed?.name || id,
        version: parsed?.version,
        kind: parsed?.kind ?? 'unknown',
        sha256: metaByFile?.sha256,
        source: metaByFile?.source,
      })
    }

    result.sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id))
    return result
  }

  async installMod(
    instancePath: string,
    project: HorizonRegistryProject,
    version: HorizonRegistryVersion,
  ): Promise<HorizonInstalledMod> {
    const index = await this.getModIndex().catch(() => undefined)
    const validationError = validateModRegistryFile(project, version, index)
    if (validationError) {
      const type = validationError.startsWith('Revoked') ? 'horizonModRevoked' : 'horizonModInstallFailed'
      throw new HorizonException({ type }, validationError)
    }

    const subdir = getHorizonContentSubdir(project.kind)
    const targetDir = join(instancePath, subdir)
    await ensureDir(targetDir)

    const isModFile = project.kind === 'mod' || project.kind === 'native-mod'
    const fileName = isModFile
      ? `${sanitizeHorizonSegment(project.id)}.hmod`
      : sanitizeHorizonSegment(version.file.name)
    const targetPath = join(targetDir, fileName)
    const tempPath = `${targetPath}.part-${Date.now()}`

    const task = this.tasks.create<InstallHorizonModTask>({
      type: 'installHorizonMod',
      key: `install-horizon-mod-${project.id}-${version.version}`,
      modId: project.id,
    })

    try {
      const downloadOptions = await this.app.registry.get(kDownloadOptions)
      const tracker = getTracker(task)
      await download({
        url: version.file.url,
        destination: tempPath,
        signal: task.controller.signal,
        tracker: onDownloadSingle(tracker as Tracker<any>, 'download', {}),
        ...downloadOptions,
      })

      const actualHash = await hashFile(tempPath, 'sha256')
      if (actualHash !== version.file.sha256.toLowerCase()) {
        throw new Error(
          `SHA-256 mismatch for ${project.id}: expected ${version.file.sha256}, got ${actualHash}`,
        )
      }

      await remove(targetPath).catch(() => undefined)
      await rename(tempPath, targetPath)

      const kind: HorizonInstalledMod['kind'] =
        project.kind === 'native-mod' ? 'native' : 'content'

      if (isModFile) {
        // Inspect archive manifest to differentiate content vs wasm `.hmod`.
        let detectedKind: HorizonInstalledMod['kind'] = kind
        try {
          const zip = await open(targetPath)
          try {
            const entries = await readAllEntries(zip)
            const manifest = entries.find((e) => e.fileName === 'horizon-mod.toml')
            if (manifest) {
              const stream = await openEntryReadStream(zip, manifest)
              const chunks: Buffer[] = []
              for await (const chunk of stream) chunks.push(Buffer.from(chunk))
              const parsed = parseHorizonModManifestToml(Buffer.concat(chunks).toString('utf8'))
              if (parsed) detectedKind = parsed.kind
            }
          } finally {
            zip.close()
          }
        } catch {
          // Ignore manifest inspection failure after SHA-256 verification
        }

        await this.setModEnabled(instancePath, project.id, true)
        const metaPath = join(instancePath, INSTALLED_MODS_META_FILE)
        const meta: Record<string, InstalledModMetaRecord> = (await pathExists(metaPath))
          ? await readJson(metaPath).catch(() => ({}))
          : {}
        meta[project.id] = {
          id: project.id,
          name: project.name,
          version: version.version,
          fileName,
          kind: detectedKind,
          sha256: actualHash,
          source: project.source,
        }
        await writeJson(metaPath, meta, { spaces: 2 })
        task.complete()
        this.emit('horizon-mods-changed', { instancePath })
        return {
          id: project.id,
          fileName,
          filePath: targetPath,
          enabled: true,
          version: version.version,
          name: project.name,
          kind: detectedKind,
          sha256: actualHash,
          source: project.source,
        }
      }

      task.complete()
      this.emit('horizon-mods-changed', { instancePath })
      return {
        id: project.id,
        fileName,
        filePath: targetPath,
        enabled: true,
        version: version.version,
        name: project.name,
        kind: 'content',
        sha256: actualHash,
        source: project.source,
      }
    } catch (err) {
      await remove(tempPath).catch(() => undefined)
      task.fail(err)
      if (err instanceof HorizonException) throw err
      throw new HorizonException({ type: 'horizonModInstallFailed' }, (err as Error).message, { cause: err })
    }
  }

  async setModEnabled(instancePath: string, modId: string, enabled: boolean): Promise<void> {
    const txtPath = join(instancePath, 'horizon-mods.txt')
    const current = (await pathExists(txtPath)) ? await readFile(txtPath, 'utf8') : ''
    const next = setHorizonModEnabledInTxt(current, modId, enabled)
    await ensureDir(instancePath)
    await writeFile(txtPath, next, 'utf8')
    this.emit('horizon-mods-changed', { instancePath })
  }

  async uninstallMod(instancePath: string, modId: string): Promise<void> {
    const installed = await this.getInstalledMods(instancePath)
    const target = installed.find((m) => m.id === modId)
    if (target) {
      await remove(target.filePath).catch(() => undefined)
    } else {
      await remove(join(instancePath, 'horizon-mods', `${sanitizeHorizonSegment(modId)}.hmod`)).catch(() => undefined)
    }

    const txtPath = join(instancePath, 'horizon-mods.txt')
    if (await pathExists(txtPath)) {
      const current = await readFile(txtPath, 'utf8')
      await writeFile(txtPath, removeHorizonModFromTxt(current, modId), 'utf8')
    }

    const metaPath = join(instancePath, INSTALLED_MODS_META_FILE)
    if (await pathExists(metaPath)) {
      const meta = (await readJson(metaPath).catch(() => ({}))) as Record<string, InstalledModMetaRecord>
      delete meta[modId]
      await writeJson(metaPath, meta, { spaces: 2 })
    }

    this.emit('horizon-mods-changed', { instancePath })
  }
}
