<template>
  <div data-testid="android-home-page" class="px-4 pt-3 pb-24 flex flex-col gap-4">
    <!-- Hero Instance & 3D Jett Stage Card -->
    <section
      data-testid="android-home-hero-card"
      class="w-full rounded-xl bg-[#171C20] border border-[#3E4850] overflow-hidden flex flex-col shadow-lg"
    >
      <!-- 3D Character Viewport (Locked to Jett Animation + Minecraft Scenic Backdrop) -->
      <div class="android-home-stage relative w-full h-[272px] bg-[#090F13] flex items-center justify-center overflow-hidden">
        <!-- Scenic Minecraft Frost Backdrop (Static WebP for smooth 60fps mobile performance) -->
        <img
          :src="androidHomeBg"
          alt=""
          aria-hidden="true"
          class="absolute inset-0 w-full h-full object-cover object-center pointer-events-none select-none z-0 opacity-90"
        >
        <div
          class="absolute inset-0 z-0 pointer-events-none"
          style="background: radial-gradient(circle at 50% 42%, rgba(9, 15, 19, 0.14) 0%, rgba(9, 15, 19, 0.62) 100%)"
        />

        <!-- Top Subtle Badges -->
        <div class="absolute top-3 inset-x-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
          <span class="px-2.5 py-1 rounded-full bg-[#244D65]/90 border border-[#29B6F6]/30 text-[#C6E7FF] text-[11px] font-semibold inline-flex items-center gap-1">
            <span class="material-symbols-outlined text-[14px] text-[#81CFFF]" aria-hidden="true">air</span>
            <span>Jett Stage</span>
          </span>
          <button
            type="button"
            data-testid="android-home-instance-settings-chip"
            class="pointer-events-auto w-8 h-8 rounded-full bg-[#171C20]/90 border border-[#3E4850] text-[#BDC8D1] inline-flex items-center justify-center active:bg-[#252B2F]"
            aria-label="Instance Settings"
            @click="router.push('/setting')"
          >
            <span class="material-symbols-outlined text-[17px]" aria-hidden="true">tune</span>
          </button>
        </div>

        <HomeCharacterStage class="z-10" />

        <!-- Bottom Scrim Matching Stitch Gradient -->
        <div
          class="absolute inset-x-0 bottom-0 h-20 z-10 pointer-events-none"
          style="background: linear-gradient(to top, #171c20 0%, rgba(23, 28, 32, 0.72) 55%, transparent 100%)"
        />
      </div>

      <!-- Instance Details & Primary Launch + Version Controls -->
      <div class="px-4 pb-4 -mt-6 relative z-20 flex flex-col gap-3">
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

        <div
          v-if="launchErrorText"
          class="px-3 py-2 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/40 text-[12px] text-[#FCA5A5] flex items-center justify-between gap-2"
        >
          <span class="line-clamp-2">{{ launchErrorText }}</span>
          <button
            type="button"
            class="text-[#FCA5A5] text-[11px] font-bold flex-shrink-0"
            @click="dismissLaunchError"
          >
            Dismiss
          </button>
        </div>

        <!-- Primary Launch Pill + Version Selector + Add New Version (+) -->
        <div class="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            data-testid="android-launch-btn"
            :disabled="launchLoading"
            class="flex-1 min-w-0 h-12 px-4 rounded-full bg-[#29B6F6] text-[#002436] font-bold text-[15px] inline-flex items-center justify-center gap-1.5 shadow-md active:opacity-90 disabled:opacity-60 transition-opacity"
            @click="onLaunchClick"
          >
            <span class="material-symbols-outlined text-[20px] material-symbols-outlined-fill" aria-hidden="true">
              {{ launchLoading ? 'hourglass_top' : (launchIcon || 'play_arrow') }}
            </span>
            <span class="truncate">{{ launchLoading ? 'Launching...' : launchButtonLabel }}</span>
          </button>

          <!-- Created Versions Selector beside Launch -->
          <button
            type="button"
            data-testid="android-home-version-btn"
            class="h-12 max-w-[144px] px-3 rounded-xl bg-[#252B2F] border border-[#3E4850] text-[#DEE3E8] inline-flex items-center gap-1.5 flex-shrink-0 active:bg-[#30353A]"
            aria-label="Select Version"
            @click="showVersionSheet = true"
          >
            <span class="material-symbols-outlined text-[18px] text-[#81CFFF] flex-shrink-0" aria-hidden="true">deployed_code</span>
            <span class="text-[12px] font-mono font-bold truncate">{{ runtime.minecraft || '1.21.4' }}</span>
            <span class="material-symbols-outlined text-[16px] text-[#BDC8D1] flex-shrink-0" aria-hidden="true">expand_more</span>
          </button>

          <!-- Download / Create New Version (+) -->
          <button
            type="button"
            data-testid="android-home-add-version-btn"
            class="w-12 h-12 rounded-xl bg-[#244D65] border border-[#29B6F6]/45 text-[#C6E7FF] inline-flex items-center justify-center flex-shrink-0 active:bg-[#29B6F6] active:text-[#002436]"
            aria-label="Create New Version"
            @click="openCreateNewVersion"
          >
            <span class="material-symbols-outlined text-[22px]" aria-hidden="true">add</span>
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

    <!-- Versions & Created Profiles Sheet -->
    <v-dialog v-model="showVersionSheet" width="100%" max-width="420" content-class="elevation-0 px-3">
      <div
        data-testid="android-version-sheet"
        class="rounded-2xl bg-[#171C20] border border-[#3E4850] overflow-hidden flex flex-col max-h-[82vh] text-[#DEE3E8] shadow-2xl"
      >
        <div class="px-4 py-3.5 bg-[#090F13] border-b border-[#3E4850] flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span class="material-symbols-outlined text-[20px] text-[#29B6F6]">deployed_code</span>
            <h3 class="text-[16px] font-bold truncate">Versions &amp; Games</h3>
          </div>
          <button
            type="button"
            class="w-8 h-8 rounded-full bg-[#252B2F] inline-flex items-center justify-center text-[#BDC8D1]"
            @click="showVersionSheet = false"
          >
            <span class="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div class="p-4 flex-1 overflow-y-auto stitch-no-scrollbar flex flex-col gap-3">
          <div class="text-[11px] font-bold uppercase tracking-wider text-[#87929B]">
            Created Versions ({{ instances.length }})
          </div>

          <div class="flex flex-col gap-2">
            <button
              v-for="inst in instances"
              :key="inst.path"
              type="button"
              :data-testid="`android-version-item-${inst.runtime.minecraft}`"
              class="w-full rounded-xl p-3 border text-left flex items-center justify-between gap-2.5 transition-colors"
              :class="inst.path === selectedInstance
                ? 'bg-[#244D65]/60 border-[#29B6F6] text-[#DEE3E8]'
                : 'bg-[#252B2F] border-[#3E4850] text-[#BDC8D1]'"
              @click="selectInstance(inst.path)"
            >
              <div class="min-w-0 flex flex-col gap-0.5">
                <div class="font-semibold text-[14px] text-[#DEE3E8] truncate">
                  {{ inst.name || `Minecraft ${inst.runtime.minecraft}` }}
                </div>
                <div class="text-[12px] font-mono text-[#81CFFF] truncate">
                  {{ formatRuntime(inst.runtime) }}
                </div>
              </div>
              <span
                v-if="inst.path === selectedInstance"
                class="material-symbols-outlined text-[20px] text-[#29B6F6] flex-shrink-0"
              >
                check_circle
              </span>
            </button>
          </div>

          <template v-if="extraLocalVersions.length > 0">
            <div class="text-[11px] font-bold uppercase tracking-wider text-[#87929B] pt-1">
              Downloaded Versions
            </div>
            <div class="flex flex-col gap-2">
              <button
                v-for="ver in extraLocalVersions"
                :key="ver.id"
                type="button"
                class="w-full rounded-xl p-3 border border-[#3E4850] bg-[#252B2F] text-left flex items-center justify-between gap-2.5"
                @click="applyLocalVersionToCurrent(ver)"
              >
                <div class="min-w-0">
                  <div class="font-mono font-semibold text-[13px] text-[#DEE3E8] truncate">{{ ver.id }}</div>
                  <div class="text-[11px] text-[#87929B]">MC {{ ver.minecraft }}</div>
                </div>
                <span class="px-2.5 py-1 rounded-full bg-[#244D65] text-[#C6E7FF] text-[11px] font-bold flex-shrink-0">
                  Use
                </span>
              </button>
            </div>
          </template>

          <!-- Plus (+) Action at the Very Bottom of the Version List -->
          <button
            type="button"
            data-testid="android-version-list-add-btn"
            class="w-full rounded-xl p-3.5 border border-dashed border-[#29B6F6]/70 bg-[#244D65]/35 text-[#81CFFF] flex items-center justify-center gap-2.5 active:bg-[#244D65]/65 mt-1"
            @click="openCreateNewVersion"
          >
            <span class="material-symbols-outlined text-[22px] text-[#29B6F6]">add_circle</span>
            <div class="text-left">
              <div class="text-[13px] font-bold text-[#DEE3E8]">Create / Download New Version</div>
              <div class="text-[11px] text-[#BDC8D1]">Install Vanilla, Fabric, Forge, or NeoForge</div>
            </div>
          </button>
        </div>
      </div>
    </v-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useRouter } from 'vue-router'
