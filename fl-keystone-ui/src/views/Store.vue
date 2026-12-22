<template>
  <div
    data-testid="store-page"
    class="store visible-scroll relative flex flex-col flex-1 min-h-0 h-full w-full items-center overflow-auto"
  >
    <router-view v-slot="{ Component }">
      <Transition
        name="frost-page-zoom"
        @after-enter="end"
        @leave="start"
      >
        <component :is="Component" class="flex flex-col w-full flex-1 min-h-0" />
      </Transition>
    </router-view>
  </div>
</template>
<script setup lang="ts">
import { useBlockSharedTooltip } from '@/composables/sharedTooltip'
const { start, end } = useBlockSharedTooltip()
</script>

<style>
.store {
  .v-window__container {
    max-height: 360px;
  }
  .v-carousel__controls {
    position: static !important;
  }
}

</style>
