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
                  ? 'Start your group server below, invite friends, and play together directly.'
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
                    <v-chip
                      size="x-small"
                      label
                      :color="friend.online ? 'success' : undefined"
                      :variant="friend.online ? 'tonal' : 'outlined'"
                      class="mr-2"
                    >
                      {{ friend.online ? 'Online' : 'Offline' }}
                    </v-chip>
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

        <div v-if="!group && myGroups.length > 0" class="invites-strip mt-3">
          <div class="text-caption font-weight-bold text-primary mb-2">
            Your Saved Groups
          </div>
          <div class="invites-grid">
            <div v-for="saved in myGroups" :key="saved.roomId" class="invite-card">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">
                  <span class="font-weight-medium truncate">{{ saved.name }}</span>
                  <v-chip
                    size="x-small"
                    :color="saved.status === 'open' ? 'success' : undefined"
                    variant="tonal"
                    label
                  >
                    {{ saved.status === 'open' ? 'Active' : 'Saved' }}
                  </v-chip>
                </div>
                <div class="text-caption text-medium-emphasis truncate">
                  Code: {{ saved.roomId }}
                </div>
              </div>
              <div class="flex items-center gap-1">
                <v-btn
                  color="primary"
                  size="small"
                  variant="flat"
                  :loading="joiningGroup"
                  @click="joinInvitedGroup(saved)"
                >
                  Reopen
                </v-btn>
                <v-btn
                  icon="delete_outline"
                  size="x-small"
                  color="error"
                  variant="text"
                  :loading="friendsBusy"
                  @click="removeSavedGroup(saved.roomId)"
                />
              </div>
            </div>
          </div>
        </div>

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
          <!-- Dedicated Group Server Manager Card (Host) -->
          <div v-if="group && groupRole === 'master'" class="host-server-card mb-4">
            <div v-if="serverSupported" class="mb-3 flex flex-wrap items-center gap-2 border-b pb-3">
              <v-select
                :model-value="serverState.id"
                :items="serverProfileItems"
                item-title="title"
                item-value="value"
                label="Saved Local Server on Your PC"
                density="compact"
                variant="outlined"
                hide-details
                class="min-w-[260px] flex-1"
                :disabled="serverState.status !== 'stopped' || serverBusy"
                @update:model-value="onSelectServerProfile"
              />
              <v-btn
                color="primary"
                variant="tonal"
                size="small"
                prepend-icon="add"
                :disabled="serverState.status !== 'stopped' || serverBusy"
                @click="openCreateServerDialog"
              >
                Create New Server
              </v-btn>
              <v-btn
                color="error"
                variant="tonal"
                size="small"
                prepend-icon="delete_outline"
                :disabled="!canDeleteActiveServer"
                @click="openDeleteServerDialog"
              >
                Delete Server
              </v-btn>
            </div>

            <v-alert
              v-if="!serverState.installed && reusableServerProfiles.length > 0"
              class="mb-3"
              density="compact"
              type="info"
              variant="tonal"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span>
                  You already have {{ reusableServerProfiles.length }} saved server(s) on this PC. Start an old one or continue creating this new one:
                </span>
                <div class="flex flex-wrap gap-2">
                  <v-btn
                    v-for="oldSrv in reusableServerProfiles.slice(0, 3)"
                    :key="oldSrv.id"
                    size="x-small"
                    color="primary"
                    variant="flat"
                    :disabled="serverState.status !== 'stopped' || serverBusy"
                    @click="onSelectServerProfile(oldSrv.id)"
                  >
                    Use "{{ oldSrv.name }}"
                  </v-btn>
                </div>
              </div>
            </v-alert>

            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <v-icon color="primary">dns</v-icon>
                  <h2 class="text-subtitle-1 font-weight-bold">{{ serverState.name || serverState.motd || 'Frost Together Server' }}</h2>
                  <v-chip size="x-small" label :color="serverStatusColor">
                    {{ serverStatusLabel }}
                  </v-chip>
                  <v-chip size="x-small" label variant="tonal">
                    {{ serverState.software.toUpperCase() }} {{ serverState.mcVersion }}
                  </v-chip>
                  <v-chip size="x-small" label variant="tonal">
                    {{ serverState.ramGb }} GB RAM
                  </v-chip>
                </div>
                <p class="text-caption text-medium-emphasis mt-1">
                  Start the dedicated server for this group. Both you and your friends can join directly once it's live—use the <strong>≡</strong> menu to open Console, RAM, Software &amp; Plugins.
                </p>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <v-btn
                  v-if="serverState.status === 'stopped'"
                  color="success"
                  variant="flat"
                  prepend-icon="play_arrow"
                  :loading="serverBusy"
                  :disabled="!serverSupported"
                  @click="startServer"
                >
                  Start Server
                </v-btn>
                <template v-else>
                  <v-btn
                    color="warning"
                    variant="tonal"
                    prepend-icon="pause"
                    :loading="serverState.status === 'stopping'"
                    :disabled="serverState.status === 'installing'"
                    @click="stopServer"
                  >
                    Stop
                  </v-btn>
                  <v-btn
                    color="primary"
                    variant="tonal"
                    prepend-icon="restart_alt"
                    :disabled="serverState.status === 'installing' || serverState.status === 'stopping'"
                    @click="restartServer"
                  >
                    Restart
                  </v-btn>
                </template>

                <v-btn
                  v-if="serverState.status === 'running' || serverState.status === 'starting'"
                  color="primary"
                  variant="flat"
                  prepend-icon="sports_esports"
                  :disabled="!selectedJoinInstancePath"
                  :loading="launchingHostClient"
                  @click="joinLocalHostedServer"
                >
                  Join in Minecraft
                </v-btn>

                <v-btn
                  data-testid="server-manager-menu"
                  icon
                  variant="tonal"
                  color="primary"
                  title="Server Console, RAM, Software & Plugins"
                  @click="openServerDrawer('console')"
                >
                  <v-icon>menu</v-icon>
                </v-btn>
              </div>
            </div>

            <div class="mt-3 flex flex-wrap items-center gap-3">
              <v-select
                v-if="instanceItems.length > 0"
                v-model="selectedJoinInstancePath"
                :items="instanceItems"
                item-title="title"
                item-value="value"
                label="Your Minecraft Client to Join With"
                density="compact"
                variant="outlined"
                hide-details
                class="max-w-xs"
              />
              <v-chip
                v-if="serverState.status === 'running' || serverState.status === 'starting'"
                size="small"
                variant="outlined"
                color="success"
                @click="copyAddress(`127.0.0.1:${serverState.port}`)"
              >
                <v-icon start size="14">link</v-icon>
                Tunnel: 127.0.0.1:{{ serverState.port }}
                <v-icon end size="14">{{ copiedAddr ? 'check' : 'content_copy' }}</v-icon>
              </v-chip>
              <v-chip
                v-if="(serverState.status === 'running' || serverState.status === 'starting') && serverState.directAddress"
                size="small"
                variant="outlined"
                color="primary"
                @click="copyAddress(serverState.directAddress)"
              >
                <v-icon start size="14">public</v-icon>
                UPnP Direct: {{ serverState.directAddress }}
                <v-icon end size="14">{{ copiedAddr ? 'check' : 'content_copy' }}</v-icon>
              </v-chip>
              <v-chip
                v-if="(serverState.status === 'running' || serverState.status === 'starting') && serverState.lanAddress"
                size="small"
                variant="outlined"
                @click="copyAddress(serverState.lanAddress)"
              >
                <v-icon start size="14">lan</v-icon>
                LAN: {{ serverState.lanAddress }}
                <v-icon end size="14">{{ copiedAddr ? 'check' : 'content_copy' }}</v-icon>
              </v-chip>
            </div>

            <v-alert
              v-if="serverNeedsRestart && (serverState.status === 'running' || serverState.status === 'starting')"
              class="mt-3"
              density="compact"
              type="warning"
              variant="tonal"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span>New plugins or mods were installed while the server is running. Restart the server to load them!</span>
                <v-btn
                  size="x-small"
                  color="warning"
                  variant="flat"
                  prepend-icon="restart_alt"
                  :loading="serverBusy"
                  @click="restartServer"
                >
                  Restart Server Now
                </v-btn>
              </div>
            </v-alert>

            <v-alert
              v-if="serverError || serverState.error"
              class="mt-3"
              density="compact"
              type="error"
              closable
              @click:close="serverError = ''"
            >
              {{ serverError || serverState.error }}
            </v-alert>
          </div>

          <!-- Member Quick-Join Banner -->
          <div v-if="group && groupRole === 'member'" class="member-join-card mb-4">
            <div v-if="activeJoinEndpoint" class="flex flex-wrap items-center justify-between gap-3">
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <v-icon color="success">sports_esports</v-icon>
                  <span class="text-subtitle-1 font-weight-bold">Server Ready to Join!</span>
                  <v-chip
                    size="x-small"
                    :color="activeJoinEndpoint.via === 'relay' ? 'primary' : 'success'"
                    label
                  >
                    {{ activeJoinEndpoint.via === 'relay' ? 'Firebase Relay' : 'Direct P2P' }}
                  </v-chip>
                  <v-chip
                    size="x-small"
                    variant="outlined"
                    color="primary"
                    @click="copyAddress(`127.0.0.1:${activeJoinEndpoint.port}`)"
                  >
                    127.0.0.1:{{ activeJoinEndpoint.port }}
                    <v-icon end size="12">{{ copiedAddr ? 'check' : 'content_copy' }}</v-icon>
                  </v-chip>
                </div>
                <div class="text-body-2 text-medium-emphasis truncate mt-1">
                  {{ activeJoinEndpoint.motd || 'Minecraft Server' }}
                  <template v-if="activeGroupHostedServer?.instanceName"> · {{ activeGroupHostedServer.instanceName }}</template>
                  · Hosted by {{ activeJoinEndpoint.displayName }}
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <v-select
                  v-if="!activeJoinEndpoint.sharing && instanceItems.length > 0"
                  v-model="selectedJoinInstancePath"
                  :items="instanceItems"
                  item-title="title"
                  item-value="value"
                  label="Client Instance"
                  density="compact"
                  variant="outlined"
                  hide-details
                  class="w-52"
                />
                <v-btn
                  v-if="activeJoinEndpoint.via === 'webrtc' && activeJoinEndpoint.connection && activeJoinEndpoint.lanServer"
                  color="success"
                  size="large"
                  variant="flat"
                  prepend-icon="login"
                  :disabled="(!activeJoinEndpoint.sharing && !selectedJoinInstancePath) || isJoinedGameRunning(activeJoinEndpoint.connection.id)"
                  :loading="joiningSession === activeJoinEndpoint.connection.id"
                  @click="joinPeerGame(activeJoinEndpoint.connection, activeJoinEndpoint.lanServer, activeJoinEndpoint.accountId)"
                >
                  Join Server in Minecraft
                </v-btn>
                <v-btn
                  v-else
                  color="success"
                  size="large"
                  variant="flat"
                  prepend-icon="login"
                  :disabled="!selectedJoinInstancePath"
                  :loading="launchingHostClient"
                  @click="launchIntoServer('127.0.0.1', activeJoinEndpoint.port)"
                >
                  Join Server in Minecraft
                </v-btn>
              </div>
            </div>
            <div v-else-if="activeGroupHostedServer?.active" class="flex flex-col gap-3">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <v-icon color="primary">dns</v-icon>
                    <span class="text-subtitle-1 font-weight-bold">
                      Host Server Live: {{ activeGroupHostedServer.motd || 'Minecraft Server' }}
                    </span>
                    <v-chip v-if="activeGroupHostedServer.instanceName" size="x-small" color="primary" label>
                      {{ activeGroupHostedServer.instanceName }}
                    </v-chip>
                    <v-chip
                      size="x-small"
                      label
                      :color="
                        relayState.status === 'error'
                          ? 'error'
                          : activeGroupHostedServer.status === 'starting'
                            ? 'info'
                            : 'warning'
                      "
                    >
                      {{
                        relayState.status === 'error'
                          ? 'Tunnel Error'
                          : activeGroupHostedServer.status === 'starting' || activeGroupHostedServer.ready === false
                            ? 'Host Server Booting...'
                            : hostPeerConnectionState === 'failed'
                              ? 'Activating Firebase Relay...'
                              : 'Connecting P2P / Relay...'
                      }}
                    </v-chip>
                  </div>
                  <div class="text-caption text-medium-emphasis mt-1">
                    {{
                      relayState.status === 'error'
                        ? (relayState.error || 'Relay tunnel hit an error. Click Retry Tunnel or use Direct/LAN Join below.')
                        : activeGroupHostedServer.status === 'starting' || activeGroupHostedServer.ready === false
                          ? 'Host started the Minecraft server and it is still loading world files. Join button will appear automatically as soon as it finishes booting.'
                          : hostPeerConnectionState === 'failed'
                            ? 'Direct P2P was blocked by NAT — switching automatically to Firebase Relay Tunnel...'
                            : 'Trying direct P2P first, with automatic Firebase Relay fallback if needed...'
                    }}
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <v-select
                    v-if="instanceItems.length > 0"
                    v-model="selectedJoinInstancePath"
                    :items="instanceItems"
                    item-title="title"
                    item-value="value"
                    label="Client Instance"
                    density="compact"
                    variant="outlined"
                    hide-details
                    class="w-52"
                  />
                  <v-btn
                    v-if="activeGroupHostedServer.directAddress"
                    color="success"
                    variant="flat"
                    prepend-icon="public"
                    :disabled="!selectedJoinInstancePath"
                    :loading="launchingHostClient"
                    @click="joinDirectServerAddress(activeGroupHostedServer.directAddress)"
                  >
                    Join Direct ({{ activeGroupHostedServer.directAddress }})
                  </v-btn>
                  <v-btn
                    v-if="activeGroupHostedServer.lanAddress"
                    color="primary"
                    variant="tonal"
                    prepend-icon="lan"
                    :disabled="!selectedJoinInstancePath"
                    :loading="launchingHostClient"
                    @click="joinDirectServerAddress(activeGroupHostedServer.lanAddress)"
                  >
                    Join LAN ({{ activeGroupHostedServer.lanAddress }})
                  </v-btn>
                  <v-btn
                    color="warning"
                    variant="tonal"
                    prepend-icon="sync"
                    :loading="joiningGroup"
                    @click="reconnectGroupTunnel"
                  >
                    Retry Tunnel
                  </v-btn>
                </div>
              </div>
              <v-alert v-if="joinError" density="compact" type="error" closable @click:close="joinError = ''">
                {{ joinError }}
              </v-alert>
            </div>
            <div v-else class="flex items-center gap-3 text-body-2 text-medium-emphasis">
              <v-progress-circular indeterminate size="18" width="2" color="primary" />
              <span>Connected to group. Waiting for the host to start the server...</span>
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
                    ? 'Players currently connected in this Firebase group'
                    : 'Create a group, start a server (Paper / Spigot / Fabric / Vanilla), and invite friends.'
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
                    v-if="peer.member?.peerId === groupMasterPeerId && groupRole === 'member' && activeJoinEndpoint?.via === 'relay'"
                    size="x-small"
                    label
                    color="success"
                  >
                    <v-icon start>swap_horiz</v-icon>
                    Firebase Relay
                  </v-chip>
                  <v-chip
                    v-else-if="peer.connectionState && peer.connectionState !== 'connecting' && peer.connectionState !== 'new'"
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
                v-if="(!peer.connectionState || peer.connectionState === 'connecting' || peer.connectionState === 'new') && !(peer.member?.peerId === groupMasterPeerId && groupRole === 'member' && activeJoinEndpoint)"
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
                :disabled="(!peer.connection?.sharing && !selectedJoinInstancePath) || isJoinedGameRunning(peer.connection?.id)"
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
                  Click Create Group above, then invite accepted friends anytime.
                </div>
              </div>
              <div class="guide-step">
                <v-avatar color="success" variant="tonal" size="36"><v-icon>dns</v-icon></v-avatar>
                <div class="font-weight-bold mt-2">3. Start Server &amp; Play</div>
                <div class="text-caption text-medium-emphasis mt-1">
                  Start Paper, Spigot, Fabric, or Vanilla right inside the group and everyone joins directly!
                </div>
              </div>
            </div>
          </div>

          <Hint
            v-else
            class="connection-empty"
            icon="sports_kabaddi"
            :size="64"
            text="You're in the group! Start the server above or invite friends from your Friends list."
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
                <v-avatar size="38" :color="user.online ? 'success' : 'primary'" variant="tonal">
                  <span class="font-weight-bold">{{ user.displayName.slice(0, 1).toUpperCase() }}</span>
                </v-avatar>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="font-weight-medium truncate">{{ user.displayName }}</span>
                    <v-chip
                      size="x-small"
                      label
                      :color="user.online ? 'success' : undefined"
                      :variant="user.online ? 'tonal' : 'outlined'"
                    >
                      <span class="presence-dot" :class="user.online ? 'presence-dot--online' : 'presence-dot--offline'" />
                      {{ user.online ? 'Online' : 'Offline' }}
                    </v-chip>
                  </div>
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
                <v-avatar size="38" :color="isUserOnline(req.fromUid) ? 'success' : 'warning'" variant="tonal">
                  <span class="font-weight-bold">{{ req.fromName.slice(0, 1).toUpperCase() }}</span>
                </v-avatar>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="font-weight-medium truncate">{{ req.fromName }}</span>
                    <v-chip
                      size="x-small"
                      label
                      :color="isUserOnline(req.fromUid) ? 'success' : undefined"
                      :variant="isUserOnline(req.fromUid) ? 'tonal' : 'outlined'"
                    >
                      <span class="presence-dot" :class="isUserOnline(req.fromUid) ? 'presence-dot--online' : 'presence-dot--offline'" />
                      {{ isUserOnline(req.fromUid) ? 'Online' : 'Offline' }}
                    </v-chip>
                  </div>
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
            <div class="flex items-center gap-2 text-overline text-medium-emphasis mb-2">
              <span>Friends ({{ friends.length }})</span>
              <v-chip
                v-if="friends.length > 0"
                size="x-small"
                :color="onlineFriendsCount > 0 ? 'success' : undefined"
                :variant="onlineFriendsCount > 0 ? 'tonal' : 'outlined'"
                label
              >
                <span class="presence-dot" :class="onlineFriendsCount > 0 ? 'presence-dot--online' : 'presence-dot--offline'" />
                {{ onlineFriendsCount }} Online
              </v-chip>
            </div>
            <div v-if="friends.length > 0" class="connection-list mt-0">
              <div
                v-for="friend in friends"
                :key="friend.uid"
                class="connection-row"
                :class="{ 'connection-row--offline': !friend.online }"
              >
                <v-avatar size="38" :color="friend.online ? 'success' : 'secondary'" variant="tonal">
                  <span class="font-weight-bold">{{ friend.displayName.slice(0, 1).toUpperCase() }}</span>
                </v-avatar>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="font-weight-medium truncate">{{ friend.displayName }}</span>
                    <v-chip
                      size="x-small"
                      label
                      :color="friend.online ? 'success' : undefined"
                      :variant="friend.online ? 'tonal' : 'outlined'"
                    >
                      <span class="presence-dot" :class="friend.online ? 'presence-dot--online' : 'presence-dot--offline'" />
                      {{ friend.online ? 'Online' : 'Offline' }}
                    </v-chip>
                  </div>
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
              <div
                v-for="req in outgoingRequests"
                :key="req.id"
                class="connection-row"
                :class="{ 'connection-row--offline': !isUserOnline(req.toUid) }"
              >
                <v-avatar size="38" :color="isUserOnline(req.toUid) ? 'success' : 'secondary'" variant="tonal">
                  <span class="font-weight-bold">{{ req.toName.slice(0, 1).toUpperCase() }}</span>
                </v-avatar>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="font-weight-medium truncate">{{ req.toName }}</span>
                    <v-chip
                      size="x-small"
                      label
                      :color="isUserOnline(req.toUid) ? 'success' : undefined"
                      :variant="isUserOnline(req.toUid) ? 'tonal' : 'outlined'"
                    >
                      <span class="presence-dot" :class="isUserOnline(req.toUid) ? 'presence-dot--online' : 'presence-dot--offline'" />
                      {{ isUserOnline(req.toUid) ? 'Online' : 'Offline' }}
                    </v-chip>
                  </div>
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
            <div class="ram-box mt-4">
              <div class="font-weight-bold mb-1">Custom TURN Relay (Optional)</div>
              <div class="text-caption text-medium-emphasis mb-3">
                Built-in Firebase Relay connects friends automatically whenever Direct P2P is blocked by strict NAT or CGNAT. You only need a Custom TURN server if you run your own coturn relay.
              </div>
              <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                <v-text-field
                  v-model="draftTurnUrl"
                  label="TURN Server URL"
                  placeholder="turn:your-turn-host:3478"
                  density="compact"
                  variant="outlined"
                  hide-details
                />
                <v-text-field
                  v-model="draftTurnUser"
                  label="TURN Username"
                  density="compact"
                  variant="outlined"
                  hide-details
                />
                <v-text-field
                  v-model="draftTurnCredential"
                  label="TURN Credential"
                  type="password"
                  density="compact"
                  variant="outlined"
                  hide-details
                />
              </div>
              <div class="mt-3 flex justify-end">
                <v-btn
                  color="primary"
                  size="small"
                  variant="flat"
                  prepend-icon="save"
                  :loading="serverBusy"
                  @click="saveTurnOnly"
                >
                  Save Relay Settings
                </v-btn>
              </div>
            </div>
          </div>
        </template>
      </section>
    </div>

    <!-- Three Parallel Lines (≡) Server Manager Drawer -->
    <v-dialog v-model="serverDrawerOpen" max-width="860" scrollable>
      <v-card class="server-drawer-card">
        <v-card-title class="flex items-center justify-between gap-3 py-3 px-4 border-b">
          <div class="flex items-center gap-2 min-w-0">
            <v-icon color="primary">dns</v-icon>
            <span class="font-weight-bold truncate">Server Manager</span>
            <v-chip size="x-small" :color="serverStatusColor" label>{{ serverStatusLabel }}</v-chip>
            <v-chip size="x-small" variant="tonal" label>
              {{ serverState.software.toUpperCase() }} {{ serverState.mcVersion }}
            </v-chip>
          </div>
          <div class="flex items-center gap-2">
            <v-btn
              v-if="serverState.status === 'stopped'"
              size="small"
              color="success"
              variant="flat"
              prepend-icon="play_arrow"
              :loading="serverBusy"
              @click="startServer"
            >
              Start
            </v-btn>
            <template v-else>
              <v-btn
                size="small"
                color="warning"
                variant="tonal"
                prepend-icon="pause"
                :loading="serverState.status === 'stopping'"
                @click="stopServer"
              >
                Stop
              </v-btn>
              <v-btn
                size="small"
                color="primary"
                variant="tonal"
                prepend-icon="restart_alt"
                @click="restartServer"
              >
                Restart
              </v-btn>
            </template>
            <v-btn icon="close" size="small" variant="text" @click="serverDrawerOpen = false" />
          </div>
        </v-card-title>

        <v-tabs v-model="serverDrawerTab" color="primary" density="comfortable" class="border-b px-2">
          <v-tab value="console" prepend-icon="terminal">Console</v-tab>
          <v-tab value="ram" prepend-icon="memory">RAM &amp; Settings</v-tab>
          <v-tab value="software" prepend-icon="layers">Software</v-tab>
          <v-tab value="addons" prepend-icon="extension">Plugins &amp; Mods</v-tab>
        </v-tabs>

        <v-card-text class="pa-4 server-drawer-body">
          <v-alert
            v-if="serverError || serverState.error"
            class="mb-3"
            density="compact"
            type="error"
            closable
            @click:close="serverError = ''"
          >
            {{ serverError || serverState.error }}
          </v-alert>

          <!-- Tab 1: Console -->
          <div v-if="serverDrawerTab === 'console'" class="flex flex-col gap-3">
            <div class="flex items-center justify-between">
              <span class="text-caption text-medium-emphasis">
                Live server output · RAM: {{ serverState.ramGb }} GB · Port: {{ serverState.port }}
              </span>
              <v-btn size="x-small" variant="text" prepend-icon="delete_sweep" @click="clearLogs">
                Clear
              </v-btn>
            </div>
            <div ref="consoleEl" class="server-console-box">
              <div v-if="logs.length === 0" class="opacity-50">
                Server console is idle. Click Start to launch {{ serverState.software.toUpperCase() }} {{ serverState.mcVersion }}.
              </div>
              <div v-for="(line, idx) in logs" :key="idx">{{ line }}</div>
            </div>
            <form class="flex items-center gap-2" @submit.prevent="submitConsoleCommand">
              <v-text-field
                v-model="consoleCommand"
                density="compact"
                variant="outlined"
                hide-details
                placeholder="Type a server command (e.g. op Steve, gamemode creative Steve, say Hello)"
                :disabled="serverState.status !== 'running' && serverState.status !== 'starting'"
              />
              <v-btn
                type="submit"
                color="primary"
                variant="flat"
                :disabled="!consoleCommand.trim() || (serverState.status !== 'running' && serverState.status !== 'starting')"
              >
                Send
              </v-btn>
            </form>
          </div>

          <!-- Tab 2: RAM & Settings -->
          <div v-else-if="serverDrawerTab === 'ram'" class="flex flex-col gap-4">
            <div class="ram-box">
              <div class="flex items-center justify-between mb-2">
                <div>
                  <div class="font-weight-bold">RAM Allocation</div>
                  <div class="text-caption text-medium-emphasis">Memory (-Xmx) assigned to the Minecraft server</div>
                </div>
                <v-chip color="primary" label class="font-weight-bold">{{ draftRamGb }} GB</v-chip>
              </div>
              <v-slider
                v-model="draftRamGb"
                :min="1"
                :max="16"
                :step="0.5"
                color="primary"
                thumb-label
                hide-details
              />
            </div>

            <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
              <v-text-field
                v-model="draftMotd"
                label="Server MOTD"
                density="compact"
                variant="outlined"
                hide-details
              />
              <v-text-field
                v-model.number="draftPort"
                label="Server Port"
                type="number"
                density="compact"
                variant="outlined"
                hide-details
              />
              <v-text-field
                v-model.number="draftMaxPlayers"
                label="Max Players"
                type="number"
                density="compact"
                variant="outlined"
                hide-details
              />
            </div>

            <v-switch
              v-model="draftOnlineMode"
              color="primary"
              label="Online Mode (require official Mojang authentication; turn OFF for offline Frost players)"
              hide-details
            />

            <div class="ram-box mt-2">
              <div class="font-weight-bold mb-1">Custom TURN Relay (Optional — For Strict NAT / Mobile Hotspots)</div>
              <div class="text-caption text-medium-emphasis mb-3">
                Direct WebRTC P2P is free. Only needed if your friend gets stuck on "Connecting P2P Tunnel" due to strict Symmetric NAT / CGNAT (supports any free Metered / OpenRelay or self-hosted coturn URL).
              </div>
              <div class="grid grid-cols-1 md:grid-cols-3 gap-3">
                <v-text-field
                  v-model="draftTurnUrl"
                  label="TURN Server URL"
                  placeholder="turn:global.relay.metered.ca:80"
                  density="compact"
                  variant="outlined"
                  hide-details
                />
                <v-text-field
                  v-model="draftTurnUser"
                  label="TURN Username"
                  density="compact"
                  variant="outlined"
                  hide-details
                />
                <v-text-field
                  v-model="draftTurnCredential"
                  label="TURN Credential"
                  type="password"
                  density="compact"
                  variant="outlined"
                  hide-details
                />
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div class="flex flex-wrap items-center gap-2">
                <v-btn variant="tonal" prepend-icon="folder_open" @click="openFolder">
                  Open Server Folder
                </v-btn>
                <v-btn
                  color="error"
                  variant="tonal"
                  prepend-icon="delete_outline"
                  :disabled="!canDeleteActiveServer"
                  @click="openDeleteServerDialog"
                >
                  Delete Server
                </v-btn>
              </div>
              <v-btn
                color="primary"
                variant="flat"
                prepend-icon="save"
                :loading="serverBusy"
                @click="saveServerSettings"
              >
                Save Settings
              </v-btn>
            </div>
          </div>

          <!-- Tab 3: Software (Paper / Spigot / Fabric / Purpur / Vanilla) -->
          <div v-else-if="serverDrawerTab === 'software'" class="flex flex-col gap-4">
            <div class="software-grid">
              <button
                v-for="item in softwareOptions"
                :key="item.value"
                type="button"
                class="software-card"
                :class="{ 'software-card--active': draftSoftware === item.value }"
                @click="selectSoftware(item.value)"
              >
                <div class="font-weight-bold">{{ item.label }}</div>
                <div class="text-caption text-medium-emphasis mt-1">{{ item.desc }}</div>
              </button>
            </div>

            <div class="flex flex-wrap items-center gap-3">
              <v-select
                v-model="draftMcVersion"
                :items="versions"
                :loading="loadingVersions"
                label="Minecraft Version"
                density="comfortable"
                variant="outlined"
                hide-details
                class="flex-1"
              />
              <v-btn
                color="primary"
                variant="flat"
                height="48"
                prepend-icon="download"
                :loading="serverState.status === 'installing' || serverBusy"
                :disabled="serverState.status !== 'stopped' || !draftMcVersion"
                @click="applySoftwareInstall"
              >
                Install {{ draftSoftware.toUpperCase() }}
              </v-btn>
            </div>
            <div v-if="serverState.status !== 'stopped'" class="text-caption text-warning">
              Stop the server before switching software or Minecraft version.
            </div>
            <div v-if="draftSoftware === 'spigot'" class="text-caption text-medium-emphasis">
              Spigot builds locally via official BuildTools.jar (takes 2–3 minutes on first install; Paper is faster and runs the same Spigot plugins).
            </div>
          </div>

          <!-- Tab 4: Plugins & Mods -->
          <div v-else-if="serverDrawerTab === 'addons'" class="flex flex-col gap-4">
            <v-alert
              v-if="serverNeedsRestart && (serverState.status === 'running' || serverState.status === 'starting')"
              density="compact"
              type="warning"
              variant="tonal"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span>Restart your server to activate newly installed plugins/mods.</span>
                <v-btn
                  size="x-small"
                  color="warning"
                  variant="flat"
                  prepend-icon="restart_alt"
                  :loading="serverBusy"
                  @click="restartServer"
                >
                  Restart Now
                </v-btn>
              </div>
            </v-alert>

            <div class="flex flex-wrap items-center justify-between gap-2">
              <v-btn-toggle v-model="addonKind" mandatory color="primary" density="compact">
                <v-btn value="plugins">Plugins (Paper/Spigot)</v-btn>
                <v-btn value="mods">Mods (Fabric)</v-btn>
              </v-btn-toggle>
              <v-btn size="small" variant="tonal" prepend-icon="folder_open" @click="openFolder">
                Open {{ addonKind }}/ Folder
              </v-btn>
            </div>

            <form class="flex items-center gap-2" @submit.prevent="searchModrinthAddons(addonQuery, addonKind)">
              <v-text-field
                v-model="addonQuery"
                density="compact"
                variant="outlined"
                hide-details
                clearable
                prepend-inner-icon="search"
                :label="`Search Modrinth ${addonKind} for ${serverState.mcVersion}`"
              />
              <v-btn type="submit" color="primary" variant="flat" :loading="searchingAddons">
                Search
              </v-btn>
            </form>

            <div v-if="addonResults.length > 0" class="addon-list">
              <div v-for="hit in addonResults" :key="hit.project_id" class="connection-row">
                <v-avatar size="36" rounded="md" color="primary" variant="tonal">
                  <img v-if="hit.icon_url" :src="hit.icon_url">
                  <v-icon v-else size="20">extension</v-icon>
                </v-avatar>
                <div class="min-w-0 flex-1">
                  <div class="font-weight-medium truncate">{{ hit.title }}</div>
                  <div class="text-caption text-medium-emphasis truncate">{{ hit.description }}</div>
                </div>
                <v-btn
                  size="small"
                  color="primary"
                  variant="flat"
                  prepend-icon="download"
                  :loading="installingAddonId === hit.project_id"
                  @click="installModrinthAddon(hit, addonKind)"
                >
                  Install
                </v-btn>
              </div>
            </div>

            <div>
              <div class="text-overline text-medium-emphasis mb-2">
                Installed {{ addonKind }} ({{ filteredInstalledAddons.length }})
              </div>
              <div v-if="filteredInstalledAddons.length > 0" class="addon-list">
                <div v-for="addon in filteredInstalledAddons" :key="`${addon.folder}:${addon.name}`" class="connection-row">
                  <v-icon color="primary">inventory_2</v-icon>
                  <div class="min-w-0 flex-1">
                    <div class="font-weight-medium truncate">{{ addon.name }}</div>
                    <div class="text-caption text-medium-emphasis">
                      {{ addon.folder }}/ · {{ (addon.size / 1024).toFixed(1) }} KB
                    </div>
                  </div>
                  <v-btn
                    icon="delete"
                    size="small"
                    variant="text"
                    color="error"
                    @click="removeAddon(addon)"
                  />
                </div>
              </div>
              <div v-else class="text-body-2 text-medium-emphasis">
                No {{ addonKind }} installed yet. Search Modrinth above or drop .jar files into the {{ addonKind }}/ folder.
              </div>
            </div>
          </div>
        </v-card-text>
      </v-card>
    </v-dialog>

    <v-dialog v-model="createServerDialogOpen" max-width="480">
      <v-card>
        <v-card-title class="flex items-center justify-between">
          <span>Create New Local Server</span>
          <v-btn icon="close" size="small" variant="text" @click="createServerDialogOpen = false" />
        </v-card-title>
        <v-card-text class="flex flex-col gap-3 pt-2">
          <v-text-field
            v-model="newServerName"
            label="Server Name"
            placeholder="e.g. Survival SMP or Modded World"
            density="compact"
            variant="outlined"
            hide-details
          />
          <v-select
            v-model="newServerSoftware"
            :items="softwareOptions"
            item-title="label"
            item-value="value"
            label="Server Software"
            density="compact"
            variant="outlined"
            hide-details
            @update:model-value="onNewServerSoftwareChange"
          />
          <v-select
            v-model="newServerMcVersion"
            :items="versions"
            label="Minecraft Version"
            density="compact"
            variant="outlined"
            :loading="loadingVersions"
            hide-details
          />
          <div>
            <div class="flex items-center justify-between text-caption mb-1">
              <span>RAM Allocation</span>
              <span class="font-weight-bold">{{ newServerRamGb }} GB</span>
            </div>
            <v-slider
              v-model="newServerRamGb"
              :min="1"
              :max="16"
              :step="0.5"
              color="primary"
              hide-details
            />
          </div>
          <div class="text-caption text-medium-emphasis">
            This creates a separate folder on your computer so your existing servers and worlds stay untouched.
          </div>
        </v-card-text>
        <v-card-actions class="px-4 pb-4">
          <v-spacer />
          <v-btn variant="text" @click="createServerDialogOpen = false">Cancel</v-btn>
          <v-btn
            color="primary"
            variant="flat"
            :loading="serverBusy"
            :disabled="!newServerName.trim()"
            @click="confirmCreateNewServer"
          >
            Create Server
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <SimpleDialog
      v-model="deleteServerDialogOpen"
      title="Delete Local Server"
      :persistent="false"
      :width="440"
      color="error"
      confirm-icon="delete_forever"
      confirm="Delete Server"
      @confirm="confirmDeleteActiveServer"
    >
      Permanently delete <strong>{{ serverState.name || serverState.motd || 'this server' }}</strong>? All server files, world saves, and plugins/mods in its folder will be removed from this computer.
    </SimpleDialog>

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
import {
  setNextFirebaseGroupSetup,
  setNextFirebaseJoinCreateIfMissing,
} from '@/composables/firebaseRoomHost'
import { useFirebaseRelayState } from '@/composables/firebaseRelayHost'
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
import { useTogetherServer } from '@/composables/togetherServer'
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
import type { TogetherServerSoftware } from '../../../fl-electron-app/togetherServer'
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
  onlineFriendsCount,
  incomingRequests,
  outgoingRequests,
  myGroups,
  groupInvites,
  roomsById,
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
  inviteFriendToGroup,
  updateGroupMetadata,
  deleteSavedGroup,
} = useFrostFriends()

