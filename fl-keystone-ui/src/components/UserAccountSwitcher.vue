<template>
  <div
    class="user-account-switcher"
    :class="{ 'user-account-switcher--comfortable': comfortable }"
  >
    <v-menu
      v-model="userMenuOpen"
      :close-on-content-click="false"
      offset-y
      :min-width="comfortable ? 320 : 260"
    >
      <template #activator="{ props: menuProps }">
        <div
          v-bind="hasUsers ? menuProps : {}"
          v-glass-glow
          class="user-account-switcher__identity surface-card-row relative overflow-hidden flex items-center gap-3 rounded-2xl px-3 py-2.5"
          data-testid="me-user-switcher"
          role="button"
          tabindex="0"
          :aria-label="identityAriaLabel"
          :aria-haspopup="hasUsers ? 'menu' : 'dialog'"
          :aria-expanded="hasUsers ? userMenuOpen : undefined"
          @click="onIdentityClick"
          @keydown.enter.prevent="onIdentityActivate"
          @keydown.space.prevent="onIdentityActivate"
        >
          <span class="glass-spotlight-fx" aria-hidden="true" />
          <div class="relative z-10 flex-shrink-0 group/avatar">
            <div
              class="switcher-avatar-ring p-0.5 rounded-full"
              :class="currentUserExpired ? 'switcher-avatar-ring--expired' : 'switcher-avatar-ring--ok'"
            >
              <PlayerAvatar
                class="overflow-hidden rounded-full block"
                :src="gameProfile?.textures?.SKIN?.url"
                :dimension="avatarDimension"
              />
            </div>
            <span
              v-if="hasUsers"
              class="avatar-status-dot"
              :class="currentUserExpired ? 'bg-red-500 shadow-[0_0_8px_#ef4444]' : 'bg-emerald-400 shadow-[0_0_8px_#34d399]'"
              aria-hidden="true"
            />
            <button
              v-if="showRefresh && hasUsers"
              type="button"
              class="user-account-switcher__avatar-refresh absolute inset-0 rounded-full bg-black/55 flex items-center justify-center opacity-0 group-hover/avatar:opacity-100 transition-opacity cursor-pointer"
              :aria-label="t('shared.refresh')"
              :disabled="refreshingUser"
              @click.stop="onRefreshUser"
            >
              <v-icon size="18" color="white" aria-hidden="true" :class="{ 'animate-spin': refreshingUser }">refresh</v-icon>
            </button>
          </div>
          <div class="relative z-10 flex flex-col flex-grow min-w-0">
            <span class="font-bold truncate tracking-tight" :class="comfortable ? 'text-base' : 'text-sm'">
              {{ gameProfile?.name || t('login.login') }}
            </span>
            <div class="flex items-center gap-1.5 mt-0.5 min-w-0">
              <span
                class="inline-flex items-center gap-1 px-1.5 py-px rounded-md text-[10px] font-semibold truncate"
                :class="currentUserExpired
                  ? 'bg-red-500/15 text-error border border-red-400/25'
                  : 'bg-sky-500/15 text-sky-300 border border-sky-400/25'"
              >
                {{ currentUserExpired ? t('user.tokenExpired') : authorityLabel }}
              </span>
            </div>
          </div>
          <v-btn
            v-if="showInlineDelete && hasUsers"
            data-testid="accounts-delete"
            icon
            variant="text"
            size="small"
            color="error"
            class="relative z-10 flex-shrink-0 opacity-70 hover:opacity-100"
            :aria-label="t('userAccount.removeTitle')"
            :title="t('userAccount.removeTitle')"
            :loading="removingUser"
            @click.stop="openRemoveAccountDialog"
          >
            <v-icon size="18" aria-hidden="true">delete</v-icon>
          </v-btn>
          <v-icon size="18" class="relative z-10 flex-shrink-0 opacity-65" aria-hidden="true">
            {{ hasUsers ? (userMenuOpen ? 'expand_less' : 'expand_more') : 'login' }}
          </v-icon>
        </div>
      </template>

      <v-card class="overflow-hidden account-switcher-menu rounded-2xl border border-sky-400/20 shadow-2xl">
        <v-list density="compact" class="py-1.5 animate-stagger-in" bg-color="transparent" role="menu" :aria-label="t('userAccount.add')">
          <v-list-item
            v-for="entry of accountEntries"
            :key="entry.key"
            data-testid="account-item"
            :class="entry.isCurrent
              ? 'bg-primary/15 border border-primary/35 shadow-[0_0_16px_rgba(56,189,248,0.16)]'
              : 'hover:bg-white/[0.06] border border-transparent'"
            class="rounded-xl mx-1.5 my-0.5 transition-all"
            :aria-current="entry.isCurrent ? 'true' : undefined"
            @click="onSwitchAccount(entry)"
          >
            <template #prepend>
              <PlayerAvatar
                class="overflow-hidden rounded-full mr-3 ring-1 ring-white/15"
                :src="entry.profile?.textures?.SKIN?.url ?? ''"
                :dimension="32"
              />
            </template>
            <v-list-item-title class="text-sm font-semibold">
              {{ entry.profile?.name || entry.user.username }}
            </v-list-item-title>
            <v-list-item-subtitle class="text-xs" :class="isUserExpired(entry.user) ? 'text-error' : 'opacity-70'">
              {{ isUserExpired(entry.user) ? t('user.tokenExpired') : getExpiryLabel(entry.user) }}
            </v-list-item-subtitle>
            <template #append>
              <v-icon v-if="entry.isCurrent" size="16" color="primary" aria-hidden="true">check_circle</v-icon>
            </template>
          </v-list-item>
        </v-list>
        <v-divider class="border-white/10" />
        <div class="p-2 bg-white/[0.02]">
          <v-btn
            block
            data-testid="accounts-add"
            variant="tonal"
            color="primary"
            size="small"
            class="rounded-xl font-semibold"
            @click="openAddAccountDialog"
          >
            <v-icon start size="16" aria-hidden="true">person_add</v-icon>
            {{ t('userAccount.add') }}
          </v-btn>
        </div>
      </v-card>
    </v-menu>

    <SimpleDialog
      v-model="removeDialogShown"
      :title="t('userAccount.removeTitle')"
      :width="360"
      @confirm="onRemoveUser"
    >
      {{ t('userAccount.removeDescription') }}
    </SimpleDialog>
  </div>
