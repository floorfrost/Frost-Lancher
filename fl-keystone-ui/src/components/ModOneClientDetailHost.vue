<template>
  <div class="oc-mod-detail-wrap flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
    <!-- Top Back Bar -->
    <div class="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-[12px] border border-[var(--oc-border)] bg-[var(--oc-page-elevated)] flex-shrink-0">
      <div class="flex items-center gap-3 min-w-0">
        <button
          type="button"
          data-testid="mod-detail-back"
          class="oc-btn-secondary h-8 px-3 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer flex-shrink-0"
          @click="$emit('back')"
        >
          <v-icon size="15">arrow_back</v-icon>
          <span>Back to Mods</span>
        </button>

        <div class="flex items-center gap-2 min-w-0">
          <span class="text-sm font-semibold text-[var(--oc-text)] truncate">
            {{ title || 'Mod Details' }}
          </span>
          <span
            v-if="providerLabel"
            class="inline-flex items-center px-2 h-5 rounded-full text-[11px] font-medium bg-[var(--oc-ghost)] text-[var(--oc-text-secondary)] border border-[var(--oc-border)] flex-shrink-0"
          >
            {{ providerLabel }}
          </span>
        </div>
      </div>

      <slot name="header-extra" />
    </div>

    <!-- Detail Container styled in OneClient tokens -->
    <div
      id="right-pane"
      class="oc-mod-detail-host flex-1 min-h-0 overflow-y-auto oc-scroll rounded-[14px] border border-[var(--oc-border)] bg-[var(--oc-page-elevated)]"
    >
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  title?: string
  providerLabel?: string
}>()

defineEmits<{
  (e: 'back'): void
}>()
</script>

<style scoped>
.oc-mod-detail-host :deep(.mod-detail) {
  color: var(--oc-text);
  background: transparent;
}

.oc-mod-detail-host :deep(.header-container) {
  background: var(--oc-card) !important;
  border-color: var(--oc-border) !important;
  border-radius: 14px !important;
  backdrop-filter: none !important;
}

.oc-mod-detail-host :deep(.detail-tabs) {
  background: var(--oc-card) !important;
  border-color: var(--oc-border) !important;
}

.oc-mod-detail-host :deep(.detail-tab) {
  color: var(--oc-text-secondary) !important;
}

.oc-mod-detail-host :deep(.detail-tab.v-tab--selected) {
  background: var(--oc-brand-soft) !important;
  color: var(--oc-text) !important;
  border-color: var(--oc-brand) !important;
  box-shadow: none !important;
}

.oc-mod-detail-host :deep(.modern-expansion-panel .v-expansion-panel) {
  background: var(--oc-card) !important;
  border-color: var(--oc-border) !important;
}

.oc-mod-detail-host :deep(.v-card) {
  background: var(--oc-card);
  border-color: var(--oc-border);
}

.oc-mod-detail-host :deep(.v-btn.bg-primary),
.oc-mod-detail-host :deep(.v-btn[color='primary'].v-btn--variant-flat) {
  background: var(--oc-brand) !important;
  color: #ffffff !important;
}

.oc-scroll::-webkit-scrollbar {
  width: 6px;
}

.oc-scroll::-webkit-scrollbar-thumb {
  background: var(--oc-border, rgba(255, 255, 255, 0.14));
  border-radius: 999px;
}
</style>
