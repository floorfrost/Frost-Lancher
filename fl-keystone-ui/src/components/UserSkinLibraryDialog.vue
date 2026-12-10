<template>
  <v-dialog
    :model-value="modelValue"
    max-width="1080"
    content-class="elevation-0"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <v-card
      data-testid="skin-library-dialog"
      class="skin-library-dialog rounded-3xl flex flex-row h-[min(700px,88vh)] overflow-hidden border"
      :style="{ '--closet-stance-accent': activeAnimationOption.accentHex }"
    >
      <!-- Left Panel: 3D Showcase Stage & Actions -->
      <div class="closet-preview-pane relative w-[340px] flex-shrink-0 flex flex-col justify-between p-5 border-r overflow-y-auto invisible-scroll">
        <div class="closet-preview-aurora pointer-events-none" aria-hidden="true" />

        <!-- Top Info Header -->
        <div class="relative z-10 w-full flex items-center justify-between gap-2">
          <div class="flex items-center gap-1.5 px-2.5 py-1 rounded-full closet-preview-chip">
            <span class="w-1.5 h-1.5 rounded-full bg-sky-400 shadow-[0_0_8px_#38bdf8]" />
            <span class="text-[11px] font-bold uppercase tracking-wider opacity-85">
              {{ t('userSkin.preview') }}
            </span>
          </div>
          <v-chip
            size="small"
            :color="previewSlim ? 'purple' : 'primary'"
            variant="tonal"
            class="font-semibold border"
          >
            {{ previewSlim ? t('userSkin.slim') : t('userSkin.classic') }}
          </v-chip>
        </div>

        <!-- 3D Skin Showcase Stage -->
        <div class="closet-3d-stage relative z-10 w-full flex-1 min-h-[250px] flex flex-col items-center justify-center my-2 rounded-2xl overflow-hidden">
          <div class="closet-stage-halo pointer-events-none" aria-hidden="true" />

          <SkinView
            v-if="modelValue && previewUrl"
            :paused="false"
            :height="270"
            :skin="previewUrl"
            :slim="previewSlim"
            :cape="currentCape"
            :name="''"
            :animation="previewMotion"
            @model="onModelDetected"
            @error="onSkinLoadError"
          />
          <div v-else class="flex flex-col items-center gap-3 text-center opacity-45">
            <div class="w-16 h-16 rounded-2xl bg-sky-500/10 border border-sky-400/20 flex items-center justify-center">
              <v-icon size="36" color="primary">person</v-icon>
            </div>
            <span class="text-sm font-medium">{{ t('userSkin.previewPlaceholder') }}</span>
          </div>

          <div
            v-if="modelValue && previewUrl"
            class="closet-stage-pedestal pointer-events-none"
            aria-hidden="true"
          />

          <!-- Motion Pose Switcher (Idle / Walk / Run) -->
          <div
            v-if="modelValue && previewUrl"
            class="closet-motion-toggle absolute bottom-2.5 right-2.5 z-20 flex items-center gap-0.5 p-0.5 rounded-full"
          >
            <button
              v-for="pose of previewPoses"
              :key="pose.id"
              type="button"
              class="w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer"
              :class="previewMotion === pose.id
                ? 'bg-primary text-white shadow-sm'
                : 'opacity-65 hover:opacity-100 hover:bg-white/10'"
              :title="pose.label"
              :aria-label="pose.label"
              @click="previewMotion = pose.id"
            >
              <v-icon size="14">{{ pose.icon }}</v-icon>
            </button>
          </div>
        </div>

        <!-- Selected Skin Title & Controls -->
        <div class="relative z-10 w-full flex flex-col gap-3">
          <div class="closet-selected-meta rounded-2xl px-3.5 py-2.5 text-center border">
            <div class="text-sm font-bold truncate" :title="previewName">
              {{ previewName || t('userSkin.noSkinSelected') }}
            </div>
            <div v-if="isCurrentlyEquipped && !isEditorOpen" class="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[10px] font-semibold">
              <v-icon size="11">check_circle</v-icon>
              <span>{{ t('userSkin.equipped') }}</span>
            </div>
          </div>

          <!-- Action Buttons -->
          <div class="flex flex-col gap-2">
            <v-btn
              :color="isCurrentlyEquipped ? 'success' : 'primary'"
              :variant="isCurrentlyEquipped ? 'tonal' : 'elevated'"
              size="large"
              block
              rounded="xl"
              class="font-semibold equip-cta-btn"
              :class="{ 'equip-cta-btn--equipped': isCurrentlyEquipped }"
              :disabled="isEditorOpen || !selectedSkin || isCurrentlyEquipped || isUploading || !canUploadSkin"
              :loading="isUploading"
              @click="equipSelectedSkin()"
            >
              <v-icon start>{{ isCurrentlyEquipped ? 'check_circle' : 'check' }}</v-icon>
              {{ isCurrentlyEquipped ? t('userSkin.equipped') : t('userSkin.equipToAccount') }}
            </v-btn>

            <div class="flex items-center gap-2">
              <v-btn
                variant="tonal"
                size="default"
                rounded="xl"
                class="flex-1 font-medium"
                height="38"
                :disabled="isEditorOpen || !canSaveCurrentToLibrary"
                @click="saveCurrentToLibrary"
              >
                <v-icon start size="16">bookmark_add</v-icon>
                {{ t('userSkin.saveCurrent') }}
              </v-btn>

              <v-btn
                variant="tonal"
                size="default"
                rounded="xl"
                icon
                width="38"
                height="38"
                :title="t('userSkin.saveTitle')"
                :disabled="isEditorOpen || !selectedSkin"
                @click="exportSelectedSkin"
              >
                <v-icon size="18">download</v-icon>
              </v-btn>
            </div>

            <!-- Stage Animation Selector -->
            <div class="w-full pt-2.5 border-t border-[rgba(var(--v-theme-on-surface),0.08)]">
              <SkinStanceSelector />
            </div>
          </div>
        </div>
      </div>

      <!-- Right Panel -->
      <div class="closet-gallery-pane flex-1 min-w-0 flex flex-col p-6 overflow-hidden">
        <template v-if="isEditorOpen">
          <div class="flex items-center justify-between gap-3 mb-5">
            <div class="flex items-center gap-3 min-w-0">
              <v-btn icon size="small" variant="text" @click="closeEditor">
                <v-icon>arrow_back</v-icon>
              </v-btn>
              <div class="min-w-0">
                <h2 class="text-xl font-bold truncate">
                  {{ editingSkin ? t('userSkin.editSkin') : t('userSkin.addNewSkin') }}
                </h2>
                <div class="text-xs opacity-50 mt-0.5">
                  {{ t('userSkin.librarySubtitle') }}
                </div>
              </div>
            </div>

            <v-btn icon size="small" variant="text" @click="$emit('update:modelValue', false)">
              <v-icon>close</v-icon>
            </v-btn>
          </div>

          <div v-if="loadSkinError" class="mb-4 flex-none">
            <v-alert
              type="error"
              variant="tonal"
              density="compact"
              closable
              @click:close="loadSkinError = ''"
            >
              {{ loadSkinError }}
            </v-alert>
          </div>

          <div class="flex-1 min-h-0 flex flex-col justify-between">
            <div class="flex flex-col gap-5 overflow-y-auto pr-1">
              <div>
                <div class="text-xs font-bold uppercase opacity-70 mb-2">
                  {{ t('userSkin.skinName') }}
                </div>
                <v-text-field
                  v-model="draftName"
                  :placeholder="t('userSkin.skinNamePlaceholder')"
                  variant="outlined"
                  density="comfortable"
                  hide-details
                />
              </div>

              <div>
                <v-btn-toggle
                  v-model="draftSlim"
                  mandatory
                  density="comfortable"
                  class="w-full surface-panel"
                  rounded="lg"
                >
                  <v-btn :value="false" class="flex-1 font-semibold">
                    <v-icon size="18" class="mr-2">accessibility_new</v-icon>
                    {{ t('userSkin.classic') }}
                  </v-btn>
                  <v-btn :value="true" class="flex-1 font-semibold">
                    <v-icon size="18" class="mr-2">accessibility</v-icon>
                    {{ t('userSkin.slim') }}
                  </v-btn>
                </v-btn-toggle>
              </div>

              <div v-if="!editingSkin">
                <v-tabs v-model="importTab" density="compact" color="primary" class="mb-3">
                  <v-tab value="file" class="font-semibold text-sm">
                    <v-icon size="19" class="mr-2">folder_open</v-icon>
                    {{ t('userSkin.localFile') }}
                  </v-tab>
                  <v-tab value="url" class="font-semibold text-sm">
                    <v-icon size="19" class="mr-2">link</v-icon>
                    {{ t('userSkin.urlOrPlayer') }}
                  </v-tab>
                </v-tabs>

                <v-window v-model="importTab">
                  <v-window-item value="file">
                    <div
                      class="file-drop-zone min-h-[205px] border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-200 hover:border-primary hover:bg-primary/5"
                      :class="draftUrl ? 'border-primary/60 bg-primary/5' : 'border-[rgba(var(--v-theme-on-surface),0.15)]'"
                      @click="pickFile"
                      @drop.prevent="onDropFile"
                      @dragover.prevent
                    >
                      <v-icon size="46" color="primary" class="mb-3">upload_file</v-icon>
                      <div class="text-base font-bold">{{ t('userSkin.dropFileHere') }}</div>
                      <div class="text-xs opacity-50 mt-1.5">{{ t('userSkin.supportedFormats') }}</div>
                    </div>
                  </v-window-item>

                  <v-window-item value="url">
                    <div class="min-h-[205px] flex flex-col justify-center gap-3">
                      <v-select
                        v-model="selectedAuthority"
                        :items="authorityItems"
                        item-title="title"
                        item-value="value"
                        variant="outlined"
                        density="comfortable"
                        hide-details
                        class="w-full flex-grow-0"
                      >
                        <template #selection="{ item }">
                          <div class="flex items-center gap-2 min-w-0">
                            <v-avatar v-if="item.icon" :image="item.icon" size="20" />
                            <v-icon v-else size="20">public</v-icon>
                            <span class="truncate">{{ item.title }}</span>
                          </div>
                        </template>
                        <template #item="{ props: itemProps, item }">
                          <v-list-item v-bind="itemProps">
                            <template #prepend>
                              <v-avatar v-if="item.icon" :image="item.icon" size="22" />
                              <v-icon v-else size="22">public</v-icon>
                            </template>
                          </v-list-item>
                        </template>
                      </v-select>
                      <div class="flex gap-2.5 items-center">
                        <v-text-field
                          v-model="urlInput"
                          :placeholder="t('userSkin.urlOrPlayerPlaceholder')"
                          variant="outlined"
                          density="comfortable"
                          hide-details
                          class="flex-1"
                          :loading="isFetchingUrl"
                          @keydown.enter.prevent="fetchFromUrl"
                        />
                        <v-btn
                          color="primary"
                          variant="tonal"
                          height="48"
                          class="px-5 font-semibold flex-shrink-0"
                          :loading="isFetchingUrl"
                          :disabled="!urlInput"
                          @click="fetchFromUrl"
                        >
                          <v-icon start size="18">download</v-icon>
                          {{ t('userSkin.fetch') }}
                        </v-btn>
                      </div>
                    </div>
                  </v-window-item>
                </v-window>
              </div>
            </div>

            <div class="flex items-center justify-end gap-3 mt-5 pt-5 border-t border-[rgba(var(--v-theme-on-surface),0.08)]">
              <v-btn variant="text" class="px-5" @click="closeEditor">
                {{ t('shared.cancel') }}
              </v-btn>
              <v-btn
                color="primary"
                class="px-6 font-semibold"
                :disabled="!canSaveDraft"
                @click="saveDraft(false)"
              >
                {{ editingSkin ? t('shared.save') : t('userSkin.saveToLibrary') }}
              </v-btn>
              <v-btn
                v-if="!editingSkin"
                color="success"
                class="px-6 font-semibold"
                :disabled="!canSaveDraft"
                @click="saveDraft(true)"
              >
                {{ t('userSkin.saveAndEquip') }}
              </v-btn>
            </div>
          </div>
        </template>

        <template v-else>
        <!-- Top Toolbar -->
        <div class="flex items-center justify-between gap-3 mb-5">
          <div class="flex items-center gap-3 min-w-0">
            <div class="closet-header-emblem w-10 h-10 rounded-2xl flex items-center justify-center flex-shrink-0">
              <v-icon color="primary" size="22">accessibility</v-icon>
            </div>
            <div class="min-w-0">
              <h2 class="text-xl font-bold truncate leading-tight">
                {{ t('userSkin.libraryTitle') }}
              </h2>
              <div class="text-xs opacity-60 mt-0.5 truncate">
                {{ t('userSkin.librarySubtitle') }}
              </div>
            </div>
          </div>

          <div class="flex items-center gap-2 flex-shrink-0">
            <v-btn
              data-testid="closet-new-action-btn"
              color="primary"
              size="default"
              rounded="xl"
              class="font-semibold px-4"
              @click="closetSection === 'skins' ? openAddEditor() : triggerCapeUpload()"
            >
              <v-icon start size="18">add</v-icon>
              {{ closetSection === 'skins' ? t('userSkin.newSkin') : t('userCape.newCape') }}
            </v-btn>

            <v-btn
              icon
              size="small"
              variant="text"
              @click="$emit('update:modelValue', false)"
            >
              <v-icon>close</v-icon>
            </v-btn>
          </div>
        </div>

        <input
          ref="capeFileInput"
          type="file"
          accept="image/png,image/gif,.png,.gif"
          class="hidden"
          @change="onCapeFileSelected"
        />

        <div v-if="loadSkinError" class="mb-4 flex-none">
          <v-alert
            type="error"
            variant="tonal"
            density="compact"
            closable
            @click:close="loadSkinError = ''"
          >
            {{ loadSkinError }}
          </v-alert>
        </div>

        <!-- Closet Section Switcher: Custom Skin | Custom Capes -->
        <div class="mb-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-200/80 dark:bg-black/15 p-1 flex-none">
          <button
            type="button"
            data-testid="closet-section-skins"
            class="rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5"
            :class="closetSection === 'skins'
              ? 'bg-primary text-white shadow-sm'
              : 'opacity-70 hover:opacity-100 hover:bg-slate-300/60 dark:hover:bg-white/[0.06]'"
            @click="closetSection = 'skins'"
          >
            <v-icon size="15">accessibility</v-icon>
            {{ t('userSkin.customSkin') }}
          </button>
          <button
            type="button"
            data-testid="closet-section-capes"
            class="rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5"
            :class="closetSection === 'capes'
              ? 'bg-primary text-white shadow-sm'
              : 'opacity-70 hover:opacity-100 hover:bg-slate-300/60 dark:hover:bg-white/[0.06]'"
            @click="closetSection = 'capes'"
          >
            <v-icon size="15">flag</v-icon>
            {{ t('userCape.customCapes') }}
          </button>
        </div>

        <div
          v-if="closetSection === 'capes'"
          class="flex-1 min-h-0 overflow-y-auto visible-scroll pr-1 space-y-4"
          @drop.prevent="onCapeDrop"
          @dragover.prevent
        >
          <v-alert
            v-if="capeUploadError || capeSyncError"
            type="warning"
            variant="tonal"
            density="compact"
            closable
            @click:close="capeUploadError = ''"
          >
            {{ capeUploadError || capeSyncError }}
          </v-alert>

          <!-- Upload Your Own Custom Cape (PNG / Animated GIF) -->
          <div
            data-testid="custom-cape-dropzone"
            class="file-drop-zone border-2 border-dashed border-slate-300/80 dark:border-white/15 rounded-2xl p-5 flex items-center justify-between gap-4 cursor-pointer transition-all duration-200 hover:border-primary hover:bg-primary/5"
            @click="triggerCapeUpload"
          >
            <div class="flex items-center gap-3.5 min-w-0">
              <div class="w-11 h-11 rounded-xl bg-sky-500/12 border border-sky-400/25 flex items-center justify-center flex-shrink-0">
                <v-icon size="22" color="primary">upload_file</v-icon>
              </div>
              <div class="min-w-0">
                <div class="text-sm font-bold truncate">{{ t('userCape.uploadTitle') }}</div>
                <div class="text-xs opacity-60 mt-0.5">{{ t('userCape.noCustomCapesHint') }}</div>
              </div>
            </div>
            <v-btn
              color="primary"
              variant="tonal"
              size="small"
              rounded="xl"
              class="font-semibold flex-shrink-0"
              @click.stop="triggerCapeUpload"
            >
              <v-icon start size="16">add</v-icon>
              {{ t('userCape.newCape') }}
            </v-btn>
          </div>

          <!-- User Uploaded Custom Capes -->
          <div class="space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider opacity-80">
                <v-icon size="15" color="primary">flag</v-icon>
                <span>{{ t('userCape.uploadedCapes') }}</span>
              </div>
              <div class="flex items-center gap-2">
                <v-chip
                  v-if="capeSyncChipLabel"
                  size="x-small"
                  variant="tonal"
                  :color="capeSyncChipColor"
                  class="font-semibold"
                >
                  {{ capeSyncChipLabel }}
                </v-chip>
                <span class="text-[11px] font-semibold opacity-60">{{ uploadedCapes.length }}</span>
              </div>
            </div>

            <div
              v-if="uploadedCapes.length > 0"
              class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5"
            >
              <!-- No Cape / Unequip -->
              <button
                type="button"
                data-testid="closet-no-cape"
                class="flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-all cursor-pointer"
                :class="!currentCape
                  ? 'border-primary bg-primary/15'
                  : 'border-slate-300/70 bg-slate-100/80 hover:border-sky-500/40 hover:bg-slate-200/70 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-sky-400/40 dark:hover:bg-white/[0.07]'"
                @click="selectAccountCape(undefined)"
              >
                <div class="flex h-[54px] w-[34px] flex-shrink-0 items-center justify-center rounded-lg border border-dashed border-current opacity-45">
                  <v-icon size="16">block</v-icon>
                </div>
                <div class="min-w-0 flex-1">
                  <div class="truncate text-xs font-semibold">{{ t('userCape.noCape') }}</div>
                  <div class="truncate text-[10px] opacity-60">
                    {{ !currentCape ? t('userSkin.equipped') : t('userCape.tapToEquip') }}
                  </div>
                </div>
              </button>

              <div
                v-for="item in uploadedCapes"
                :key="item.id"
                :data-testid="`cape-item-${item.id}`"
                class="group relative flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-all cursor-pointer"
                :class="wardrobe.equippedCapeId === item.id
                  ? 'border-primary bg-primary/15'
                  : 'border-slate-300/70 bg-slate-100/80 hover:border-sky-500/40 hover:bg-slate-200/70 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-sky-400/40 dark:hover:bg-white/[0.07]'"
                @click="onToggleCustomCape(item.id)"
              >
                <div class="closet-cape-thumb relative flex-shrink-0 overflow-hidden rounded-lg border border-slate-300/70 dark:border-white/15">
                  <div class="closet-cape-scale-wrapper">
                    <PlayerCape :src="item.url" />
                  </div>
                  <span
                    v-if="item.animated || isAnimatedCapeUrl(item.url)"
                    class="absolute bottom-0.5 right-0.5 rounded px-1 py-0 text-[8px] font-extrabold uppercase bg-sky-500 text-white leading-tight shadow-sm"
                  >
                    GIF
                  </span>
                </div>

                <div class="min-w-0 flex-1">
                  <div class="truncate text-xs font-semibold">{{ item.name }}</div>
                  <div class="truncate text-[10px] opacity-60">
                    {{ wardrobe.equippedCapeId === item.id ? t('userSkin.equipped') : t('userCape.tapToEquip') }}
                  </div>
                </div>

                <button
                  type="button"
                  class="opacity-0 group-hover:opacity-100 rounded p-1 text-error hover:bg-error/15 transition-opacity"
                  :title="t('shared.delete')"
                  @click.stop="onDeleteCustomCape(item.id)"
                >
                  <v-icon size="14">delete</v-icon>
                </button>
              </div>
            </div>

            <div
              v-else
              class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300/70 dark:border-white/15 py-10 px-6 text-center cursor-pointer transition-colors hover:border-primary/60 hover:bg-primary/5"
              @click="triggerCapeUpload"
            >
              <div class="w-12 h-12 rounded-2xl bg-sky-500/12 border border-sky-400/25 flex items-center justify-center mb-3">
                <v-icon size="24" color="primary">flag</v-icon>
              </div>
              <div class="text-sm font-bold opacity-85">{{ t('userCape.noCustomCapes') }}</div>
              <div class="text-xs opacity-60 mt-1 max-w-[340px]">{{ t('userCape.noCustomCapesHint') }}</div>
            </div>
          </div>

          <!-- User Microsoft / Account Capes (only shown when the profile actually owns capes) -->
          <div v-if="accountCapes.length > 0" class="pt-4 border-t border-slate-200 dark:border-white/10 space-y-2.5">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider opacity-80">
                <v-icon size="15" color="primary">verified_user</v-icon>
                <span>{{ t('userCape.accountCapes') }}</span>
              </div>
              <span class="text-[11px] font-semibold opacity-60">{{ accountCapes.length }}</span>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              <button
                v-for="c of accountCapes"
                :key="c.id"
                type="button"
                :data-testid="`account-cape-${c.id}`"
                class="flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-all cursor-pointer"
                :class="!frostCapeUrl && skinModel?.cape.value === c.url
                  ? 'border-primary bg-primary/15'
                  : 'border-slate-300/70 bg-slate-100/80 hover:border-sky-500/40 hover:bg-slate-200/70 dark:border-white/10 dark:bg-white/[0.03] dark:hover:border-sky-400/40 dark:hover:bg-white/[0.07]'"
                @click="selectAccountCape(c.url)"
              >
                <div class="closet-cape-thumb flex-shrink-0 overflow-hidden rounded-lg border border-slate-300/70 dark:border-white/15">
                  <div class="closet-cape-scale-wrapper">
                    <PlayerCape :src="c.url" />
                  </div>
                </div>
                <div class="min-w-0 flex-1">
                  <div class="truncate text-xs font-semibold">{{ c.alias || c.id }}</div>
                  <div class="truncate text-[10px] opacity-60">
                    {{ !frostCapeUrl && skinModel?.cape.value === c.url ? t('userSkin.equipped') : t('userCape.tapToEquip') }}
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>

        <template v-else>
        <!-- Filter and Search Row -->
        <div class="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div class="flex items-center gap-2.5 flex-1 min-w-[220px]">
            <v-text-field
              v-model="searchQuery"
              :placeholder="t('shared.search')"
              prepend-inner-icon="search"
              variant="outlined"
              density="compact"
              hide-details
              clearable
              class="max-w-[240px] closet-search-field"
            />

            <div class="closet-filter-pills flex items-center gap-1 p-1 rounded-xl border">
              <button
                v-for="tab of modelFilterTabs"
                :key="tab.id"
                type="button"
                class="px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer"
                :class="modelFilter === tab.id
                  ? 'bg-primary text-white shadow-sm'
                  : 'opacity-70 hover:opacity-100 hover:bg-slate-300/60 dark:hover:bg-white/[0.06]'"
                @click="modelFilter = tab.id"
              >
                {{ tab.label }}
              </button>
            </div>
          </div>

          <div class="closet-count-pill text-xs font-semibold px-3 py-1.5 rounded-xl border flex items-center gap-1.5">
            <v-icon size="14" color="primary">checkroom</v-icon>
            <span>{{ customSkins.length }} {{ t('userSkin.savedCount') }}</span>
          </div>
        </div>

        <!-- Skins Grid (Scrollable) -->
        <div class="flex-1 overflow-y-auto pr-1">
          <div
            v-if="filteredSkins.length > 0"
            class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3.5 animate-stagger-in pb-2"
          >
            <UserSkinCard
              v-for="item in filteredSkins"
              :key="item.id"
              :skin="item"
              :is-selected="selectedSkin?.id === item.id"
              :is-equipped="isItemEquipped(item)"
              @select="selectedSkin = item"
              @equip="onEquipItem"
              @edit="onEditItem"
              @delete="onDeleteItem"
            />
          </div>

          <!-- Empty State -->
          <div
            v-else
            class="w-full h-full flex flex-col items-center justify-center text-center py-14 px-6"
          >
            <div class="w-16 h-16 rounded-2xl bg-sky-500/12 border border-sky-400/25 flex items-center justify-center mb-3">
              <v-icon size="36" color="primary">face</v-icon>
            </div>
            <div class="text-base font-bold opacity-85">{{ t('userSkin.noSkinsFound') }}</div>
            <div class="text-xs opacity-55 mt-1 max-w-[290px]">{{ t('userSkin.tryAddingOne') }}</div>
            <v-btn
              v-if="customSkins.length === 0"
              color="primary"
              variant="tonal"
              rounded="xl"
              size="small"
              class="mt-4 font-semibold"
              @click="openAddEditor"
            >
              <v-icon start size="16">add</v-icon>
              {{ t('userSkin.newSkin') }}
            </v-btn>
          </div>

          <!-- Shared Community Skins (Firebase) -->
          <div v-if="sharedSkins.length > 0" class="mt-4 pt-3 border-t border-slate-200 dark:border-white/10">
            <div class="mb-2.5 flex items-center justify-between">
              <div class="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider opacity-80">
                <v-icon size="15" color="primary">public</v-icon>
                <span>Shared Skins (Server)</span>
              </div>
              <span class="text-[11px] opacity-60">{{ sharedSkins.length }}</span>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
              <button
                v-for="skin in sharedSkins"
                :key="skin.id"
                type="button"
                :data-testid="`shared-skin-${skin.id}`"
                class="flex flex-col gap-1 rounded-xl border border-slate-300/70 bg-slate-100/80 dark:border-white/10 dark:bg-white/[0.03] p-2.5 text-left transition-all hover:border-sky-500/50 hover:bg-slate-200/70 dark:hover:border-sky-400/50 dark:hover:bg-white/[0.07] cursor-pointer"
                @click="onUseSharedSkin(skin)"
              >
                <div class="flex items-center gap-2">
                  <v-icon size="16" color="primary">face</v-icon>
                  <span class="truncate text-xs font-semibold">{{ skin.name }}</span>
                </div>
                <div class="truncate text-[10px] text-sky-600 dark:text-sky-400/90">
                  by {{ skin.uploadedBy || 'Player' }}
                </div>
              </button>
            </div>
          </div>
        </div>
        </template>
        </template>
      </div>
    </v-card>
  </v-dialog>
