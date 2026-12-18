<template>
  <v-dialog
    v-model="dialogOpen"
    width="100%"
    max-width="410"
    :persistent="loading"
    content-class="elevation-0 px-3"
  >
    <div
      data-testid="android-play-login-dialog"
      class="rounded-2xl bg-[#171C20] border border-[#3E4850] overflow-hidden flex flex-col text-[#DEE3E8] shadow-2xl"
    >
      <!-- Header -->
      <div class="px-4 py-3.5 bg-[#090F13] border-b border-[#3E4850] flex items-center justify-between gap-2">
        <div class="flex items-center gap-2.5 min-w-0">
          <div class="w-8 h-8 rounded-lg bg-[#244D65] text-[#81CFFF] inline-flex items-center justify-center flex-shrink-0">
            <span class="material-symbols-outlined text-[19px]">person_add</span>
          </div>
          <div class="min-w-0">
            <h2 class="text-[16px] font-bold text-[#DEE3E8] truncate">Sign In to Play</h2>
            <p class="text-[11px] text-[#87929B] truncate">Choose Microsoft or Cracked (Offline)</p>
          </div>
        </div>

        <button
          type="button"
          data-testid="android-login-close-btn"
          class="w-8 h-8 rounded-full bg-[#252B2F] inline-flex items-center justify-center text-[#BDC8D1]"
          aria-label="Close"
          @click="onCancel"
        >
          <span class="material-symbols-outlined text-[18px]">close</span>
        </button>
      </div>

      <!-- Body -->
      <div class="p-4 flex flex-col gap-3.5">
        <!-- Microsoft Account Flow -->
        <div
          v-if="msPending"
          data-testid="android-login-ms-device-code"
          class="rounded-xl bg-[#090F13] border border-[#29B6F6]/45 p-3.5 flex flex-col gap-3"
        >
          <div class="flex items-center justify-between gap-2">
            <span class="text-[13px] font-bold text-[#C6E7FF]">Microsoft Sign-In</span>
            <span class="text-[11px] text-[#81CFFF] animate-pulse">Waiting for approval...</span>
          </div>

          <div v-if="deviceCode" class="flex flex-col gap-2">
            <span class="text-[11px] text-[#87929B]">Enter this code on Microsoft's sign-in page:</span>
            <div class="flex items-center justify-between gap-2 rounded-lg bg-[#171C20] border border-[#3E4850] px-3 py-2.5">
              <span class="font-mono text-[18px] font-extrabold tracking-widest text-[#29B6F6]">
                {{ deviceCode }}
              </span>
              <button
                type="button"
                class="h-8 px-3 rounded-full bg-[#244D65] text-[#C6E7FF] text-[11px] font-bold"
                @click="copyDeviceCode"
              >
                {{ codeCopied ? 'Copied' : 'Copy Code' }}
              </button>
            </div>
            <a
              v-if="verificationUri"
              :href="verificationUri"
              target="_blank"
              rel="noopener"
              class="h-10 rounded-full bg-[#29B6F6] text-[#002436] text-[13px] font-bold inline-flex items-center justify-center gap-1.5 no-underline"
            >
              <span class="material-symbols-outlined text-[17px]">open_in_new</span>
              <span>Open Microsoft Sign-In</span>
            </a>
          </div>
          <div v-else class="text-[12px] text-[#BDC8D1]">
            Requesting Microsoft sign-in code...
          </div>

          <button
            type="button"
            class="h-9 rounded-full bg-[#252B2F] border border-[#3E4850] text-[12px] font-semibold text-[#BDC8D1]"
            @click="cancelMicrosoftLogin"
          >
            Cancel Microsoft Sign-In
          </button>
        </div>

        <button
          v-else
          type="button"
          data-testid="android-login-microsoft-btn"
          :disabled="loading"
          class="w-full h-12 rounded-full bg-[#29B6F6] text-[#002436] text-[14px] font-bold inline-flex items-center justify-center gap-2 shadow-md disabled:opacity-55 active:opacity-90"
          @click="startMicrosoftLogin"
        >
          <span class="material-symbols-outlined text-[20px]">verified_user</span>
          <span>Microsoft Account</span>
        </button>

        <div class="flex items-center gap-3">
          <div class="flex-1 h-px bg-[#3E4850]" />
          <span class="text-[11px] font-bold uppercase tracking-wider text-[#87929B]">or Cracked / Offline</span>
          <div class="flex-1 h-px bg-[#3E4850]" />
        </div>

        <!-- Cracked / Offline Username Form -->
        <form class="flex flex-col gap-2.5" @submit.prevent="submitCrackedLogin">
          <label class="flex flex-col gap-1.5">
            <span class="text-[12px] font-semibold text-[#BDC8D1]">Cracked Username</span>
            <input
              v-model="crackedUsername"
              data-testid="android-login-cracked-input"
              type="text"
              maxlength="16"
              :disabled="loading"
              placeholder="e.g. Steve_123 (3-16 chars)"
              class="w-full h-11 rounded-lg bg-[#252B2F] border border-[#3E4850] px-3.5 text-[14px] text-[#DEE3E8] placeholder-[#87929B] focus:outline-none focus:border-[#29B6F6]"
            >
          </label>

          <div
            v-if="errorText"
            class="px-3 py-2 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/40 text-[12px] text-[#FCA5A5]"
          >
            {{ errorText }}
          </div>

          <button
            type="submit"
            data-testid="android-login-cracked-btn"
            :disabled="loading"
            class="w-full h-11 rounded-full bg-[#244D65] border border-[#29B6F6]/45 text-[#C6E7FF] text-[13px] font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-55 active:opacity-90"
          >
            <span class="material-symbols-outlined text-[19px]">play_arrow</span>
            <span>{{ crackedSubmitting ? 'Creating Profile...' : 'Play as Cracked' }}</span>
          </button>
        </form>
      </div>
    </div>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useService } from '@/composables'
