<template>
  <div class="relative sidebar-instance-wrapper">
    <AppSideBarGroupItemIndicator :state="overState" />
    <div
      v-context-menu="getItems"
      v-shared-tooltip.right="() => ({ text: name, items: runtimes, list: horizonLocked ? [t('horizon.onlineAccountLockTooltip')] : undefined })"
      data-testid="instance-item"
      class="sidebar-instance non-moveable"
      :class="{
        'sidebar-instance--active': isActive,
        'sidebar-instance--launching': isLaunching(path),
        'sidebar-instance--running': isRunning(path),
      }"
      role="button"
      tabindex="0"
      :aria-label="name"
      :aria-pressed="isActive"
      :aria-busy="isLaunching(path)"
      draggable="true"
      @click="navigate"
      @dblclick="launchInstance"
      @keydown.enter.prevent="navigate"
      @keydown.space.prevent="navigate"
      @dragover.prevent
      @dragstart="onDragStart"
      @dragend="onDragEnd"
      @dragover="onDragOver"
      @dragenter="onDragEnter"
      @dragleave="onDragLeave"
      @drop.prevent="onDrop"
    >
      <span class="sidebar-instance__indicator" />
      <span class="sidebar-instance__content">
        <v-img
          v-if="!dragging"
          class="sidebar-instance__image"
          :width="48"
          :height="48"
          :src="favicon"
          draggable="false"
        />
        <v-skeleton-loader
          v-else
          type="avatar"
        />
        <span v-if="isLaunching(path)" class="sidebar-instance__status">
          <v-progress-circular indeterminate :size="22" :width="3" color="white" />
        </span>
        <span v-else-if="isRunning(path)" class="sidebar-instance__status sidebar-instance__status--running">
          <v-icon :size="14" color="white">play_arrow</v-icon>
        </span>
      </span>
    </div>
    <!-- Active Instance Frost Floating Bubble -->
    <Transition name="frost-pill-slide">
      <div
        v-if="isActive && !dragging"
        class="frost-active-pill absolute left-[62px] top-1/2 -translate-y-1/2 z-30 pointer-events-none flex flex-col justify-center whitespace-nowrap"
      >
        <div class="text-[13px] font-bold text-slate-900 dark:text-white leading-tight">
          {{ name }}
        </div>
        <div v-if="runtimes.length" class="flex items-center gap-1.5 mt-1">
          <span
            v-for="rt in runtimes.slice(0, 2)"
            :key="rt.text"
            class="frost-runtime-chip text-[11px] font-semibold text-slate-700 dark:text-white/90 px-1.5 py-0.5 rounded"
          >
            {{ rt.text }}
          </span>
        </div>
      </div>
    </Transition>
    <!-- Horizon Microsoft account lock indicator -->
    <div
      v-if="horizonLocked"
      v-shared-tooltip.right="() => t('horizon.onlineAccountLockTooltip')"
      data-testid="instance-horizon-lock"
      class="absolute -top-1 start-1 w-4 h-4 rounded-full flex items-center justify-center shadow-md z-20 pointer-events-auto cursor-help"
      style="background-color: #f59e0b"
      :aria-label="t('horizon.onlineAccountLockTooltip')"
      @click.stop
    >
      <v-icon color="white" :size="10">
        lock
      </v-icon>
    </div>
    <!-- Pin indicator -->
    <div
      v-if="pinned"
      class="absolute -top-1 end-1 w-4 h-4 bg-yellow-500 rounded-full flex items-center justify-center shadow-md z-20 pointer-events-none"
    >
      <v-icon color="white" :size="10">
        push_pin
      </v-icon>
    </div>
  </div>
