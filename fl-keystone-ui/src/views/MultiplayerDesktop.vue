<template>
  <div
    data-testid="multiplayer-page"
    class="oc-multiplayer-page multiplayer-desktop h-full min-h-0 w-full select-none"
    @dragover.prevent
    @drop="onDrop"
  >
    <aside id="multiplayer-rail" class="desktop-rail">
      <div>
        <div class="rail-brand">
          <div class="oc-rail-logo">
            <v-icon size="20" class="text-[var(--oc-brand)]">hub</v-icon>
          </div>
          <div class="min-w-0 flex-1">
            <div class="text-[15px] font-bold tracking-tight text-[var(--oc-text)] truncate">Minecraft Together</div>
            <div class="text-[11px] text-[var(--oc-text-secondary)] truncate">Lobby, Friends &amp; Servers</div>
          </div>
        </div>

        <div v-if="frostUser" class="rail-profile mb-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="oc-rail-avatar">
              <span>{{ (frostUser.displayName || frostUser.email || 'P').slice(0, 1).toUpperCase() }}</span>
            </div>
            <div class="min-w-0 flex-1">
              <div class="text-xs font-semibold text-[var(--oc-text)] truncate">
                {{ frostUser.displayName || frostUser.email?.split('@')[0] || 'Player' }}
              </div>
              <button
                type="button"
                class="rail-code-btn text-[11px] text-[var(--oc-text-secondary)] hover:text-[var(--oc-text)]"
                @click="copyFriendCode"
              >
                <span>Code: {{ myFriendCode }}</span>
                <v-icon size="12" class="ml-1">{{ copiedCode ? 'check' : 'content_copy' }}</v-icon>
              </button>
            </div>
          </div>
        </div>

        <nav class="flex flex-col gap-1" aria-label="Together sections">
          <button
            type="button"
            class="oc-nav-row"
            :class="{ 'is-active': section === 'connections' }"
            @click="section = 'connections'"
          >
            <v-icon size="17" class="flex-shrink-0">sports_esports</v-icon>
            <span class="flex-1 text-left truncate">Lobby &amp; Group</span>
            <span v-if="group" class="oc-pill-live">Live</span>
          </button>
          <button
            type="button"
            class="oc-nav-row"
            :class="{ 'is-active': section === 'friends' }"
            @click="section = 'friends'"
          >
            <v-icon size="17" class="flex-shrink-0">group</v-icon>
            <span class="flex-1 text-left truncate">Friends</span>
            <span v-if="friendsBadgeCount > 0" class="oc-pill-badge">{{ friendsBadgeCount }}</span>
          </button>
          <button
            type="button"
            class="oc-nav-row"
            :class="{ 'is-active': section === 'settings' }"
            @click="section = 'settings'"
          >
            <v-icon size="17" class="flex-shrink-0">tune</v-icon>
            <span class="flex-1 text-left truncate">{{ t('setting.name') }}</span>
          </button>
        </nav>
      </div>

      <div class="rail-network">
        <div class="text-[10px] font-bold uppercase tracking-wider text-[var(--oc-text-secondary)]">
          {{ t('multiplayer.currentNatTitle') }}
        </div>
        <div class="rail-network-row mt-1.5 flex items-center gap-2 text-xs font-medium text-[var(--oc-text)]">
          <span>{{ natIcons[natType] }}</span>
          <span class="truncate flex-1">{{ tNatType[natType] }}</span>
          <button
            type="button"
            class="oc-icon-btn-sm"
            :aria-label="t('shared.refresh')"
            :disabled="refreshingNatType"
            @click="() => refreshNatType()"
          >
            <v-icon size="14" :class="{ 'animate-spin': refreshingNatType }">refresh</v-icon>
          </button>
        </div>
      </div>
    </aside>

    <div class="desktop-main">
      <section id="multiplayer-join" class="join-panel">
        <div class="join-heading">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <h1 class="text-[20px] leading-tight font-bold tracking-tight text-[var(--oc-text)] m-0">
                {{ group ? (activeGroupTitle || t('multiplayer.connections')) : t('multiplayer.joinOrCreateGroup') }}
              </h1>
              <span
                class="oc-status-pill"
                :class="groupState === 'connected' ? 'is-success' : groupState === 'connecting' ? 'is-brand' : ''"
              >
                <v-progress-circular
                  v-if="groupState === 'connecting'"
                  indeterminate
                  :size="12"
                  :width="2"
                />
                <span>{{ groupStatus === 'waiting-master' ? t('multiplayer.waitingForMaster') : tGroupState[groupState] }}</span>
              </span>
              <span v-if="group && groupRole" class="oc-status-pill is-brand">
                <v-icon size="13">{{ groupRole === 'master' ? 'home' : 'person' }}</v-icon>
                <span>{{ groupRole === 'master' ? 'Host' : t('multiplayer.member') }}</span>
                <template v-if="groupMaxPeers"> · {{ groupMembers.length }}/{{ groupMaxPeers }}</template>
              </span>
            </div>
            <div class="text-xs text-[var(--oc-text-secondary)] mt-1">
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
                <button
                  v-bind="props"
                  type="button"
                  class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <v-icon size="15">person_add</v-icon>
                  <span>Invite Friend</span>
                </button>
              </template>
              <v-list density="compact" min-width="240" class="p-1">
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
                    <v-icon size="16" color="primary">
                      {{ invitedInSession.has(friend.uid) ? 'check' : 'send' }}
                    </v-icon>
                  </template>
                </v-list-item>
              </v-list>
            </v-menu>
          </div>
        </div>

        <div class="join-controls" :class="{ 'join-controls--creating': !group }">
          <div v-if="!group" class="oc-field">
            <v-icon size="16" class="text-[var(--oc-text-secondary)] flex-shrink-0">edit</v-icon>
            <input
              v-model="newGroupName"
              type="text"
              placeholder="Group Name (optional, e.g. Frost SMP)"
              class="oc-field-input"
              :disabled="!frostUser || joiningGroup"
            >
          </div>
          <div
            class="oc-field"
            :class="{ 'cursor-pointer': !!group }"
            @click="group ? copyGroup() : undefined"
          >
            <v-icon size="16" class="text-[var(--oc-text-secondary)] flex-shrink-0">group</v-icon>
            <input
              v-model="groupId"
              data-testid="multiplayer-group-id"
              type="text"
              :placeholder="group ? 'Group Code' : 'Group Code (leave blank to create new)'"
              :readonly="!!group"
              :disabled="!frostUser && !group"
              class="oc-field-input font-mono"
            >
          </div>
          <button
            data-testid="multiplayer-join"
            type="button"
            class="h-9 px-4 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            :class="group ? 'oc-btn-danger' : 'oc-btn-primary'"
            :disabled="(!frostUser && !group) || joiningGroup"
            @click="onJoin"
          >
            <v-progress-circular v-if="joiningGroup" indeterminate size="13" width="2" color="white" />
            <v-icon v-else size="16">{{ group ? 'logout' : 'group_add' }}</v-icon>
            <span>{{ group ? t('multiplayer.leaveGroup') : (groupId.trim() ? 'Join Group' : 'Create Group') }}</span>
          </button>
          <button
            type="button"
            class="oc-btn-secondary w-9 h-9 p-0 inline-flex items-center justify-center cursor-pointer"
            :disabled="!group || groupState !== 'connected'"
            aria-label="Copy group code"
            @click="copyGroup"
          >
            <v-icon size="16" :color="copied ? 'success' : undefined">{{ copied ? 'check' : 'content_copy' }}</v-icon>
          </button>
        </div>

        <div v-if="!frostUser" class="oc-banner is-warn mt-3">
          <v-icon size="17" color="warning">account_circle</v-icon>
          <span class="text-xs text-[var(--oc-text)] flex-1">
            Sign in with your Frost account in Global Settings → General to create groups, add friends, and host servers.
          </span>
        </div>
        <div v-if="displayedGroupError" class="oc-banner is-danger mt-3">
          <v-icon size="17" color="error">error</v-icon>
          <span class="text-xs text-[var(--oc-text)] flex-1">
            {{ t('multiplayer.connectionError') }}: {{ displayedGroupError }}
          </span>
          <button type="button" class="oc-icon-btn-sm cursor-pointer" @click="localGroupError = ''">
            <v-icon size="14">close</v-icon>
          </button>
        </div>

        <div v-if="!group && myGroups.length > 0" class="invites-strip mt-3.5">
          <div class="text-[11px] font-bold uppercase tracking-wider text-[var(--oc-text-secondary)] mb-2">
            Your Saved Groups
          </div>
          <div class="invites-grid">
            <div v-for="saved in myGroups" :key="saved.roomId" class="invite-card">
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">
                  <span class="text-xs font-semibold text-[var(--oc-text)] truncate">{{ saved.name }}</span>
                  <span class="oc-status-pill is-xs" :class="saved.status === 'open' ? 'is-success' : ''">
                    {{ saved.status === 'open' ? 'Active' : 'Saved' }}
                  </span>
                </div>
                <div class="text-[11px] font-mono text-[var(--oc-text-secondary)] truncate mt-0.5">
                  Code: {{ saved.roomId }}
                </div>
              </div>
              <div class="flex items-center gap-1.5">
                <button
                  type="button"
                  class="oc-btn-primary h-7 px-3 text-[11px] font-semibold cursor-pointer"
                  :disabled="joiningGroup"
                  @click="joinInvitedGroup(saved)"
                >
                  Reopen
                </button>
                <button
                  type="button"
                  class="oc-icon-btn-sm text-red-400 cursor-pointer"
                  :disabled="friendsBusy"
                  aria-label="Remove saved group"
                  @click="removeSavedGroup(saved.roomId)"
                >
                  <v-icon size="15">delete_outline</v-icon>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div v-if="!group && groupInvites.length > 0" class="invites-strip mt-3.5">
          <div class="text-[11px] font-bold uppercase tracking-wider text-[var(--oc-brand)] mb-2">
            Group Invites from Friends
          </div>
          <div class="invites-grid">
            <div v-for="invite in groupInvites" :key="invite.roomId" class="invite-card">
              <div class="min-w-0 flex-1">
                <div class="text-xs font-semibold text-[var(--oc-text)] truncate">{{ invite.name }}</div>
                <div class="text-[11px] text-[var(--oc-text-secondary)] truncate mt-0.5">
                  Host: {{ invite.hostName }} · Code: {{ invite.roomId }}
                </div>
                <span
                  v-if="invite.hostedServer?.active"
                  class="oc-status-pill is-xs is-success mt-1"
                >
                  Live: {{ invite.hostedServer.motd || invite.hostedServer.instanceName || 'Minecraft Server' }}
                </span>
              </div>
              <button
                type="button"
                class="oc-btn-primary h-7 px-3 text-[11px] font-semibold cursor-pointer"
                :disabled="joiningGroup"
                @click="joinInvitedGroup(invite)"
              >
                Join
              </button>
            </div>
          </div>
        </div>
      </section>

      <section id="multiplayer-content" class="content-panel">
        <template v-if="section === 'connections'">
          <!-- Dedicated Group Server Manager Card (Host) -->
          <div v-if="group && groupRole === 'master'" class="host-server-card mb-4">
            <div v-if="serverSupported" class="mb-3 flex flex-wrap items-center gap-2 pb-3 border-b border-[var(--oc-border)]">
              <div class="flex items-center gap-2 flex-1 min-w-[240px]">
                <span class="text-[11px] font-medium text-[var(--oc-text-secondary)] whitespace-nowrap">Local Server:</span>
                <select
                  :value="serverState.id"
                  aria-label="Saved Local Server on Your PC"
                  class="oc-select-compact flex-1"
                  :disabled="serverState.status !== 'stopped' || serverBusy"
                  @change="onSelectServerProfile(($event.target as HTMLSelectElement).value)"
                >
                  <option v-for="srv in serverProfileItems" :key="srv.value" :value="srv.value">
                    {{ srv.title }}
                  </option>
                </select>
              </div>
              <button
                type="button"
                class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                :disabled="serverState.status !== 'stopped' || serverBusy"
                @click="openCreateServerDialog"
              >
                <v-icon size="15">add</v-icon>
                <span>New Server</span>
              </button>
              <button
                type="button"
                class="oc-btn-danger h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                :disabled="!canDeleteActiveServer"
                @click="openDeleteServerDialog"
              >
                <v-icon size="15">delete_outline</v-icon>
                <span>Delete</span>
              </button>
            </div>

            <div
              v-if="!serverState.installed && reusableServerProfiles.length > 0"
              class="oc-banner is-brand mb-3"
            >
              <span class="text-xs text-[var(--oc-text)] flex-1">
                You already have {{ reusableServerProfiles.length }} saved server(s) on this PC. Start an existing one or continue creating this one:
              </span>
              <div class="flex flex-wrap gap-1.5">
                <button
                  v-for="oldSrv in reusableServerProfiles.slice(0, 3)"
                  :key="oldSrv.id"
                  type="button"
                  class="oc-btn-primary h-7 px-2.5 text-[11px] font-medium cursor-pointer"
                  :disabled="serverState.status !== 'stopped' || serverBusy"
                  @click="onSelectServerProfile(oldSrv.id)"
                >
                  Use "{{ oldSrv.name }}"
                </button>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <v-icon size="20" class="text-[var(--oc-brand)]">dns</v-icon>
                  <h2 class="text-[15px] font-bold text-[var(--oc-text)] m-0">
                    {{ serverState.name || serverState.motd || 'Frost Together Server' }}
                  </h2>
                  <span
                    class="oc-status-pill is-xs"
                    :class="serverState.status === 'running' ? 'is-success' : (serverState.status === 'starting' || serverState.status === 'installing') ? 'is-brand' : serverState.status === 'stopping' ? 'is-warn' : ''"
                  >
                    {{ serverStatusLabel }}
                  </span>
                  <span class="oc-status-pill is-xs">
                    {{ serverState.software.toUpperCase() }} {{ serverState.mcVersion }}
                  </span>
                  <span class="oc-status-pill is-xs">
                    {{ serverState.ramGb }} GB RAM
                  </span>
                </div>
                <p class="text-xs text-[var(--oc-text-secondary)] mt-1 mb-0">
                  Start the dedicated server for this group. Use <strong>Manage</strong> to configure Console, RAM, Software &amp; Plugins.
                </p>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <button
                  v-if="serverState.status === 'stopped'"
                  type="button"
                  class="oc-btn-success h-9 px-4 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  :disabled="!serverSupported || serverBusy"
                  @click="startServer"
                >
                  <v-progress-circular v-if="serverBusy" indeterminate size="13" width="2" color="white" />
                  <v-icon v-else size="16">play_arrow</v-icon>
                  <span>Start Server</span>
                </button>
                <template v-else>
                  <button
                    type="button"
                    class="oc-btn-secondary h-9 px-3.5 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    :disabled="serverState.status === 'installing'"
                    @click="stopServer"
                  >
                    <v-icon size="15">pause</v-icon>
                    <span>Stop</span>
                  </button>
                  <button
                    type="button"
                    class="oc-btn-secondary h-9 px-3.5 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    :disabled="serverState.status === 'installing' || serverState.status === 'stopping'"
                    @click="restartServer"
                  >
                    <v-icon size="15">restart_alt</v-icon>
                    <span>Restart</span>
                  </button>
                </template>

                <button
                  v-if="serverState.status === 'running' || serverState.status === 'starting'"
                  type="button"
                  class="oc-btn-primary h-9 px-4 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  :disabled="!selectedJoinInstancePath || launchingHostClient"
                  @click="joinLocalHostedServer"
                >
                  <v-progress-circular v-if="launchingHostClient" indeterminate size="13" width="2" color="white" />
                  <v-icon v-else size="16">sports_esports</v-icon>
                  <span>Join in Minecraft</span>
                </button>

                <button
                  data-testid="server-manager-menu"
                  type="button"
                  class="oc-btn-secondary h-9 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  title="Server Console, RAM, Software & Plugins"
                  @click="openServerDrawer('console')"
                >
                  <v-icon size="16">tune</v-icon>
                  <span>Manage</span>
                </button>
              </div>
            </div>

            <div class="mt-3 flex flex-wrap items-center gap-2.5">
              <div v-if="instanceItems.length > 0" class="flex items-center gap-2">
                <span class="text-[11px] font-medium text-[var(--oc-text-secondary)]">Client:</span>
                <select
                  v-model="selectedJoinInstancePath"
                  aria-label="Your Minecraft Client to Join With"
                  class="oc-select-compact max-w-[230px]"
                >
                  <option v-for="inst in instanceItems" :key="inst.value" :value="inst.value">
                    {{ inst.title }}
                  </option>
                </select>
              </div>
              <button
                v-if="serverState.status === 'running' || serverState.status === 'starting'"
                type="button"
                class="oc-addr-chip is-success cursor-pointer"
                @click="copyAddress(`127.0.0.1:${serverState.port}`)"
              >
                <v-icon size="13">link</v-icon>
                <span>Tunnel: 127.0.0.1:{{ serverState.port }}</span>
                <v-icon size="12">{{ copiedAddr ? 'check' : 'content_copy' }}</v-icon>
              </button>
              <button
                v-if="(serverState.status === 'running' || serverState.status === 'starting') && serverState.directAddress"
                type="button"
                class="oc-addr-chip is-brand cursor-pointer"
                @click="copyAddress(serverState.directAddress)"
              >
                <v-icon size="13">public</v-icon>
                <span>UPnP Direct: {{ serverState.directAddress }}</span>
                <v-icon size="12">{{ copiedAddr ? 'check' : 'content_copy' }}</v-icon>
              </button>
              <button
                v-if="(serverState.status === 'running' || serverState.status === 'starting') && serverState.lanAddress"
                type="button"
                class="oc-addr-chip cursor-pointer"
                @click="copyAddress(serverState.lanAddress)"
              >
                <v-icon size="13">lan</v-icon>
                <span>LAN: {{ serverState.lanAddress }}</span>
                <v-icon size="12">{{ copiedAddr ? 'check' : 'content_copy' }}</v-icon>
              </button>
            </div>

            <div
              v-if="serverNeedsRestart && (serverState.status === 'running' || serverState.status === 'starting')"
              class="oc-banner is-warn mt-3"
            >
              <v-icon size="16" color="warning">restart_alt</v-icon>
              <span class="text-xs text-[var(--oc-text)] flex-1">
                New plugins or mods were installed while running. Restart the server to load them.
              </span>
              <button
                type="button"
                class="oc-btn-primary h-7 px-3 text-[11px] font-semibold cursor-pointer"
                :disabled="serverBusy"
                @click="restartServer"
              >
                Restart Now
              </button>
            </div>

            <div v-if="serverError || serverState.error" class="oc-banner is-danger mt-3">
              <v-icon size="16" color="error">error</v-icon>
              <span class="text-xs text-[var(--oc-text)] flex-1">{{ serverError || serverState.error }}</span>
              <button type="button" class="oc-icon-btn-sm cursor-pointer" @click="serverError = ''">
                <v-icon size="14">close</v-icon>
              </button>
            </div>
          </div>

          <!-- Member Quick-Join Banner -->
          <div v-if="group && groupRole === 'member'" class="member-join-card mb-4">
            <div v-if="activeJoinEndpoint" class="flex flex-wrap items-center justify-between gap-3">
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-2">
                  <v-icon size="19" color="success">sports_esports</v-icon>
                  <span class="text-[15px] font-bold text-[var(--oc-text)]">Server Ready to Join!</span>
                  <span
                    class="oc-status-pill is-xs"
                    :class="activeJoinEndpoint.via === 'relay' ? 'is-brand' : 'is-success'"
                  >
                    {{ activeJoinEndpoint.via === 'relay' ? 'Cloudflare Relay' : 'Direct P2P' }}
                  </span>
                  <button
                    type="button"
                    class="oc-addr-chip is-brand cursor-pointer"
                    @click="copyAddress(`127.0.0.1:${activeJoinEndpoint.port}`)"
                  >
                    <span>127.0.0.1:{{ activeJoinEndpoint.port }}</span>
                    <v-icon size="12">{{ copiedAddr ? 'check' : 'content_copy' }}</v-icon>
                  </button>
                </div>
                <div class="text-xs text-[var(--oc-text-secondary)] truncate mt-1">
                  {{ activeJoinEndpoint.motd || 'Minecraft Server' }}
                  <template v-if="activeGroupHostedServer?.instanceName"> · {{ activeGroupHostedServer.instanceName }}</template>
                  · Hosted by {{ activeJoinEndpoint.displayName }}
                </div>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <select
                  v-if="!activeJoinEndpoint.sharing && instanceItems.length > 0"
                  v-model="selectedJoinInstancePath"
                  aria-label="Client Instance"
                  class="oc-select-compact w-48"
                >
                  <option v-for="inst in instanceItems" :key="inst.value" :value="inst.value">
                    {{ inst.title }}
                  </option>
                </select>
                <button
                  v-if="activeJoinEndpoint.via === 'webrtc' && activeJoinEndpoint.connection && activeJoinEndpoint.lanServer"
                  type="button"
                  class="oc-btn-success h-9 px-4 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  :disabled="(!activeJoinEndpoint.sharing && !selectedJoinInstancePath) || isJoinedGameRunning(activeJoinEndpoint.connection.id) || joiningSession === activeJoinEndpoint.connection.id"
                  @click="joinPeerGame(activeJoinEndpoint.connection, activeJoinEndpoint.lanServer, activeJoinEndpoint.accountId)"
                >
                  <v-progress-circular v-if="joiningSession === activeJoinEndpoint.connection.id" indeterminate size="13" width="2" color="white" />
                  <v-icon v-else size="16">login</v-icon>
                  <span>Join Server in Minecraft</span>
                </button>
                <button
                  v-else
                  type="button"
                  class="oc-btn-success h-9 px-4 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  :disabled="!selectedJoinInstancePath || launchingHostClient"
                  @click="launchIntoServer('127.0.0.1', activeJoinEndpoint.port)"
                >
                  <v-progress-circular v-if="launchingHostClient" indeterminate size="13" width="2" color="white" />
                  <v-icon v-else size="16">login</v-icon>
                  <span>Join Server in Minecraft</span>
                </button>
              </div>
            </div>
            <div v-else-if="activeGroupHostedServer?.active" class="flex flex-col gap-3">
              <div class="flex flex-wrap items-center justify-between gap-3">
                <div class="min-w-0 flex-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <v-icon size="19" class="text-[var(--oc-brand)]">dns</v-icon>
                    <span class="text-[15px] font-bold text-[var(--oc-text)]">
                      Host Server Live: {{ activeGroupHostedServer.motd || 'Minecraft Server' }}
                    </span>
                    <span v-if="activeGroupHostedServer.instanceName" class="oc-status-pill is-xs is-brand">
                      {{ activeGroupHostedServer.instanceName }}
                    </span>
                    <span
                      class="oc-status-pill is-xs"
                      :class="relayState.status === 'error' ? 'is-danger' : activeGroupHostedServer.status === 'starting' ? 'is-brand' : 'is-warn'"
                    >
                      {{
                        relayState.status === 'error'
                          ? 'Tunnel Error'
                          : activeGroupHostedServer.status === 'starting' || activeGroupHostedServer.ready === false
                            ? 'Host Server Booting...'
                            : hostPeerConnectionState === 'failed'
                              ? 'Activating Cloudflare Relay...'
                              : 'Connecting P2P / Relay...'
                      }}
                    </span>
                  </div>
                  <div class="text-xs text-[var(--oc-text-secondary)] mt-1">
                    {{
                      relayState.status === 'error'
                        ? (relayState.error || 'Relay tunnel hit an error. Click Retry Tunnel or use Direct/LAN Join below.')
                        : activeGroupHostedServer.status === 'starting' || activeGroupHostedServer.ready === false
                          ? 'Host started the Minecraft server and it is still loading world files. Join button will appear automatically as soon as it finishes booting.'
                          : hostPeerConnectionState === 'failed'
                            ? 'Direct P2P was blocked by NAT — switching automatically to Cloudflare Relay Tunnel...'
                            : 'Trying direct P2P first, with automatic Cloudflare Relay fallback if needed...'
                    }}
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <select
                    v-if="instanceItems.length > 0"
                    v-model="selectedJoinInstancePath"
                    aria-label="Client Instance"
                    class="oc-select-compact w-48"
                  >
                    <option v-for="inst in instanceItems" :key="inst.value" :value="inst.value">
                      {{ inst.title }}
                    </option>
                  </select>
                  <button
                    v-if="activeGroupHostedServer.directAddress"
                    type="button"
                    class="oc-btn-success h-9 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    :disabled="!selectedJoinInstancePath || launchingHostClient"
                    @click="joinDirectServerAddress(activeGroupHostedServer.directAddress)"
                  >
                    <v-icon size="15">public</v-icon>
                    <span>Join Direct ({{ activeGroupHostedServer.directAddress }})</span>
                  </button>
                  <button
                    v-if="activeGroupHostedServer.lanAddress"
                    type="button"
                    class="oc-btn-secondary h-9 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    :disabled="!selectedJoinInstancePath || launchingHostClient"
                    @click="joinDirectServerAddress(activeGroupHostedServer.lanAddress)"
                  >
                    <v-icon size="15">lan</v-icon>
                    <span>Join LAN ({{ activeGroupHostedServer.lanAddress }})</span>
                  </button>
                  <button
                    type="button"
                    class="oc-btn-secondary h-9 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    :disabled="joiningGroup"
                    @click="reconnectGroupTunnel"
                  >
                    <v-icon size="15">sync</v-icon>
                    <span>Retry Tunnel</span>
                  </button>
                </div>
              </div>
              <div v-if="joinError" class="oc-banner is-danger">
                <span class="text-xs text-[var(--oc-text)] flex-1">{{ joinError }}</span>
                <button type="button" class="oc-icon-btn-sm cursor-pointer" @click="joinError = ''">
                  <v-icon size="14">close</v-icon>
                </button>
              </div>
            </div>
            <div v-else class="flex items-center gap-3 text-xs text-[var(--oc-text-secondary)]">
              <v-progress-circular indeterminate size="16" width="2" color="primary" />
              <span>Connected to group. Waiting for the host to start the server...</span>
            </div>
          </div>

          <div class="panel-heading">
            <div>
              <h2 class="text-[16px] font-bold text-[var(--oc-text)] m-0">
                {{ group ? 'Group Members' : t('multiplayer.connections') }}
              </h2>
              <div class="text-xs text-[var(--oc-text-secondary)] mt-0.5">
                {{
                  group
                    ? 'Players currently connected in this Frost group'
                    : 'Create a group, start a server (Paper / Spigot / Fabric / Vanilla), and invite friends.'
                }}
              </div>
            </div>
            <span class="oc-status-pill is-xs">{{ peerItems.length }}</span>
          </div>

          <div v-if="peerItems.length" class="connection-list">
            <div v-if="joinError" class="oc-banner is-danger mb-2">
              <span class="text-xs text-[var(--oc-text)] flex-1">{{ joinError }}</span>
              <button type="button" class="oc-icon-btn-sm cursor-pointer" @click="joinError = ''">
                <v-icon size="14">close</v-icon>
              </button>
            </div>
            <div v-for="peer in peerItems" :key="peer.key" class="connection-row">
              <PlayerAvatar
                v-if="peer.connection?.userInfo.avatar"
                :dimension="40"
                :src="peer.connection.userInfo.avatar"
              />
              <div v-else class="oc-rail-avatar is-lg">
                <v-icon size="19" class="text-[var(--oc-brand)]">{{ peer.member?.peerId === groupMasterPeerId ? 'home' : 'person' }}</v-icon>
              </div>
              <div class="min-w-0 flex-1">
                <div class="text-sm font-semibold text-[var(--oc-text)] truncate">
                  {{ peer.member?.displayName || peer.member?.accountId || peer.connection?.userInfo.name || peer.key }}
                </div>
                <div class="mt-1 flex flex-wrap items-center gap-1.5">
                  <span
                    v-if="peer.member"
                    class="oc-status-pill is-xs"
                    :class="peer.member.peerId === groupMasterPeerId ? 'is-brand' : ''"
                  >
                    <v-icon size="12">{{ peer.member.peerId === groupMasterPeerId ? 'home' : 'person' }}</v-icon>
                    <span>{{ peer.member.peerId === groupMasterPeerId ? 'Host' : t('multiplayer.member') }}</span>
                  </span>
                  <span
                    v-if="peer.member?.peerId === groupMasterPeerId && groupRole === 'member' && activeJoinEndpoint?.via === 'relay'"
                    class="oc-status-pill is-xs is-success"
                  >
                    <v-icon size="12">swap_horiz</v-icon>
                    <span>Cloudflare Relay</span>
                  </span>
                  <span
                    v-else-if="peer.connectionState && peer.connectionState !== 'connecting' && peer.connectionState !== 'new'"
                    class="oc-status-pill is-xs"
                    :class="stateToColor[peer.connectionState] === 'success' ? 'is-success' : stateToColor[peer.connectionState] === 'error' ? 'is-danger' : 'is-brand'"
                  >
                    {{ tConnectionStates[peer.connectionState] }}
                  </span>
                  <span
                    v-if="peer.connection?.selectedCandidate"
                    class="oc-status-pill is-xs"
                    :class="isRelay(peer.connection) ? 'is-warn' : 'is-success'"
                  >
                    {{ isRelay(peer.connection) ? t('multiplayer.relayConnection') : t('multiplayer.directConnection') }}
                  </span>
                  <span
                    v-if="peer.connection?.connectionState === 'connected'"
                    class="text-[11px] font-mono text-[var(--oc-text-secondary)]"
                  >
                    {{ peer.connection.ping }}ms
                  </span>
                  <span v-if="peer.lanServer" class="oc-status-pill is-xs is-success">
                    <v-icon size="12">sports_esports</v-icon>
                    <span>{{ peer.lanServer.motd || t('multiplayer.gameAvailable') }}</span>
                  </span>
                </div>
              </div>
              <v-progress-circular
                v-if="(!peer.connectionState || peer.connectionState === 'connecting' || peer.connectionState === 'new') && !(peer.member?.peerId === groupMasterPeerId && groupRole === 'member' && activeJoinEndpoint)"
                indeterminate
                :size="18"
                :width="2"
              />
              <button
                v-if="peer.lanServer"
                type="button"
                class="oc-btn-primary h-8 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                :disabled="(!peer.connection?.sharing && !selectedJoinInstancePath) || isJoinedGameRunning(peer.connection?.id) || joiningSession === peer.connection?.id"
                @click="peer.connection && joinPeerGame(peer.connection, peer.lanServer, peer.member?.accountId)"
              >
                <v-icon size="15">login</v-icon>
                <span>Join Server</span>
              </button>
              <button
                v-if="groupRole === 'master' && peer.member && peer.member.peerId !== groupSelfPeerId && peer.connection?.connectionState === 'connected'"
                type="button"
                class="oc-btn-secondary w-8 h-8 p-0 inline-flex items-center justify-center cursor-pointer"
                title="Transfer Host"
                @click="transferGroupMaster(peer.member.peerId)"
              >
                <v-icon size="15">home</v-icon>
              </button>
              <button
                v-if="peer.connection"
                type="button"
                class="oc-btn-danger w-8 h-8 p-0 inline-flex items-center justify-center cursor-pointer"
                aria-label="Disconnect peer"
                @click="showDelete(peer.connection.id)"
              >
                <v-icon size="15">link_off</v-icon>
              </button>
            </div>
          </div>

          <div v-else-if="!group" class="empty-guide mt-4">
            <div class="guide-grid">
              <div class="guide-step">
                <div class="oc-guide-icon">
                  <v-icon size="20" class="text-[var(--oc-brand)]">person_search</v-icon>
                </div>
                <div class="text-sm font-bold text-[var(--oc-text)] mt-3">1. Add Friends</div>
                <div class="text-xs text-[var(--oc-text-secondary)] mt-1 leading-relaxed">
                  Search Frost players by display name, email, or Friend Code in the Friends tab and accept requests.
                </div>
                <button
                  type="button"
                  class="oc-btn-secondary h-8 px-3.5 text-xs font-medium mt-3 inline-flex items-center gap-1.5 cursor-pointer"
                  @click="section = 'friends'"
                >
                  <span>Open Friends</span>
                  <v-icon size="14">arrow_forward</v-icon>
                </button>
              </div>
              <div class="guide-step">
                <div class="oc-guide-icon">
                  <v-icon size="20" class="text-[var(--oc-brand)]">group_add</v-icon>
                </div>
                <div class="text-sm font-bold text-[var(--oc-text)] mt-3">2. Create a Group</div>
                <div class="text-xs text-[var(--oc-text-secondary)] mt-1 leading-relaxed">
                  Click Create Group above, share the Group Code, or invite accepted friends with one click.
                </div>
              </div>
              <div class="guide-step">
                <div class="oc-guide-icon is-success">
                  <v-icon size="20" color="success">dns</v-icon>
                </div>
                <div class="text-sm font-bold text-[var(--oc-text)] mt-3">3. Start Server &amp; Play</div>
                <div class="text-xs text-[var(--oc-text-secondary)] mt-1 leading-relaxed">
                  Launch Paper, Spigot, Fabric, Purpur, or Vanilla right inside the group and everyone joins directly!
                </div>
              </div>
            </div>
          </div>

          <div
            v-else
            class="oc-mp-empty mt-4"
          >
            <Hint
              icon="sports_kabaddi"
              :size="56"
              text="You're in the group! Start the server above or invite friends from your Friends list."
            />
          </div>
        </template>

        <template v-else-if="section === 'friends'">
          <div class="panel-heading">
            <div>
              <h2 class="text-[18px] font-bold text-[var(--oc-text)] m-0">Friends &amp; Requests</h2>
              <div class="text-xs text-[var(--oc-text-secondary)] mt-0.5">
                Find Frost Launcher players by display name, email, or Friend Code.
              </div>
            </div>
            <div class="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                class="oc-btn-secondary h-7 px-2.5 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                @click="openFriendsDrawer({ tab: 'friends' })"
              >
                <v-icon size="14">chat</v-icon>
                <span>{{ t('friends.conversations') }}</span>
              </button>
              <button
                v-if="myFriendCode"
                type="button"
                class="oc-addr-chip is-brand cursor-pointer"
                @click="copyFriendCode"
              >
                <v-icon size="14">tag</v-icon>
                <span>Your Code: {{ myFriendCode }}</span>
                <v-icon size="13">{{ copiedCode ? 'check' : 'content_copy' }}</v-icon>
              </button>
            </div>
          </div>

          <div v-if="friendsError" class="oc-banner is-danger mt-3">
            <v-icon size="16" color="error">error</v-icon>
            <span class="text-xs text-[var(--oc-text)] flex-1">{{ friendsError }}</span>
            <button type="button" class="oc-icon-btn-sm cursor-pointer" @click="friendsError = ''">
              <v-icon size="14">close</v-icon>
            </button>
          </div>

          <form class="friend-search-bar mt-4" @submit.prevent="runFriendSearch">
            <div class="oc-field">
              <v-icon size="17" class="text-[var(--oc-text-secondary)] flex-shrink-0">person_search</v-icon>
              <input
                v-model="friendQuery"
                type="text"
                placeholder="Search friends by name, email, or Friend Code..."
                class="oc-field-input"
              >
              <button
                v-if="friendQuery"
                type="button"
                aria-label="Clear friend search"
                class="oc-icon-btn-sm cursor-pointer"
                @click="clearFriendSearch"
              >
                <v-icon size="15">close</v-icon>
              </button>
            </div>
            <button
              type="submit"
              class="oc-btn-primary h-10 px-5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              :disabled="!frostUser || searching"
            >
              <v-progress-circular v-if="searching" indeterminate size="13" width="2" color="white" />
              <v-icon v-else size="16">search</v-icon>
              <span>Search</span>
            </button>
          </form>

          <!-- Search Results -->
          <div v-if="searchAttempted" class="mt-4">
            <div class="text-[11px] font-bold uppercase tracking-wider text-[var(--oc-text-secondary)] mb-2">
              Search Results
            </div>
            <div v-if="searchResults.length > 0" class="connection-list mt-0">
              <div v-for="user in searchResults" :key="user.uid" class="connection-row">
                <div class="oc-rail-avatar is-lg">
                  <span>{{ user.displayName.slice(0, 1).toUpperCase() }}</span>
                </div>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="text-sm font-semibold text-[var(--oc-text)] truncate">{{ user.displayName }}</span>
                    <span class="oc-status-pill is-xs" :class="user.online ? 'is-success' : ''">
                      <span class="presence-dot" :class="user.online ? 'presence-dot--online' : 'presence-dot--offline'" />
                      {{ user.online ? 'Online' : 'Offline' }}
                    </span>
                  </div>
                  <div class="text-xs text-[var(--oc-text-secondary)] truncate">
                    {{ user.email ? `${user.email} · ` : '' }}Code: {{ user.friendCode }}
                  </div>
                </div>
                <span v-if="getRelationWith(user.uid)?.status === 'accepted'" class="oc-status-pill is-xs is-success">
                  Friends
                </span>
                <button
                  v-else-if="getRelationWith(user.uid)?.status === 'pending' && getRelationWith(user.uid)?.toUid === myUid"
                  type="button"
                  class="oc-btn-success h-8 px-3 text-xs font-semibold cursor-pointer"
                  :disabled="friendsBusy"
                  @click="acceptRequest(getRelationWith(user.uid)!.id)"
                >
                  Accept Request
                </button>
                <span v-else-if="getRelationWith(user.uid)?.status === 'pending'" class="oc-status-pill is-xs is-brand">
                  Request Sent
                </span>
                <button
                  v-else
                  type="button"
                  class="oc-btn-primary h-8 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  :disabled="friendsBusy"
                  @click="sendRequest(user)"
                >
                  <v-icon size="15">person_add</v-icon>
                  <span>Add Friend</span>
                </button>
              </div>
            </div>
            <div v-else-if="!searching" class="text-xs text-[var(--oc-text-secondary)] py-2">
              No Frost users matched "{{ lastFriendQuery }}". Ask them to sign in once or double-check their Friend Code / email.
            </div>
          </div>

          <!-- Incoming Friend Requests -->
          <div v-if="incomingRequests.length > 0" class="mt-5">
            <div class="text-[11px] font-bold uppercase tracking-wider text-[var(--oc-text-secondary)] mb-2">
              Incoming Friend Requests ({{ incomingRequests.length }})
            </div>
            <div class="connection-list mt-0">
              <div v-for="req in incomingRequests" :key="req.id" class="connection-row">
                <div class="oc-rail-avatar is-lg">
                  <span>{{ req.fromName.slice(0, 1).toUpperCase() }}</span>
                </div>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="text-sm font-semibold text-[var(--oc-text)] truncate">{{ req.fromName }}</span>
                    <span class="oc-status-pill is-xs" :class="isUserOnline(req.fromUid) ? 'is-success' : ''">
                      <span class="presence-dot" :class="isUserOnline(req.fromUid) ? 'presence-dot--online' : 'presence-dot--offline'" />
                      {{ isUserOnline(req.fromUid) ? 'Online' : 'Offline' }}
                    </span>
                  </div>
                  <div class="text-xs text-[var(--oc-text-secondary)] truncate">
                    {{ req.fromEmail ? `${req.fromEmail} · ` : '' }}Code: {{ req.fromCode }}
                  </div>
                </div>
                <button
                  type="button"
                  class="oc-btn-success h-8 px-3 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  :disabled="friendsBusy"
                  @click="acceptRequest(req.id)"
                >
                  <v-icon size="15">check</v-icon>
                  <span>Accept</span>
                </button>
                <button
                  type="button"
                  class="oc-btn-danger h-8 px-3 text-xs font-medium cursor-pointer"
                  :disabled="friendsBusy"
                  @click="removeFriendOrRequest(req.id)"
                >
                  Decline
                </button>
              </div>
            </div>
          </div>

          <!-- Accepted Friends -->
          <div class="mt-5">
            <div class="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--oc-text-secondary)] mb-2">
              <span>Friends ({{ friends.length }})</span>
              <span
                v-if="friends.length > 0"
                class="oc-status-pill is-xs"
                :class="onlineFriendsCount > 0 ? 'is-success' : ''"
              >
                <span class="presence-dot" :class="onlineFriendsCount > 0 ? 'presence-dot--online' : 'presence-dot--offline'" />
                {{ onlineFriendsCount }} Online
              </span>
            </div>
            <div v-if="friends.length > 0" class="connection-list mt-0">
              <div
                v-for="friend in friends"
                :key="friend.uid"
                class="connection-row"
                :class="{ 'connection-row--offline': !friend.online }"
              >
                <div class="oc-rail-avatar is-lg">
                  <span>{{ friend.displayName.slice(0, 1).toUpperCase() }}</span>
                </div>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="text-sm font-semibold text-[var(--oc-text)] truncate">{{ friend.displayName }}</span>
                    <span class="oc-status-pill is-xs" :class="friend.online ? 'is-success' : ''">
                      <span class="presence-dot" :class="friend.online ? 'presence-dot--online' : 'presence-dot--offline'" />
                      {{ friend.online ? 'Online' : 'Offline' }}
                    </span>
                  </div>
                  <div class="text-xs text-[var(--oc-text-secondary)] truncate">
                    {{ friend.email ? `${friend.email} · ` : '' }}Code: {{ friend.friendCode }}
                  </div>
                </div>
                <button
                  type="button"
                  class="oc-btn-secondary h-8 px-2.5 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  @click="openFriendsDrawer({ tab: 'friends', friendUid: friend.uid })"
                >
                  <v-icon size="14">chat</v-icon>
                  <span>{{ t('friends.messageBtn') }}</span>
                </button>
                <button
                  v-if="group"
                  type="button"
                  class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  @click="inviteFriend(friend.uid)"
                >
                  <v-icon size="14">send</v-icon>
                  <span>{{ invitedInSession.has(friend.uid) ? 'Invited' : 'Invite to Group' }}</span>
                </button>
                <button
                  v-else
                  type="button"
                  class="oc-btn-primary h-8 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  :disabled="joiningGroup"
                  @click="createGroupForFriend(friend)"
                >
                  <v-icon size="14">group_add</v-icon>
                  <span>Create Group &amp; Invite</span>
                </button>
                <button
                  type="button"
                  class="oc-btn-danger w-8 h-8 p-0 inline-flex items-center justify-center cursor-pointer"
                  title="Remove friend"
                  @click="removeFriendOrRequest(friend.requestId)"
                >
                  <v-icon size="15">person_remove</v-icon>
                </button>
              </div>
            </div>
            <div v-else class="oc-mp-panel mt-2 p-6 text-center text-xs text-[var(--oc-text-secondary)]">
              No friends added yet. Search by display name, email, or Friend Code above to send your first request.
            </div>
          </div>

          <!-- Outgoing Requests -->
          <div v-if="outgoingRequests.length > 0" class="mt-5">
            <div class="text-[11px] font-bold uppercase tracking-wider text-[var(--oc-text-secondary)] mb-2">
              Sent Requests ({{ outgoingRequests.length }})
            </div>
            <div class="connection-list mt-0">
              <div
                v-for="req in outgoingRequests"
                :key="req.id"
                class="connection-row"
                :class="{ 'connection-row--offline': !isUserOnline(req.toUid) }"
              >
                <div class="oc-rail-avatar is-lg">
                  <span>{{ req.toName.slice(0, 1).toUpperCase() }}</span>
                </div>
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="text-sm font-semibold text-[var(--oc-text)] truncate">{{ req.toName }}</span>
                    <span class="oc-status-pill is-xs" :class="isUserOnline(req.toUid) ? 'is-success' : ''">
                      <span class="presence-dot" :class="isUserOnline(req.toUid) ? 'presence-dot--online' : 'presence-dot--offline'" />
                      {{ isUserOnline(req.toUid) ? 'Online' : 'Offline' }}
                    </span>
                  </div>
                  <div class="text-xs text-[var(--oc-text-secondary)] truncate">Pending acceptance · Code: {{ req.toCode }}</div>
                </div>
                <button
                  type="button"
                  class="oc-btn-danger h-8 px-3 text-xs font-medium cursor-pointer"
                  @click="removeFriendOrRequest(req.id)"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </template>

        <template v-else-if="section === 'settings'">
          <div class="panel-heading">
            <div>
              <h2 class="text-[18px] font-bold text-[var(--oc-text)] m-0">{{ t('setting.name') }}</h2>
              <div class="text-xs text-[var(--oc-text-secondary)] mt-0.5">
                Connection transport and relay diagnostics
              </div>
            </div>
          </div>
          <div class="settings-list flex flex-col gap-3">
            <!-- Transport Selector Card -->
            <div class="oc-mp-panel p-4 flex flex-wrap items-center justify-between gap-3">
              <div class="min-w-0 flex-1">
                <div class="text-sm font-semibold text-[var(--oc-text)]">{{ t('setting.multiplayerTransport') }}</div>
                <div class="text-xs text-[var(--oc-text-secondary)] mt-0.5">{{ t('setting.multiplayerTransportDescription') }}</div>
              </div>
              <div class="oc-segmented">
                <button
                  v-for="opt in multiplayerTransportItems"
                  :key="opt.value"
                  type="button"
                  class="oc-seg-btn"
                  :class="{ 'is-active': multiplayerTransport === opt.value }"
                  @click="multiplayerTransport = opt.value as any"
                >
                  {{ opt.text }}
                </button>
              </div>
            </div>

            <!-- Custom TURN Relay Card -->
            <div class="oc-mp-panel p-4">
              <div class="text-sm font-semibold text-[var(--oc-text)] mb-1">Custom TURN Relay (Optional)</div>
              <div class="text-xs text-[var(--oc-text-secondary)] mb-3">
                Built-in Cloudflare Relay connects friends automatically whenever Direct P2P is blocked by strict NAT or CGNAT. Add a Custom TURN server only if you run your own coturn relay.
              </div>
              <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <div class="oc-field">
                  <input
                    v-model="draftTurnUrl"
                    type="text"
                    placeholder="TURN Server URL (turn:host:3478)"
                    class="oc-field-input"
                  >
                </div>
                <div class="oc-field">
                  <input
                    v-model="draftTurnUser"
                    type="text"
                    placeholder="TURN Username"
                    class="oc-field-input"
                  >
                </div>
                <div class="oc-field">
                  <input
                    v-model="draftTurnCredential"
                    type="password"
                    placeholder="TURN Credential"
                    class="oc-field-input"
                  >
                </div>
              </div>
              <div class="mt-3 flex items-center justify-end gap-2">
                <span v-if="relaySaved" class="text-xs font-medium text-emerald-400">Saved</span>
                <button
                  type="button"
                  class="oc-btn-primary h-8 px-4 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  :disabled="serverBusy"
                  @click="saveTurnOnly"
                >
                  <v-icon size="14">save</v-icon>
                  <span>Save Relay Settings</span>
                </button>
              </div>
            </div>
          </div>
        </template>
      </section>
    </div>

    <!-- Server Manager Dialog -->
    <v-dialog v-model="serverDrawerOpen" max-width="880" scrollable>
      <div class="oc-mp-dialog flex flex-col overflow-hidden">
        <div class="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-[var(--oc-border)]">
          <div class="flex items-center gap-2 min-w-0">
            <v-icon size="20" class="text-[var(--oc-brand)]">dns</v-icon>
            <span class="text-base font-bold text-[var(--oc-text)] truncate">Server Manager</span>
            <span
              class="oc-status-pill is-xs"
              :class="serverState.status === 'running' ? 'is-success' : (serverState.status === 'starting' || serverState.status === 'installing') ? 'is-brand' : ''"
            >
              {{ serverStatusLabel }}
            </span>
            <span class="oc-status-pill is-xs">
              {{ serverState.software.toUpperCase() }} {{ serverState.mcVersion }}
            </span>
          </div>
          <div class="flex items-center gap-2">
            <button
              v-if="serverState.status === 'stopped'"
              type="button"
              class="oc-btn-success h-8 px-3.5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              :disabled="serverBusy"
              @click="startServer"
            >
              <v-icon size="15">play_arrow</v-icon>
              <span>Start</span>
            </button>
            <template v-else>
              <button
                type="button"
                class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                :disabled="serverState.status === 'stopping'"
                @click="stopServer"
              >
                <v-icon size="14">pause</v-icon>
                <span>Stop</span>
              </button>
              <button
                type="button"
                class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                @click="restartServer"
              >
                <v-icon size="14">restart_alt</v-icon>
                <span>Restart</span>
              </button>
            </template>
            <button type="button" class="oc-icon-btn-sm cursor-pointer" @click="serverDrawerOpen = false">
              <v-icon size="18">close</v-icon>
            </button>
          </div>
        </div>

        <div class="flex items-center gap-1.5 px-5 py-2.5 border-b border-[var(--oc-border)] bg-[var(--oc-page)]">
          <button
            v-for="dt in [
              { id: 'console', icon: 'terminal', label: 'Console' },
              { id: 'ram', icon: 'memory', label: 'RAM & Settings' },
              { id: 'software', icon: 'layers', label: 'Software' },
              { id: 'addons', icon: 'extension', label: 'Plugins & Mods' },
            ]"
            :key="dt.id"
            type="button"
            class="oc-nav-pill"
            :class="{ 'is-active': serverDrawerTab === dt.id }"
            @click="serverDrawerTab = dt.id as any"
          >
            <v-icon size="15">{{ dt.icon }}</v-icon>
            <span>{{ dt.label }}</span>
          </button>
        </div>

        <div class="p-5 server-drawer-body oc-scroll">
          <div v-if="serverError || serverState.error" class="oc-banner is-danger mb-3">
            <span class="text-xs text-[var(--oc-text)] flex-1">{{ serverError || serverState.error }}</span>
            <button type="button" class="oc-icon-btn-sm cursor-pointer" @click="serverError = ''">
              <v-icon size="14">close</v-icon>
            </button>
          </div>

          <!-- Tab 1: Console -->
          <div v-if="serverDrawerTab === 'console'" class="flex flex-col gap-3">
            <div class="flex items-center justify-between">
              <span class="text-xs text-[var(--oc-text-secondary)]">
                Live server output · RAM: {{ serverState.ramGb }} GB · Port: {{ serverState.port }}
              </span>
              <button
                type="button"
                class="oc-btn-secondary h-7 px-2.5 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                @click="clearLogs"
              >
                <v-icon size="14">delete_sweep</v-icon>
                <span>Clear</span>
              </button>
            </div>
            <div ref="consoleEl" class="server-console-box">
              <div v-if="logs.length === 0" class="opacity-55">
                Server console is idle. Click Start to launch {{ serverState.software.toUpperCase() }} {{ serverState.mcVersion }}.
              </div>
              <div v-for="(line, idx) in logs" :key="idx">{{ line }}</div>
            </div>
            <form class="flex items-center gap-2" @submit.prevent="submitConsoleCommand">
              <div class="oc-field flex-1">
                <input
                  v-model="consoleCommand"
                  type="text"
                  placeholder="Type a server command (e.g. op Steve, gamemode creative Steve, say Hello)"
                  :disabled="serverState.status !== 'running' && serverState.status !== 'starting'"
                  class="oc-field-input"
                >
              </div>
              <button
                type="submit"
                class="oc-btn-primary h-9 px-4 text-xs font-semibold cursor-pointer"
                :disabled="!consoleCommand.trim() || (serverState.status !== 'running' && serverState.status !== 'starting')"
              >
                Send
              </button>
            </form>
          </div>

          <!-- Tab 2: RAM & Settings -->
          <div v-else-if="serverDrawerTab === 'ram'" class="flex flex-col gap-4">
            <div class="ram-box">
              <div class="flex items-center justify-between mb-2">
                <div>
                  <div class="text-sm font-bold text-[var(--oc-text)]">RAM Allocation</div>
                  <div class="text-xs text-[var(--oc-text-secondary)]">Memory (-Xmx) assigned to the Minecraft server</div>
                </div>
                <span class="oc-status-pill is-brand">{{ draftRamGb }} GB</span>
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
              <div>
                <div class="text-[11px] font-medium text-[var(--oc-text-secondary)] mb-1">Server MOTD</div>
                <div class="oc-field">
                  <input v-model="draftMotd" type="text" class="oc-field-input">
                </div>
              </div>
              <div>
                <div class="text-[11px] font-medium text-[var(--oc-text-secondary)] mb-1">Server Port</div>
                <div class="oc-field">
                  <input v-model.number="draftPort" type="number" class="oc-field-input">
                </div>
              </div>
              <div>
                <div class="text-[11px] font-medium text-[var(--oc-text-secondary)] mb-1">Max Players</div>
                <div class="oc-field">
                  <input v-model.number="draftMaxPlayers" type="number" class="oc-field-input">
                </div>
              </div>
            </div>

            <label class="flex items-center gap-2.5 text-xs text-[var(--oc-text)] cursor-pointer">
              <v-switch v-model="draftOnlineMode" color="primary" density="compact" hide-details />
              <span>Online Mode (require official Mojang authentication; turn OFF for offline Frost players)</span>
            </label>

            <div class="ram-box">
              <div class="text-sm font-bold text-[var(--oc-text)] mb-1">Custom TURN Relay (Optional)</div>
              <div class="text-xs text-[var(--oc-text-secondary)] mb-3">
                Direct WebRTC P2P is free. Only needed if your friend gets stuck on "Connecting P2P Tunnel" due to strict NAT / CGNAT.
              </div>
              <div class="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <div class="oc-field">
                  <input v-model="draftTurnUrl" type="text" placeholder="turn:global.relay.metered.ca:80" class="oc-field-input">
                </div>
                <div class="oc-field">
                  <input v-model="draftTurnUser" type="text" placeholder="TURN Username" class="oc-field-input">
                </div>
                <div class="oc-field">
                  <input v-model="draftTurnCredential" type="password" placeholder="TURN Credential" class="oc-field-input">
                </div>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  @click="openFolder"
                >
                  <v-icon size="15">folder_open</v-icon>
                  <span>Open Server Folder</span>
                </button>
                <button
                  type="button"
                  class="oc-btn-danger h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  :disabled="!canDeleteActiveServer"
                  @click="openDeleteServerDialog"
                >
                  <v-icon size="15">delete_outline</v-icon>
                  <span>Delete Server</span>
                </button>
              </div>
              <button
                type="button"
                class="oc-btn-primary h-8 px-4 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                :disabled="serverBusy"
                @click="saveServerSettings"
              >
                <v-icon size="15">save</v-icon>
                <span>Save Settings</span>
              </button>
            </div>
          </div>

          <!-- Tab 3: Software -->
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
                <div class="text-sm font-bold text-[var(--oc-text)]">{{ item.label }}</div>
                <div class="text-xs text-[var(--oc-text-secondary)] mt-1">{{ item.desc }}</div>
              </button>
            </div>

            <div class="flex flex-wrap items-center gap-3">
              <select
                v-model="draftMcVersion"
                aria-label="Minecraft Version"
                class="oc-select-compact h-10 flex-1"
                :disabled="loadingVersions"
              >
                <option v-for="ver in versions" :key="ver" :value="ver">{{ ver }}</option>
              </select>
              <button
                type="button"
                class="oc-btn-primary h-10 px-5 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                :disabled="serverState.status !== 'stopped' || !draftMcVersion || serverBusy"
                @click="applySoftwareInstall"
              >
                <v-progress-circular v-if="serverState.status === 'installing' || serverBusy" indeterminate size="13" width="2" color="white" />
                <v-icon v-else size="16">download</v-icon>
                <span>Install {{ draftSoftware.toUpperCase() }}</span>
              </button>
            </div>
            <div v-if="serverState.status !== 'stopped'" class="text-xs text-amber-400">
              Stop the server before switching software or Minecraft version.
            </div>
            <div v-if="draftSoftware === 'spigot'" class="text-xs text-[var(--oc-text-secondary)]">
              Spigot builds locally via official BuildTools.jar (takes 2–3 minutes on first install; Paper is faster and runs the same Spigot plugins).
            </div>
          </div>

          <!-- Tab 4: Plugins & Mods -->
          <div v-else-if="serverDrawerTab === 'addons'" class="flex flex-col gap-4">
            <div
              v-if="serverNeedsRestart && (serverState.status === 'running' || serverState.status === 'starting')"
              class="oc-banner is-warn"
            >
              <span class="text-xs text-[var(--oc-text)] flex-1">
                Restart your server to activate newly installed plugins/mods.
              </span>
              <button
                type="button"
                class="oc-btn-primary h-7 px-3 text-[11px] font-semibold cursor-pointer"
                :disabled="serverBusy"
                @click="restartServer"
              >
                Restart Now
              </button>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="oc-segmented">
                <button
                  type="button"
                  class="oc-seg-btn"
                  :class="{ 'is-active': addonKind === 'plugins' }"
                  @click="addonKind = 'plugins'"
                >
                  Plugins (Paper/Spigot)
                </button>
                <button
                  type="button"
                  class="oc-seg-btn"
                  :class="{ 'is-active': addonKind === 'mods' }"
                  @click="addonKind = 'mods'"
                >
                  Mods (Fabric)
                </button>
              </div>
              <button
                type="button"
                class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                @click="openFolder"
              >
                <v-icon size="15">folder_open</v-icon>
                <span>Open {{ addonKind }}/ Folder</span>
              </button>
            </div>

            <form class="flex items-center gap-2" @submit.prevent="searchModrinthAddons(addonQuery, addonKind)">
              <div class="oc-field flex-1">
                <v-icon size="16" class="text-[var(--oc-text-secondary)]">search</v-icon>
                <input
                  v-model="addonQuery"
                  type="text"
                  :placeholder="`Search Modrinth ${addonKind} for ${serverState.mcVersion}`"
                  class="oc-field-input"
                >
                <button
                  v-if="addonQuery"
                  type="button"
                  class="oc-icon-btn-sm cursor-pointer"
                  @click="addonQuery = ''"
                >
                  <v-icon size="14">close</v-icon>
                </button>
              </div>
              <button
                type="submit"
                class="oc-btn-primary h-9 px-4 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                :disabled="searchingAddons"
              >
                <v-progress-circular v-if="searchingAddons" indeterminate size="13" width="2" color="white" />
                <span>Search</span>
              </button>
            </form>

            <div v-if="addonResults.length > 0" class="addon-list">
              <div v-for="hit in addonResults" :key="hit.project_id" class="connection-row">
                <div class="oc-list-icon">
                  <img v-if="hit.icon_url" :src="hit.icon_url" alt="" class="w-full h-full object-cover">
                  <v-icon v-else size="18" class="text-[var(--oc-brand)]">extension</v-icon>
                </div>
                <div class="min-w-0 flex-1">
                  <div class="text-sm font-semibold text-[var(--oc-text)] truncate">{{ hit.title }}</div>
                  <div class="text-xs text-[var(--oc-text-secondary)] truncate">{{ hit.description }}</div>
                </div>
                <button
                  type="button"
                  class="oc-btn-primary h-8 px-3 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  :disabled="installingAddonId === hit.project_id"
                  @click="installModrinthAddon(hit, addonKind)"
                >
                  <v-progress-circular v-if="installingAddonId === hit.project_id" indeterminate size="12" width="2" color="white" />
                  <v-icon v-else size="14">download</v-icon>
                  <span>Install</span>
                </button>
              </div>
            </div>

            <div>
              <div class="text-[11px] font-bold uppercase tracking-wider text-[var(--oc-text-secondary)] mb-2">
                Installed {{ addonKind }} ({{ filteredInstalledAddons.length }})
              </div>
              <div v-if="filteredInstalledAddons.length > 0" class="addon-list">
                <div v-for="addon in filteredInstalledAddons" :key="`${addon.folder}:${addon.name}`" class="connection-row">
                  <v-icon size="18" class="text-[var(--oc-brand)]">inventory_2</v-icon>
                  <div class="min-w-0 flex-1">
                    <div class="text-sm font-medium text-[var(--oc-text)] truncate">{{ addon.name }}</div>
                    <div class="text-xs text-[var(--oc-text-secondary)]">
                      {{ addon.folder }}/ · {{ (addon.size / 1024).toFixed(1) }} KB
                    </div>
                  </div>
                  <button
                    type="button"
                    class="oc-btn-danger w-8 h-8 p-0 inline-flex items-center justify-center cursor-pointer"
                    aria-label="Remove addon"
                    @click="removeAddon(addon)"
                  >
                    <v-icon size="15">delete</v-icon>
                  </button>
                </div>
              </div>
              <div v-else class="text-xs text-[var(--oc-text-secondary)]">
                No {{ addonKind }} installed yet. Search Modrinth above or drop .jar files into the {{ addonKind }}/ folder.
              </div>
            </div>
          </div>
        </div>
      </div>
    </v-dialog>

    <v-dialog v-model="createServerDialogOpen" max-width="480">
      <div class="oc-mp-dialog overflow-hidden">
        <div class="flex items-center justify-between px-5 py-3.5 border-b border-[var(--oc-border)]">
          <span class="text-base font-bold text-[var(--oc-text)]">Create New Local Server</span>
          <button type="button" class="oc-icon-btn-sm cursor-pointer" @click="createServerDialogOpen = false">
            <v-icon size="18">close</v-icon>
          </button>
        </div>
        <div class="p-5 flex flex-col gap-3">
          <div>
            <div class="text-[11px] font-medium text-[var(--oc-text-secondary)] mb-1">Server Name</div>
            <div class="oc-field">
              <input v-model="newServerName" type="text" placeholder="e.g. Survival SMP or Modded World" class="oc-field-input">
            </div>
          </div>
          <div>
            <div class="text-[11px] font-medium text-[var(--oc-text-secondary)] mb-1">Server Software</div>
            <select
              v-model="newServerSoftware"
              class="oc-select-compact w-full h-9"
              @change="onNewServerSoftwareChange(($event.target as HTMLSelectElement).value as any)"
            >
              <option v-for="sw in softwareOptions" :key="sw.value" :value="sw.value">{{ sw.label }}</option>
            </select>
          </div>
          <div>
            <div class="text-[11px] font-medium text-[var(--oc-text-secondary)] mb-1">Minecraft Version</div>
            <select v-model="newServerMcVersion" class="oc-select-compact w-full h-9" :disabled="loadingVersions">
              <option v-for="ver in versions" :key="ver" :value="ver">{{ ver }}</option>
            </select>
          </div>
          <div>
            <div class="flex items-center justify-between text-xs mb-1">
              <span class="text-[var(--oc-text-secondary)]">RAM Allocation</span>
              <span class="font-bold text-[var(--oc-text)]">{{ newServerRamGb }} GB</span>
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
          <div class="text-xs text-[var(--oc-text-secondary)]">
            Creates an isolated folder on your PC so your existing servers and worlds stay untouched.
          </div>
        </div>
        <div class="px-5 pb-4 flex items-center justify-end gap-2">
          <button
            type="button"
            class="oc-btn-secondary h-8 px-3.5 text-xs font-medium cursor-pointer"
            @click="createServerDialogOpen = false"
          >
            Cancel
          </button>
          <button
            type="button"
            class="oc-btn-primary h-8 px-4 text-xs font-semibold cursor-pointer"
            :disabled="!newServerName.trim() || serverBusy"
            @click="confirmCreateNewServer"
          >
            Create Server
          </button>
        </div>
      </div>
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
import SimpleDialog from '@/components/SimpleDialog.vue'
import { useService } from '@/composables'
import { useRendererCommandHost } from '@/composables/commandHost'
import {
  setNextFirebaseGroupSetup,
  setNextFirebaseJoinCreateIfMissing,
} from '@/composables/firebaseRoomHost'
import { useFirebaseRelayState } from '@/composables/firebaseRelayHost'
import { useFriendsDrawer } from '@/composables/friendsDrawer'
import { useFrostAuth } from '@/composables/frostAuth'
import {
  acquireTogetherRoomsSync,
  releaseTogetherRoomsSync,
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
const { openDrawer: openFriendsDrawer } = useFriendsDrawer()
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

const relaySaved = ref(false)
async function saveTurnOnly() {
  relaySaved.value = false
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
  relaySaved.value = true
  setTimeout(() => { relaySaved.value = false }, 2_500)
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

function clearFriendSearch() {
  friendQuery.value = ''
  lastFriendQuery.value = ''
  searchAttempted.value = false
  void searchUsers('')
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
  releaseTogetherRoomsSync('multiplayer-page')
  resolveInstanceUpdate?.(false)
  resolveInstanceUpdate = undefined
})

onMounted(() => {
  acquireTogetherRoomsSync('multiplayer-page')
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
  --workspace-side-panel-width: 248px;
  display: grid;
  grid-template-columns: var(--workspace-side-panel-width) minmax(0, 1fr);
  background: var(--oc-page, #11171c);
  color: var(--oc-text, #d5dbff);
  overflow: hidden;
}

.desktop-rail {
  display: flex;
  min-height: 0;
  flex-direction: column;
  justify-content: space-between;
  padding: 18px 12px 14px;
  background: var(--oc-page-elevated, #151c22);
  border-right: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
}

.rail-brand {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 6px 14px;
}

.oc-rail-logo {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.18));
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.12));
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.rail-profile {
  padding: 9px 10px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  border-radius: 10px;
  background: var(--oc-card, #1a2229);
}

.oc-rail-avatar {
  width: 30px;
  height: 30px;
  border-radius: 999px;
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.2));
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.12));
  color: var(--oc-text, #d5dbff);
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.oc-rail-avatar.is-lg {
  width: 38px;
  height: 38px;
  font-size: 14px;
}

.rail-code-btn {
  display: inline-flex;
  align-items: center;
  cursor: pointer;
}

.oc-nav-row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 36px;
  padding: 0 10px;
  border-radius: 9px;
  color: var(--oc-text-secondary, #8a91a6);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}

.oc-nav-row:hover:not(.is-active) {
  color: var(--oc-text, #d5dbff);
  background: var(--oc-ghost, rgba(255, 255, 255, 0.06));
}

.oc-nav-row.is-active {
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.22));
  color: var(--oc-text, #d5dbff);
  font-weight: 600;
}

.oc-pill-live {
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 10px;
  font-weight: 600;
  background: rgba(34, 197, 94, 0.18);
  color: #4ade80;
}

.oc-pill-badge {
  min-width: 18px;
  height: 18px;
  padding: 0 6px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--oc-brand, #2b4bff);
  color: #ffffff;
}

.rail-network {
  padding: 12px 6px 2px;
  border-top: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
}

.rail-network-row {
  min-height: 34px;
  padding: 6px 9px;
  border-radius: 9px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.08));
  background: var(--oc-card, #1a2229);
}

.oc-icon-btn-sm {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--oc-text-secondary);
}

