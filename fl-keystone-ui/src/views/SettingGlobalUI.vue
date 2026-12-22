<template>
  <SettingOneClientAppearance @open-language="emit('open-language')" />
</template>

<script setup lang="ts">
import SettingOneClientAppearance from '@/components/SettingOneClientAppearance.vue'

const emit = defineEmits<{
  (e: 'open-language'): void
}>()
</script>