</template>

<script lang="ts" setup>
import PlayerCape from '@/components/PlayerCape.vue'
import SkinStanceSelector from '@/components/SkinStanceSelector.vue'
import SkinView from '@/components/SkinView.vue'
import UserSkinCard from '@/components/UserSkinCard.vue'
import { getDropFilePaths } from '@/composables/dropHandler'
import { useLocaleError } from '@/composables/error'
import { useNotifier } from '@/composables/notifier'
import { useService } from '@/composables/service'
import { SkinLibraryItem, useUserSkinLibrary } from '@/composables/userSkinLibrary'
import { isAnimatedCapeUrl, useFrostCosmetics, type SavedSkinItem } from '@/composables/frostCosmetics'
import { toStaticCapePngDataUrl } from '@/composables/animatedCape'
import { UserSkinModel } from '@/composables/userSkin'
import { useSkinAnimation } from '@/composables/userSkinAnimation'
import { AUTHORITY_MICROSOFT, AuthorityMetadata, GameProfileAndTexture, UserProfile, UserServiceKey } from '@xmcl/runtime-api'

const props = defineProps<{
  modelValue: boolean
  user: UserProfile
  profile: GameProfileAndTexture
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: boolean): void
}>()

const { t } = useI18n()
const { activeAnimationOption } = useSkinAnimation()
const { notify } = useNotifier()
const toLocaleError = useLocaleError()
const { customSkins, allSkins, equippedSkinIds, refresh, addSkin, removeSkin, updateSkin, setEquippedSkin, fetchSkinFromUsername } = useUserSkinLibrary()
const { showOpenDialog } = windowController
const { getSupportedAuthorityMetadata } = useService(UserServiceKey)

