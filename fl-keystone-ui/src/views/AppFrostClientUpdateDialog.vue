<template>
  <v-dialog
    v-model="dialogVisible"
    data-testid="frost-client-update-dialog"
    max-width="520"
    :persistent="updating"
    transition="dialog-bottom-transition"
  >
    <div
      v-if="pendingUpdate"
      class="surface-dialog-shell relative flex flex-col overflow-hidden p-6 gap-4"
    >
      <v-btn
        data-testid="frost-client-update-close"
        icon
        size="small"
        variant="flat"
        :disabled="updating"
        aria-label="Close Frost Client update dialog"
        class="!absolute top-3 right-3 z-10 frost-update-close"
        @click="dismiss()"
      >
        <v-icon size="18">close</v-icon>
      </v-btn>

      <div class="flex items-center gap-2 pr-8 flex-wrap">
        <span class="frost-update-badge inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide border">
          <v-icon size="14">system_update</v-icon>
          {{ t('frostClient.updateBadge') }}
        </span>
        <span class="text-xs opacity-70 truncate">
          {{ pendingUpdate.instanceName }} · Minecraft {{ pendingUpdate.minecraftVersion }}
        </span>
      </div>

      <div class="flex flex-col gap-1.5">
        <h2
          data-testid="frost-client-update-title"
          class="text-xl font-bold tracking-tight leading-snug"
        >
          {{ t('frostClient.updateTitle') }}
        </h2>
        <p class="text-sm leading-relaxed opacity-85">
          {{ t('frostClient.updateDescription', { current: pendingUpdate.currentVersion, target: pendingUpdate.targetVersion }) }}
        </p>
      </div>

      <div class="frost-update-compare rounded-xl border px-4 py-3 flex items-center justify-between gap-3 text-xs">
        <div class="flex flex-col gap-0.5 min-w-0">
          <span class="opacity-60 uppercase tracking-wider text-[10px] font-semibold">
            {{ t('frostClient.updatePreviousLabel') }}
          </span>
          <span class="font-mono truncate opacity-85">
            {{ pendingUpdate.oldModFiles[0]?.fileName || `v${pendingUpdate.currentVersion}` }}
          </span>
        </div>
        <v-icon size="18" class="shrink-0 opacity-65">arrow_forward</v-icon>
        <div class="flex flex-col gap-0.5 min-w-0 text-right">
          <span class="frost-update-accent uppercase tracking-wider text-[10px] font-semibold">
            {{ t('frostClient.updateLatestLabel') }}
          </span>
          <span class="font-mono font-semibold frost-update-accent truncate">
            {{ pendingUpdate.targetAsset.fileName }}
          </span>
        </div>
      </div>

      <div v-if="updating" class="flex flex-col gap-1.5">
        <v-progress-linear indeterminate color="primary" rounded height="5" />
        <span class="text-xs opacity-80">
          {{ t('frostClient.updatingProgress') }}
        </span>
      </div>

      <v-alert
        v-if="updateError"
        type="error"
        variant="tonal"
        density="compact"
        class="text-xs"
      >
        {{ updateError }}
      </v-alert>

      <div class="flex items-center justify-end gap-2 pt-1">
        <v-btn
          data-testid="frost-client-update-cancel"
          variant="text"
          rounded="pill"
          :disabled="updating"
          @click="dismiss()"
        >
          {{ t('shared.cancel') }}
        </v-btn>
        <v-btn
          data-testid="frost-client-update-confirm"
          color="primary"
          variant="flat"
          rounded="pill"
          class="px-5 font-semibold"
          :loading="updating"
          :disabled="updating"
          @click="applyUpdate()"
        >
          <v-icon start size="18">download</v-icon>
          {{ t('frostClient.updateNow') }}
        </v-btn>
      </div>
    </div>
  </v-dialog>
</template>

<script lang="ts" setup>
import { useFrostClientUpdateState } from '@/composables/frostClientUpdate'

const { t } = useI18n()
const {
  pendingUpdate,
  dialogVisible,
  updating,
  updateError,
  dismiss,
  applyUpdate,
} = useFrostClientUpdateState()
</script>

<style scoped>
.frost-update-close {
  background: var(--oc-ghost, rgba(var(--v-theme-on-surface), 0.08)) !important;
  color: var(--oc-text, inherit) !important;
  border: 1px solid var(--oc-border, transparent);
}

.frost-update-close:hover {
  background: var(--oc-ghost-hover, rgba(var(--v-theme-on-surface), 0.14)) !important;
}

.frost-update-badge {
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.18));
  color: var(--oc-brand-text, rgb(var(--v-theme-primary)));
  border-color: rgba(43, 75, 255, 0.35);
}

.frost-update-accent {
  color: var(--oc-brand-text, rgb(var(--v-theme-primary)));
}

.frost-update-compare {
  background: var(--oc-card, rgba(var(--v-theme-surface), 0.65));
  border-color: var(--oc-border, rgba(var(--v-border-color), var(--v-border-opacity)));
}
</style>
