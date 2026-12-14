<template>
  <div
    data-testid="multiplayer-page"
    class="multiplayer-desktop h-full min-h-0 w-full select-none"
    @dragover.prevent
    @drop="onDrop"
  >
    <aside id="multiplayer-rail" class="desktop-rail workspace-side-panel">
      <div>
        <div class="rail-brand">
          <v-avatar color="primary" variant="tonal" size="38">
            <v-icon>hub</v-icon>
          </v-avatar>
          <div class="min-w-0 flex-1">
            <div class="text-subtitle-1 font-weight-bold truncate">Together</div>
            <div class="text-caption text-medium-emphasis truncate">Firebase Lobby</div>
          </div>
        </div>

        <div v-if="frostUser" class="rail-profile mb-3">
          <div class="flex items-center gap-2 min-w-0">
            <v-avatar size="30" color="primary" variant="tonal">
              <span class="text-caption font-weight-bold">
                {{ (frostUser.displayName || frostUser.email || 'P').slice(0, 1).toUpperCase() }}
              </span>
            </v-avatar>
            <div class="min-w-0 flex-1">
              <div class="text-caption font-weight-medium truncate">
                {{ frostUser.displayName || frostUser.email?.split('@')[0] || 'Player' }}
              </div>
              <button
                type="button"
                class="rail-code-btn text-caption text-medium-emphasis"
                @click="copyFriendCode"
              >
                <span>Code: {{ myFriendCode }}</span>
                <v-icon size="12" class="ml-1">{{ copiedCode ? 'check' : 'content_copy' }}</v-icon>
              </button>
            </div>
          </div>
        </div>

        <v-list nav density="comfortable" bg-color="transparent" color="primary" class="rail-nav">
          <v-list-item
            :active="section === 'connections'"
            prepend-icon="sports_esports"
            title="Lobby & Group"
            @click="section = 'connections'"
          >
            <template #append>
              <v-chip v-if="group" size="x-small" color="success" label>Live</v-chip>
            </template>
          </v-list-item>
          <v-list-item
            :active="section === 'friends'"
            prepend-icon="group"
            title="Friends"
            @click="section = 'friends'"
          >
            <template #append>
              <v-badge
                v-if="friendsBadgeCount > 0"
                :content="friendsBadgeCount"
                color="primary"
                inline
              />
            </template>
          </v-list-item>
          <v-list-item
            :active="section === 'settings'"
            prepend-icon="tune"
            :title="t('setting.name')"
            @click="section = 'settings'"
          />
        </v-list>
      </div>

      <div class="rail-network">
        <div class="text-overline text-medium-emphasis">
          {{ t('multiplayer.currentNatTitle') }}
        </div>
        <div class="rail-network-row mt-1 flex items-center gap-2 font-weight-medium">
          <span>{{ natIcons[natType] }}</span>
          <span class="truncate">{{ tNatType[natType] }}</span>
          <v-btn
            class="ml-auto"
            :aria-label="t('shared.refresh')"
            icon="refresh"
            size="x-small"
            variant="text"
            :loading="refreshingNatType"
            @click="refreshNatType"
          />
        </div>
      </div>
    </aside>

    <div class="desktop-main">
      <section id="multiplayer-join" class="join-panel">
        <div class="join-heading">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="text-h6 font-weight-bold">
                {{ group ? (activeGroupTitle || t('multiplayer.connections')) : t('multiplayer.joinOrCreateGroup') }}
              </h1>
              <v-chip size="small" label :color="groupState === 'connected' ? 'success' : undefined">
                <v-progress-circular
                  v-if="groupState === 'connecting'"
                  class="mr-2"
                  indeterminate
                  :size="14"
                  :width="2"
                />
                {{ groupStatus === 'waiting-master' ? t('multiplayer.waitingForMaster') : tGroupState[groupState] }}
              </v-chip>
              <v-chip v-if="group && groupRole" size="small" label color="primary" variant="tonal">
                <v-icon start size="14">{{ groupRole === 'master' ? 'home' : 'person' }}</v-icon>
                {{ groupRole === 'master' ? 'Host' : t('multiplayer.member') }}
                <template v-if="groupMaxPeers"> · {{ groupMembers.length }}/{{ groupMaxPeers }}</template>
              </v-chip>
            </div>
            <div class="text-body-2 text-medium-emphasis mt-0.5">
              {{
                group
                  ? 'Invite friends from your Friends list or share the Group Code below.'
                  : 'Create a group alone or with friends, or enter a Group Code to join.'
              }}
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <v-menu v-if="group && friends.length > 0" location="bottom end">
              <template #activator="{ props }">
                <v-btn v-bind="props" color="primary" variant="tonal" prepend-icon="person_add">
                  Invite Friend
                </v-btn>
              </template>
              <v-list density="compact" min-width="240">
                <v-list-subheader>Friends</v-list-subheader>
                <v-list-item
                  v-for="friend in friends"
                  :key="friend.uid"
                  :title="friend.displayName"
                  :subtitle="friend.friendCode"
                  @click="inviteFriend(friend.uid)"
                >
                  <template #append>
                    <v-icon size="18" color="primary">
                      {{ invitedInSession.has(friend.uid) ? 'check' : 'send' }}
                    </v-icon>
                  </template>
                </v-list-item>
              </v-list>
            </v-menu>
          </div>
        </div>

        <div class="join-controls" :class="{ 'join-controls--creating': !group }">
          <v-text-field
            v-if="!group"
            v-model="newGroupName"
            density="comfortable"
            variant="outlined"
            hide-details
            prepend-inner-icon="edit"
            label="Group Name (optional)"
            placeholder="e.g. Frost SMP"
          />
          <v-text-field
            v-model="groupId"
            data-testid="multiplayer-group-id"
            density="comfortable"
            variant="outlined"
            hide-details
            prepend-inner-icon="group"
            :label="group ? 'Group Code' : 'Group Code (leave blank to create)'"
            :readonly="!!group"
            @click="group ? copyGroup() : undefined"
          />
          <v-btn
            data-testid="multiplayer-join"
            color="primary"
            :variant="group ? 'tonal' : 'flat'"
            :prepend-icon="group ? 'logout' : 'group_add'"
            :loading="joiningGroup"
            @click="onJoin"
          >
            {{ group ? t('multiplayer.leaveGroup') : (groupId.trim() ? 'Join Group' : 'Create Group') }}
          </v-btn>
          <v-btn
            icon
            variant="text"
            :disabled="!group || groupState !== 'connected'"
            @click="copyGroup"
          >
            <v-icon :color="copied ? 'success' : undefined">{{ copied ? 'check' : 'content_copy' }}</v-icon>
          </v-btn>
        </div>

        <v-alert v-if="!frostUser" class="mt-3" density="compact" type="warning" variant="tonal">
          Sign in with your Frost account to create groups, add friends, and host servers.
        </v-alert>
        <v-alert
          v-if="displayedGroupError"
          class="mt-3"
          density="compact"
          type="error"
          closable
          @click:close="localGroupError = ''"
        >
          {{ t('multiplayer.connectionError') }}: {{ displayedGroupError }}
        </v-alert>

        <div v-if="!group && groupInvites.length > 0" class="invites-strip mt-3">
          <div class="text-caption font-weight-bold text-primary mb-2">
            Group Invites from Friends
          </div>
          <div class="invites-grid">
            <div v-for="invite in groupInvites" :key="invite.roomId" class="invite-card">
              <div class="min-w-0 flex-1">
                <div class="font-weight-medium truncate">{{ invite.name }}</div>
                <div class="text-caption text-medium-emphasis truncate">
                  Host: {{ invite.hostName }} · Code: {{ invite.roomId }}
                </div>
                <v-chip
                  v-if="invite.hostedServer?.active"
                  class="mt-1"
                  size="x-small"
                  color="success"
                  label
                >
                  Server Live: {{ invite.hostedServer.motd || invite.hostedServer.instanceName || 'Minecraft Server' }}
                </v-chip>
              </div>
              <v-btn
                color="primary"
                size="small"
                variant="flat"
                :loading="joiningGroup"
                @click="joinInvitedGroup(invite)"
              >
                Join Group
              </v-btn>
            </div>
          </div>
        </div>
      </section>

      <section id="multiplayer-content" class="content-panel">
        <template v-if="section === 'connections'">
          <!-- Host Server Panel -->
          <div v-if="group && groupRole === 'master'" class="host-server-card mb-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div class="flex items-center gap-2">
                  <v-icon color="primary">dns</v-icon>
                  <h2 class="text-subtitle-1 font-weight-bold">Create &amp; Host Server in Group</h2>
                  <v-chip v-if="isHostBroadcasting" size="x-small" color="success" label>
                    Live in Group
                  </v-chip>
                </div>
                <p class="text-caption text-medium-emphasis mt-1">
                  Pick a Minecraft instance and launch it to host a world—everyone in this group will get a one-click <strong>Join Server in Minecraft</strong> button.
                </p>
              </div>
            </div>

            <div class="host-server-controls mt-3">
              <v-select
                v-model="hostInstancePath"
                :items="instanceItems"
                item-title="title"
                item-value="value"
                label="Select Minecraft Instance"
                density="compact"
                variant="outlined"
                hide-details
                no-data-text="No instances created yet"
              />
              <v-btn
                color="primary"
                variant="flat"
                prepend-icon="play_arrow"
                :disabled="!hostInstancePath"
                :loading="launchingHostInstance"
                @click="launchHostInstance"
              >
                Launch &amp; Host
              </v-btn>
            </div>
          </div>

          <!-- Member Quick-Join Banner -->
          <div v-if="group && groupRole === 'member'" class="member-join-card mb-4">
            <div v-if="activeHostServer" class="flex flex-wrap items-center justify-between gap-3">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">
                  <v-icon color="success">sports_esports</v-icon>
                  <span class="text-subtitle-1 font-weight-bold">Server Ready to Join!</span>
                  <v-chip size="x-small" color="success" label>Live</v-chip>
                </div>
                <div class="text-body-2 text-medium-emphasis truncate mt-1">
                  {{ activeHostServer.lanServer.motd || 'Minecraft Server' }} · Hosted by {{ activeHostServer.displayName }}
                </div>
              </div>
              <v-btn
                color="success"
                size="large"
                variant="flat"
                prepend-icon="login"
                :disabled="!activeHostServer.connection.sharing || isJoinedGameRunning(activeHostServer.connection.id)"
                :loading="joiningSession === activeHostServer.connection.id"
                @click="joinPeerGame(activeHostServer.connection, activeHostServer.lanServer, activeHostServer.member?.accountId)"
              >
                Join Server in Minecraft
              </v-btn>
            </div>
            <div v-else class="flex items-center gap-3 text-body-2 text-medium-emphasis">
              <v-progress-circular indeterminate size="18" width="2" color="primary" />
              <span>Connected to group. Waiting for the host to launch their Minecraft server...</span>
            </div>
          </div>

          <div class="panel-heading">
            <div>
              <h2 class="text-h6 font-weight-bold">
                {{ group ? 'Group Members' : t('multiplayer.connections') }}
              </h2>
              <div class="text-body-2 text-medium-emphasis">
                {{
                  group
                    ? 'Players currently in this Firebase group'
                    : 'Create a group, add friends, and host a Minecraft server directly from Frost Launcher.'
                }}
              </div>
            </div>
            <div class="flex items-center gap-2">
              <v-chip label size="small">{{ peerItems.length }}</v-chip>
            </div>
          </div>

          <div v-if="peerItems.length" class="connection-list">
            <v-alert v-if="joinError" class="mb-3" density="compact" type="error" closable @click:close="joinError = ''">
              {{ joinError }}
            </v-alert>
            <div v-for="peer in peerItems" :key="peer.key" class="connection-row">
              <PlayerAvatar
                v-if="peer.connection?.userInfo.avatar"
                :dimension="40"
                :src="peer.connection.userInfo.avatar"
              />
              <v-avatar v-else size="40" color="primary" variant="tonal">
                <v-icon size="20">{{ peer.member?.peerId === groupMasterPeerId ? 'home' : 'person' }}</v-icon>
              </v-avatar>
              <div class="min-w-0 flex-1">
                <div class="truncate font-weight-medium">
                  {{ peer.member?.displayName || peer.member?.accountId || peer.connection?.userInfo.name || peer.key }}
                </div>
                <div class="mt-1 flex flex-wrap items-center gap-2">
                  <v-chip
                    v-if="peer.member"
                    size="x-small"
                    label
                    :color="peer.member.peerId === groupMasterPeerId ? 'primary' : undefined"
                  >
                    <v-icon start>{{ peer.member.peerId === groupMasterPeerId ? 'home' : 'person' }}</v-icon>
                    {{ peer.member.peerId === groupMasterPeerId ? 'Host' : t('multiplayer.member') }}
                  </v-chip>
                  <v-chip
                    v-if="peer.connectionState && peer.connectionState !== 'connecting' && peer.connectionState !== 'new'"
                    size="x-small"
                    label
                    :color="stateToColor[peer.connectionState]"
                  >
                    <v-icon start>signal_cellular_alt</v-icon>
                    {{ tConnectionStates[peer.connectionState] }}
                  </v-chip>
                  <v-chip
                    v-if="peer.connection?.selectedCandidate"
                    size="x-small"
                    label
                    :color="isRelay(peer.connection) ? 'warning' : 'success'"
                  >
                    {{ isRelay(peer.connection) ? t('multiplayer.relayConnection') : t('multiplayer.directConnection') }}
                  </v-chip>
                  <span
                    v-if="peer.connection?.connectionState === 'connected'"
                    class="text-caption text-medium-emphasis"
                  >
                    {{ peer.connection.ping }}ms
                  </span>
                  <v-chip v-if="peer.lanServer" size="x-small" label color="success">
                    <v-icon start>sports_esports</v-icon>
                    {{ peer.lanServer.motd || t('multiplayer.gameAvailable') }}
                  </v-chip>
                </div>
              </div>
              <v-progress-circular
                v-if="!peer.connectionState || peer.connectionState === 'connecting' || peer.connectionState === 'new'"
                indeterminate
                :size="20"
                :width="2"
              />
              <v-btn
                v-if="peer.lanServer"
                color="primary"
                prepend-icon="login"
                size="small"
                variant="flat"
                :disabled="!peer.connection?.sharing || isJoinedGameRunning(peer.connection?.id)"
                :loading="joiningSession === peer.connection?.id"
                @click="peer.connection && joinPeerGame(peer.connection, peer.lanServer, peer.member?.accountId)"
              >
                Join Server
              </v-btn>
              <v-btn
                v-if="groupRole === 'master' && peer.member && peer.member.peerId !== groupSelfPeerId && peer.connection?.connectionState === 'connected'"
                icon="home"
                size="small"
                variant="text"
                title="Transfer Host"
                @click="transferGroupMaster(peer.member.peerId)"
              />
              <v-btn
                v-if="peer.connection"
                icon="link_off"
                size="small"
                variant="text"
                color="error"
                @click="showDelete(peer.connection.id)"
              />
            </div>
          </div>

          <div v-else-if="!group" class="empty-guide mt-4">
            <div class="guide-grid">
              <div class="guide-step">
                <v-avatar color="primary" variant="tonal" size="36"><v-icon>person_search</v-icon></v-avatar>
                <div class="font-weight-bold mt-2">1. Add Friends</div>
                <div class="text-caption text-medium-emphasis mt-1">
                  Search Frost players by name, email, or Friend Code in the Friends tab and accept requests.
                </div>
                <v-btn class="mt-3" size="small" variant="tonal" color="primary" @click="section = 'friends'">
                  Open Friends
                </v-btn>
              </div>
              <div class="guide-step">
                <v-avatar color="primary" variant="tonal" size="36"><v-icon>group_add</v-icon></v-avatar>
                <div class="font-weight-bold mt-2">2. Create a Group</div>
                <div class="text-caption text-medium-emphasis mt-1">
                  Leave the Group Code blank and click Create Group above, then invite friends anytime.
                </div>
              </div>
              <div class="guide-step">
                <v-avatar color="success" variant="tonal" size="36"><v-icon>sports_esports</v-icon></v-avatar>
                <div class="font-weight-bold mt-2">3. Host &amp; Play</div>
                <div class="text-caption text-medium-emphasis mt-1">
                  Launch a world as Host and every friend in your group can click Join Server in Minecraft.
                </div>
              </div>
            </div>
          </div>

          <Hint
            v-else
            class="connection-empty"
            icon="sports_kabaddi"
            :size="64"
            text="You're in the group! Invite friends from the Friends list or share the Group Code above."
          />
        </template>

        <template v-else-if="section === 'friends'">
          <div class="panel-heading">
            <div>
              <h2 class="text-h6 font-weight-bold">Friends &amp; Requests</h2>
              <div class="text-body-2 text-medium-emphasis">
                Find Frost Launcher players by display name, email, or Friend Code.
              </div>
            </div>
            <v-chip v-if="myFriendCode" color="primary" variant="tonal" label @click="copyFriendCode">
              <v-icon start size="16">tag</v-icon>
              Your Code: {{ myFriendCode }}
              <v-icon end size="16">{{ copiedCode ? 'check' : 'content_copy' }}</v-icon>
            </v-chip>
          </div>

          <v-alert v-if="friendsError" class="mt-3" density="compact" type="error" closable @click:close="friendsError = ''">
            {{ friendsError }}
          </v-alert>

          <form class="friend-search-bar mt-4" @submit.prevent="runFriendSearch">
            <v-text-field
              v-model="friendQuery"
              density="comfortable"
              variant="outlined"
              hide-details
              clearable
              prepend-inner-icon="person_search"
              label="Search friends by name, email, or Friend Code"
              @click:clear="searchUsers('')"
            />
            <v-btn
              type="submit"
              color="primary"
              variant="flat"
              height="48"
              :loading="searching"
              :disabled="!frostUser"
            >
              Search
            </v-btn>
          </form>

          <!-- Search Results -->
          <div v-if="searchAttempted" class="mt-4">
            <div class="text-overline text-medium-emphasis mb-2">Search Results</div>
            <div v-if="searchResults.length > 0" class="connection-list mt-0">
              <div v-for="user in searchResults" :key="user.uid" class="connection-row">
                <v-avatar size="38" color="primary" variant="tonal">
                  <span class="font-weight-bold">{{ user.displayName.slice(0, 1).toUpperCase() }}</span>
                </v-avatar>
                <div class="min-w-0 flex-1">
                  <div class="font-weight-medium truncate">{{ user.displayName }}</div>
                  <div class="text-caption text-medium-emphasis truncate">
                    {{ user.email ? `${user.email} · ` : '' }}Code: {{ user.friendCode }}
                  </div>
                </div>
                <template v-if="getRelationWith(user.uid)?.status === 'accepted'">
                  <v-chip size="small" color="success" label>Friends</v-chip>
                </template>
                <template v-else-if="getRelationWith(user.uid)?.status === 'pending' && getRelationWith(user.uid)?.toUid === myUid">
                  <v-btn
                    size="small"
                    color="success"
                    variant="flat"
                    :loading="friendsBusy"
                    @click="acceptRequest(getRelationWith(user.uid)!.id)"
                  >
                    Accept Request
                  </v-btn>
                </template>
                <template v-else-if="getRelationWith(user.uid)?.status === 'pending'">
                  <v-chip size="small" color="primary" variant="tonal" label>Request Sent</v-chip>
                </template>
                <v-btn
                  v-else
                  size="small"
                  color="primary"
                  variant="flat"
                  prepend-icon="person_add"
                  :loading="friendsBusy"
                  @click="sendRequest(user)"
                >
                  Add Friend
                </v-btn>
              </div>
            </div>
            <div v-else-if="!searching" class="text-body-2 text-medium-emphasis py-2">
              No Frost users matched "{{ lastFriendQuery }}". Ask them to sign in once or double-check their Friend Code / email.
            </div>
          </div>

          <!-- Incoming Friend Requests -->
          <div v-if="incomingRequests.length > 0" class="mt-5">
            <div class="text-overline text-medium-emphasis mb-2">
              Incoming Friend Requests ({{ incomingRequests.length }})
            </div>
            <div class="connection-list mt-0">
              <div v-for="req in incomingRequests" :key="req.id" class="connection-row">
                <v-avatar size="38" color="warning" variant="tonal">
                  <span class="font-weight-bold">{{ req.fromName.slice(0, 1).toUpperCase() }}</span>
                </v-avatar>
                <div class="min-w-0 flex-1">
                  <div class="font-weight-medium truncate">{{ req.fromName }}</div>
                  <div class="text-caption text-medium-emphasis truncate">
                    {{ req.fromEmail ? `${req.fromEmail} · ` : '' }}Code: {{ req.fromCode }}
                  </div>
                </div>
                <v-btn
                  size="small"
                  color="success"
                  variant="flat"
                  prepend-icon="check"
                  :loading="friendsBusy"
                  @click="acceptRequest(req.id)"
                >
                  Accept
                </v-btn>
                <v-btn
                  size="small"
                  color="error"
                  variant="text"
                  :loading="friendsBusy"
                  @click="removeFriendOrRequest(req.id)"
                >
                  Decline
                </v-btn>
              </div>
            </div>
          </div>

          <!-- Accepted Friends -->
          <div class="mt-5">
            <div class="text-overline text-medium-emphasis mb-2">
              Friends ({{ friends.length }})
            </div>
            <div v-if="friends.length > 0" class="connection-list mt-0">
              <div v-for="friend in friends" :key="friend.uid" class="connection-row">
                <v-avatar size="38" color="success" variant="tonal">
                  <span class="font-weight-bold">{{ friend.displayName.slice(0, 1).toUpperCase() }}</span>
                </v-avatar>
                <div class="min-w-0 flex-1">
                  <div class="font-weight-medium truncate">{{ friend.displayName }}</div>
                  <div class="text-caption text-medium-emphasis truncate">
                    {{ friend.email ? `${friend.email} · ` : '' }}Code: {{ friend.friendCode }}
                  </div>
                </div>
                <v-btn
                  v-if="group"
                  size="small"
                  color="primary"
                  variant="tonal"
                  prepend-icon="send"
                  @click="inviteFriend(friend.uid)"
                >
                  {{ invitedInSession.has(friend.uid) ? 'Invited' : 'Invite to Group' }}
                </v-btn>
                <v-btn
                  v-else
                  size="small"
                  color="primary"
                  variant="flat"
                  prepend-icon="group_add"
                  :loading="joiningGroup"
                  @click="createGroupForFriend(friend)"
                >
                  Create Group &amp; Invite
                </v-btn>
                <v-btn
                  icon="person_remove"
                  size="small"
                  variant="text"
                  color="error"
                  title="Remove friend"
                  @click="removeFriendOrRequest(friend.requestId)"
                />
              </div>
            </div>
            <div v-else class="text-body-2 text-medium-emphasis py-3">
              No friends added yet. Search by display name, email, or Friend Code above to send your first request.
            </div>
          </div>

          <!-- Outgoing Requests -->
          <div v-if="outgoingRequests.length > 0" class="mt-5">
            <div class="text-overline text-medium-emphasis mb-2">
              Sent Requests ({{ outgoingRequests.length }})
            </div>
            <div class="connection-list mt-0">
              <div v-for="req in outgoingRequests" :key="req.id" class="connection-row">
                <v-avatar size="38" color="secondary" variant="tonal">
                  <span class="font-weight-bold">{{ req.toName.slice(0, 1).toUpperCase() }}</span>
                </v-avatar>
                <div class="min-w-0 flex-1">
                  <div class="font-weight-medium truncate">{{ req.toName }}</div>
                  <div class="text-caption text-medium-emphasis truncate">Pending acceptance · Code: {{ req.toCode }}</div>
                </div>
                <v-btn
                  size="small"
                  variant="text"
                  color="error"
                  @click="removeFriendOrRequest(req.id)"
                >
                  Cancel
                </v-btn>
              </div>
            </div>
          </div>
        </template>

        <template v-else-if="section === 'settings'">
          <div class="panel-heading">
            <div>
              <h2 class="text-h6 font-weight-bold">{{ t('setting.name') }}</h2>
              <div class="text-body-2 text-medium-emphasis">Connection transport and network diagnostics</div>
            </div>
          </div>
          <div class="settings-list">
            <SettingItemSelect
              v-model="multiplayerTransport"
              :title="t('setting.multiplayerTransport')"
              :description="t('setting.multiplayerTransportDescription')"
              :items="multiplayerTransportItems"
            />
          </div>
        </template>
      </section>
    </div>

    <SimpleDialog
      v-model="deleteModel"
      :title="t('multiplayer.disconnected')"
      :persistent="false"
      :width="400"
      confirm-icon="link_off"
      :confirm="t('multiplayer.confirm')"
      @confirm="doDelete"
    >
      {{ t('multiplayer.disconnectDescription', { user: deletingName, id: deleting }) }}
    </SimpleDialog>
    <SimpleDialog
      v-model="updateInstanceModel"
      :title="t('multiplayer.updateSharedInstanceTitle')"
      :persistent="true"
      :width="440"
      color="primary"
      confirm-icon="sync"
      :confirm="t('multiplayer.updateSharedInstanceConfirm')"
      @confirm="confirmUpdateInstance"
      @cancel="cancelUpdateInstance"
    >
      {{ t('multiplayer.updateSharedInstanceDescription', { instance: updatingInstance?.instanceName }) }}
    </SimpleDialog>
  </div>
