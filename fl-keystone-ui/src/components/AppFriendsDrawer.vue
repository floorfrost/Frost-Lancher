<template>
  <Teleport to="body">
    <Transition name="friends-drawer-fade">
      <div
        v-if="isOpen"
        class="friends-drawer-root fixed inset-x-0 bottom-0 z-[260] flex justify-end select-none"
        :class="navbarTopClass"
        role="dialog"
        aria-modal="true"
        :aria-label="t('friends.title')"
      >
        <div
          data-testid="friends-drawer-backdrop"
          class="friends-drawer-backdrop fixed inset-x-0 bottom-0"
          :class="navbarTopClass"
          @click="closeDrawer"
        />

        <aside
          data-testid="friends-drawer"
          class="friends-drawer-panel relative z-10 flex h-full w-full max-w-[580px] flex-col overflow-hidden"
        >
          <!-- Drawer Top Header -->
          <header class="drawer-header shrink-0 px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-[var(--oc-border)]">
            <div class="flex items-center gap-2 min-w-0">
              <div class="oc-drawer-logo">
                <v-icon size="18" class="text-[var(--oc-brand)]">group</v-icon>
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <span class="text-sm font-bold tracking-tight text-[var(--oc-text)] truncate">
                    {{ t('friends.title') }}
                  </span>
                  <span
                    v-if="frostUser && friends.length > 0"
                    class="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-500/12 text-emerald-400"
                  >
                    {{ onlineFriendsCount }}/{{ friends.length }}
                  </span>
                </div>
              </div>
            </div>

            <div class="flex items-center gap-1.5 shrink-0">
              <div class="drawer-seg" role="tablist" aria-label="Friends sections">
                <button
                  type="button"
                  role="tab"
                  data-testid="friends-tab-friends"
                  class="drawer-seg__btn"
                  :class="{ 'is-active': activeTab === 'friends' }"
                  :aria-selected="activeTab === 'friends'"
                  @click="activeTab = 'friends'"
                >
                  <v-icon size="14">forum</v-icon>
                  <span>{{ t('friends.friendsTab') }}</span>
                  <span v-if="totalUnreadCount > 0" class="oc-pill-badge">
                    {{ totalUnreadCount }}
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  data-testid="friends-tab-invite"
                  class="drawer-seg__btn"
                  :class="{ 'is-active': activeTab === 'invite' }"
                  :aria-selected="activeTab === 'invite'"
                  @click="activeTab = 'invite'"
                >
                  <v-icon size="14">person_add</v-icon>
                  <span>{{ t('friends.inviteTab') }}</span>
                  <span v-if="incomingRequests.length > 0" class="oc-pill-badge">
                    {{ incomingRequests.length }}
                  </span>
                </button>
              </div>

              <button
                type="button"
                data-testid="friends-drawer-close"
                class="oc-icon-btn-sm cursor-pointer"
                :aria-label="t('shared.close')"
                @click="closeDrawer"
              >
                <v-icon size="16">close</v-icon>
              </button>
            </div>
          </header>

          <!-- Signed Out State -->
          <div
            v-if="!frostUser"
            class="flex-1 min-h-0 flex items-center justify-center p-5"
          >
            <div class="oc-drawer-card w-full text-center p-5">
              <div class="oc-guide-icon mx-auto mb-3">
                <v-icon size="22" class="text-[var(--oc-brand)]">account_circle</v-icon>
              </div>
              <h2 class="text-sm font-bold text-[var(--oc-text)] m-0">
                {{ t('friends.signInTitle') }}
              </h2>
              <p class="text-xs text-[var(--oc-text-secondary)] mt-1.5 mb-0">
                {{ t('friends.signInHint') }}
              </p>
              <button
                type="button"
                class="oc-btn-primary h-8 px-4 text-xs font-semibold mt-4 inline-flex items-center gap-1.5 cursor-pointer"
                @click="openSettings"
              >
                <v-icon size="15">settings</v-icon>
                <span>{{ t('setting.name') }}</span>
              </button>
            </div>
          </div>

          <template v-else>
            <!-- Compact Profile Card (with Flip to Reveal Code) -->
            <div
              data-testid="friends-my-profile"
              class="shrink-0 px-3.5 pt-2.5 pb-2 border-b border-[var(--oc-border)]"
            >
              <div v-if="!profileCardFlipped" class="drawer-profile-strip">
                <div class="oc-rail-avatar oc-rail-avatar--self relative">
                  <img
                    v-if="frostUser.photoURL"
                    :src="frostUser.photoURL"
                    :alt="myDisplayName"
                    class="w-full h-full object-cover rounded-full"
                  >
                  <span v-else>{{ myDisplayName.slice(0, 1).toUpperCase() }}</span>
                  <span class="avatar-presence-dot presence-dot--online" />
                </div>

                <div class="min-w-0 flex-1">
                  <div class="text-xs font-semibold text-[var(--oc-text)] truncate">
                    {{ myDisplayName }}
                  </div>
                  <div class="text-[10.5px] text-[var(--oc-text-secondary)] truncate">
                    {{ frostUser.email || t('friends.online') }}
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="friends-my-code"
                  class="rail-code-chip cursor-pointer shrink-0"
                  :title="t('friends.yourProfileCode')"
                  @click="copyMyFriendCode"
                >
                  <span class="font-mono font-semibold">{{ myFriendCode }}</span>
                  <v-icon size="12">{{ copiedCode ? 'check' : 'content_copy' }}</v-icon>
                </button>

                <button
                  type="button"
                  data-testid="friends-profile-flip-btn"
                  class="oc-icon-btn-sm cursor-pointer shrink-0"
                  :title="t('friends.showProfileCode')"
                  :aria-label="t('friends.showProfileCode')"
                  @click="profileCardFlipped = true"
                >
                  <v-icon size="15">qr_code_2</v-icon>
                </button>
              </div>

              <div
                v-else
                data-testid="friends-my-profile-back"
                class="drawer-profile-back"
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[10px] font-bold uppercase tracking-wider text-[var(--oc-text-secondary)]">
                    {{ t('friends.yourProfileCode') }}
                  </span>
                  <button
                    type="button"
                    data-testid="friends-profile-unflip-btn"
                    class="oc-icon-btn-sm cursor-pointer"
                    :title="t('friends.backToProfile')"
                    :aria-label="t('friends.backToProfile')"
                    @click="profileCardFlipped = false"
                  >
                    <v-icon size="15">flip_to_front</v-icon>
                  </button>
                </div>
                <div class="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-[var(--oc-border)] bg-[var(--oc-page)] px-2.5 py-1.5">
                  <span class="font-mono text-sm font-bold tracking-widest text-[var(--oc-text)]">
                    {{ myFriendCode }}
                  </span>
                  <button
                    type="button"
                    class="oc-btn-primary h-6 px-2 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    @click="copyMyFriendCode"
                  >
                    <v-icon size="12">{{ copiedCode ? 'check' : 'content_copy' }}</v-icon>
                    <span>{{ copiedCode ? t('friends.copied') : t('friends.copy') }}</span>
                  </button>
                </div>
                <div class="mt-1 text-[10.5px] leading-snug text-[var(--oc-text-secondary)]">
                  {{ t('friends.profileCodeHint') }}
                </div>
              </div>
            </div>

            <div
              v-if="dmError || friendsError"
              data-testid="friends-error-banner"
              class="px-3.5 pt-2.5 shrink-0"
            >
              <div class="oc-banner is-danger">
                <v-icon size="15" color="error">error</v-icon>
                <span class="text-xs text-[var(--oc-text)] flex-1">{{ dmError || friendsError }}</span>
                <button type="button" class="oc-icon-btn-sm cursor-pointer" @click="clearErrors">
                  <v-icon size="14">close</v-icon>
                </button>
              </div>
            </div>

            <!-- Invite New Friend View -->
            <div
              v-if="activeTab === 'invite'"
              data-testid="friends-invite-panel"
              class="flex-1 min-h-0 overflow-y-auto oc-scroll p-3.5 flex flex-col gap-3"
            >
              <div class="oc-drawer-card">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <h2 class="text-sm font-bold text-[var(--oc-text)] m-0">
                      {{ t('friends.inviteTitle') }}
                    </h2>
                    <div class="text-[11px] text-[var(--oc-text-secondary)] mt-0.5">
                      {{ t('friends.inviteSubtitle') }}
                    </div>
                  </div>
                </div>

                <form
                  data-testid="friends-invite-search-form"
                  class="mt-3 flex flex-col gap-2"
                  @submit.prevent="runSearch"
                >
                  <div class="oc-field">
                    <v-icon size="16" class="text-[var(--oc-text-secondary)] shrink-0">person_search</v-icon>
                    <input
                      v-model="searchQuery"
                      data-testid="friends-invite-input"
                      type="text"
                      :placeholder="t('friends.searchPlaceholder')"
                      class="oc-field-input"
                    >
                    <button
                      v-if="searchQuery"
                      type="button"
                      aria-label="Clear search"
                      class="oc-icon-btn-sm cursor-pointer"
                      @click="clearSearch"
                    >
                      <v-icon size="14">close</v-icon>
                    </button>
                  </div>
                  <button
                    type="submit"
                    data-testid="friends-invite-submit"
                    class="oc-btn-primary h-8 w-full px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    :disabled="searching"
                  >
                    <v-progress-circular v-if="searching" indeterminate size="13" width="2" color="white" />
                    <v-icon v-else size="15">search</v-icon>
                    <span>{{ t('friends.findProfile') }}</span>
                  </button>
                </form>

                <!-- Search Results -->
                <div v-if="searchAttempted && (searchResults.length > 0 || (!searching && !friendsError))" class="mt-3 pt-2.5 border-t border-[var(--oc-border)]">
                  <div class="text-[10.5px] font-bold uppercase tracking-wider text-[var(--oc-text-secondary)] mb-2">
                    {{ t('friends.searchResults') }}
                  </div>
                  <div v-if="searchResults.length > 0" class="flex flex-col gap-2">
                    <div
                      v-for="user in searchResults"
                      :key="user.uid"
                      data-testid="friends-search-result"
                      class="connection-row"
                    >
                      <div class="oc-rail-avatar relative">
                        <img
                          v-if="user.photoURL"
                          :src="user.photoURL"
                          :alt="user.displayName"
                          class="w-full h-full object-cover rounded-full"
                        >
                        <span v-else>{{ user.displayName.slice(0, 1).toUpperCase() }}</span>
                        <span
                          class="avatar-presence-dot"
                          :class="user.online ? 'presence-dot--online' : 'presence-dot--offline'"
                        />
                      </div>
                      <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-1.5 min-w-0">
                          <span class="text-xs font-semibold text-[var(--oc-text)] truncate">{{ user.displayName }}</span>
                          <span class="oc-status-pill is-xs" :class="user.online ? 'is-success' : ''">
                            {{ user.online ? t('friends.online') : t('friends.offline') }}
                          </span>
                        </div>
                        <div class="text-[10.5px] text-[var(--oc-text-secondary)] truncate">
                          {{ user.email ? `${user.email} · ` : '' }}Code: {{ user.friendCode }}
                        </div>
                      </div>

                      <button
                        v-if="getRelationWith(user.uid)?.status === 'accepted'"
                        type="button"
                        class="oc-btn-primary h-7 px-2.5 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                        @click="openFriendChat(user.uid)"
                      >
                        <v-icon size="13">chat</v-icon>
                        <span>{{ t('friends.messageBtn') }}</span>
                      </button>
                      <button
                        v-else-if="getRelationWith(user.uid)?.status === 'pending' && getRelationWith(user.uid)?.toUid === myUid"
                        type="button"
                        class="oc-btn-success h-7 px-2.5 text-[11px] font-semibold cursor-pointer shrink-0"
                        :disabled="friendsBusy"
                        @click="onAcceptRequest(getRelationWith(user.uid)!.id, user.uid)"
                      >
                        {{ t('friends.acceptInvite') }}
                      </button>
                      <button
                        v-else-if="getRelationWith(user.uid)?.status === 'pending'"
                        type="button"
                        class="oc-btn-danger h-7 px-2.5 text-[11px] font-medium cursor-pointer shrink-0"
                        :disabled="friendsBusy"
                        @click="removeFriendOrRequest(getRelationWith(user.uid)!.id)"
                      >
                        {{ t('friends.cancelInvite') }}
                      </button>
                      <button
                        v-else
                        type="button"
                        data-testid="friends-send-invite-btn"
                        class="oc-btn-primary h-7 px-2.5 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                        :disabled="friendsBusy"
                        @click="sendFriendRequest(user)"
                      >
                        <v-icon size="13">person_add</v-icon>
                        <span>{{ t('friends.sendInvite') }}</span>
                      </button>
                    </div>
                  </div>
                  <div v-else-if="!searching && !friendsError" class="text-xs text-[var(--oc-text-secondary)] py-1">
                    {{ t('friends.noSearchMatches', { query: lastQuery }) }}
                  </div>
                </div>
              </div>

              <!-- Incoming Friend Requests -->
              <div
                v-if="incomingRequests.length > 0"
                data-testid="friends-incoming-list"
                class="oc-drawer-card"
              >
                <div class="text-[10.5px] font-bold uppercase tracking-wider text-[var(--oc-text-secondary)] mb-2">
                  {{ t('friends.incomingInvites', { count: incomingRequests.length }) }}
                </div>
                <div class="flex flex-col gap-2">
                  <div v-for="req in incomingRequests" :key="req.id" class="connection-row">
                    <div class="oc-rail-avatar relative">
                      <span>{{ req.fromName.slice(0, 1).toUpperCase() }}</span>
                      <span
                        class="avatar-presence-dot"
                        :class="isUserOnline(req.fromUid) ? 'presence-dot--online' : 'presence-dot--offline'"
                      />
                    </div>
                    <div class="min-w-0 flex-1">
                      <div class="text-xs font-semibold text-[var(--oc-text)] truncate">{{ req.fromName }}</div>
                      <div class="text-[10.5px] text-[var(--oc-text-secondary)] truncate">
                        Code: {{ req.fromCode }}
                      </div>
                    </div>
                    <button
                      type="button"
                      class="oc-btn-success h-7 px-2.5 text-[11px] font-semibold cursor-pointer shrink-0"
                      :disabled="friendsBusy"
                      @click="onAcceptRequest(req.id, req.fromUid)"
                    >
                      {{ t('friends.accept') }}
                    </button>
                    <button
                      type="button"
                      class="oc-btn-danger h-7 px-2 text-[11px] font-medium cursor-pointer shrink-0"
                      :disabled="friendsBusy"
                      @click="removeFriendOrRequest(req.id)"
                    >
                      {{ t('friends.decline') }}
                    </button>
                  </div>
                </div>
              </div>

              <!-- Outgoing Requests -->
              <div
                v-if="outgoingRequests.length > 0"
                data-testid="friends-outgoing-list"
                class="oc-drawer-card"
              >
                <div class="text-[10.5px] font-bold uppercase tracking-wider text-[var(--oc-text-secondary)] mb-2">
                  {{ t('friends.sentInvites', { count: outgoingRequests.length }) }}
                </div>
                <div class="flex flex-col gap-2">
                  <div v-for="req in outgoingRequests" :key="req.id" class="connection-row">
                    <div class="oc-rail-avatar relative">
                      <span>{{ req.toName.slice(0, 1).toUpperCase() }}</span>
                      <span
                        class="avatar-presence-dot"
                        :class="isUserOnline(req.toUid) ? 'presence-dot--online' : 'presence-dot--offline'"
                      />
                    </div>
                    <div class="min-w-0 flex-1">
                      <div class="text-xs font-semibold text-[var(--oc-text)] truncate">{{ req.toName }}</div>
                      <div class="text-[10.5px] text-[var(--oc-text-secondary)] truncate">
                        {{ t('friends.pendingWithCode', { code: req.toCode }) }}
                      </div>
                    </div>
                    <button
                      type="button"
                      class="oc-btn-danger h-7 px-2.5 text-[11px] font-medium cursor-pointer shrink-0"
                      :disabled="friendsBusy"
                      @click="removeFriendOrRequest(req.id)"
                    >
                      {{ t('friends.cancelInvite') }}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <!-- Friends List & Live Chat View -->
            <div
              v-else
              data-testid="friends-chat-panel"
              class="flex-1 min-h-0 flex flex-col overflow-hidden"
            >
              <!-- Empty Friends State -->
              <div
                v-if="friends.length === 0"
                data-testid="friends-empty-state"
                class="flex-1 min-h-0 flex items-center justify-center p-4"
              >
                <div class="oc-drawer-card w-full text-center p-5">
                  <div class="oc-guide-icon mx-auto mb-3">
                    <v-icon size="20" class="text-[var(--oc-brand)]">person_add</v-icon>
                  </div>
                  <h2 class="text-sm font-bold text-[var(--oc-text)] m-0">
                    {{ t('friends.emptyTitle') }}
                  </h2>
                  <p class="text-xs text-[var(--oc-text-secondary)] mt-1.5 mb-0">
                    {{ t('friends.emptyHint', { code: myFriendCode }) }}
                  </p>
                  <div class="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      class="oc-btn-primary h-8 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      @click="activeTab = 'invite'"
                    >
                      <v-icon size="15">person_add</v-icon>
                      <span>{{ t('friends.inviteTab') }}</span>
                    </button>
                    <button
                      v-if="myFriendCode"
                      type="button"
                      class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                      @click="copyMyFriendCode"
                    >
                      <v-icon size="14">{{ copiedCode ? 'check' : 'content_copy' }}</v-icon>
                      <span>{{ copiedCode ? t('friends.copied') : myFriendCode }}</span>
                    </button>
                  </div>
                </div>
              </div>

              <!-- Left Scrollable Friends List + Active Direct Chat -->
              <div
                v-else-if="selectedFriend"
                class="flex-1 min-h-0 flex flex-row overflow-hidden"
              >
                <!-- Left Column: Vertical Scrollable Friends List -->
                <aside
                  data-testid="friends-left-list"
                  class="friends-left-rail w-[178px] sm:w-[202px] shrink-0 border-r border-[var(--oc-border)] flex flex-col min-h-0 overflow-hidden"
                >
                  <div class="friends-left-rail__header shrink-0 px-2.5 py-2 border-b border-[var(--oc-border)] flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[var(--oc-text-secondary)]">
                    <span class="truncate">{{ t('friends.conversations') }}</span>
                    <span class="text-[10px] font-semibold text-emerald-400 shrink-0">
                      {{ onlineFriendsCount }} {{ t('friends.online') }}
                    </span>
                  </div>

                  <div class="flex-1 min-h-0 overflow-y-auto oc-scroll p-1.5 flex flex-col gap-1">
                    <button
                      v-for="friend in friends"
                      :key="friend.uid"
                      type="button"
                      :data-testid="`friends-rail-item-${friend.uid}`"
                      class="drawer-friend-row"
                      :class="{ 'is-active': selectedFriend.uid === friend.uid, 'is-offline': !friend.online }"
                      @click="openFriendChat(friend.uid)"
                    >
                      <span class="oc-rail-avatar is-sm relative">
                        <span>{{ friend.displayName.slice(0, 1).toUpperCase() }}</span>
                        <span
                          class="avatar-presence-dot is-chip"
                          :class="friend.online ? 'presence-dot--online' : 'presence-dot--offline'"
                        />
                      </span>
                      <span class="min-w-0 flex-1 text-left">
                        <span class="flex items-center justify-between gap-1">
                          <span class="text-xs font-semibold text-[var(--oc-text)] truncate">
                            {{ friend.displayName }}
                          </span>
                          <span
                            v-if="unreadByFriendUid[friend.uid]"
                            class="unread-dot shrink-0"
                            aria-label="Unread messages"
                          />
                        </span>
                        <span class="block text-[10px] text-[var(--oc-text-secondary)] truncate">
                          {{ getFriendPreviewText(friend) }}
                        </span>
                      </span>
                    </button>
                  </div>
                </aside>

                <!-- Right Column: Selected Friend Chat Area -->
                <div class="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
                  <!-- Selected Friend Subheader -->
                  <div class="drawer-chat-header shrink-0 px-3 py-2 border-b border-[var(--oc-border)] flex items-center justify-between gap-2">
                    <div class="min-w-0 flex items-center gap-1.5">
                      <span class="text-xs font-bold text-[var(--oc-text)] truncate">
                        {{ selectedFriend.displayName }}
                      </span>
                      <span class="oc-status-pill is-xs shrink-0" :class="selectedFriend.online ? 'is-success' : ''">
                        {{ selectedFriend.online ? t('friends.online') : t('friends.offline') }}
                      </span>
                      <span class="hidden sm:inline text-[10.5px] font-mono text-[var(--oc-text-secondary)] truncate">
                        #{{ selectedFriend.friendCode }}
                      </span>
                    </div>

                    <div class="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        class="oc-btn-secondary h-7 px-2 text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                        :title="t('multiplayer.togetherName')"
                        @click="openTogether"
                      >
                        <v-icon size="13">hub</v-icon>
                        <span class="hidden sm:inline">Together</span>
                      </button>

                      <template v-if="confirmRemoveUid === selectedFriend.uid">
                        <button
                          type="button"
                          class="oc-btn-danger h-7 px-2 text-[11px] font-semibold cursor-pointer"
                          :disabled="friendsBusy"
                          @click="onConfirmRemoveFriend(selectedFriend.requestId)"
                        >
                          {{ t('friends.confirmRemove') }}
                        </button>
                        <button
                          type="button"
                          class="oc-btn-secondary h-7 px-2 text-[11px] cursor-pointer"
                          @click="confirmRemoveUid = ''"
                        >
                          {{ t('shared.cancel') }}
                        </button>
                      </template>
                      <button
                        v-else
                        type="button"
                        class="oc-btn-danger w-7 h-7 p-0 inline-flex items-center justify-center cursor-pointer"
                        :title="t('friends.removeFriend')"
                        :aria-label="t('friends.removeFriend')"
                        @click="confirmRemoveUid = selectedFriend.uid"
                      >
                        <v-icon size="14">person_remove</v-icon>
                      </button>
                    </div>
                  </div>

                  <!-- Daily 12:00 AM IST Auto-Delete Countdown -->
                  <div
                    data-testid="friends-dm-reset-timer"
                    :title="t('friends.dailyResetTitle')"
                    class="drawer-reset-strip shrink-0 px-3 py-1.5 border-b border-[var(--oc-border)] flex items-center justify-between gap-2 text-[10.5px]"
                  >
                    <span class="inline-flex items-center gap-1 text-[var(--oc-text-secondary)] truncate min-w-0">
                      <v-icon size="13" class="shrink-0">schedule</v-icon>
                      <span class="truncate">{{ t('friends.dailyResetNotice') }}</span>
                    </span>
                    <span class="font-mono font-semibold text-[var(--oc-brand)] shrink-0">
                      {{ istResetCountdown }}
                    </span>
                  </div>

                  <!-- Messages Feed -->
                  <div
                    ref="messagesListRef"
                    data-testid="friends-dm-messages"
                    class="flex-1 min-h-0 overflow-y-auto oc-scroll px-3 py-2.5 flex flex-col gap-2"
                  >
                    <div
                      v-if="activeMessages.length === 0"
                      class="flex-1 flex flex-col items-center justify-center text-center py-4 text-xs text-[var(--oc-text-secondary)]"
                    >
                      <v-icon size="24" class="mb-1.5 opacity-60">chat_bubble_outline</v-icon>
                      <span>{{ t('friends.sayHiHint', { name: selectedFriend.displayName }) }}</span>
                    </div>

                    <div
                      v-for="msg in activeMessages"
                      :key="msg.id"
                      data-testid="friends-dm-message"
                      class="dm-row group"
                      :class="{ 'is-mine': msg.sender === myUid }"
                    >
                      <div class="dm-bubble">
                        <div class="dm-content">{{ msg.content }}</div>
                        <div class="dm-meta">
                          <span>{{ formatMessageTime(msg.sentAt) }}</span>
                          <button
                            v-if="msg.sender === myUid"
                            type="button"
                            class="dm-delete-btn cursor-pointer"
                            :aria-label="t('friends.deleteMessage')"
                            @click="deleteDirectMessage(selectedFriend.uid, msg.id)"
                          >
                            <v-icon size="12">delete</v-icon>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- Bottom Chat Composer -->
                  <form
                    data-testid="friends-dm-form"
                    class="chat-composer shrink-0 px-3 py-2.5 border-t border-[var(--oc-border)] flex items-center gap-2"
                    @submit.prevent="onSendMessage"
                  >
                    <div class="oc-field flex-1">
                      <input
                        v-model="draftMessage"
                        data-testid="friends-dm-input"
                        type="text"
                        maxlength="1000"
                        :placeholder="t('friends.messagePlaceholder', { name: selectedFriend.displayName })"
                        class="oc-field-input"
                        :disabled="dmSending"
                      >
                    </div>
                    <button
                      type="submit"
                      data-testid="friends-dm-send"
                      class="oc-btn-primary h-9 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                      :disabled="!draftMessage.trim() || dmSending"
                    >
                      <v-progress-circular v-if="dmSending" indeterminate size="13" width="2" color="white" />
                      <v-icon v-else size="15">send</v-icon>
                      <span>{{ t('friends.send') }}</span>
                    </button>
                  </form>
                </div>
              </div>
            </div>
          </template>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<script lang="ts" setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useWindowSize } from '@vueuse/core'
