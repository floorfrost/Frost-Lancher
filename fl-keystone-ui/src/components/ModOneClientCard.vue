<template>
  <div
    v-context-menu="contextMenuGetter"
    role="button"
    tabindex="0"
    :draggable="draggable && isInstalled"
    class="oc-pkg-row group relative transition-all cursor-pointer select-none"
    :class="[
      layout === 'grid' ? 'oc-pkg-row--grid' : (dense ? 'oc-pkg-row--dense' : 'oc-pkg-row--list'),
      {
        'is-selected': selected || (selectionMode && checked),
        'is-disabled': isInstalled && !isEnabled,
        'is-dragover': dragoverCount > 0,
        'is-indented': indent && layout === 'list',
      },
    ]"
    @dragenter="onDragEnter"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @dragstart="onDragStart"
    @dragend="dragoverCount = 0"
    @drop="onDrop"
    @click="emit('click', $event)"
    @keydown.enter.prevent="emit('click', $event)"
  >
    <!-- Group Indent Color Indicator -->
    <div
      v-if="indent && layout === 'list'"
      class="oc-pkg-row__indent"
      :style="{ backgroundColor: indentColor || 'var(--oc-brand)' }"
    />

    <!-- Selection Checkbox in Multi-Select Mode -->
    <button
      v-if="selectionMode && isInstalled"
      type="button"
      class="oc-pkg-check flex-shrink-0"
      :class="{ 'is-checked': checked }"
      :aria-pressed="checked"
      aria-label="Select mod"
      @click.stop="emit('click', $event)"
    >
      <v-icon v-if="checked" size="14">check</v-icon>
    </button>

    <!-- Icon -->
    <div
      class="oc-pkg-row__icon flex-shrink-0"
      :class="dense && layout === 'list' ? 'w-8 h-8 rounded-lg' : 'w-11 h-11 rounded-[10px]'"
    >
      <img
        ref="iconImage"
        v-fallback-img="BuiltinImages.unknownServer"
        :src="displayIcon"
        :alt="displayTitle"
        class="w-full h-full object-cover"
      >
    </div>

    <!-- Main Info -->
    <div class="flex-1 min-w-0 flex flex-col justify-center">
      <div class="flex items-center gap-2 min-w-0">
        <span class="text-[13.5px] font-semibold text-[var(--oc-text)] truncate">
          {{ displayTitle }}
        </span>
        <span
          v-if="versionBadge"
          class="oc-meta-pill font-mono flex-shrink-0"
        >
          {{ versionBadge }}
        </span>
        <span
          v-if="hasUpdate"
          class="oc-meta-pill is-brand flex-shrink-0"
          :title="t('mod.hasUpdate')"
        >
          <v-icon size="12">update</v-icon>
          <span>{{ t('mod.hasUpdate') }}</span>
        </span>
        <v-icon
          v-if="hasDuplicate"
          v-shared-tooltip="item.installed.map(v => basename(v.path)).join(', ')"
          size="16"
          color="warning"
          class="flex-shrink-0"
        >
          warning
        </v-icon>
      </div>

      <div
        v-if="!dense || layout === 'grid'"
        class="text-[12px] text-[var(--oc-text-secondary)] truncate mt-0.5"
      >
        <TextComponent
          v-if="typeof displayDescription === 'object' || (typeof displayDescription === 'string' && displayDescription.includes('§'))"
          :source="displayDescription"
        />
        <template v-else>
          {{ displayDescription || subtitleFallback }}
        </template>
      </div>

      <div
        v-if="layout === 'list' && !dense && isInstalled && (item.installed[0]?.tags.length + compatibility.length > 0)"
        class="mt-1.5 overflow-x-auto invisible-scroll"
        @click.stop
      >
        <ModLabels
          :disabled="item.disabled"
          :compatibility="compatibility"
          :tags="item.installed[0].tags"
          @click-dependency="emit('click-dependency', $event)"
        />
      </div>

      <div
        v-else-if="layout === 'grid'"
        class="flex items-center justify-between gap-2 mt-2 pt-2 border-t border-[var(--oc-border)]"
      >
        <span class="text-[11px] text-[var(--oc-text-secondary)] truncate">
          {{ subtitleFallback }}
        </span>
        <span
          v-if="compatibility.some(c => c.compatible === false)"
          class="oc-meta-pill is-danger flex-shrink-0"
        >
          Incompatible
        </span>
      </div>
    </div>

    <!-- Right Controls -->
    <div
      class="flex items-center gap-2 flex-shrink-0"
      :class="layout === 'grid' ? 'self-start' : ''"
      @click.stop
    >
      <template v-if="isInstalled && !selectionMode">
        <button
          type="button"
          role="switch"
          :aria-checked="isEnabled"
          :aria-label="isEnabled ? t('shared.disable') : t('shared.enable')"
          v-shared-tooltip="isEnabled ? t('shared.disable') : t('shared.enable')"
          :disabled="isToggling"
          class="oc-switch"
          :class="{ 'is-on': isEnabled, 'is-busy': isToggling }"
          @click="onToggle(!isEnabled)"
        >
          <span class="oc-switch__thumb" />
        </button>

        <button
          type="button"
          v-shared-tooltip="t('instances.folderSetting')"
          :aria-label="t('instances.folderSetting')"
          class="oc-icon-btn"
          @click="onOpenMenu"
        >
          <v-icon size="16">more_horiz</v-icon>
        </button>
      </template>

      <button
        v-else-if="!isInstalled && install"
        type="button"
        data-testid="market-item-install"
        class="oc-install-mini"
        :disabled="installing || item.unsupported"
        @click="onInstallClick"
      >
        <v-progress-circular v-if="installing" indeterminate size="12" width="2" />
        <v-icon v-else size="13">add</v-icon>
        <span>{{ t('shared.install') }}</span>
      </button>
    </div>
  </div>
