<template>
  <v-dialog
    v-model="dialogOpen"
    data-testid="frost-change-password-dialog"
    max-width="460"
    :persistent="loading"
    content-class="elevation-0"
  >
    <div class="oc-pw-dialog flex flex-col overflow-hidden">
      <!-- OneClient Accent Top Border -->
      <div class="oc-pw-dialog__accent" aria-hidden="true" />

      <!-- Header -->
      <div class="flex items-center justify-between gap-3 px-6 pt-5 pb-4">
        <div class="flex items-center gap-3 min-w-0">
          <div class="oc-pw-dialog__icon">
            <v-icon size="21">
              {{ sentNotice ? 'mark_email_read' : 'lock_reset' }}
            </v-icon>
          </div>
          <div class="min-w-0">
            <div class="text-[15px] font-bold tracking-tight text-[var(--oc-text,#eef2ff)]">
              {{ sentNotice ? 'Check Your Email' : 'Change Password' }}
            </div>
            <div class="text-[11px] font-medium text-[var(--oc-text-secondary,#8a91a6)]">
              Frost Launcher Account Security
            </div>
          </div>
        </div>
        <button
          data-testid="frost-change-pw-close"
          type="button"
          class="oc-pw-close"
          aria-label="Close"
          :disabled="loading"
          @click="closeDialog"
        >
          <v-icon size="17">close</v-icon>
        </button>
      </div>

      <div class="oc-pw-divider mx-6" />

      <!-- Body -->
      <div class="px-6 py-5 flex flex-col gap-4">
        <!-- Account Email Card -->
        <div class="oc-pw-account-card flex items-center gap-3">
          <v-icon size="18" class="text-[var(--oc-brand-text,#93a8ff)] shrink-0">mail</v-icon>
          <div class="min-w-0 flex-1">
            <div class="text-[10px] font-semibold uppercase tracking-wider text-[var(--oc-text-secondary,#8a91a6)]">
              Frost Account Email
            </div>
            <div class="text-xs font-mono font-semibold text-[var(--oc-text,#eef2ff)] truncate">
              {{ accountEmail || 'Not linked' }}
            </div>
          </div>
        </div>

        <div v-if="localError || error" class="oc-pw-alert oc-pw-alert--error">
          <v-icon size="17">error_outline</v-icon>
          <span>{{ localError || error }}</span>
        </div>

        <div
          v-else-if="sentNotice"
          data-testid="frost-change-pw-sent"
          class="oc-pw-alert oc-pw-alert--success"
        >
          <v-icon size="17">check_circle</v-icon>
          <span>{{ sentNotice }}</span>
        </div>

        <div
          v-if="loading && !sentNotice"
          class="oc-pw-account-card flex items-center gap-3 text-xs text-[var(--oc-text-secondary,#8a91a6)]"
        >
          <v-progress-circular indeterminate size="17" width="2" color="primary" />
          <span>
            Sending password reset email to
            <strong class="font-mono text-[var(--oc-text,#eef2ff)]">{{ accountEmail }}</strong>...
          </span>
        </div>

        <template v-else-if="sentNotice">
          <p class="m-0 text-xs leading-relaxed text-[var(--oc-text-secondary,#8a91a6)]">
            Open the email sent to
            <strong class="font-mono text-[var(--oc-text,#eef2ff)]">{{ accountEmail }}</strong>
            (check Spam/Junk too) and click the reset link to set your new password.
          </p>

          <div class="flex flex-col gap-2 pt-1">
            <button
              type="button"
              data-testid="frost-change-pw-done"
              class="oc-btn-primary oc-pw-btn-lg w-full cursor-pointer"
              @click="closeDialog"
            >
              Done
            </button>

            <button
              type="button"
              data-testid="frost-change-pw-resend"
              class="oc-btn-secondary oc-pw-btn-md w-full cursor-pointer"
              :disabled="loading || cooldownSeconds > 0"
              @click="onSendResetEmail"
            >
              {{ cooldownSeconds > 0 ? `Resend Email (${cooldownSeconds}s)` : 'Resend Reset Email' }}
            </button>
          </div>
        </template>

        <template v-else>
          <p class="m-0 text-xs leading-relaxed text-[var(--oc-text-secondary,#8a91a6)]">
            We will send a password reset email to
            <strong class="font-mono text-[var(--oc-text,#eef2ff)]">{{ accountEmail }}</strong>
            so you can reset your password from the link in your inbox.
          </p>

          <button
            type="button"
            data-testid="frost-change-pw-send"
            class="oc-btn-primary oc-pw-btn-lg w-full cursor-pointer"
            :disabled="loading || !accountEmail || cooldownSeconds > 0"
            @click="onSendResetEmail"
          >
            {{ cooldownSeconds > 0 ? `Send Reset Email (${cooldownSeconds}s)` : 'Send Reset Email' }}
          </button>
        </template>
      </div>
    </div>
  </v-dialog>