import { useFrostAuth } from '@/composables/frostAuth'
import { useFrostDirectMessages } from '@/composables/frostDirectMessages'
import { useFriendsDrawer } from '@/composables/friendsDrawer'
import { useFrostFriends, type FrostFriendSummary } from '@/composables/frostFriends'
import { kMultiplayerEntry } from '@/composables/multiplayerEntry'
import { injection } from '@/util/inject'

const { t } = useI18n()
const router = useRouter()
const { width: windowWidth } = useWindowSize()
const { request: requestMultiplayer } = injection(kMultiplayerEntry)

const {
  isOpen,
  activeTab,
  requestedFriendUid,
  closeDrawer,
  consumeRequestedFriendUid,
} = useFriendsDrawer()

const navbarTopClass = computed(() => {
  if (windowWidth.value <= 900) return 'top-[56px]'
  if (windowWidth.value >= 1280) return 'top-[88px]'
  return 'top-[80px]'
})

const { frostUser } = useFrostAuth()
const {
  myUid,
  myFriendCode,
  friends,
  onlineFriendsCount,
  incomingRequests,
  outgoingRequests,
  searchResults,
  searching,
  friendsBusy,
  friendsError,
  isUserOnline,
  getRelationWith,
  searchUsers,
  sendFriendRequest,
  acceptFriendRequest,
  removeFriendOrRequest,
} = useFrostFriends()