</template>

<script lang="ts" setup>
import TextComponent from '@/components/TextComponent'
import ModLabels from '@/views/ModLabels.vue'
import { useService } from '@/composables'
import { ContextMenuItem, useContextMenu } from '@/composables/contextMenu'
import { getCurseforgeProjectModel } from '@/composables/curseforge'
import { kInstance } from '@/composables/instance'
import { kInstanceModsContext } from '@/composables/instanceMods'
import { kLocalizedContent, useLocalizedContentControl } from '@/composables/localizedContent'
import { useModItemContextMenuItems } from '@/composables/modContextMenu'
import { getModrinthProjectModel } from '@/composables/modrinthProject'
import { kSWRVConfig } from '@/composables/swrvConfig'
import { BuiltinImages } from '@/constant'
import { vContextMenu } from '@/directives/contextMenu'
import { vFallbackImg } from '@/directives/fallbackImage'
import { vSharedTooltip } from '@/directives/sharedTooltip'
import { basename } from '@/util/basename'
import { injection } from '@/util/inject'
import { ModFile } from '@/util/mod'
import { ProjectEntry } from '@/util/search'
import { getExpectedSize } from '@/util/size'
import { getSWRV } from '@/util/swrvGet'
import { InstanceModsServiceKey } from '@xmcl/runtime-api'

const props = withDefaults(defineProps<{
  item: ProjectEntry<ModFile>
  layout?: 'list' | 'grid'
  dense?: boolean
  selectionMode?: boolean
  checked?: boolean
  selected?: boolean
  hasUpdate?: boolean
  indent?: boolean
  indentColor?: string
  draggable?: boolean
  getContextMenuItems?: (item: ProjectEntry<ModFile>) => ContextMenuItem[]
  install?: (p: ProjectEntry) => Promise<void>
}>(), {
  layout: 'list',
  dense: false,
  selectionMode: false,
  checked: false,
  selected: false,
  hasUpdate: false,
  indent: false,
  indentColor: undefined,
  draggable: false,
  getContextMenuItems: undefined,
  install: undefined,
})

const emit = defineEmits(['click', 'click-dependency', 'drop-on-mod'])

const { t } = useI18n()
const config = injection(kSWRVConfig)
const { open } = useContextMenu()
const { path } = injection(kInstance)
const { uninstall } = useService(InstanceModsServiceKey)
const { compatibility: compatibilities, disable, enable } = injection(kInstanceModsContext)
const { isEnabled: localizedEnabled } = inject(kLocalizedContent, useLocalizedContentControl())

const fetchedIcon = ref<string>()
const fetchedTitle = ref<string>()
const fetchedDescription = ref<string>()

watch(() => props.item, (newVal, oldVal) => {
  if (!newVal || newVal.id === oldVal?.id) return
  fetchedIcon.value = undefined
  fetchedTitle.value = undefined
  fetchedDescription.value = undefined

  if (!newVal.curseforge && !newVal.modrinth && (!newVal.icon || (!newVal.description && !newVal.localizedDescription))) {
    const { curseforgeProjectId, modrinthProjectId } = newVal
    if (modrinthProjectId) {
      getSWRV(getModrinthProjectModel(ref(modrinthProjectId)), config).then((project) => {
        if (!project) return
        fetchedIcon.value = project.icon_url
        fetchedTitle.value = project.title
        fetchedDescription.value = project.description
      })
    } else if (curseforgeProjectId) {
      getSWRV(getCurseforgeProjectModel(ref(curseforgeProjectId)), config).then((project) => {
        if (!project) return
        fetchedIcon.value = project.logo?.url
        fetchedTitle.value = project.name
        fetchedDescription.value = project.summary
      })
    }
  }
}, { immediate: true })