</template>

<script lang="ts" setup>
import Hint from '@/components/Hint.vue'
import { useTutorial } from '@/composables/tutorial'
import PlayerAvatar from '@/components/PlayerAvatar.vue'
import SettingItemSelect from '@/components/SettingItemSelect.vue'
import SimpleDialog from '@/components/SimpleDialog.vue'
import { useService } from '@/composables'
import { useRendererCommandHost } from '@/composables/commandHost'
import { setNextFirebaseGroupSetup } from '@/composables/firebaseRoomHost'
import { useFrostAuth } from '@/composables/frostAuth'
import {
  useFrostFriends,
  type FrostFriendSummary,
  type FrostGroupInvite,
  type FrostUserProfile,
} from '@/composables/frostFriends'
import { kInstanceLaunchCoordinator } from '@/composables/instanceLaunchCoordinator'
import { kInstances } from '@/composables/instances'
import { kPeerState } from '@/composables/peers'
import { useSettings } from '@/composables/setting'
import { getErrorMessage } from '@/util/error'
import { injection } from '@/util/inject'
import { generateBaseName, generateDistinctName } from '@/util/instanceName'
import {
  findInstanceManifestMatch,
  getPeerInstanceUpdateCandidate,
  getVisibleRoomPeerMembers,
  mergeRoomPeerConnections,
} from '@/util/multiplayerTogether'
import {
  BaseServiceKey,
  InstanceInstallServiceKey,
  InstanceManifestServiceKey,
  InstanceServiceKey,
  type Peer,
} from '@xmcl/runtime-api'
import { useSimpleDialog } from '../composables/dialog'

