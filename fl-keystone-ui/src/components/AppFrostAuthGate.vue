<template>
  <transition name="fade-transition">
    <div
      v-if="visible"
      class="oc-auth-gate fixed inset-x-0 top-[30px] bottom-0 z-[9500] flex flex-col select-none overflow-hidden"
    >
      <!-- Frost Launcher Top Auth Chrome (matches OneClientOnboarding / Navbar) -->
      <header class="oc-auth-header flex h-[56px] w-full shrink-0 items-center justify-between px-5 md:px-7">
        <div class="flex items-center gap-3 min-w-0">
          <img
            :src="resolvedIsDark ? frostLogoDark : frostLogoLight"
            alt="Frost Launcher"
            class="h-8 w-auto object-contain select-none"
          >
        </div>
        <div class="flex items-center gap-2">
          <span class="oc-auth-pill">
            <span class="oc-auth-pill__dot" aria-hidden="true" />
            <span>Frost Account</span>
          </span>
        </div>
      </header>

      <!-- 3px OneClient Accent Hairline -->
      <div class="oc-auth-accent-bar w-full shrink-0" aria-hidden="true" />

      <!-- Centered Stage -->
      <div class="relative flex flex-1 min-h-0 items-center justify-center overflow-y-auto px-4 py-6 sm:p-6">
        <transition :name="animationsEnabled ? 'oc-stack' : ''" mode="out-in">
          <!-- Step 1: Welcome Screen -->
          <section
            v-if="phase === 'welcome'"
            key="welcome"
            data-testid="frost-welcome-screen"
            class="oc-auth-card w-full max-w-[440px] p-7 sm:p-8 text-center"
          >
            <img
              :src="resolvedIsDark ? frostLogoDark : frostLogoLight"
              alt="Frost Launcher"
              class="mx-auto mb-5 h-11 w-auto object-contain select-none"
            >
            <h1 class="m-0 text-2xl font-bold tracking-tight text-[var(--oc-text,#eef2ff)]">
              Thank you for downloading Frost Launcher
            </h1>
            <p class="mt-2.5 text-sm leading-relaxed text-[var(--oc-text-secondary,#8a91a6)]">
              Sign in with your Frost account to continue, then configure your Minecraft profile inside.
            </p>
            <div class="mt-6 flex flex-col items-center gap-4">
              <div class="oc-auth-loading-track" aria-hidden="true">
                <div class="oc-auth-loading-bar" />
              </div>
              <button
                type="button"
                data-testid="frost-welcome-continue"
                class="oc-btn-primary oc-auth-btn-lg w-full cursor-pointer"
                @click="phase = 'login'"
              >
                <span>Continue</span>
                <v-icon size="18" color="white">arrow_forward</v-icon>
              </button>
            </div>
          </section>

          <!-- Step 2: Email Verification Pending Screen -->
          <section
            v-else-if="pendingVerificationUser"
            key="verify-email"
            data-testid="frost-verify-screen"
            class="oc-auth-card w-full max-w-[440px] p-7 sm:p-8"
          >
            <div class="mb-5 flex items-center gap-3.5">
              <div class="oc-auth-icon-box">
                <v-icon size="22">mark_email_unread</v-icon>
              </div>
              <div class="min-w-0">
                <h2 class="m-0 text-lg font-bold tracking-tight text-[var(--oc-text,#eef2ff)]">
                  Verify Your Email
                </h2>
                <p class="m-0 text-xs text-[var(--oc-text-secondary,#8a91a6)]">
                  Confirm ownership before entering Frost Launcher
                </p>
              </div>
            </div>

            <div class="oc-auth-summary mb-4">
              <p class="m-0 text-xs leading-relaxed text-[var(--oc-text-secondary,#8a91a6)]">
                Open the verification link sent to
                <strong class="font-mono text-[var(--oc-text,#eef2ff)]">{{ pendingVerificationUser.email }}</strong>
                (check Spam/Junk too), then click continue below.
              </p>
            </div>

            <div v-if="localError || error" class="oc-auth-alert oc-auth-alert--error mb-4">
              <v-icon size="17">error_outline</v-icon>
              <span>{{ localError || error }}</span>
            </div>

            <div v-else-if="verificationMessage" class="oc-auth-alert oc-auth-alert--info mb-4">
              <v-icon size="17">info</v-icon>
              <span>{{ verificationMessage }}</span>
            </div>

            <div class="flex flex-col gap-2.5">
              <button
                type="button"
                data-testid="frost-verify-continue"
                class="oc-btn-primary oc-auth-btn-lg w-full cursor-pointer"
                :disabled="loading || checkingVerification"
                @click="onCheckVerified"
              >
                <v-progress-circular
                  v-if="checkingVerification"
                  indeterminate
                  size="16"
                  width="2"
                  color="white"
                />
                <span>I've Verified — Continue</span>
              </button>

              <button
                type="button"
                data-testid="frost-verify-resend"
                class="oc-btn-secondary oc-auth-btn-md w-full cursor-pointer"
                :disabled="loading || checkingVerification || resendCooldownSeconds > 0"
                @click="onResendVerification"
              >
                {{ resendCooldownSeconds > 0 ? `Resend Email (${resendCooldownSeconds}s)` : 'Resend Verification Email' }}
              </button>

              <button
                data-testid="frost-verify-back"
                type="button"
                class="oc-auth-link-btn mt-1 self-center"
                :disabled="loading || checkingVerification"
                @click="onCancelVerification"
              >
                Use another email or account
              </button>
            </div>
          </section>

          <!-- Step 3: Forgot Password -->
          <section
            v-else-if="mode === 'forgot'"
            key="forgot"
            data-testid="frost-forgot-screen"
            class="oc-auth-card w-full max-w-[440px] p-7 sm:p-8"
          >
            <div class="mb-5 flex items-center gap-3.5">
              <div class="oc-auth-icon-box">
                <v-icon size="22">
                  {{ forgotStep === 'email' ? 'lock_reset' : 'mark_email_read' }}
                </v-icon>
              </div>
              <div class="min-w-0">
                <h2 class="m-0 text-lg font-bold tracking-tight text-[var(--oc-text,#eef2ff)]">
                  {{ forgotStep === 'email' ? 'Forgot Password' : 'Check Your Email' }}
                </h2>
                <p class="m-0 text-xs text-[var(--oc-text-secondary,#8a91a6)]">
                  {{ forgotStep === 'email' ? 'Reset your Frost Launcher password via email' : 'Follow the link sent to your inbox' }}
                </p>
              </div>
            </div>

            <div v-if="localError || error" class="oc-auth-alert oc-auth-alert--error mb-4">
              <v-icon size="17">error_outline</v-icon>
              <span>{{ localError || error }}</span>
            </div>

            <div v-else-if="forgotNotice" class="oc-auth-alert oc-auth-alert--success mb-4">
              <v-icon size="17">check_circle</v-icon>
              <span>{{ forgotNotice }}</span>
            </div>

            <!-- Forgot Step 1: Ask for Email -->
            <form
              v-if="forgotStep === 'email'"
              class="flex flex-col gap-3.5"
              @submit.prevent="onSendForgotLink"
            >
              <p class="m-0 text-xs leading-relaxed text-[var(--oc-text-secondary,#8a91a6)]">
                Enter your Frost account email address to receive a password reset link.
              </p>

              <v-text-field
                v-model="email"
                data-testid="frost-forgot-email"
                class="oc-auth-field"
                label="Email"
                type="email"
                prepend-inner-icon="mail"
                variant="outlined"
                density="comfortable"
                hide-details
                required
                :disabled="loading"
              />

              <button
                data-testid="frost-forgot-send"
                type="submit"
                class="oc-btn-primary oc-auth-btn-lg mt-1 w-full cursor-pointer"
                :disabled="loading"
              >
                <v-progress-circular
                  v-if="loading"
                  indeterminate
                  size="16"
                  width="2"
                  color="white"
                />
                <span>Send Reset Email</span>
              </button>
            </form>

            <!-- Forgot Step 2: Reset Email Sent Notice -->
            <div
              v-else
              data-testid="frost-forgot-sent"
              class="flex flex-col gap-3"
            >
              <div class="oc-auth-summary">
                <p class="m-0 text-xs leading-relaxed text-[var(--oc-text-secondary,#8a91a6)]">
                  A password reset email has been sent to
                  <strong class="font-mono text-[var(--oc-text,#eef2ff)]">{{ forgotTargetEmail }}</strong>.
                  Open your inbox (including Spam/Junk) and reset your password using the link in that email.
                </p>
              </div>

              <button
                type="button"
                data-testid="frost-forgot-back"
                class="oc-btn-primary oc-auth-btn-lg w-full cursor-pointer"
                :disabled="loading"
                @click="backToLogin"
              >
                Back to Sign In
              </button>

              <button
                type="button"
                data-testid="frost-forgot-resend"
                class="oc-btn-secondary oc-auth-btn-md w-full cursor-pointer"
                :disabled="loading || resetCooldownSeconds > 0"
                @click="onResendForgotLink"
              >
                {{ resetCooldownSeconds > 0 ? `Resend Email (${resetCooldownSeconds}s)` : 'Resend Reset Email' }}
              </button>
            </div>

            <div class="mt-5 flex items-center justify-center gap-4 text-xs">
              <button
                v-if="forgotStep === 'sent'"
                data-testid="frost-forgot-change-email"
                type="button"
                class="oc-auth-link-btn"
                :disabled="loading"
                @click="onChangeForgotEmail"
              >
                Change email
              </button>
              <button
                v-if="forgotStep === 'email'"
                data-testid="frost-forgot-back"
                type="button"
                class="oc-auth-link-btn"
                :disabled="loading"
                @click="backToLogin"
              >
                Back to Sign In
              </button>
            </div>
          </section>

          <!-- Step 4: Sign In & Create Account -->
          <section
            v-else
            key="login"
            data-testid="frost-auth-screen"
            class="oc-auth-card w-full max-w-[440px] p-7 sm:p-8"
          >
            <!-- Mode Segmented Tabs (Sign In | Create Account) matching OneClient UI -->
            <div class="oc-auth-seg mb-5" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                role="tab"
                :aria-selected="mode === 'login'"
                class="oc-auth-seg__btn"
                :class="{ 'is-active': mode === 'login' }"
                :disabled="loading"
                @click="setAuthMode('login')"
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                :aria-selected="mode === 'register'"
                class="oc-auth-seg__btn"
                :class="{ 'is-active': mode === 'register' }"
                :disabled="loading"
                @click="setAuthMode('register')"
              >
                Create Account
              </button>
            </div>

            <div class="mb-5 flex items-center gap-3.5">
              <div class="oc-auth-icon-box">
                <v-icon size="22">
                  {{ mode === 'login' ? 'login' : 'person_add' }}
                </v-icon>
              </div>
              <div class="min-w-0">
                <h2 class="m-0 text-lg font-bold tracking-tight text-[var(--oc-text,#eef2ff)]">
                  {{ mode === 'login' ? 'Sign in to Frost Launcher' : 'Create Frost Account' }}
                </h2>
                <p class="m-0 text-xs text-[var(--oc-text-secondary,#8a91a6)]">
                  {{ mode === 'login' ? 'Log in to access your launcher workspace' : 'Verify your email inbox to activate your account' }}
                </p>
              </div>
            </div>

            <div v-if="localError || error" class="oc-auth-alert oc-auth-alert--error mb-4">
              <v-icon size="17">error_outline</v-icon>
              <span>{{ localError || error }}</span>
            </div>

            <div v-else-if="loginSuccessNotice" class="oc-auth-alert oc-auth-alert--success mb-4">
              <v-icon size="17">check_circle</v-icon>
              <span>{{ loginSuccessNotice }}</span>
            </div>

            <form class="flex flex-col gap-3" @submit.prevent="onSubmit">
              <v-text-field
                v-if="mode === 'register'"
                v-model="displayName"
                class="oc-auth-field"
                label="Display Name (optional)"
                prepend-inner-icon="badge"
                variant="outlined"
                density="comfortable"
                hide-details
                :disabled="loading"
              />
              <v-text-field
                v-model="email"
                data-testid="frost-auth-email"
                class="oc-auth-field"
                label="Email"
                type="email"
                prepend-inner-icon="mail"
                variant="outlined"
                density="comfortable"
                hide-details
                required
                :disabled="loading"
              />
              <v-text-field
                v-model="password"
                data-testid="frost-auth-password"
                class="oc-auth-field"
                label="Password"
                :type="showPassword ? 'text' : 'password'"
                prepend-inner-icon="lock"
                :append-inner-icon="showPassword ? 'visibility_off' : 'visibility'"
                variant="outlined"
                density="comfortable"
                hide-details
                required
                :disabled="loading"
                @click:append-inner="showPassword = !showPassword"
              />

              <button
                data-testid="frost-auth-submit"
                type="submit"
                class="oc-btn-primary oc-auth-btn-lg mt-2 w-full cursor-pointer"
                :disabled="loading"
              >
                <v-progress-circular
                  v-if="loading"
                  indeterminate
                  size="16"
                  width="2"
                  color="white"
                />
                <span>{{ mode === 'login' ? 'Sign In' : 'Create Account' }}</span>
              </button>
            </form>

            <div class="oc-auth-footer mt-5 pt-4 flex flex-col items-center gap-2 text-center text-xs text-[var(--oc-text-secondary,#8a91a6)]">
              <div>
                <span>
                  {{ mode === 'login' ? "Don't have a Frost account?" : 'Already have a Frost account?' }}
                </span>
                <button
                  data-testid="frost-auth-toggle-mode"
                  type="button"
                  class="oc-auth-link-btn ml-1.5"
                  :disabled="loading"
                  @click="toggleMode"
                >
                  {{ mode === 'login' ? 'Create Account' : 'Sign In' }}
                </button>
              </div>
              <button
                v-if="mode === 'login'"
                data-testid="frost-auth-forgot-password"
                type="button"
                class="oc-auth-link-btn"
                :disabled="loading"
                @click="openForgotPassword"
              >
                Forgot Password?
              </button>
            </div>
          </section>
        </transition>
      </div>
    </div>
  </transition>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import frostLogoDark from '@/assets/frost-logo-dark.png'
