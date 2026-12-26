<template>
  <div
    data-testid="oneclient-wardrobe"
    class="oc-wardrobe flex h-full w-full flex-col px-8 pb-6 pt-3 select-none overflow-hidden"
  >
    <!-- Top Bar: Title + Status + Search + Primary CTA (mirrors OneClient Wardrobe) -->
    <div class="flex flex-wrap items-center justify-between gap-3 shrink-0">
      <div class="flex items-center gap-3 min-w-0">
        <h1 class="text-2xl font-semibold text-[var(--oc-text)] tracking-tight">
          Wardrobe
        </h1>
        <span
          v-if="statusMessage"
          class="text-xs font-medium px-2.5 py-1 rounded-md bg-[var(--oc-component)] border border-[var(--oc-border)] text-[var(--oc-text-secondary)] truncate max-w-[340px]"
        >
          {{ statusMessage }}
        </span>
      </div>

      <div class="flex items-center gap-2">
        <div class="oc-wardrobe-search flex items-center gap-2 px-3 h-[34px] w-[260px] rounded-lg">
          <v-icon size="16" class="text-[var(--oc-text-secondary)]">search</v-icon>
          <input
            v-model="searchQuery"
            data-testid="wardrobe-search"
            type="text"
            :placeholder="searchPlaceholder"
            class="flex-1 min-w-0 bg-transparent text-[13px] text-[var(--oc-text)] outline-none placeholder:text-[var(--oc-text-secondary)]"
          >
          <button
            v-if="searchQuery"
            type="button"
            class="oc-icon-clear text-[var(--oc-text-secondary)] hover:text-[var(--oc-text)]"
            aria-label="Clear search"
            @click="searchQuery = ''"
          >
            <v-icon size="14">close</v-icon>
          </button>
        </div>

        <button
          v-if="activeSection === 'skins' && canUploadSkin"
          type="button"
          data-testid="wardrobe-add-skin"
          class="oc-btn-primary h-[34px] px-3.5 text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
          @click="openAddSkin"
        >
          <v-icon size="16">add</v-icon>
          <span>{{ t('userSkin.newSkin') }}</span>
        </button>

        <button
          v-else-if="activeSection === 'capes'"
          type="button"
          data-testid="wardrobe-add-cape"
          class="oc-btn-primary h-[34px] px-3.5 text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
          @click="triggerCapeUpload"
        >
          <v-icon size="16">add</v-icon>
          <span>{{ t('userCape.newCape') }}</span>
        </button>

        <button
          v-else-if="activeSection === 'friends' && isMicrosoftUser"
          type="button"
          class="oc-btn-primary h-[34px] px-3.5 text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
          :disabled="preferences?.friendsEnabled === false"
          @click="showFriendsDialog()"
        >
          <v-icon size="16">person_add</v-icon>
          <span>{{ t('minecraftFriends.add') }}</span>
        </button>

        <button
          v-else-if="activeSection === 'instances'"
          type="button"
          class="oc-btn-primary h-[34px] px-3.5 text-[13px] inline-flex items-center gap-1.5 cursor-pointer"
          @click="openAddInstanceDialog()"
        >
          <v-icon size="16">add</v-icon>
          <span>{{ t('instances.add') }}</span>
        </button>
      </div>
    </div>

    <input
      ref="capeFileInput"
      type="file"
      accept="image/png,image/gif,.png,.gif"
      class="hidden"
      @change="onCapeFileSelected"
    >

    <!-- Main 2-Column Split (Left Catalog + Right 3D Preview Column) -->
    <div class="flex flex-1 min-h-0 gap-4 pt-3.5 overflow-hidden">
      <!-- Left Column -->
      <div class="flex flex-1 min-w-0 flex-col gap-3 overflow-hidden">
        <!-- Section Chips + Utility Controls -->
        <div class="flex items-center justify-between gap-2 shrink-0">
          <div class="flex items-center gap-2 overflow-x-auto pb-0.5">
            <button
              v-for="tab in sectionTabs"
              :key="tab.id"
              type="button"
              :data-testid="`wardrobe-section-${tab.id}`"
              class="oc-section-chip"
              :class="{ 'is-active': activeSection === tab.id }"
              @click="selectSection(tab.id)"
            >
              <v-icon size="15">{{ tab.icon }}</v-icon>
              <span>{{ tab.label }}</span>
              <span
                v-if="tab.count > 0"
                class="oc-section-count"
                :class="{ 'is-active': activeSection === tab.id }"
              >
                {{ tab.count }}
              </span>
            </button>
          </div>

          <div class="flex items-center gap-1.5 shrink-0">
            <span
              v-if="activeSection === 'capes' && capeSyncChipLabel"
              class="text-[11px] font-medium px-2.5 py-1 rounded-md border border-[var(--oc-border)] bg-[var(--oc-page-elevated)] text-[var(--oc-text-secondary)]"
            >
              {{ capeSyncChipLabel }}
            </span>
            <button
              type="button"
              class="oc-btn-secondary h-[33px] w-[33px] inline-flex items-center justify-center cursor-pointer"
              :title="t('shared.refresh')"
              :aria-label="t('shared.refresh')"
              @click="refreshActiveSection"
            >
              <v-icon size="16" :class="{ 'animate-spin': refreshingSection }">refresh</v-icon>
            </button>
          </div>
        </div>

        <!-- Secondary Anchor / Filter Row (mirrors OneClient AnchorRow) -->
        <div
          v-if="activeSection === 'skins'"
          class="flex items-center justify-between gap-2 h-[33px] shrink-0"
        >
          <div class="flex items-center gap-1.5">
            <button
              v-for="pill in modelFilterTabs"
              :key="pill.id"
              type="button"
              class="oc-anchor-chip"
              :class="{ 'is-active': modelFilter === pill.id }"
              @click="modelFilter = pill.id"
            >
              {{ pill.label }}
            </button>
          </div>
          <span class="text-xs text-[var(--oc-text-secondary)]">
            {{ filteredSkins.length }} {{ t('userSkin.savedCount') }}
          </span>
        </div>

        <div
          v-else-if="activeSection === 'capes'"
          class="flex items-center justify-between gap-2 h-[33px] shrink-0"
        >
          <div class="flex items-center gap-1.5">
            <button
              v-for="pill in capeFilterTabs"
              :key="pill.id"
              type="button"
              class="oc-anchor-chip"
              :class="{ 'is-active': capeFilter === pill.id }"
              @click="capeFilter = pill.id"
            >
              {{ pill.label }}
            </button>
          </div>
          <span class="text-xs text-[var(--oc-text-secondary)]">
            {{ uploadedCapes.length }} custom · {{ accountCapes.length }} account
          </span>
        </div>

        <!-- Scrollable Content Grid -->
        <div
          class="flex-1 min-h-0 overflow-y-auto visible-scroll pr-1.5 pb-3"
          @drop.prevent="onGridDrop"
          @dragover.prevent
        >
          <!-- Error Notice -->
          <v-alert
            v-if="wardrobeError"
            type="error"
            variant="tonal"
            density="compact"
            closable
            class="mb-3 rounded-xl"
            @click:close="wardrobeError = ''"
          >
            {{ wardrobeError }}
          </v-alert>

          <!-- SKINS SECTION -->
          <template v-if="activeSection === 'skins'">
            <div v-if="!canUploadSkin" class="oc-notice-box">
              {{ t('userSkin.librarySubtitle') }}
            </div>

            <template v-else>
              <div
                v-if="filteredSkins.length > 0"
                class="oc-wardrobe-grid"
              >
                <div
                  v-for="item in filteredSkins"
                  :key="item.id"
                  :data-testid="`wardrobe-skin-card-${item.id}`"
                  role="button"
                  tabindex="0"
                  class="oc-wcard group"
                  :class="{
                    'is-equipped': isSkinEquipped(item),
                    'is-selected': selectedSkin?.id === item.id && previewFocus === 'skin',
                  }"
                  @click="selectSkinItem(item)"
                  @keydown.enter.prevent="selectSkinItem(item)"
                >
                  <div v-if="isSkinEquipped(item)" class="oc-wcard__badge is-accent">
                    {{ t('userSkin.equipped') }}
                  </div>

                  <div class="oc-wcard__stage-wrap">
                    <div class="oc-wcard__stage">
                      <PlayerSkin2D
                        :src="item.url"
                        :slim="item.slim"
                        :width="56"
                        :height="112"
                        class="transition-transform duration-200 group-hover:scale-105"
                      />
                    </div>
                  </div>

                  <div class="oc-wcard__meta">
                    <div class="flex items-center justify-between gap-1.5">
                      <span class="oc-wcard__title" :title="item.name">
                        {{ item.name }}
                      </span>
                      <div class="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          class="oc-wcard__mini-btn"
                          :title="t('userSkin.edit')"
                          @click.stop="openEditSkin(item)"
                        >
                          <v-icon size="13">edit</v-icon>
                        </button>
                        <button
                          type="button"
                          class="oc-wcard__mini-btn is-danger"
                          :title="t('shared.delete')"
                          @click.stop="onDeleteSkin(item)"
                        >
                          <v-icon size="13">delete</v-icon>
                        </button>
                      </div>
                    </div>
                    <div class="oc-wcard__detail">
                      {{ item.slim ? t('userSkin.slim') : t('userSkin.classic') }}
                    </div>
                  </div>

                  <div class="oc-wcard__divider" :class="{ 'is-equipped': isSkinEquipped(item) }" />

                  <button
                    type="button"
                    class="oc-wcard__strip"
                    :class="{ 'is-equipped': isSkinEquipped(item) }"
                    :disabled="isUploadingSkin || isSkinEquipped(item)"
                    @click.stop="equipSkinItem(item)"
                  >
                    <v-icon size="15">{{ isSkinEquipped(item) ? 'check' : 'add' }}</v-icon>
                    <span>{{ isSkinEquipped(item) ? 'Wearing' : 'Wear' }}</span>
                  </button>
                </div>
              </div>

              <div v-else class="oc-notice-box flex-col gap-2 py-8">
                <v-icon size="32" class="text-[var(--oc-text-secondary)]">accessibility</v-icon>
                <div class="text-sm font-medium text-[var(--oc-text)]">
                  {{ t('userSkin.noSkinsFound') }}
                </div>
                <div class="text-xs text-[var(--oc-text-secondary)]">
                  {{ t('userSkin.tryAddingOne') }}
                </div>
                <button
                  type="button"
                  class="oc-btn-secondary h-8 px-3.5 text-xs mt-1 inline-flex items-center gap-1.5 cursor-pointer"
                  @click="openAddSkin"
                >
                  <v-icon size="14">add</v-icon>
                  <span>{{ t('userSkin.newSkin') }}</span>
                </button>
              </div>

              <!-- Shared Community Skins (mirrors OneClient's Store section divider) -->
              <template v-if="filteredSharedSkins.length > 0">
                <div class="oc-section-divider mt-5 mb-3">
                  <span>SHARED COMMUNITY SKINS</span>
                </div>
                <div class="oc-wardrobe-grid">
                  <div
                    v-for="skin in filteredSharedSkins"
                    :key="skin.id"
                    :data-testid="`shared-skin-${skin.id}`"
                    role="button"
                    tabindex="0"
                    class="oc-wcard group"
                    @click="previewSharedSkin(skin)"
                  >
                    <div class="oc-wcard__badge is-new">SHARED</div>
                    <div class="oc-wcard__stage-wrap">
                      <div class="oc-wcard__stage">
                        <PlayerSkin2D
                          :src="skin.url"
                          :slim="skin.slim"
                          :width="56"
                          :height="112"
                          class="transition-transform duration-200 group-hover:scale-105"
                        />
                      </div>
                    </div>
                    <div class="oc-wcard__meta">
                      <div class="oc-wcard__title" :title="skin.name">{{ skin.name }}</div>
                      <div class="oc-wcard__detail">by {{ skin.uploadedBy || 'Player' }}</div>
                    </div>
                    <div class="oc-wcard__divider" />
                    <button
                      type="button"
                      class="oc-wcard__strip"
                      :disabled="isUploadingSkin"
                      @click.stop="onUseSharedSkin(skin)"
                    >
                      <v-icon size="15">add</v-icon>
                      <span>Wear</span>
                    </button>
                  </div>
                </div>
              </template>
            </template>
          </template>

          <!-- CAPES SECTION (mirrors OneClient cape_groups: Custom Capes + Minecraft Capes) -->
          <template v-else-if="activeSection === 'capes'">
            <div
              data-testid="custom-cape-dropzone"
              class="oc-drop-banner mb-4 flex items-center justify-between gap-4 rounded-xl px-4 py-3 cursor-pointer"
              @click="triggerCapeUpload"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div class="h-9 w-9 rounded-lg bg-[var(--oc-brand-soft)] border border-[var(--oc-brand)] flex items-center justify-center shrink-0">
                  <v-icon size="18" color="primary">upload_file</v-icon>
                </div>
                <div class="min-w-0">
                  <div class="text-[13px] font-semibold text-[var(--oc-text)] truncate">
                    {{ t('userCape.uploadTitle') }}
                  </div>
                  <div class="text-[11px] text-[var(--oc-text-secondary)] truncate">
                    {{ t('userCape.noCustomCapesHint') }}
                  </div>
                </div>
              </div>
              <button
                type="button"
                class="oc-btn-secondary h-8 px-3 text-xs shrink-0 inline-flex items-center gap-1 cursor-pointer"
                @click.stop="triggerCapeUpload"
              >
                <v-icon size="14">add</v-icon>
                <span>{{ t('userCape.newCape') }}</span>
              </button>
            </div>

            <template v-if="capeFilter === 'all' || capeFilter === 'custom'">
              <div class="mb-2">
                <div class="text-[13px] font-semibold text-[var(--oc-text)]">
                  {{ t('userCape.uploadedCapes') }}
                </div>
                <div class="text-[11px] text-[var(--oc-text-secondary)]">
                  Synced across Frost Launcher sessions (PNG & animated GIF).
                </div>
              </div>

              <div class="oc-wardrobe-grid mb-5">
                <!-- No Cape Card -->
                <div
                  data-testid="wardrobe-no-cape"
                  role="button"
                  tabindex="0"
                  class="oc-wcard"
                  :class="{ 'is-equipped': !currentCape }"
                  @click="selectAccountCape(undefined)"
                >
                  <div class="oc-wcard__stage-wrap">
                    <div class="oc-wcard__stage">
                      <v-icon size="34" class="text-[var(--oc-text-secondary)] opacity-60">block</v-icon>
                    </div>
                  </div>
                  <div class="oc-wcard__meta">
                    <div class="oc-wcard__title">{{ t('userCape.noCape') }}</div>
                    <div class="oc-wcard__detail">Clear active cape</div>
                  </div>
                  <div class="oc-wcard__divider" :class="{ 'is-equipped': !currentCape }" />
                  <button
                    type="button"
                    class="oc-wcard__strip"
                    :class="{ 'is-equipped': !currentCape }"
                    @click.stop="selectAccountCape(undefined)"
                  >
                    <v-icon size="15">{{ !currentCape ? 'check' : 'add' }}</v-icon>
                    <span>{{ !currentCape ? 'Equipped' : 'Equip' }}</span>
                  </button>
                </div>

                <!-- Custom Uploaded Capes -->
                <div
                  v-for="item in filteredCustomCapes"
                  :key="item.id"
                  :data-testid="`cape-item-${item.id}`"
                  role="button"
                  tabindex="0"
                  class="oc-wcard group"
                  :class="{
                    'is-equipped': wardrobe.equippedCapeId === item.id,
                    'is-selected': previewCapeUrl === item.url && previewFocus === 'cape',
                  }"
                  @click="previewCapeItem(item.url, item.name, 'Custom Cape')"
                >
                  <div
                    v-if="item.animated || isAnimatedCapeUrl(item.url)"
                    class="oc-wcard__badge is-new"
                  >
                    ANIMATED
                  </div>
                  <div class="oc-wcard__stage-wrap">
                    <div class="oc-wcard__stage">
                      <PlayerCape :src="item.url" class="scale-90" />
                    </div>
                  </div>
                  <div class="oc-wcard__meta">
                    <div class="flex items-center justify-between gap-1.5">
                      <span class="oc-wcard__title" :title="item.name">{{ item.name }}</span>
                      <button
                        type="button"
                        class="oc-wcard__mini-btn is-danger opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
                        :title="t('shared.delete')"
                        @click.stop="onDeleteCustomCape(item.id)"
                      >
                        <v-icon size="13">delete</v-icon>
                      </button>
                    </div>
                    <div class="oc-wcard__detail">
                      {{ item.animated || isAnimatedCapeUrl(item.url) ? 'Animated GIF Cape' : 'Custom Cape' }}
                    </div>
                  </div>
                  <div class="oc-wcard__divider" :class="{ 'is-equipped': wardrobe.equippedCapeId === item.id }" />
                  <button
                    type="button"
                    class="oc-wcard__strip"
                    :class="{ 'is-equipped': wardrobe.equippedCapeId === item.id }"
                    @click.stop="onToggleCustomCape(item.id)"
                  >
                    <v-icon size="15">{{ wardrobe.equippedCapeId === item.id ? 'check' : 'add' }}</v-icon>
                    <span>{{ wardrobe.equippedCapeId === item.id ? 'Equipped' : 'Equip' }}</span>
                  </button>
                </div>
              </div>
            </template>

            <template v-if="capeFilter === 'all' || capeFilter === 'account'">
              <div class="mb-2">
                <div class="text-[13px] font-semibold text-[var(--oc-text)]">
                  {{ t('userCape.accountCapes') }}
                </div>
                <div class="text-[11px] text-[var(--oc-text-secondary)]">
                  Everyone sees this cape in vanilla and modded Minecraft.
                </div>
              </div>

              <div v-if="filteredAccountCapes.length === 0" class="oc-notice-box">
                {{ t('userCape.noAccountCapes') }}
              </div>
              <div v-else class="oc-wardrobe-grid">
                <div
                  v-for="c in filteredAccountCapes"
                  :key="c.id"
                  :data-testid="`account-cape-${c.id}`"
                  role="button"
                  tabindex="0"
                  class="oc-wcard"
                  :class="{
                    'is-equipped': !frostCapeUrl && skinModel.cape.value === c.url,
                    'is-selected': previewCapeUrl === c.url && previewFocus === 'cape',
                  }"
                  @click="previewCapeItem(c.url, c.alias || c.id, 'Minecraft Cape')"
                >
                  <div class="oc-wcard__stage-wrap">
                    <div class="oc-wcard__stage">
                      <PlayerCape :src="c.url" class="scale-90" />
                    </div>
                  </div>
                  <div class="oc-wcard__meta">
                    <div class="oc-wcard__title">{{ c.alias || c.id }}</div>
                    <div class="oc-wcard__detail">Minecraft Cape</div>
                  </div>
                  <div class="oc-wcard__divider" :class="{ 'is-equipped': !frostCapeUrl && skinModel.cape.value === c.url }" />
                  <button
                    type="button"
                    class="oc-wcard__strip"
                    :class="{ 'is-equipped': !frostCapeUrl && skinModel.cape.value === c.url }"
                    @click.stop="selectAccountCape(c.url)"
                  >
                    <v-icon size="15">{{ !frostCapeUrl && skinModel.cape.value === c.url ? 'check' : 'add' }}</v-icon>
                    <span>{{ !frostCapeUrl && skinModel.cape.value === c.url ? 'Equipped' : 'Equip' }}</span>
                  </button>
                </div>
              </div>
            </template>
          </template>

          <!-- FRIENDS SECTION -->
          <template v-else-if="activeSection === 'friends'">
            <div v-if="!isMicrosoftUser" class="oc-notice-box flex-col gap-2 py-8">
              <v-icon size="30" class="text-[var(--oc-text-secondary)]">lock</v-icon>
              <div class="text-xs text-[var(--oc-text-secondary)]">
                {{ t('minecraftFriends.requiresMicrosoft') }}
              </div>
            </div>
            <div v-else class="flex flex-col gap-3">
              <div class="flex items-center justify-between gap-3 rounded-xl border border-[var(--oc-border)] bg-[var(--oc-page-elevated)] px-4 py-2.5">
                <div class="flex items-center gap-2 text-xs text-[var(--oc-text)]">
                  <v-icon size="16" class="text-[var(--oc-text-secondary)]">visibility</v-icon>
                  <span>{{ t('minecraftFriends.privacy.friendsEnabled') }}</span>
                </div>
                <v-switch
                  :model-value="preferences?.friendsEnabled ?? true"
                  color="primary"
                  density="compact"
                  hide-details
                  :loading="preferencesLoading"
                  :disabled="preferencesLoading"
                  @update:model-value="setPreferences({ friendsEnabled: $event as boolean })"
                />
              </div>

              <button
                v-if="incomingCount > 0"
                type="button"
                class="flex items-center justify-between gap-2 rounded-xl border border-[var(--oc-brand)] bg-[var(--oc-brand-soft)] px-4 py-2.5 text-xs font-medium text-[var(--oc-text)] cursor-pointer"
                @click="showFriendsDialog()"
              >
                <span class="flex items-center gap-2">
                  <v-icon size="16" color="primary">mail</v-icon>
                  {{ t('minecraftFriends.incomingHint', { count: incomingCount }) }}
                </span>
                <v-icon size="16">chevron_right</v-icon>
              </button>

              <div v-if="friendsLoading && !friendsData" class="oc-notice-box">
                <v-progress-circular indeterminate size="22" width="2" color="primary" />
              </div>
              <div v-else-if="filteredFriends.length === 0" class="oc-notice-box flex-col gap-1 py-8">
                <div class="text-sm font-medium text-[var(--oc-text)]">{{ t('minecraftFriends.heroEmptyTitle') }}</div>
                <div class="text-xs text-[var(--oc-text-secondary)]">{{ t('minecraftFriends.heroEmptyHint') }}</div>
              </div>
              <div v-else class="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div
                  v-for="f in filteredFriends"
                  :key="f.profileId"
                  class="rounded-xl border border-[var(--oc-border)] bg-[var(--oc-page-elevated)] px-2 py-1"
                >
                  <MinecraftFriendRow :friend="f">
                    <button
                      type="button"
                      class="oc-wcard__mini-btn is-danger"
                      :title="t('shared.remove')"
                      :disabled="removingFriend === f.profileId"
                      @click.stop="onRemoveFriend(f)"
                    >
                      <v-icon size="15">person_remove</v-icon>
                    </button>
                  </MinecraftFriendRow>
                </div>
              </div>
            </div>
          </template>

          <!-- INSTANCES SECTION -->
          <template v-else-if="activeSection === 'instances'">
            <div v-if="filteredInstances.length === 0" class="oc-notice-box flex-col gap-2 py-8">
              <div class="text-sm text-[var(--oc-text-secondary)]">{{ t('instances.addDescription') }}</div>
              <button
                type="button"
                class="oc-btn-primary h-8 px-4 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                @click="openAddInstanceDialog()"
              >
                <v-icon size="15">add</v-icon>
                <span>{{ t('instances.add') }}</span>
              </button>
            </div>
            <div v-else class="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-3">
              <div
                v-for="inst in filteredInstances"
                :key="inst.path"
                v-context-menu="() => getInstanceContextMenu(inst)"
                role="button"
                tabindex="0"
                class="oc-inst-card group relative h-[142px] rounded-xl overflow-hidden cursor-pointer flex flex-col justify-between p-4"
                :class="{ 'is-active': inst.path === selectedInstancePath }"
                @click="selectInstance(inst.path)"
                @dblclick="launchInstance(inst.path)"
              >
                <img
                  :src="getCardBackgroundUrl(inst)"
                  :alt="inst.name"
                  loading="lazy"
                  decoding="async"
                  class="absolute inset-0 h-full w-full object-cover opacity-40 transition-all duration-300 group-hover:opacity-60 group-hover:scale-105"
                >
                <div class="oc-inst-scrim absolute inset-0 pointer-events-none" />
                <div class="relative z-1 flex items-start justify-between gap-2">
                  <div class="h-10 w-10 rounded-lg bg-black/50 border border-white/15 flex items-center justify-center overflow-hidden">
                    <img :src="getInstanceIcon(inst, undefined)" :alt="inst.name" class="h-7 w-7 object-contain">
                  </div>
                  <button
                    type="button"
                    class="oc-btn-primary h-7 w-7 !rounded-lg inline-flex items-center justify-center opacity-85 hover:opacity-100 cursor-pointer"
                    :title="t('launch.launch')"
                    @click.stop="launchInstance(inst.path)"
                  >
                    <v-icon size="15">{{ isHorizonLocked(inst) ? 'lock' : 'play_arrow' }}</v-icon>
                  </button>
                </div>
                <div class="relative z-1 min-w-0">
                  <div class="text-sm font-semibold text-white truncate drop-shadow">{{ inst.name }}</div>
                  <div class="text-[11px] text-white/75 truncate">{{ formatInstanceSubtitle(inst) }}</div>
                </div>
              </div>
            </div>
          </template>
        </div>
      </div>

      <!-- Right Column: Account Bar + 3D Look Preview / Add Skin Panel (mirrors OneClient RightColumn) -->
      <aside class="w-[320px] xl:w-[344px] shrink-0 flex flex-col gap-3 min-h-0">
        <!-- Account Switcher Bar -->
        <UserAccountSwitcher class="profile-header shrink-0" show-inline-delete />

        <!-- Add / Edit Skin Panel OR 3D Preview Box -->
        <div class="oc-preview-box flex-1 min-h-0 rounded-xl flex flex-col overflow-hidden relative">
          <template v-if="isEditorOpen">
            <div class="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2 border-b border-[var(--oc-border)] shrink-0">
              <div class="min-w-0">
                <div class="text-sm font-semibold text-[var(--oc-text)] truncate">
                  {{ editingSkin ? t('userSkin.editSkin') : t('userSkin.addNewSkin') }}
                </div>
                <div class="text-[11px] text-[var(--oc-text-secondary)] truncate">
                  {{ t('userSkin.librarySubtitle') }}
                </div>
              </div>
              <button
                type="button"
                class="oc-wcard__mini-btn shrink-0"
                aria-label="Close"
                @click="closeEditor"
              >
                <v-icon size="16">close</v-icon>
              </button>
            </div>

            <div class="flex-1 min-h-0 overflow-y-auto visible-scroll p-3.5 flex flex-col gap-3">
              <v-alert
                v-if="editorError"
                type="error"
                variant="tonal"
                density="compact"
                closable
                @click:close="editorError = ''"
              >
                {{ editorError }}
              </v-alert>

              <div class="h-[150px] rounded-lg bg-[var(--oc-page)] border border-[var(--oc-border)] flex items-center justify-center overflow-hidden">
                <SkinView
                  v-if="draftUrl"
                  :paused="shouldPauseRender"
                  :height="146"
                  :width="180"
                  :skin="draftUrl"
                  :slim="draftSlim"
                  :cape="currentCape"
                  :name="''"
                  animation="idle"
                  @model="onEditorModelDetected"
                  @error="editorError = t('userSkin.invalidImage')"
                />
                <div v-else class="flex flex-col items-center gap-1.5 text-[var(--oc-text-secondary)] text-xs">
                  <v-icon size="28">person</v-icon>
                  <span>{{ t('userSkin.previewPlaceholder') }}</span>
                </div>
              </div>

              <input
                v-model="draftName"
                type="text"
                :placeholder="t('userSkin.skinNamePlaceholder')"
                class="oc-field h-9 px-3 rounded-lg text-[13px]"
              >

              <div class="oc-segmented w-full grid grid-cols-2">
                <button
                  type="button"
                  :class="{ 'is-active': !draftSlim }"
                  @click="draftSlim = false"
                >
                  {{ t('userSkin.classic') }}
                </button>
                <button
                  type="button"
                  :class="{ 'is-active': draftSlim }"
                  @click="draftSlim = true"
                >
                  {{ t('userSkin.slim') }}
                </button>
              </div>

              <template v-if="!editingSkin">
                <div class="oc-segmented w-full grid grid-cols-2">
                  <button
                    type="button"
                    :class="{ 'is-active': importTab === 'file' }"
                    @click="importTab = 'file'"
                  >
                    {{ t('userSkin.localFile') }}
                  </button>
                  <button
                    type="button"
                    :class="{ 'is-active': importTab === 'url' }"
                    @click="importTab = 'url'"
                  >
                    {{ t('userSkin.urlOrPlayer') }}
                  </button>
                </div>

                <div
                  v-if="importTab === 'file'"
                  class="rounded-lg border border-dashed border-[var(--oc-border-hover)] bg-[var(--oc-page)] p-4 text-center cursor-pointer hover:border-[var(--oc-brand)] transition-colors"
                  @click="pickSkinFile"
                  @drop.prevent="onDropSkinFile"
                  @dragover.prevent
                >
                  <v-icon size="24" color="primary" class="mb-1">upload_file</v-icon>
                  <div class="text-xs font-medium text-[var(--oc-text)]">{{ t('userSkin.dropFileHere') }}</div>
                  <div class="text-[10px] text-[var(--oc-text-secondary)] mt-0.5">{{ t('userSkin.supportedFormats') }}</div>
                </div>

                <div v-else class="flex flex-col gap-2">
                  <select
                    v-model="selectedAuthority"
                    class="oc-field h-8 px-2.5 rounded-lg text-xs"
                  >
                    <option v-for="auth in authorityItems" :key="auth.value" :value="auth.value">
                      {{ auth.title }}
                    </option>
                  </select>
                  <div class="flex gap-1.5">
                    <input
                      v-model="urlInput"
                      type="text"
                      :placeholder="t('userSkin.urlOrPlayerPlaceholder')"
                      class="oc-field flex-1 min-w-0 h-8 px-2.5 rounded-lg text-xs"
                      @keydown.enter.prevent="fetchSkinFromUrl"
                    >
                    <button
                      type="button"
                      class="oc-btn-secondary h-8 px-3 text-xs cursor-pointer"
                      :disabled="!urlInput || isFetchingUrl"
                      @click="fetchSkinFromUrl"
                    >
                      {{ isFetchingUrl ? '...' : t('userSkin.fetch') }}
                    </button>
                  </div>
                </div>
              </template>
            </div>

            <div class="p-3 border-t border-[var(--oc-border)] flex items-center justify-end gap-2 shrink-0">
              <button type="button" class="oc-btn-ghost h-8 px-3 text-xs cursor-pointer" @click="closeEditor">
                {{ t('shared.cancel') }}
              </button>
              <button
                type="button"
                class="oc-btn-secondary h-8 px-3 text-xs cursor-pointer"
                :disabled="!canSaveDraft"
                @click="saveDraft(false)"
              >
                {{ editingSkin ? t('shared.save') : t('shared.save') }}
              </button>
              <button
                v-if="!editingSkin"
                type="button"
                class="oc-btn-primary h-8 px-3.5 text-xs cursor-pointer"
                :disabled="!canSaveDraft"
                @click="saveDraft(true)"
              >
                {{ t('userSkin.saveAndEquip') }}
              </button>
            </div>
          </template>

          <!-- Default 3D Preview Panel (mirrors OneClient PreviewPanel) -->
          <template v-else>
            <div class="relative flex-1 min-h-[210px] flex flex-col items-center justify-center overflow-hidden">
              <!-- Top Overlay Heading -->
              <div class="absolute top-0 inset-x-0 z-10 p-3.5 flex items-start justify-between gap-2 pointer-events-none">
                <div class="min-w-0">
                  <div class="text-sm font-semibold text-[var(--oc-text)] truncate">
                    {{ previewHeadingTitle }}
                  </div>
                  <div class="text-xs text-[var(--oc-text-secondary)] truncate">
                    {{ previewHeadingSubtitle }}
                  </div>
                </div>
                <span class="px-2 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wide bg-[var(--oc-component)] border border-[var(--oc-border)] text-[var(--oc-text-secondary)] shrink-0">
                  {{ previewSlim ? t('userSkin.slim') : t('userSkin.classic') }}
                </span>
              </div>

              <!-- 3D Model Canvas -->
              <SkinView
                v-if="previewSkinUrl"
                :paused="shouldPauseRender"
                :width="240"
                :height="248"
                :skin="previewSkinUrl"
                :slim="previewSlim"
                :cape="effectivePreviewCape"
                :name="''"
                :animation="previewMotion"
              />
              <div v-else class="flex flex-col items-center gap-2 text-[var(--oc-text-secondary)]">
                <v-icon size="36">person</v-icon>
                <span class="text-xs">{{ t('userSkin.previewPlaceholder') }}</span>
              </div>

              <!-- Pose Controls (bottom-right) -->
              <div class="absolute bottom-2.5 right-2.5 z-10 flex items-center gap-1 p-0.5 rounded-full bg-[var(--oc-component)] border border-[var(--oc-border)]">
                <button
                  v-for="pose in previewPoses"
                  :key="pose.id"
                  type="button"
                  class="w-7 h-7 rounded-full flex items-center justify-center transition-colors cursor-pointer"
                  :class="previewMotion === pose.id ? 'bg-[var(--oc-brand)] text-white' : 'text-[var(--oc-text-secondary)] hover:text-[var(--oc-text)]'"
                  :title="pose.label"
                  @click="previewMotion = pose.id"
                >
                  <v-icon size="14">{{ pose.icon }}</v-icon>
                </button>
              </div>
            </div>

            <!-- Bottom Footer Control Cards (mirrors OneClient PreviewPanel footer) -->
            <div class="p-3 pt-0 flex flex-col gap-2 shrink-0">
              <div class="rounded-xl bg-[var(--oc-component)] border border-[var(--oc-border)] p-2.5 flex flex-col gap-2">
                <button
                  v-if="canUploadSkin"
                  type="button"
                  class="oc-btn-primary w-full h-9 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  :disabled="!selectedSkin || isUploadingSkin || isSkinEquipped(selectedSkin)"
                  @click="selectedSkin && equipSkinItem(selectedSkin)"
                >
                  <v-icon size="15">{{ selectedSkin && isSkinEquipped(selectedSkin) ? 'check_circle' : 'check' }}</v-icon>
                  <span>{{ selectedSkin && isSkinEquipped(selectedSkin) ? t('userSkin.equipped') : t('userSkin.equipToAccount') }}</span>
                </button>

                <div v-if="canUploadSkin" class="flex items-center gap-2">
                  <button
                    type="button"
                    class="oc-btn-secondary flex-1 h-8 px-2.5 text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                    :disabled="!canSaveCurrentToLibrary"
                    @click="saveCurrentToLibrary"
                  >
                    <v-icon size="14">bookmark_add</v-icon>
                    <span class="truncate">{{ t('userSkin.saveCurrent') }}</span>
                  </button>
                  <button
                    type="button"
                    class="oc-btn-secondary h-8 w-8 inline-flex items-center justify-center cursor-pointer"
                    :title="t('userSkin.saveTitle')"
                    :disabled="!selectedSkin"
                    @click="exportSelectedSkin"
                  >
                    <v-icon size="15">download</v-icon>
                  </button>
                </div>
              </div>

            </div>
          </template>
        </div>
      </aside>
    </div>
  </div>
