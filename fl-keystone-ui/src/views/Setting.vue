<template>
  <div
    data-testid="settings-page"
    class="d-flex fill-height setting-page"
  >
    <!-- Navigation Sidebar (Only in Wide/Scroll Mode) -->
    <nav v-if="!isNarrowView" id="settings-nav" class="setting-sidebar pt-6 pl-4 pr-2" :aria-label="t('setting.name', 2)">
      <v-card class="surface-card-subsection" :elevation="tokens.cardSubsectionElevation.value">
        <div ref="navCardRef" class="relative">
          <div class="setting-nav-indicator" :style="navIndicatorStyle" aria-hidden="true" />
          <v-list nav density="compact" color="transparent" class="relative z-1" :selected="[activeSectionIndex]" @update:selected="v => activeSectionIndex = (v[0] as number) ?? 0">
            <v-list-subheader class="text-uppercase font-weight-bold grey--text text--darken-1 text-caption pl-4 mb-1">
              {{ t('setting.name') }}
            </v-list-subheader>
            <v-list-item
              v-for="(item, idx) in sections"
              :key="item.id"
              :value="idx"
              class="mb-1 rounded-lg"
              color="primary"
              :title="t(item.title)"
              @click="scrollTo(item.id)"
            >
              <template #prepend>
                <v-icon size="small">{{ item.icon }}</v-icon>
              </template>
            </v-list-item>
          </v-list>
        </div>
      </v-card>
    </nav>

    <!-- Content Area -->
    <div 
      class="flex-grow-1 overflow-y-auto fill-height scroll-container visible-scroll" 
      :class="{ 'has-sticky-tabs': isNarrowView }"
      ref="scrollContainer"
      @scroll="onScroll"
    >
      <!-- Sticky Tabs Header (Only in Narrow/Tabs Mode) -->
      <div v-if="isNarrowView" class="sticky-tabs-wrapper">
        <v-tabs
          v-model="activeSectionIndex"
          align-tabs="center"
          bg-color="transparent"
          color="primary"
          show-arrows
          :aria-label="t('setting.name', 2)"
          class="rounded-lg"
          @update:model-value="onTabChange"
        >
          <v-tab v-for="item in sections" :key="item.id">
            <v-icon start size="small">{{ item.icon }}</v-icon>
            {{ t(item.title) }}
          </v-tab>
        </v-tabs>
      </div>

      <div class="content-wrapper mx-auto pa-4 pa-md-6" :class="{ 'tabs-mode': isNarrowView }">
        <!-- All sections rendered vertically in both modes -->
        <section id="general" v-reveal="0" class="mb-8 scroll-target" role="region" :aria-label="t('setting.general')">
          <SettingHeader
            :title="t('setting.general')"
            icon="settings"
          />
          <SettingGeneral class="mb-4" />
          <SettingAdvanced />
        </section>
        <section id="appearance" v-reveal="1" class="mb-8 scroll-target" role="region" :aria-label="t('setting.appearance')">
          <SettingHeader
            icon="brush"
            :title="t('setting.appearance')"
            :subtitle="t('setting.appearanceDescription')"
          />
          <SettingGlobalUI />
        </section>
        <section id="global" v-reveal="2" class="mb-8 scroll-target" role="region" :aria-label="t('setting.globalSetting')">
          <SettingHeader
            :title="'🌍 ' + t('setting.globalSetting')"
            :subtitle="t('setting.globalSettingHint')"
          />
          <SettingGlobal />
        </section>
        <section id="network" v-reveal="3" class="mb-8 scroll-target" role="region" :aria-label="t('setting.network')">
          <SettingHeader
            :title="t('setting.network')"
            icon="public"
          />
          <SettingNetwork />
        </section>
        <section id="backup" v-reveal="4" class="mb-8 scroll-target" role="region" :aria-label="t('backup.title')">
          <SettingHeader
            :title="t('backup.title')"
            :subtitle="t('backup.description')"
            icon="archive"
          />
          <SettingBackup />
        </section>
        <section id="about" v-reveal="5" class="mb-12 scroll-target" role="region" :aria-label="t('setting.about')">
          <SettingHeader
            :title="t('setting.about')"
            icon="info"
          />
          <SettingUpdate id="setting-update" class="mb-4" />
          <SettingAbout />
        </section>
      </div>

      <SettingUpdateInfoDialog />
      <SettingMigrationDialog />
      <BackupCreateDialog />
      <BackupRestoreDialog />
    </div>
  </div>
</template>