</template>

<script lang="ts" setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useFrostAuth } from '@/composables/frostAuth'

const props = defineProps<{
  modelValue: boolean
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

const {
  frostUser,
  passwordResetCooldownUntil,
  loading,
  error,
  sendPasswordResetVerificationEmail,
} = useFrostAuth()

const dialogOpen = computed({
  get: () => props.modelValue,
  set: (v: boolean) => emit('update:modelValue', v),
})

const accountEmail = computed(() => frostUser.value?.email?.trim() || '')
const localError = ref('')
const sentNotice = ref('')
const nowMs = ref(Date.now())
let cooldownTimer: ReturnType<typeof setInterval> | undefined

const cooldownSeconds = computed(() =>
  Math.max(0, Math.ceil((passwordResetCooldownUntil.value - nowMs.value) / 1000)),
)

async function onSendResetEmail() {
  localError.value = ''
  error.value = ''
  if (!accountEmail.value) {
    localError.value = 'No email address is linked to this Frost account.'
    return
  }
  const sent = await sendPasswordResetVerificationEmail(accountEmail.value)
  nowMs.value = Date.now()
  if (sent) {
    sentNotice.value = `A password reset email has been sent to ${accountEmail.value}. Check your email and reset your password there.`
  }
}

watch(dialogOpen, async (open) => {
  if (!open) return
  nowMs.value = Date.now()
  localError.value = ''
  error.value = ''
  if (!accountEmail.value) {
    sentNotice.value = ''
    localError.value = 'No email address is linked to this Frost account.'
    return
  }
  if (cooldownSeconds.value > 0) {
    sentNotice.value = `A password reset email was already sent to ${accountEmail.value}. Check your email and reset your password there.`
    return
  }
  sentNotice.value = ''
  await onSendResetEmail()
})

onMounted(() => {
  cooldownTimer = setInterval(() => {
    if (passwordResetCooldownUntil.value > nowMs.value) {
      nowMs.value = Date.now()
    }
  }, 1000)
})

onUnmounted(() => {
  if (cooldownTimer) clearInterval(cooldownTimer)
})

function closeDialog() {
  if (loading.value) return
  dialogOpen.value = false
}
</script>

<style scoped>
.oc-pw-dialog {
  background: var(--oc-page-elevated, #151c22);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.12));
  border-radius: calc(16px * var(--oc-radius-scale, 1));
  box-shadow: var(--surface-shadow, 0 24px 48px -12px rgba(0, 0, 0, 0.68));
  color: var(--oc-text, #d5dbff);
  font-family: var(--oc-font-sans, 'Inter', sans-serif);
}

.oc-pw-dialog__accent {
  height: 3px;
  width: 100%;
  background: linear-gradient(90deg, var(--oc-brand, #2b4bff), var(--oc-brand-text, #93a8ff));
}

.oc-pw-dialog__icon {
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.20));
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.10));
  color: var(--oc-brand-text, #93a8ff);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.oc-pw-close {
  width: 32px;
  height: 32px;
  border-radius: calc(8px * var(--oc-radius-scale, 1));
  border: 0;
  background: transparent;
  color: var(--oc-text-secondary, #8a91a6);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.oc-pw-close:hover:not(:disabled) {
  background: var(--oc-ghost-hover, rgba(255, 255, 255, 0.12));
  color: var(--oc-text, #ffffff);
}

.oc-pw-divider {
  height: 1px;
  background: var(--oc-border, rgba(255, 255, 255, 0.10));
}

.oc-pw-account-card {
  padding: 0.7rem 0.9rem;
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  background: var(--oc-card, #1a2229);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.10));
}

.oc-pw-alert {
  display: flex;
  align-items: flex-start;
  gap: 0.55rem;
  padding: 0.75rem 0.9rem;
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  font-size: 0.78rem;
  line-height: 1.5;
  font-weight: 500;
}

.oc-pw-alert--error {
  background: rgba(239, 68, 68, 0.13);
  border: 1px solid rgba(239, 68, 68, 0.36);
  color: #fca5a5;
}

:global(html:not(.dark)) .oc-pw-alert--error {
  color: #b91c1c;
}

.oc-pw-alert--success {
  background: rgba(16, 185, 129, 0.14);
  border: 1px solid rgba(16, 185, 129, 0.36);
  color: #6ee7b7;
}

:global(html:not(.dark)) .oc-pw-alert--success {
  color: #047857;
}

.oc-pw-btn-lg,
.oc-pw-btn-md {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  font-weight: 600;
}

.oc-pw-btn-lg {
  height: 42px;
  font-size: 0.87rem;
}

.oc-pw-btn-md {
  height: 38px;
  font-size: 0.81rem;
}

.oc-pw-btn-lg:disabled,
.oc-pw-btn-md:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
</style>