const section = ref<'connections' | 'friends' | 'settings'>('connections')
const { t } = useI18n()
const { multiplayerTransport } = useSettings()
const { instances, selectedInstance } = injection(kInstances)
const { isRunning, launch } = injection(kInstanceLaunchCoordinator)
const commandHost = useRendererCommandHost()
const { createInstance, editInstance } = useService(InstanceServiceKey)
const { installInstanceFiles } = useService(InstanceInstallServiceKey)
const { getInstanceManifest } = useService(InstanceManifestServiceKey)
const { handleUrl } = useService(BaseServiceKey)
const { frostUser } = useFrostAuth()
const {
  myUid,
  myFriendCode,
  friends,
  incomingRequests,
  outgoingRequests,
  groupInvites,
  searchResults,
  searching,
  friendsBusy,
  friendsError,
  getRelationWith,
  searchUsers,
  sendFriendRequest,
  acceptFriendRequest,
  removeFriendOrRequest,
  inviteFriendToGroup,
  updateGroupMetadata,
} = useFrostFriends()

const multiplayerTransportItems = [
  { text: 'WebRTC', value: 'webrtc' },
  { text: 'node-datachannel', value: 'node-datachannel' },
]

const {
  otherExposedPorts,
  connections,
  group,
  groupRole,
  groupSelfPeerId,
  groupMembers,
  groupStatus,
  groupMaxPeers,
  groupState,
  groupMasterPeerId,
  createGroup,
  joinGroup,
  leaveGroup,
  transferGroupMaster,
  drop,
  natType,
  refreshingNatType,
  refreshNatType,
  runningClientInstances,
  error: groupError,
} = injection(kPeerState)