import { useAndroidShellState } from '@/composables/androidShellState'
import { kUserContext } from '@/composables/user'
import { getErrorMessage } from '@/util/error'
import { injection } from '@/util/inject'
import { AUTHORITY_DEV, AUTHORITY_MICROSOFT, UserServiceKey } from '@xmcl/runtime-api'

const { loginPromptOpen, resolveAndroidLoginPrompt } = useAndroidShellState()
const { select } = injection(kUserContext)
const userService = useService(UserServiceKey)

const crackedUsername = ref('')
const errorText = ref('')
const msPending = ref(false)
const crackedSubmitting = ref(false)
const deviceCode = ref('')
const verificationUri = ref('')
const codeCopied = ref(false)

const loading = computed(() => msPending.value || crackedSubmitting.value)

const dialogOpen = computed({
  get: () => loginPromptOpen.value,
  set: (v) => {
    if (!v) {
      onCancel()
    }
  },
})

const onDeviceCode = (code: { userCode?: string; verificationUri?: string }) => {
  deviceCode.value = String(code?.userCode || '')
  verificationUri.value = String(code?.verificationUri || '')
}
const onAuthUrl = (url: string) => {
  if (url) verificationUri.value = String(url)
}
userService.on('device-code', onDeviceCode)
userService.on('microsoft-authorize-url', onAuthUrl)
onBeforeUnmount(() => {
  userService.removeListener('device-code', onDeviceCode)
  userService.removeListener('microsoft-authorize-url', onAuthUrl)
})

watch(loginPromptOpen, (open) => {
  if (open) {
    errorText.value = ''
    deviceCode.value = ''
    verificationUri.value = ''
    codeCopied.value = false
  }
})

async function copyDeviceCode() {
  if (!deviceCode.value) return
  try {
    await navigator.clipboard?.writeText(deviceCode.value)
    codeCopied.value = true
    setTimeout(() => { codeCopied.value = false }, 2000)
  } catch {
    // clipboard unavailable
  }
}

async function startMicrosoftLogin() {
  if (loading.value) return
  errorText.value = ''
  deviceCode.value = ''
  verificationUri.value = ''
  msPending.value = true
  try {
    const profile = await userService.login({
      username: '',
      password: '',
      authority: AUTHORITY_MICROSOFT,
      properties: { mode: 'device', uuid: '' },
    })
    select(profile.id)
    resolveAndroidLoginPrompt(true)
  } catch (err) {
    const msg = getErrorMessage(err) || 'Microsoft sign-in did not complete.'
    if (!/cancel/i.test(msg)) {
      errorText.value = msg
    }
  } finally {
    msPending.value = false
  }
}

async function cancelMicrosoftLogin() {
  await userService.abortLogin().catch(() => {})
  msPending.value = false
  deviceCode.value = ''
  verificationUri.value = ''
}

async function submitCrackedLogin() {
  if (loading.value) return
  const name = crackedUsername.value.trim()
  if (!/^[a-zA-Z0-9_]{3,16}$/.test(name)) {
    errorText.value = 'Enter 3-16 characters (letters, numbers, or underscore _).'
    return
  }
  errorText.value = ''
  crackedSubmitting.value = true
  try {
    const profile = await userService.login({
      username: name,
      password: '',
      authority: AUTHORITY_DEV,
      properties: { mode: '', uuid: '' },
    })
    select(profile.id)
    resolveAndroidLoginPrompt(true)
  } catch (err) {
    errorText.value = getErrorMessage(err) || 'Failed to create cracked profile.'
  } finally {
    crackedSubmitting.value = false
  }
}

function onCancel() {
  if (msPending.value) {
    void userService.abortLogin().catch(() => {})
    msPending.value = false
  }
  resolveAndroidLoginPrompt(false)
}
</script>
