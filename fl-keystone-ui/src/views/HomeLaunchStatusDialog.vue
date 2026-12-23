<template>
  <v-dialog
    v-model="isShown"
    :width="javaIssue ? 560 : 450"
    transition="fade-transition"
    content-class="elevation-0"
    :content-props="{
      class: 'oc-launch-overlay',
      style: { '--surface-dialog-radius': 'calc(14px * var(--oc-radius-scale, 1))' },
    }"
  >
    <div
      data-testid="launch-status-dialog"
      class="oc-launch-dialog flex flex-col overflow-hidden select-none"
      :class="{ 'is-animated': animateAllowed }"
    >
      <!-- Header for Exit Confirmation or Java Diagnostics -->
      <header
        v-if="exiting || javaIssue"
        class="oc-launch-dialog__header flex items-center justify-between gap-3 px-5 py-4"
      >
        <div class="flex items-center gap-3 min-w-0">
          <div
            class="oc-launch-dialog__emblem shrink-0"
            :class="exiting ? 'is-danger' : 'is-warning'"
            aria-hidden="true"
          >
            <v-icon size="20">
              {{ exiting ? 'exit_to_app' : 'warning' }}
            </v-icon>
          </div>
          <div class="min-w-0">
            <h2 class="text-[15px] font-semibold leading-snug text-[var(--oc-text)] truncate">
              {{ exiting ? t('launchStatus.exit') : (javaHints[0] || t('launch.launch')) }}
            </h2>
            <p class="mt-0.5 text-xs text-[var(--oc-text-secondary)] truncate">
              {{ instanceTitle }} · {{ instanceSubtitle }}
            </p>
          </div>
        </div>

        <button
          type="button"
          class="oc-btn-ghost h-8 w-8 inline-flex items-center justify-center cursor-pointer shrink-0"
          :aria-label="t('shared.close')"
          @click="onCancel"
        >
          <v-icon size="18">close</v-icon>
        </button>
      </header>

      <!-- Instance Artwork Banner for Post-Launch Loading -->
      <header
        v-else
        class="oc-launch-hero relative h-[108px] w-full shrink-0 overflow-hidden"
      >
        <img
          :src="instanceArtworkUrl"
          :alt="instanceTitle"
          class="oc-launch-hero__img absolute inset-0 h-full w-full object-cover"
        >
        <div class="oc-launch-hero__scrim absolute inset-0" aria-hidden="true" />

        <div class="relative z-1 flex h-full flex-col justify-end p-4">
          <div class="flex items-center gap-3 min-w-0">
            <div class="oc-launch-hero__icon shrink-0 flex items-center justify-center overflow-hidden">
              <img
                :src="instanceIconUrl"
                :alt="instanceTitle"
                class="h-7 w-7 object-contain"
              >
            </div>
            <div class="min-w-0">
              <div class="text-[17px] font-bold leading-tight text-white truncate">
                {{ instanceTitle }}
              </div>
              <div class="mt-0.5 text-xs font-medium text-white/75 truncate">
                {{ instanceSubtitle }}
              </div>
            </div>
          </div>
        </div>
      </header>

      <!-- Main Body: OneClient Loader or Java Diagnostics -->
      <div class="oc-launch-dialog__body flex flex-col">
        <AppLoadingCircular
          v-if="launching || !windowReady || javaIssue"
          :texts="launchingSteps"
          :secondary-hint="launchingStatus !== ''"
          :hint="hint"
          :is-java-issue="!!javaIssue"
        >
          <template v-if="!javaIssue">
            <Transition :name="animateAllowed ? 'oc-launch-text' : ''" mode="out-in">
              <p
                :key="activeStepLabel"
                class="m-0 max-w-[368px] px-2 text-center text-[13.5px] font-semibold leading-snug text-[var(--oc-text)]"
              >
                <span
                  class="oc-status-dot mr-2 inline-block h-2 w-2 align-[1px] bg-[var(--oc-brand)]"
                  :class="{ 'is-animated': animateAllowed }"
                  aria-hidden="true"
                />
                <span>{{ activeStepLabel }}</span>
              </p>
            </Transition>
            <div
              v-if="hint"
              class="mt-1.5 text-xs font-medium text-[var(--oc-text-secondary)]"
            >
              {{ hint }}...
            </div>
          </template>

          <div
            v-else
            class="flex flex-col items-center justify-center gap-1.5 px-2"
          >
            <div class="text-sm font-semibold text-[var(--oc-text)]">
              {{ javaHints[0] }}
            </div>
            <p
              v-if="javaHints[1]"
              class="m-0 max-w-[440px] text-xs leading-relaxed text-[var(--oc-text-secondary)]"
            >
              {{ javaHints[1] }}
            </p>
          </div>
        </AppLoadingCircular>

        <div
          v-if="showElyByWarning && !javaIssue"
          class="oc-launch-warning mx-5 mb-4 flex items-start gap-2.5 px-3.5 py-2.5 text-xs"
        >
          <v-icon size="16" color="warning" class="shrink-0 mt-0.5">warning</v-icon>
          <span class="leading-relaxed text-[var(--oc-text)]">
            {{ t('launchStatus.elyByWarning') }}
          </span>
        </div>
      </div>

      <!-- Action Footer -->
      <footer
        v-if="exiting || javaIssue || refreshUserTimeout || authLibTimeout"
        class="oc-launch-dialog__footer flex items-center justify-end gap-2 px-5 py-3"
      >
        <button
          v-if="exiting || javaIssue"
          type="button"
          class="oc-btn-ghost h-9 px-3.5 text-xs font-medium cursor-pointer mr-auto"
          @click="onCancel"
        >
          {{ t('shared.cancel') }}
        </button>

        <template v-if="exiting">
          <button
            type="button"
            class="oc-btn-danger-soft h-9 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            @click="onKill"
          >
            <v-icon size="15">exit_to_app</v-icon>
            <span>{{ t('shared.yes') }}</span>
          </button>
          <button
            type="button"
            class="oc-btn-danger h-9 px-4 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            @click="onForceKill"
          >
            <v-icon size="15">dangerous</v-icon>
            <span>{{ t('launch.forceKill') }}</span>
          </button>
        </template>

        <template v-if="javaIssue && !selected">
          <button
            v-if="javaIssue !== 'missing'"
            type="button"
            class="oc-btn-secondary h-9 px-3.5 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            @click="onLaunchAnyway"
          >
            <v-icon size="15">play_arrow</v-icon>
            <span>{{ t('launch.launchAnyway') }}</span>
          </button>
          <button
            v-if="status?.preferredJava"
            type="button"
            class="oc-btn-primary h-9 px-4 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            @click="selectLocalJava"
          >
            <v-icon size="15">play_arrow</v-icon>
            <span>
              {{ t('HomeJavaIssueDialog.optionSwitch.name', {
                version: status?.javaVersion ? status.javaVersion.majorVersion : '' }) }}
            </span>
          </button>
        </template>

        <button
          v-if="refreshUserTimeout"
          type="button"
          class="oc-btn-secondary h-9 px-3.5 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          @click="skipRefresh()"
        >
          <v-icon size="15">skip_next</v-icon>
          <span>{{ t('shared.skipForNow') }}</span>
        </button>

        <button
          v-if="authLibTimeout"
          type="button"
          class="oc-btn-secondary h-9 px-3.5 text-xs font-medium cursor-pointer"
          @click="skipAuthLib()"
        >
          {{ t('shared.skipForNow') }}
        </button>
      </footer>

      <footer
        v-else
        class="oc-launch-dialog__footer flex items-center justify-between gap-3 px-5 py-2.5"
      >
        <img
          :src="isDark ? frostLogoDark : frostLogoLight"
          alt="Frost Launcher"
          class="h-4 w-auto object-contain opacity-75 select-none"
        >
        <button
          type="button"
          data-testid="launch-status-close"
          class="oc-btn-ghost h-8 px-3 text-xs font-medium cursor-pointer"
          @click="onCancel"
        >
          {{ t('shared.close') }}
        </button>
      </footer>
    </div>
  </v-dialog>