import frostLogoLight from '@/assets/frost-logo-light.png'
import { useFrostAuth } from '@/composables/frostAuth'
import { useOneClientOnboarding } from '@/composables/oneClientOnboarding'
import { useOneClientTheme } from '@/composables/oneClientTheme'

const {
  frostUser,
  pendingVerificationUser,
  verificationMessage,
  verificationCooldownUntil,
  passwordResetCooldownUntil,
  frostAuthReady,
  loading,
  checkingVerification,
  error,
  signInWithEmail,
  registerWithEmail,
  resendVerificationEmail,
  checkEmailVerification,
  cancelPendingVerification,
  sendPasswordResetVerificationEmail,
} = useFrostAuth()
const { isBlockingAuthGate } = useOneClientOnboarding()
const { resolvedIsDark, animationsEnabled } = useOneClientTheme()

const visible = computed(() => frostAuthReady.value && !frostUser.value && !isBlockingAuthGate.value)
const phase = ref<'welcome' | 'login'>('welcome')
const mode = ref<'login' | 'register' | 'forgot'>('login')
const forgotStep = ref<'email' | 'sent'>('email')
const email = ref('')
const password = ref('')
const displayName = ref('')
const showPassword = ref(false)
const localError = ref('')
const loginSuccessNotice = ref('')
const forgotTargetEmail = ref('')
const forgotNotice = ref('')
const nowMs = ref(Date.now())

