<template>
  <div
    ref="scrollElement"
    class="select-none"
    :class="{ 'flex-1 min-h-0 flex flex-col': isFocus || isOneClientHeroOrVersions }"
    v-context-menu="!isOneClientShell && isFocus ? getFocusBackgroundMenu : undefined"
  >
    <HomeCriticalError />
    <template v-if="isOneClientHeroOrVersions">
      <div class="relative flex-1 min-h-0 flex flex-col overflow-hidden">
        <Transition name="oc-stack" mode="out-in">
          <HomeOneClientHero v-if="homeDrawerView === 'hero'" key="oc-hero" />
          <HomeOneClientVersions v-else key="oc-versions" />
        </Transition>
      </div>
    </template>
    <div v-else class="relative flex-1 min-h-0 flex flex-col">
      <transition name="frost-mode-morph">
        <div v-if="isOneClientWorkspace || !isFocus" key="dashboard" class="mx-3 relative">

        <Transition name="slide-y-reverse-transition">
          <div v-if="!isBedrock && !isOneClientWorkspace" class="flex items-center justify-center gap-1 sticky top-40 z-3">
            <v-divider class="divider mx-0" />
            <v-btn
              class="z-4"
              icon
              variant="text"
              :aria-label="t('setting.layout.focus')"
              @click="isFocus = true"
            >
              <v-icon aria-hidden="true"> keyboard_arrow_down </v-icon>
            </v-btn>
            <v-divider class="divider mx-0" />
          </div>
        </Transition>
        <HomeBedrock v-if="isBedrock" />
        <template v-else>
          <HomeHorizon v-if="isHorizon" />
          <HomeGrid />
          <HomeUpstreamCurseforge
            v-if="!isHorizon && instance.upstream && instance.upstream.type === 'curseforge-modpack'"
            :id="instance.upstream.modId"
          />
          <HomeUpstreamModrinth
            v-else-if="!isHorizon && instance.upstream && instance.upstream.type === 'modrinth-modpack'"
            :id="instance.upstream.projectId"
          />
          <HomeUpstreamFeedTheBeast
            v-else-if="!isHorizon && instance.upstream && instance.upstream.type === 'ftb-modpack'"
            :id="instance.upstream.id"
          />
        </template>
      </div>
      <div v-else key="focus" class="flex-1 min-h-0 w-full relative overflow-hidden">
        <HomeFocusFooter class="absolute bottom-0 left-0 pb-[26px] z-20 pointer-events-none" />
      </div>
    </transition>
    </div>
  </div>
</template>
<script lang="ts" setup>
import { useDialog } from '@/composables/dialog'
import { useGlobalDrop } from '@/composables/dropHandler'
import { kInstance } from '@/composables/instance'
import { kInstanceLaunch } from '@/composables/instanceLaunch'
import { useGamepadAction } from '@/composables/gamepad'
import { kUpstream } from '@/composables/instanceUpdate'
import { kCompact } from '@/composables/scrollTop'
import { useTutorial } from '@/composables/tutorial'
import { useInFocusMode } from '@/composables/uiLayout'
import { useHomeFocusCards } from '@/composables/homeCards'
import { vContextMenu } from '@/directives/contextMenu'
import { injection } from '@/util/inject'
import { isBedrockInstance, isHorizonInstance } from '@xmcl/instance'
import type { DriveStep } from 'driver.js'
import HomeCriticalError from './HomeCriticalError.vue'
import HomeFocusFooter from './HomeFocusFooterV2.vue'
import HomeBedrock from './HomeBedrock.vue'
import HomeHorizon from './HomeHorizon.vue'
import HomeGrid from './HomeGrid.vue'
import HomeOneClientHero from './HomeOneClientHero.vue'
import HomeOneClientVersions from './HomeOneClientVersions.vue'
import HomeUpstreamCurseforge from './HomeUpstreamCurseforge.vue'
import HomeUpstreamFeedTheBeast from './HomeUpstreamFeedTheBeast.vue'
import HomeUpstreamModrinth from './HomeUpstreamModrinth.vue'
import { useOneClientLayout } from '@/composables/oneClientLayout'
import { IS_ANDROID } from '@/composables/platformTarget'


const isOneClientShell = computed(() => !IS_ANDROID)
const { homeDrawerView } = useOneClientLayout()
const isOneClientHeroOrVersions = computed(() => isOneClientShell.value && homeDrawerView.value !== 'workspace')
const isOneClientWorkspace = computed(() => isOneClientShell.value && homeDrawerView.value === 'workspace')

const isFocus = useInFocusMode()
const { getBackgroundMenu: getFocusBackgroundMenu } = useHomeFocusCards()
const { instance } = injection(kInstance)
const isBedrock = computed(() => isBedrockInstance(instance.value))
const isHorizon = computed(() => isHorizonInstance(instance.value))

watch(isBedrock, (bedrock) => {
  if (bedrock) {
    isFocus.value = false
  }
}, { immediate: true })
provide(
  kUpstream,
  computed(() => ({
    upstream: instance.value.upstream,
    minecraft: instance.value.runtime.minecraft,
  })),
)

const compact = injection(kCompact)
onMounted(() => {
  compact.value = false
})

const { show } = useDialog('HomeDropModpackDialog')

useGlobalDrop({
  onDrop: async (e) => {
    const files = e.files
    const file = files?.[0]
    if (file) {
      const ext = file.name.split('.').pop()
      const filePath = windowController.getPathForFile(file)
      if ((ext === 'zip' || ext === 'mrpack') && filePath) {
        show(filePath)
        return
      }
    }
  },
})

const scrollElement = ref(null as HTMLElement | null)
provide('scrollElement', scrollElement)

const { t } = useI18n()

import { useLaunchButton } from '@/composables/launchButton'

// Gamepad face-button actions scoped to the home page (auto-unregister on leave).
const router = useRouter()
const { text: launchText, onClick: onLaunchClick } = useLaunchButton()
useGamepadAction('X', {
  label: () => launchText.value,
  handler: () => onLaunchClick(),
})
useGamepadAction('Y', {
  label: () => t('gamepad.guide.instanceSettings'),
  handler: () => router.push('/base-setting'),
})

useTutorial(
  computed(() => {
    const steps: DriveStep[] = [
      {
        element: '#my-stuff-button',
        popover: { title: t('userAccount.add'), description: t('tutorial.userAccountDescription') },
      },
      {
        element: '#create-instance-button',
        popover: { title: t('instances.add'), description: t('tutorial.instanceAddDescription') },
      },
      {
        element: '#launch-button',
        popover: { title: t('launch.launch'), description: t('tutorial.launchDescription') },
      },
    ]
    return steps
  }),
)
</script>
