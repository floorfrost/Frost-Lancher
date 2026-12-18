<template>
  <div data-testid="android-profile-page" class="px-4 pt-3 pb-24 flex flex-col gap-3.5">
    <!-- Section 1: Minecraft Account Card + Locked Jett Stance + Local Closet -->
    <section
      data-testid="android-profile-account-card"
      class="rounded-xl bg-[#171C20] border border-[#3E4850] p-4 flex flex-col gap-3"
    >
      <div class="flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          <div class="relative flex-shrink-0">
            <PlayerAvatar
              class="rounded-xl overflow-hidden border border-[#3E4850]"
              :src="skinUrl"
              :dimension="48"
            />
            <span
              class="w-3 h-3 rounded-full border-2 border-[#171C20] absolute -bottom-0.5 -right-0.5"
              :class="hasUsers && !isExpired ? 'bg-[#34D399]' : 'bg-[#FFB95A]'"
            />
          </div>

          <div class="min-w-0 flex flex-col gap-1">
            <h2 class="text-[17px] font-bold text-[#DEE3E8] truncate">
              {{ activeDisplayName }}
            </h2>
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="px-2 py-0.5 rounded-full bg-[#244D65] text-[#C6E7FF] text-[11px] font-semibold">
                {{ authorityBadge }}
              </span>
              <span class="px-2 py-0.5 rounded-md bg-[#252B2F] border border-[#3E4850] text-[#81CFFF] text-[10px] font-mono uppercase">
                {{ isSlim ? 'SLIM' : 'CLASSIC' }}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          data-testid="android-profile-login-btn"
          class="h-10 px-3.5 rounded-full bg-[#29B6F6] text-[#002436] text-[12px] font-bold inline-flex items-center gap-1.5 flex-shrink-0 active:opacity-90"
          @click="openAccountSheet"
        >
          <span class="material-symbols-outlined text-[16px]">
            {{ hasUsers ? 'manage_accounts' : 'login' }}
          </span>
          <span>{{ hasUsers ? 'Accounts' : 'Sign In' }}</span>
        </button>
      </div>

      <!-- Stage Animation: Permanently Locked to Jett (User Rule) -->
      <div class="border-t border-[#3E4850] pt-3 flex flex-col gap-2">
        <div class="flex items-center justify-between text-[11px]">
          <span class="font-bold uppercase tracking-wider text-[#87929B]">Stage Animation</span>
          <span class="text-[#81CFFF] font-semibold inline-flex items-center gap-1">
            <span class="material-symbols-outlined text-[13px]">lock</span>
            <span>Locked · Jett</span>
          </span>
        </div>

        <div class="flex items-center">
          <span
            data-testid="android-stage-animation-jett"
            class="px-3.5 py-2 rounded-lg border border-[#29B6F6] bg-[#244D65]/65 text-[#81CFFF] text-[12px] font-bold inline-flex items-center gap-1.5"
          >
            <span class="material-symbols-outlined text-[16px]">air</span>
            <span>{{ activeAnimationOption.shortName }}</span>
          </span>
        </div>
      </div>

      <!-- Local Closet Action Row -->
      <button
        type="button"
        data-testid="android-local-closet-btn"
        class="w-full rounded-lg bg-[#252B2F] border border-[#3E4850] px-3.5 py-2.5 flex items-center justify-between gap-2 active:bg-[#30353A]"
        @click="openLocalCloset"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <span class="material-symbols-outlined text-[20px] text-[#29B6F6]">checkroom</span>
          <div class="text-left min-w-0">
            <div class="text-[13px] font-semibold text-[#DEE3E8] truncate">Local Closet</div>
            <div class="text-[11px] text-[#BDC8D1] truncate">Manage saved skins &amp; capes</div>
          </div>
        </div>
        <div class="flex items-center gap-1.5 flex-shrink-0">
          <span
            v-if="customSkins.length > 0"
            class="px-2 py-0.5 rounded-full bg-[#244D65] text-[#C6E7FF] text-[11px] font-bold tabular-nums"
          >
            {{ customSkins.length }}
          </span>
          <span class="material-symbols-outlined text-[18px] text-[#BDC8D1]">chevron_right</span>
        </div>
      </button>
    </section>

    <!-- Section 2: Minecraft News Card -->
    <section
      data-testid="android-profile-news-card"
      class="rounded-xl bg-[#171C20] border border-[#3E4850] overflow-hidden flex flex-col"
    >
      <div v-if="headlineNews?.image?.url" class="relative w-full h-32 bg-[#090F13]">
        <img
          :src="headlineNews.image.url"
          :alt="headlineNews.title"
          class="w-full h-full object-cover"
        >
        <div
          class="absolute inset-0"
          style="background: linear-gradient(to top, rgba(23, 28, 32, 0.95) 0%, transparent 70%)"
        />
        <span class="absolute top-2.5 left-3 px-2 py-0.5 rounded-full bg-[#244D65] text-[#C6E7FF] text-[10px] font-bold">
          {{ headlineNews.category || 'Minecraft News' }}
        </span>
      </div>

      <div class="p-3.5 flex flex-col gap-1.5">
        <div class="flex items-center justify-between gap-2">
          <span v-if="!headlineNews?.image?.url" class="text-[11px] font-bold uppercase tracking-wider text-[#81CFFF]">
            Minecraft News
          </span>
          <span class="text-[11px] text-[#87929B]">{{ headlineNews?.date || 'Latest Edition' }}</span>
        </div>
        <h3 class="text-[15px] font-bold text-[#DEE3E8] line-clamp-2">
          {{ headlineNews?.title || 'Frost Launcher Mobile · Java Edition Ready' }}
        </h3>
        <p class="text-[12px] text-[#BDC8D1] line-clamp-2">
          {{ headlineNews?.description || 'Sign in with Microsoft, Offline, LittleSkin, or Ely.by and manage your Fabric/Forge instances directly on Android.' }}
        </p>
        <a
          v-if="headlineNews?.link"
          :href="headlineNews.link"
          target="_blank"
          rel="noopener"
          class="self-start mt-1 text-[12px] font-semibold text-[#29B6F6] inline-flex items-center gap-1"
        >
          <span>Read Article</span>
          <span class="material-symbols-outlined text-[14px]">open_in_new</span>
        </a>
      </div>
    </section>

    <!-- Section 3: Current Instances Card -->
    <section
      data-testid="android-profile-instances-card"
      class="rounded-xl bg-[#171C20] border border-[#3E4850] p-4 flex flex-col gap-3"
    >
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="material-symbols-outlined text-[20px] text-[#29B6F6]">deployed_code</span>
          <h3 class="text-[16px] font-bold text-[#DEE3E8]">Current Instances</h3>
        </div>
        <button
          type="button"
          data-testid="android-create-instance-btn"
          class="h-9 px-3.5 rounded-full bg-[#29B6F6] text-[#002436] text-[12px] font-bold inline-flex items-center gap-1"
          @click="openCreateInstance"
        >
          <span class="material-symbols-outlined text-[16px]">add</span>
          <span>Create Game</span>
        </button>
      </div>

      <div class="flex flex-col gap-2">
        <button
          v-for="inst in instances"
          :key="inst.path"
          type="button"
          class="w-full rounded-lg px-3.5 py-2.5 border text-left flex items-center justify-between gap-2 transition-colors"
          :class="inst.path === selectedInstance
            ? 'bg-[#244D65]/45 border-[#29B6F6]'
            : 'bg-[#252B2F] border-[#3E4850]'"
          @click="selectedInstance = inst.path"
        >
          <div class="min-w-0 flex flex-col gap-0.5">
            <span class="text-[14px] font-semibold text-[#DEE3E8] truncate">
              {{ inst.name || `Minecraft ${inst.runtime.minecraft}` }}
            </span>
            <span class="text-[11px] font-mono text-[#81CFFF] truncate">
              {{ formatRuntime(inst.runtime) }}
            </span>
          </div>

          <span
            v-if="inst.path === selectedInstance"
            class="px-2 py-0.5 rounded-full bg-[#34D399]/15 text-[#34D399] text-[10px] font-bold flex-shrink-0"
          >
            Active
          </span>
          <span v-else class="text-[11px] text-[#BDC8D1] flex-shrink-0">Select</span>
        </button>
      </div>
    </section>

    <!-- Section 4: Friends Card -->
    <section
      data-testid="android-profile-friends-card"
      class="rounded-xl bg-[#171C20] border border-[#3E4850] p-4 flex flex-col gap-3"
    >
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="material-symbols-outlined text-[20px] text-[#81CFFF]">group</span>
          <h3 class="text-[16px] font-bold text-[#DEE3E8]">Friends</h3>
        </div>
        <span class="px-2.5 py-0.5 rounded-full bg-[#252B2F] text-[11px] font-semibold text-[#BDC8D1]">
          {{ isMicrosoftUser ? `${friendsList.length} total` : 'Microsoft' }}
        </span>
      </div>

      <div v-if="!isMicrosoftUser" class="rounded-lg bg-[#252B2F] p-3 flex items-center justify-between gap-3">
        <div class="flex items-center gap-2.5 text-[12px] text-[#BDC8D1]">
          <span class="material-symbols-outlined text-[18px] text-[#FFB95A]">lock</span>
          <span>Sign in with a Microsoft account to view Xbox friends.</span>
        </div>
        <button
          type="button"
          class="px-3 py-1.5 rounded-full bg-[#29B6F6] text-[#002436] text-[11px] font-bold flex-shrink-0"
          @click="openLoginDialog(AUTHORITY_MICROSOFT)"
        >
          Sign In
        </button>
      </div>

      <div v-else-if="friendsList.length === 0" class="rounded-lg bg-[#252B2F] p-3.5 flex items-center justify-between gap-2">
        <span class="text-[12px] text-[#BDC8D1]">No Minecraft friends added yet.</span>
        <button
          type="button"
          class="px-3 py-1.5 rounded-full bg-[#29B6F6] text-[#002436] text-[11px] font-bold"
          @click="openFriendsDialog"
        >
          Add Friend
        </button>
      </div>

      <div v-else class="flex flex-col gap-2">
        <div
          v-for="friend in friendsList"
          :key="friend.profileId"
          class="rounded-lg bg-[#252B2F] px-3 py-2 flex items-center justify-between gap-2"
        >
          <span class="text-[13px] font-semibold text-[#DEE3E8] truncate">
            {{ friend.name || friend.profileId }}
          </span>
          <span class="text-[11px] text-[#81CFFF]">
            {{ friend.xboxPresence?.titleName || friend.xboxPresence?.state || 'Offline' }}
          </span>
        </div>
      </div>
    </section>

    <!-- Multi-Account Manager Sheet (Microsoft, Offline, LittleSkin, Ely.by) -->
    <v-dialog v-model="accountsDialogOpen" max-width="400">
      <div class="rounded-xl bg-[#171C20] border border-[#3E4850] p-4 flex flex-col gap-3 text-[#DEE3E8]">
        <div class="flex items-center justify-between">
          <h3 class="text-[17px] font-bold">Minecraft Accounts</h3>
          <button
            type="button"
            class="w-8 h-8 rounded-full bg-[#252B2F] inline-flex items-center justify-center text-[#BDC8D1]"
            @click="accountsDialogOpen = false"
          >
            <span class="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>

        <div v-if="users.length > 0" class="flex flex-col gap-2 max-h-60 overflow-y-auto stitch-no-scrollbar">
          <div
            v-for="u in users"
            :key="u.id"
            class="rounded-lg p-3 border flex items-center justify-between gap-2"
            :class="u.id === userProfile.id ? 'bg-[#244D65]/55 border-[#29B6F6]' : 'bg-[#252B2F] border-[#3E4850]'"
            @click="selectAccount(u)"
          >
            <div class="min-w-0">
              <div class="text-[14px] font-semibold truncate">
                {{ u.profiles[u.selectedProfile]?.name || u.username }}
              </div>
              <div class="text-[11px] text-[#81CFFF]">{{ formatAuthority(u.authority) }}</div>
            </div>
            <div class="flex items-center gap-1.5 flex-shrink-0">
              <span v-if="u.id === userProfile.id" class="material-symbols-outlined text-[18px] text-[#34D399]">check_circle</span>
              <button
                type="button"
                class="w-7 h-7 rounded-full bg-[#171C20] text-[#EF4444] inline-flex items-center justify-center"
                aria-label="Remove account"
                @click.stop="onRemoveAccount(u)"
              >
                <span class="material-symbols-outlined text-[16px]">delete</span>
              </button>
            </div>
          </div>
        </div>

        <div class="text-[11px] font-bold uppercase tracking-wider text-[#87929B] pt-1">
          Add / Login Provider
        </div>
        <div class="grid grid-cols-2 gap-2">
          <button
            v-for="prov in loginProviders"
            :key="prov.id"
            type="button"
            class="h-10 rounded-lg bg-[#252B2F] border border-[#3E4850] px-3 text-[12px] font-semibold text-[#DEE3E8] inline-flex items-center justify-center gap-1.5 active:bg-[#30353A]"
            @click="openLoginDialog(prov.service)"
          >
            <span class="material-symbols-outlined text-[16px] text-[#29B6F6]">{{ prov.icon }}</span>
            <span>{{ prov.label }}</span>
          </button>
        </div>
      </div>
    </v-dialog>

    <UserSkinLibraryDialog
      v-model="isSkinLibraryOpen"
      :user="userProfile"
      :profile="gameProfile"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, provide, ref } from 'vue'