const {
  supported: serverSupported,
  state: serverState,
  profiles: serverProfiles,
  logs,
  versions,
  loadingVersions,
  addons,
  addonResults,
  searchingAddons,
  installingAddonId,
  serverError,
  busy: serverBusy,
  needsRestart: serverNeedsRestart,
  turnConfig,
  selectProfile,
  createProfile,
  deleteProfile,
  refreshVersions,
  installSoftware,
  updateConfig,
  startServer,
  stopServer,
  restartServer,
  sendCommand,
  clearLogs,
  searchModrinthAddons,
  installModrinthAddon,
  removeAddon,
  openFolder,
  saveTurnConfig,
} = useTogetherServer()

const multiplayerTransportItems = [
  { text: 'WebRTC', value: 'webrtc' },
  { text: 'node-datachannel', value: 'node-datachannel' },
]

const softwareOptions: Array<{ value: TogetherServerSoftware; label: string; desc: string }> = [
  { value: 'paper', label: 'Paper', desc: 'High-performance Spigot/Bukkit plugin server' },
  { value: 'spigot', label: 'Spigot', desc: 'Classic Spigot/Bukkit plugin server (BuildTools)' },
  { value: 'fabric', label: 'Fabric', desc: 'Lightweight Fabric mod server' },
  { value: 'purpur', label: 'Purpur', desc: 'Paper fork with extra gameplay toggles' },
  { value: 'vanilla', label: 'Vanilla', desc: 'Official Mojang server jar' },
]