const {
  activeFriendUid,
  activeMessages,
  unreadByFriendUid,
  metaByFriendUid,
  totalUnreadCount,
  istResetCountdown,
  dmSending,
  dmError,
  selectConversation,
  sendDirectMessage,
  deleteDirectMessage,
} = useFrostDirectMessages(friends)

const profileCardFlipped = ref(false)
const copiedCode = ref(false)
const searchQuery = ref('')
const lastQuery = ref('')
const searchAttempted = ref(false)
const draftMessage = ref('')
const confirmRemoveUid = ref('')
const messagesListRef = ref<HTMLElement>()

const myDisplayName = computed(() =>
  frostUser.value?.displayName?.trim() ||
  frostUser.value?.email?.split('@')[0]?.trim() ||
  'Player',
)

const selectedFriend = computed<FrostFriendSummary | undefined>(() =>
  friends.value.find((f) => f.uid === activeFriendUid.value) ?? friends.value[0],
)

watch(
  [isOpen, requestedFriendUid],
  ([open, targetUid]) => {
    if (!open) return
    const pendingUid = targetUid || consumeRequestedFriendUid()
    if (pendingUid) {
      consumeRequestedFriendUid()
      openFriendChat(pendingUid)
    } else if (friends.value.length > 0 && !activeFriendUid.value) {
      selectConversation(friends.value[0].uid)
    }
  },
  { immediate: true },
)