const skinModel = inject(UserSkinModel)
const canUploadSkin = computed(() => skinModel?.canUploadSkin.value ?? false)

const searchQuery = ref('')
const closetSection = ref<'skins' | 'capes'>('skins')
const capeFileInput = ref<HTMLInputElement | null>(null)
const capeUploadError = ref('')
const {
  wardrobe,
  allCapes,
  sharedSkins,
  activeCapeUrl: frostCapeUrl,
  syncStatus: capeSyncStatus,
  syncError: capeSyncError,
  toggleCape,
  clearEquippedCape,
  addCustomCape,
  removeCustomCape,
  saveSkinToServer,
} = useFrostCosmetics()
const accountCapes = computed(() => props.profile?.capes ?? [])
const uploadedCapes = computed(() => allCapes.value.filter((item) => !item.builtIn))
const capeSyncChipColor = computed(() => {
  if (capeSyncStatus.value === 'synced') return 'success'
  if (capeSyncStatus.value === 'syncing') return 'info'
  if (capeSyncStatus.value === 'offline') return 'warning'
  return 'default'
})
const capeSyncChipLabel = computed(() => {
  if (capeSyncStatus.value === 'synced') return 'Synced'
  if (capeSyncStatus.value === 'syncing') return 'Syncing...'
  if (capeSyncStatus.value === 'offline') return 'Local'
  return ''
})
const modelFilter = ref<'all' | 'classic' | 'slim'>('all')
const previewMotion = ref<'idle' | 'walking' | 'running'>('idle')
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
const selectedSkin = ref<SkinLibraryItem | null>(null)
const isEditorOpen = ref(false)
const editingSkin = ref<SkinLibraryItem | null>(null)
const isUploading = ref(false)
const draftName = ref('')
const draftUrl = ref('')
const draftSlim = ref(false)
const importTab = ref('file')
const urlInput = ref('')
const isFetchingUrl = ref(false)
const loadSkinError = ref('')
const selectedAuthority = ref(AUTHORITY_MICROSOFT)
const authorities = ref<AuthorityMetadata[]>([])
const savingCurrentSkinCount = ref(0)
const currentSkinSaves = new Map<string, Promise<SkinLibraryItem>>()
let selectionRequest = 0