const groupId = ref(group.value || '')
const newGroupName = ref('')
const activeGroupTitle = ref('')
const localGroupError = ref('')
const copied = ref(false)
const copiedCode = ref(false)
const hostInstancePath = ref(selectedInstance.value || '')
const launchingHostInstance = ref(false)
const joiningGroup = ref(false)
const joiningSession = ref('')
const joinedInstancePaths = reactive<Record<string, string>>({})
const invitedInSession = reactive(new Set<string>())
const friendQuery = ref('')
const lastFriendQuery = ref('')
const searchAttempted = ref(false)

const displayedGroupError = computed(() =>
  localGroupError.value || (groupError.value ? getErrorMessage(groupError.value) : ''),
)

const friendsBadgeCount = computed(() => incomingRequests.value.length + groupInvites.value.length)

const instanceItems = computed(() =>
  instances.value
    .filter((instance) => instance.edition !== 'bedrock')
    .map((instance) => ({
      title: instance.name || instance.path,
      value: instance.path,
    })),
)

watch(
  [instances, selectedInstance],
  () => {
    if (!hostInstancePath.value && selectedInstance.value) {
      hostInstancePath.value = selectedInstance.value
    } else if (!hostInstancePath.value && instanceItems.value.length > 0) {
      hostInstancePath.value = instanceItems.value[0].value
    }
  },
  { immediate: true },
)