import androidHomeBg from '@/assets/android-home-mc-bg.webp'
import HomeCharacterStage from '@/views/HomeCharacterStage.vue'
import { useService } from '@/composables'
import { useDialog } from '@/composables/dialog'
import {
  formatAndroidRuntime,
  getAndroidLoaderLabel,
  getAndroidLoaderShortName,
  requestAndroidLoginPrompt,
} from '@/composables/androidShellState'
import { kInstance } from '@/composables/instance'
import { kInstances } from '@/composables/instances'
import { kInstanceLaunch } from '@/composables/instanceLaunch'
import { kJavaContext } from '@/composables/java'
import { AddInstanceDialogKey } from '@/composables/instanceTemplates'
import { useLaunchButton } from '@/composables/launchButton'
import { kUserContext } from '@/composables/user'
import { kLocalVersions } from '@/composables/versionLocal'
import { getErrorMessage } from '@/util/error'
import { injection } from '@/util/inject'
import type { RuntimeVersions } from '@xmcl/instance'
import { InstanceServiceKey, LaunchServiceKey, type VersionHeader } from '@xmcl/runtime-api'

const router = useRouter()
const { instance, name, runtime, path } = injection(kInstance)
const { instances, selectedInstance } = injection(kInstances)
const { versions: localVersions } = injection(kLocalVersions)
const { userProfile, gameProfile, users } = injection(kUserContext)
const { show: showCreateInstanceDialog } = useDialog(AddInstanceDialogKey)
const { editInstance } = useService(InstanceServiceKey)
const launchService = useService(LaunchServiceKey)
const { error: contextLaunchError, launching: activeLaunching, launchingStatus, launch: launchMinecraft } = injection(kInstanceLaunch)
const { all: javas } = injection(kJavaContext)
const { text: rawLaunchText, icon: launchIcon } = useLaunchButton()

