<template>
  <v-dialog
    v-model="popupVisible"
    data-testid="owner-update-popup"
    max-width="560"
    transition="dialog-bottom-transition"
  >
    <div
      v-if="activePopupUpdate"
      class="surface-dialog-shell relative flex flex-col overflow-hidden"
    >
      <v-btn
        data-testid="owner-update-popup-x"
        icon
        size="small"
        variant="flat"
        aria-label="Close update popup"
        class="!absolute top-3 right-3 z-10 !bg-black/45 hover:!bg-black/70 !text-white"
        @click="dismissPopup()"
      >
        <v-icon size="18">close</v-icon>
      </v-btn>

      <!-- Optional Hero Image -->
      <div
        v-if="activePopupUpdate.imageUrl && !imageBroken"
        class="relative w-full max-h-64 overflow-hidden bg-slate-950/60 flex items-center justify-center"
      >
        <img
          data-testid="owner-update-popup-image"
          :src="activePopupUpdate.imageUrl"
          :alt="activePopupUpdate.title"
          class="w-full max-h-64 object-cover"
          @error="imageBroken = true"
        />
      </div>

      <!-- Content -->
      <div class="p-6 flex flex-col gap-3">
        <div
          class="flex items-center justify-between gap-2 flex-wrap"
          :class="{ 'pr-10': !activePopupUpdate.imageUrl || imageBroken }"
        >
          <div class="flex items-center gap-2">
            <span
              class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide border"
              style="background: var(--oc-brand-soft, rgba(43, 75, 255, 0.18)); color: var(--oc-brand-text, rgb(var(--v-theme-primary))); border-color: rgba(43, 75, 255, 0.35);"
            >
              <v-icon size="14">campaign</v-icon>
              LAUNCHER UPDATE
            </span>
            <span class="text-xs opacity-65">
              by {{ activePopupUpdate.authorName }}
            </span>
          </div>
          <span v-if="formattedDate" class="text-xs opacity-60">
            {{ formattedDate }}
          </span>
        </div>

        <h2
          data-testid="owner-update-popup-title"
          class="text-xl font-bold tracking-tight leading-snug"
        >
          {{ activePopupUpdate.title }}
        </h2>

        <div
          data-testid="owner-update-popup-description"
          class="text-sm leading-relaxed opacity-85 whitespace-pre-line max-h-64 overflow-y-auto pr-1"
        >
          {{ activePopupUpdate.description }}
        </div>

        <v-divider class="my-1 opacity-20" />

        <div class="flex items-center justify-end">
          <v-btn
            data-testid="owner-update-popup-close"
            color="primary"
            variant="flat"
            rounded="pill"
            class="px-6 font-semibold"
            @click="dismissPopup()"
          >
            Continue
          </v-btn>
        </div>
      </div>
    </div>
  </v-dialog>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { useOwnerUpdates } from '@/composables/ownerUpdates'
import { getLocalDateString } from '@/util/date'

const { activePopupUpdate, popupVisible, dismissPopup } = useOwnerUpdates()
const imageBroken = ref(false)

watch(
  () => activePopupUpdate.value?.id,
  () => {
    imageBroken.value = false
  },
)

const formattedDate = computed(() => {
  const ts = activePopupUpdate.value?.createdAt
  if (!ts) return ''
  return getLocalDateString(ts)
})
</script>