watch(
  friends,
  (list) => {
    if (list.length > 0 && (!activeFriendUid.value || !list.some((f) => f.uid === activeFriendUid.value))) {
      selectConversation(list[0].uid)
    }
  },
  { immediate: true },
)

watch(
  () => [isOpen.value, activeTab.value, selectedFriend.value?.uid, activeMessages.value.length] as const,
  async ([open]) => {
    if (!open) return
    await nextTick()
    if (messagesListRef.value) {
      messagesListRef.value.scrollTop = messagesListRef.value.scrollHeight
    }
  },
  { immediate: true },
)

function onGlobalKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && isOpen.value) {
    closeDrawer()
  }
}

onMounted(() => window.addEventListener('keydown', onGlobalKeydown))
onUnmounted(() => window.removeEventListener('keydown', onGlobalKeydown))

function openFriendChat(friendUid: string) {
  confirmRemoveUid.value = ''
  activeTab.value = 'friends'
  selectConversation(friendUid)
}

function getFriendPreviewText(friend: FrostFriendSummary): string {
  const last = metaByFriendUid.value[friend.uid]?.lastMessage
  if (last?.content) {
    return last.sender === myUid.value ? `You: ${last.content}` : last.content
  }
  return `#${friend.friendCode}`
}

function openSettings() {
  closeDrawer()
  void router.push('/setting')
}