const isJoinedGameRunning = (connectionId?: string) => !!connectionId &&
  !!joinedInstancePaths[connectionId] &&
  (
    isRunning(joinedInstancePaths[connectionId]) ||
    runningClientInstances.value.includes(joinedInstancePaths[connectionId])
  )
const joinError = ref('')

const peerItems = computed(() => {
  const roomMemberIds = new Set(groupMembers.value.map(({ peerId }) => peerId))
  const visibleMembers = getVisibleRoomPeerMembers(
    groupMembers.value,
    groupSelfPeerId.value,
    groupMasterPeerId.value,
  )
  const visibleMemberIds = new Set(visibleMembers.map(({ peerId }) => peerId))
  const visibleConnections = connections.value.filter((connection) =>
    !connection.remoteId ||
    !roomMemberIds.has(connection.remoteId) ||
    visibleMemberIds.has(connection.remoteId),
  )
  return mergeRoomPeerConnections(visibleMembers, visibleConnections).map((peer) => {
    const { member, connection } = peer
    return {
      ...peer,
      member,
      connection,
      connectionState: connection?.connectionState,
      lanServer: connection
        ? otherExposedPorts.value.find(({ session }) => session === connection.id)
        : undefined,
    }
  })
})

const activeHostServer = computed(() => {
  for (const item of peerItems.value) {
    if (item.connection && item.lanServer) {
      return {
        connection: item.connection,
        lanServer: item.lanServer,
        member: item.member,
        displayName:
          item.member?.displayName ||
          item.connection.userInfo.name ||
          'Host',
      }
    }
  }
  return undefined
})