</template>

<script lang="ts" setup>
import MinecraftFriendRow from '@/components/MinecraftFriendRow.vue'
import PlayerCape from '@/components/PlayerCape.vue'
import PlayerSkin2D from '@/components/PlayerSkin2D.vue'
import SkinView from '@/components/SkinView.vue'
import UserAccountSwitcher from '@/components/UserAccountSwitcher.vue'
import steveSkin from '@/assets/steve_skin.png'
import { toStaticCapePngDataUrl } from '@/composables/animatedCape'
import { useService } from '@/composables'
import { useDialog } from '@/composables/dialog'
import { getDropFilePaths } from '@/composables/dropHandler'
import { useLocaleError } from '@/composables/error'
import { isAnimatedCapeUrl, useFrostCosmetics, type SavedSkinItem } from '@/composables/frostCosmetics'
import { kInstance } from '@/composables/instance'
import { useInstanceCardBackgrounds } from '@/composables/instanceBackgroundPresets'
import { useInstanceContextMenuFunc } from '@/composables/instanceContextMenu'
import { kInstances } from '@/composables/instances'
import { AddInstanceDialogKey } from '@/composables/instanceTemplates'
import { kLaunchButton } from '@/composables/launchButton'
import { kMinecraftFriends } from '@/composables/minecraftFriends'
import { useHasMinecraftLicense } from '@/composables/minecraftLicense'
import { useNotifier } from '@/composables/notifier'
import { formatInstanceSubtitle, sortInstancesForHome } from '@/composables/oneClientLayout'
import { kUserContext } from '@/composables/user'
import { useRenderPause } from '@/composables/renderPause'
import { UserSkinModel, useUserSkin } from '@/composables/userSkin'
import { SkinLibraryItem, useUserSkinLibrary } from '@/composables/userSkinLibrary'
import { vContextMenu } from '@/directives/contextMenu'
import { getInstanceIcon } from '@/util/favicon'
import { injection } from '@/util/inject'
import { isHorizonInstance, type Instance } from '@xmcl/instance'
import {
  AUTHORITY_MICROSOFT,
  type AuthorityMetadata,
  type MinecraftFriend,
  MinecraftFriendsServiceKey,
  UserServiceKey,
} from '@xmcl/runtime-api'

