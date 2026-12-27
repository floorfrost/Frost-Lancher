<template>
  <SettingCard>
    <!-- Frost Launcher Account -->
    <SettingItem
      data-testid="setting-frost-account"
      :description="frostUser ? `${frostUser.displayName ? frostUser.displayName + ' · ' : ''}${frostUser.email ?? 'Signed in'}` : 'Not signed in'"
    >
      <template #title>
        <v-icon start size="small" color="primary">ac_unit</v-icon>
        Frost Launcher Account
        <v-chip
          v-if="frostUser && !frostUser.emailVerified"
          size="x-small"
          color="warning"
          variant="tonal"
          class="ml-2 font-weight-bold"
        >
          Unverified
        </v-chip>
      </template>
      <template #action>
        <div class="flex items-center gap-2">
          <v-btn
            v-if="frostUser && !frostUser.emailVerified"
            data-testid="setting-frost-verify-email"
            color="primary"
            variant="tonal"
            :loading="authLoading"
            @click="onVerifyExistingEmail"
          >
            <v-icon start size="small">mark_email_read</v-icon>
            Verify Email
          </v-btn>
          <v-btn
            v-if="frostUser"
            data-testid="setting-frost-signout"
            color="error"
            variant="tonal"
            @click="signOutFrost()"
          >
            <v-icon start size="small">logout</v-icon>
            Sign Out
          </v-btn>
        </div>
      </template>
    </SettingItem>

    <template v-if="frostUser && frostUser.email">
      <v-divider class="my-2" />
      <SettingItem
        id="setting-frost-change-password"
        data-testid="setting-frost-change-password"
        description="Send a password reset email directly to your Frost account email address"
      >
        <template #title>
          <v-icon start size="small" color="primary">lock_reset</v-icon>
          Change Password
        </template>
        <template #action>
          <v-btn
            data-testid="setting-frost-change-password-btn"
            color="primary"
            variant="tonal"
            @click="changePasswordDialogOpen = true"
          >
            <v-icon start size="small">key</v-icon>
            Change Password
          </v-btn>
        </template>
      </SettingItem>
      <FrostChangePasswordDialog v-model="changePasswordDialogOpen" />
    </template>

    <!-- Owner Admin: Share Updates -->
    <template v-if="isAdmin">
      <v-divider class="my-3" />
      <SettingItem
        data-testid="setting-share-updates"
        description="Send a live update popup with title, description, and image to all Frost Launcher users"
      >
        <template #title>
          <v-icon start size="small" color="primary">campaign</v-icon>
          Share Updates
          <v-chip size="x-small" color="primary" variant="tonal" class="ml-2 font-weight-bold">
            Admin
          </v-chip>
        </template>
        <template #action>
          <v-btn
            data-testid="setting-share-updates-btn"
            color="primary"
            variant="tonal"
            @click="showShareUpdateDialog()"
          >
            <v-icon start size="small">campaign</v-icon>
            Share Updates
          </v-btn>
        </template>
      </SettingItem>

      <v-divider class="my-3" />
      <SettingItem
        id="setting-partner-servers"
        data-testid="setting-partner-servers"
        :description="partnerServersSummary"
      >
        <template #title>
          <v-icon start size="small" color="amber">workspace_premium</v-icon>
          Add Partner Servers
          <v-chip size="x-small" color="primary" variant="tonal" class="ml-2 font-weight-bold">
            Admin
          </v-chip>
        </template>
        <template #action>
          <v-btn
            data-testid="setting-partner-servers-btn"
            color="primary"
            variant="tonal"
            @click="showPartnerServersDialog()"
          >
            <v-icon start size="small">dns</v-icon>
            Add Partner Servers
          </v-btn>
        </template>
      </SettingItem>
    </template>

    <v-divider class="my-3" />

    <!-- Language Selection -->
    <SettingItemSelect
      v-model="selectedLocale"
      icon="language"
      :title="t('setting.language')"
      :description="t('setting.languageDescription')"
      :items="locales"
    />

    <v-divider class="my-3" />

    <!-- Data Directory -->
    <SettingItem :description="errorText || root" :title-class="`${errorText ? 'error--text' : ''}`" long-action>
      <template #title>
        <v-icon start size="small" :color="errorText ? 'error' : 'primary'">folder</v-icon>
        {{ t("setting.location") }}
      </template>
      <template #action>
        <div class="flex gap-2 justify-end">
          <v-btn color="primary" @click="onMigrateFromOther">
            <v-icon start size="small">local_shipping</v-icon>
            {{ t("setting.migrateFromOther") }}
          </v-btn>
          <v-btn color="primary" @click="browseRootDir">
            <v-icon start size="small">edit</v-icon>
            {{ t("setting.browseRoot") }}
          </v-btn>
          <v-btn color="primary" @click="showGameDirectory()">
            <v-icon start size="small">folder_open</v-icon>
            {{ t("setting.showRoot") }}
          </v-btn>
        </div>
      </template>
    </SettingItem>

    <v-divider class="my-3" />

    <!-- Privacy & Telemetry -->
    <SettingItemSwitcher
      v-model="disableTelemetry"
      :title="t('setting.disableTelemetry')"
      :description="t('setting.disableTelemetryDescription')"
      icon="privacy_tip"
    />

    <!-- GPU Optimization (Windows/Linux only) -->
    <template v-if="env?.os === 'linux' || env?.os === 'windows'">
      <v-divider class="my-3" />
      <SettingItemSwitcher
        v-model="enableDedicatedGPUOptimization"
        :title="t('setting.enableDedicatedGPUOptimization')"
        :description="t('setting.enableDedicatedGPUOptimizationDescription')"
        icon="memory"
      />
    </template>

    <!-- Discord Presence -->
    <v-divider class="my-3" />
    <SettingItemSwitcher
      v-model="enableDiscord"
      :title="t('setting.enableDiscord')"
      :description="t('setting.enableDiscordDescription')"
      icon="discord"
    />

    <!-- Developer Mode -->
    <v-divider class="my-3" />
    <SettingItemSwitcher
      v-model="developerMode"
      data-testid="developer-mode"
      :title="t('setting.developerMode')"
      :description="t('setting.developerModeDescription')"
      icon="code"
    >
      <v-chip v-if="developerMode" size="x-small" color="warning" class="ml-2">{{ t('setting.devModeLabel') }}</v-chip>
    </SettingItemSwitcher>

    <!-- Streamer Mode -->
    <v-divider class="my-3" />
    <SettingItemSwitcher
      v-model="streamerMode"
      :title="t('setting.streamerMode')"
      :description="t('setting.streamerModeDescription')"
      icon="videocam"
    />

    <!-- Big Picture Mode (only visible when a gamepad is connected) -->
    <template v-if="gamepadConnected">
      <v-divider class="my-3" />
      <SettingItem :title="t('bigPicture.title')" :description="t('bigPicture.description')">
        <template #title>
          <v-icon start size="small" color="primary">tv</v-icon>
          {{ t('bigPicture.title') }}
        </template>
        <template #action>
          <v-btn
            color="primary"
            data-testid="enter-big-picture-btn"
            @click="enterBigPicture"
          >
            <v-icon start size="small">sports_esports</v-icon>
            {{ t('bigPicture.enter') }}
          </v-btn>
        </template>
      </SettingItem>

      <SettingItemSwitcher
        v-model="bigPictureDefaultLaunch"
        :title="t('bigPicture.launchByDefault')"
        :description="t('bigPicture.launchByDefaultHint')"
        icon="login"
      />

      <SettingItemSwitcher
        v-model="bigPictureAutoOnGamepad"
        :title="t('bigPicture.autoOnGamepad')"
        :description="t('bigPicture.autoOnGamepadHint')"
        icon="sports_esports"
      />
    </template>

    <!-- Quick Action Shortcut -->
    <v-divider class="my-3" />
    <SettingItemHotkey
      v-model="quickActionShortcut"
      :title="t('commandPalette.open')"
      :description="quickActionShortcutHint"
      icon="search"
    />

    <v-divider class="my-3" />

    <SettingItemSelect
      :model-value="replaceNative === false ? '' : replaceNative"
      icon="swap_horiz"
      :title="t('setting.replaceNative')"
      :description="t('setting.replaceNativeDescription')"
      :items="replaceNativeItems"
      @update:model-value="replaceNative = !$event ? false : $event"
    />

    <v-divider class="my-3" />

    <SettingItem id="agent-settings" :title="t('setting.aiAgentApiKey')" :description="t('setting.aiAgentApiKeyDescription')">
        <template #title>
          <v-icon start size="small" color="primary">key</v-icon>
          {{ t('setting.aiAgentApiKey') }}
          <v-chip size="x-small" color="primary" class="ml-2">
            Google Gemini
          </v-chip>
          <v-chip v-if="agentConfigured" size="x-small" color="success" class="ml-2">
            <v-icon start size="x-small">check_circle</v-icon>
            {{ t('setting.aiAgentApiKeySaved') }}
          </v-chip>
        </template>
        <template #action>
          <v-text-field
            data-testid="agent-api-key"
            :model-value="agentApiKey"
            :type="showAgentApiKey ? 'text' : 'password'"
            variant="outlined"
            density="compact"
            class="setting-item-input"
            hide-details="auto"
            :error-messages="agentSettingsError"
            :placeholder="agentConfigured ? t('setting.aiAgentApiKeyStored') : 'Google Gemini API Key'"
            :loading="clearingAgentKey"
            @update:model-value="onUpdateAgentApiKey($event ?? '')"
          >
            <template #append-inner>
              <!-- The stored key is never read back, so the toggle only has
                   something to reveal while the user is typing a new one. -->
              <v-btn v-if="agentApiKey" icon variant="text" size="small" @click="showAgentApiKey = !showAgentApiKey">
                <v-icon>{{ showAgentApiKey ? 'visibility_off' : 'visibility' }}</v-icon>
              </v-btn>
              <!-- Stands in for the built-in `clearable` affordance, which only
                   appears while the field holds text and so could never reach a
                   saved key (the field is empty once the key is stored). -->
              <v-btn
                v-if="agentApiKey || agentConfigured"
                data-testid="agent-api-key-clear"
                icon
                variant="text"
                size="small"
                :disabled="clearingAgentKey"
                :title="t('setting.aiAgentApiKeyClear')"
                @click="onClearAgentApiKey"
              >
                <v-icon>close</v-icon>
              </v-btn>
            </template>
          </v-text-field>
        </template>
    </SettingItem>

    <v-divider class="my-3" />

    <SettingItem :title="t('setting.aiAgentModel')" :description="t('setting.aiAgentModelDescription')">
        <template #title>
          <v-icon start size="small" color="primary">tune</v-icon>
          {{ t('setting.aiAgentModel') }}
        </template>
        <template #action>
          <v-text-field
            v-model="agentModel"
            variant="outlined"
            density="compact"
            class="setting-item-input"
            hide-details
            placeholder="Frost Agent"
          />
        </template>
    </SettingItem>
  </SettingCard>
