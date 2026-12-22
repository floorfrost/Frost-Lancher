<template>
  <div
    ref="root"
    data-testid="base-setting-page"
    class="oc-settings-shell oc-base-setting relative h-full overflow-hidden"
    :class="{ 'is-narrow': isNarrowView }"
    @wheel.stop
  >
    <!-- OneClient Left Navigation Sidebar (Wide Mode) -->
    <aside
      v-if="!isNarrowView"
      data-testid="base-setting-navigation"
      class="oc-settings-sidebar"
      :aria-label="t('baseSetting.title', 2)"
    >
      <nav class="oc-settings-nav-scroll visible-scroll">
        <div class="oc-nav-group">
          <div class="oc-nav-group__label">
            {{ t('baseSetting.title') }}
          </div>
          <div class="oc-instance-summary" :title="name">
            <div class="oc-instance-summary__name">{{ name }}</div>
            <div class="oc-instance-summary__sub">{{ runtimeSummary }}</div>
          </div>
        </div>

        <div class="oc-nav-group">
          <div class="oc-nav-group__label">
            SECTIONS
          </div>
          <button
            v-for="section in sections"
            :key="section.value"
            type="button"
            :data-testid="section.value === 'server' ? 'base-setting-server-tab' : `base-setting-tab-${section.value || 'general'}`"
            class="oc-nav-tab"
            :class="{ 'is-active': activeSection === section.value }"
            :aria-current="activeSection === section.value ? 'page' : undefined"
            @click="navigate(section.value)"
          >
            <v-icon size="18" class="oc-nav-tab__icon flex-shrink-0">{{ section.icon }}</v-icon>
            <span class="flex-1 text-left truncate">{{ section.title }}</span>
          </button>
        </div>
      </nav>

      <div class="oc-sidebar-info">
        <div class="flex items-center gap-2 text-[var(--oc-text)] font-medium truncate">
          <v-icon size="15" class="text-[var(--oc-brand)] flex-shrink-0">layers</v-icon>
          <span class="truncate">{{ name }}</span>
        </div>
        <div class="truncate pl-[23px]">{{ runtimeSummary }}</div>
      </div>
    </aside>

    <!-- Main Right Pane -->
    <main class="oc-settings-main">
      <!-- Compact Sticky Horizontal Tabs in Narrow Windows (< 880px) -->
      <nav
        v-if="isNarrowView"
        data-testid="base-setting-navigation"
        class="oc-narrow-tabs"
        :aria-label="t('baseSetting.title', 2)"
      >
        <button
          v-for="section in sections"
          :key="section.value"
          type="button"
          :data-testid="section.value === 'server' ? 'base-setting-server-tab' : `base-setting-tab-${section.value || 'general'}`"
          class="oc-narrow-tab"
          :class="{ 'is-active': activeSection === section.value }"
          @click="navigate(section.value)"
        >
          <v-icon size="16">{{ section.icon }}</v-icon>
          <span>{{ section.title }}</span>
        </button>
      </nav>

      <!-- Top Header: Active Section Title + Instance Pill -->
      <header class="oc-settings-header">
        <h1 class="oc-settings-title">
          {{ activeSectionMeta?.title || t('baseSetting.title') }}
        </h1>
        <div class="oc-instance-pill">
          <v-icon size="15" class="text-[var(--oc-brand)]">layers</v-icon>
          <span class="truncate max-w-[200px]">{{ name }}</span>
          <span class="opacity-50">·</span>
          <span>{{ runtime.minecraft }}</span>
        </div>
      </header>

      <div class="oc-settings-scroll visible-scroll">
        <div ref="content" class="oc-settings-content base-setting-content">
          <template v-if="!targetQuery || targetQuery === 'general'">
            <template v-if="isBedrock">
              <BaseSettingGeneral />
              <BaseSettingBedrockVersions />
            </template>
            <template v-else-if="isHorizon">
              <BaseSettingGeneral />
              <BaseSettingVersions />
              <BaseSettingSync />
              <BaseSettingLaunch />
            </template>
            <template v-else>
              <BaseSettingGeneral />
              <BaseSettingVersions />
              <BaseSettingJava />
              <BaseSettingSync />
              <BaseSettingLaunch />
              <BaseSettingServer />
            </template>
          </template>
          <template v-else-if="targetQuery === 'modpack'">
            <BaseSettingModpack />
            <BaseSettingModpackFiles />
          </template>
          <template v-else-if="targetQuery === 'modrinth-project'">
            <BaseSettingModrinthProject />
          </template>
          <template v-else-if="targetQuery === 'advanced'">
            <BaseSettingAdvanced />
          </template>
          <template v-else-if="targetQuery === 'appearance'">
            <BaseSettingAppearance />
          </template>
          <template v-else-if="targetQuery === 'server' && !isBedrock && !isHorizon">
            <BaseSettingServerManage />
          </template>
        </div>
      </div>
    </main>

    <!-- OneClient Unsaved Changes Floating Bar -->
    <Transition name="oc-stack">
      <div
        v-if="isModified"
        role="status"
        aria-live="polite"
        class="oc-unsaved-bar"
        :class="{ 'is-error': snackbarColor === 'error', 'shake-animation': hasAnimation }"
      >
        <div class="flex items-center gap-2.5 text-sm font-medium text-[var(--oc-text)]">
          <v-icon size="18" :color="snackbarColor === 'error' ? 'error' : 'primary'">edit_note</v-icon>
          <span>{{ t('modified.unsaved') }}</span>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="oc-btn-ghost h-8 px-3 text-xs font-medium cursor-pointer"
            @click.stop="onReset"
          >
            {{ t('modified.reset') }}
          </button>
          <button
            type="button"
            class="oc-btn-primary h-8 px-3.5 text-xs font-medium cursor-pointer"
            @click.stop="onSave"
          >
            {{ t('modified.save') }}
          </button>
        </div>
      </div>
    </Transition>
    <BaseSettingModUpgradeDialog
      @upgrade="onUpgradeMods"
      @skip="onSkipUpgrade"
    />
  </div>