const resendCooldownSeconds = computed(() =>
  Math.max(0, Math.ceil((verificationCooldownUntil.value - nowMs.value) / 1000)),
)
const resetCooldownSeconds = computed(() =>
  Math.max(0, Math.ceil((passwordResetCooldownUntil.value - nowMs.value) / 1000)),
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
  } else {
    if (welcomeTimer) {
      clearTimeout(welcomeTimer)
      welcomeTimer = undefined
    }
    mode.value = 'login'
    password.value = ''
    loginSuccessNotice.value = ''
    resetForgotFlowState()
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
    if (
      pendingVerificationUser.value ||
      verificationCooldownUntil.value > nowMs.value ||
      passwordResetCooldownUntil.value > nowMs.value
    ) {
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

function setAuthMode(next: 'login' | 'register') {
  if (mode.value === next) return
  mode.value = next
  localError.value = ''
  loginSuccessNotice.value = ''
  error.value = ''
}

function toggleMode() {
  setAuthMode(mode.value === 'login' ? 'register' : 'login')
}

function resetForgotFlowState() {
  forgotStep.value = 'email'
  forgotTargetEmail.value = ''
  forgotNotice.value = ''
}

function openForgotPassword() {
  resetForgotFlowState()
  localError.value = ''
  loginSuccessNotice.value = ''
  error.value = ''
  mode.value = 'forgot'
}

function backToLogin() {
  const target = forgotTargetEmail.value || email.value.trim()
  if (target) email.value = target
  resetForgotFlowState()
  localError.value = ''
  error.value = ''
  mode.value = 'login'
}

function onChangeForgotEmail() {
  forgotStep.value = 'email'
  forgotNotice.value = ''
  localError.value = ''
  error.value = ''
}

async function onSendForgotLink() {
  localError.value = ''
  forgotNotice.value = ''
  const target = email.value.trim()
  if (!target) {
    localError.value = 'Please enter your email address.'
    return
  }
  const sent = await sendPasswordResetVerificationEmail(target)
  nowMs.value = Date.now()
  if (sent) {
    forgotTargetEmail.value = target
    forgotStep.value = 'sent'
    forgotNotice.value = `Password reset email sent to ${target}. Check your inbox and reset your password using the link.`
  }
}

async function onResendForgotLink() {
  localError.value = ''
  forgotNotice.value = ''
  const target = (forgotTargetEmail.value || email.value).trim()
  const sent = await sendPasswordResetVerificationEmail(target)
  nowMs.value = Date.now()
  if (sent) {
    forgotNotice.value = `A new password reset email has been sent to ${target}.`
  }
}

async function onSubmit() {
  localError.value = ''
  loginSuccessNotice.value = ''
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
.oc-auth-gate {
  background-color: var(--oc-page, #11171c);
  background-image: radial-gradient(680px 360px at 50% 0%, var(--oc-brand-soft, rgba(43, 75, 255, 0.16)), transparent 72%);
  color: var(--oc-text, #d5dbff);
  font-family: var(--oc-font-sans, 'Inter', sans-serif);
}

.oc-auth-header {
  background: var(--oc-page-elevated, #151c22);
}

.oc-auth-accent-bar {
  height: 3px;
  background: linear-gradient(90deg, var(--oc-brand, #2b4bff), var(--oc-brand-text, #93a8ff));
  opacity: 0.9;
}

.oc-auth-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.45rem;
  height: 28px;
  padding: 0 0.75rem;
  border-radius: calc(999px * var(--oc-radius-scale, 1));
  background: var(--oc-card, #1a2229);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.10));
  color: var(--oc-text-secondary, #8a91a6);
  font-size: 0.75rem;
  font-weight: 600;
}

.oc-auth-pill__dot {
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  background: var(--oc-brand, #2b4bff);
}

.oc-auth-card {
  background: var(--oc-card, #1a2229);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.10));
  border-radius: calc(16px * var(--oc-radius-scale, 1));
  box-shadow: var(--surface-shadow, 0 24px 48px -12px rgba(0, 0, 0, 0.58));
}

.oc-auth-icon-box {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.22));
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.10));
  color: var(--oc-brand-text, #93a8ff);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.oc-auth-seg {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
  padding: 4px;
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated, #151c22);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.10));
}

.oc-auth-seg__btn {
  height: 34px;
  border: 0;
  background: transparent;
  border-radius: calc(8px * var(--oc-radius-scale, 1));
  color: var(--oc-text-secondary, #8a91a6);
  font-size: 0.82rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.oc-auth-seg__btn:hover:not(:disabled) {
  color: var(--oc-text, #d5dbff);
}

.oc-auth-seg__btn.is-active {
  background: var(--oc-brand, #2b4bff);
  color: var(--oc-on-brand, #ffffff);
}

.oc-auth-summary {
  padding: 0.85rem 1rem;
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated, #151c22);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.10));
}

.oc-auth-alert {
  display: flex;
  align-items: flex-start;
  gap: 0.55rem;
  padding: 0.75rem 0.9rem;
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  font-size: 0.78rem;
  line-height: 1.45;
  font-weight: 500;
}

.oc-auth-alert--error {
  background: rgba(239, 68, 68, 0.13);
  border: 1px solid rgba(239, 68, 68, 0.36);
  color: #fca5a5;
}

:global(html:not(.dark)) .oc-auth-alert--error {
  color: #b91c1c;
}

.oc-auth-alert--success {
  background: rgba(16, 185, 129, 0.14);
  border: 1px solid rgba(16, 185, 129, 0.36);
  color: #6ee7b7;
}

:global(html:not(.dark)) .oc-auth-alert--success {
  color: #047857;
}

.oc-auth-alert--info {
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.18));
  border: 1px solid rgba(43, 75, 255, 0.38);
  color: var(--oc-text, #d5dbff);
}

.oc-auth-btn-lg,
.oc-auth-btn-md {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  font-size: 0.88rem;
  font-weight: 600;
}

.oc-auth-btn-lg {
  height: 44px;
  padding: 0 1.25rem;
}

.oc-auth-btn-md {
  height: 40px;
  padding: 0 1rem;
  font-size: 0.83rem;
}

.oc-auth-btn-lg:disabled,
.oc-auth-btn-md:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.oc-auth-footer {
  border-top: 1px solid var(--oc-border, rgba(255, 255, 255, 0.10));
}

.oc-auth-link-btn {
  background: transparent;
  border: 0;
  padding: 0;
  color: var(--oc-brand-text, #93a8ff);
  font-weight: 600;
  cursor: pointer;
}

.oc-auth-link-btn:hover:not(:disabled) {
  text-decoration: underline;
}

.oc-auth-link-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.oc-auth-loading-track {
  width: 168px;
  height: 4px;
  border-radius: calc(999px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated, #151c22);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.10));
  overflow: hidden;
}

.oc-auth-loading-bar {
  height: 100%;
  width: 45%;
  border-radius: calc(999px * var(--oc-radius-scale, 1));
  background: var(--oc-brand, #2b4bff);
  animation: ocAuthSlide 1.3s ease-in-out infinite;
}

@keyframes ocAuthSlide {
  0% {
    transform: translateX(-110%);
  }
  100% {
    transform: translateX(260%);
  }
}

.oc-auth-field :deep(.v-field) {
  background: var(--oc-page-elevated, #151c22);
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  color: var(--oc-text, #d5dbff);
}

.oc-auth-field :deep(.v-field__input) {
  color: var(--oc-text, #d5dbff);
}

.oc-auth-field :deep(.v-field__outline) {
  color: var(--oc-border, rgba(255, 255, 255, 0.14));
}

.oc-auth-field :deep(.v-field--focused .v-field__outline) {
  color: var(--oc-brand, #2b4bff);
}

.oc-auth-field :deep(.v-label),
.oc-auth-field :deep(.v-icon) {
  color: var(--oc-text-secondary, #8a91a6);
}
</style>