type WardrobeSection = 'skins' | 'capes' | 'friends' | 'instances'

const { t } = useI18n()
const router = useRouter()
const { notify } = useNotifier()
const { shouldPauseRender } = useRenderPause()
const toLocaleError = useLocaleError()
const { showOpenDialog, showSaveDialog } = windowController
const { getSupportedAuthorityMetadata } = useService(UserServiceKey)

const { userProfile, gameProfile } = injection(kUserContext)
const skinModel = useUserSkin(
  computed(() => userProfile.value.id),
  gameProfile,
  computed(() => userProfile.value),
)
provide(UserSkinModel, skinModel)
const { canUploadSkin } = skinModel

const {
  customSkins,
  allSkins,
  equippedSkinIds,
  refresh: refreshSkinLibrary,
  addSkin,
  removeSkin,
  updateSkin,
  setEquippedSkin,
  fetchSkinFromUsername,
} = useUserSkinLibrary()

const {
  wardrobe,
  allCapes,
  sharedSkins,
  activeCapeUrl: frostCapeUrl,
  syncStatus: capeSyncStatus,
  syncError: capeSyncError,
  refreshSharedCatalog,
  toggleCape,
  clearEquippedCape,
  addCustomCape,
  removeCustomCape,
  saveSkinToServer,
} = useFrostCosmetics()