function openTogether() {
  closeDrawer()
  requestMultiplayer()
}

async function copyMyFriendCode() {
  if (!myFriendCode.value) return
  try {
    if (typeof windowController !== 'undefined' && windowController.writeClipboard) {
      windowController.writeClipboard(myFriendCode.value)
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(myFriendCode.value)
    }
    copiedCode.value = true
    setTimeout(() => { copiedCode.value = false }, 2500)
  } catch {
    // Ignore clipboard failure
  }
}

async function runSearch() {
  lastQuery.value = searchQuery.value.trim()
  searchAttempted.value = Boolean(lastQuery.value)
  await searchUsers(searchQuery.value)
}

function clearSearch() {
  searchQuery.value = ''
  lastQuery.value = ''
  searchAttempted.value = false
  void searchUsers('')
}

async function onAcceptRequest(requestId: string, friendUid: string) {
  await acceptFriendRequest(requestId)
  openFriendChat(friendUid)
}

async function onConfirmRemoveFriend(requestId: string) {
  confirmRemoveUid.value = ''
  await removeFriendOrRequest(requestId)
}

async function onSendMessage() {
  const friend = selectedFriend.value
  const text = draftMessage.value.trim()
  if (!friend || !text || dmSending.value) return
  draftMessage.value = ''
  try {
    await sendDirectMessage(friend.uid, text)
  } catch {
    draftMessage.value = text
  }
}