</template>
<script lang="ts" setup>
import { kInstance } from '@/composables/instance'
import { useInstanceContextMenuItems } from '@/composables/instanceContextMenu'
import { kInstanceLaunchCoordinator } from '@/composables/instanceLaunchCoordinator'
import { kLaunchButton } from '@/composables/launchButton'
import { getInstanceIcon } from '@/util/favicon'
import { injection } from '@/util/inject'
import { useInstanceServerStatus } from '../composables/serverStatus'
import { vContextMenu } from '../directives/contextMenu'
import { BuiltinImages } from '../constant'
import { kInstances } from '@/composables/instances'
import AppSideBarGroupItemIndicator from './AppSideBarGroupItemIndicator.vue'
import { isDraggingInstance, useGroupDragDropState } from '@/composables/instanceGroup'
import { useHasMinecraftLicense } from '@/composables/minecraftLicense'
import { vSharedTooltip } from '@/directives/sharedTooltip'
import { isHorizonInstance } from '@xmcl/instance'

const props = defineProps<{
  path: string
  inside?: boolean
  pinned?: boolean
}>()
const emit = defineEmits(['arrange', 'drop-save', 'group', 'toggle-pin'])

const { instances, selectedInstance } = injection(kInstances)
const { t } = useI18n()
const { hasMinecraftLicense } = useHasMinecraftLicense()
const { isLaunching, isRunning, launch } = injection(kInstanceLaunchCoordinator)
const { onClick: onLaunchClick } = injection(kLaunchButton)
const instance = computed(() => instances.value.find((i) => i.path === props.path))
const horizonLocked = computed(() => !!instance.value && isHorizonInstance(instance.value) && !hasMinecraftLicense.value)
const name = computed(() => {
  if (!instance.value) return ''
  if (instance.value.name) return instance.value.name
  if (instance.value.runtime.minecraft) return `Minecraft ${instance.value.runtime.minecraft}`
  return ''
})
const runtimes = computed(() => {
  const inst = instance.value
  if (!inst) return []
  const iconAndVersion = [] as { icon: string; text: string }[]
  if (inst.runtime.minecraft) iconAndVersion.push({ icon: BuiltinImages.minecraft, text: inst.runtime.minecraft })
  if (inst.runtime.forge) iconAndVersion.push({ icon: BuiltinImages.forge, text: inst.runtime.forge })
  if (inst.runtime.labyMod) iconAndVersion.push({ icon: BuiltinImages.labyMod, text: inst.runtime.labyMod })
  if (inst.runtime.neoForged) iconAndVersion.push({ icon: BuiltinImages.neoForged, text: inst.runtime.neoForged })
  if (inst.runtime.fabricLoader) iconAndVersion.push({ icon: BuiltinImages.fabric, text: inst.runtime.fabricLoader })
  if (inst.runtime.quiltLoader) iconAndVersion.push({ icon: BuiltinImages.quilt, text: inst.runtime.quiltLoader })
  if (inst.runtime.optifine) iconAndVersion.push({ icon: BuiltinImages.optifine, text: inst.runtime.optifine })
  if (inst.runtime.horizon) iconAndVersion.push({ icon: BuiltinImages.horizon, text: `Horizon (${inst.runtime.horizon})` })
  return iconAndVersion
})

const router = useRouter()

const { select } = injection(kInstance)

const { status } = useInstanceServerStatus(instance)
const favicon = computed(() => {
  const inst = instance.value
  if (!inst) return ''
  return getInstanceIcon(inst, inst.server ? status.value : undefined)
})

const getItems = useInstanceContextMenuItems(instance)

const route = useRoute()
const isActive = computed(() => {
  if (props.path !== selectedInstance.value) return false
  // Active when the current route is hosted by the instance HomeLayout
  // (e.g. '/', '/mods', '/save', '/resourcepacks', '/shaderpacks', '/base-setting')
  return route.matched[0]?.path === '/'
})

const navigate = () => {
  if (router.currentRoute.value.path !== '/') {
    router.push('/').then(() => {
      select(props.path)
    })
  } else {
    select(props.path)
  }
}