</template>

<script lang="ts" setup>
import { useMediaQuery } from '@vueuse/core'
import frostLogoDark from '@/assets/frost-logo-dark.png'
import frostLogoLight from '@/assets/frost-logo-light.png'
import AppLoadingCircular from '@/components/AppLoadingCircular.vue'
import { useService } from '@/composables'
import { kInstance } from '@/composables/instance'
import { useInstanceCardBackgrounds } from '@/composables/instanceBackgroundPresets'
import { kInstanceJava } from '@/composables/instanceJava'
import { kInstanceJavaDiagnose, type InstanceJavaIssue } from '@/composables/instanceJavaDiagnose'
import { kInstanceLaunch } from '@/composables/instanceLaunch'
import { formatInstanceSubtitle } from '@/composables/oneClientLayout'
import { useOneClientTheme } from '@/composables/oneClientTheme'
import { kSettingsState } from '@/composables/setting'
import { kTheme } from '@/composables/theme'
import { kUserContext } from '@/composables/user'
import { getInstanceIcon } from '@/util/favicon'
import { injection } from '@/util/inject'
import { InstanceServiceKey } from '@xmcl/runtime-api'
import { useDialog } from '../composables/dialog'
import { LaunchStatusDialogKey } from '../composables/launch'

const { t } = useI18n()
const { launching, windowReady, kill, launchingStatus, launch, skipRefresh, skipAuthLib } = injection(kInstanceLaunch)
const { bypass } = injection(kInstanceJavaDiagnose)
const { userProfile } = injection(kUserContext)
const { state: settings } = injection(kSettingsState)
const { instance, path } = injection(kInstance)
const { isDark } = injection(kTheme)
const { animationsEnabled } = useOneClientTheme()
const prefersReduced = useMediaQuery('(prefers-reduced-motion: reduce)')
const { getCardBackgroundUrl } = useInstanceCardBackgrounds()