const isHostBroadcasting = computed(() => runningClientInstances.value.length > 0)

watch(
  [group, groupRole, () => runningClientInstances.value.join(',')],
  ([roomId, role]) => {
    if (!roomId || role !== 'master') return
    const active = runningClientInstances.value.length > 0
    const inst = instances.value.find((i) => i.path === (hostInstancePath.value || runningClientInstances.value[0]))
    void updateGroupMetadata(roomId, {
      ...(activeGroupTitle.value ? { name: activeGroupTitle.value } : {}),
      hostedServer: active
        ? {
            motd: inst?.name || 'Minecraft Server',
            instanceName: inst?.name,
            active: true,
            updatedAt: Date.now(),
          }
        : null,
    })
  },
)

watch(group, (value) => {
  if (value) {
    groupId.value = value
    localGroupError.value = ''
  } else {
    invitedInSession.clear()
    activeGroupTitle.value = ''
  }
}, { immediate: true })

const natIcons = computed(() => ({
  Blocked: '⛔',
  'Open Internet': '🌐',
  'Full Cone': '🍦',
  'Restrict NAT': '⭕',
  'Restrict Port NAT': '🛑',
  'Symmetric UDP Firewall': '🧱',
  'Symmetric NAT': '↔️',
  Unknown: '❓',
}))
const tNatType = computed(() => ({
  'Open Internet': t('natType.openInternet'),
  'Full Cone': t('natType.fullCone'),
  'Restrict NAT': t('natType.restrictNat'),
  'Restrict Port NAT': t('natType.restrictPortNat'),
  'Symmetric UDP Firewall': t('natType.symmetricUDPFirewall'),
  'Symmetric NAT': t('natType.symmetricNat'),
  Blocked: t('natType.blocked'),
  Unknown: t('natType.unknown'),
}))
const tGroupState = computed(() => ({
  connected: t('peerGroupState.connected'),
  connecting: t('peerGroupState.connecting'),
  closed: t('peerGroupState.closed'),
  closing: t('peerGroupState.closing'),
}))
const tConnectionStates = computed(() => ({
  closed: t('peerConnectionState.closed'),
  connected: t('peerConnectionState.connected'),
  connecting: t('peerConnectionState.connecting'),
  disconnected: t('peerConnectionState.disconnected'),
  failed: t('peerConnectionState.failed'),
  new: t('peerConnectionState.new'),
}))
const stateToColor: Record<string, string> = {
  connected: 'success',
  connecting: 'primary',
  disconnected: 'error',
  failed: 'error',
  closed: 'secondary',
}
const isRelay = (connection: (typeof connections.value)[number]) =>
  connection.selectedCandidate?.local.type === 'relay' || connection.selectedCandidate?.remote.type === 'relay'