import PlayerAvatar from '@/components/PlayerAvatar.vue'
import UserSkinLibraryDialog from '@/components/UserSkinLibraryDialog.vue'
import { useService } from '@/composables'
import { useDialog } from '@/composables/dialog'
import { formatAndroidRuntime, requestAndroidLoginPrompt } from '@/composables/androidShellState'
import { kInstances } from '@/composables/instances'
import { AddInstanceDialogKey } from '@/composables/instanceTemplates'
import { kMinecraftFriends } from '@/composables/minecraftFriends'
import { mapMojangNewsToCarouselItems, useMojangNews } from '@/composables/mojangNews'
import { kUserContext } from '@/composables/user'
import { useUserMenuControl } from '@/composables/userMenu'
import { UserSkinModel, useUserSkin } from '@/composables/userSkin'
import { useSkinAnimation } from '@/composables/userSkinAnimation'
import { useUserSkinLibrary } from '@/composables/userSkinLibrary'
import { injection } from '@/util/inject'
import {
  AUTHORITY_DEV,
  AUTHORITY_MICROSOFT,
  AUTHORITY_MOJANG,
  UserServiceKey,
  type UserProfile,
} from '@xmcl/runtime-api'
import type { RuntimeVersions } from '@xmcl/instance'

const { users, userProfile, gameProfile, select } = injection(kUserContext)
const { instances, selectedInstance } = injection(kInstances)
const { data: friendsData, isMicrosoftUser } = injection(kMinecraftFriends)
const { show: showCreateInstanceDialog } = useDialog(AddInstanceDialogKey)
const { show: showUserMenu } = useUserMenuControl()
const { show: showAddFriendDialog } = useDialog('minecraft-friends' as any)
const { removeUser } = useService(UserServiceKey)
const { activeAnimationOption } = useSkinAnimation()
const { customSkins } = useUserSkinLibrary()
const { news } = useMojangNews()

