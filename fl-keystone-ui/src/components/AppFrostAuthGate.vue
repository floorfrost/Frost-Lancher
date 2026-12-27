<template>
  <transition name="fade-transition">
    <div
      v-if="visible"
      class="frost-auth-gate fixed inset-x-0 top-[30px] bottom-0 z-[9500] flex items-center justify-center p-6 select-none"
    >
      <transition name="frost-auth-morph" mode="out-in">
        <!-- Step 1: Welcome Screen -->
        <v-card
          v-if="phase === 'welcome'"
          key="welcome"
          data-testid="frost-welcome-screen"
          class="frost-auth-card w-full max-w-md rounded-3xl p-8 text-center"
          elevation="12"
        >
          <div class="frost-auth-emblem frost-ambient-anim mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
            <v-icon size="36" color="primary">ac_unit</v-icon>
          </div>
          <h1 class="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Thank you for downloading Frost Launcher
          </h1>
          <p class="mt-3 text-sm text-slate-600 dark:text-slate-300">
            Sign in with your Frost account to continue, then set up your Minecraft profile inside.
          </p>
          <div class="mt-6 flex flex-col items-center gap-3">
            <v-progress-linear
              indeterminate
              color="primary"
              rounded
              height="4"
              class="w-40"
            />
            <v-btn
              data-testid="frost-welcome-continue"
              color="primary"
              variant="flat"
              rounded="pill"
              class="mt-2 px-8"
              @click="phase = 'login'"
            >
              Continue
            </v-btn>
          </div>
        </v-card>

        <!-- Step 2: Email Verification Pending Screen -->
        <v-card
          v-else-if="pendingVerificationUser"
          key="verify-email"
          data-testid="frost-verify-screen"
          class="frost-auth-card w-full max-w-md rounded-3xl p-8"
          elevation="12"
        >
          <div class="mb-5 flex flex-col items-center text-center">
            <div class="frost-auth-emblem frost-ambient-anim mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
              <v-icon size="30" color="primary">mark_email_unread</v-icon>
            </div>
            <h2 class="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              Verify Your Email
            </h2>
            <p class="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Before entering Frost Launcher, open the verification link sent to
              <strong class="text-slate-900 dark:text-white">{{ pendingVerificationUser.email }}</strong>
              (check Spam/Junk too).
            </p>
          </div>

          <v-alert
            v-if="localError || error"
            type="error"
            variant="tonal"
            density="compact"
            class="mb-4 rounded-xl text-xs"
          >
            {{ localError || error }}
          </v-alert>

          <v-alert
            v-else-if="verificationMessage"
            type="info"
            variant="tonal"
            density="compact"
            class="mb-4 rounded-xl text-xs"
          >
            {{ verificationMessage }}
          </v-alert>

          <div class="flex flex-col gap-2.5">
            <v-btn
              data-testid="frost-verify-continue"
              color="primary"
              variant="flat"
              size="large"
              rounded="pill"
              block
              class="font-semibold"
              :loading="checkingVerification"
              :disabled="loading"
              @click="onCheckVerified"
            >
              I've Verified — Continue
            </v-btn>

            <v-btn
              data-testid="frost-verify-resend"
              color="primary"
              variant="tonal"
              rounded="pill"
              block
              :loading="loading"
              :disabled="checkingVerification || resendCooldownSeconds > 0"
              @click="onResendVerification"
            >
              {{ resendCooldownSeconds > 0 ? `Resend Email (${resendCooldownSeconds}s)` : 'Resend Verification Email' }}
            </v-btn>

            <button
              data-testid="frost-verify-back"
              type="button"
              class="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-sky-500 bg-transparent border-0 p-1 cursor-pointer"
              :disabled="loading || checkingVerification"
              @click="onCancelVerification"
            >
              Use another email or account
            </button>
          </div>
        </v-card>

        <!-- Step 3: Frost Account Login / Register -->
        <v-card
          v-else
          key="login"
          data-testid="frost-auth-screen"
          class="frost-auth-card w-full max-w-md rounded-3xl p-8"
          elevation="12"
        >
          <div class="mb-6 flex flex-col items-center text-center">
            <div class="frost-auth-emblem frost-ambient-anim mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
              <v-icon size="30" color="primary">ac_unit</v-icon>
            </div>
            <h2 class="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
              {{ mode === 'login' ? 'Sign in to Frost Launcher' : 'Create Frost Account' }}
            </h2>
            <p class="mt-1 text-xs text-slate-600 dark:text-slate-300">
              {{ mode === 'login' ? 'Log in to access your launcher workspace' : 'We will send a verification link to your email before activating your account' }}
            </p>
          </div>

          <v-alert
            v-if="localError || error"
            type="error"
            variant="tonal"
            density="compact"
            class="mb-4 rounded-xl text-xs"
          >
            {{ localError || error }}
          </v-alert>

          <form class="flex flex-col gap-3" @submit.prevent="onSubmit">
            <v-text-field
              v-if="mode === 'register'"
              v-model="displayName"
              label="Display Name (optional)"
              prepend-inner-icon="badge"
              variant="outlined"
              density="comfortable"
              rounded="lg"
              hide-details
              :disabled="loading"
            />
            <v-text-field
              v-model="email"
              data-testid="frost-auth-email"
              label="Email"
              type="email"
              prepend-inner-icon="mail"
              variant="outlined"
              density="comfortable"
              rounded="lg"
              hide-details
              required
              :disabled="loading"
            />
            <v-text-field
              v-model="password"
              data-testid="frost-auth-password"
              label="Password"
              :type="showPassword ? 'text' : 'password'"
              prepend-inner-icon="lock"
              :append-inner-icon="showPassword ? 'visibility_off' : 'visibility'"
              variant="outlined"
              density="comfortable"
              rounded="lg"
              hide-details
              required
              :disabled="loading"
              @click:append-inner="showPassword = !showPassword"
            />

            <v-btn
              data-testid="frost-auth-submit"
              type="submit"
              color="primary"
              variant="flat"
              size="large"
              rounded="pill"
              block
              class="mt-2 font-semibold"
              :loading="loading"
            >
              {{ mode === 'login' ? 'Sign In' : 'Create Account' }}
            </v-btn>
          </form>

          <div class="mt-5 text-center text-xs text-slate-600 dark:text-slate-300">
            <span>
              {{ mode === 'login' ? "Don't have a Frost account?" : 'Already have a Frost account?' }}
            </span>
            <button
              data-testid="frost-auth-toggle-mode"
              type="button"
              class="ml-1.5 font-semibold text-sky-500 hover:underline bg-transparent border-0 p-0 cursor-pointer"
              :disabled="loading"
              @click="toggleMode"
            >
              {{ mode === 'login' ? 'Create Account' : 'Sign In' }}
            </button>
          </div>
        </v-card>
      </transition>
    </div>
  </transition>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useFrostAuth } from '@/composables/frostAuth'
