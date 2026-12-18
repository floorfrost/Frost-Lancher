import { ref } from 'vue'
import type { RuntimeVersions } from '@xmcl/instance'

export type AndroidModsMode = 'installed' | 'market'
export type AndroidMarketKind = 'mod' | 'modpack' | 'resourcepack' | 'shader'

const modsMode = ref<AndroidModsMode>('installed')
const marketKind = ref<AndroidMarketKind>('mod')
const addServerNonce = ref(0)
const refreshUpdatesNonce = ref(0)
const loginPromptOpen = ref(false)
let pendingLoginWaiters: Array<(signedIn: boolean) => void> = []

export function requestAndroidLoginPrompt(): Promise<boolean> {
  loginPromptOpen.value = true
  return new Promise<boolean>((resolve) => {
    pendingLoginWaiters.push(resolve)
  })
}

export function resolveAndroidLoginPrompt(signedIn: boolean): void {
  loginPromptOpen.value = false
  const waiters = pendingLoginWaiters
  pendingLoginWaiters = []
  for (const resolve of waiters) {
    resolve(signedIn)
  }
}

export function getAndroidLoaderLabel(rt: Partial<RuntimeVersions>): string {
  if (rt.fabricLoader) return `Fabric ${rt.fabricLoader}`
  if (rt.neoForged) return `NeoForge ${rt.neoForged}`
  if (rt.forge) return `Forge ${rt.forge}`
  if (rt.quiltLoader) return `Quilt ${rt.quiltLoader}`
  return 'Vanilla'
}

export function getAndroidLoaderShortName(rt: Partial<RuntimeVersions>): string {
  if (rt.fabricLoader) return 'Fabric'
  if (rt.neoForged) return 'NeoForge'
  if (rt.forge) return 'Forge'
  if (rt.quiltLoader) return 'Quilt'
  return 'Vanilla'
}

export function formatAndroidRuntime(rt: Partial<RuntimeVersions>): string {
  const mc = rt.minecraft || '1.21.4'
  return `${mc} · ${getAndroidLoaderLabel(rt)}`
}

export function useAndroidShellState() {
  return {
    modsMode,
    marketKind,
    addServerNonce,
    refreshUpdatesNonce,
    loginPromptOpen,
    requestAndroidLoginPrompt,
    resolveAndroidLoginPrompt,
    triggerAddServer: () => {
      addServerNonce.value++
    },
    triggerRefreshUpdates: () => {
      refreshUpdatesNonce.value++
    },
    openModsMarket: (kind: AndroidMarketKind = 'mod') => {
      marketKind.value = kind
      modsMode.value = 'market'
    },
  }
}
