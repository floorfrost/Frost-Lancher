<template>
  <div
    v-glass-glow="{ tilt: 5 }"
    class="user-skin-card glass-glow-skin-card relative flex flex-col items-center rounded-2xl cursor-pointer select-none group overflow-hidden"
    :class="[
      isSelected ? 'selected' : '',
      isEquipped ? 'is-equipped' : '',
    ]"
    role="button"
    tabindex="0"
    @click="$emit('select', skin)"
    @keydown.enter.prevent="$emit('select', skin)"
    @keydown.space.prevent="$emit('select', skin)"
  >
    <span class="glass-spotlight-fx" aria-hidden="true" />

    <!-- Skin Preview Stage -->
    <div class="skin-preview-area relative w-full flex flex-col items-center justify-center pt-8 pb-3.5 px-3">
      <!-- Equipped / Selected Ambient Aura -->
      <div
        class="skin-card-aura absolute inset-0 pointer-events-none"
        :class="{
          'skin-card-aura--equipped': isEquipped,
          'skin-card-aura--selected': isSelected && !isEquipped,
        }"
        aria-hidden="true"
      />

      <!-- 2D Pixel Skin + Pedestal -->
      <div class="relative z-10 flex flex-col items-center">
        <PlayerSkin2D
          :src="skin.url"
          :slim="skin.slim"
          :width="52"
          :height="104"
          class="skin-figure"
        />
        <div
          class="skin-card-pedestal"
          :class="{ 'skin-card-pedestal--equipped': isEquipped }"
          aria-hidden="true"
        />
      </div>

      <!-- Equipped pill -->
      <div
        v-if="isEquipped"
        class="equipped-badge absolute top-2 left-2 z-20 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wide"
      >
        <v-icon size="10" color="white">check</v-icon>
        <span>{{ t('userSkin.equipped') }}</span>
      </div>

      <!-- Model type pill -->
      <div
        class="model-pill absolute top-2 right-2 z-20 px-1.5 py-0.5 rounded-md text-[9px] font-bold uppercase tracking-wide border"
        :class="skin.slim
          ? 'bg-purple-500/20 text-purple-300 border-purple-400/30'
          : 'bg-sky-500/20 text-sky-300 border-sky-400/30'"
      >
        {{ skin.slim ? t('userSkin.slim') : t('userSkin.classic') }}
      </div>

      <!-- Floating frosted action capsule on hover / focus-within -->
      <div
        class="action-bar absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center justify-center gap-1 px-1.5 py-1 rounded-full z-30"
      >
        <v-btn
          v-if="!isEquipped"
          v-shared-tooltip.top="() => t('userSkin.equip')"
          icon
          size="x-small"
          color="success"
          variant="flat"
          @click.stop="$emit('equip', skin)"
        >
          <v-icon size="14">check</v-icon>
        </v-btn>

        <v-btn
          v-shared-tooltip.top="() => t('userSkin.edit')"
          icon
          size="x-small"
          variant="tonal"
          color="primary"
          @click.stop="$emit('edit', skin)"
        >
          <v-icon size="14">edit</v-icon>
        </v-btn>

        <v-btn
          v-shared-tooltip.top="() => t('shared.delete')"
          icon
          size="x-small"
          color="error"
          variant="tonal"
          @click.stop="$emit('delete', skin)"
        >
          <v-icon size="14">delete</v-icon>
        </v-btn>
      </div>
    </div>

    <!-- Frosted Footer Bar -->
    <div class="skin-name-bar relative z-10 w-full px-3 py-2 text-center border-t">
      <div class="text-[11px] font-semibold truncate leading-tight" :title="skin.name">
        {{ skin.name }}
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import PlayerSkin2D from '@/components/PlayerSkin2D.vue'
import { SkinLibraryItem } from '@/composables/userSkinLibrary'
import { vGlassGlow } from '@/directives/glassGlow'
import { vSharedTooltip } from '@/directives/sharedTooltip'

defineProps<{
  skin: SkinLibraryItem
  isSelected: boolean
  isEquipped: boolean
}>()

defineEmits<{
  (e: 'select', skin: SkinLibraryItem): void
  (e: 'equip', skin: SkinLibraryItem): void
  (e: 'edit', skin: SkinLibraryItem): void
  (e: 'delete', skin: SkinLibraryItem): void
}>()

const { t } = useI18n()
</script>