function clearErrors() {
  dmError.value = ''
  friendsError.value = ''
}

function formatMessageTime(ts: number): string {
  if (!ts) return ''
  const date = new Date(ts)
  const now = new Date()
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  if (sameDay) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' })
}
</script>

<style scoped>
.friends-drawer-backdrop {
  background: rgba(6, 10, 18, 0.45);
  backdrop-filter: blur(2px);
}

.friends-drawer-panel {
  background: var(--oc-page-elevated);
  border-left: 1px solid var(--oc-border);
  box-shadow: -20px 0 48px rgba(0, 0, 0, 0.48);
}

.friends-drawer-fade-enter-active,
.friends-drawer-fade-leave-active {
  transition: opacity 0.2s ease;
}

.friends-drawer-fade-enter-active .friends-drawer-panel,
.friends-drawer-fade-leave-active .friends-drawer-panel {
  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
}

.friends-drawer-fade-enter-from,
.friends-drawer-fade-leave-to {
  opacity: 0;
}

.friends-drawer-fade-enter-from .friends-drawer-panel,
.friends-drawer-fade-leave-to .friends-drawer-panel {
  transform: translateX(100%);
}

.oc-drawer-logo {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  background: var(--oc-brand-soft);
  border: 1px solid rgba(59, 130, 246, 0.28);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.drawer-seg {
  display: inline-flex;
  padding: 2px;
  border-radius: 9px;
  background: var(--oc-page);
  border: 1px solid var(--oc-border);
  gap: 2px;
}

.drawer-seg__btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 8px;
  border-radius: 7px;
  border: 0;
  background: transparent;
  color: var(--oc-text-secondary);
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.drawer-seg__btn:hover {
  color: var(--oc-text);
  background: var(--oc-ghost);
}

.drawer-seg__btn.is-active {
  background: var(--oc-brand-soft);
  color: var(--oc-text);
  font-weight: 600;
}

.oc-pill-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 9999px;
  background: var(--oc-brand);
  color: #fff;
  font-size: 9.5px;
  font-weight: 700;
}