import { useOneClientOnboarding } from '@/composables/oneClientOnboarding'

const {
  frostUser,
  pendingVerificationUser,
  verificationMessage,
  verificationCooldownUntil,
  frostAuthReady,
  loading,
  checkingVerification,
  error,
  signInWithEmail,
  registerWithEmail,
  resendVerificationEmail,
  checkEmailVerification,
  cancelPendingVerification,
} = useFrostAuth()
const { isBlockingAuthGate } = useOneClientOnboarding()

const visible = computed(() => frostAuthReady.value && !frostUser.value && !isBlockingAuthGate.value)
const phase = ref<'welcome' | 'login'>('welcome')
const mode = ref<'login' | 'register'>('login')
const email = ref('')
const password = ref('')
const displayName = ref('')
const showPassword = ref(false)
const localError = ref('')
const nowMs = ref(Date.now())

const resendCooldownSeconds = computed(() =>
  Math.max(0, Math.ceil((verificationCooldownUntil.value - nowMs.value) / 1000)),
)

let welcomeTimer: ReturnType<typeof setTimeout> | undefined
let cooldownTimer: ReturnType<typeof setInterval> | undefined
let lastSilentVerifyAt = 0

function scheduleWelcomeTransition() {
  if (welcomeTimer) clearTimeout(welcomeTimer)
  if (visible.value && phase.value === 'welcome' && !pendingVerificationUser.value) {
    welcomeTimer = setTimeout(() => {
      phase.value = 'login'
    }, 2200)
  }
}