</template>

<script lang="ts" setup>
import FrostChangePasswordDialog from '@/components/FrostChangePasswordDialog.vue'
import SettingCard from '@/components/SettingCard.vue'
import SettingItem from '@/components/SettingItem.vue'
import SettingItemSelect from '@/components/SettingItemSelect.vue'
import SettingItemSwitcher from '@/components/SettingItemSwitcher.vue'
import SettingItemHotkey from '@/components/SettingItemHotkey.vue'
import { kCriticalStatus } from '@/composables/criticalStatus'
import { useGetDataDirErrorText } from '@/composables/dataRootErrors'
import { kEnvironment } from '@/composables/environment'
import { injection } from '@/util/inject'
import { formatShortcutDisplay } from '@/util/shortcut'
import { BUILTIN_AGENT_ENDPOINT, BUILTIN_AGENT_MODEL } from '@xmcl/runtime-api'
import { useDialog } from '../composables/dialog'
import { useAgentSettings } from '../composables/agent/settings'
import { useGameDirectory, useSettings } from '../composables/setting'
import { useBigPicture } from '@/composables/bigPicture'
import { useGamepad } from '@/composables/gamepad'
import { useFrostAuth } from '@/composables/frostAuth'
import { useNotifier } from '@/composables/notifier'
import { ShareOwnerUpdateDialogKey } from '@/composables/ownerUpdates'
import {
  PartnerServersDialogKey,
  formatPartnerServerAddress,
  usePartnerServers,
} from '@/composables/partnerServers'