.oc-icon-btn-sm {
  width: 26px;
  height: 26px;
  border-radius: 7px;
  border: 0;
  background: transparent;
  color: var(--oc-text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.oc-icon-btn-sm:hover {
  background: var(--oc-ghost-hover);
  color: var(--oc-text);
}

.drawer-profile-strip {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 10px;
  background: var(--oc-card);
  border: 1px solid var(--oc-border);
}

.drawer-profile-back {
  padding: 8px 10px;
  border-radius: 10px;
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.12), var(--oc-card));
  border: 1px solid rgba(59, 130, 246, 0.35);
}

.oc-rail-avatar {
  width: 30px;
  height: 30px;
  border-radius: 9999px;
  background: rgba(59, 130, 246, 0.16);
  color: #dbeafe;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 700;
  flex-shrink: 0;
}

.oc-rail-avatar--self {
  background: linear-gradient(135deg, rgba(59, 130, 246, 0.32), rgba(14, 165, 233, 0.24));
}

.avatar-presence-dot {
  position: absolute;
  right: -1px;
  bottom: -1px;
  width: 9px;
  height: 9px;
  border-radius: 9999px;
  border: 2px solid var(--oc-page-elevated);
}

.avatar-presence-dot.is-chip {
  width: 8px;
  height: 8px;
  right: -2px;
  bottom: -2px;
}

.presence-dot--online {
  background: #22c55e;
  box-shadow: 0 0 6px rgba(34, 197, 94, 0.7);
}

.presence-dot--offline {
  background: rgba(148, 163, 184, 0.55);
}

.rail-code-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px;
  border-radius: 6px;
  background: var(--oc-brand-soft);
  border: 1px solid rgba(59, 130, 246, 0.3);
  color: var(--oc-text);
  font-size: 10.5px;
  appearance: none;
}

.rail-code-chip:hover {
  border-color: var(--oc-brand);
}

.oc-drawer-card {
  border-radius: 12px;
  padding: 12px;
  background: var(--oc-card);
  border: 1px solid var(--oc-border);
}

