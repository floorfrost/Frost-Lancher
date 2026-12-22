import type { Instance } from '@xmcl/instance'
import { computed, inject, ref, type InjectionKey, type Ref } from 'vue'

export type HomeDrawerView = 'hero' | 'versions' | 'workspace'

export interface OneClientLayoutState {
  homeDrawerView: Ref<HomeDrawerView>
  controlCenterOpen: Ref<boolean>
  openHero: () => void
  openVersions: () => void
  openWorkspace: () => void
  toggleWorkspace: () => void
}

export const kOneClientLayout: InjectionKey<OneClientLayoutState> = Symbol('OneClientLayout')

export function createOneClientLayoutState(): OneClientLayoutState {
  const homeDrawerView = ref<HomeDrawerView>('hero')
  const controlCenterOpen = ref(false)

  return {
    homeDrawerView,
    controlCenterOpen,
    openHero: () => {
      homeDrawerView.value = 'hero'
    },
    openVersions: () => {
      homeDrawerView.value = 'versions'
    },
    openWorkspace: () => {
      homeDrawerView.value = 'workspace'
    },
    toggleWorkspace: () => {
      homeDrawerView.value = homeDrawerView.value === 'workspace' ? 'hero' : 'workspace'
    },
  }
}

export function useOneClientLayout(): OneClientLayoutState {
  const injected = inject(kOneClientLayout, null)
  if (injected) return injected
  return createOneClientLayoutState()
}

/**
 * Sorts instances by most recently played or accessed, putting the selected
 * instance first only if timestamps tie.
 */
export function sortInstancesForHome(instances: readonly Instance[]): Instance[] {
  return [...instances].sort((a, b) => {
    const aTime = Math.max(a.lastPlayedDate || 0, a.lastAccessDate || 0)
    const bTime = Math.max(b.lastPlayedDate || 0, b.lastAccessDate || 0)
    if (bTime !== aTime) return bTime - aTime
    return (a.name || '').localeCompare(b.name || '')
  })
}

/**
 * Computes how many recents cards fit cleanly alongside the 96px "Other versions" tile.
 */
export function computeRecentCardSlots(rowWidthPx: number): number {
  const MORE_TILE_WIDTH_PX = 96
  const MIN_CARD_WIDTH_PX = 215
  const CARD_GAP_PX = 20
  if (!Number.isFinite(rowWidthPx) || rowWidthPx <= MORE_TILE_WIDTH_PX) {
    return 1
  }
  const available = rowWidthPx - MORE_TILE_WIDTH_PX
  return Math.max(1, Math.min(5, Math.floor(available / (MIN_CARD_WIDTH_PX + CARD_GAP_PX))))
}

/**
 * Formats a compact Minecraft + loader subtitle for Hero and Instance headers.
 */
export function formatInstanceSubtitle(instance: Instance): string {
  const rt = instance.runtime
  const parts: string[] = []
  if (instance.edition === 'bedrock') {
    parts.push('Bedrock Edition')
  } else if (rt.horizon) {
    parts.push(`Horizon ${rt.horizon}`)
  } else if (instance.server?.host) {
    parts.push(`${instance.server.host}${instance.server.port ? `:${instance.server.port}` : ''}`)
  }

  if (rt.minecraft) {
    parts.push(`Minecraft ${rt.minecraft}`)
  }

  const loaders: string[] = []
  if (rt.fabricLoader) loaders.push(`Fabric ${rt.fabricLoader}`)
  if (rt.forge) loaders.push(`Forge ${rt.forge}`)
  if (rt.neoForged) loaders.push(`NeoForge ${rt.neoForged}`)
  if (rt.quiltLoader) loaders.push(`Quilt ${rt.quiltLoader}`)
  if (rt.labyMod) loaders.push(`LabyMod ${rt.labyMod}`)
  if (rt.optifine) loaders.push(`OptiFine ${rt.optifine}`)
  if (loaders.length > 0) {
    parts.push(loaders.join(' · '))
  }

  return parts.join(' · ') || 'Minecraft'
}