const {
  frostUser,
  isAdmin,
  loading: authLoading,
  verificationMessage: authVerificationMessage,
  error: authError,
  sendVerificationForCurrentUser,
  checkEmailVerification,
  signOutFrost,
} = useFrostAuth()
const { notify } = useNotifier()

async function onVerifyExistingEmail() {
  const alreadyVerified = await checkEmailVerification({ silent: true })
  if (alreadyVerified && frostUser.value?.emailVerified) {
    notify({ level: 'success', title: 'Email verified' })
    return
  }
  const sent = await sendVerificationForCurrentUser()
  if (sent) {
    notify({
      level: 'info',
      title: 'Verification email sent',
      body: authVerificationMessage.value || 'Open the verification link in your inbox.',
    })
  } else if (authError.value) {
    notify({
      level: 'error',
      title: 'Could not send verification email',
      body: authError.value,
    })
  }
}
const { show: showShareUpdateDialog } = useDialog(ShareOwnerUpdateDialogKey)
const { show: showPartnerServersDialog } = useDialog(PartnerServersDialogKey)
const { activePartnerServers } = usePartnerServers()
const changePasswordDialogOpen = ref(false)

const partnerServersSummary = computed(() => {
  const active = activePartnerServers.value
  if (active.length === 0) {
    return 'Add and manage Partner Minecraft servers synced to the Servers page and Frost Client'
  }
  const preview = active.slice(0, 2).map((s) => `${s.name} (${formatPartnerServerAddress(s)})`).join(', ')
  const extra = active.length > 2 ? ` +${active.length - 2} more` : ''
  return `Synced to Servers & Frost Client: ${preview}${extra}`
})