.oc-field {
  height: 36px;
  padding: 0 10px;
  border-radius: 9px;
  background: var(--oc-page);
  border: 1px solid var(--oc-border);
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.oc-field:focus-within {
  border-color: var(--oc-brand);
}

.oc-field-input {
  flex: 1;
  min-width: 0;
  background: transparent;
  border: 0;
  outline: none;
  appearance: none;
  color: var(--oc-text);
  font-size: 12.5px;
}

.oc-field-input::placeholder {
  color: var(--oc-text-secondary);
}

.connection-row {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px 10px;
  border-radius: 9px;
  background: var(--oc-page);
  border: 1px solid var(--oc-border);
}

.friends-left-rail {
  background: color-mix(in srgb, var(--oc-page) 65%, transparent);
}

.oc-rail-avatar.is-sm {
  width: 26px;
  height: 26px;
  font-size: 11px;
}

.drawer-friend-row {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 9px;
  border: 1px solid transparent;
  background: transparent;
  cursor: pointer;
  appearance: none;
  transition: background-color 0.14s ease, border-color 0.14s ease;
}

.drawer-friend-row:hover {
  background: var(--oc-ghost-hover);
}

.drawer-friend-row.is-active {
  background: var(--oc-brand-soft);
  border-color: rgba(59, 130, 246, 0.48);
}

.drawer-friend-row.is-offline {
  opacity: 0.72;
}

.unread-dot {
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  background: var(--oc-brand);
}

.oc-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 18px;
  padding: 0 7px;
  border-radius: 9999px;
  font-size: 10px;
  font-weight: 600;
  background: var(--oc-ghost);
  color: var(--oc-text-secondary);
}

.oc-status-pill.is-success {
  background: rgba(34, 197, 94, 0.15);
  color: #4ade80;
}

.dm-row {
  display: flex;
  justify-content: flex-start;
}

.dm-row.is-mine {
  justify-content: flex-end;
}

.dm-bubble {
  max-width: 82%;
  padding: 7px 11px;
  border-radius: 12px;
  border-bottom-left-radius: 4px;
  background: var(--oc-card);
  border: 1px solid var(--oc-border);
  color: var(--oc-text);
  font-size: 12.5px;
  line-height: 1.4;
}

.dm-row.is-mine .dm-bubble {
  border-bottom-left-radius: 12px;
  border-bottom-right-radius: 4px;
  background: rgba(59, 130, 246, 0.22);
  border-color: rgba(59, 130, 246, 0.42);
}

.dm-content {
  white-space: pre-wrap;
  word-break: break-word;
}

.dm-meta {
  margin-top: 2px;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  font-size: 9.5px;
  color: var(--oc-text-secondary);
}

.dm-delete-btn {
  opacity: 0;
  border: 0;
  background: transparent;
  color: var(--oc-text-secondary);
  padding: 1px;
  border-radius: 4px;
  display: inline-flex;
  align-items: center;
  transition: opacity 0.12s ease, color 0.12s ease;
}

.dm-row:hover .dm-delete-btn {
  opacity: 1;
}

.dm-delete-btn:hover {
  color: #f87171;
}

.oc-btn-primary {
  border: 0;
  border-radius: 9px;
  background: var(--oc-brand);
  color: #ffffff;
  appearance: none;
  transition: opacity 0.14s ease;
}

.oc-btn-primary:hover:not(:disabled) {
  opacity: 0.92;
}

.oc-btn-primary:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.oc-btn-secondary {
  border-radius: 9px;
  background: var(--oc-ghost);
  border: 1px solid var(--oc-border);
  color: var(--oc-text);
  appearance: none;
}

.oc-btn-secondary:hover:not(:disabled) {
  background: var(--oc-ghost-hover);
}

.oc-btn-success {
  border: 0;
  border-radius: 9px;
  background: rgba(34, 197, 94, 0.22);
  border: 1px solid rgba(34, 197, 94, 0.45);
  color: #86efac;
  appearance: none;
}

.oc-btn-danger {
  border-radius: 9px;
  background: rgba(239, 68, 68, 0.15);
  border: 1px solid rgba(239, 68, 68, 0.35);
  color: #fca5a5;
  appearance: none;
}

.oc-guide-icon {
  width: 40px;
  height: 40px;
  border-radius: 12px;
  background: var(--oc-brand-soft);
  border: 1px solid rgba(59, 130, 246, 0.28);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.oc-banner.is-danger {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border-radius: 9px;
  background: rgba(239, 68, 68, 0.12);
  border: 1px solid rgba(239, 68, 68, 0.35);
}

.oc-scroll {
  scrollbar-width: thin;
  scrollbar-color: rgba(148, 163, 184, 0.28) transparent;
}

.drawer-reset-strip {
  background: rgba(15, 23, 42, 0.35);
}

@media (max-height: 460px) {
  .drawer-header {
    padding-top: 6px;
    padding-bottom: 6px;
  }

  .drawer-profile-strip {
    padding: 5px 8px;
  }

  .friends-left-rail {
    width: 164px;
  }

  .friends-left-rail__header {
    padding-top: 5px;
    padding-bottom: 5px;
  }

  .drawer-chat-header {
    padding-top: 5px;
    padding-bottom: 5px;
  }

  .drawer-reset-strip {
    padding-top: 3px;
    padding-bottom: 3px;
  }

  .chat-composer {
    padding-top: 6px;
    padding-bottom: 6px;
  }
}
</style>
