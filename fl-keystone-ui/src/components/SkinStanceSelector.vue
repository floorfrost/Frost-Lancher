<template>
  <div class="skin-stance-selector flex flex-col gap-2">
    <div class="text-[10px] font-semibold uppercase tracking-widest opacity-60 flex items-center justify-between gap-2">
      <span>{{ t('userSkin.stageAnimation', 'Stage Animation') }}</span>
      <span
        class="text-[10px] font-semibold truncate max-w-[140px] text-right normal-case tracking-normal"
        :style="{ color: activeAnimationOption.accentHex }"
      >
        {{ activeAnimationOption.shortName }}
      </span>
    </div>
    <div class="flex flex-wrap gap-1.5">
      <button
        v-for="opt of options"
        :key="opt.id"
        type="button"
        class="stance-chip py-1 px-2 rounded-lg border text-[11px] font-medium flex items-center justify-center gap-1 transition-all cursor-pointer"
        :class="selectedAnimation === opt.id ? 'stance-chip--active font-semibold' : 'stance-chip--idle'"
        :style="selectedAnimation === opt.id ? {
          borderColor: opt.accentHex,
          color: opt.accentHex,
          backgroundColor: `${opt.accentHex}22`,
          boxShadow: `0 0 12px ${opt.accentHex}33`,
        } : undefined"
        :title="opt.name"
        @click="selectedAnimation = opt.id"
      >
        <v-icon size="13" :style="selectedAnimation === opt.id ? { color: opt.accentHex } : undefined">
          {{ opt.icon }}
        </v-icon>
        <span>{{ opt.shortName }}</span>
      </button>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { useSkinAnimation } from '@/composables/userSkinAnimation'

const { t } = useI18n()
const { selectedAnimation, activeAnimationOption, options } = useSkinAnimation()
</script>

<style scoped>
.stance-chip--idle {
  background: rgba(var(--v-theme-on-surface), 0.04);
  border-color: rgba(var(--v-theme-on-surface), 0.1);
  color: inherit;
  opacity: 0.78;
}

.stance-chip--idle:hover {
  opacity: 1;
  border-color: rgba(56, 189, 248, 0.45);
  background: rgba(56, 189, 248, 0.1);
  transform: translateY(-1px);
}

@media (prefers-reduced-motion: reduce) {
  .stance-chip {
    transition: none !important;
    transform: none !important;
  }
}
</style>
