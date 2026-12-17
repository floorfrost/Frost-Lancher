import { injection } from '@/util/inject'
import { kEnvironment } from './environment'
import { IS_ANDROID } from './platformTarget'
import { kSettingsState } from './setting'

export function useWindowStyle() {
  const { state } = injection(kSettingsState)
  const env = injection(kEnvironment)
  const maximized = ref(false)
  windowController.on('maximize', (v) => {
    maximized.value = v
  })
  windowController.on('minimize', (v) => {
    maximized.value = v
  })
  const hideWindowControl = computed(() => IS_ANDROID || env.value?.os === 'osx' || (env.value?.os === 'linux' && state.value?.linuxTitlebar))
  const shouldShiftBackControl = computed(() => !IS_ANDROID && env.value?.os === 'osx')
  return {
    shouldShiftBackControl,
    hideWindowControl,
  }
}
