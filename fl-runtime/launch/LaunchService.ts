import { recoverRestore } from '~/infra/recoverRestore'
import { getRestoreGate } from '~/infra/restoreGate'
import { MinecraftFolder, type LaunchOption as ResolvedLaunchOptions, type ResolvedVersion, type ServerOptions, type ResolvedServerVersion, createMinecraftProcessWatcher, generateArguments, generateArgumentsServer, launch, launchServer } from '@xmcl/core'
import { AUTHORITY_DEV, AUTHORITY_MICROSOFT, type CreateLaunchShortcutOptions, type FrostLaunchPartnerServersPayload, type GameProcess, type LaunchService as ILaunchService, LaunchException, type LaunchOptions, LaunchServiceKey } from '@xmcl/runtime-api'
import { offline } from '@xmcl/user'
import { ChildProcess, spawn } from 'child_process'
import createDesktopShortcut, { type ShortcutOptions } from 'create-desktop-shortcuts'
import vbTextContent from 'create-desktop-shortcuts/src/windows.vbs'
import { randomUUID } from 'crypto'
import { EventEmitter } from 'events'
import { constants, existsSync } from 'fs'
import { access, readdir, readJson, stat, writeFile } from 'fs-extra'
import { EOL } from 'os'
import { basename, dirname, join } from 'path'
import { Readable } from 'stream'
import { finished } from 'stream/promises'
import { setTimeout } from 'timers/promises'
import { Inject, LauncherAppKey, type PathResolver, kGameDataPath } from '~/app'
import { type EncodingWorker, kEncodingWorker } from '~/encoding'
import { AbstractService, ExposeServiceKey } from '~/service'
import { type UserTokenStorage, kUserTokenStorage } from '~/user'
import { kYggdrasilSeriveRegistry } from '~/user/YggdrasilSeriveRegistry'
import { setFrostCapeOverride, setFrostDefaultElytraJar } from '~/yggdrasilServer/frostCapeOverrides'
import { getFrostYggdrasilMetadata } from '~/yggdrasilServer/pluginYggdrasilHandler'
import { IS_DEV } from '~/constant'
import { normalizeCommandLine } from './utils/cmd'
import { isSystemError } from '@xmcl/utils'
import { VersionService } from './VersionService'
import { LauncherApp } from '../app/LauncherApp'
import { UTF8 } from '../util/encoding'
import type { LaunchMiddleware } from './LaunchMiddleware'
import { ensureDir } from '@xmcl/installer/utils'
import { LaunchHistoryStore } from './LaunchHistoryStore'
import { resolveClientLaunchJvmConfig } from './jvmTuning'
import {
  appendBoundedErrorLines,
  createBoundedLaunchOutputBuffer,
  shouldBroadcastProcessLogs,
  shouldIncludeAuthlibDebugFlag,
} from './launchLogging'
import { runWithInternalSpan } from '../infra/telemetry_context'

type TrackedGameProcess = GameProcess & {
  process: ChildProcess
  launchId: string
  gameLogAmbiguous: boolean
}

@ExposeServiceKey(LaunchServiceKey)
export class LaunchService extends AbstractService implements ILaunchService {
  private processes: Record<number, TrackedGameProcess> = {}
  private launchHistory: LaunchHistoryStore

  private middlewares: LaunchMiddleware[] = []

  constructor(@Inject(LauncherAppKey) app: LauncherApp,
    @Inject(kGameDataPath) private getPath: PathResolver,
    @Inject(kUserTokenStorage) private userTokenStorage: UserTokenStorage,
    @Inject(kEncodingWorker) private encoder: EncodingWorker,
    @Inject(VersionService) private versionService: VersionService,
  ) {
    super(app)
    this.launchHistory = new LaunchHistoryStore(this.getAppDataPath('launch-history'))
    getRestoreGate(app).guardMethods(this, ['launch'])
  }

  registerMiddleware(plugin: LaunchMiddleware) {
    this.middlewares.push(plugin)
  }

  getProcesses(): number[] {
    return (Object.keys(this.processes).map(v => Number(v)))
  }