<style scoped>
.user-skin-card {
  background: rgba(var(--v-theme-on-surface), 0.045);
  border: 1px solid rgba(56, 189, 248, 0.18);
  backdrop-filter: blur(14px) saturate(160%);
  box-shadow: 0 8px 24px -6px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.14);
  transform: perspective(700px) rotateX(var(--glass-tilt-x, 0deg)) rotateY(var(--glass-tilt-y, 0deg));
  transition:
    background 0.25s ease,
    border-color 0.25s ease,
    box-shadow 0.25s ease,
    transform 0.2s ease-out;
}

.user-skin-card::before {
  content: '';
  position: absolute;
  top: -50%;
  left: -85%;
  width: 55%;
  height: 200%;
  background: linear-gradient(
    115deg,
    transparent 0%,
    rgba(56, 189, 248, 0.12) 45%,
    rgba(255, 255, 255, 0.28) 50%,
    rgba(56, 189, 248, 0.12) 55%,
    transparent 100%
  );
  transform: rotate(22deg);
  pointer-events: none;
  opacity: 0;
  z-index: 3;
}

.user-skin-card:hover::before {
  opacity: 1;
  left: 155%;
  transition: left 0.75s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.2s ease;
}

.user-skin-card:hover {
  background: rgba(var(--v-theme-on-surface), 0.08);
  border-color: rgba(56, 189, 248, 0.72);
  box-shadow: 0 14px 32px -6px rgba(0, 0, 0, 0.5), 0 0 22px rgba(56, 189, 248, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.26);
}

.user-skin-card.selected {
  background: rgba(var(--v-theme-primary), 0.12);
  border-color: rgb(var(--v-theme-primary));
  box-shadow: 0 0 0 1.5px rgb(var(--v-theme-primary)), 0 10px 28px rgba(56, 189, 248, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.26);
}

.user-skin-card.is-equipped {
  border-color: rgba(52, 211, 153, 0.65);
  background: rgba(16, 185, 129, 0.08);
}

.user-skin-card.selected.is-equipped {
  box-shadow: 0 0 0 1.5px rgba(52, 211, 153, 0.9), 0 10px 28px rgba(16, 185, 129, 0.25);
}

.skin-preview-area {
  min-height: 154px;
}

.skin-card-aura {
  opacity: 0.45;
  background: radial-gradient(ellipse at 50% 78%, rgba(56, 189, 248, 0.14) 0%, transparent 70%);
  transition: opacity 0.25s ease;
}

.skin-card-aura--equipped {
  opacity: 1;
  background: radial-gradient(ellipse at 50% 80%, rgba(52, 211, 153, 0.26) 0%, transparent 72%);
}

.skin-card-aura--selected {
  opacity: 0.9;
  background: radial-gradient(ellipse at 50% 80%, rgba(56, 189, 248, 0.24) 0%, transparent 72%);
}

.skin-figure {
  filter: drop-shadow(0 8px 14px rgba(0, 0, 0, 0.45));
  transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.user-skin-card:hover .skin-figure {
  transform: translateY(-4px) scale(1.09);
}

.skin-card-pedestal {
  width: 68px;
  height: 12px;
  margin-top: -4px;
  border-radius: 50%;
  background: radial-gradient(ellipse at center, rgba(125, 211, 252, 0.32) 0%, transparent 72%);
  border: 1px solid rgba(125, 211, 252, 0.26);
}

.skin-card-pedestal--equipped {
  background: radial-gradient(ellipse at center, rgba(52, 211, 153, 0.4) 0%, transparent 72%);
  border-color: rgba(52, 211, 153, 0.45);
}

.equipped-badge {
  background: linear-gradient(135deg, #10b981, #059669);
  color: #ffffff;
  box-shadow: 0 2px 10px rgba(16, 185, 129, 0.45);
}

.skin-name-bar {
  border-color: rgba(var(--v-theme-on-surface), 0.08);
  background: rgba(var(--v-theme-surface), 0.35);
}

.action-bar {
  opacity: 0;
  transform: translate(-50%, 8px);
  background: rgba(15, 23, 42, 0.78);
  border: 1px solid rgba(125, 211, 252, 0.28);
  backdrop-filter: blur(12px);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);
  transition: opacity 0.22s ease, transform 0.22s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.user-skin-card:hover .action-bar,
.user-skin-card:focus-within .action-bar {
  opacity: 1;
  transform: translate(-50%, 0);
}

@media (prefers-reduced-motion: reduce) {
  .user-skin-card::before {
    display: none;
  }
  .user-skin-card,
  .skin-figure,
  .action-bar {
    transition: none !important;
    transform: none !important;
  }
}
</style>