<script lang="ts" setup>
import { ref, computed, nextTick, onMounted, onUnmounted, provide, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import SettingUpdateInfoDialog from './SettingUpdateInfoDialog.vue'
import SettingUpdate from './SettingUpdate.vue'
import SettingGeneral from './SettingGeneral.vue'
import SettingMigrationDialog from './SettingMigrationDialog.vue'
import SettingGlobal from './SettingGlobal.vue'
import SettingAbout from './SettingAbout.vue'
import SettingNetwork from './SettingNetwork.vue'
import SettingBackup from './SettingBackup.vue'
import BackupCreateDialog from './BackupCreateDialog.vue'
import BackupRestoreDialog from './BackupRestoreDialog.vue'
import { usePresence } from '@/composables/presence'
import { useTutorial } from '@/composables/tutorial'
import { kUpdateSettings, useUpdateSettings } from '@/composables/setting'
import { kSurfaceTokens } from '@/composables/surfaceTokens'
import { injection } from '@/util/inject'
import { kTheme } from '@/composables/theme'
import SettingGlobalUI from './SettingGlobalUI.vue'
import { useMediaQuery } from '@vueuse/core'
import { useSlidingIndicator } from '@/composables/slidingIndicator'
import { vReveal } from '@/directives/reveal'
import SettingAdvanced from './SettingAdvanced.vue'
import SettingHeader from '@/components/SettingHeader.vue'

const { t } = useI18n()
const route = useRoute()
usePresence(computed(() => t('presence.setting')))

provide(kUpdateSettings, useUpdateSettings())

const { suppressed } = injection(kTheme)
const tokens = injection(kSurfaceTokens)

onMounted(() => {
  suppressed.value = true
  revealRouteTarget()
})
onUnmounted(() => {
  suppressed.value = false
})

const NARROW_BREAKPOINT = 960 // Switch to tabs view when window is narrower than this
const isNarrowView = useMediaQuery(`(max-width: ${NARROW_BREAKPOINT - 1}px)`)

// Navigation Logic
const activeSectionIndex = ref(0)
const scrollContainer = ref<HTMLElement | null>(null)
const navCardRef = ref<HTMLElement | null>(null)
const { indicatorStyle: navIndicatorStyle } = useSlidingIndicator(navCardRef, {
  selector: '.v-list-item--active',
  padding: 0,
  deps: [activeSectionIndex, isNarrowView],
})
const isUserScrolling = ref(false)
let scrollTimeout: ReturnType<typeof setTimeout> | null = null

const sections = [
  { id: 'general', title: 'setting.general', icon: 'tune' },
  { id: 'appearance', title: 'setting.appearance', icon: 'palette' },
  { id: 'global', title: 'setting.globalSetting', icon: 'videogame_asset' },
  { id: 'network', title: 'setting.network', icon: 'wifi' },
  { id: 'backup', title: 'backup.title', icon: 'archive' },
  { id: 'about', title: 'setting.about', icon: 'info' },
]

async function revealRouteTarget() {
  const targetQuery = route.query.target
  if (targetQuery === 'agent') {
    await nextTick()
    const target = document.getElementById('agent-settings')
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    target?.querySelector<HTMLElement>('input')?.focus()
    return
  }
  if (targetQuery === 'update') {
    const aboutIdx = sections.findIndex((s) => s.id === 'about')
    if (aboutIdx >= 0) activeSectionIndex.value = aboutIdx
    await nextTick()
    const target = document.getElementById('setting-update') || document.getElementById('about')
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
}

watch(() => route.query.target, revealRouteTarget)

function scrollTo(id: string) {
  const el = document.getElementById(id)
  if (el && scrollContainer.value) {
    isUserScrolling.value = true
    // Account for sticky tabs height in narrow view
    const stickyOffset = isNarrowView.value ? 60 : 20
    const offsetTop = el.offsetTop - stickyOffset
    scrollContainer.value.scrollTo({ top: offsetTop, behavior: 'smooth' })
    
    // Reset user scrolling flag after animation completes
    if (scrollTimeout) clearTimeout(scrollTimeout)
    scrollTimeout = setTimeout(() => {
      isUserScrolling.value = false
    }, 500)
  }
}

function onTabChange(index: number) {
  const section = sections[index]
  if (section) {
    scrollTo(section.id)
  }
}

function onScroll() {
  if (!scrollContainer.value || isUserScrolling.value) return
  
  const container = scrollContainer.value
  // Account for sticky tabs height in narrow view
  const stickyOffset = isNarrowView.value ? 80 : 100
  const scrollTop = container.scrollTop + stickyOffset
  
  for (let i = sections.length - 1; i >= 0; i--) {
    const el = document.getElementById(sections[i].id)
    if (el && el.offsetTop <= scrollTop) {
      activeSectionIndex.value = i
      break
    }
  }
}

useTutorial(
  computed(() => [
    {
      element: '#settings-nav',
      popover: {
        title: t('setting.name', 2),
        description: t('tutorial.settings.navDescription'),
      },
    },
    {
      element: '#general',
      popover: {
        title: t('setting.general'),
        description: t('tutorial.settings.generalDescription'),
      },
    },
    {
      element: '#appearance',
      popover: {
        title: t('setting.appearance'),
        description: t('tutorial.settings.appearanceDescription'),
      },
    },
    {
      element: '#global',
      popover: {
        title: t('setting.globalSetting'),
        description: t('tutorial.settings.globalDescription'),
      },
    },
    {
      element: '#network',
      popover: {
        title: t('setting.network'),
        description: t('tutorial.settings.networkDescription'),
      },
    },
  ]),
)
</script>

<style scoped>
.setting-page {
  background: transparent;
  user-select: none;
}

.setting-sidebar {
  width: 220px;
  flex-shrink: 0;
  position: sticky;
  top: 0;
  height: fit-content;
  max-height: 100vh;
}

.scroll-container {
  scroll-behavior: smooth;
  position: relative;
}

.scroll-container.has-sticky-tabs {
  padding-top: 0;
}

.sticky-tabs-wrapper {
  position: sticky;
  top: 0;
  z-index: 10;
  background: rgba(var(--v-theme-surface), 0.95);
  backdrop-filter: blur(8px);
  padding: 8px 0;
  margin-bottom: 16px;
}

.content-wrapper {
  max-width: 80rem;
}

.scroll-target {
  scroll-margin-top: 80px;
}

.setting-nav-indicator {
  position: absolute;
  top: 0;
  left: 0;
  border-radius: 10px;
  background: rgba(var(--v-theme-primary), 0.14);
  border-left: 3px solid rgb(var(--v-theme-primary));
  pointer-events: none;
  z-index: 0;
  will-change: transform;
  transition:
    transform 0.26s cubic-bezier(0.34, 1.38, 0.64, 1),
    width 0.22s cubic-bezier(0.22, 1, 0.36, 1),
    height 0.22s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.16s ease;
}
</style>