const animateAllowed = computed(() => animationsEnabled.value && !prefersReduced.value)

const exiting = ref(false)
const selected = ref(false)
const javaIssue = ref<InstanceJavaIssue | undefined>()
const isSlowLaunch = ref(false)

let slowTimer: ReturnType<typeof setTimeout> | undefined
let refreshTimeoutTimer: ReturnType<typeof setTimeout> | undefined
let authLibTimeoutTimer: ReturnType<typeof setTimeout> | undefined

function clearTimers() {
  if (slowTimer) {
    clearTimeout(slowTimer)
    slowTimer = undefined
  }
  if (refreshTimeoutTimer) {
    clearTimeout(refreshTimeoutTimer)
    refreshTimeoutTimer = undefined
  }
  if (authLibTimeoutTimer) {
    clearTimeout(authLibTimeoutTimer)
    authLibTimeoutTimer = undefined
  }
}

const isElyBy = computed(() => userProfile.value.authority.indexOf('authserver.ely.by') !== -1)
const disableElyByAuthlib = computed(() => instance.value.disableElybyAuthlib ?? settings.value?.globalDisableElyByAuthlib ?? false)
const showElyByWarning = computed(() => isElyBy.value && !disableElyByAuthlib.value && launching.value)

const instanceTitle = computed(() =>
  instance.value?.name || (instance.value?.runtime?.minecraft ? `Minecraft ${instance.value.runtime.minecraft}` : 'Minecraft'),
)
const instanceSubtitle = computed(() => formatInstanceSubtitle(instance.value))
const instanceArtworkUrl = computed(() => getCardBackgroundUrl(instance.value, true))
const instanceIconUrl = computed(() => getInstanceIcon(instance.value, undefined))

const { isShown, hide, parameter } = useDialog(LaunchStatusDialogKey, (param) => {
  exiting.value = !!param?.isKill
  javaIssue.value = param?.javaIssue
  isSlowLaunch.value = false
  if (slowTimer) clearTimeout(slowTimer)
  if (!param?.isKill && !param?.javaIssue) {
    slowTimer = setTimeout(() => {
      isSlowLaunch.value = true
    }, 4000)
  }
}, () => {
  clearTimers()
  exiting.value = false
  selected.value = false
  isSlowLaunch.value = false
  refreshUserTimeout.value = false
  authLibTimeout.value = false
  javaIssue.value = undefined
})