const {
  data: friendsData,
  loading: friendsLoading,
  incomingCount,
  isMicrosoftUser,
  refresh: refreshFriends,
  preferences,
  preferencesLoading,
  setPreferences,
} = injection(kMinecraftFriends)
const { show: showFriendsDialog } = useDialog('minecraft-friends')
const friendsService = useService(MinecraftFriendsServiceKey)
const removingFriend = ref<string>()

const { instances, selectedInstance } = injection(kInstances)
const { path: selectedInstancePath } = injection(kInstance)
const { onClick: onLaunchClick } = injection(kLaunchButton)
const { show: openAddInstanceDialog } = useDialog(AddInstanceDialogKey)
const { hasMinecraftLicense } = useHasMinecraftLicense()
const { getCardBackgroundUrl } = useInstanceCardBackgrounds()
const getInstanceContextMenu = useInstanceContextMenuFunc()
const isHorizonLocked = (inst: Instance) => isHorizonInstance(inst) && !hasMinecraftLicense.value

const activeSection = ref<WardrobeSection>('skins')
const searchQuery = ref('')
const modelFilter = ref<'all' | 'classic' | 'slim'>('all')
const capeFilter = ref<'all' | 'custom' | 'account'>('all')
const previewFocus = ref<'skin' | 'cape'>('skin')
const previewCapeUrl = ref<string>()
const previewCapeTitle = ref('')
const previewCapeSubtitle = ref('')
const previewMotion = ref<'idle' | 'walking' | 'running'>('idle')
const statusMessage = ref('')
const wardrobeError = ref('')
const refreshingSection = ref(false)
const isUploadingSkin = ref(false)