const skinModel = useUserSkin(
  computed(() => userProfile.value.id),
  gameProfile,
  computed(() => userProfile.value),
)
provide(UserSkinModel, skinModel)

const accountsDialogOpen = ref(false)
const isSkinLibraryOpen = ref(false)

const hasUsers = computed(() => users.value.length > 0 && !!userProfile.value.id)
const isExpired = computed(() => hasUsers.value && (userProfile.value.invalidated || userProfile.value.expiredAt < Date.now()))
const activeDisplayName = computed(() => gameProfile.value?.name || userProfile.value?.username || 'Not Signed In')
const skinUrl = computed(() => gameProfile.value?.textures?.SKIN?.url || '')
const isSlim = computed(() => skinModel.slim.value)
const friendsList = computed(() => friendsData.value?.friends ?? [])
const headlineNews = computed(() => mapMojangNewsToCarouselItems(news.value)[0])

function formatAuthority(authority: string): string {
  if (authority === AUTHORITY_MICROSOFT) return 'Microsoft Account'
  if (authority === AUTHORITY_DEV) return 'Offline Account'
  if (authority === AUTHORITY_MOJANG) return 'Mojang Account'
  if (authority.includes('littleskin')) return 'LittleSkin'
  if (authority.includes('ely.by')) return 'Ely.by'
  return authority || 'Offline'
}