watch([visible, pendingVerificationUser], ([isVisible, pending]) => {
  if (pending) {
    if (welcomeTimer) {
      clearTimeout(welcomeTimer)
      welcomeTimer = undefined
    }
    phase.value = 'login'
    nowMs.value = Date.now()
    return
  }
  if (isVisible) {
    phase.value = 'welcome'
    scheduleWelcomeTransition()
  } else if (welcomeTimer) {
    clearTimeout(welcomeTimer)
    welcomeTimer = undefined
  }
}, { immediate: true })

function triggerSilentVerificationCheck() {
  if (!pendingVerificationUser.value || checkingVerification.value) return
  const now = Date.now()
  if (now - lastSilentVerifyAt < 3000) return
  lastSilentVerifyAt = now
  void checkEmailVerification({ silent: true })
}

function onWindowFocus() {
  triggerSilentVerificationCheck()
}

function onVisibilityChange() {
  if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
    triggerSilentVerificationCheck()
  }
}

onMounted(() => {
  scheduleWelcomeTransition()
  cooldownTimer = setInterval(() => {
    if (pendingVerificationUser.value || verificationCooldownUntil.value > nowMs.value) {
      nowMs.value = Date.now()
    }
  }, 1000)
  if (typeof window !== 'undefined') {
    window.addEventListener('focus', onWindowFocus)
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', onVisibilityChange)
  }
})

onUnmounted(() => {
  if (welcomeTimer) clearTimeout(welcomeTimer)
  if (cooldownTimer) clearInterval(cooldownTimer)
  if (typeof window !== 'undefined') {
    window.removeEventListener('focus', onWindowFocus)
  }
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }
})

function toggleMode() {
  mode.value = mode.value === 'login' ? 'register' : 'login'
  localError.value = ''
  error.value = ''
}

async function onSubmit() {
  localError.value = ''
  if (!email.value.trim() || !password.value) {
    localError.value = 'Please enter both email and password.'
    return
  }
  if (mode.value === 'register' && password.value.length < 6) {
    localError.value = 'Password should be at least 6 characters.'
    return
  }
  if (mode.value === 'login') {
    await signInWithEmail(email.value, password.value)
  } else {
    await registerWithEmail(email.value, password.value, displayName.value)
  }
}

async function onCheckVerified() {
  localError.value = ''
  await checkEmailVerification()
}

async function onResendVerification() {
  localError.value = ''
  await resendVerificationEmail()
  nowMs.value = Date.now()
}

async function onCancelVerification() {
  localError.value = ''
  password.value = ''
  await cancelPendingVerification()
  phase.value = 'login'
}
</script>

<style scoped>
.frost-auth-gate {
  background: rgba(241, 245, 249, 0.72);
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
}

.dark .frost-auth-gate {
  background: rgba(3, 7, 18, 0.72);
}

.frost-auth-card {
  background: var(--frost-glass-bg, rgba(255, 255, 255, 0.85));
  backdrop-filter: blur(28px) saturate(190%);
  -webkit-backdrop-filter: blur(28px) saturate(190%);
  border: 1px solid var(--frost-glass-border, rgba(255, 255, 255, 0.2));
  box-shadow: var(--frost-glass-shadow, 0 20px 50px rgba(0, 0, 0, 0.25));
}

.frost-auth-emblem {
  box-shadow: 0 0 24px rgba(56, 189, 248, 0.22);
  animation: frostEmblemFloat 4s ease-in-out infinite;
}

@keyframes frostEmblemFloat {
  0%, 100% {
    transform: translate3d(0, 0, 0);
  }
  50% {
    transform: translate3d(0, -4px, 0);
  }
}
</style>
