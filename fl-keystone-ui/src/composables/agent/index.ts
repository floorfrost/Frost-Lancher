import { AGENT_MODEL_CONTEXT_WINDOW, AgentServiceKey, LaunchServiceKey, type AgentMessage, type AgentRunEvent } from '@xmcl/runtime-api'
import type { InjectionKey, Ref } from 'vue'
import { computed, onUnmounted, ref, shallowRef, watch } from 'vue'
import type { AgentContextUsage, LocalAgentSession } from './local'
import { useAgentChatStatus } from '../agentChat'
import { enqueueAgentPassiveEvent } from './passiveEvents'
import { captureAgentRuntimeDeps } from './runtimeDeps'
import { useAgentSettings } from './settings'

export type * from './local'
export type * from './ui'
export type * from './cssAgent'

export interface AgentSession {
  readonly available: Readonly<Ref<boolean>>
  readonly running: Ref<boolean>
  readonly runError: Ref<string>
  readonly messages: Ref<AgentMessage[]>
  readonly events: Ref<AgentRunEvent[]>
  readonly contextUsage: Readonly<Ref<AgentContextUsage>>
  loadConversationForCurrentInstance(): Promise<void>
  replaceMessages(messages: AgentMessage[]): Promise<void>
  send(userInput: string): Promise<void>
  reset(): Promise<void>
  abort(): void
}

let disposeAgentLaunchListeners: (() => void) | undefined

if (import.meta.hot) {
  import.meta.hot.dispose(() => disposeAgentLaunchListeners?.())
}

export function useAgent(): AgentSession {
  const deps = captureAgentRuntimeDeps()
  const { locale } = deps.i18n
  const { router } = deps
  const { allInstances, selectedInstance } = deps.instances
  const { userProfile } = deps.user
  const service = deps.serviceFactory.getService(AgentServiceKey)
  const launchService = deps.serviceFactory.getService(LaunchServiceKey)
  const settings = useAgentSettings()

  const running = ref(false)
  const runError = ref('')
  const messages = shallowRef<AgentMessage[]>([])
  const events = shallowRef<AgentRunEvent[]>([])
  const contextUsage = ref<AgentContextUsage>({ usedTokens: 0, contextWindow: AGENT_MODEL_CONTEXT_WINDOW })
  const available = computed(() => settings.configured.value)

  let localSession: LocalAgentSession | undefined
  let localPromise: Promise<LocalAgentSession> | undefined

  function ensureLocal(): Promise<LocalAgentSession> {
    if (!localPromise) {
      localPromise = (async () => {
        const [
          { useLocalAgent },
          { useAgentToolFactory },
          { migrateLegacyLauncherConversations },
          { drainAgentPassiveEvents },
        ] = await Promise.all([
          import('./local'),
          import('./tools'),
          import('./migration'),
          import('./passiveEvents'),
        ])
        const tools = useAgentToolFactory(deps)
        const migrationReady = migrateLegacyLauncherConversations(service)
        const local = useLocalAgent({
          agentId: 'launcher',
          service,
          settings,
          externalState: {
            running,
            runError,
            messages,
            events,
            contextUsage,
          },
          skipLifecycleHooks: true,
          getScope: () => selectedInstance.value,
          getLocale: () => locale.value,
          getUserId: () => userProfile.value?.id || undefined,
          getPassiveContext: context => ({
            userId: context.userId,
            page: router.currentRoute.value.fullPath,
          }),
          drainPassiveEvents: context => drainAgentPassiveEvents(context.scope),
          createTools: tools.createLauncherTools,
          getSessionContext: context => {
            const instance = allInstances.value.find(value => value.path === context.scope)
            return {
              instancePath: context.scope,
              instanceName: instance?.name ?? '(unknown)',
              runtime: instance?.runtime ?? {},
              userId: context.userId,
              page: router.currentRoute.value.fullPath,
            }
          },
        })
        localSession = local
        await migrationReady
        if (selectedInstance.value) {
          await local.load(selectedInstance.value)
        }
        return local
      })().catch((cause) => {
        localPromise = undefined
        throw cause
      })
    }
    return localPromise
  }

  const onGameStart = (event: Parameters<Parameters<typeof launchService.on<'minecraft-start'>>[1]>[0]) => {
    enqueueAgentPassiveEvent(event.gameDirectory, {
      type: 'game-start',
      pid: event.pid,
      launchId: event.launchId,
      launchPath: `launches/${event.launchId}`,
      side: event.side ?? 'client',
      version: event.version,
      minecraft: event.minecraft,
    })
  }
  const onGameExit = (event: Parameters<Parameters<typeof launchService.on<'minecraft-exit'>>[1]>[0]) => {
    enqueueAgentPassiveEvent(event.gameDirectory, {
      type: 'game-exit',
      pid: event.pid,
      launchId: event.launchId,
      launchPath: `launches/${event.launchId}`,
      side: event.side ?? 'client',
      code: event.code,
      signal: event.signal,
      duration: event.duration,
      crashed: !!(event.crashReport || event.crashReportLocation),
    })
  }
  disposeAgentLaunchListeners?.()
  const disposeLaunchListeners = () => {
    launchService.removeListener('minecraft-start', onGameStart)
    launchService.removeListener('minecraft-exit', onGameExit)
  }
  disposeAgentLaunchListeners = disposeLaunchListeners
  launchService.on('minecraft-start', onGameStart)
  launchService.on('minecraft-exit', onGameExit)
  onUnmounted(() => {
    disposeLaunchListeners()
    if (disposeAgentLaunchListeners === disposeLaunchListeners) disposeAgentLaunchListeners = undefined
    localSession?.abort()
  })

  watch(selectedInstance, (scope) => {
    if (scope && localPromise) {
      void ensureLocal().then((local) => local.load(scope))
    }
  })

  return {
    available,
    running,
    runError,
    messages,
    events,
    contextUsage,
    loadConversationForCurrentInstance: async () => {
      const firstInit = !localPromise
      const local = await ensureLocal()
      if (!firstInit && selectedInstance.value) {
        await local.load(selectedInstance.value)
      }
    },
    replaceMessages: async (nextMessages: AgentMessage[]) => {
      const local = await ensureLocal()
      await local.replaceMessages(nextMessages)
    },
    send: async (userInput: string) => {
      const local = await ensureLocal()
      await local.send(userInput)
    },
    reset: async () => {
      const local = await ensureLocal()
      await local.reset()
    },
    abort: () => {
      localSession?.abort()
    },
  }
}

export const kAgent: InjectionKey<AgentSession> = Symbol('Agent')

export function installAgentDevLauncher(session: AgentSession, enabled: Ref<boolean>) {
  const chatStatus = useAgentChatStatus()
  const surface = {
    send: (input: string) => session.send(input).catch((error) => console.error('[agent]', error)),
    reset: () => session.reset(),
    abort: () => session.abort(),
    show: () => { chatStatus.shown.value = true },
    hide: () => { chatStatus.shown.value = false },
    get running() { return session.running.value },
    get runError() { return session.runError.value },
    get messages() { return session.messages.value },
    get events() { return session.events.value },
    setMessages: (messages: AgentMessage[]) => session.replaceMessages(messages),
  }
  // Only expose the debug surface while developer mode is on; the whole agent
  // feature is developer-mode gated, so it is never present on a default install.
  watch(enabled, (on) => {
    if (on) (window as any).__xmcl_agent = surface
    else delete (window as any).__xmcl_agent
  }, { immediate: true })
  watch(session.available, available => {
    console.info(available ? '[agent] ready' : '[agent] disabled (API key missing)')
  }, { immediate: true })
}