const previewPoses = [
  { id: 'idle' as const, icon: 'accessibility', label: 'Idle' },
  { id: 'walking' as const, icon: 'directions_walk', label: 'Walk' },
  { id: 'running' as const, icon: 'directions_run', label: 'Run' },
]

const modelFilterTabs = computed(() => [
  { id: 'all' as const, label: t('userSkin.all') },
  { id: 'classic' as const, label: t('userSkin.classic') },
  { id: 'slim' as const, label: t('userSkin.slim') },
])

const capeFilterTabs = [
  { id: 'all' as const, label: 'All Capes' },
  { id: 'custom' as const, label: 'Custom Capes' },
  { id: 'account' as const, label: 'Minecraft Capes' },
]

const uploadedCapes = computed(() => allCapes.value.filter((item) => !item.builtIn))
const accountCapes = computed(() => gameProfile.value?.capes ?? [])

const sectionTabs = computed(() => [
  { id: 'skins' as const, label: 'Skins', icon: 'accessibility', count: customSkins.value.length },
  { id: 'capes' as const, label: 'Capes', icon: 'flag', count: uploadedCapes.value.length + accountCapes.value.length },
  { id: 'friends' as const, label: t('minecraftFriends.friends'), icon: 'group', count: friendsData.value?.friends.length ?? 0 },
  { id: 'instances' as const, label: 'Instances', icon: 'apps', count: instances.value.length },
])

