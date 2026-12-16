<template>
  <component
    :is="to ? 'router-link' : 'div'"
    v-shared-tooltip="tooltip"
    v-context-menu="contextMenu"
    :to="to"
    :id="id"
    class="sidebar-notch-item non-moveable"
    :class="{ 'sidebar-notch-item--link': !!to || clickable, 'sidebar-notch-item--active': active }"
    @click="onClick"
    @dblclick="onDoubleClick"
  >
    <slot>
      <img
        v-if="image"
        class="sidebar-notch-item__image"
        :src="image"
        :width="28"
        :height="28"
      >
      <v-icon v-else class="sidebar-notch-item__icon" :size="iconSize">{{ icon }}</v-icon>
    </slot>
  </component>
</template>

<script lang="ts" setup>
import { VSharedTooltipParam, vSharedTooltip } from '@/directives/sharedTooltip'
import { vContextMenu } from '@/directives/contextMenu'
import { ContextMenuItem } from '@/composables/contextMenu'

const props = defineProps<{
  icon?: string
  iconSize?: number
  image?: string
  tooltip?: () => VSharedTooltipParam
  to?: string
  id?: string
  clickable?: boolean
  active?: boolean
  contextMenu?: () => ContextMenuItem[]
}>()

const emit = defineEmits<{
  (e: 'click', event: MouseEvent): void
  (e: 'dblclick', event: MouseEvent): void
}>()

function onClick(event: MouseEvent) {
  emit('click', event)
}

function onDoubleClick(event: MouseEvent) {
  emit('dblclick', event)
}
</script>

<style scoped>
.sidebar-notch-item {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  cursor: pointer;
  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.18s ease, background-color 0.18s ease;
  position: relative;
  overflow: hidden;
  flex-shrink: 0;
  text-decoration: none;
  color: inherit;
}

.sidebar-notch-item:hover {
  box-shadow: 0 0 16px rgba(56, 189, 248, 0.45), 0 4px 12px rgba(56, 189, 248, 0.26) !important;
}

.sidebar-notch-item:hover .sidebar-notch-item__icon,
.sidebar-notch-item:hover .sidebar-notch-item__image {
  transform: scale(1.1);
}

.sidebar-notch-item[data-testid='nav-settings']:hover .sidebar-notch-item__icon {
  transform: rotate(45deg) scale(1.08);
}

.sidebar-notch-item[data-testid='nav-update-notes']:hover .sidebar-notch-item__icon {
  transform: translate3d(1px, -2px, 0) scale(1.08);
}

.sidebar-notch-item[data-testid='nav-add-instance']:hover .sidebar-notch-item__icon {
  transform: rotate(90deg) scale(1.1);
}

.sidebar-notch-item:active {
  transform: scale(0.95);
  transition: transform 0.1s cubic-bezier(0.22, 1, 0.36, 1);
}

.sidebar-notch-item::before {
  content: '';
  position: absolute;
  inset: 0;
  background: currentColor;
  opacity: 0;
  transition: opacity 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

.sidebar-notch-item:hover::before {
  opacity: 0.08;
}

.sidebar-notch-item:active::before {
  opacity: 0.12;
}

.sidebar-notch-item__icon {
  position: relative;
  z-index: 1;
  transition: transform 0.22s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.sidebar-notch-item__image {
  position: relative;
  z-index: 1;
  border-radius: 8px;
  transition: transform 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}
.dark .sidebar-notch-item .theme--dark.v-icon {
  color: var(--icon-color);
}

.dark .sidebar-notch-item:hover .theme--dark.v-icon {
  color: var(--icon-color-hovered);
}

.sidebar-notch-item.router-link-active,
.sidebar-notch-item.router-link-active .v-icon,
.sidebar-notch-item--active,
.sidebar-notch-item--active .v-icon {
  color: var(--color-primary);
}

.sidebar-notch-item.router-link-active::before,
.sidebar-notch-item--active::before {
  opacity: 0.20;
  background: var(--color-primary);
}

.sidebar-notch-item.router-link-active::after,
.sidebar-notch-item--active::after {
  content: '';
  position: absolute;
  bottom: 2px;
  left: 50%;
  transform: translateX(-50%);
  width: 14px;
  height: 3px;
  border-radius: 9999px;
  background: var(--color-primary, #38bdf8);
  box-shadow: 0 0 10px var(--color-primary, #38bdf8);
  animation: notchActiveDotPop 0.26s cubic-bezier(0.34, 1.56, 0.64, 1) both;
}

@keyframes notchActiveDotPop {
  0% {
    width: 0;
    opacity: 0;
  }
  100% {
    width: 14px;
    opacity: 1;
  }
}
</style>

