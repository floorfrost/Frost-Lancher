<template>
    <SettingItemSelect
      v-model="darkModel"
      :title="t('setting.darkTheme')"
      :description="t('setting.darkThemeDescription')"
      :items="themes"
    />
    <div class="color-theme-row">
      <div class="color-theme-row__reset">
        <v-tooltip color="warning" location="end">
          <template #activator="{ props: tooltipProps }">
            <v-btn icon variant="text" v-bind="tooltipProps" @click="resetToDefault">
              <v-icon> restore </v-icon>
            </v-btn>
          </template>
          {{ t('setting.resetToDefault') }}
        </v-tooltip>
      </div>

      <div class="color-theme-row__text">
        <div class="color-theme-row__title">
          {{ t('setting.colorTheme.name') }}
        </div>
        <div class="color-theme-row__subtitle">
          {{ t('setting.colorTheme.description') }}
        </div>
      </div>

      <div class="color-theme-row__colors">
        <SettingAppearanceColor
          v-model="appBarColor"
          v-model:blur="blurAppBar"
          has-blur
          :text="t('setting.colorTheme.appBarColor')"
        />
        <SettingAppearanceColor
          v-model="sideBarColor"
          v-model:blur="blurSidebar"
          has-blur
          :text="t('setting.colorTheme.sideBarColor')"
        />
        <SettingAppearanceColor
          v-model="primaryColor"
          :text="t('setting.colorTheme.primaryColor')"
        />
        <SettingAppearanceColor
          v-model="cardColor"
          v-model:blur="blurCard"
          has-blur
          :text="t('setting.colorTheme.cardColor')"
        />
        <SettingAppearanceColor
          v-if="!hideBackground"
          v-model="backgroundColor"
          v-model:blur="blur"
          has-blur
          :text="t('setting.colorTheme.backgroundColor')"
        />
        <SettingAppearanceColor
          v-model="warningColor"
          :text="t('setting.colorTheme.warningColor')"
        />
        <SettingAppearanceColor v-model="errorColor" :text="t('setting.colorTheme.errorColor')" />
      </div>
    </div>
    <template v-if="!hideBackground">
    <v-divider v-if="!props.dense" class="my-3" />
    <SettingItemSelect
      v-model="backgroundType"
      :title="t('setting.backgroundType')"
      :description="t('setting.backgroundTypeDescription')"
      :items="backgroundTypes"
    />
    <v-divider v-if="!props.dense" class="my-3" />
    <SettingItemCheckbox
      v-model="backgroundColorOverlay"
      :title="t('setting.backgroundColorAbove')"
      :description="t('setting.backgroundColorAboveDescription')"
    />
    <v-divider v-if="!props.dense" class="my-3" />
    <SettingItemSelect
      v-if="backgroundType === 'particle'"
      v-model="particleMode"
      :title="t('setting.particleMode.name')"
      :description="t('setting.particleModeDescription')"
      :items="particleModes"
    />
    <v-divider v-if="!props.dense && backgroundType === 'particle'" class="my-3" />
    <SettingItem
      v-if="backgroundType === 'image'"
      :title="t('setting.backgroundImage')"
      :description="t('setting.backgroundImageDescription')"
      long-action
    >
      <template #action>
        <v-btn
          v-shared-tooltip="() => t('setting.useDesktopBackground')"
          icon
          variant="text"
          class="mr-2"
          :loading="settingDesktopBackground"
          @click="applyDesktopBackground"
        >
          <v-icon>wallpaper</v-icon>
        </v-btn>
        <v-select
          v-model="backgroundImageFit"
          class="mr-4 w-40"
          variant="outlined"
          density="compact"
          hide-details
          item-title="text"
          item-value="value"
          :label="t('setting.backgroundImageFit.name')"
          :items="backgroundImageFits"
        />
        <v-btn variant="outlined" class="mr-2" @click="openPresetPicker">
          <v-icon start size="small">collections</v-icon>
          25 Biome Presets
        </v-btn>
        <v-btn variant="outlined" class="mr-2" :disabled="!backgroundImage" @click="clearImage">
          {{ t('setting.backgroundImageClear') }}
        </v-btn>
        <v-menu open-on-hover close-delay="100">
          <template #activator="{ props: activatorProps }">
            <v-btn variant="outlined" v-bind="activatorProps" @click="selectImage">
              {{ t('setting.select') }}
            </v-btn>
          </template>
          <v-list density="compact">
            <v-list-item @click="showImageUrlDialog = true">
              <template #prepend>
                <v-icon>link</v-icon>
              </template>
              <v-list-item-title>{{ t('setting.enterUrl') }}</v-list-item-title>
            </v-list-item>
          </v-list>
        </v-menu>
      </template>
    </SettingItem>
    <v-divider v-if="!props.dense && backgroundType === 'image'" class="my-3" />
    <div v-if="backgroundType === 'video'">
      <SettingItem
        :title="t('setting.backgroundVideo')"
        :description="t('setting.backgroundVideoDescription')"
        long-action
      >
        <template #action>
          <v-select
            v-model="backgroundImageFit"
            class="mr-3 w-36"
            variant="outlined"
            density="compact"
            hide-details
            item-title="text"
            item-value="value"
            :label="t('setting.backgroundImageFit.name')"
            :items="backgroundImageFits"
          />
          <v-btn variant="outlined" class="mr-2" :disabled="!backgroundImage" @click="clearVideo">
            {{ t('setting.backgroundImageClear') }}
          </v-btn>
          <v-btn variant="outlined" class="mr-2" @click="switchToImageBackground">
            <v-icon start size="small">image</v-icon>
            {{ t('setting.backgroundVideoSwitchToImage') }}
          </v-btn>
          <v-menu open-on-hover close-delay="100">
            <template #activator="{ props: activatorProps }">
              <v-btn variant="outlined" color="primary" v-bind="activatorProps" @click="selectVideo">
                {{ t('setting.select') }}
              </v-btn>
            </template>
            <v-list density="compact">
              <v-list-item @click="showVideoUrlDialog = true">
                <template #prepend>
                  <v-icon>link</v-icon>
                </template>
                <v-list-item-title>{{ t('setting.enterUrl') }}</v-list-item-title>
              </v-list-item>
            </v-list>
          </v-menu>
        </template>
      </SettingItem>

      <!-- Side-by-side Background Video Preview Carousel -->
      <div class="bg-video-carousel-shell px-4 pb-3" data-testid="bg-video-carousel">
        <v-btn
          data-testid="bg-video-carousel-prev"
          icon
          variant="tonal"
          size="small"
          class="bg-video-carousel__arrow"
          :disabled="!canScrollLeft"
          :aria-label="t('setting.backgroundVideoScrollPrev')"
          @click="scrollVideoCarousel(-1)"
        >
          <v-icon>chevron_left</v-icon>
        </v-btn>

        <div
          ref="videoCarouselRef"
          data-testid="bg-video-carousel-track"
          class="bg-video-carousel__track"
          @scroll="updateCarouselScrollState"
        >
          <!-- Box 1: Default / Normal Background Video -->
          <div
            data-testid="bg-video-card-default"
            role="button"
            tabindex="0"
            class="bg-video-box"
            :class="{ 'bg-video-box--active': !activeCustomVideoUrl }"
            @click="selectDefaultVideo"
            @keydown.enter.prevent="selectDefaultVideo"
            @keydown.space.prevent="selectDefaultVideo"
          >
            <div class="bg-video-box__media">
              <video
                :src="defaultBgVideo"
                :poster="bgPoster"
                autoplay
                loop
                muted
                playsinline
                preload="metadata"
                class="bg-video-box__video"
              />
              <span v-if="!activeCustomVideoUrl" class="bg-video-box__badge">
                {{ t('setting.backgroundVideoActive') }}
              </span>
            </div>
            <div class="bg-video-box__footer">
              <div class="bg-video-box__title truncate">
                {{ t('setting.backgroundVideoDefault') }}
              </div>
              <span class="bg-video-box__meta">bg1.mp4</span>
            </div>
          </div>

          <!-- Boxes 2..N: Custom Background Video Previews -->
          <div
            v-for="entry in customVideoEntries"
            :key="entry.media.url"
            data-testid="bg-video-card-custom"
            role="button"
            tabindex="0"
            class="bg-video-box"
            :class="{ 'bg-video-box--active': activeCustomVideoUrl === entry.media.url }"
            @click="selectCustomVideoEntry(entry)"
            @keydown.enter.prevent="selectCustomVideoEntry(entry)"
            @keydown.space.prevent="selectCustomVideoEntry(entry)"
          >
            <div class="bg-video-box__media">
              <video
                :src="entry.media.url"
                :poster="bgPoster"
                autoplay
                loop
                muted
                playsinline
                preload="metadata"
                class="bg-video-box__video"
              />
              <span v-if="activeCustomVideoUrl === entry.media.url" class="bg-video-box__badge">
                {{ t('setting.backgroundVideoActive') }}
              </span>
              <v-btn
                data-testid="bg-video-card-remove"
                icon
                size="x-small"
                variant="flat"
                class="bg-video-box__remove"
                :aria-label="t('shared.delete')"
                @click.stop="removeCustomVideoEntry(entry.media.url)"
              >
                <v-icon size="14">close</v-icon>
              </v-btn>
            </div>
            <div class="bg-video-box__footer">
              <div class="bg-video-box__title truncate" :title="entry.name">
                {{ entry.name }}
              </div>
              <span class="bg-video-box__meta truncate">{{ entry.media.mimeType }}</span>
            </div>
          </div>

          <!-- Add / Select Custom Video or Image Box -->
          <div
            data-testid="bg-video-card-add"
            class="bg-video-box bg-video-box--add"
            role="button"
            tabindex="0"
            @click="selectVideo"
            @keydown.enter.prevent="selectVideo"
            @keydown.space.prevent="selectVideo"
          >
            <div class="bg-video-box__add-stage">
              <v-icon size="28" color="primary">video_call</v-icon>
              <span class="bg-video-box__add-title">{{ t('setting.backgroundVideoAddCustom') }}</span>
              <span class="bg-video-box__add-hint">{{ t('setting.backgroundVideoCustomHint') }}</span>
            </div>
            <div class="bg-video-box__add-actions" @click.stop>
              <v-btn size="x-small" variant="tonal" color="primary" @click="selectVideo">
                {{ t('setting.select') }}
              </v-btn>
              <v-btn size="x-small" variant="text" @click="showVideoUrlDialog = true">
                URL
              </v-btn>
              <v-btn size="x-small" variant="text" @click="switchToImageBackground">
                {{ t('setting.backgroundTypes.image') }}
              </v-btn>
            </div>
          </div>
        </div>

        <v-btn
          data-testid="bg-video-carousel-next"
          icon
          variant="tonal"
          size="small"
          class="bg-video-carousel__arrow"
          :disabled="!canScrollRight"
          :aria-label="t('setting.backgroundVideoScrollNext')"
          @click="scrollVideoCarousel(1)"
        >
          <v-icon>chevron_right</v-icon>
        </v-btn>
      </div>
    </div>
    <v-divider v-if="!props.dense && backgroundType === 'video'" class="my-3" />
    <SettingItem
      v-if="backgroundType === BackgroundType.VIDEO"
      :title="t('setting.backgroundVideoVolume')"
      :description="t('setting.backgroundVideoVolumeDescription')"
      long-action
    >
      <template #action>
        <v-slider
          v-model="volume"
          step="0.01"
          :min="0"
          :max="1"
          density="compact"
          hide-details
          class="min-w-60"
        />
      </template>
    </SettingItem>
    <v-divider v-if="!props.dense && backgroundType === BackgroundType.VIDEO" class="my-3" />
    </template>
    <SettingItem :title="t('setting.backgroundMusic')" long-action>
      <template #action>
        <v-menu :disabled="backgroundMusic.length === 0">
          <template #activator="{ props: activatorProps }">
            <v-btn
              variant="outlined"
              class="mr-2"
              :disabled="backgroundMusic.length === 0"
              v-bind="activatorProps"
            >
              {{ t('setting.viewBackgroundMusic') }}
            </v-btn>
          </template>
          <v-list density="compact" lines="two">
            <v-list-item v-for="(m, i) of backgroundMusic" :key="m.url" @click="viewMusic(m.url)">
              <v-list-item-title>{{ getBackgroundMusicDisplayName(m.url) }}</v-list-item-title>
              <v-list-item-subtitle>{{ m.mimeType }}</v-list-item-subtitle>
              <template #append>
                <v-btn icon variant="outlined" @click.stop="removeMusic(i)">
                  <v-icon color="error">delete</v-icon>
                </v-btn>
              </template>
            </v-list-item>
          </v-list>
        </v-menu>
        <v-menu open-on-hover close-delay="100">
          <template #activator="{ props: activatorProps }">
            <v-btn variant="outlined" v-bind="activatorProps" @click="selectMusic">
              {{ t('setting.select') }}
            </v-btn>
          </template>
          <v-list density="compact">
            <v-list-item @click="showMusicUrlDialog = true">
              <template #prepend>
                <v-icon>link</v-icon>
              </template>
              <v-list-item-title>{{ t('setting.enterUrl') }}</v-list-item-title>
            </v-list-item>
          </v-list>
        </v-menu>
      </template>
    </SettingItem>
    <v-divider v-if="!props.dense" class="my-3" />
    <SettingItem
      :title="t('setting.themeBorderRadius')"
      :description="t('setting.themeBorderRadiusDescription')"
    >
      <template #action>
        <v-switch
          v-model="borderRadiusEnabled"
          color="primary"
          hide-details
          density="compact"
        />
      </template>
    </SettingItem>
    <v-divider v-if="!props.dense" class="my-3" />
    <SettingItem
      :title="t('setting.themeFont')"
      :description="t('setting.themeFontDescription')"
      long-action
    >
      <template #action>
        <div class="flex flex-grow-0 gap-1 mr-2 items-center">
          <v-btn-toggle v-model="fontDelta" mandatory density="compact">
            <v-btn min-width="40">1px</v-btn>
            <v-btn min-width="40">0.1px</v-btn>
          </v-btn-toggle>
          <v-btn icon size="small" variant="text" @click="onFontSizeDecrease">
            <v-icon>text_decrease</v-icon>
          </v-btn>
          <v-text-field
            :model-value="`${Math.round(fontSize * 10) / 10}px`"
            readonly
            class="max-w-20 w-20"
            variant="outlined"
            density="compact"
            hide-details
          />
          <v-btn icon size="small" variant="text" @click="onFontSizeIncrease">
            <v-icon>text_increase</v-icon>
          </v-btn>
        </div>
        <v-menu open-on-hover close-delay="100">
          <template #activator="{ props: activatorProps }">
            <v-btn variant="outlined" class="mr-2" v-bind="activatorProps" @click="onSelectFont">
              {{ t('setting.themeSelectFont') }}
            </v-btn>
          </template>
          <v-list density="compact">
            <v-list-item @click="showFontUrlDialog = true">
              <template #prepend>
                <v-icon>link</v-icon>
              </template>
              <v-list-item-title>{{ t('setting.enterUrl') }}</v-list-item-title>
            </v-list-item>
          </v-list>
        </v-menu>
        <v-btn variant="outlined" @click="onRevertFont">
          {{ t('setting.themeResetFont') }}
        </v-btn>
      </template>
    </SettingItem>
    <v-divider v-if="!props.dense" class="my-3" />
    <SettingItem
      :title="t('setting.customCss.title')"
      :description="t('setting.customCss.advancedDescription')"
    >
      <template #action>
        <v-btn
          v-if="!props.instancePath && developerMode"
          variant="outlined"
          size="small"
          class="mr-2"
          prepend-icon="smart_toy"
          :title="t('setting.customCss.openInDialog')"
          @click="openAssistant"
        >
          {{ t('setting.customCss.assistantTitle') }}
        </v-btn>
        <v-switch
          :model-value="cssEnabled"
          color="primary"
          hide-details
          density="compact"
          :aria-label="t('setting.customCss.title')"
          data-testid="custom-css-global-toggle"
          @update:model-value="onToggleCss"
        />
      </template>
    </SettingItem>
    <CustomCssEditor
      v-if="cssEnabled"
      :css="cssContent"
      @update:css="saveCss"
    />
    <v-divider v-if="!props.dense" class="my-3" />
    <SettingItem :title="t('setting.themeShare')" :description="t('setting.themeShareDescription')">
      <template #action>
        <v-btn variant="outlined" class="mr-2" @click="onExportTheme">
          {{ t('setting.themeExport') }}
        </v-btn>
        <v-btn variant="outlined" @click="onImportTheme">
          {{ t('setting.themeImport') }}
        </v-btn>
      </template>
    </SettingItem>

    <template v-if="!hideBackground">
    <!-- Image URL Dialog -->
    <v-dialog v-model="showImageUrlDialog" max-width="500">
      <v-card :title="t('setting.backgroundImageUrl')">
        <v-card-text>
          <v-text-field
            v-model="imageUrlInput"
            autofocus
            variant="filled"
            :label="t('setting.backgroundImageUrlPlaceholder')"
            @keydown.enter="applyImageUrl"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="showImageUrlDialog = false" variant="outlined">
            {{ t('shared.cancel') }}
          </v-btn>
          <v-btn
            color="primary"
            :disabled="!imageUrlInput"
            @click="applyImageUrl"
            variant="outlined"
          >
            {{ t('shared.ok') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- 25 Biome Preset Background Picker Dialog -->
    <v-dialog v-model="showPresetDialog" max-width="760">
      <div class="rounded-2xl border border-white/12 bg-[#151c22] p-5 text-[var(--frost-text)] shadow-2xl">
        <div class="flex items-center justify-between gap-3 mb-4">
          <div class="flex items-center gap-2.5">
            <v-icon color="primary" size="22">wallpaper</v-icon>
            <div>
              <div class="text-base font-bold">
                Choose Biome Background (25 Presets)
              </div>
              <div class="text-xs opacity-65">
                Royalty-free cubic voxel landscapes bundled with Frost Launcher
              </div>
            </div>
          </div>
          <v-btn icon variant="text" size="small" @click="showPresetDialog = false">
            <v-icon>close</v-icon>
          </v-btn>
        </div>

        <InstanceBackgroundPicker
          v-model="draftPresetChoice"
          :instance-name-preview="props.instancePath ? 'Instance Background' : 'Frost Launcher'"
          :allow-auto="false"
          :allow-global="false"
        />

        <div class="mt-4 flex justify-end gap-2">
          <v-btn variant="text" @click="showPresetDialog = false">
            {{ t('shared.cancel') }}
          </v-btn>
          <v-btn
            color="primary"
            variant="flat"
            @click="applyPickedPreset"
          >
            {{ t('modified.save') }}
          </v-btn>
        </div>
      </div>
    </v-dialog>

    <!-- Video URL Dialog -->
    <v-dialog v-model="showVideoUrlDialog" max-width="500">
      <v-card :title="t('setting.backgroundVideoUrl')">
        <v-card-text>
          <v-text-field
            v-model="videoUrlInput"
            autofocus
            variant="filled"
            :label="t('setting.backgroundVideoUrlPlaceholder')"
            @keydown.enter="applyVideoUrl"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="showVideoUrlDialog = false" variant="outlined">
            {{ t('shared.cancel') }}
          </v-btn>
          <v-btn
            color="primary"
            :disabled="!videoUrlInput"
            @click="applyVideoUrl"
            variant="outlined"
          >
            {{ t('shared.ok') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
    </template>

    <!-- Music URL Dialog -->
    <v-dialog v-model="showMusicUrlDialog" max-width="500">
      <v-card :title="t('setting.backgroundMusicUrl')">
        <v-card-text>
          <v-text-field
            v-model="musicUrlInput"
            autofocus
            variant="filled"
            :label="t('setting.backgroundMusicUrlPlaceholder')"
            @keydown.enter="applyMusicUrl"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="showMusicUrlDialog = false" variant="outlined">
            {{ t('shared.cancel') }}
          </v-btn>
          <v-btn
            color="primary"
            :disabled="!musicUrlInput"
            @click="applyMusicUrl"
            variant="outlined"
          >
            {{ t('shared.ok') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- Font URL Dialog -->
    <v-dialog v-model="showFontUrlDialog" max-width="500">
      <v-card :title="t('setting.themeFontUrl')">
        <v-card-text>
          <v-text-field
            v-model="fontUrlInput"
            autofocus
            variant="filled"
            :label="t('setting.themeFontUrlPlaceholder')"
            @keydown.enter="applyFontUrl"
          />
        </v-card-text>
        <v-card-actions>
          <v-spacer />
          <v-btn @click="showFontUrlDialog = false" variant="outlined">
            {{ t('shared.cancel') }}
          </v-btn>
          <v-btn color="primary" :disabled="!fontUrlInput" @click="applyFontUrl" variant="outlined">
            {{ t('shared.ok') }}
          </v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
</template>
<script lang="ts" setup>
import defaultBgVideo from '@/assets/bg1.mp4'
import bgPoster from '@/assets/bg_fallback.jpg'
import CustomCssEditor from '@/components/CustomCssEditor.vue'
import InstanceBackgroundPicker from '@/components/InstanceBackgroundPicker.vue'
import SettingItem from '@/components/SettingItem.vue'
import SettingItemCheckbox from '@/components/SettingItemCheckbox.vue'
import SettingItemSelect from '@/components/SettingItemSelect.vue'
import { useAgentChatOpen } from '@/composables/agentChat'
import {
  type InstanceBackgroundChoice,
  createPresetMediaData,
  getPresetIdFromUri,
  invalidateInstanceBackgroundCache,
} from '@/composables/instanceBackgroundPresets'
import { kCustomCss } from '@/composables/customCss'
import { kEnvironment } from '@/composables/environment'
import { kInstanceTheme } from '@/composables/instanceTheme'
import { useRenderPause } from '@/composables/renderPause'
import { useService } from '@/composables/service'
import { kSettingsState } from '@/composables/setting'
import { BackgroundType, UIThemeDataV1, getBackgroundMusicDisplayName, useThemeWritter } from '@/composables/theme'
import { injection } from '@/util/inject'
import { MediaData, ThemeServiceKey } from '@xmcl/runtime-api'
import { useLocalStorage } from '@vueuse/core'
import SettingAppearanceColor from '@/components/SettingAppearanceColor.vue'
import { vSharedTooltip } from '@/directives/sharedTooltip'

const props = defineProps<{
  theme: UIThemeDataV1
  /**
   * If provided, media files will be stored under the instance's theme folder.
   * This keeps instance theme media separate from global theme media.
   */
  instancePath?: string

  dense?: boolean

  hideBackground?: boolean
}>()
const { showOpenDialog, showSaveDialog } = windowController
const { t } = useI18n()
const env = injection(kEnvironment)

// Default folder to open in the font picker: the OS system font directory.
const defaultFontFolder = computed(() => {
  switch (env.value?.os) {
    case 'windows':
      return 'C:\\Windows\\Fonts'
    case 'osx':
      return '/System/Library/Fonts'
    case 'linux':
      return '/usr/share/fonts'
    default:
      return undefined
  }
})

const emit = defineEmits<{
  (e: 'save'): void
}>()
const {
  backgroundMusic,
  backgroundImage,
  setBackgroundImage,
  setBackgroundImageUrl,
  setBackgroundToDesktop,
  selectBackgroundMedia,
  addBackgroundVideo,
  addBackgroundVideoUrl,
  removeSavedMedia,
  clearBackgroundImage,
  exportTheme,
  importTheme,
  resetToDefault,
  setFont,
  setFontUrl,
  resetFont,
  removeMusic,
  addMusic,
  addMusicUrl,
  appBarColor,
  sideBarColor,
  primaryColor,
  cardColor,
  backgroundColor,
  warningColor,
  errorColor,
  blurAppBar,
  blurSidebar,
  blurCard,
  blur,
  backgroundColorOverlay,
  backgroundType,
  particleMode,
  backgroundImageFit,
  volume,
  fontSize,
  borderRadiusEnabled,
  dark,
} = useThemeWritter(
  computed(() => props.theme),
  () => emit('save'),
  { instancePath: props.instancePath },
)

// When switching to an image/video background, enable the color overlay and
// cap the background color's alpha at 75% so the media stays visible underneath.
watch(backgroundType, (type) => {
  if (type !== BackgroundType.IMAGE && type !== BackgroundType.VIDEO) return
  if (!backgroundColorOverlay.value) {
    backgroundColorOverlay.value = true
  }
  // When the user first switches to an image background and nothing has been
  // set before, default to the current OS desktop wallpaper.
  if (type === BackgroundType.IMAGE && !backgroundImage.value) {
    applyDesktopBackground()
  }
  const color = backgroundColor.value
  if (!color || !color.startsWith('#')) return
  let hex = color.slice(1)
  if (hex.length === 6) hex += 'ff'
  if (hex.length !== 8) return
  const maxAlpha = Math.round(0.75 * 255)
  const alpha = parseInt(hex.slice(6, 8), 16)
  if (alpha > maxAlpha) {
    backgroundColor.value = '#' + hex.slice(0, 6) + maxAlpha.toString(16).padStart(2, '0')
  }
})

// ── Custom CSS ─────────────────────────────────────────────────
// Scoped to the instance when `instancePath` is set, otherwise the global theme.
const globalCustomCss = injection(kCustomCss)
const instanceThemeCtx = injection(kInstanceTheme)
const { state: settingsState } = injection(kSettingsState)
const developerMode = computed(() => settingsState.value?.developerMode ?? false)
const { open: openAgentChat } = useAgentChatOpen()

const isInstance = computed(() => !!props.instancePath)
const cssEnabled = computed(() => props.theme.customCssEnabled ?? false)
const cssContent = computed(() => (isInstance.value ? instanceThemeCtx.customCss.value : globalCustomCss.css.value))
function saveCss(value: string) {
  if (isInstance.value) {
    instanceThemeCtx.setCustomCss(value)
  } else {
    globalCustomCss.save(value)
  }
}
function onToggleCss(value: boolean | null) {
  props.theme.customCssEnabled = value ?? false
  emit('save')
}
function openAssistant() {
  openAgentChat({ kind: 'css' })
}

// URL input refs
const imageUrlInput = ref('')
const videoUrlInput = ref('')
const musicUrlInput = ref('')
const fontUrlInput = ref('')

// Dialog show states
const showImageUrlDialog = ref(false)
const showPresetDialog = ref(false)
const draftPresetChoice = ref<InstanceBackgroundChoice>({ mode: 'preset', presetId: 'aurora-cabin', customFilePath: '' })

function openPresetPicker() {
  const existingUrl = backgroundImage.value?.url
  const existingPresetId = getPresetIdFromUri(existingUrl)
  if (existingPresetId) {
    draftPresetChoice.value = { mode: 'preset', presetId: existingPresetId, customFilePath: '' }
  } else {
    draftPresetChoice.value = { mode: 'preset', presetId: 'aurora-cabin', customFilePath: '' }
  }
  showPresetDialog.value = true
}

async function applyPickedPreset() {
  if (draftPresetChoice.value.mode === 'custom' && draftPresetChoice.value.customFilePath) {
    await setBackgroundImage(draftPresetChoice.value.customFilePath)
  } else if (draftPresetChoice.value.presetId) {
    const media = createPresetMediaData(draftPresetChoice.value.presetId)
    props.theme.backgroundType = BackgroundType.IMAGE
    props.theme.backgroundImage = media
    props.theme.backgroundImageDark = media
    emit('save')
    if (props.instancePath) {
      invalidateInstanceBackgroundCache(props.instancePath)
    }
  }
  showPresetDialog.value = false
}
const showVideoUrlDialog = ref(false)
const showMusicUrlDialog = ref(false)
const showFontUrlDialog = ref(false)

// URL apply functions
function isValidHttpUrl(url: string): boolean {
  return url.startsWith('http://') || url.startsWith('https://')
}

async function applyImageUrl() {
  if (imageUrlInput.value && isValidHttpUrl(imageUrlInput.value)) {
    await setBackgroundImageUrl(imageUrlInput.value, 'image')
    imageUrlInput.value = ''
    showImageUrlDialog.value = false
  }
}

async function applyVideoUrl() {
  if (videoUrlInput.value && isValidHttpUrl(videoUrlInput.value)) {
    const media = await addBackgroundVideoUrl(videoUrlInput.value)
    rememberCustomVideo(media)
    videoUrlInput.value = ''
    showVideoUrlDialog.value = false
  }
}

async function applyMusicUrl() {
  if (musicUrlInput.value && isValidHttpUrl(musicUrlInput.value)) {
    await addMusicUrl(musicUrlInput.value)
    musicUrlInput.value = ''
    showMusicUrlDialog.value = false
  }
}

async function applyFontUrl() {
  if (fontUrlInput.value && isValidHttpUrl(fontUrlInput.value)) {
    await setFontUrl(fontUrlInput.value)
    fontUrlInput.value = ''
    showFontUrlDialog.value = false
  }
}

const darkModel = computed({
  get: () => (dark.value === 'system' ? 'system' : dark.value ? 'dark' : 'light'),
  set: (v) => {
    if (v === 'dark') {
      dark.value = true
    } else if (v === 'light') {
      dark.value = false
    } else {
      dark.value = 'system'
    }
  },
})

const themes = computed(() => [
  {
    text: t('setting.theme.dark'),
    value: 'dark',
  },
  {
    text: t('setting.theme.light'),
    value: 'light',
  },
  {
    text: t('setting.theme.system'),
    value: 'system',
  },
])

const particleModes = computed(() =>
  Object.entries({
    push: t('setting.particleMode.push'),
    remove: t('setting.particleMode.remove'),
    repulse: t('setting.particleMode.repulse'),
    bubble: t('setting.particleMode.bubble'),
  }).map(([v, text]) => ({ value: v, text })),
)
const backgroundImageFits = computed(() => [
  { value: 'cover', text: t('setting.backgroundImageFit.cover') },
  { value: 'contain', text: t('setting.backgroundImageFit.contain') },
])
const backgroundTypes = computed(() => [
  { value: BackgroundType.NONE, text: t('setting.backgroundTypes.none') },
  { value: BackgroundType.IMAGE, text: t('setting.backgroundTypes.image') },
  { value: BackgroundType.PARTICLE, text: t('setting.backgroundTypes.particle') },
  { value: BackgroundType.HALO, text: t('setting.backgroundTypes.halo') },
  { value: BackgroundType.AURORA, text: t('setting.backgroundTypes.aurora') },
  { value: BackgroundType.VIDEO, text: t('setting.backgroundTypes.video') },
])
function selectImage() {
  showOpenDialog({
    title: t('theme.selectImage'),
    properties: ['openFile'],
    filters: [
      {
        name: 'image',
        extensions: ['png', 'jpg', 'gif', 'webp'],
      },
    ],
  }).then((v) => {
    const imagePath = v.filePaths[0]
    if (imagePath) {
      setBackgroundImage(imagePath)
    }
  })
}
const settingDesktopBackground = ref(false)
async function applyDesktopBackground() {
  if (settingDesktopBackground.value) return
  settingDesktopBackground.value = true
  try {
    await setBackgroundToDesktop()
  } finally {
    settingDesktopBackground.value = false
  }
}
interface CustomVideoEntry {
  name: string
  media: MediaData
}

function getVideoDisplayName(url: string): string {
  const clean = url.split('?')[0]
  const raw = clean.substring(clean.lastIndexOf('/') + 1)
  try {
    return decodeURIComponent(raw) || url
  } catch {
    return raw || url
  }
}

const storedCustomVideos = useLocalStorage<CustomVideoEntry[]>('frostCustomBackgroundVideos', [])

function rememberCustomVideo(media: MediaData) {
  if (media.type !== 'video' || !media.url) return
  if (storedCustomVideos.value.some((v) => v.media.url === media.url)) return
  storedCustomVideos.value = [
    ...storedCustomVideos.value,
    { name: getVideoDisplayName(media.url), media },
  ]
}

const customVideoEntries = computed<CustomVideoEntry[]>(() => {
  const list = [...storedCustomVideos.value]
  const current = backgroundImage.value
  if (current?.type === 'video' && current.url && !list.some((e) => e.media.url === current.url)) {
    list.unshift({ name: getVideoDisplayName(current.url), media: current })
  }
  return list
})

const activeCustomVideoUrl = computed(() =>
  backgroundImage.value?.type === 'video' ? backgroundImage.value.url : '',
)

const videoCarouselRef = ref<HTMLElement | null>(null)
const canScrollLeft = ref(false)
const canScrollRight = ref(false)
const { shouldPauseRender } = useRenderPause()

function updateCarouselScrollState() {
  const el = videoCarouselRef.value
  if (!el) {
    canScrollLeft.value = false
    canScrollRight.value = false
    return
  }
  canScrollLeft.value = el.scrollLeft > 4
  canScrollRight.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
}

function scrollVideoCarousel(direction: -1 | 1) {
  const el = videoCarouselRef.value
  if (!el) return
  const step = Math.max(216, Math.floor(el.clientWidth * 0.7))
  el.scrollBy({ left: direction * step, behavior: 'smooth' })
}

function syncPreviewVideosPlayback() {
  const el = videoCarouselRef.value
  if (!el) return
  const paused = shouldPauseRender.value
  for (const video of el.querySelectorAll('video')) {
    if (paused) {
      video.pause()
    } else {
      video.play().catch(() => {})
    }
  }
}

watch(shouldPauseRender, syncPreviewVideosPlayback)
watch(customVideoEntries, () => {
  nextTick(() => {
    updateCarouselScrollState()
    syncPreviewVideosPlayback()
  })
})
watch(backgroundType, () => {
  nextTick(() => {
    updateCarouselScrollState()
    syncPreviewVideosPlayback()
  })
})

let carouselResizeObserver: ResizeObserver | undefined
onMounted(() => {
  nextTick(updateCarouselScrollState)
  if (typeof ResizeObserver !== 'undefined') {
    carouselResizeObserver = new ResizeObserver(updateCarouselScrollState)
    if (videoCarouselRef.value) {
      carouselResizeObserver.observe(videoCarouselRef.value)
    }
  }
})
watch(videoCarouselRef, (el, prev) => {
  if (prev && carouselResizeObserver) carouselResizeObserver.unobserve(prev)
  if (el && carouselResizeObserver) {
    carouselResizeObserver.observe(el)
    nextTick(updateCarouselScrollState)
  }
})
onUnmounted(() => {
  carouselResizeObserver?.disconnect()
})

function selectDefaultVideo() {
  selectBackgroundMedia(undefined)
}

function selectCustomVideoEntry(entry: CustomVideoEntry) {
  selectBackgroundMedia(entry.media)
}

async function removeCustomVideoEntry(url: string) {
  storedCustomVideos.value = storedCustomVideos.value.filter((v) => v.media.url !== url)
  await removeSavedMedia(url)
}

function switchToImageBackground() {
  backgroundType.value = BackgroundType.IMAGE
}

function selectVideo() {
  showOpenDialog({
    title: t('theme.selectVideo'),
    properties: ['openFile'],
    filters: [
      {
        name: 'video',
        extensions: ['mp4', 'webm'],
      },
    ],
  }).then(async (v) => {
    if (v.filePaths[0]) {
      const media = await addBackgroundVideo(v.filePaths[0])
      if (media) {
        rememberCustomVideo(media)
        await nextTick()
        const el = videoCarouselRef.value
        if (el) {
          el.scrollTo({ left: el.scrollWidth, behavior: 'smooth' })
        }
      }
    }
  })
}

function selectMusic() {
  showOpenDialog({
    title: t('theme.selectMusic'),
    properties: ['openFile'],
    filters: [
      {
        name: 'audio',
        extensions: ['mp3', 'ogg', 'wav'],
      },
    ],
  }).then(async (v) => {
    if (v.filePaths[0]) {
      await addMusic(v.filePaths[0])
    }
  })
}

const { showMediaItemInFolder } = useService(ThemeServiceKey)
function viewMusic(m: string) {
  showMediaItemInFolder(m)
}

function clearVideo() {
  selectDefaultVideo()
}
function clearImage() {
  clearBackgroundImage()
}

function onExportTheme() {
  showSaveDialog({
    title: t('setting.themeExport'),
    filters: [
      {
        name: 'xtheme',
        extensions: ['xtheme'],
      },
    ],
  }).then((v) => {
    if (v.filePath) {
      exportTheme(v.filePath)
    }
  })
}

function onImportTheme() {
  showOpenDialog({
    title: t('setting.themeImport'),
    properties: ['openFile'],
    filters: [
      {
        name: 'xtheme',
        extensions: ['xtheme'],
      },
    ],
  }).then((v) => {
    if (v.filePaths[0]) {
      importTheme(v.filePaths[0])
    }
  })
}

const fontDelta = ref(0)
function onFontSizeIncrease() {
  const delta = fontDelta.value ? 0.1 : 1
  fontSize.value = fontSize.value + delta
}
function onFontSizeDecrease() {
  const delta = fontDelta.value ? 0.1 : 1
  fontSize.value = fontSize.value - delta
}

function onSelectFont() {
  showOpenDialog({
    title: t('setting.themeSelectFont'),
    defaultPath: defaultFontFolder.value,
    properties: ['openFile'],
    filters: [
      {
        name: 'font',
        extensions: ['ttf', 'otf', 'woff', 'woff2'],
      },
    ],
  }).then((v) => {
    if (v.filePaths[0]) {
      setFont(v.filePaths[0])
    }
  })
}

function onRevertFont() {
  resetFont()
}
</script>

<style scoped>
.color-theme-row {
  display: flex;
  align-items: center;
  padding: 8px 16px;
  min-height: 56px;
}

.color-theme-row__reset {
  display: flex;
  align-items: center;
  margin-right: 16px;
  flex-shrink: 0;
}

.color-theme-row__text {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.color-theme-row__title {
  font-size: 1rem;
  font-weight: 400;
  line-height: 1.5;
}

.color-theme-row__subtitle {
  font-size: 0.875rem;
  opacity: 0.7;
  line-height: 1.4;
}

.color-theme-row__colors {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 16px;
  flex-shrink: 0;
  margin-left: 16px;
}

.bg-video-carousel-shell {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 4px;
}

.bg-video-carousel__arrow {
  flex-shrink: 0;
}

.bg-video-carousel__track {
  display: flex;
  align-items: stretch;
  gap: 12px;
  flex: 1 1 auto;
  min-width: 0;
  overflow-x: auto;
  scroll-behavior: smooth;
  padding: 4px 2px;
  scrollbar-width: none;
}

.bg-video-carousel__track::-webkit-scrollbar {
  display: none;
}

.bg-video-box {
  flex: 0 0 204px;
  width: 204px;
  border-radius: 12px;
  border: 1.5px solid var(--color-border);
  background: rgba(var(--v-theme-on-surface), 0.04);
  overflow: hidden;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  transition: border-color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
}

.bg-video-box:hover {
  border-color: rgba(var(--v-theme-primary), 0.65);
  transform: translateY(-2px);
}

.bg-video-box--active {
  border-color: rgb(var(--v-theme-primary)) !important;
  box-shadow: 0 0 0 1px rgba(var(--v-theme-primary), 0.4), 0 8px 20px -6px rgba(var(--v-theme-primary), 0.35);
}

.bg-video-box__media {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  background: rgba(15, 23, 42, 0.2);
  overflow: hidden;
}

.bg-video-box__video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.bg-video-box__badge {
  position: absolute;
  top: 6px;
  left: 6px;
  padding: 2px 7px;
  border-radius: 9999px;
  font-size: 10px;
  font-weight: 700;
  background: rgb(var(--v-theme-primary));
  color: #ffffff;
  letter-spacing: 0.02em;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
}

.bg-video-box__remove {
  position: absolute;
  top: 4px;
  right: 4px;
  background: rgba(15, 23, 42, 0.72) !important;
  color: #ffffff !important;
  opacity: 0;
  transition: opacity 0.15s ease;
}

.bg-video-box:hover .bg-video-box__remove,
.bg-video-box:focus-within .bg-video-box__remove {
  opacity: 1;
}

.bg-video-box__footer {
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.bg-video-box__title {
  font-size: 12px;
  font-weight: 600;
  line-height: 1.3;
}

.bg-video-box__meta {
  font-size: 11px;
  opacity: 0.65;
  line-height: 1.2;
}

.bg-video-box--add {
  border-style: dashed;
  justify-content: space-between;
  padding: 10px;
}

.bg-video-box__add-stage {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 4px;
  flex: 1 1 auto;
  padding: 6px 4px;
}

.bg-video-box__add-title {
  font-size: 12px;
  font-weight: 600;
}

.bg-video-box__add-hint {
  font-size: 10.5px;
  opacity: 0.68;
  line-height: 1.25;
}

.bg-video-box__add-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px;
  padding-top: 6px;
  border-top: 1px solid var(--color-border);
}
</style>