const searchPlaceholder = computed(() => {
  switch (activeSection.value) {
    case 'capes': return 'Search capes...'
    case 'friends': return 'Search friends...'
    case 'instances': return 'Search instances...'
    default: return 'Search skins...'
  }
})

const capeSyncChipLabel = computed(() => {
  if (capeSyncStatus.value === 'synced') return 'Synced'
  if (capeSyncStatus.value === 'syncing') return 'Syncing...'
  if (capeSyncStatus.value === 'offline') return 'Local'
  return ''
})

watch(capeSyncError, (err) => {
  if (err) wardrobeError.value = err
})

const activeProfileSkinUrl = computed(
  () => (gameProfile.value?.skins ? gameProfile.value.skins.find((s) => s.state === 'ACTIVE')?.url : undefined) ||
    gameProfile.value?.textures?.SKIN?.url ||
    '',
)
const activeProfileSlim = computed(() => {
  const active = gameProfile.value?.skins?.find((s) => s.state === 'ACTIVE')
  if (active) return active.variant === 'SLIM'
  return gameProfile.value?.textures?.SKIN?.metadata?.model === 'slim'
})
const accountKey = computed(() => `${userProfile.value.id}:${gameProfile.value.id}`)
const currentCape = computed(() => frostCapeUrl.value || skinModel.cape.value)

const selectedSkin = ref<SkinLibraryItem | null>(null)
const currentEquippedSkinId = computed(() => {
  if (activeProfileSkinUrl.value) {
    const found = allSkins.value.find((s) => s.source === activeProfileSkinUrl.value || s.url === activeProfileSkinUrl.value)
    if (found) return found.id
  }
  const equippedId = equippedSkinIds.value[accountKey.value]
  if (equippedId && allSkins.value.some((s) => s.id === equippedId)) {
    return equippedId
  }
  return ''
})

function isSkinEquipped(item: SkinLibraryItem) {
  return item.id === currentEquippedSkinId.value
}

const canSaveCurrentToLibrary = computed(() => {
  if (!activeProfileSkinUrl.value) return false
  return !customSkins.value.some((s) => s.source === activeProfileSkinUrl.value || s.url === activeProfileSkinUrl.value)
})

onMounted(() => {
  void refreshSkinLibrary().then(() => {
    const active = allSkins.value.find((s) => isSkinEquipped(s))
    selectedSkin.value = active ?? allSkins.value[0] ?? null
  })
})

watch(allSkins, (list) => {
  if (!selectedSkin.value && list.length > 0) {
    selectedSkin.value = list.find((s) => isSkinEquipped(s)) ?? list[0]
  }
})

const filteredSkins = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return allSkins.value.filter((s) => {
    if (modelFilter.value === 'classic' && s.slim) return false
    if (modelFilter.value === 'slim' && !s.slim) return false
    if (q && !s.name.toLowerCase().includes(q)) return false
    return true
  })
})

const filteredSharedSkins = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return sharedSkins.value.filter((s) => !q || s.name.toLowerCase().includes(q))
})

const filteredCustomCapes = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return uploadedCapes.value.filter((c) => !q || c.name.toLowerCase().includes(q))
})

const filteredAccountCapes = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return accountCapes.value.filter((c) => !q || (c.alias || c.id).toLowerCase().includes(q))
})

const filteredFriends = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const list = friendsData.value?.friends ?? []
  return list.filter((f) => !q || (f.name || f.profileId).toLowerCase().includes(q))
})

const filteredInstances = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return sortInstancesForHome(instances.value).filter((i) => !q || i.name.toLowerCase().includes(q))
})

const previewSkinUrl = computed(() => selectedSkin.value?.url || activeProfileSkinUrl.value || steveSkin)
const previewSlim = computed(() => selectedSkin.value?.slim ?? activeProfileSlim.value)
const effectivePreviewCape = computed(() => (previewFocus.value === 'cape' ? previewCapeUrl.value : currentCape.value))

const previewHeadingTitle = computed(() => {
  if (previewFocus.value === 'cape' && previewCapeTitle.value) return previewCapeTitle.value
  return selectedSkin.value?.name || gameProfile.value?.name || 'Player Look'
})
const previewHeadingSubtitle = computed(() => {
  if (previewFocus.value === 'cape' && previewCapeSubtitle.value) return previewCapeSubtitle.value
  if (selectedSkin.value) {
    return isSkinEquipped(selectedSkin.value) ? 'Equipped Skin' : 'Previewing Skin'
  }
  return gameProfile.value?.name || 'Active Look'
})

function selectSection(section: WardrobeSection) {
  activeSection.value = section
  if (section === 'skins') previewFocus.value = 'skin'
}

function selectSkinItem(item: SkinLibraryItem) {
  selectedSkin.value = item
  previewFocus.value = 'skin'
}

function previewCapeItem(url: string, title: string, subtitle: string) {
  previewCapeUrl.value = url
  previewCapeTitle.value = title
  previewCapeSubtitle.value = subtitle
  previewFocus.value = 'cape'
}

function previewSharedSkin(skin: SavedSkinItem) {
  selectedSkin.value = {
    id: skin.id,
    name: skin.name,
    url: skin.url,
    source: skin.url,
    slim: skin.slim,
    dateAdded: Date.now(),
  }
  previewFocus.value = 'skin'
}

async function refreshActiveSection() {
  if (refreshingSection.value) return
  refreshingSection.value = true
  try {
    if (activeSection.value === 'skins') {
      await Promise.all([refreshSkinLibrary(), refreshSharedCatalog()])
    } else if (activeSection.value === 'capes') {
      await refreshSharedCatalog()
    } else if (activeSection.value === 'friends' && isMicrosoftUser.value) {
      await refreshFriends(true)
    }
    statusMessage.value = 'Wardrobe refreshed'
  } finally {
    refreshingSection.value = false
  }
}