const {
  enterBigPicture,
  defaultLaunch: bigPictureDefaultLaunch,
  autoOnGamepad: bigPictureAutoOnGamepad,
} = useBigPicture()
const { hasEverConnectedGamepad, connected: gamepadConnected } = useGamepad()

const { isNoEmptySpace, invalidGameDataPath } = injection(kCriticalStatus)
const getDirErroText = useGetDataDirErrorText()
const errorText = computed(() => isNoEmptySpace.value ? t('errors.DiskIsFull') : invalidGameDataPath.value ? getDirErroText(invalidGameDataPath.value) : undefined)
const env = injection(kEnvironment)
const {
  streamerMode,
  developerMode,
  selectedLocale,
  replaceNative,
  disableTelemetry,
  enableDiscord,
  quickActionShortcut,
  locales: rawLocales,
  enableDedicatedGPUOptimization,
} = useSettings()
const { t } = useI18n()
const quickActionShortcutHint = computed(() => t('commandPalette.openHint', { shortcut: formatShortcutDisplay(quickActionShortcut.value || '') }))
const locales = computed(() => rawLocales.value.map(({ locale, name }) => ({ text: name, value: locale })))
const replaceNativeItems = computed(() => [
  {
    text: t('shared.disable'),
    value: '',
  },
  {
    text: t('setting.replaceNatives.legacy'),
    value: 'legacy-only',
  },
  {
    text: t('setting.replaceNatives.all'),
    value: 'all',
  },
])
const {
  apiKey: agentApiKey,
  endpoint: agentEndpoint,
  model: agentModel,
  configured: agentConfigured,
  mode: agentProviderMode,
  error: agentSettingsError,
  resolvedEndpoint: agentResolvedEndpoint,
  resolvedModel: agentResolvedModel,
  updateApiKey: updateAgentApiKey,
  clearApiKey: clearAgentApiKey,
} = useAgentSettings()
const showAgentApiKey = ref(false)
// Re-hide the key when the field empties (provider switch, or the user cleared it)
// so the next key typed does not start out visible.
watch(agentApiKey, value => {
  if (!value) showAgentApiKey.value = false
})

watch(agentEndpoint, val => {
  if (!val) {
    agentEndpoint.value = BUILTIN_AGENT_ENDPOINT
  }
}, { immediate: true })

function onUpdateAgentApiKey(val: string) {
  if (!agentEndpoint.value) {
    agentEndpoint.value = BUILTIN_AGENT_ENDPOINT
  }
  if (!agentModel.value) {
    agentModel.value = BUILTIN_AGENT_MODEL
  }
  updateAgentApiKey(val)
}

const clearingAgentKey = ref(false)
/** Clear the field and forget whatever key is stored for the current provider. */
async function onClearAgentApiKey() {
  clearingAgentKey.value = true
  try {
    await clearAgentApiKey()
  } finally {
    clearingAgentKey.value = false
  }
}

const { show } = useDialog('migration')
const { root, showGameDirectory } = useGameDirectory()
async function browseRootDir() {
  show()
}

const { show: onMigrateFromOther } = useDialog('migrate-wizard')

</script>

<style scoped>
:deep(.transparent-list) {
  background: transparent !important;
}

.v-list-item {
  min-height: 64px;
}

.v-list-item__action {
  align-self: center;
}

.setting-item-input {
  min-width: 320px;
  max-width: 460px;
}
</style>