</template>

<script lang="ts" setup>
import PlayerAvatar from '@/components/PlayerAvatar.vue'
import SimpleDialog from '@/components/SimpleDialog.vue'
import { useService } from '@/composables'
import { kUserContext } from '@/composables/user'
import { useUserMenuControl } from '@/composables/userMenu'
import { vGlassGlow } from '@/directives/glassGlow'
import { injection } from '@/util/inject'
import { AUTHORITY_DEV, AUTHORITY_MICROSOFT, AUTHORITY_MOJANG, UserServiceKey } from '@xmcl/runtime-api'
import type { GameProfileAndTexture, UserProfile } from '@xmcl/runtime-api'

const props = withDefaults(defineProps<{
  showRefresh?: boolean
  showInlineDelete?: boolean
  density?: 'compact' | 'comfortable'
}>(), {
  showRefresh: true,
  showInlineDelete: false,
  density: 'compact',
})

const { t } = useI18n()
const { users, userProfile, gameProfile, select } = injection(kUserContext)

const comfortable = computed(() => props.density === 'comfortable')
const hasUsers = computed(() => users.value.length > 0 && !!userProfile.value.id)
const avatarDimension = computed(() => comfortable.value ? 56 : 40)
const authorityLabel = computed(() => getAuthorityName(userProfile.value.authority))
const currentUserExpired = computed(() => hasUsers.value && (userProfile.value.invalidated || userProfile.value.expiredAt < Date.now()))
const userMenuOpen = ref(false)

const identityAriaLabel = computed(() => {
  if (!hasUsers.value) return t('login.login')
  const name = gameProfile.value?.name || ''
  const status = currentUserExpired.value ? t('user.tokenExpired') : authorityLabel.value
  return `${name} — ${status}`.trim()
})

function onIdentityActivate() {
  if (hasUsers.value) {
    userMenuOpen.value = !userMenuOpen.value
  } else {
    openAddAccountDialog()
  }
}

function getAuthorityName(authority: string) {
  switch (authority) {
    case AUTHORITY_MICROSOFT: return t('userServices.microsoft.name')
    case AUTHORITY_MOJANG: return t('userServices.mojang.name')
    case AUTHORITY_DEV: return t('userServices.offline.name')
  }
  return authority
}

function isUserExpired(u: UserProfile) {
  return u.invalidated || u.expiredAt < Date.now()
}