</template>

<script lang=ts setup>
import { useAutoSaveLoad } from '@/composables'
import { useBeforeLeave } from '@/composables/beforeLeave'
import { useDialog } from '@/composables/dialog'
import { vibrateGamepad } from '@/composables/gamepad'
import { kInstance } from '@/composables/instance'
import { kInstanceModsContext } from '@/composables/instanceMods'
import { kInstances } from '@/composables/instances'
import { kModUpgrade } from '@/composables/modUpgrade'
import { usePresence } from '@/composables/presence'
import { useTutorial } from '@/composables/tutorial'
import { injection } from '@/util/inject'
import { useService } from '@/composables'
import { InstanceModsServiceKey } from '@xmcl/runtime-api'
import { InstanceEditInjectionKey, useInstanceEdit } from '../composables/instanceEdit'
import BaseSettingGeneral from './BaseSettingGeneral.vue'
import BaseSettingBedrockVersions from './BaseSettingBedrockVersions.vue'
import BaseSettingJava from './BaseSettingJava.vue'
import BaseSettingLaunch from './BaseSettingLaunch.vue'
import BaseSettingSync from './BaseSettingSync.vue'
import BaseSettingVersions from './BaseSettingVersions.vue'
import { useMediaQuery } from '@vueuse/core'
import { kCompact } from '@/composables/scrollTop'
import { useQuery } from '@/composables/query'
import BaseSettingModpack from './BaseSettingModpack.vue'
import BaseSettingServer from './BaseSettingServer.vue'
import BaseSettingServerManage from './BaseSettingServerManage.vue'
import BaseSettingAdvanced from './BaseSettingAdvanced.vue'
import { useInstanceModpackMetadata } from '@/composables/instanceModpackMetadata'
import BaseSettingModpackFiles from './BaseSettingModpackFiles.vue'
import BaseSettingAppearance from './BaseSettingAppearance.vue'
import BaseSettingModUpgradeDialog from './BaseSettingModUpgradeDialog.vue'
import BaseSettingModrinthProject from './BaseSettingModrinthProject.vue'
import { isHorizonInstance } from '@xmcl/instance'
import { BaseSettingModUpgradeDialogKey } from '@/composables/instanceUpdate'
import { useLatestBoundModrinthProject } from '@/composables/modrinthProjectBinding'