const isInstalled = computed(() => (props.item.installed?.length ?? 0) > 0)
const hasDuplicate = computed(() => (props.item.installed?.length ?? 0) > 1)
const isEnabled = computed(() => props.item.installed?.[0]?.enabled ?? false)

const compatibility = computed(() =>
  props.item.installed?.[0] ? (compatibilities.value[props.item.installed[0].modId] ?? []) : [],
)

const displayIcon = computed(() => fetchedIcon.value || props.item.icon || BuiltinImages.unknownServer)
const displayTitle = computed(() => (localizedEnabled.value ? props.item.localizedTitle : '') || fetchedTitle.value || props.item.title)
const displayDescription = computed(() =>
  (localizedEnabled.value ? props.item.localizedDescription : '')
  || fetchedDescription.value
  || props.item.description
  || props.item.descriptionTextComponent
  || '',
)

const versionBadge = computed(() => props.item.installed?.[0]?.version || '')
const subtitleFallback = computed(() => {
  const first = props.item.installed?.[0]
  if (first) {
    const fileWithSize = first as ModFile & { resource?: { size?: number }; size?: number }
    const rawSize = typeof fileWithSize.resource?.size === 'number'
      ? fileWithSize.resource.size
      : typeof fileWithSize.size === 'number'
        ? fileWithSize.size
        : undefined
    const sizeText = typeof rawSize === 'number' ? getExpectedSize(rawSize) : ''
    return [first.fileName, sizeText].filter(Boolean).join(' · ')
  }
  return props.item.author || ''
})

const isToggling = ref(false)
async function onToggle(nextVal: boolean) {
  if (isToggling.value || !props.item.installed?.length) return
  isToggling.value = true
  try {
    const files = props.item.installed.map(i => i.path)
    if (nextVal) {
      await enable({ path: path.value, files })
    } else {
      await disable({ path: path.value, files })
    }
  } finally {
    isToggling.value = false
  }
}

const installing = ref(false)
async function onInstallClick() {
  if (installing.value || !props.install) return
  installing.value = true
  try {
    await props.install(props.item)
  } finally {
    installing.value = false
  }
}

const selections = inject('selections', {} as Ref<Record<string, boolean>>)
const baseContextItems = useModItemContextMenuItems(
  computed(() => props.item),
  () => {
    if (props.item.installed?.length) {
      uninstall({ path: path.value, files: props.item.installed.map(i => i.path) })
    }
  },
  () => { },
  () => {
    const first = props.item.installed?.[0]
    if (!first) return
    const files = props.item.installed.map(i => i.path)
    if (first.enabled) {
      disable({ path: path.value, files })
    } else {
      enable({ path: path.value, files })
    }
  },
)

function contextMenuGetter(): ContextMenuItem[] {
  const extra = props.getContextMenuItems?.(props.item) ?? []
  if (Object.values(selections.value || {}).filter(Boolean).length > 1) return extra
  return baseContextItems().concat(extra)
}

function onOpenMenu(event: MouseEvent) {
  const el = event.currentTarget as HTMLElement | null
  if (!el) return
  const rect = el.getBoundingClientRect()
  open(rect.left, rect.bottom, contextMenuGetter())
}

const iconImage = ref<HTMLImageElement | null>(null)
const dragoverCount = ref(0)

function onDragEnter(e: DragEvent) {
  if (!props.draggable || !isInstalled.value) return
  if (e.dataTransfer?.types.includes('id') || e.dataTransfer?.types.includes('filename')) {
    dragoverCount.value += 1
  }
}

function onDragOver(e: DragEvent) {
  if (props.draggable && isInstalled.value) {
    e.preventDefault()
  }
}

function onDragLeave() {
  if (dragoverCount.value > 0) dragoverCount.value -= 1
}

function onDragStart(e: DragEvent) {
  if (!props.draggable || !e.dataTransfer) return
  e.dataTransfer.effectAllowed = 'move'
  e.dataTransfer.setData('id', props.item.id)
  const first = props.item.installed?.[0]
  const fn = first?.fileName || (first?.path ? basename(first.path) : '')
  if (fn) e.dataTransfer.setData('fileName', fn)
  if (iconImage.value) e.dataTransfer.setDragImage(iconImage.value, 0, 0)
}