const { editInstance } = useService(InstanceServiceKey)
async function selectLocalJava() {
  selected.value = true
  if (status.value?.preferredJava) {
    const javaPath = status.value.preferredJava.path
    await editInstance({ instancePath: path.value, java: javaPath })
    await launch('client', {
      java: javaPath,
    })
  }
}

const refreshUserTimeout = ref(false)
const authLibTimeout = ref(false)
watch(launchingStatus, (newStat) => {
  if (refreshTimeoutTimer) {
    clearTimeout(refreshTimeoutTimer)
    refreshTimeoutTimer = undefined
  }
  if (newStat === 'refreshing-user') {
    refreshTimeoutTimer = setTimeout(() => {
      if (launchingStatus.value === 'refreshing-user') {
        refreshUserTimeout.value = true
      }
    }, 5000)
  } else {
    refreshUserTimeout.value = false
  }

  if (authLibTimeoutTimer) {
    clearTimeout(authLibTimeoutTimer)
    authLibTimeoutTimer = undefined
  }
  if (newStat === 'preparing-authlib') {
    authLibTimeoutTimer = setTimeout(() => {
      if (launchingStatus.value === 'preparing-authlib') {
        authLibTimeout.value = true
      }
    }, 5000)
  } else {
    authLibTimeout.value = false
  }
})

const hint = computed(() => launchingStatus.value === 'preparing-authlib'
  ? t('launchStatus.injectingAuthLib')
  : launchingStatus.value === 'assigning-memory'
    ? t('launchStatus.assigningMemory')
    : launchingStatus.value === 'refreshing-user'
      ? t('launchStatus.refreshingUser')
      : launchingStatus.value === 'spawning-process'
        ? t('launchStatus.spawningProcess')
        : '')

const { status } = injection(kInstanceJava)
const javaHints = computed(() => {
  const type = javaIssue.value
  if (!type) {
    return []
  }

  const stat = status.value
  if (!stat) {
    return []
  }

  if (type === 'invalid') {
    return [t('diagnosis.invalidJava.name')]
  }
  if (type === 'incompatible') {
    return [
      t('HomeJavaIssueDialog.incompatibleJava', { javaVersion: stat.java?.version ?? stat.javaPath ?? '' }),
      t('diagnosis.incompatibleJava.name', { version: stat.preference.requirement, javaVersion: stat.java?.version || '' }),
    ]
  }
  if (type === 'missing') {
    return [
      t('HomeJavaIssueDialog.missingJava'),
      t('HomeJavaIssueDialog.missingJavaHint'),
    ]
  }
  return []
})

const launchingSteps = computed(() => [
  t('launchStatus.launching'),
  4000,
  t('launchStatus.launchingSlow'),
])

const activeStepLabel = computed(() =>
  isSlowLaunch.value ? t('launchStatus.launchingSlow') : t('launchStatus.launching'),
)

const onKill = () => {
  kill()
  hide()
}
const onForceKill = () => {
  // gh #1395 — force-terminate the JVM process tree when graceful kill fails.
  kill('client', true)
  hide()
}
const onCancel = () => hide()

watch([isShown, windowReady, launching], ([shown, ready, isLaunching]) => {
  if (
    shown &&
    ready &&
    !isLaunching &&
    !exiting.value &&
    !javaIssue.value &&
    !parameter.value?.isKill &&
    !parameter.value?.javaIssue
  ) {
    hide()
  }
}, { flush: 'post' })

function onLaunchAnyway() {
  selected.value = true
  launch()
  bypass()
}

onUnmounted(clearTimers)
</script>