async function equipSkinItem(item: SkinLibraryItem) {
  if (!item.url || isUploadingSkin.value) return
  isUploadingSkin.value = true
  statusMessage.value = `Equipping ${item.name}...`
  try {
    skinModel.skin.value = item.url
    skinModel.slim.value = item.slim
    await skinModel.save()
    await setEquippedSkin(accountKey.value, item.id)
    selectedSkin.value = item
    previewFocus.value = 'skin'
    statusMessage.value = `Wearing ${item.name}`
  } catch (e) {
    wardrobeError.value = toLocaleError(e)
    statusMessage.value = ''
  } finally {
    isUploadingSkin.value = false
  }
}

async function onUseSharedSkin(skin: SavedSkinItem) {
  try {
    const existing = customSkins.value.find((s) => s.url === skin.url)
    const target = existing ?? await addSkin({ name: skin.name, url: skin.url, slim: skin.slim })
    selectedSkin.value = target
    await equipSkinItem(target)
  } catch (e) {
    wardrobeError.value = toLocaleError(e)
  }
}

async function onDeleteSkin(item: SkinLibraryItem) {
  try {
    await removeSkin(item.id)
    if (selectedSkin.value?.id === item.id) {
      selectedSkin.value = allSkins.value[0] ?? null
    }
    statusMessage.value = `Deleted ${item.name}`
  } catch (e) {
    notify({ level: 'error', title: t('userSkin.skinDeleteFailed'), body: toLocaleError(e) })
  }
}

async function saveCurrentToLibrary() {
  if (!activeProfileSkinUrl.value) return
  try {
    const created = await addSkin({
      name: `${gameProfile.value.name || 'Player'}`,
      url: activeProfileSkinUrl.value,
      slim: activeProfileSlim.value,
    })
    selectedSkin.value = created
    statusMessage.value = `Saved ${created.name}`
  } catch (e) {
    wardrobeError.value = toLocaleError(e)
  }
}

async function exportSelectedSkin() {
  if (!selectedSkin.value) return
  const fileName = selectedSkin.value.name.replace(/[<>:"/\\|?*]/g, '_')
  const { filePath } = await showSaveDialog({
    title: t('userSkin.saveTitle'),
    defaultPath: `${fileName}.png`,
    filters: [{ extensions: ['png'], name: 'PNG Images' }],
  })
  if (filePath) {
    await skinModel.exportTo({ path: filePath, url: selectedSkin.value.url })
    notify({ level: 'success', title: t('userSkin.saveSuccess') })
  }
}

// Add / Edit Skin Editor (mirrors OneClient AddSkinPanel inside RightColumn)
const isEditorOpen = ref(false)
const editingSkin = ref<SkinLibraryItem | null>(null)
const draftName = ref('')
const draftUrl = ref('')
const draftSlim = ref(false)
const importTab = ref<'file' | 'url'>('file')
const urlInput = ref('')
const isFetchingUrl = ref(false)
const editorError = ref('')
const selectedAuthority = ref(AUTHORITY_MICROSOFT)
const authorities = ref<AuthorityMetadata[]>([])

const authorityItems = computed(() => [
  { title: 'Minecraft', value: AUTHORITY_MICROSOFT },
  ...authorities.value
    .filter((m) => m.kind === 'yggdrasil')
    .map((m) => ({
      title: m.authlibInjector?.meta.serverName || new URL(m.authority).host,
      value: m.authority,
    })),
])

const canSaveDraft = computed(() => Boolean(draftUrl.value && draftName.value.trim()))

function openAddSkin() {
  editingSkin.value = null
  draftName.value = ''
  draftUrl.value = ''
  draftSlim.value = false
  urlInput.value = ''
  importTab.value = 'file'
  editorError.value = ''
  isEditorOpen.value = true
  void getSupportedAuthorityMetadata().then((list) => {
    authorities.value = list
  }).catch(() => {})
}

function openEditSkin(item: SkinLibraryItem) {
  editingSkin.value = item
  draftName.value = item.name
  draftUrl.value = item.url
  draftSlim.value = item.slim
  editorError.value = ''
  isEditorOpen.value = true
}

function closeEditor() {
  isEditorOpen.value = false
  editingSkin.value = null
  editorError.value = ''
}

function onEditorModelDetected(modelType: 'default' | 'slim') {
  if (!editingSkin.value && !draftUrl.value.includes('http://launcher/media')) {
    draftSlim.value = modelType === 'slim'
  }
}

async function pickSkinFile() {
  const { filePaths } = await showOpenDialog({
    title: t('userSkin.importFile'),
    filters: [{ extensions: ['png'], name: 'PNG Images' }],
  })
  if (filePaths?.[0]) {
    draftUrl.value = `http://launcher/media?path=${filePaths[0]}`
    if (!draftName.value) {
      draftName.value = filePaths[0].split(/[/\\]/).pop()?.replace(/\.png$/i, '') || 'Skin'
    }
  }
}

function onDropSkinFile(event: DragEvent) {
  if (!event.dataTransfer) return
  const [filePath] = getDropFilePaths(event.dataTransfer.files)
  if (filePath?.toLowerCase().endsWith('.png')) {
    draftUrl.value = `http://launcher/media?path=${filePath}`
    if (!draftName.value) {
      draftName.value = filePath.split(/[/\\]/).pop()?.replace(/\.png$/i, '') || 'Skin'
    }
  }
}

async function fetchSkinFromUrl() {
  const input = urlInput.value.trim()
  if (!input) return
  editorError.value = ''
  isFetchingUrl.value = true
  try {
    if (input.startsWith('http://') || input.startsWith('https://')) {
      draftUrl.value = input
      if (!draftName.value) draftName.value = 'Web Skin'
    } else {
      const resolved = await fetchSkinFromUsername(input, selectedAuthority.value)
      draftUrl.value = resolved.url
      draftSlim.value = resolved.slim
      if (!draftName.value) draftName.value = input
    }
  } catch (e) {
    editorError.value = toLocaleError(e)
  } finally {
    isFetchingUrl.value = false
  }
}

async function saveDraft(equipImmediately: boolean) {
  if (!canSaveDraft.value) return
  try {
    if (editingSkin.value) {
      const updated = await updateSkin(editingSkin.value.id, { name: draftName.value.trim(), slim: draftSlim.value })
      selectedSkin.value = updated
      void saveSkinToServer({ id: updated.id, name: updated.name, url: updated.url, slim: updated.slim }, false)
      statusMessage.value = t('userSkin.skinUpdated')
    } else {
      const created = await addSkin({ name: draftName.value.trim(), url: draftUrl.value, slim: draftSlim.value })
      selectedSkin.value = created
      void saveSkinToServer({ id: created.id, name: created.name, url: created.url, slim: created.slim }, equipImmediately)
      if (equipImmediately) {
        await equipSkinItem(created)
      }
    }
    closeEditor()
  } catch (e) {
    editorError.value = toLocaleError(e)
  }
}

// Cape management
const capeFileInput = ref<HTMLInputElement | null>(null)
const MAX_CAPE_BYTES = 650 * 1024

function triggerCapeUpload() {
  wardrobeError.value = ''
  capeFileInput.value?.click()
}

function processCapeFile(file: File | undefined) {
  if (!file) return
  const lower = file.name.toLowerCase()
  const isPng = file.type === 'image/png' || lower.endsWith('.png')
  const isGif = file.type === 'image/gif' || lower.endsWith('.gif')
  if (!isPng && !isGif) {
    wardrobeError.value = t('userCape.invalidFormat')
    return
  }
  if (file.size > MAX_CAPE_BYTES) {
    wardrobeError.value = t('userCape.invalidSize')
    return
  }
  const reader = new FileReader()
  reader.onload = () => {
    const result = typeof reader.result === 'string' ? reader.result : ''
    if (!result) return
    const baseName = file.name.replace(/\.(png|gif)$/i, '')
    void addCustomCape(baseName, result, true).then(() => syncCustomCapeToProfile(result))
  }
  reader.readAsDataURL(file)
}

function onCapeFileSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  processCapeFile(file)
}

function onGridDrop(event: DragEvent) {
  if (activeSection.value === 'capes') {
    processCapeFile(event.dataTransfer?.files?.[0])
  } else if (activeSection.value === 'skins' && canUploadSkin.value) {
    const files = event.dataTransfer?.files
    const [filePath] = files ? getDropFilePaths(files) : []
    if (filePath?.toLowerCase().endsWith('.png')) {
      openAddSkin()
      draftUrl.value = `http://launcher/media?path=${filePath}`
      draftName.value = filePath.split(/[/\\]/).pop()?.replace(/\.png$/i, '') || 'Skin'
    }
  }
}

async function syncCustomCapeToProfile(capeSourceUrl: string | undefined) {
  if (!skinModel.canUploadCape.value || userProfile.value.authority === AUTHORITY_MICROSOFT) return
  try {
    const staticPng = capeSourceUrl ? await toStaticCapePngDataUrl(capeSourceUrl) : undefined
    skinModel.cape.value = staticPng
    await skinModel.save()
  } catch {
    // Non-fatal
  }
}

async function onToggleCustomCape(capeId: string) {
  await toggleCape(capeId)
  await syncCustomCapeToProfile(frostCapeUrl.value)
  statusMessage.value = frostCapeUrl.value ? 'Equipped custom cape' : 'Removed custom cape'
}

async function onDeleteCustomCape(capeId: string) {
  await removeCustomCape(capeId)
  if (!frostCapeUrl.value) {
    await syncCustomCapeToProfile(undefined)
  }
}

async function selectAccountCape(url: string | undefined) {
  wardrobeError.value = ''
  try {
    await clearEquippedCape()
    skinModel.cape.value = url
    await skinModel.save()
    statusMessage.value = url ? 'Equipped Minecraft cape' : 'Cleared active cape'
  } catch (e) {
    wardrobeError.value = toLocaleError(e)
  }
}

async function onRemoveFriend(f: MinecraftFriend) {
  if (!userProfile.value) return
  removingFriend.value = f.profileId
  try {
    await friendsService.removeFriend(userProfile.value, f.profileId)
    await refreshFriends(true)
  } finally {
    removingFriend.value = undefined
  }
}

function selectInstance(instancePath: string) {
  selectedInstancePath.value = instancePath
  void router.push('/')
}

async function launchInstance(instancePath: string) {
  selectedInstancePath.value = instancePath
  await nextTick()
  await onLaunchClick()
}
</script>

<style scoped>
.oc-wardrobe {
  color: var(--oc-text);
}

.oc-wardrobe-search,
.oc-field {
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
  color: var(--oc-text);
}

.oc-wardrobe-search:focus-within,
.oc-field:focus {
  border-color: var(--oc-brand);
}

.oc-icon-clear {
  border: 0;
  background: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.oc-section-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 33px;
  padding: 0 12px;
  border-radius: 8px;
  font-size: 13.5px;
  font-weight: 400;
  color: var(--oc-text-secondary);
  background: var(--oc-component);
  border: 1px solid var(--oc-border);
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.14s ease, border-color 0.14s ease, color 0.14s ease;
}

.oc-section-chip:hover:not(.is-active) {
  border-color: var(--oc-border-hover);
  color: var(--oc-text);
}

.oc-section-chip.is-active {
  background: var(--oc-brand);
  border-color: var(--oc-brand);
  color: #ffffff;
  font-weight: 500;
}

.oc-section-count {
  font-size: 11px;
  padding: 0 6px;
  border-radius: 999px;
  background: var(--oc-ghost);
  color: var(--oc-text-secondary);
}

.oc-section-count.is-active {
  background: rgba(255, 255, 255, 0.22);
  color: #ffffff;
}

.oc-anchor-chip {
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  font-size: 12px;
  font-weight: 500;
  color: var(--oc-text-secondary);
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.oc-anchor-chip:hover {
  color: var(--oc-text);
  background: var(--oc-ghost);
}

.oc-anchor-chip.is-active {
  color: var(--oc-text);
  background: var(--oc-card);
  border-color: var(--oc-border);
}

.oc-wardrobe-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(196px, 1fr));
  gap: 12px;
}