async function joinPeerGame(
  connection: Peer,
  server: { port: number },
  accountId?: string,
) {
  if (!connection.sharing || joiningSession.value) return
  joiningSession.value = connection.id
  joinError.value = ''
  try {
    const manifest = connection.sharing
    const upstream = {
      type: 'peer' as const,
      id: accountId || '',
      ...(accountId ? { accountId } : {}),
      ...(manifest.fingerprint ? { fingerprint: manifest.fingerprint } : {}),
    }
    const matchedInstance = await findInstanceManifestMatch(
      instances.value,
      manifest,
      accountId,
      (candidate) => getInstanceManifest({ path: candidate.path }),
    )
    let instancePath = matchedInstance?.path
    if (matchedInstance) {
      if (
        matchedInstance.upstream?.type === 'peer' &&
        (!matchedInstance.upstream.accountId || matchedInstance.upstream.accountId === accountId) &&
        (
          matchedInstance.upstream.accountId !== upstream.accountId ||
          matchedInstance.upstream.fingerprint !== upstream.fingerprint
        )
      ) {
        await editInstance({ instancePath: matchedInstance.path, upstream })
      }
    }
    if (!instancePath) {
      const updateCandidate = getPeerInstanceUpdateCandidate(instances.value, manifest, accountId)
      if (updateCandidate) {
        const confirmed = await requestInstanceUpdate(updateCandidate.name)
        if (!confirmed) return
        await installInstanceFiles({
          path: updateCandidate.path,
          files: JSON.parse(JSON.stringify(manifest.files)),
          upstream,
        })
        await editInstance({ instancePath: updateCandidate.path, upstream })
        instancePath = updateCandidate.path
      }
    }
    if (!instancePath) {
      const name = generateDistinctName(
        manifest.name || generateBaseName(manifest.runtime),
        instances.value.map((instance) => instance.name),
      )
      instancePath = await createInstance({
        name,
        description: manifest.description,
        runtime: { ...manifest.runtime },
        vmOptions: manifest.vmOptions ? [...manifest.vmOptions] : undefined,
        mcOptions: manifest.mcOptions ? [...manifest.mcOptions] : undefined,
        minMemory: manifest.minMemory,
        maxMemory: manifest.maxMemory,
        upstream,
      })
      await installInstanceFiles({
        path: instancePath,
        files: JSON.parse(JSON.stringify(manifest.files)),
        upstream,
      })
    }
    joinedInstancePaths[connection.id] = instancePath
    const pid = await launch(instancePath, () => commandHost.dispatch('instance.launch', {
      instance: instancePath,
      server: { host: '127.0.0.1', port: server.port },
    }))
    if (typeof pid !== 'number') delete joinedInstancePaths[connection.id]
  } catch (error) {
    delete joinedInstancePaths[connection.id]
    joinError.value = getErrorMessage(error)
  } finally {
    joiningSession.value = ''
  }
}

async function launchHostInstance() {
  if (!hostInstancePath.value || launchingHostInstance.value) return
  launchingHostInstance.value = true
  try {
    await launch(hostInstancePath.value, () => commandHost.dispatch('instance.launch', {
      instance: hostInstancePath.value,
    }))
  } finally {
    launchingHostInstance.value = false
  }
}

async function onJoin() {
  if (joiningGroup.value) return
  joiningGroup.value = true
  localGroupError.value = ''
  try {
    if (group.value) {
      await leaveGroup()
      groupId.value = ''
    } else {
      const roomId = groupId.value.trim()
      if (roomId) {
        activeGroupTitle.value = ''
        await joinGroup(roomId)
      } else {
        const title = newGroupName.value.trim()
        activeGroupTitle.value = title
        setNextFirebaseGroupSetup({ name: title || undefined })
        await createGroup()
        newGroupName.value = ''
      }
    }
  } catch (error) {
    localGroupError.value = getErrorMessage(error)
  } finally {
    joiningGroup.value = false
  }
}

async function joinInvitedGroup(invite: FrostGroupInvite) {
  if (joiningGroup.value) return
  joiningGroup.value = true
  localGroupError.value = ''
  try {
    activeGroupTitle.value = invite.name
    groupId.value = invite.roomId
    await joinGroup(invite.roomId)
    section.value = 'connections'
  } catch (error) {
    localGroupError.value = getErrorMessage(error)
  } finally {
    joiningGroup.value = false
  }
}

async function createGroupForFriend(friend: FrostFriendSummary) {
  if (joiningGroup.value) return
  joiningGroup.value = true
  localGroupError.value = ''
  try {
    const title = `${friend.displayName}'s Squad`
    activeGroupTitle.value = title
    setNextFirebaseGroupSetup({ name: title, invitedUids: [friend.uid] })
    await createGroup()
    invitedInSession.add(friend.uid)
    section.value = 'connections'
  } catch (error) {
    localGroupError.value = getErrorMessage(error)
  } finally {
    joiningGroup.value = false
  }
}

async function inviteFriend(friendUid: string) {
  if (!group.value) return
  await inviteFriendToGroup(group.value, friendUid, activeGroupTitle.value || undefined)
  invitedInSession.add(friendUid)
}

async function runFriendSearch() {
  lastFriendQuery.value = friendQuery.value.trim()
  searchAttempted.value = !!lastFriendQuery.value
  await searchUsers(friendQuery.value)
}

async function sendRequest(user: FrostUserProfile) {
  await sendFriendRequest(user)
}

async function acceptRequest(requestId: string) {
  await acceptFriendRequest(requestId)
}

function copyGroup() {
  if (!groupId.value) return
  windowController.writeClipboard(groupId.value)
  copied.value = true
  setTimeout(() => { copied.value = false }, 3_000)
}

function copyFriendCode() {
  if (!myFriendCode.value) return
  windowController.writeClipboard(myFriendCode.value)
  copiedCode.value = true
  setTimeout(() => { copiedCode.value = false }, 2_500)
}

function onDrop(event: DragEvent) {
  const url = event.dataTransfer?.getData('xmcl/url')
  if (url) handleUrl(url)
}

const {
  show: showDelete,
  target: deleting,
  confirm: doDelete,
  model: deleteModel,
} = useSimpleDialog<string>((id) => {
  if (id) drop(id)
})
const deletingName = computed(() => connections.value.find((connection) => connection.id === deleting.value)?.userInfo.name)

