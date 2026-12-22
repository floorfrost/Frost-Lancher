<template>
  <div
    role="button"
    tabindex="0"
    :aria-disabled="disabled"
    class="oc-log-item flex items-center gap-3 px-3.5 py-2.5 transition-colors"
    :class="{ 'is-disabled': disabled }"
    @click="!disabled && openFile(source.name)"
    @keydown.enter.prevent="!disabled && openFile(source.name)"
  >
    <div class="oc-log-item__icon flex-shrink-0" :class="{ 'is-crash': isCrash }" aria-hidden="true">
      <v-icon size="18">{{ isCrash ? 'bug_report' : 'description' }}</v-icon>
    </div>

    <div class="min-w-0 flex-1 text-sm font-medium text-[var(--oc-text)] truncate">
      {{ source.name }}
    </div>

    <div class="flex items-center gap-1 flex-shrink-0">
      <button
        v-shared-tooltip="() => t('logsCrashes.showFile')"
        type="button"
        :disabled="disabled"
        class="oc-log-item__btn"
        :aria-label="t('logsCrashes.showFile')"
        @click.prevent.stop="showFile(source.name)"
      >
        <v-icon size="18">folder_open</v-icon>
      </button>
      <button
        v-shared-tooltip="() => t('shared.delete')"
        type="button"
        :disabled="disabled"
        class="oc-log-item__btn oc-log-item__btn--danger"
        :aria-label="t('shared.delete')"
        @click.prevent.stop="removeFile(source.name)"
      >
        <v-icon size="18">delete</v-icon>
      </button>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { vSharedTooltip } from '@/directives/sharedTooltip'

const { t } = useI18n()

defineProps<{
  source: { name: string; id: string }
  isCrash?: boolean
  disabled: boolean
  removeFile(file: string): Promise<void>
  showFile(file: string): void
  openFile(file: string): void
}>()
</script>

<style scoped>
.oc-log-item {
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated, #151c22);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  cursor: pointer;
}

.oc-log-item:hover:not(.is-disabled) {
  background: var(--oc-card, #1a2229);
  border-color: var(--oc-border-hover, rgba(255, 255, 255, 0.2));
}

.oc-log-item.is-disabled {
  opacity: 0.5;
  cursor: default;
}

.oc-log-item__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: calc(8px * var(--oc-radius-scale, 1));
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.18));
  color: var(--oc-brand, #2b4bff);
}

.oc-log-item__icon.is-crash {
  background: rgba(244, 63, 94, 0.15);
  color: #fb7185;
}

.oc-log-item__btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: calc(7px * var(--oc-radius-scale, 1));
  color: var(--oc-text-secondary, #8a91a6);
  background: transparent;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.oc-log-item__btn:hover:not(:disabled) {
  background: var(--oc-ghost-hover, rgba(255, 255, 255, 0.12));
  color: var(--oc-text, #d5dbff);
}

.oc-log-item__btn--danger:hover:not(:disabled) {
  background: rgba(239, 68, 68, 0.15);
  color: #f87171;
}
</style>
