<template>
  <v-dialog
    v-model="isShown"
    :width="500"
    :persistent="true"
    transition="fade-transition"
  >
    <v-card data-testid="launch-profile-prompt" class="relative select-none rounded-2xl">
      <v-btn
        v-shared-tooltip="() => t('unauthenticatedWarning.cancel')"
        icon="close"
        variant="text"
        density="comfortable"
        size="small"
        class="absolute right-3 top-3 z-1"
        @click="onCancel"
      />
      <div class="flex flex-col items-center px-8 pb-4 pt-8 text-center">
        <v-avatar
          color="primary"
          variant="tonal"
          size="64"
          rounded="xl"
          class="mb-4"
        >
          <v-icon size="32" color="primary">
            person_add
          </v-icon>
        </v-avatar>
        <h3 class="mb-2 text-xl font-bold">
          Create a Minecraft Profile
        </h3>
        <p class="max-w-prose text-sm opacity-70 leading-relaxed">
          You need a Minecraft profile before launching. Sign in with Microsoft or create a Cracked (Offline) profile.
        </p>
      </div>

      <div class="px-8 pb-6">
        <v-btn
          data-testid="launch-profile-microsoft"
          color="primary"
          variant="flat"
          rounded="pill"
          size="large"
          block
          class="mb-3 font-semibold"
          :disabled="creatingOffline"
          @click="onMicrosoftLogin"
        >
          <v-icon start>verified_user</v-icon>
          Microsoft Account
        </v-btn>

        <div class="my-3 flex items-center gap-3">
          <v-divider />
          <span class="text-xs uppercase tracking-wider opacity-60">or Cracked / Offline</span>
          <v-divider />
        </div>

        <form class="flex flex-col gap-2" @submit.prevent="onCreateOfflineAndLaunch">
          <v-text-field
            v-model="offlineUsername"
            data-testid="launch-profile-offline-input"
            label="Cracked Username (3–16 chars)"
            placeholder="e.g. FrostPlayer"
            prepend-inner-icon="person"
            variant="outlined"
            density="comfortable"
            rounded="lg"
            hide-details="auto"
            :error-messages="offlineError ? [offlineError] : []"
            :disabled="creatingOffline"
          />
          <v-btn
            data-testid="launch-profile-offline-submit"
            type="submit"
            color="secondary"
            variant="tonal"
            rounded="pill"
            size="large"
            block
            class="mt-1 font-semibold"
            :loading="creatingOffline"
          >
            <v-icon start>play_arrow</v-icon>
            Create Cracked Profile &amp; Launch
          </v-btn>
        </form>
      </div>
    </v-card>
  </v-dialog>
</template>

<script lang="ts">
export const AppUnauthenticatedWarningDialogKey = 'unauthenticated-warning'

export interface UnauthenticatedWarningParameter {
  /**
   * Invoked when the user creates/selects a profile and the launch flow should proceed.
   */
  onPlay?: () => void
  /**
   * Invoked when the user cancels. The launch flow is aborted.
   */
  onCancel?: () => void
}
</script>

<script lang="ts" setup>
import { ref } from 'vue'
import { AUTHORITY_DEV, AUTHORITY_MICROSOFT, UserServiceKey } from '@xmcl/runtime-api'
import { useDialog } from '@/composables/dialog'
import { kLaunchButton } from '@/composables/launchButton'
import { useService } from '@/composables/service'
import { kUserContext } from '@/composables/user'
import { useUserMenuControl } from '@/composables/userMenu'
import { vSharedTooltip } from '@/directives/sharedTooltip'
import { injection } from '@/util/inject'

const { t } = useI18n()
const { isShown, hide, show, parameter } = useDialog<UnauthenticatedWarningParameter>(
  AppUnauthenticatedWarningDialogKey,
)
const userMenu = useUserMenuControl()
const { users, select } = injection(kUserContext)
const { login } = useService(UserServiceKey)
const { usePreclickListener } = injection(kLaunchButton)

const offlineUsername = ref('')
const offlineError = ref('')
const creatingOffline = ref(false)

// Intercept the launch flow when no Minecraft profile exists yet.
// Rejecting aborts the launch; resolving continues launching immediately.
usePreclickListener(() => {
  if (users.value.length > 0) return
  offlineError.value = ''
  return new Promise<void>((resolve, reject) => {
    show({
      onPlay: resolve,
      onCancel: () => reject(new Error('UnauthenticatedLaunchCancelled')),
    })
  })
})

const onCancel = () => {
  parameter.value?.onCancel?.()
  hide()
}

const onMicrosoftLogin = () => {
  window.localStorage.setItem('loginLastAuthAuthority', AUTHORITY_MICROSOFT)
  parameter.value?.onCancel?.()
  hide()
  userMenu.show('login')
}

const onCreateOfflineAndLaunch = async () => {
  const name = offlineUsername.value.trim()
  if (!/^[a-zA-Z0-9_]{3,16}$/.test(name)) {
    offlineError.value = 'Use 3–16 characters: letters, numbers, or underscore (_).'
    return
  }
  creatingOffline.value = true
  offlineError.value = ''
  try {
    const profile = await login({
      username: name,
      password: '',
      authority: AUTHORITY_DEV,
      properties: {
        mode: '',
        uuid: '',
      },
    })
    select(profile.id)
    parameter.value?.onPlay?.()
    hide()
  } catch (e) {
    offlineError.value = e instanceof Error ? e.message : 'Failed to create cracked profile.'
  } finally {
    creatingOffline.value = false
  }
}
</script>