/* Mirrors OneClient WardrobeCard (parts.rs) */
.oc-wcard {
  position: relative;
  display: flex;
  flex-direction: column;
  border-radius: 12px;
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
  overflow: hidden;
  cursor: pointer;
  transition: border-color 0.15s ease, transform 0.14s ease;
  content-visibility: auto;
  contain-intrinsic-size: auto 236px;
}

.oc-wcard:hover {
  border-color: var(--oc-border-hover);
}

.oc-wcard.is-selected,
.oc-wcard.is-equipped {
  border-color: var(--oc-brand);
}

.oc-wcard__badge {
  position: absolute;
  top: 0;
  left: 50%;
  transform: translateX(-50%);
  z-index: 3;
  height: 20px;
  padding: 0 10px;
  border-radius: 0 0 7px 7px;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.04em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.oc-wcard__badge.is-accent {
  background: var(--oc-brand);
  color: #ffffff;
}

.oc-wcard__badge.is-new {
  background: #239a60;
  color: #ffffff;
}

.oc-wcard__stage-wrap {
  padding: 16px 16px 0 16px;
}

.oc-wcard__stage {
  height: 146px;
  width: 100%;
  border-radius: 6px;
  background: var(--oc-page);
  border: 1px solid var(--oc-border);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.oc-wcard__meta {
  padding: 10px 16px 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.oc-wcard__title {
  font-size: 14px;
  font-weight: 500;
  color: var(--oc-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.oc-wcard__detail {
  font-size: 12px;
  color: var(--oc-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.oc-wcard__mini-btn {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  background: var(--oc-component);
  border: 1px solid var(--oc-border);
  color: var(--oc-text);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.oc-wcard__mini-btn:hover {
  border-color: var(--oc-border-hover);
}

.oc-wcard__mini-btn.is-danger:hover {
  color: #ff4444;
  border-color: rgba(255, 68, 68, 0.5);
}

.oc-wcard__divider {
  height: 1px;
  width: 100%;
  background: var(--oc-border);
}

.oc-wcard__divider.is-equipped {
  background: var(--oc-brand);
}

.oc-wcard__strip {
  width: 100%;
  height: 35px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 500;
  background: var(--oc-component);
  color: var(--oc-text);
  border: 0;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.oc-wcard__strip:hover:not(:disabled) {
  background: var(--oc-card);
}

.oc-wcard__strip.is-equipped {
  background: var(--oc-brand);
  color: #ffffff;
}

.oc-section-divider {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--oc-text-secondary);
}

.oc-section-divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--oc-border);
}

.oc-drop-banner {
  background: var(--oc-page-elevated);
  border: 1px dashed var(--oc-border-hover);
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.oc-drop-banner:hover {
  border-color: var(--oc-brand);
  background: var(--oc-card);
}

.oc-notice-box {
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 20px;
  border-radius: 12px;
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
  font-size: 12.5px;
  color: var(--oc-text-secondary);
}

.oc-preview-box {
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
}

.oc-segmented {
  display: inline-grid;
  padding: 2px;
  border-radius: 9px;
  background: var(--oc-page);
  border: 1px solid var(--oc-border);
  gap: 2px;
}

.oc-segmented button {
  height: 28px;
  border-radius: 7px;
  border: 0;
  background: transparent;
  font-size: 12px;
  font-weight: 500;
  color: var(--oc-text-secondary);
  cursor: pointer;
}

.oc-segmented button.is-active {
  background: var(--oc-card);
  color: var(--oc-text);
}

.oc-inst-card {
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
  transition: border-color 0.15s ease;
}

.oc-inst-card.is-active {
  border: 2px solid var(--oc-brand);
}

.oc-inst-scrim {
  background: linear-gradient(0deg, rgba(13, 18, 24, 0.88) 0%, rgba(13, 18, 24, 0.35) 60%, transparent 100%);
}
</style>