.oc-icon-btn-sm:hover {
  background: var(--oc-ghost-hover, rgba(255, 255, 255, 0.1));
  color: var(--oc-text);
}

.desktop-main {
  display: grid;
  min-width: 0;
  min-height: 0;
  grid-template-rows: auto minmax(0, 1fr);
  gap: 14px;
  padding: 18px 24px;
  overflow: hidden;
}

.join-panel,
.host-server-card,
.member-join-card,
.oc-mp-panel {
  min-width: 0;
  padding: 16px 18px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  border-radius: 14px;
  background: var(--oc-page-elevated, #151c22);
}

.host-server-card,
.member-join-card {
  border-color: rgba(43, 75, 255, 0.35);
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
  grid-template-columns: minmax(200px, 1fr) auto auto;
  gap: 8px;
  margin-top: 12px;
}

.join-controls--creating {
  grid-template-columns: minmax(170px, 1fr) minmax(190px, 1fr) auto auto;
}

.oc-field {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 11px;
  border-radius: 9px;
  background: var(--oc-card, #1a2229);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  transition: border-color 140ms ease;
}

.oc-field:focus-within {
  border-color: var(--oc-brand, #2b4bff);
}

.oc-field-input {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  color: var(--oc-text, #d5dbff);
}

.oc-field-input::placeholder {
  color: var(--oc-text-secondary, #8a91a6);
}

.oc-select-compact {
  height: 32px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  background: var(--oc-card, #1a2229);
  color: var(--oc-text, #d5dbff);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.oc-select-compact option {
  background: var(--oc-page-elevated, #151c22);
  color: var(--oc-text, #d5dbff);
}

.oc-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 600;
  background: var(--oc-ghost, rgba(255, 255, 255, 0.08));
  color: var(--oc-text-secondary, #8a91a6);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
}

.oc-status-pill.is-xs {
  height: 21px;
  padding: 0 8px;
  font-size: 10.5px;
}

.oc-status-pill.is-brand {
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.2));
  border-color: rgba(43, 75, 255, 0.4);
  color: var(--oc-text, #d5dbff);
}

.oc-status-pill.is-success {
  background: rgba(34, 197, 94, 0.16);
  border-color: rgba(34, 197, 94, 0.35);
  color: #4ade80;
}

.oc-status-pill.is-warn {
  background: rgba(245, 158, 11, 0.16);
  border-color: rgba(245, 158, 11, 0.35);
  color: #fbbf24;
}

.oc-status-pill.is-danger {
  background: rgba(239, 68, 68, 0.16);
  border-color: rgba(239, 68, 68, 0.35);
  color: #f87171;
}

.oc-addr-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 10px;
  border-radius: 8px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.12));
  background: var(--oc-card, #1a2229);
  color: var(--oc-text, #d5dbff);
  font-size: 11.5px;
  font-family: 'JetBrains Mono', monospace;
  font-weight: 500;
}

.oc-addr-chip.is-success {
  border-color: rgba(34, 197, 94, 0.4);
  color: #4ade80;
}

.oc-addr-chip.is-brand {
  border-color: rgba(43, 75, 255, 0.45);
}

.oc-banner {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 9px 12px;
  border-radius: 10px;
  border: 1px solid var(--oc-border);
  background: var(--oc-card, #1a2229);
}

.oc-banner.is-warn {
  border-color: rgba(245, 158, 11, 0.4);
  background: rgba(245, 158, 11, 0.12);
}

.oc-banner.is-danger {
  border-color: rgba(239, 68, 68, 0.4);
  background: rgba(239, 68, 68, 0.12);
}

.oc-banner.is-brand {
  border-color: rgba(43, 75, 255, 0.4);
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.16));
}

.oc-btn-success {
  border-radius: 10px;
  background: #16a34a;
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: #ffffff;
  transition: filter 140ms ease;
}

.oc-btn-success:hover:not(:disabled) {
  filter: brightness(1.1);
}

.oc-btn-success:disabled {
  opacity: 0.5;
  cursor: default;
}

.oc-btn-danger {
  border-radius: 9px;
  background: rgba(239, 68, 68, 0.18);
  border: 1px solid rgba(239, 68, 68, 0.38);
  color: #fca5a5;
  transition: background-color 140ms ease;
}

.oc-btn-danger:hover:not(:disabled) {
  background: rgba(239, 68, 68, 0.28);
}

.oc-btn-danger:disabled {
  opacity: 0.45;
  cursor: default;
}

.oc-segmented {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: var(--oc-card, #1a2229);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
}

.oc-seg-btn {
  height: 28px;
  padding: 0 12px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 500;
  color: var(--oc-text-secondary);
  cursor: pointer;
}

.oc-seg-btn.is-active {
  background: var(--oc-brand, #2b4bff);
  color: #ffffff;
  font-weight: 600;
}

.invites-grid {
  display: grid;
  gap: 10px;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
}

.invite-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  border-radius: 11px;
  background: var(--oc-card, #1a2229);
}

.content-panel {
  min-width: 0;
  min-height: 0;
  padding: 2px 4px 18px;
  overflow-y: auto;
}

.content-panel::-webkit-scrollbar,
.oc-scroll::-webkit-scrollbar {
  width: 6px;
}

.content-panel::-webkit-scrollbar-thumb,
.oc-scroll::-webkit-scrollbar-thumb {
  background: var(--oc-border, rgba(255, 255, 255, 0.14));
  border-radius: 999px;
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
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  border-radius: 14px;
  background: var(--oc-page-elevated, #151c22);
}

.oc-guide-icon {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.18));
  border: 1px solid var(--oc-border);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.oc-guide-icon.is-success {
  background: rgba(34, 197, 94, 0.16);
}

.connection-list,
.addon-list {
  display: grid;
  gap: 8px;
  margin-top: 12px;
}

.addon-list {
  margin-top: 0;
}

.connection-row {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 12px;
  padding: 11px 14px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.08));
  border-radius: 12px;
  background: var(--oc-card, #1a2229);
  transition: border-color 140ms ease;
}

.connection-row:hover {
  border-color: var(--oc-border-hover, rgba(255, 255, 255, 0.2));
}

.connection-row--offline {
  opacity: 0.72;
}

.oc-list-icon {
  width: 36px;
  height: 36px;
  border-radius: 9px;
  background: var(--oc-page-elevated, #151c22);
  border: 1px solid var(--oc-border);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
}

.presence-dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  flex-shrink: 0;
}

.presence-dot--online {
  background-color: #22c55e;
}

.presence-dot--offline {
  background-color: rgba(148, 163, 184, 0.6);
}

.oc-mp-empty {
  min-height: 160px;
  border-radius: 14px;
  border: 1px dashed var(--oc-border);
  background: var(--oc-page-elevated);
  display: flex;
  align-items: center;
  justify-content: center;
}

.settings-list {
  margin-top: 12px;
}

.oc-mp-dialog {
  border-radius: 16px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.12));
  background: var(--oc-page-elevated, #151c22);
  color: var(--oc-text, #d5dbff);
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.55);
}

.oc-nav-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: 8px;
  font-size: 12px;
  font-weight: 500;
  color: var(--oc-text-secondary);
  cursor: pointer;
}

.oc-nav-pill:hover:not(.is-active) {
  color: var(--oc-text);
  background: var(--oc-ghost);
}

.oc-nav-pill.is-active {
  background: var(--oc-brand-soft);
  color: var(--oc-text);
  font-weight: 600;
}

.server-drawer-body {
  min-height: 400px;
  max-height: 70vh;
  overflow-y: auto;
}

.server-console-box {
  height: 310px;
  overflow-y: auto;
  padding: 12px;
  border-radius: 10px;
  border: 1px solid var(--oc-border);
  background: #0b0f14;
  color: #e2e8f0;
  font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
  user-select: text;
}

.ram-box {
  padding: 14px;
  border-radius: 12px;
  border: 1px solid var(--oc-border);
  background: var(--oc-card, #1a2229);
}

.software-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
  gap: 10px;
}

.software-card {
  padding: 12px;
  text-align: left;
  border-radius: 10px;
  border: 1px solid var(--oc-border);
  background: var(--oc-card, #1a2229);
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.software-card:hover {
  border-color: var(--oc-border-hover);
}

.software-card--active {
  border-color: var(--oc-brand, #2b4bff);
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.18));
}

@media (max-width: 920px) {
  .multiplayer-desktop {
    --workspace-side-panel-width: 210px;
  }

  .desktop-main {
    gap: 10px;
    padding: 12px;
  }

  .join-panel {
    padding: 12px 14px;
  }

  .join-controls--creating {
    grid-template-columns: 1fr;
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
}
</style>
