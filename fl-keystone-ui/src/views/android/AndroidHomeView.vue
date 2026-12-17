<template>
  <div data-testid="android-home-page" class="px-4 pt-3 pb-24 flex flex-col gap-4">
    <!-- Hero Instance & 3D Jett Stage Card -->
    <section
      data-testid="android-home-hero-card"
      class="w-full rounded-xl bg-[#171C20] border border-[#3E4850] overflow-hidden flex flex-col shadow-lg"
    >
      <!-- 3D Character Viewport (Locked to Jett Animation) -->
      <div class="android-home-stage relative w-full aspect-[5/6] max-h-88 bg-[#090F13] flex items-center justify-center overflow-hidden">
        <!-- Top Subtle Badges -->
        <div class="absolute top-3 inset-x-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
          <span class="px-2.5 py-1 rounded-full bg-[#244D65]/90 border border-[#29B6F6]/30 text-[#C6E7FF] text-[11px] font-semibold inline-flex items-center gap-1">
            <span class="material-symbols-outlined text-[14px] text-[#81CFFF]" aria-hidden="true">air</span>
            <span>Jett Stage</span>
          </span>
          <button
            v-if="instances.length > 1"
            type="button"
            data-testid="android-home-switch-instance-btn"
            class="pointer-events-auto px-2.5 py-1 rounded-full bg-[#171C20]/90 border border-[#3E4850] text-[#DEE3E8] text-[11px] font-medium inline-flex items-center gap-1 active:bg-[#252B2F]"
            @click="showInstancePicker = true"
          >
            <span>Switch ({{ instances.length }})</span>
            <span class="material-symbols-outlined text-[14px]" aria-hidden="true">swap_horiz</span>
          </button>
        </div>

        <HomeCharacterStage class="z-10" />

        <!-- Bottom Scrim Matching Stitch Gradient -->
        <div
          class="absolute inset-x-0 bottom-0 h-28 z-10 pointer-events-none"
          style="background: linear-gradient(to top, #171c20 0%, rgba(23, 28, 32, 0.72) 55%, transparent 100%)"
        />
      </div>

      <!-- Instance Details & Primary Launch CTA -->
      <div class="px-4 pb-4 -mt-9 relative z-20 flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="px-2.5 py-0.5 rounded-full bg-[#244D65] text-[#C6E7FF] text-[11px] font-semibold">
              Active Instance
            </span>
            <span class="px-2 py-0.5 rounded-full bg-[#252B2F] border border-[#3E4850] text-[#81CFFF] text-[11px] font-mono">
              {{ loaderBadge }}
            </span>
          </div>
          <button
            type="button"
            data-testid="android-home-manage-account"
            class="text-[11px] font-medium text-[#81CFFF] inline-flex items-center gap-1"
            @click="handleAccountTap"
          >
            <span class="material-symbols-outlined text-[14px]" aria-hidden="true">person</span>
            <span>{{ activeUserLabel }}</span>
          </button>
        </div>

        <div class="flex items-center justify-between gap-2">
          <h2 class="text-[22px] font-bold tracking-tight text-[#DEE3E8] truncate">
            {{ instanceTitle }}
          </h2>
        </div>

        <div
          v-if="launchStatusText"
          class="px-3 py-2 rounded-lg bg-[#252B2F] border border-[#3E4850] text-[12px] text-[#81CFFF] flex items-center gap-2"
        >
          <span class="w-2 h-2 rounded-full bg-[#29B6F6] animate-pulse flex-shrink-0" />
          <span class="truncate">{{ launchStatusText }}</span>
        </div>

        <!-- Primary Launch Pill + Settings Square Button -->
        <div class="flex items-center gap-2.5 pt-0.5">
          <button
            type="button"
            data-testid="android-launch-btn"
            :disabled="launchLoading"
            class="flex-1 h-12 px-5 rounded-full bg-[#29B6F6] text-[#002436] font-bold text-[15px] inline-flex items-center justify-center gap-2 shadow-md active:opacity-90 disabled:opacity-60 transition-opacity"
            @click="onLaunchClick"
          >
            <span class="material-symbols-outlined text-[20px] material-symbols-outlined-fill" aria-hidden="true">
              {{ launchLoading ? 'hourglass_top' : (launchIcon || 'play_arrow') }}
            </span>
            <span>{{ launchLoading ? 'Launching...' : (launchButtonLabel) }}</span>
          </button>

          <button
            type="button"
            data-testid="android-instance-setting-btn"
            class="w-12 h-12 rounded-xl bg-[#252B2F] border border-[#3E4850] text-[#DEE3E8] inline-flex items-center justify-center flex-shrink-0 active:bg-[#30353A]"
            aria-label="Instance Settings"
            @click="router.push('/setting')"
          >
            <span class="material-symbols-outlined text-[21px]" aria-hidden="true">settings</span>
          </button>
        </div>
      </div>
    </section>

    <!-- Version Info Card (Matches Stitch) -->
    <section
      data-testid="android-home-version-card"
      class="w-full rounded-xl bg-[#171C20] border border-[#3E4850] p-4 flex flex-col gap-3"
    >
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span class="material-symbols-outlined text-[20px] text-[#81CFFF]" aria-hidden="true">info</span>
          <h3 class="text-[17px] font-semibold text-[#DEE3E8]">Version Info</h3>
        </div>
        <button
          type="button"
          class="text-[12px] text-[#81CFFF] font-medium inline-flex items-center gap-0.5"
          @click="router.push('/setting')"
        >
          <span>Configure</span>
          <span class="material-symbols-outlined text-[16px]" aria-hidden="true">chevron_right</span>
        </button>
      </div>

      <div class="flex flex-col gap-2">
        <div class="rounded-lg bg-[#252B2F] px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 text-[13px] text-[#BDC8D1]">
            <span class="material-symbols-outlined text-[18px] text-[#81CFFF]" aria-hidden="true">deployed_code</span>
            <span>Version</span>
          </div>
          <span class="text-[13px] font-mono font-semibold text-[#DEE3E8] truncate max-w-[190px]">
            {{ versionSummary }}
          </span>
        </div>

        <div class="rounded-lg bg-[#252B2F] px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 text-[13px] text-[#BDC8D1]">
            <span class="material-symbols-outlined text-[18px] text-[#81CFFF]" aria-hidden="true">schedule</span>
            <span>Playtime</span>
          </div>
          <span class="text-[13px] font-semibold text-[#DEE3E8] tabular-nums">
            {{ formattedPlaytime }}
          </span>
        </div>

        <div class="rounded-lg bg-[#252B2F] px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 text-[13px] text-[#BDC8D1]">
            <span class="material-symbols-outlined text-[18px] text-[#81CFFF]" aria-hidden="true">history</span>
            <span>Last Played</span>
          </div>
          <span class="text-[13px] font-semibold text-[#DEE3E8]">
            {{ formattedLastPlayed }}
          </span>
        </div>
      </div>
    </section>

    <!-- Instance Picker Sheet -->
    <v-dialog v-model="showInstancePicker" max-width="400">
      <div class="rounded-xl bg-[#171C20] border border-[#3E4850] p-4 flex flex-col gap-3 text-[#DEE3E8]">
        <div class="flex items-center justify-between">
          <h3 class="text-[16px] font-bold">Select Instance</h3>
          <button
            type="button"
            class="w-8 h-8 rounded-full bg-[#252B2F] inline-flex items-center justify-center text-[#BDC8D1]"
            @click="showInstancePicker = false"
          >
            <span class="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div class="flex flex-col gap-2 max-h-72 overflow-y-auto stitch-no-scrollbar">
          <button
            v-for="inst in instances"
            :key="inst.path"
            type="button"
            class="w-full rounded-lg p-3 border text-left flex items-center justify-between gap-2 transition-colors"
            :class="inst.path === selectedInstance
              ? 'bg-[#244D65]/60 border-[#29B6F6] text-[#DEE3E8]'
              : 'bg-[#252B2F] border-[#3E4850] text-[#BDC8D1]'"
            @click="selectInstance(inst.path)"
          >
            <div class="min-w-0">
              <div class="font-semibold text-[14px] text-[#DEE3E8] truncate">{{ inst.name || `Minecraft ${inst.runtime.minecraft}` }}</div>
              <div class="text-[12px] font-mono text-[#81CFFF] truncate">{{ formatRuntime(inst.runtime) }}</div>
            </div>
            <span v-if="inst.path === selectedInstance" class="material-symbols-outlined text-[20px] text-[#29B6F6]">check_circle</span>
          </button>
        </div>
      </div>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import HomeCharacterStage from '@/views/HomeCharacterStage.vue'
import {
  formatAndroidRuntime,
  getAndroidLoaderLabel,
  getAndroidLoaderShortName,
} from '@/composables/androidShellState'
import { kInstance } from '@/composables/instance'
import { kInstances } from '@/composables/instances'
import { useLaunchButton } from '@/composables/launchButton'
import { kUserContext } from '@/composables/user'
import { useUserMenuControl } from '@/composables/userMenu'
import { injection } from '@/util/inject'
import type { RuntimeVersions } from '@xmcl/instance'

const router = useRouter()
const { instance, name, runtime } = injection(kInstance)
const { instances, selectedInstance } = injection(kInstances)
const { userProfile, gameProfile, users } = injection(kUserContext)
const { show: showUserMenu } = useUserMenuControl()
const { onClick: triggerLaunch, loading: launchLoading, text: rawLaunchText, icon: launchIcon } = useLaunchButton()

const showInstancePicker = ref(false)

function formatRuntime(rt: RuntimeVersions): string {
  return formatAndroidRuntime(rt)
}

const instanceTitle = computed(() =>
  name.value || `Minecraft ${runtime.value.minecraft || '1.21.4'}`,
)

const loaderBadge = computed(() => getAndroidLoaderLabel(runtime.value))

const versionSummary = computed(() => `${runtime.value.minecraft || '1.21.4'} (${getAndroidLoaderShortName(runtime.value)})`)

const activeUserLabel = computed(() => {
  if (users.value.length === 0) return 'Add Account'
  return gameProfile.value?.name || userProfile.value?.username || 'Player'
})

const launchButtonLabel = computed(() => {
  const text = rawLaunchText.value?.trim()
  if (!text) return 'Launch'
  return text.length > 22 ? 'Launch' : text
})

const launchStatusText = computed(() => {
  if (launchLoading.value) {
    return 'Preparing Minecraft & Amethyst runtime...'
  }
  return ''
})

const formattedPlaytime = computed(() => {
  const ms = Number(instance.value?.playtime || 0)
  if (ms <= 0) return '0m'
  const totalMinutes = Math.floor(ms / 60000)
  if (totalMinutes < 60) return `${Math.max(1, totalMinutes)}m`
  const hours = totalMinutes / 60
  return `${hours.toFixed(1)} hrs`
})

const formattedLastPlayed = computed(() => {
  const ts = Number(instance.value?.lastPlayedDate || instance.value?.lastAccessDate || 0)
  if (!ts) return 'Never'
  const diffDays = Math.floor((Date.now() - ts) / (1000 * 60 * 60 * 24))
  if (diffDays <= 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 30) return `${diffDays}d ago`
  return new Date(ts).toLocaleDateString()
})

function handleAccountTap() {
  if (users.value.length === 0) {
    showUserMenu('login')
  } else {
    void router.push('/me')
  }
}

function onLaunchClick() {
  if (users.value.length === 0) {
    showUserMenu('login')
    return
  }
  void triggerLaunch()
}

function selectInstance(path: string) {
  selectedInstance.value = path
  showInstancePicker.value = false
}
</script>