type InstanceUpdateConfirmation = {
  instanceName: string
}
let resolveInstanceUpdate: ((confirmed: boolean) => void) | undefined
const {
  show: showUpdateInstance,
  target: updatingInstance,
  confirm: confirmUpdateInstance,
  cancel: cancelUpdateInstance,
  model: updateInstanceModel,
} = useSimpleDialog<InstanceUpdateConfirmation>(
  () => {
    resolveInstanceUpdate?.(true)
    resolveInstanceUpdate = undefined
  },
  () => {
    resolveInstanceUpdate?.(false)
    resolveInstanceUpdate = undefined
  },
)
function requestInstanceUpdate(instanceName: string) {
  return new Promise<boolean>((resolve) => {
    resolveInstanceUpdate?.(false)
    resolveInstanceUpdate = resolve
    showUpdateInstance({ instanceName })
  })
}
onScopeDispose(() => {
  resolveInstanceUpdate?.(false)
  resolveInstanceUpdate = undefined
})

onMounted(() => {
  void refreshNatType()
})

useTutorial(
  computed(() => [
    {
      element: '#multiplayer-rail',
      popover: {
        title: t('tutorial.multiplayer.railTitle'),
        description: t('tutorial.multiplayer.railDescription'),
      },
    },
    {
      element: '#multiplayer-join',
      popover: {
        title: t('tutorial.multiplayer.groupTitle'),
        description: t('tutorial.multiplayer.groupDescription'),
      },
    },
    {
      element: '#multiplayer-content',
      popover: {
        title: t('tutorial.multiplayer.contentTitle'),
        description: t('tutorial.multiplayer.contentDescription'),
      },
    },
  ]),
)
</script>

<style scoped>
.multiplayer-desktop {
  --workspace-side-panel-width: 280px;
  display: grid;
  grid-template-columns: var(--workspace-side-panel-width) minmax(0, 1fr);
  overflow: hidden;
}

.desktop-rail {
  display: flex;
  min-height: 0;
  flex-direction: column;
  justify-content: space-between;
  padding: 18px 12px 14px;
}

.rail-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 8px 14px;
}

.rail-profile {
  padding: 8px 10px;
  border: 1px solid rgba(var(--v-border-color), calc(var(--v-border-opacity) * 0.8));
  border-radius: 8px;
  background: rgba(var(--v-theme-on-surface), 0.035);
}

.rail-code-btn {
  display: inline-flex;
  align-items: center;
  border: 0;
  padding: 0;
  background: transparent;
  cursor: pointer;
}

.rail-nav {
  padding: 0;
}

.rail-network {
  padding: 14px 10px 4px;
  border-top: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.rail-network-row {
  min-height: 34px;
  padding: 6px 8px;
  border-radius: 6px;
  background: rgba(var(--v-theme-on-surface), 0.035);
}

.desktop-main {
  display: grid;
  min-width: 0;
  min-height: 0;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 12px;
  padding: 12px;
  overflow: hidden;
}

.join-panel {
  min-width: 0;
  padding: 16px 20px;
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 8px;
  background: rgba(var(--v-theme-surface), 0.86);
}

.join-heading,
.panel-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.join-controls {
  display: grid;
  align-items: center;
  grid-template-columns: minmax(220px, 1fr) auto auto;
  gap: 10px;
  margin-top: 14px;
}

.join-controls--creating {
  grid-template-columns: minmax(180px, 1fr) minmax(200px, 1fr) auto auto;
}

.invites-grid {
  display: grid;
  gap: 8px;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
}

.invite-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid rgba(var(--v-theme-primary), 0.35);
  border-radius: 8px;
  background: rgba(var(--v-theme-primary), 0.07);
}

.content-panel {
  min-width: 0;
  min-height: 0;
  padding: 6px 8px 18px;
  overflow: auto;
}

.host-server-card,
.member-join-card {
  padding: 14px 16px;
  border: 1px solid rgba(var(--v-theme-primary), 0.3);
  border-radius: 8px;
  background: rgba(var(--v-theme-surface), 0.72);
}

.host-server-controls {
  display: grid;
  grid-template-columns: minmax(200px, 1fr) auto;
  align-items: center;
  gap: 10px;
}

.friend-search-bar {
  display: grid;
  grid-template-columns: minmax(220px, 1fr) auto;
  gap: 10px;
  align-items: center;
}

.guide-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 12px;
}

.guide-step {
  padding: 16px;
  border: 1px solid rgba(var(--v-border-color), calc(var(--v-border-opacity) * 0.75));
  border-radius: 8px;
  background: rgba(var(--v-theme-surface), 0.55);
}

.connection-list {
  display: grid;
  gap: 8px;
  margin-top: 16px;
}

.connection-row {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 12px;
  padding: 11px 12px;
  border: 1px solid rgba(var(--v-border-color), calc(var(--v-border-opacity) * 0.75));
  border-radius: 6px;
}

.connection-empty {
  min-height: 150px;
  margin-top: 16px;
}

.settings-list {
  margin-top: 14px;
}

@media (max-width: 920px) {
  .multiplayer-desktop {
    --workspace-side-panel-width: 220px;
  }

  .desktop-main {
    gap: 8px;
    padding: 8px;
  }

  .join-panel {
    padding: 12px 14px;
  }

  .join-controls--creating,
  .host-server-controls {
    grid-template-columns: 1fr;
  }

  .content-panel {
    padding: 4px 6px 12px;
  }

  .rail-brand .text-caption {
    display: none;
  }
}

@media (max-height: 520px) {
  .desktop-rail {
    padding-top: 10px;
  }

  .rail-brand {
    padding-bottom: 8px;
  }

  .join-panel {
    padding-top: 10px;
    padding-bottom: 10px;
  }

  .join-heading .text-body-2 {
    display: none;
  }

  .join-controls {
    margin-top: 8px;
  }
}
</style>