  async #isValidAndExeucatable(javaPath: string) {
    return await access(javaPath, constants.X_OK).then(() => true).catch(() => false)
  }

  /**
   * Execute pre-launch command
   * @param command The command to execute
   * @param cwd The working directory
   * @param operationId The operation id
   */
  async #execPreCommand(command: string, cwd: string): Promise<void> {
    if (!command.trim()) return;

    this.log(`Executing pre-launch command: ${command}`);
    try {
      const process = spawn(command, {
        shell: true,
        cwd,
        stdio: 'pipe',
      });

      return await new Promise<void>((resolve, reject) => {
        const stdoutChunks: Buffer[] = [];
        const stderrChunks: Buffer[] = [];

        process.stdout?.on('data', (data) => {
          stdoutChunks.push(Buffer.from(data));
          this.log(`[Pre-Launch CMD] ${data.toString('utf-8').trim()}`);
        });

        process.stderr?.on('data', (data) => {
          stderrChunks.push(Buffer.from(data));
          this.warn(`[Pre-Launch CMD Error] ${data.toString('utf-8').trim()}`);
        });

        process.on('error', (err) => {
          this.warn(`Pre-launch command failed: ${err.message}`);
          reject(new LaunchException({ type: 'launchPreExecuteCommandFailed', command, error: err.message }, 'Failed to execute pre-command'));
        });

        process.on('exit', (code) => {
          if (code === 0) {
            this.log('Pre-launch command executed successfully');
            resolve();
          } else {
            const stderr = Buffer.concat(stderrChunks).toString('utf-8');
            const error = `Pre-launch command exited with code ${code}. Error: ${stderr}`;
            reject(new LaunchException({ type: 'launchPreExecuteCommandFailed', command, error }, 'Pre-launch command failed'));
          }
        });
      });
    } catch (e) {
      this.warn(`Failed to spawn pre-launch command: ${e}`);
      throw new LaunchException({ type: 'launchPreExecuteCommandFailed', command, error: (e as Error).message }, 'Failed to execute pre-command');
    }
  }

  async generateServerOptions(options: LaunchOptions, version: ResolvedServerVersion) {
    let javaPath = options.java

    if (javaPath.endsWith('java.exe')) {
      // use javaw.exe if javaw exists and has permission to execute
      const javawPath = javaPath.substring(0, javaPath.length - 4) + 'w.exe'
      if (await this.#isValidAndExeucatable(javawPath)) {
        javaPath = javawPath
      }
    } else if (javaPath.endsWith('java')) {
      const javawPath = javaPath + 'w'
      if (await this.#isValidAndExeucatable(javawPath)) {
        javaPath = javawPath
      }
    }

    const yggdrasilAgent = options.yggdrasilAgent

    const minecraftFolder = new MinecraftFolder(options.gameDirectory)

    const minMemory: number | undefined = options.minMemory
    const maxMemory: number | undefined = options.maxMemory
    const jvmArgs = [...version.arguments.jvm]
    if (options.vmOptions) {
      jvmArgs.push(...options.vmOptions)
    }
    const mcArgs = [...version.arguments.game]
    if (options.mcOptions) {
      mcArgs.push(...options.mcOptions)
    }

    const mc = MinecraftFolder.from(options.gameDirectory)
    const classPath = [
      ...version.libraries.filter((lib) => !lib.isNative).map((lib) => mc.getLibraryByPath(lib.download.path)),
      mc.getVersionJar(version.minecraftVersion, 'server'),
    ]
    const prepend = normalizeCommandLine(options.prependCommand)

    /**
     * Build launch condition
     */
    const launchOptions: ServerOptions & { version: ResolvedServerVersion } = {
      version,
      javaPath,
      minMemory,
      maxMemory,

      mainClass: version.mainClass,
      serverExectuableJarPath: version.jar ? mc.getLibraryByPath(version.jar) : undefined,
      classPath,

      extraExecOption: {
        shell: prepend && prepend.length > 0,
        detached: true,
        cwd: minecraftFolder.getPath('server'),
        env: { ...process.env, ...options.env },
      },

      extraJVMArgs: jvmArgs,
      extraMCArgs: mcArgs,
      prependCommand: prepend,

      nogui: options.nogui,
    }

    return launchOptions
  }

  async #generateOptions(options: LaunchOptions, version: ResolvedVersion, accessToken?: string) {
    const user = options.user
    const demo = !user.id && !user.selectedProfile && !user.username
    const gameProfile = user.profiles[user.selectedProfile] ?? offline('Steve').selectedProfile
    setFrostCapeOverride(user.selectedProfile, gameProfile?.name, options.frostCustomCapeUrl)
    const resourceFolder = new MinecraftFolder(this.getPath())
    const clientJarId = version.minecraftVersion || version.id
    setFrostDefaultElytraJar(clientJarId ? resourceFolder.getVersionJar(clientJarId) : undefined)
    const javaPath = options.java
    const yggdrasilAgent = options.yggdrasilAgent

    const minecraftFolder = new MinecraftFolder(options.gameDirectory)

    const jvmConfig = resolveClientLaunchJvmConfig({
      minMemory: options.minMemory,
      maxMemory: options.maxMemory,
      vmOptions: options.vmOptions,
    })

    const launcherName = `FL (${this.app.version})`
    const frostEnv = await this.#prepareFrostAuthEnv(options.frostAuth, minecraftFolder.root)
    const partnerServersEnv = await this.#prepareFrostPartnerServersEnv(options.frostPartnerServers, minecraftFolder.root)
    const javawPath = join(dirname(javaPath), process.platform === 'win32' ? 'javaw.exe' : 'javaw')
    const validJavaPath = await this.#isValidAndExeucatable(javawPath) ? javawPath : javaPath
    const prepend = normalizeCommandLine(options.prependCommand)
    /**
     * Build launch condition
     */
    const launchOptions: ResolvedLaunchOptions & { version: ResolvedVersion } = {
      gameProfile,
      accessToken,
      properties: {},
      gamePath: minecraftFolder.root,
      resourcePath: this.getPath(),
      javaPath: validJavaPath,
      minMemory: jvmConfig.minMemory,
      maxMemory: jvmConfig.maxMemory,
      version,
      server: options.server
        ? {
          ip: options.server.host,
          port: options.server.port,
        }
        : undefined,
      extraExecOption: {
        shell: prepend && prepend.length > 0,
        detached: true,
        cwd: minecraftFolder.root,
        env: { ...process.env, ...options.env, ...frostEnv, ...partnerServersEnv },
      },
      extraJVMArgs: jvmConfig.extraJVMArgs,
      extraMCArgs: options.mcOptions?.filter(v => !!v),
      launcherBrand: options?.launcherBrand ?? launcherName,
      launcherName: options?.launcherName ?? launcherName,
      prependCommand: prepend,
      yggdrasilAgent,
      resolution: options.resolution,
      useHashAssetsIndex: true,
      platform: {
        arch: process.arch,
        name: this.app.platform.os,
        version: this.app.platform.osRelease,
      },
      demo,
      prechecks: [],
    }

    const getAddress = () => {
      const address = this.app.server.address()
      if (address) {
        if (typeof address === 'string') {
          return `http://localhost${address.substring(address.indexOf(':'))}/yggdrasil`
        }
        return `http://localhost:${address.port}/yggdrasil`
      }
      throw (new Error(`Unexpected state. The OfflineYggdrasilServer does not initialized? Listening: ${this.app.server.listening}`))
    }

    if (launchOptions.yggdrasilAgent) {
      const originalServer = launchOptions.yggdrasilAgent.server
      if (originalServer === AUTHORITY_DEV) {
        launchOptions.yggdrasilAgent.server = getAddress()
      } else if (originalServer === AUTHORITY_MICROSOFT) {
        launchOptions.yggdrasilAgent.server = `${getAddress()}/ms`
        const msPrefetched = Buffer.from(JSON.stringify(getFrostYggdrasilMetadata())).toString('base64')
        launchOptions.extraJVMArgs?.push(
          `-Dauthlibinjector.yggdrasil.prefetched=${msPrefetched}`,
          '-Dauthlibinjector.profileKey=disabled',
          '-Dauthlibinjector.mojangAntiFeatures=disabled',
          '-Dauthlibinjector.usernameCheck=disabled',
          '-Dauthlibinjector.noShowServerName=true',
        )
      }
      if (shouldIncludeAuthlibDebugFlag(IS_DEV, options.showLog)) {
        launchOptions.extraJVMArgs?.push(
          '-Dauthlibinjector.debug',
        )
      }

      const reg = await this.app.registry.get(kYggdrasilSeriveRegistry)
      const auth = reg.getYggdrasilServices().find(y => y.url === user.authority)
      if (auth?.authlibInjector) {
        const injectedBase64 = Buffer.from(JSON.stringify(auth.authlibInjector)).toString('base64')
        launchOptions.extraJVMArgs?.push(`-Dauthlibinjector.yggdrasil.prefetched=${injectedBase64}`)
      }
    }

    if (options.server) {
      launchOptions.server = {
        ip: options.server.host,
        port: options.server?.port,
      }
      launchOptions.quickPlayMultiplayer = `${options.server.host}${options.server.port ? `:${options.server.port}` : ''}`
    }

    if (options.world) {
      launchOptions.quickPlaySingleplayer = options.world
    }

    return launchOptions
  }

  async generateArguments(options: LaunchOptions) {
    try {
      if (options.side === 'client') {
        const user = options.user
        const javaPath = options.java

        let version: ResolvedVersion | undefined

        if (options.version) {
          this.log(`Override the version: ${options.version}`)
          try {
            version = await this.versionService.resolveLocalVersion(options.version)
          } catch (e) {
            this.warn(`Cannot use override version: ${options.version}`)
            this.warn(e)
          }
        }

        if (!version) {
          throw new LaunchException({
            type: 'launchNoVersionInstalled',
            options,
          })
        }

        if (!javaPath) {
          throw new LaunchException({ type: 'launchNoProperJava', javaPath: javaPath || '' }, 'Cannot launch without a valid java')
        }
        if (!(await this.#isValidAndExeucatable(javaPath))) {
          throw new LaunchException({ type: 'launchNoProperJava', javaPath }, 'Java executable is missing or not runnable')
        }

        const accessToken = user ? await this.userTokenStorage.get(user).catch(() => undefined) : undefined
        const _options = await this.#generateOptions(options, version, accessToken)
        const args = await generateArguments(_options)

        return args
      } else {
        const version = await this.versionService.resolveServerVersion(options.version)
        const launchOptions = await this.generateServerOptions(options, version)
        const args = generateArgumentsServer(launchOptions)
        return args
      }
    } catch (e) {
      if (e instanceof LaunchException) {
        throw e
      }
      if (e instanceof Error) {
        if (!e.stack) {
          e.stack = new Error().stack
        }
        if (e.name === 'Error') {
          Object.assign(e, {
            name: 'LaunchGeneralError',
          })
        }
      }
      throw e
    }
  }

  async #track<T>(
    operation: () => Promise<T>,
    phase: string,
    attributes?: Record<string, string>,
  ): Promise<T> {
    return runWithInternalSpan(`launch.${phase}`, operation, {
      'launch.phase': phase,
      ...attributes,
    })
  }

  /**
   * Launch the current selected instance. This will return a boolean promise indeicate whether launch is success.
   * @returns Does this launch request success?
   */
  async launch(options: LaunchOptions) {
    await recoverRestore(this.app)
    // E2E hook: when XMCL_E2E_NO_LAUNCH is set, never spawn a real Java
    // process. Emit synthetic minecraft-start / window-ready events so the
    // renderer reflects a "launched" state, then return a fake pid. The
    // process is also recorded in #processes so kill() works during tests.
    if (process.env.XMCL_E2E_NO_LAUNCH) {
      const fakePid = Math.floor(Math.random() * 100_000) + 100_000
      const operationId = options.operationId || randomUUID()
      const launchId = randomUUID()
      const startTime = Date.now()
      this.log(`[E2E] XMCL_E2E_NO_LAUNCH set; skipping real Java spawn (pid=${fakePid}).`)
      void this.launchHistory.begin(options.gameDirectory, {
        launchId,
        operationId,
        pid: fakePid,
        side: options.side ?? 'client',
        version: options.version,
        minecraft: 'e2e-stub',
        startedAt: startTime,
      })
      this.emit('minecraft-start', {
        pid: fakePid,
        launchId,
        operationId,
        minecraft: 'e2e-stub',
        ...options,
        startTime,
      })
      // Pretend the window came up after a short delay.
      setTimeout(500).then(() => {
        void this.launchHistory.markReady(options.gameDirectory, launchId, Date.now()).catch(e => this.warn(e))
        this.emit('minecraft-window-ready', { pid: fakePid, launchId, ...options })
      })
      return fakePid
    }
    try {
      const user = options.user
      const javaPath = options.java
      const side = options.side ?? 'client'

      let version: ResolvedVersion | ResolvedServerVersion | undefined
      const operationId = options.operationId || randomUUID()
      const launchId = randomUUID()

      try {
        if (side === 'client') {
          version = await this.#track(
            () => this.versionService.resolveLocalVersion(options.version),
            'resolve_version',
          )
        } else {
          version = await this.#track(
            () => this.versionService.resolveServerVersion(options.version),
            'resolve_version',
          )
        }
      } catch (e) {
        throw new LaunchException({
          type: 'launchNoVersionInstalled',
          options,
        })
      }

      this.log(`Will launch with ${version.id} version.`)

      if (!javaPath) {
        throw new LaunchException({ type: 'launchNoProperJava', javaPath: javaPath || '' }, 'Cannot launch without a valid java')
      }

      // Execute pre-launch command if specified
      if (options.preExecuteCommand) {
        this.log(`Executing pre-execute command: ${options.preExecuteCommand}`)
        await this.#track(
          () => this.#execPreCommand(options.preExecuteCommand!, options.gameDirectory),
          'pre_execute_command',
        )
      }

      let process: ChildProcess
      const context: Record<string, any> = {}
      let launchOptions: (ResolvedLaunchOptions | ServerOptions)
      if ('inheritances' in version) {
        const accessToken = user
          ? await this.#track(
              () => this.userTokenStorage.get(user).catch(() => undefined),
              'get_user_token',
            )
          : undefined
        const op = await this.#generateOptions(options, version, accessToken)
        launchOptions = op
        for (const plugin of this.middlewares) {
          try {
            await this.#track(
              () => plugin.onBeforeLaunch(options, { version, options: op, side: 'client' }, context),
              'middleware',
              { 'launch.middleware.name': plugin.name },
            )
          } catch (e) {
            this.warn('Fail to run plugin')
            this.error(e as any)
            if (e instanceof LaunchException) throw e
          }
        }

        if (op.server) {
          this.log('Launching a server')
        }

        this.log('Launching client with these option...')
        this.log(JSON.stringify(op, (k, v) => (k === 'accessToken' ? '***' : v), 2))
        try {
          process = await this.#track(() => launch(op), 'spawn_process')
        } catch (e) {
          if (isSystemError(e) && e.code === 'EPERM') {
            throw new LaunchException({ type: 'launchJavaNoPermission', javaPath: op.javaPath }, 'Fail to spawn process')
          }
          throw e
        }
      } else {
        launchOptions = await this.generateServerOptions(options, version)
        for (const plugin of this.middlewares) {
          try {
            await this.#track(
              () => plugin.onBeforeLaunch(options, { side: 'server', version, options: launchOptions }, context),
              'middleware',
              { 'launch.middleware.name': plugin.name },
            )
          } catch (e) {
            this.warn('Fail to run plugin', plugin)
            this.error(e as any)
            if (e instanceof LaunchException) throw e
          }
        }

        this.log('Launching server with these option...')
        this.log(JSON.stringify(launchOptions, (k, v) => (k === 'accessToken' ? '***' : v), 2))
        process = await this.#track(() => launchServer(launchOptions), 'spawn_process')
      }

      if (typeof process.pid !== 'number') {
        const err = await Promise.race([
          setTimeout(1000),
          new Promise<Error>((resolve) => {
            process.once('error', (e) => {
              if (isSystemError(e) && e.code === 'ENOENT' && e.syscall?.startsWith('spawn')) {
                resolve(new LaunchException({ type: 'launchInvalidJavaPath', javaPath }, javaPath + '; ' + e.path))
              } else {
                if (e.name === 'Error') {
                  Object.assign(e, {
                    name: 'LaunchSpawnProcessError',
                  })
                }
                resolve(e)
              }
            })
          }),
        ])
        if (err) {
          this.error(err)
          throw err
        }
        throw new LaunchException({ type: 'launchSpawnProcessFailed' })
      }
      const processData = {
        pid: process.pid,
        options,
        process,
        side,
        ready: false,
        launchId,
        gameLogAmbiguous: false,
      }
      this.processes[process.pid] = processData

      for (const tracked of Object.values(this.processes)) {
        if (tracked.pid !== process.pid && tracked.options.gameDirectory === options.gameDirectory) {
          tracked.gameLogAmbiguous = true
          processData.gameLogAmbiguous = true
        }
      }

      const watcher = createMinecraftProcessWatcher(process)
      const errorLogs = [] as string[]
      const stdLogs = [] as string[]
      const startTime = Date.now()
      const { append: appendLaunchOutput, build: buildLaunchOutput } = createBoundedLaunchOutputBuffer()
      const shouldBroadcastLogs = shouldBroadcastProcessLogs(side, options.showLog)
      const emitStreamEvent = (event: 'minecraft-stdout' | 'minecraft-stderr', payload: unknown) => {
        if (shouldBroadcastLogs) {
          this.emit(event, payload)
        } else {
          EventEmitter.prototype.emit.call(this, event, payload)
        }
      }
      await this.launchHistory.begin(options.gameDirectory, {
        launchId,
        operationId,
        pid: process.pid,
        side,
        version: version.id,
        minecraft: version.minecraftVersion,
        startedAt: startTime,
      }).catch(e => this.warn(e))
      this.emit('minecraft-start', {
        pid: process.pid,
        launchId,
        operationId,
        minecraft: version.minecraftVersion,
        ...options,
        startTime,
      })

      let encoding = undefined as string | undefined
      let encodingPromise: Promise<string> | undefined
      const resolveEncoding = (buf: Buffer): string | Promise<string> => {
        if (encoding) return encoding
        encodingPromise ??= this.encoder.guessEncodingByBuffer(buf)
          .then((guessed) => {
            encoding = guessed || UTF8
            return encoding
          })
          .catch(() => {
            encoding = UTF8
            return UTF8
          })
        return encodingPromise
      }
      const decodeChunk = async (buf: Buffer) => {
        const resolved = await resolveEncoding(buf)
        if (resolved === UTF8 || resolved === 'utf8' || resolved === 'utf8bom') {
          const text = buf.toString('utf8')
          return resolved === 'utf8bom' && text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
        }
        return this.encoder.decode(buf, resolved)
      }
      const processError = async (buf: Buffer) => {
        const result = await decodeChunk(buf)
        appendLaunchOutput('stderr', result)
        emitStreamEvent('minecraft-stderr', { pid: process.pid, stderr: result })
        appendBoundedErrorLines(errorLogs, result, EOL)
        this.warn(result)
      }
      const processLog = async (buf: any) => {
        const buffer = Buffer.isBuffer(buf) ? buf : Buffer.from(buf)
        const result = await decodeChunk(buffer)
        appendLaunchOutput('stdout', result)
        emitStreamEvent('minecraft-stdout', { pid: process.pid, stdout: result })
        if (!processData.ready) {
          stdLogs.push(...result.split(EOL))
        }
      }

      const activeLogTasks = new Set<Promise<void>>()
      const trackLogTask = (task: Promise<void>) => {
        const tracked = task.catch((e) => this.error(e)).finally(() => {
          activeLogTasks.delete(tracked)
        })
        activeLogTasks.add(tracked)
      }
      process.stderr?.on('data', (buf: any) => {
        trackLogTask(processError(buf))
      })
      process.stdout?.on('data', (s) => {
        trackLogTask(processLog(s))
      })

      watcher.on('error', (err) => {
        this.emit('error', err)
      }).on('minecraft-exit', ({ code, signal, crashReport, crashReportLocation }) => {
        const endTime = Date.now()
        const playTime = endTime - startTime

        if (crashReport && code === 0) {
          code = 1
        }

        this.log(`Minecraft exit: ${code}, signal: ${signal}`)
        if (crashReportLocation) {
          crashReportLocation = crashReportLocation.substring(0, crashReportLocation.lastIndexOf('.txt') + 4)
        }
        void Promise.all(activeLogTasks).catch((e) => { this.error(e) }).then(async () => {
          const errorLog = errorLogs.join('\n');
          const stdLog = stdLogs.join('\n')
          for (const plugin of this.middlewares) {
            try {
              plugin.onAfterLaunch?.({ code, signal, crashReport, crashReportLocation, errorLog }, options, { version, options: launchOptions, side } as any, context)
            } catch (e) {
              this.warn('Fail to run plugin')
              this.error(e as any)
            }
          }

          const logsDirectory = side === 'server'
            ? join(options.gameDirectory, 'server', 'logs')
            : join(options.gameDirectory, 'logs')
          const resolveLaunchLog = async (name: string) => {
            if (processData.gameLogAmbiguous) return undefined
            const path = join(logsDirectory, name)
            return stat(path).then(value => value.mtimeMs >= startTime && value.mtimeMs <= endTime + 2_000 ? path : undefined).catch(() => undefined)
          }
          const [gameLogPath, debugLogPath] = await Promise.all([
            resolveLaunchLog('latest.log'),
            resolveLaunchLog('debug.log'),
          ])
          await this.launchHistory.complete(options.gameDirectory, launchId, {
            endedAt: endTime,
            exitCode: code,
            signal,
            crashed: code !== 0 || !!crashReport || !!crashReportLocation,
            crashReportPath: crashReportLocation,
            crashReport,
            launcherOutput: buildLaunchOutput(),
            gameLogPath,
            debugLogPath,
            gameLogAmbiguous: processData.gameLogAmbiguous,
          }).catch(e => this.warn(e))

          this.emit('minecraft-exit', {
            pid: process.pid,
            launchId,
            ...options,
            code,
            operationId,
            signal,
            crashReport,
            duration: playTime,
            crashReportLocation: crashReportLocation ? crashReportLocation.replace('\r\n', '').trim() : '',
            errorLog,
            stdLog,
            elyByAuthlibReplaced: context.elyByAuthlibReplaced,
            elyByMinecraftVersion: context.elyByMinecraftVersion,
          })
        })
        delete this.processes[processData.pid]
      }).on('minecraft-window-ready', () => {
        processData.ready = true
        stdLogs.splice(0, stdLogs.length)
        void this.launchHistory.markReady(options.gameDirectory, launchId, Date.now()).catch(e => this.warn(e))
        this.emit('minecraft-window-ready', { pid: processData.pid, launchId, ...options })
      })
      process.unref()

      return process.pid
    } catch (e) {
      this.error(e as Error)
      if (e instanceof LaunchException) {
        throw e
      }
      if (e instanceof Error) {
        if (!e.stack) {
          e.stack = new Error().stack
        }
        if (e.name === 'Error') {
          Object.assign(e, {
            name: 'LaunchGeneralError',
          })
        }
      }
      throw e
    }
  }

  async kill(pid: number, force?: boolean) {
    const process = this.processes[pid]
    delete this.processes[pid]
    if (process) {
      if (process.side === 'client') {
        if (force) {
          this.#forceKill(process.process)
        } else {
          process.process.kill()
        }
      } else {
        if (process.ready && !force) {
          process.process.stdin?.write('/stop\n')
        } else if (force) {
          this.#forceKill(process.process)
        } else {
          process.process.kill()
        }
      }
    }
  }

  /**
   * Force-terminate a child process and (best-effort) its descendants.
   *
   * On Windows we use `taskkill /F /T /PID <pid>` so child processes spawned
   * by the JVM (e.g. native helpers) are also killed, since `process.kill()`
   * only terminates the immediate child. On Unix we send SIGKILL.
   * See gh #1395.
   */
  #forceKill(proc: ChildProcess) {
    if (typeof proc.pid !== 'number') return
    if (process.platform === 'win32') {
      try {
        const killer = spawn('taskkill', ['/pid', String(proc.pid), '/f', '/t'], {
          stdio: 'ignore',
          windowsHide: true,
        })
        killer.on('error', (e) => {
          this.warn(`Failed to spawn taskkill for pid ${proc.pid}: ${e.message}`)
          // Fall back to direct termination
          try { proc.kill('SIGKILL' as any) } catch (err) { this.warn(err as any) }
        })
      } catch (e) {
        this.warn(e as Error)
        try { proc.kill('SIGKILL' as any) } catch (err) { this.warn(err as any) }
      }
    } else {
      try {
        proc.kill('SIGKILL')
      } catch (e) {
        this.warn(e as Error)
      }
    }
  }

  async getGameProcess(pid: number): Promise<GameProcess | undefined> {
    const proc = this.processes[pid]
    if (!proc) return undefined
    return {
      pid: proc.pid,
      launchId: proc.launchId,
      side: proc.side,
      ready: proc.ready,
      options: proc.options,
    }
  }

  async getGameProcesses(): Promise<GameProcess[]> {
    return Object.values(this.processes).map(v => ({
      pid: v.pid,
      launchId: v.launchId,
      side: v.side,
      ready: v.ready,
      options: v.options,
    }))
  }

  isParked(instancePath: string): boolean {
    for (const p of Object.values(this.processes)) {
      if (p.options.gameDirectory === instancePath) {
        return true
      }
    }
    return false
  }

  async createLaunchShortcut(options: CreateLaunchShortcutOptions): Promise<void> {
    const iconUrl = options.icon

    const instanceIcoPath = process.platform === 'win32'
      ? join(options.instancePath, 'icon.ico')
      : join(options.instancePath, 'icon.png')
    if (iconUrl) {
      const { body } = await this.app.protocol.handle({ method: "GET", url: iconUrl, })
      let buffer: Buffer
      if (body) {
        if (body instanceof Buffer) {
          buffer = body
        } else if (body instanceof Readable) {
          const buffers = [] as Buffer[]
          body.on('data', (b) => {
            buffers.push(b)
          })
          await finished(body)
          buffer = Buffer.concat(buffers)
        } else {
          buffer = Buffer.from(body)
        }
        if (process.platform === 'win32') {
          const { createICO } = await import('png2icons')
          const result = createICO(buffer, 0, 0, true, true)
          if (result) {
            buffer = result
          }
        }
        await writeFile(instanceIcoPath, buffer)
      }
    }

    const shortcutOptions: ShortcutOptions = {}

    const launchArgs = IS_DEV
      ? `"${process.argv[1]}" launch "${options.userId}" "${options.instancePath}"`
      : `launch "${options.userId}" "${options.instancePath}"`

    if (process.platform === 'win32') {
      const c = vbTextContent
      const vbPath = join(this.app.appDataPath, 'vbscript.vbs')
      await writeFile(vbPath, c, { encoding: 'utf-8' })
      shortcutOptions.windows = {
        VBScriptPath: vbPath,
        filePath: process.execPath,
        outputPath: dirname(options.destination),
        name: basename(options.destination),
        icon: instanceIcoPath,
        arguments: launchArgs,
      }
      if (!existsSync(shortcutOptions.windows!.icon!)) {
        delete shortcutOptions.windows.icon
      }
    } else {
      const outputDir = dirname(options.destination)
      const absoluteOutputDir = require("path").resolve(outputDir)
      await ensureDir(absoluteOutputDir)
      shortcutOptions.linux = {
        filePath: process.execPath,
        outputPath: absoluteOutputDir,
        name: basename(options.destination),
        icon: instanceIcoPath,
        arguments: launchArgs,
      }
      if (!existsSync(shortcutOptions.linux!.icon!)) {
        delete shortcutOptions.linux.icon
      }
    }

    createDesktopShortcut(shortcutOptions)
  }

  async #prepareFrostAuthEnv(frostAuth: LaunchOptions['frostAuth'], gameDir: string): Promise<Record<string, string>> {
    if (!frostAuth?.uid || (!frostAuth.refreshToken && !frostAuth.idToken)) {
      return {}
    }
    const payload = JSON.stringify({
      uid: frostAuth.uid,
      email: frostAuth.email,
      displayName: frostAuth.displayName,
      idToken: frostAuth.idToken,
      refreshToken: frostAuth.refreshToken,
      expiresAtMs: frostAuth.expiresAtMs,
    }, null, 2)
    const targets = [
      join(this.app.appDataPath, 'frost_auth.json'),
      join(this.getPath(), 'frost_auth.json'),
      join(gameDir, 'Frost Launcher', 'frost_auth.json'),
    ]
    await Promise.all(targets.map(async (target) => {
      try {
        await ensureDir(dirname(target))
        await writeFile(target, payload, 'utf-8')
      } catch {
        // Non-fatal: env variables still carry credentials to the launched process
      }
    }))
    return {
      FROST_AUTH_UID: frostAuth.uid,
      FROST_AUTH_EMAIL: frostAuth.email,
      FROST_AUTH_NAME: frostAuth.displayName,
      FROST_AUTH_ID_TOKEN: frostAuth.idToken,
      FROST_AUTH_REFRESH_TOKEN: frostAuth.refreshToken,
      FROST_AUTH_EXPIRES_AT: String(frostAuth.expiresAtMs),
    }
  }

  async syncFrostPartnerServers(payload: FrostLaunchPartnerServersPayload): Promise<void> {
    const serialized = JSON.stringify({
      configured: Boolean(payload?.configured),
      updatedAt: typeof payload?.updatedAt === 'number' ? payload.updatedAt : Date.now(),
      servers: Array.isArray(payload?.servers) ? payload.servers : [],
    }, null, 2)

    const targets = new Set<string>([
      join(this.app.appDataPath, 'frost_partner_servers.json'),
      join(this.getPath(), 'frost_partner_servers.json'),
    ])

    for (const proc of Object.values(this.processes)) {
      if (proc.options.gameDirectory) {
        targets.add(join(proc.options.gameDirectory, 'Frost Launcher', 'frost_partner_servers.json'))
      }
    }

    const instancesDir = this.getPath('instances')
    try {
      if (existsSync(instancesDir)) {
        const entries = await readdir(instancesDir, { withFileTypes: true })
        for (const entry of entries) {
          if (entry.isDirectory()) {
            targets.add(join(instancesDir, entry.name, 'Frost Launcher', 'frost_partner_servers.json'))
          }
        }
      }
    } catch {
      // Non-fatal if instances directory cannot be enumerated
    }

    try {
      const instancesCfg = await readJson(join(this.app.appDataPath, 'instances.json')).catch(() => undefined)
      const list = Array.isArray(instancesCfg?.instances) ? instancesCfg.instances : []
      for (const instPath of list) {
        if (typeof instPath === 'string' && instPath.trim()) {
          targets.add(join(instPath, 'Frost Launcher', 'frost_partner_servers.json'))
        }
      }
    } catch {
      // Non-fatal if instances.json is unavailable
    }

    await Promise.all([...targets].map(async (target) => {
      try {
        await ensureDir(dirname(target))
        await writeFile(target, serialized, 'utf-8')
      } catch {
        // Non-fatal write failure for individual instance targets
      }
    }))
  }

  async #prepareFrostPartnerServersEnv(
    payload: LaunchOptions['frostPartnerServers'],
    gameDir: string,
  ): Promise<Record<string, string>> {
    let resolved = payload
    if (!resolved) {
      const cached = await readJson(join(this.app.appDataPath, 'frost_partner_servers.json')).catch(() => undefined)
      if (cached && typeof cached === 'object' && Array.isArray(cached.servers)) {
        resolved = cached as FrostLaunchPartnerServersPayload
      }
    }
    if (!resolved) return {}

    const serialized = JSON.stringify({
      configured: Boolean(resolved.configured),
      updatedAt: typeof resolved.updatedAt === 'number' ? resolved.updatedAt : Date.now(),
      servers: Array.isArray(resolved.servers) ? resolved.servers : [],
    }, null, 2)

    const instanceTarget = join(gameDir, 'Frost Launcher', 'frost_partner_servers.json')
    const targets = [
      join(this.app.appDataPath, 'frost_partner_servers.json'),
      join(this.getPath(), 'frost_partner_servers.json'),
      instanceTarget,
    ]
    await Promise.all(targets.map(async (target) => {
      try {
        await ensureDir(dirname(target))
        await writeFile(target, serialized, 'utf-8')
      } catch {
        // Non-fatal: env variables still carry partner servers to the launched process
      }
    }))

    return {
      FROST_PARTNER_SERVERS_JSON: JSON.stringify(resolved),
      FROST_PARTNER_SERVERS_FILE: instanceTarget,
    }
  }
}