const {
  exposedPorts,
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
  refreshIceServers,
  runningClientInstances,
  error: groupError,
} = injection(kPeerState)

const groupId = ref(group.value || '')
const newGroupName = ref('')
const activeGroupTitle = ref('')
const localGroupError = ref('')
const copied = ref(false)
const copiedCode = ref(false)
const copiedAddr = ref(false)
const selectedJoinInstancePath = ref(selectedInstance.value || '')
const launchingHostClient = ref(false)
const joiningGroup = ref(false)
const leavingGroup = ref(false)
const joiningSession = ref('')
const joinedInstancePaths = reactive<Record<string, string>>({})
const invitedInSession = reactive(new Set<string>())
const friendQuery = ref('')
const lastFriendQuery = ref('')
const searchAttempted = ref(false)

// Server Manager Drawer state
const serverDrawerOpen = ref(false)
const serverDrawerTab = ref<'console' | 'ram' | 'software' | 'addons'>('console')
const consoleEl = ref<HTMLElement>()
const consoleCommand = ref('')
const draftRamGb = ref(2)
const draftMotd = ref('Frost Together Server')
const draftPort = ref(25565)
const draftMaxPlayers = ref(10)
const draftOnlineMode = ref(false)
const draftSoftware = ref<TogetherServerSoftware>('paper')
const draftMcVersion = ref('1.21.4')
const draftTurnUrl = ref('')
const draftTurnUser = ref('')
const draftTurnCredential = ref('')
const addonKind = ref<'plugins' | 'mods'>('plugins')
const addonQuery = ref('')