const showVersionSheet = ref(false)
const localLaunchPending = ref(false)
const nativeProgressMsg = ref('')
const nativeErrorMsg = ref('')

const onNativeProgress = (payload: any) => {
  if (payload?.message) {
    nativeProgressMsg.value = String(payload.message)
    nativeErrorMsg.value = ''
  }
}
const onNativeError = (payload: any) => {
  localLaunchPending.value = false
  nativeProgressMsg.value = ''
  nativeErrorMsg.value = String(payload?.message || 'Failed to launch Minecraft.')
}
const onMinecraftExit = () => {
  localLaunchPending.value = false
  nativeProgressMsg.value = ''
}
launchService.on('launch-progress' as any, onNativeProgress)
launchService.on('launch-error' as any, onNativeError)
launchService.on('minecraft-exit' as any, onMinecraftExit)
onBeforeUnmount(() => {
  launchService.removeListener('launch-progress' as any, onNativeProgress)
  launchService.removeListener('launch-error' as any, onNativeError)
  launchService.removeListener('minecraft-exit' as any, onMinecraftExit)
})

const launchLoading = computed(() => localLaunchPending.value || activeLaunching.value)

const extraLocalVersions = computed(() => {
  const instanceVersionIds = new Set(
    instances.value.map((i) => {
      const r = i.runtime
      if (r.fabricLoader) return `${r.minecraft}-fabric-${r.fabricLoader}`
      if (r.neoForged) return `${r.minecraft}-neoforge-${r.neoForged}`
      if (r.forge) return `${r.minecraft}-forge-${r.forge}`
      if (r.quiltLoader) return `${r.minecraft}-quilt-${r.quiltLoader}`
      return r.minecraft
    }),
  )
  return localVersions.value.filter((v) => !instanceVersionIds.has(v.id))
})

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
  if (nativeProgressMsg.value) return nativeProgressMsg.value
  if (launchingStatus.value) return `Preparing Minecraft (${launchingStatus.value})...`
  if (launchLoading.value) {
    return 'Preparing Minecraft & Amethyst runtime...'
  }
  return ''
})