const { isServer, name, instance, runtime } = injection(kInstance)
const isBedrock = computed(() => instance.value.edition === 'bedrock')
const isHorizon = computed(() => isHorizonInstance(instance.value))
const { edit: _edit } = injection(kInstances)
const edit = useInstanceEdit(instance, _edit)
const { t } = useI18n()
const { disable: disableMods } = useService(InstanceModsServiceKey)
provide(InstanceEditInjectionKey, edit)
useAutoSaveLoad(() => {}, edit.load)
const { isModified } = edit
const root = ref<HTMLElement | null>(null)
const content = ref<HTMLElement | null>(null)
provide('root', root)
const modpackMetadataContext = useInstanceModpackMetadata()
provide('modpackMetadata', modpackMetadataContext)

// Mod upgrade feature
const { mods } = injection(kInstanceModsContext)
const { refresh: checkUpgrade, upgrade, upgradePolicy, skipVersion, getModsWithoutUpgrade } = injection(kModUpgrade)
const { show: showModUpgradeDialog } = useDialog(BaseSettingModUpgradeDialogKey)

// Check if the instance is modded (has a mod loader)
const isModdedInstance = computed(() => {
  const r = runtime.value
  return !!(r.forge || r.fabricLoader || r.quiltLoader || r.neoForged)
})

// Check if Minecraft version changed
const isMinecraftVersionChanged = computed(() => {
  return instance.value.runtime.minecraft !== edit.data.runtime.minecraft
})

async function onSave() {
  // If Minecraft version changed and instance is modded with mods installed, show upgrade dialog
  if (isMinecraftVersionChanged.value && isModdedInstance.value && mods.value.length > 0) {
    showModUpgradeDialog({ minecraftVersion: edit.data.runtime.minecraft })
  } else {
    await edit.save()
  }
}

async function onUpgradeMods() {
  await edit.save()
  // Trigger mod upgrade check with current runtime
  const policy = upgradePolicy.value as 'modrinth' | 'curseforge' | 'modrinthOnly' | 'curseforgeOnly'
  await checkUpgrade({ skipVersion: skipVersion.value, policy })
  // Disable mods that don't have an available update for the new version
  const modsToDisable = getModsWithoutUpgrade()
  if (modsToDisable.length > 0) {
    disableMods({ path: instance.value.path, files: modsToDisable })
  }
  upgrade()
}

async function onSkipUpgrade() {
  await edit.save()
}

const isNarrowView = useMediaQuery('(max-width: 879px)')
const targetQuery = useQuery('target')
const latestBoundModrinthProject = useLatestBoundModrinthProject()
const boundModrinthProjectId = computed(() => modpackMetadataContext.modpackMetadata.modrinth.projectId || latestBoundModrinthProject.value?.id || '')
const runtimeSummary = computed(() => {
  const r = runtime.value
  const tags: string[] = [`Minecraft ${r.minecraft}`]
  if (r.horizon) tags.push(`Horizon ${r.horizon}`)
  else if (r.fabricLoader) tags.push(`Fabric ${r.fabricLoader}`)
  else if (r.neoForged) tags.push(`NeoForge ${r.neoForged}`)
  else if (r.forge) tags.push(`Forge ${r.forge}`)
  else if (r.quiltLoader) tags.push(`Quilt ${r.quiltLoader}`)
  else if (isBedrock.value) tags.push('Bedrock')
  return tags.join(' · ')
})
const sections = computed(() => [
  { value: '', title: t('BaseSettingGeneral.title'), icon: 'settings_heart' },
  ...(!isBedrock.value ? [
    { value: 'modpack', title: t('modpack.name', 1), icon: 'folder_zip' },
    ...(boundModrinthProjectId.value || targetQuery.value === 'modrinth-project' ? [
      { value: 'modrinth-project', title: 'Modrinth', icon: 'xmcl:modrinth' },
    ] : []),
    ...(!isHorizon.value ? [{ value: 'server', title: t('server.launch'), icon: 'dns' }] : []),
  ] : []),
  { value: 'appearance', title: t('setting.appearance'), icon: 'invert_colors' },
])
const activeSection = computed(() => targetQuery.value === 'general' ? '' : targetQuery.value || '')
const activeSectionMeta = computed(() => sections.value.find(s => s.value === activeSection.value) ?? sections.value[0])
const router = useRouter()
function navigate(target: string) {
  if (router.currentRoute.value.query.target === target) {
    return
  }
  if (target === '') {
    router.replace({ query: {} })
  } else {
    router.replace({ query: { target } })
  }
}

