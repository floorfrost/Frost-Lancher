<template>
  <div class="oc-language-page" data-testid="oneclient-language">
    <div class="oc-lang-sec-header">AVAILABLE LANGUAGES</div>
    <div class="flex flex-col gap-1">
      <button
        v-for="item in locales"
        :key="item.locale"
        type="button"
        class="oc-lang-row"
        :class="{ 'is-selected': selectedLocale === item.locale }"
        @click="selectedLocale = item.locale"
      >
        <div class="flex-1 min-w-0 text-left">
          <div class="text-[15px] font-semibold text-[var(--oc-text)]">
            {{ item.name }}
          </div>
          <div class="text-xs text-[var(--oc-text-secondary)]">
            {{ item.locale }}
          </div>
        </div>
        <v-icon
          v-if="selectedLocale === item.locale"
          size="20"
          color="primary"
        >
          check
        </v-icon>
      </button>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { useSettings } from '@/composables/setting'

const { locales, selectedLocale } = useSettings()
</script>

<style scoped>
.oc-lang-sec-header {
  padding: 8px 0 8px 2px;
  font-size: 13px;
  font-weight: 500;
  color: var(--oc-text-secondary);
}

.oc-lang-row {
  display: flex;
  align-items: center;
  gap: 16px;
  width: 100%;
  padding: 12px 16px;
  border-radius: calc(12px * var(--oc-radius-scale, 1));
  background: var(--oc-page-elevated);
  cursor: pointer;
  transition: background-color 0.14s ease, border-color 0.14s ease;
}

.oc-lang-row:hover {
  background: var(--oc-card);
}
</style>