const launchErrorText = computed(() => {
  if (nativeErrorMsg.value) return nativeErrorMsg.value
  if (contextLaunchError.value) return getErrorMessage(contextLaunchError.value)
  return ''
})

function dismissLaunchError() {
  nativeErrorMsg.value = ''
  contextLaunchError.value = undefined
}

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
    void requestAndroidLoginPrompt()
  } else {
    void router.push('/me')
  }
}

function getSelectedVersionId(): string {
  const rt = runtime.value
  const mc = rt.minecraft || '1.21.4'
  if (rt.neoForged) return `${mc}-neoforge-${rt.neoForged}`
  if (rt.forge) return `${mc}-forge-${rt.forge}`
  if (rt.fabricLoader) return `${mc}-fabric-${rt.fabricLoader}`
  if (rt.quiltLoader) return `${mc}-quilt-${rt.quiltLoader}`
  return instance.value?.version || mc
}

async function onLaunchClick() {
  if (localLaunchPending.value || activeLaunching.value) return
  if (users.value.length === 0) {
    const signedIn = await requestAndroidLoginPrompt()
    if (!signedIn || users.value.length === 0) return
  }
  dismissLaunchError()
  const targetVersion = getSelectedVersionId()
  nativeProgressMsg.value = `Preparing Minecraft ${targetVersion}...`
  localLaunchPending.value = true
  let handedOffToNative = false
  try {
    const preferredJava = instance.value?.java
      || javas.value[0]?.path
      || '/data/user/0/com.floorfrost.launcher/files/runtimes/jre-21/bin/java'
    const res = await launchMinecraft('client', {
      version: targetVersion,
      java: preferredJava,
    })
    handedOffToNative = Boolean(res?.pid)
    if (!handedOffToNative) {
      nativeProgressMsg.value = ''
      nativeErrorMsg.value = 'Launch could not be started for this version.'
    }
  } catch (err) {
    nativeProgressMsg.value = ''
    nativeErrorMsg.value = getErrorMessage(err) || 'Unable to start Minecraft.'
  } finally {
    if (!handedOffToNative || nativeErrorMsg.value) {
      localLaunchPending.value = false
    }
  }
}

function selectInstance(targetPath: string) {
  selectedInstance.value = targetPath
  showVersionSheet.value = false
}

async function applyLocalVersionToCurrent(ver: VersionHeader) {
  if (!path.value) return
  await editInstance({
    instancePath: path.value,
    version: ver.id,
    runtime: {
      minecraft: ver.minecraft,
      fabricLoader: ver.fabric || '',
      forge: ver.forge || '',
      neoForged: ver.neoForged || '',
      quiltLoader: ver.quilt || '',
      optifine: ver.optifine || '',
      labyMod: ver.labyMod || '',
    },
  })
  showVersionSheet.value = false
}

function openCreateNewVersion() {
  showVersionSheet.value = false
  showCreateInstanceDialog()
}
</script>
