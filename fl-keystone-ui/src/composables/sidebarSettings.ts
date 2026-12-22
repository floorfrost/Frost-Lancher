import { InjectionKey, Ref, computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { injection } from '@/util/inject'
import { IS_ANDROID } from './platformTarget'

export type SidebarPosition = 'left' | 'right' | 'top' | 'bottom'
export type SidebarStyle = 'classic' | 'notch' | 'oneclient'
export type SidebarAlign = 'start' | 'center' | 'end'

export interface SidebarSettings {
  position: Ref<SidebarPosition>
  style: Ref<SidebarStyle>
  align: Ref<SidebarAlign>
  scale: Ref<number>
  autoHide: Ref<boolean>
  showOnlyPinned: Ref<boolean>
  pinnedInstances: Ref<string[]>
  perInstanceBackground: Ref<boolean>
}

export const kSidebarSettings: InjectionKey<SidebarSettings> = Symbol('SidebarSettings')

const ONECLIENT_DEFAULT_MIGRATION_KEY = 'frost_shell_oneclient_v1_migrated'

export function useSidebarSettings(): SidebarSettings {
  const defaultPosition: SidebarPosition = IS_ANDROID && typeof window !== 'undefined' && window.innerWidth < 768
    ? 'bottom'
    : 'left'
  const position = useLocalStorage<SidebarPosition>('sidebar_position', defaultPosition, { writeDefaults: false })
  if (typeof localStorage !== 'undefined' && !IS_ANDROID) {
    localStorage.setItem('sidebar_style', 'oneclient')
    localStorage.setItem(ONECLIENT_DEFAULT_MIGRATION_KEY, '1')
  }
  const style = computed<SidebarStyle>({
    get: (): SidebarStyle => 'oneclient',
    set: () => {
      if (typeof localStorage !== 'undefined' && !IS_ANDROID) {
        localStorage.setItem('sidebar_style', 'oneclient')
      }
    },
  })
  const align = useLocalStorage<SidebarAlign>('sidebar_align', 'center', { writeDefaults: false })
  const scale = useLocalStorage('sidebar_scale', 100, { writeDefaults: false })
  const autoHide = useLocalStorage('sidebar_autoHide', true, { writeDefaults: false })
  const showOnlyPinned = useLocalStorage('sidebar_showOnlyPinned', false, { writeDefaults: false })
  const pinnedInstances = useLocalStorage<string[]>('sidebar_pinnedInstances', [])
  const perInstanceBackground = useLocalStorage('frost_oneclient_per_instance_bg', true, { writeDefaults: false })

  return {
    position,
    style,
    align,
    scale,
    autoHide,
    showOnlyPinned,
    pinnedInstances,
    perInstanceBackground,
  }
}

export function useInjectSidebarSettings(): SidebarSettings {
  return injection(kSidebarSettings)
}