function onDrop(e: DragEvent) {
  dragoverCount.value = 0
  const sourceFileName = e.dataTransfer?.getData('fileName')
  const sourceId = e.dataTransfer?.getData('id')
  const targetFileName = props.item.installed?.[0]?.fileName
  if (sourceFileName && targetFileName && sourceFileName !== targetFileName) {
    e.preventDefault()
    e.stopPropagation()
    emit('drop-on-mod', {
      sourceFileName,
      sourceId,
      targetFileName,
      targetId: props.item.id,
      targetTitle: displayTitle.value,
    })
  }
}
</script>

<style scoped>
.oc-pkg-row {
  display: flex;
  align-items: center;
  gap: 12px;
  border-radius: 12px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.08));
  background: var(--oc-card, #1a2229);
  transition: border-color 140ms ease, background-color 140ms ease, opacity 140ms ease;
}

.oc-pkg-row--list {
  min-height: 76px;
  padding: 10px 14px;
}

.oc-pkg-row--dense {
  min-height: 50px;
  padding: 6px 12px;
}

.oc-pkg-row--grid {
  align-items: flex-start;
  min-height: 112px;
  padding: 14px;
}

.oc-pkg-row:hover {
  border-color: var(--oc-border-hover, rgba(255, 255, 255, 0.2));
}

.oc-pkg-row.is-selected {
  border-color: var(--oc-brand, #2b4bff);
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.14));
}

.oc-pkg-row.is-disabled {
  opacity: 0.62;
}

.oc-pkg-row.is-dragover {
  border-style: dashed;
  border-color: var(--oc-brand, #2b4bff);
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.14));
}

.oc-pkg-row.is-indented {
  margin-left: 14px;
}

.oc-pkg-row__indent {
  position: absolute;
  left: -10px;
  top: 10px;
  bottom: 10px;
  width: 3px;
  border-radius: 999px;
}

.oc-pkg-row__icon {
  overflow: hidden;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  background: var(--oc-page-elevated, #151c22);
}

.oc-pkg-check {
  width: 20px;
  height: 20px;
  border-radius: 6px;
  border: 1.5px solid var(--oc-border-hover, rgba(255, 255, 255, 0.3));
  background: transparent;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  cursor: pointer;
}

.oc-pkg-check.is-checked {
  background: var(--oc-brand, #2b4bff);
  border-color: var(--oc-brand, #2b4bff);
}

.oc-meta-pill {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 20px;
  padding: 0 7px;
  border-radius: 999px;
  font-size: 10.5px;
  font-weight: 500;
  color: var(--oc-text-secondary);
  background: var(--oc-ghost, rgba(255, 255, 255, 0.06));
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.08));
}

.oc-meta-pill.is-brand {
  color: #ffffff;
  background: var(--oc-brand, #2b4bff);
  border-color: transparent;
}

.oc-meta-pill.is-danger {
  color: #fecaca;
  background: rgba(239, 68, 68, 0.2);
  border-color: rgba(239, 68, 68, 0.35);
}

.oc-switch {
  position: relative;
  width: 36px;
  height: 20px;
  border-radius: 999px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.14));
  background: var(--oc-ghost, rgba(255, 255, 255, 0.12));
  transition: background-color 150ms ease, border-color 150ms ease;
  cursor: pointer;
  flex-shrink: 0;
}

.oc-switch.is-on {
  background: var(--oc-brand, #2b4bff);
  border-color: var(--oc-brand, #2b4bff);
}

.oc-switch.is-busy {
  opacity: 0.6;
  cursor: wait;
}

.oc-switch__thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 999px;
  background: #ffffff;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.35);
  transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.oc-switch.is-on .oc-switch__thumb {
  transform: translateX(16px);
}

.oc-icon-btn {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--oc-text-secondary);
  background: transparent;
  cursor: pointer;
  transition: background-color 130ms ease, color 130ms ease;
}

.oc-icon-btn:hover {
  background: var(--oc-ghost-hover, rgba(255, 255, 255, 0.1));
  color: var(--oc-text);
}

.oc-install-mini {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 10px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: var(--oc-brand, #2b4bff);
  color: #ffffff;
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
}

.oc-install-mini:hover:not(:disabled) {
  filter: brightness(1.1);
}

.oc-install-mini:disabled {
  opacity: 0.55;
  cursor: default;
}
</style>