<style scoped>
.oc-launch-dialog {
  background: var(--oc-page, #11171c);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  border-radius: calc(14px * var(--oc-radius-scale, 1));
  box-shadow: 0 24px 60px -12px rgba(0, 0, 0, 0.65);
  color: var(--oc-text, #d5dbff);
}

.oc-launch-dialog.is-animated {
  animation: ocLaunchEnter 320ms cubic-bezier(0.215, 0.61, 0.355, 1) both;
}

.oc-launch-dialog__header {
  background: var(--oc-page-elevated, #151c22);
  border-bottom: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
}

.oc-launch-dialog__emblem {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: calc(10px * var(--oc-radius-scale, 1));
}

.oc-launch-dialog__emblem.is-warning {
  background: rgba(245, 158, 11, 0.14);
  color: #f59e0b;
}

.oc-launch-dialog__emblem.is-danger {
  background: rgba(244, 63, 94, 0.14);
  color: #f43f5e;
}

.oc-launch-hero {
  border-bottom: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
}

.oc-launch-hero__img {
  filter: saturate(1.12) contrast(1.04);
}

.oc-launch-dialog.is-animated .oc-launch-hero__img {
  animation: ocHeroDrift 14s ease-in-out infinite alternate;
}

.oc-launch-hero__scrim {
  background: linear-gradient(
    180deg,
    rgba(8, 12, 18, 0.24) 0%,
    rgba(8, 12, 18, 0.86) 100%
  );
}

.oc-launch-hero__icon {
  width: 38px;
  height: 38px;
  border-radius: calc(9px * var(--oc-radius-scale, 1));
  background: rgba(15, 23, 42, 0.58);
  border: 1px solid rgba(255, 255, 255, 0.18);
}

.oc-launch-dialog__body {
  background: var(--oc-page, #11171c);
}

.oc-launch-dialog__footer {
  background: var(--oc-page-elevated, #151c22);
  border-top: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
}

.oc-status-dot {
  border-radius: calc(9999px * min(1, var(--oc-radius-scale, 1)));
}

.oc-status-dot.is-animated {
  animation: ocDotPulse 1.6s ease-in-out infinite;
}

.oc-launch-warning {
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  border: 1px solid rgba(245, 158, 11, 0.35);
  background: rgba(245, 158, 11, 0.1);
}

.oc-btn-danger-soft {
  background: rgba(244, 63, 94, 0.12);
  color: #fb7185;
  border: 1px solid rgba(244, 63, 94, 0.32);
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  transition: background-color 0.14s ease, border-color 0.14s ease;
}

.oc-btn-danger-soft:hover {
  background: rgba(244, 63, 94, 0.2);
  border-color: rgba(244, 63, 94, 0.5);
}

.oc-btn-danger {
  background: #e11d48;
  color: #ffffff;
  border: 1px solid rgba(255, 255, 255, 0.16);
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  transition: background-color 0.14s ease;
}

.oc-btn-danger:hover {
  background: #be123c;
}

.oc-launch-text-enter-active,
.oc-launch-text-leave-active {
  transition:
    opacity 220ms cubic-bezier(0.215, 0.61, 0.355, 1),
    transform 220ms cubic-bezier(0.215, 0.61, 0.355, 1);
}

.oc-launch-text-enter-from {
  opacity: 0;
  transform: translate3d(0, 6px, 0);
}

.oc-launch-text-leave-to {
  opacity: 0;
  transform: translate3d(0, -6px, 0);
}

@keyframes ocLaunchEnter {
  from {
    opacity: 0;
    transform: translate3d(0, 14px, 0) scale(0.985);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

@keyframes ocHeroDrift {
  from {
    transform: scale(1);
  }
  to {
    transform: scale(1.06);
  }
}

@keyframes ocDotPulse {
  0%, 100% {
    opacity: 0.72;
    transform: scale(0.92);
  }
  50% {
    opacity: 1;
    transform: scale(1.1);
  }
}

@media (prefers-reduced-motion: reduce) {
  .oc-launch-dialog.is-animated,
  .oc-launch-dialog.is-animated .oc-launch-hero__img,
  .oc-status-dot.is-animated {
    animation: none !important;
  }
}
</style>