watch([isBedrock, isHorizon, targetQuery], ([bedrock, horizon, target]) => {
  if (target === 'remote-server') {
    targetQuery.value = 'server'
  } else if ((bedrock && (target === 'modpack' || target === 'server')) || (horizon && target === 'server')) {
    targetQuery.value = 'general'
  }
}, { immediate: true })

function onReset() {
  edit.load()
}

const snackbarColor = ref('black')
const hasAnimation = ref(false)
useBeforeLeave(() => {
  if (isModified.value) {
    if (edit.data.path !== instance.value.path) {
      edit.load()
      return true
    }
    snackbarColor.value = 'error'
    hasAnimation.value = true
    vibrateGamepad()
    setTimeout(() => {
      snackbarColor.value = 'black'
      hasAnimation.value = false
    }, 500)
    return false
  }
  return true
})

// Page compact
const compact = injection(kCompact)
onMounted(() => {
  compact.value = true
})

let cardResizeObserver: ResizeObserver | undefined
let cardMutationObserver: MutationObserver | undefined

function updateCardSpan(card: HTMLElement) {
  if (!content.value) return
  const style = getComputedStyle(content.value)
  const rowHeight = Number.parseFloat(style.gridAutoRows)
  const cardGap = Number.parseFloat(style.columnGap)
  if (!rowHeight || Number.isNaN(cardGap)) return
  const span = Math.ceil((card.getBoundingClientRect().height + cardGap) / rowHeight)
  card.style.gridRowEnd = `span ${span}`
}

function observeSettingCards() {
  if (!content.value || !cardResizeObserver) return
  cardResizeObserver.disconnect()
  for (const child of content.value.children) {
    cardResizeObserver.observe(child)
    updateCardSpan(child as HTMLElement)
  }
}

onMounted(() => {
  cardResizeObserver = new ResizeObserver(entries => {
    for (const entry of entries) {
      updateCardSpan(entry.target as HTMLElement)
    }
  })
  cardMutationObserver = new MutationObserver(observeSettingCards)
  cardMutationObserver.observe(content.value!, { childList: true })
  observeSettingCards()
})

onBeforeUnmount(() => {
  cardResizeObserver?.disconnect()
  cardMutationObserver?.disconnect()
})

usePresence(computed(() => t('presence.instanceSetting', { instance: name.value })))