// Create / Delete Local Server dialog state
const createServerDialogOpen = ref(false)
const deleteServerDialogOpen = ref(false)
const newServerName = ref('')
const newServerSoftware = ref<TogetherServerSoftware>('paper')
const newServerMcVersion = ref('1.21.4')
const newServerRamGb = ref(2)

const canDeleteActiveServer = computed(() => {
  if (serverState.value.status !== 'stopped' || serverBusy.value) return false
  if (serverProfiles.value.length > 1) return true
  const current = serverProfiles.value.find((p) => p.id === serverState.value.id)
  return Boolean(serverState.value.installed || current?.installed || current?.hasWorldData)
})

const serverProfileItems = computed(() =>
  serverProfiles.value.map((p) => {
    const badge = p.hasWorldData ? 'Saved World' : p.installed ? 'Installed' : 'Not Installed'
    return {
      title: `${p.name} — ${p.software.toUpperCase()} ${p.mcVersion} (${badge})`,
      value: p.id,
    }
  }),
)

const reusableServerProfiles = computed(() =>
  serverProfiles.value.filter(
    (p) => p.id !== serverState.value.id && (p.installed || p.hasWorldData),
  ),
)

watch(
  serverState,
  (s) => {
    draftRamGb.value = s.ramGb
    draftMotd.value = s.motd
    draftPort.value = s.port
    draftMaxPlayers.value = s.maxPlayers
    draftOnlineMode.value = s.onlineMode
    draftSoftware.value = s.software
    draftMcVersion.value = s.mcVersion
    addonKind.value = s.software === 'fabric' ? 'mods' : 'plugins'
  },
  { immediate: true },
)