const authorityBadge = computed(() =>
  hasUsers.value ? formatAuthority(userProfile.value.authority) : 'Guest Mode',
)

const loginProviders = [
  { id: 'ms', label: 'Microsoft', icon: 'verified_user', service: AUTHORITY_MICROSOFT },
  { id: 'offline', label: 'Offline', icon: 'person_outline', service: AUTHORITY_DEV },
  { id: 'littleskin', label: 'LittleSkin', icon: 'face', service: 'https://littleskin.cn/api/yggdrasil' },
  { id: 'ely', label: 'Ely.by', icon: 'badge', service: 'https://authserver.ely.by/api/authlib-injector' },
]

function formatRuntime(rt: RuntimeVersions): string {
  return formatAndroidRuntime(rt)
}

function openAccountSheet() {
  accountsDialogOpen.value = true
}

function openLoginDialog(authority?: string) {
  accountsDialogOpen.value = false
  if (authority === AUTHORITY_MICROSOFT || authority === AUTHORITY_DEV) {
    void requestAndroidLoginPrompt()
    return
  }
  if (authority) {
    localStorage.setItem('loginLastAuthAuthority', authority)
  }
  showUserMenu('login')
}

function selectAccount(u: UserProfile) {
  select(u.id)
  accountsDialogOpen.value = false
}

async function onRemoveAccount(u: UserProfile) {
  await removeUser(u)
}

function openLocalCloset() {
  isSkinLibraryOpen.value = true
}

function openCreateInstance() {
  showCreateInstanceDialog()
}

function openFriendsDialog() {
  showAddFriendDialog()
}
</script>