useTutorial(computed(() => {
  if (targetQuery.value === 'server' && !isBedrock.value && !isHorizon.value) {
    return [
      {
        element: '[data-testid="server-tab-launch"]',
        popover: {
          title: t('tutorial.instance.serverLaunchTitle'),
          description: t('tutorial.instance.serverLaunchDescription'),
        },
      },
      {
        element: '[data-testid="server-target-selector"]',
        popover: {
          title: t('tutorial.instance.serverTargetTitle'),
          description: t('tutorial.instance.serverTargetDescription'),
        },
      },
      {
        element: '[data-testid="server-service-manager"]',
        popover: {
          title: t('tutorial.instance.serverServiceTitle'),
          description: t('tutorial.instance.serverServiceDescription'),
        },
      },
      {
        element: '[data-testid="server-properties"]',
        popover: {
          title: t('tutorial.instance.serverPropertiesTitle'),
          description: t('tutorial.instance.serverPropertiesDescription'),
        },
      },
    ]
  }
  if (targetQuery.value === 'modpack' && !isBedrock.value) {
    return [
      {
        element: '#modpack-metadata-card',
        popover: {
          title: t('tutorial.instance.modpackMetaTitle'),
          description: t('tutorial.instance.modpackMetaDescription'),
        },
      },
      {
        element: '#modpack-options-card',
        popover: {
          title: t('tutorial.instance.modpackOptionsTitle'),
          description: t('tutorial.instance.modpackOptionsDescription'),
        },
      },
      {
        element: '#modpack-files-card',
        popover: {
          title: t('tutorial.instance.modpackFilesTitle'),
          description: t('tutorial.instance.modpackFilesDescription'),
        },
      },
      {
        element: '#modpack-export-button',
        popover: {
          title: t('tutorial.instance.modpackExportTitle'),
          description: t('tutorial.instance.modpackExportDescription'),
        },
      },
    ]
  }
  if (targetQuery.value === 'appearance') {
    return [
      {
        element: '[data-testid="instance-theme-card"]',
        popover: {
          title: t('tutorial.instance.appearanceThemeTitle'),
          description: t('tutorial.instance.appearanceThemeDescription'),
        },
      },
    ]
  }
  return [
    {
      element: '#instance-icon',
      popover: { title: t('tutorial.instance.iconTitle'), description: t('tutorial.instance.iconDescription') },
    },
    {
      element: '#version-card',
      popover: { title: t('tutorial.instance.versionTitle'), description: t('tutorial.instance.versionDescription') },
    },
    {
      element: '#java-card',
      popover: { title: t('tutorial.instance.javaTitle'), description: t('tutorial.instance.javaDescription') },
    },
    {
      element: '#java-import',
      popover: { title: t('tutorial.instance.javaImportTitle'), description: t('tutorial.instance.javaImportDescription') },
    },
  ]
}))

</script>

<style scoped>
.oc-base-setting {
  display: flex;
  flex: 1 1 0%;
  min-height: 0;
  height: 100%;
  width: 100%;
  overflow: hidden;
  padding: 4px 36px 28px 28px;
  gap: 36px;
  background: transparent;
  color: var(--oc-text);
  user-select: none;
}

.oc-base-setting.is-narrow {
  padding: 4px 16px 20px 16px;
  gap: 0;
}

.oc-settings-sidebar {
  display: flex;
  flex-direction: column;
  width: 225px;
  min-width: 225px;
  height: 100%;
  overflow: hidden;
  padding-top: 12px;
}

.oc-settings-nav-scroll {
  flex: 1 1 0%;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
  padding-right: 4px;
}

.oc-nav-group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.oc-nav-group__label {
  padding: 0 0 2px 6px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--oc-text-secondary);
  text-transform: uppercase;
}

.oc-instance-summary {
  padding: 10px 12px;
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
}

.oc-instance-summary__name {
  font-size: 14px;
  font-weight: 600;
  color: var(--oc-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.oc-instance-summary__sub {
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--oc-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.oc-nav-tab {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  height: 34px;
  padding: 0 12px;
  border-radius: calc(7px * var(--oc-radius-scale, 1));
  font-size: 14px;
  color: var(--oc-text);
  background: transparent;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.oc-nav-tab:hover:not(.is-active) {
  background: var(--oc-ghost);
}

.oc-nav-tab.is-active {
  background: var(--oc-page-elevated);
  font-weight: 500;
}

.oc-nav-tab__icon {
  color: var(--oc-text-secondary);
}

.oc-nav-tab.is-active .oc-nav-tab__icon {
  color: var(--oc-brand);
}

.oc-sidebar-info {
  display: flex;
  flex-direction: column;
  gap: 3px;
  width: 100%;
  padding: 14px 4px 2px 6px;
  margin-top: 8px;
  border-top: 1px solid var(--oc-border);
  font-size: 12px;
  color: var(--oc-text-secondary);
}

.oc-settings-main {
  flex: 1 1 0%;
  min-width: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  gap: 18px;
}

.oc-narrow-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 4px;
  flex-shrink: 0;
}

.oc-narrow-tab {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 11px;
  border-radius: calc(8px * var(--oc-radius-scale, 1));
  font-size: 12.5px;
  white-space: nowrap;
  color: var(--oc-text-secondary);
  background: transparent;
  border: 1px solid transparent;
  cursor: pointer;
}

.oc-narrow-tab.is-active {
  background: var(--oc-page-elevated);
  border-color: var(--oc-border);
  color: var(--oc-text);
  font-weight: 500;
}

.oc-settings-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding-top: 8px;
  flex-shrink: 0;
}

.oc-settings-title {
  margin: 0;
  font-size: 28px;
  line-height: 1.2;
  font-weight: 600;
  letter-spacing: -0.015em;
  color: var(--oc-text);
}

.oc-instance-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 32px;
  padding: 0 12px;
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border);
  font-size: 12.5px;
  font-weight: 500;
  color: var(--oc-text-secondary);
}