const launchInstance = () => {
  void launch(props.path, async () => {
    select(props.path)
    await nextTick()
    await onLaunchClick()
  }).catch(console.error)
}

const onDragStart = (e: DragEvent) => {
  const img = new Image(54, 54)
  img.style.maxHeight = '54px'
  img.style.maxWidth = '54px'
  img.src = favicon.value
  e.dataTransfer?.setDragImage(img, 0, 0)
  e.dataTransfer!.effectAllowed = 'move'
  e.dataTransfer!.dropEffect = 'move'
  img.onload = () => {
    img.height = 54
    img.width = 54
    img.style.maxHeight = '54px'
    img.style.maxWidth = '54px'
  }
  e.dataTransfer!.setData('instance', props.path)
  dragging.value = true
  isDraggingInstance.value = true
}

const { dragging, overState, onDragEnd, onDragEnter, onDragLeave, onDragOver, onDrop } = useGroupDragDropState(emit, computed(() => props.inside))
</script>

<style scoped>
.sidebar-instance-wrapper {
  position: relative;
  width: 100%;
  height: 56px; /* 48px content + 4px top + 4px bottom margin */
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.sidebar-instance {
  position: relative;
  display: block;
  width: 48px;
  height: 48px;
  cursor: pointer;
}

.sidebar-instance__content {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  overflow: hidden;
  background-color: transparent;
  transition:
    border-radius 0.22s cubic-bezier(0.34, 1.56, 0.64, 1),
    transform 0.2s cubic-bezier(0.22, 1, 0.36, 1),
    box-shadow 0.22s ease;
  /* The avatar is purely decorative during drag operations - the wrapping
     div is the only drop target. */
  pointer-events: none;
}

.sidebar-instance:hover .sidebar-instance__content {
  transform: scale(1.06);
}

.sidebar-instance:active .sidebar-instance__content {
  transform: scale(0.94);
  transition-duration: 0.1s;
}

/* But still allow click + context menu when not dragging */
.sidebar-instance:hover .sidebar-instance__content,
.sidebar-instance--active .sidebar-instance__content {
  border-radius: 16px;
}

.sidebar-instance--active .sidebar-instance__content {
  box-shadow: 0 0 0 2px #38bdf8, 0 0 16px rgba(56, 189, 248, 0.65);
  border-radius: 14px;
}

.frost-active-pill {
  background: var(--frost-glass-bg);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  border: 1px solid var(--frost-glass-border);
  border-radius: 12px;
  padding: 6px 12px;
  box-shadow: var(--frost-glass-shadow);
}

.frost-runtime-chip {
  background: var(--frost-chip-bg);
  border: 1px solid var(--frost-chip-border);
}

.sidebar-instance__image {
  width: 100%;
  height: 100%;
  pointer-events: none;
  user-select: none;
  -webkit-user-drag: none;
}

.sidebar-instance__status {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.55);
  pointer-events: none;
}

.sidebar-instance__status--running {
  inset: auto 2px 2px auto;
  width: 20px;
  height: 20px;
  border: 2px solid rgb(var(--v-theme-surface));
  border-radius: 50%;
  background: rgb(var(--v-theme-success));
  box-shadow: 0 0 10px rgba(34, 197, 94, 0.75);
  animation: frostRunningBeacon 2s ease-in-out infinite;
}

@keyframes frostRunningBeacon {
  0%, 100% { transform: scale(1); }
  50% { transform: scale(1.12); }
}

.sidebar-instance__indicator {
  position: absolute;
  left: -12px;
  top: 50%;
  width: 4px;
  height: 0;
  border-radius: 0 4px 4px 0;
  background-color: white;
  transform: translateY(-50%);
  transition: height 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  opacity: 0.85;
  pointer-events: none;
}

.sidebar-instance:hover .sidebar-instance__indicator {
  height: 20px;
}

.sidebar-instance--active .sidebar-instance__indicator {
  height: 36px;
}
</style>