watch(
  turnConfig,
  (cfg) => {
    draftTurnUrl.value = cfg?.urls || ''
    draftTurnUser.value = cfg?.username || ''
    draftTurnCredential.value = cfg?.credential || ''
  },
  { immediate: true },
)

watch(
  () => logs.value.length,
  () => {
    void nextTick(() => {
      if (consoleEl.value) {
        consoleEl.value.scrollTop = consoleEl.value.scrollHeight
      }
    })
  },
)

const filteredInstalledAddons = computed(() =>
  addons.value.filter((a) => a.folder === addonKind.value),
)

const serverStatusLabel = computed(() => {
  switch (serverState.value.status) {
    case 'running': return 'Running'
    case 'starting': return 'Starting...'
    case 'stopping': return 'Stopping...'
    case 'installing': return 'Installing...'
    default: return serverState.value.installed ? 'Stopped' : 'Ready to Install'
  }
})

const serverStatusColor = computed(() => {
  switch (serverState.value.status) {
    case 'running': return 'success'
    case 'starting':
    case 'installing': return 'primary'
    case 'stopping': return 'warning'
    default: return undefined
  }
})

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
    if (!selectedJoinInstancePath.value && selectedInstance.value) {
      selectedJoinInstancePath.value = selectedInstance.value
    } else if (!selectedJoinInstancePath.value && instanceItems.value.length > 0) {
      selectedJoinInstancePath.value = instanceItems.value[0].value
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

const relayState = useFirebaseRelayState()

const activeHostServer = computed(() => {
  const ordered = [
    ...peerItems.value.filter((item) => item.member?.peerId === groupMasterPeerId.value),
    ...peerItems.value.filter((item) => item.member?.peerId !== groupMasterPeerId.value),
  ]
  for (const item of ordered) {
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

const activeGroupHostedServer = computed(() => {
  if (!group.value) return undefined
  return roomsById.value[group.value]?.hostedServer ?? undefined
})

const activeJoinEndpoint = computed(() => {
  if (activeHostServer.value) {
    return {
      via: 'webrtc' as const,
      port: activeHostServer.value.lanServer.port,
      motd: activeHostServer.value.lanServer.motd,
      displayName: activeHostServer.value.displayName,
      sharing: activeHostServer.value.connection.sharing,
      connection: activeHostServer.value.connection,
      lanServer: activeHostServer.value.lanServer,
      accountId: activeHostServer.value.member?.accountId,
    }
  }
  if (
    relayState.value.mode === 'guest' &&
    (relayState.value.status === 'ready' || relayState.value.status === 'active') &&
    relayState.value.localPort > 0
  ) {
    const masterMember = peerItems.value.find((p) => p.member?.peerId === groupMasterPeerId.value)?.member
    return {
      via: 'relay' as const,
      port: relayState.value.localPort,
      motd: activeGroupHostedServer.value?.motd || relayState.value.motd || 'Minecraft Server',
      displayName: masterMember?.displayName || roomsById.value[group.value || '']?.hostName || 'Host',
      sharing: undefined,
      connection: undefined,
      lanServer: undefined,
      accountId: masterMember?.accountId,
    }
  }
  return undefined
})

const hostPeerConnectionState = computed(() => {
  const hostItem = peerItems.value.find(
    (item) => item.member?.peerId === groupMasterPeerId.value || !!item.connection,
  )
  return hostItem?.connection?.connectionState || ''
})

watch(
  [
    group,
    groupRole,
    () => serverState.value.status,
    () => serverState.value.motd,
    () => serverState.value.software,
    () => serverState.value.mcVersion,
    () => serverState.value.port,
    () => serverState.value.directAddress,
    () => serverState.value.lanAddress,
    exposedPorts,
  ],
  ([roomId, role, status, motd, software, mcVersion, port, directAddress, lanAddress, exposed]) => {
    if (!roomId || role !== 'master' || leavingGroup.value || groupState.value === 'closed') return
    const dedicatedActive = status === 'running' || status === 'starting'
    const fallbackPort = exposed[0]
    const anyActive = dedicatedActive || Boolean(fallbackPort)
    void updateGroupMetadata(roomId, {
      ...(activeGroupTitle.value ? { name: activeGroupTitle.value } : {}),
      hostedServer: anyActive
        ? {
            motd: dedicatedActive ? (motd || 'Frost Together Server') : 'Host Minecraft LAN World',
            instanceName: dedicatedActive ? `${software.toUpperCase()} ${mcVersion}` : 'LAN World',
            ...(dedicatedActive ? { software, mcVersion } : {}),
            port: dedicatedActive ? port : fallbackPort,
            ...(dedicatedActive && directAddress ? { directAddress } : {}),
            ...(dedicatedActive && lanAddress ? { lanAddress } : {}),
            active: true,
            ready: dedicatedActive ? status === 'running' : true,
            status: dedicatedActive ? status : 'running',
            updatedAt: Date.now(),
          }
        : null,
    })
  },
  { immediate: true, deep: true },
)

watch([group, myGroups, groupInvites], ([value, owned, invites]) => {
  if (value) {
    groupId.value = value
    localGroupError.value = ''
    if (!activeGroupTitle.value) {
      const matched = owned.find((g) => g.roomId === value) || invites.find((g) => g.roomId === value)
      if (matched?.name) activeGroupTitle.value = matched.name
    }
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

function openServerDrawer(tab: 'console' | 'ram' | 'software' | 'addons' = 'console') {
  serverDrawerTab.value = tab
  serverDrawerOpen.value = true
  if (versions.value.length === 0) {
    void refreshVersions(draftSoftware.value)
  }
}

async function onSelectServerProfile(id: string) {
  if (!id || id === serverState.value.id) return
  await selectProfile(id)
}

function openCreateServerDialog() {
  newServerName.value = `Server ${serverProfiles.value.length + 1}`
  newServerSoftware.value = 'paper'
  newServerMcVersion.value = versions.value[0] || serverState.value.mcVersion || '1.21.4'
  newServerRamGb.value = serverState.value.ramGb || 2
  createServerDialogOpen.value = true
  void refreshVersions(newServerSoftware.value)
}

async function onNewServerSoftwareChange(software: TogetherServerSoftware) {
  await refreshVersions(software)
  if (versions.value.length > 0) {
    newServerMcVersion.value = versions.value[0]
  }
}

async function confirmCreateNewServer() {
  const name = newServerName.value.trim()
  if (!name) return
  await createProfile({
    name,
    software: newServerSoftware.value,
    mcVersion: newServerMcVersion.value,
    ramGb: newServerRamGb.value,
  })
  createServerDialogOpen.value = false
}

function openDeleteServerDialog() {
  if (!canDeleteActiveServer.value) return
  deleteServerDialogOpen.value = true
}

async function confirmDeleteActiveServer() {
  const id = serverState.value.id
  deleteServerDialogOpen.value = false
  if (!id) return
  await deleteProfile(id)
}

async function selectSoftware(software: TogetherServerSoftware) {
  draftSoftware.value = software
  await refreshVersions(software)
  if (versions.value.length > 0 && !versions.value.includes(draftMcVersion.value)) {
    draftMcVersion.value = versions.value[0]
  }
}

async function applySoftwareInstall() {
  if (!draftMcVersion.value) return
  await installSoftware(draftSoftware.value, draftMcVersion.value)
}

async function saveTurnOnly() {
  await saveTurnConfig(
    draftTurnUrl.value.trim()
      ? {
          urls: draftTurnUrl.value.trim(),
          username: draftTurnUser.value.trim() || undefined,
          credential: draftTurnCredential.value || undefined,
        }
      : null,
  )
  await refreshIceServers().catch(() => {})
}

async function saveServerSettings() {
  await updateConfig({
    ramGb: draftRamGb.value,
    motd: draftMotd.value,
    port: draftPort.value,
    maxPlayers: draftMaxPlayers.value,
    onlineMode: draftOnlineMode.value,
  })
  await saveTurnOnly()
}

async function launchIntoServer(host: string, port: number) {
  if (!selectedJoinInstancePath.value || launchingHostClient.value || !host) return
  launchingHostClient.value = true
  joinError.value = ''
  try {
    await launch(selectedJoinInstancePath.value, () => commandHost.dispatch('instance.launch', {
      instance: selectedJoinInstancePath.value,
      server: { host, port },
    }))
  } catch (error) {
    joinError.value = getErrorMessage(error)
  } finally {
    launchingHostClient.value = false
  }
}

async function joinDirectServerAddress(address: string) {
  if (!address) return
  const lastColon = address.lastIndexOf(':')
  const host = lastColon > 0 ? address.slice(0, lastColon) : address
  const port = lastColon > 0 ? Number.parseInt(address.slice(lastColon + 1), 10) || 25565 : 25565
  await launchIntoServer(host, port)
}

async function reconnectGroupTunnel() {
  const roomId = group.value
  if (!roomId || joiningGroup.value) return
  joiningGroup.value = true
  localGroupError.value = ''
  try {
    await refreshIceServers().catch(() => {})
    await refreshNatType()
    await leaveGroup()
    setNextFirebaseJoinCreateIfMissing(groupRole.value === 'master')
    await joinGroup(roomId)
  } catch (error) {
    localGroupError.value = getErrorMessage(error)
  } finally {
    setNextFirebaseJoinCreateIfMissing(undefined)
    joiningGroup.value = false
  }
}

async function submitConsoleCommand() {
  const cmd = consoleCommand.value.trim()
  if (!cmd) return
  consoleCommand.value = ''
  await sendCommand(cmd)
}

async function joinLocalHostedServer() {
  await launchIntoServer('127.0.0.1', serverState.value.port)
}

async function joinPeerGame(
  connection: Peer,
  server: { port: number },
  accountId?: string,
) {
  if (joiningSession.value) return
  joiningSession.value = connection.id
  joinError.value = ''
  try {
    let instancePath = ''
    if (connection.sharing) {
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
      instancePath = matchedInstance?.path ?? ''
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
    } else {
      instancePath = selectedJoinInstancePath.value
      if (!instancePath) {
        throw new Error('Select a Minecraft client instance first to join the server.')
      }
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

async function onJoin() {
  if (joiningGroup.value) return
  joiningGroup.value = true
  localGroupError.value = ''
  try {
    if (group.value) {
      leavingGroup.value = true
      activeGroupTitle.value = ''
      await leaveGroup()
      groupId.value = ''
    } else {
      const roomId = groupId.value.trim()
      if (roomId) {
        activeGroupTitle.value = ''
        setNextFirebaseJoinCreateIfMissing(false)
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
    setNextFirebaseGroupSetup(undefined)
    setNextFirebaseJoinCreateIfMissing(undefined)
    leavingGroup.value = false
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
    setNextFirebaseJoinCreateIfMissing(invite.hostUid === myUid.value)
    await joinGroup(invite.roomId)
    section.value = 'connections'
  } catch (error) {
    localGroupError.value = getErrorMessage(error)
  } finally {
    setNextFirebaseJoinCreateIfMissing(undefined)
    joiningGroup.value = false
  }
}

async function removeSavedGroup(roomId: string) {
  localGroupError.value = ''
  try {
    await deleteSavedGroup(roomId)
  } catch (error) {
    localGroupError.value = getErrorMessage(error)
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
    setNextFirebaseGroupSetup(undefined)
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

function copyAddress(addr: string) {
  windowController.writeClipboard(addr)
  copiedAddr.value = true
  setTimeout(() => { copiedAddr.value = false }, 2_500)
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

.connection-list,
.addon-list {
  display: grid;
  gap: 8px;
  margin-top: 16px;
}

.addon-list {
  margin-top: 0;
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

.connection-row--offline {
  opacity: 0.76;
}

.presence-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  margin-right: 5px;
  flex-shrink: 0;
}

.presence-dot--online {
  background-color: rgb(var(--v-theme-success));
}

.presence-dot--offline {
  background-color: rgba(var(--v-theme-on-surface), 0.4);
}

.connection-empty {
  min-height: 150px;
  margin-top: 16px;
}

.settings-list {
  margin-top: 14px;
}

.server-drawer-body {
  min-height: 440px;
  max-height: 72vh;
  overflow-y: auto;
}

.server-console-box {
  height: 330px;
  overflow-y: auto;
  padding: 12px;
  border-radius: 8px;
  border: 1px solid rgba(var(--v-border-color), 0.6);
  background: rgba(0, 0, 0, 0.42);
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
  user-select: text;
}

.ram-box {
  padding: 14px;
  border-radius: 8px;
  border: 1px solid rgba(var(--v-border-color), 0.6);
  background: rgba(var(--v-theme-surface), 0.55);
}

.software-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}

.software-card {
  padding: 12px;
  text-align: left;
  border-radius: 8px;
  border: 1px solid rgba(var(--v-border-color), 0.7);
  background: rgba(var(--v-theme-surface), 0.5);
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.software-card:hover {
  border-color: rgba(var(--v-theme-primary), 0.5);
}

.software-card--active {
  border-color: rgb(var(--v-theme-primary));
  background: rgba(var(--v-theme-primary), 0.12);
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

  .join-controls--creating {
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