const currentCape = computed(() => frostCapeUrl.value || skinModel?.cape.value)
const authorityItems = computed(() => [
  {
    title: 'Minecraft',
    value: AUTHORITY_MICROSOFT,
    icon: '',
  },
  ...authorities.value
    .filter(metadata => metadata.kind === 'yggdrasil')
    .map(metadata => ({
      title: metadata.authlibInjector?.meta.serverName || new URL(metadata.authority).host,
      value: metadata.authority,
      icon: metadata.favicon || '',
    })),
])
const previewUrl = computed(() => isEditorOpen.value ? draftUrl.value : selectedSkin.value?.url || activeProfileSkinUrl.value || '')
const previewSlim = computed(() => isEditorOpen.value ? draftSlim.value : selectedSkin.value?.slim || false)
const previewName = computed(() => isEditorOpen.value ? draftName.value : selectedSkin.value?.name || '')
const canSaveDraft = computed(() => !!draftUrl.value && !!draftName.value.trim())
const activeProfileSkinUrl = computed(() => (props.profile?.skins ? props.profile.skins.find(s => s.state === 'ACTIVE')?.url : undefined) || props.profile?.textures?.SKIN?.url || '')
const currentSkinDefaultName = computed(() => `${props.profile.name}@${getAuthorityName(props.user.authority)}`)
const currentSkinLegacyName = computed(() => `${props.profile.name}@${props.user.authority}`)
const isSavingCurrentSkin = computed(() => savingCurrentSkinCount.value > 0)
const accountKey = computed(() => `${props.user.id}:${props.profile.id}`)
const activeProfileSlim = computed(() => {
  const active = props.profile?.skins?.find(s => s.state === 'ACTIVE')
  if (active) return active.variant === 'SLIM'
  return props.profile?.textures?.SKIN?.metadata?.model === 'slim'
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

const currentEquippedSkinId = computed(() => {
  if (activeProfileSkinUrl.value) {
    const found = allSkins.value.find(s => isSkinSource(s, activeProfileSkinUrl.value))
    if (found) return found.id
  }
  const equippedSkinId = equippedSkinIds.value[accountKey.value]
  if (equippedSkinId && allSkins.value.some(s => s.id === equippedSkinId)) {
    return equippedSkinId
  }
  return ''
})

const isCurrentlyEquipped = computed(() => {
  if (!selectedSkin.value) return false
  return isItemEquipped(selectedSkin.value)
})

function isItemEquipped(item: SkinLibraryItem): boolean {
  return item.id === currentEquippedSkinId.value
}

const canSaveCurrentToLibrary = computed(() => {
  if (!activeProfileSkinUrl.value || isSavingCurrentSkin.value) return false
  return !customSkins.value.some(s => isSkinSource(s, activeProfileSkinUrl.value) || isCurrentSkinDefault(s))
})

function getAuthorityName(authority: string) {
  if (authority === AUTHORITY_MICROSOFT) return 'mojang'
  if (authority.startsWith('http://') || authority.startsWith('https://')) {
    return new URL(authority).hostname
  }
  return authority.replace(/^x:\/\//, '')
}

function isSkinSource(skin: SkinLibraryItem, source: string) {
  return skin.source === source || skin.url === source
}

function isCurrentSkinDefault(skin: SkinLibraryItem) {
  return skin.name === currentSkinDefaultName.value || skin.name === currentSkinLegacyName.value
}

async function normalizeCurrentSkinName(skin: SkinLibraryItem) {
  if (skin.name === currentSkinLegacyName.value && skin.name !== currentSkinDefaultName.value) {
    return updateSkin(skin.id, { name: currentSkinDefaultName.value })
  }
  return skin
}

watch([() => props.modelValue, accountKey, activeProfileSkinUrl], async ([open]) => {
  const request = ++selectionRequest
  if (!open) return
  loadSkinError.value = ''
  isEditorOpen.value = false
  editingSkin.value = null
  try {
    await refresh()
    if (request !== selectionRequest || !props.modelValue) return
    const active = allSkins.value.find(s => isItemEquipped(s))
    if (active) {
      selectedSkin.value = await normalizeCurrentSkinName(active)
    } else if (activeProfileSkinUrl.value) {
      const saved = await persistCurrentSkin()
      if (saved && request === selectionRequest && props.modelValue) selectedSkin.value = saved
    } else if (allSkins.value.length > 0) {
      selectedSkin.value = allSkins.value[0]
    }
  } catch (e) {
    if (request === selectionRequest) {
      loadSkinError.value = toLocaleError(e)
    }
  }
})

watch([urlInput, selectedAuthority, importTab], () => {
  loadSkinError.value = ''
})

function openAddEditor() {
  editingSkin.value = null
  draftName.value = ''
  draftUrl.value = ''
  draftSlim.value = false
  urlInput.value = ''
  selectedAuthority.value = props.user.authority?.startsWith('http') ? props.user.authority : AUTHORITY_MICROSOFT
  importTab.value = 'file'
  loadSkinError.value = ''
  isEditorOpen.value = true
  void loadAuthorities()
}

async function loadAuthorities() {
  try {
    authorities.value = await getSupportedAuthorityMetadata()
    if (!authorityItems.value.some(item => item.value === selectedAuthority.value)) {
      selectedAuthority.value = AUTHORITY_MICROSOFT
    }
  } catch (e) {
    notify({ level: 'error', title: t('shared.failed'), body: toLocaleError(e) })
  }
}

function onEditItem(item: SkinLibraryItem) {
  editingSkin.value = item
  draftName.value = item.name
  draftUrl.value = item.url
  draftSlim.value = item.slim
  isEditorOpen.value = true
}

function closeEditor() {
  isEditorOpen.value = false
  editingSkin.value = null
  loadSkinError.value = ''
}

function onModelDetected(modelType: 'default' | 'slim') {
  if (isEditorOpen.value && !editingSkin.value && !draftUrl.value.includes('http://launcher/media')) {
    draftSlim.value = modelType === 'slim'
  }
}

function onSkinLoadError() {
  loadSkinError.value = t('userSkin.invalidImage')
}

async function pickFile() {
  const { filePaths } = await showOpenDialog({
    title: t('userSkin.importFile'),
    filters: [{ extensions: ['png'], name: 'PNG Images' }],
  })
  if (filePaths?.[0]) setFileSkin(filePaths[0])
}

function onDropFile(event: DragEvent) {
  if (!event.dataTransfer) return
  const [filePath] = getDropFilePaths(event.dataTransfer.files)
  if (filePath?.toLowerCase().endsWith('.png')) setFileSkin(filePath)
}

function setFileSkin(filePath: string) {
  loadSkinError.value = ''
  draftUrl.value = `http://launcher/media?path=${filePath}`
  if (!draftName.value) {
    draftName.value = filePath.split(/[/\\]/).pop()?.replace(/\.png$/i, '') || 'Skin'
  }
}

async function fetchFromUrl() {
  const input = urlInput.value.trim()
  if (!input) return
  loadSkinError.value = ''
  isFetchingUrl.value = true
  try {
    if (input.startsWith('http://') || input.startsWith('https://')) {
      draftUrl.value = input
      if (!draftName.value) draftName.value = 'Web Skin'
    } else {
      const resolved = await fetchSkinFromUsername(input, selectedAuthority.value)
      draftUrl.value = resolved.url
      draftSlim.value = resolved.slim
      if (!draftName.value) draftName.value = `${input}@${getAuthorityName(selectedAuthority.value)}`
    }
  } catch (e) {
    loadSkinError.value = toLocaleError(e)
  } finally {
    isFetchingUrl.value = false
  }
}

async function onDeleteItem(item: SkinLibraryItem) {
  try {
    await removeSkin(item.id)
    if (selectedSkin.value?.id === item.id) {
      selectedSkin.value = allSkins.value[0] || null
    }
  } catch (e) {
    notify({ level: 'error', title: t('userSkin.skinDeleteFailed'), body: toLocaleError(e) })
  }
}

async function saveDraft(equipImmediately: boolean) {
  if (!canSaveDraft.value) return
  try {
    if (editingSkin.value) {
      const updated = await updateSkin(editingSkin.value.id, { name: draftName.value.trim(), slim: draftSlim.value })
      selectedSkin.value = updated
      void saveSkinToServer({ id: updated.id, name: updated.name, url: updated.url, slim: updated.slim }, false)
      notify({ level: 'success', title: t('userSkin.skinUpdated') })
    } else {
      const created = await addSkin({ name: draftName.value.trim(), url: draftUrl.value, slim: draftSlim.value })
      selectedSkin.value = created
      void saveSkinToServer({ id: created.id, name: created.name, url: created.url, slim: created.slim }, equipImmediately)
      if (equipImmediately) {
        await equipSelectedSkin(created)
      }
    }
    closeEditor()
  } catch (e) {
    if (editingSkin.value) {
      notify({ level: 'error', title: t('userSkin.saveFailed'), body: toLocaleError(e) })
    } else {
      loadSkinError.value = toLocaleError(e)
    }
  }
}

async function onUseSharedSkin(skin: SavedSkinItem) {
  try {
    const existing = customSkins.value.find((s) => s.url === skin.url)
    const target = existing ?? await addSkin({ name: skin.name, url: skin.url, slim: skin.slim })
    selectedSkin.value = target
    await equipSelectedSkin(target)
  } catch (e) {
    loadSkinError.value = toLocaleError(e)
  }
}

async function persistCurrentSkin() {
  const url = activeProfileSkinUrl.value
  const name = currentSkinDefaultName.value
  const slim = activeProfileSlim.value
  if (!url) return undefined
  const existing = customSkins.value.find(s => isSkinSource(s, url) || isCurrentSkinDefault(s))
  if (existing) return normalizeCurrentSkinName(existing)

  const saving = currentSkinSaves.get(url)
  if (saving) return saving

  const promise = addSkin({ name, url, slim })
  currentSkinSaves.set(url, promise)
  savingCurrentSkinCount.value++
  try {
    return await promise
  } finally {
    currentSkinSaves.delete(url)
    savingCurrentSkinCount.value--
  }
}

async function saveCurrentToLibrary() {
  try {
    const saved = await persistCurrentSkin()
    if (saved) selectedSkin.value = saved
  } catch (e) {
    loadSkinError.value = toLocaleError(e)
  }
}

async function exportSelectedSkin() {
  if (!selectedSkin.value) return
  const { showSaveDialog } = windowController
  const fileName = selectedSkin.value.name.replace(/[<>:"/\\|?*]/g, '_')
  const { filePath } = await showSaveDialog({
    title: t('userSkin.saveTitle'),
    defaultPath: `${fileName}.png`,
    filters: [{ extensions: ['png'], name: 'PNG Images' }],
  })
  if (filePath && skinModel?.exportTo) {
    try {
      await skinModel.exportTo({ path: filePath, url: selectedSkin.value.url })
      notify({ level: 'success', title: t('userSkin.saveSuccess') })
    } catch (e) {
      notify({
        level: 'error',
        title: t('userSkin.saveFailed'),
        body: toLocaleError(e),
      })
    }
  }
}

async function equipSelectedSkin(targetSkin?: SkinLibraryItem) {
  const item = targetSkin || selectedSkin.value
  if (!item || !item.url || !skinModel) return
  isUploading.value = true
  try {
    skinModel.skin.value = item.url
    skinModel.slim.value = item.slim
    await skinModel.save()
    await setEquippedSkin(accountKey.value, item.id)
    selectedSkin.value = item
  } catch (e) {
    notify({
      level: 'error',
      title: t('userSkin.uploadFailed'),
      body: toLocaleError(e),
    })
  } finally {
    isUploading.value = false
  }
}

function onEquipItem(item: SkinLibraryItem) {
  selectedSkin.value = item
  equipSelectedSkin(item)
}

const MAX_CAPE_BYTES = 650 * 1024

function triggerCapeUpload() {
  capeUploadError.value = ''
  capeFileInput.value?.click()
}

function processCapeFile(file: File | undefined) {
  if (!file) return
  const lower = file.name.toLowerCase()
  const isPng = file.type === 'image/png' || lower.endsWith('.png')
  const isGif = file.type === 'image/gif' || lower.endsWith('.gif')
  if (!isPng && !isGif) {
    capeUploadError.value = t('userCape.invalidFormat')
    return
  }
  if (file.size > MAX_CAPE_BYTES) {
    capeUploadError.value = t('userCape.invalidSize')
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

async function syncCustomCapeToProfile(capeSourceUrl: string | undefined) {
  if (!skinModel || !skinModel.canUploadCape.value || props.user.authority === AUTHORITY_MICROSOFT) {
    return
  }
  try {
    const staticPng = capeSourceUrl ? await toStaticCapePngDataUrl(capeSourceUrl) : undefined
    skinModel.cape.value = staticPng
    await skinModel.save()
  } catch {
    // Non-fatal: Frost wardrobe still holds the equipped cape
  }
}

async function onToggleCustomCape(capeId: string) {
  await toggleCape(capeId)
  await syncCustomCapeToProfile(frostCapeUrl.value)
}

async function onDeleteCustomCape(capeId: string) {
  await removeCustomCape(capeId)
  if (!frostCapeUrl.value) {
    await syncCustomCapeToProfile(undefined)
  }
}

function onCapeFileSelected(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  processCapeFile(file)
}

function onCapeDrop(event: DragEvent) {
  const file = event.dataTransfer?.files?.[0]
  processCapeFile(file)
}

async function selectAccountCape(url: string | undefined) {
  capeUploadError.value = ''
  try {
    await clearEquippedCape()
    if (!skinModel) return
    skinModel.cape.value = url
    await skinModel.save()
  } catch (e) {
    notify({
      level: 'error',
      title: t('userSkin.uploadFailed'),
      body: toLocaleError(e),
    })
  }
}
</script>

<style scoped>
.skin-library-dialog {
  background: rgba(var(--v-theme-surface), 0.9);
  border-color: rgba(56, 189, 248, 0.28) !important;
  backdrop-filter: blur(24px) saturate(180%);
  box-shadow: 0 24px 60px -12px rgba(0, 0, 0, 0.65), 0 0 36px rgba(56, 189, 248, 0.16);
}

.closet-preview-pane {
  background: linear-gradient(180deg, rgba(var(--v-theme-on-surface), 0.05) 0%, rgba(var(--v-theme-on-surface), 0.02) 100%);
  border-color: rgba(56, 189, 248, 0.16) !important;
}

.closet-preview-aurora {
  position: absolute;
  top: -30px;
  left: -15%;
  right: -15%;
  height: 320px;
  background: radial-gradient(
    circle at 50% 45%,
    color-mix(in srgb, var(--closet-stance-accent, #38bdf8) 22%, transparent) 0%,
    rgba(56, 189, 248, 0.08) 48%,
    transparent 74%
  );
  filter: blur(28px);
  transition: background 0.45s ease;
}

.closet-preview-chip {
  background: rgba(var(--v-theme-surface), 0.55);
  border: 1px solid rgba(var(--v-theme-on-surface), 0.12);
  backdrop-filter: blur(8px);
}

.closet-3d-stage {
  background: radial-gradient(
    circle at 50% 56%,
    color-mix(in srgb, var(--closet-stance-accent, #38bdf8) 14%, rgba(var(--v-theme-on-surface), 0.07)) 0%,
    rgba(var(--v-theme-on-surface), 0.03) 70%,
    transparent 100%
  );
  border: 1px solid rgba(56, 189, 248, 0.16);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1);
}

.closet-stage-halo {
  position: absolute;
  top: 48%;
  left: 50%;
  transform: translate(-50%, -50%);
  width: 210px;
  height: 210px;
  border-radius: 50%;
  background: radial-gradient(
    circle,
    color-mix(in srgb, var(--closet-stance-accent, #38bdf8) 28%, transparent) 0%,
    transparent 70%
  );
  filter: blur(24px);
  transition: background 0.45s ease;
}

.closet-stage-pedestal {
  position: absolute;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  width: 140px;
  height: 22px;
  border-radius: 50%;
  background: radial-gradient(
    ellipse at center,
    color-mix(in srgb, var(--closet-stance-accent, #38bdf8) 40%, transparent) 0%,
    rgba(56, 189, 248, 0.1) 58%,
    transparent 80%
  );
  border: 1px solid color-mix(in srgb, var(--closet-stance-accent, #38bdf8) 48%, rgba(255, 255, 255, 0.22));
  box-shadow: 0 0 20px color-mix(in srgb, var(--closet-stance-accent, #38bdf8) 34%, transparent);
}

.closet-motion-toggle {
  background: rgba(var(--v-theme-surface), 0.78);
  border: 1px solid rgba(14, 165, 233, 0.28);
  backdrop-filter: blur(10px);
}

.closet-selected-meta {
  background: rgba(var(--v-theme-on-surface), 0.04);
  border-color: rgba(56, 189, 248, 0.18) !important;
}

.equip-cta-btn--equipped.v-btn--disabled {
  opacity: 0.85 !important;
  color: #34d399 !important;
}

.closet-gallery-pane {
  background: rgba(var(--v-theme-surface), 0.55);
}

.closet-header-emblem {
  background: linear-gradient(135deg, rgba(var(--v-theme-primary), 0.24), rgba(56, 189, 248, 0.12));
  border: 1px solid rgba(var(--v-theme-primary), 0.35);
  box-shadow: 0 4px 16px rgba(56, 189, 248, 0.18);
}

.closet-filter-pills {
  background: rgba(var(--v-theme-on-surface), 0.04);
  border-color: rgba(var(--v-theme-on-surface), 0.1) !important;
}

.closet-count-pill {
  background: rgba(var(--v-theme-primary), 0.1);
  border-color: rgba(var(--v-theme-primary), 0.25) !important;
}

.file-drop-zone {
  background: rgba(var(--v-theme-surface), 0.55);
}

.authority-select {
  width: 190px;
}

.closet-cape-thumb {
  width: 34px;
  height: 54px;
}

.closet-cape-scale-wrapper {
  width: 80px;
  height: 128px;
  transform: scale(0.425);
  transform-origin: top left;
}
</style>