function getExpiryLabel(u: UserProfile) {
  if (u.authority === AUTHORITY_DEV) return t('userServices.offline.name')
  const diff = u.expiredAt - Date.now()
  if (diff <= 0) return t('user.tokenExpired')
  const hours = Math.floor(diff / 3600000)
  const mins = Math.floor((diff % 3600000) / 60000)
  if (hours > 24) {
    const days = Math.floor(hours / 24)
    return t('user.tokenValidUntil') + ' · ' + t('relative.daysAgo', { count: days }).replace(/ ago$/, '')
  }
  if (hours > 0) return t('user.tokenValidUntil') + ' · ' + hours + 'h ' + mins + 'm'
  return t('user.tokenValidUntil') + ' · ' + mins + 'm'
}

interface AccountEntry {
  key: string
  user: UserProfile
  profile: GameProfileAndTexture | undefined
  isCurrent: boolean
}

const accountEntries = computed<AccountEntry[]>(() => {
  const entries: AccountEntry[] = []
  for (const u of users.value) {
    const profileIds = Object.keys(u.profiles)
    if (profileIds.length === 0) {
      entries.push({
        key: u.id,
        user: u,
        profile: undefined,
        isCurrent: u.id === userProfile.value.id,
      })
      continue
    }
    for (const pid of profileIds) {
      entries.push({
        key: `${u.id}:${pid}`,
        user: u,
        profile: u.profiles[pid],
        isCurrent: u.id === userProfile.value.id && pid === u.selectedProfile,
      })
    }
  }
  return entries
})

async function onSwitchAccount(entry: AccountEntry) {
  if (entry.profile && entry.user.selectedProfile !== entry.profile.id) {
    await selectUserGameProfile(entry.user, entry.profile.id)
  }
  select(entry.user.id)
  userMenuOpen.value = false
}

const { refreshUser, removeUser, selectUserGameProfile } = useService(UserServiceKey)
const refreshingUser = ref(false)
const removingUser = ref(false)
const removeDialogShown = ref(false)
const removeTargetId = ref('')

async function onRefreshUser() {
  if (refreshingUser.value) return
  refreshingUser.value = true
  try {
    await refreshUser(userProfile.value.id)
  } finally {
    refreshingUser.value = false
  }
}

const { show: showUserProfileDialog } = useUserMenuControl()

function onIdentityClick() {
  if (!hasUsers.value) {
    openAddAccountDialog()
  }
}

function openRemoveAccountDialog() {
  removeTargetId.value = userProfile.value.id
  removeDialogShown.value = true
}

async function onRemoveUser() {
  if (!removeTargetId.value || removingUser.value) return
  removingUser.value = true
  try {
    await removeUser({ id: removeTargetId.value } as UserProfile)
    removeDialogShown.value = false
  } finally {
    removingUser.value = false
  }
}

function openAddAccountDialog() {
  userMenuOpen.value = false
  showUserProfileDialog('login')
}
</script>

<style scoped>
.user-account-switcher--comfortable .user-account-switcher__identity {
  min-height: 92px;
  gap: 16px;
  padding: 18px 20px;
  border-radius: 18px;
}

.account-switcher-menu {
  background: rgba(var(--v-theme-surface), 0.92);
  backdrop-filter: blur(22px) saturate(180%);
  box-shadow: 0 18px 46px rgba(0, 0, 0, 0.5), 0 0 24px rgba(56, 189, 248, 0.14);
}

.switcher-avatar-ring {
  transition: box-shadow 0.25s ease;
}

.switcher-avatar-ring--ok {
  background: linear-gradient(135deg, rgba(56, 189, 248, 0.85), rgba(52, 211, 153, 0.75));
  box-shadow: 0 0 14px rgba(56, 189, 248, 0.35);
}

.switcher-avatar-ring--expired {
  background: linear-gradient(135deg, rgba(248, 113, 113, 0.85), rgba(251, 146, 60, 0.75));
  box-shadow: 0 0 12px rgba(239, 68, 68, 0.35);
}

.avatar-status-dot {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 10px;
  height: 10px;
  border-radius: 9999px;
  border: 2px solid rgb(var(--v-theme-surface));
  pointer-events: none;
}

.user-account-switcher__avatar-refresh {
  background: rgba(0, 0, 0, 0.5);
  border: 0;
  padding: 0;
  color: inherit;
  appearance: none;
}

.user-account-switcher__avatar-refresh:focus-visible {
  outline: 2px solid rgba(255, 255, 255, 0.7);
  outline-offset: 2px;
  opacity: 1;
}
</style>