.oc-settings-scroll {
  flex: 1 1 0%;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding-right: 6px;
  padding-bottom: 28px;
}

.base-setting-content {
  width: min(100%, 1440px);
  min-width: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 480px), 1fr));
  grid-auto-flow: dense;
  grid-auto-rows: 1px;
  align-items: start;
  gap: 0 18px;
}

.base-setting-content > .base-setting-card--wide {
  grid-column: 1 / -1;
}

/* Unified OneClient surface styling matching Setting.vue */
.oc-settings-content :deep(.surface-card-subsection) {
  background: var(--oc-page-elevated) !important;
  border: 1px solid var(--oc-border) !important;
  border-radius: calc(12px * var(--oc-radius-scale, 1)) !important;
  box-shadow: none !important;
  color: var(--oc-text) !important;
}

.oc-settings-content :deep(.v-card-title),
.oc-settings-content :deep(.setting-item__title) {
  color: var(--oc-text) !important;
}

.oc-settings-content :deep(.v-card-subtitle),
.oc-settings-content :deep(.setting-item__subtitle) {
  color: var(--oc-text-secondary) !important;
  opacity: 1 !important;
}

.oc-settings-content :deep(.v-divider) {
  border-color: var(--oc-border) !important;
  opacity: 1 !important;
}

.oc-settings-content :deep(.setting-item) {
  min-height: 58px;
  padding: 10px 8px;
}

.oc-settings-content :deep(.v-field) {
  background: var(--oc-component) !important;
  border-radius: calc(8px * var(--oc-radius-scale, 1)) !important;
}

.oc-settings-content :deep(.v-list) {
  background: transparent !important;
  color: var(--oc-text) !important;
}

.oc-unsaved-bar {
  position: fixed;
  bottom: 24px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 20px;
  min-width: min(420px, calc(100vw - 32px));
  padding: 10px 14px 10px 16px;
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated);
  border: 1px solid var(--oc-border-hover);
  box-shadow: 0 18px 40px -10px rgba(0, 0, 0, 0.45);
}

.oc-unsaved-bar.is-error {
  border-color: rgb(var(--v-theme-error));
}

@keyframes shake {
  0% { transform: translate(calc(-50% + 0px), 0); }
  10% { transform: translate(calc(-50% - 10px), 0); }
  20% { transform: translate(calc(-50% + 10px), 0); }
  30% { transform: translate(calc(-50% - 10px), 0); }
  40% { transform: translate(calc(-50% + 10px), 0); }
  50% { transform: translate(calc(-50% - 10px), 0); }
  60% { transform: translate(calc(-50% + 10px), 0); }
  70% { transform: translate(calc(-50% - 10px), 0); }
  80% { transform: translate(calc(-50% + 10px), 0); }
  90% { transform: translate(calc(-50% - 10px), 0); }
  100% { transform: translate(calc(-50% + 0px), 0); }
}

.shake-animation {
  animation-name: shake;
  animation-duration: .5s;
  animation-timing-function: ease-in-out;
  animation-iteration-count: infinite;
}
</style>

<style>
.local-version .v-select__selection--comma {
  max-width: 100px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.oc-base-setting .v-text-field--box input,
.oc-base-setting .v-text-field--full-width input,
.oc-base-setting .v-text-field--outlined input {
  margin-top: 0;
}
</style>
