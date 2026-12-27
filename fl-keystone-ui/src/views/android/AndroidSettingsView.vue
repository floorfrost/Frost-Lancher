<template>
  <div data-testid="android-settings-page" class="px-4 pt-3 pb-24 flex flex-col gap-3.5">
    <!-- Active Instance Config -->
    <section class="rounded-xl bg-[#171C20] border border-[#3E4850] p-4 flex flex-col gap-3">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span class="material-symbols-outlined text-[20px] text-[#29B6F6]">deployed_code</span>
          <h2 class="text-[16px] font-bold text-[#DEE3E8]">Instance Configuration</h2>
        </div>
        <span class="text-[11px] font-mono text-[#81CFFF]">{{ runtime.minecraft || '1.21.4' }}</span>
      </div>

      <label class="flex flex-col gap-1.5 text-[12px] text-[#BDC8D1]">
        <span>Instance Name</span>
        <div class="flex gap-2">
          <input
            v-model="draftName"
            type="text"
            class="flex-1 h-10 rounded-lg bg-[#252B2F] border border-[#3E4850] px-3 text-[13px] text-[#DEE3E8] focus:outline-none focus:border-[#29B6F6]"
          >
          <button
            type="button"
            class="h-10 px-4 rounded-lg bg-[#29B6F6] text-[#002436] text-[12px] font-bold"
            @click="saveName"
          >
            Save
          </button>
        </div>
      </label>

      <!-- Modloader quick selector -->
      <div class="flex flex-col gap-1.5">
        <span class="text-[12px] text-[#BDC8D1]">Minecraft &amp; Modloader</span>
        <div class="rounded-lg bg-[#252B2F] border border-[#3E4850] p-3 flex items-center justify-between gap-2">
          <div class="flex flex-col gap-0.5 min-w-0">
            <span class="text-[13px] font-semibold text-[#DEE3E8] truncate">{{ versionSummary }}</span>
            <span class="text-[11px] text-[#87929B]">Java Edition via Amethyst Runtime</span>
          </div>
          <button
            type="button"
            class="h-8 px-3 rounded-full bg-[#244D65] text-[#C6E7FF] text-[11px] font-bold flex-shrink-0"
            @click="router.push('/mods')"
          >
            Manage Mods
          </button>
        </div>
      </div>
    </section>

    <!-- Memory Allocation Card -->
    <section class="rounded-xl bg-[#171C20] border border-[#3E4850] p-4 flex flex-col gap-3">
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <span class="material-symbols-outlined text-[20px] text-[#81CFFF]">memory</span>
          <h2 class="text-[16px] font-bold text-[#DEE3E8]">Memory (RAM)</h2>
        </div>
        <span class="px-2.5 py-0.5 rounded-full bg-[#244D65] text-[#C6E7FF] text-[12px] font-mono font-bold">
          {{ maxMemoryMb }} MB
        </span>
      </div>

      <input
        v-model.number="maxMemoryMb"
        type="range"
        min="768"
        :max="deviceMaxMb"
        step="256"
        class="w-full accent-[#29B6F6]"
        @change="saveMemory"
      >

      <div class="flex items-center justify-between text-[11px] text-[#87929B] font-mono">
        <span>768 MB</span>
        <span>Recommended: {{ Math.min(4096, Math.round(deviceMaxMb * 0.55)) }} MB</span>
        <span>{{ deviceMaxMb }} MB</span>
      </div>
    </section>

    <!-- Java Runtime Card -->
    <section class="rounded-xl bg-[#171C20] border border-[#3E4850] p-4 flex flex-col gap-2.5">
      <div class="flex items-center gap-2">
        <span class="material-symbols-outlined text-[20px] text-[#FFB95A]">coffee</span>
        <h2 class="text-[16px] font-bold text-[#DEE3E8]">Java Runtime</h2>
      </div>

      <div class="flex flex-col gap-2">
        <button
          v-for="j in javaList"
          :key="j.path"
          type="button"
          class="rounded-lg px-3 py-2.5 border text-left flex items-center justify-between gap-2"
          :class="selectedJavaPath === j.path
            ? 'bg-[#244D65]/55 border-[#29B6F6] text-[#DEE3E8]'
            : 'bg-[#252B2F] border-[#3E4850] text-[#BDC8D1]'"
          @click="selectJava(j.path)"
        >
          <div class="min-w-0">
            <div class="text-[13px] font-semibold text-[#DEE3E8]">Java {{ j.majorVersion }} ({{ j.version }})</div>
            <div class="text-[11px] font-mono text-[#87929B] truncate">{{ j.path }}</div>
          </div>
          <span v-if="selectedJavaPath === j.path" class="material-symbols-outlined text-[18px] text-[#29B6F6]">check_circle</span>
        </button>
      </div>
    </section>

    <!-- Updates & Account Actions -->
    <section class="rounded-xl bg-[#171C20] border border-[#3E4850] p-4 flex flex-col gap-2.5">
      <div class="flex flex-col gap-2">
        <button
          type="button"
          class="w-full rounded-lg bg-[#252B2F] border border-[#3E4850] px-3.5 py-2.5 flex items-center justify-between"
          @click="router.push('/update-notes')"
        >
          <div class="flex items-center gap-2.5">
            <span class="material-symbols-outlined text-[19px] text-[#29B6F6]">rocket_launch</span>
            <span class="text-[13px] font-semibold text-[#DEE3E8]">Update Notes &amp; Releases</span>
          </div>
          <span class="material-symbols-outlined text-[18px] text-[#BDC8D1]">chevron_right</span>
        </button>

        <div
          v-if="frostUser"
          data-testid="android-setting-frost-account"
          class="rounded-lg bg-[#252B2F] border border-[#3E4850] px-3.5 py-2.5 flex flex-col gap-2"
        >
          <div class="min-w-0">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-[#87929B]">Frost Account</div>
            <div class="text-[13px] font-semibold text-[#DEE3E8] truncate">{{ frostUser.email || 'Signed in' }}</div>
          </div>

          <button
            v-if="frostUser.email"
            type="button"
            data-testid="android-setting-change-password-btn"
            class="w-full rounded-lg bg-[#171C20] border border-[#29B6F6]/40 px-3 py-2 flex items-center justify-between text-[#C6E7FF]"
            @click="changePasswordDialogOpen = true"
          >
            <span class="flex items-center gap-2 text-[12px] font-semibold">
              <span class="material-symbols-outlined text-[17px] text-[#29B6F6]">lock_reset</span>
              <span>Change Password</span>
            </span>
            <span class="material-symbols-outlined text-[17px] text-[#87929B]">chevron_right</span>
          </button>
        </div>

        <button
          v-if="frostUser"
          type="button"
          class="w-full rounded-lg bg-[#252B2F] border border-[#EF4444]/40 px-3.5 py-2.5 flex items-center justify-between text-[#FCA5A5]"
          @click="signOutFrost"
        >
          <div class="flex items-center gap-2.5">
            <span class="material-symbols-outlined text-[19px]">logout</span>
            <span class="text-[13px] font-semibold">Sign Out Frost Account ({{ frostUser.email }})</span>
          </div>
        </button>
      </div>
    </section>

    <FrostChangePasswordDialog v-model="changePasswordDialogOpen" />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import FrostChangePasswordDialog from '@/components/FrostChangePasswordDialog.vue'
import { useService } from '@/composables'
import { formatAndroidRuntime } from '@/composables/androidShellState'
import { useFrostAuth } from '@/composables/frostAuth'
import { kInstance } from '@/composables/instance'
import { kJavaContext } from '@/composables/java'
import { useNotifier } from '@/composables/notifier'
import { injection } from '@/util/inject'
import { InstanceServiceKey } from '@xmcl/runtime-api'

const router = useRouter()
const { instance, name, runtime, path } = injection(kInstance)
const { all: javaAll } = injection(kJavaContext)
const { editInstance } = useService(InstanceServiceKey)
const { notify } = useNotifier()
const { frostUser, signOutFrost } = useFrostAuth()
const changePasswordDialogOpen = ref(false)

const draftName = ref(name.value || '')
const maxMemoryMb = ref(Number(instance.value?.maxMemory || 2048))
const selectedJavaPath = computed(() => instance.value?.java || javaAll.value[0]?.path || '')
const javaList = computed(() => javaAll.value)

const deviceMaxMb = computed(() => {
  const gb = Number((navigator as any).deviceMemory || 6)
  return Math.max(4096, Math.min(8192, Math.round(gb * 1024)))
})

watch(() => instance.value, (inst) => {
  draftName.value = inst?.name || ''
  if (inst?.maxMemory && inst.maxMemory > 0) {
    maxMemoryMb.value = inst.maxMemory
  }
}, { immediate: true })

const versionSummary = computed(() => formatAndroidRuntime(runtime.value))

async function saveName() {
  if (!path.value || !draftName.value.trim()) return
  await editInstance({ instancePath: path.value, name: draftName.value.trim() })
  notify({ level: 'success', title: 'Saved', body: `Instance renamed to ${draftName.value.trim()}` })
}

async function saveMemory() {
  if (!path.value) return
  await editInstance({
    instancePath: path.value,
    maxMemory: maxMemoryMb.value,
    minMemory: Math.min(1024, maxMemoryMb.value),
  })
}

async function selectJava(javaPath: string) {
  if (!path.value) return
  await editInstance({ instancePath: path.value, java: javaPath })
}
</script>
