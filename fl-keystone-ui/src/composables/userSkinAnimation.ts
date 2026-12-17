import { computed } from 'vue'
import { useLocalStorage } from '@vueuse/core'
import { IS_ANDROID } from './platformTarget'

export type SkinAnimationType = 'jett' | 'gojo' | 'slayer' | 'frost' | 'ender'

export interface SkinAnimationOption {
  id: SkinAnimationType
  name: string
  shortName: string
  subtitle: string
  icon: string
  description: string
  accentHex: string
}

export const SKIN_ANIMATION_OPTIONS: SkinAnimationOption[] = [
  {
    id: 'gojo',
    name: 'Gojo floating animation',
    shortName: 'Gojo',
    subtitle: 'Gojo • Limitless Float',
    icon: 'wb_sunny',
    description: 'Divine sunlight & celestial levitation',
    accentHex: '#facc15',
  },
  {
    id: 'frost',
    name: 'Frost Sovereign stance',
    shortName: 'Frost Sovereign',
    subtitle: 'Frost Sovereign • Glacial Crown',
    icon: 'ac_unit',
    description: 'Orbiting 3D ice crystals & glacial levitation',
    accentHex: '#38bdf8',
  },
  {
    id: 'slayer',
    name: 'Demon Slayer flame breathing',
    shortName: 'Demon Slayer',
    subtitle: 'Demon Slayer • Hinokami Blade',
    icon: 'local_fire_department',
    description: 'Blazing Nichirin sword & Hinokami Kagura rage aura',
    accentHex: '#ff5722',
  },
  {
    id: 'ender',
    name: 'Ender Void stance',
    shortName: 'Ender Void',
    subtitle: 'Ender Void • Astral Rift',
    icon: 'auto_awesome',
    description: 'Zero-gravity End crystals & twin portal rings',
    accentHex: '#c084fc',
  },
  {
    id: 'jett',
    name: 'Jett floating animation',
    shortName: 'Jett',
    subtitle: 'Jett • Tailwind Glide',
    icon: 'air',
    description: 'Updraft wind & aerodynamic float',
    accentHex: '#7dd3fc',
  },
]

const JETT_OPTION = SKIN_ANIMATION_OPTIONS.find((opt) => opt.id === 'jett')!

export function useSkinAnimation() {
  if (IS_ANDROID) {
    const lockedAnimation = computed<SkinAnimationType>({
      get: (): SkinAnimationType => 'jett',
      set: () => {},
    })
    const activeAnimationOption = computed(() => JETT_OPTION)
    return {
      selectedAnimation: lockedAnimation,
      activeAnimationOption,
      setAnimation: (_type: SkinAnimationType) => {},
      options: [JETT_OPTION],
    }
  }

  const selectedAnimation = useLocalStorage<SkinAnimationType>('characterStageAnimation', 'slayer')

  const activeAnimationOption = computed(() =>
    SKIN_ANIMATION_OPTIONS.find((opt) => opt.id === selectedAnimation.value) ||
    SKIN_ANIMATION_OPTIONS.find((opt) => opt.id === 'slayer') ||
    SKIN_ANIMATION_OPTIONS[0],
  )

  function setAnimation(type: SkinAnimationType) {
    selectedAnimation.value = type
  }

  return {
    selectedAnimation,
    activeAnimationOption,
    setAnimation,
    options: SKIN_ANIMATION_OPTIONS,
  }
}
