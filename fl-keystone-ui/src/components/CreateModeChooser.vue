<template>
  <div class="px-6 py-6 flex flex-col gap-5">
    <div class="text-center max-w-xl mx-auto">
      <div class="text-lg font-bold tracking-tight">
        Choose Your Minecraft Experience
      </div>
      <div class="text-xs text-medium-emphasis mt-1">
        Pick Frost Launcher Client for built-in Fabric mods and FPS tuning, or launch Official Minecraft with the classic vanilla feel.
      </div>
    </div>

    <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
      <!-- Option 1: Continue with Frost Launcher Client -->
      <div
        data-testid="add-instance-choice-frost"
        role="button"
        tabindex="0"
        class="create-mode-card create-mode-card--frost cursor-pointer rounded-2xl border border-cyan-400/35 bg-cyan-400/5 hover:border-cyan-400/80 hover:bg-cyan-400/10 p-5 flex flex-col justify-between gap-4 transition-all select-none"
        @click="emit('select', 'frost-client')"
        @keydown.enter.prevent="emit('select', 'frost-client')"
        @keydown.space.prevent="emit('select', 'frost-client')"
      >
        <div class="flex flex-col gap-3">
          <div class="flex items-start justify-between gap-3">
            <div class="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 bg-cyan-400/15 text-cyan-300 border border-cyan-400/25">
              <v-icon size="24">ac_unit</v-icon>
            </div>
            <div class="flex items-center gap-1.5 flex-wrap justify-end">
              <v-chip size="x-small" color="cyan" variant="flat" class="font-bold uppercase tracking-wider">
                Recommended
              </v-chip>
              <v-chip size="x-small" color="primary" variant="tonal" class="font-semibold">
                Fabric Always
              </v-chip>
            </div>
          </div>

          <div>
            <div class="text-base font-bold leading-snug">
              Continue with Frost Launcher Client
            </div>
            <div class="text-xs text-medium-emphasis mt-1 leading-relaxed">
              Dedicated Frost Client instance running on Fabric with Wardrobe, Capes, Social DM sync, custom naming, and FPS optimization presets.
            </div>
          </div>

          <div class="flex flex-col gap-1.5 pt-1">
            <div class="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
              Available Versions
            </div>
            <div class="flex flex-wrap gap-1.5">
              <v-chip
                v-for="ver in FROST_CLIENT_SUPPORTED_VERSIONS"
                :key="ver"
                size="x-small"
                variant="tonal"
                color="cyan"
                class="font-mono font-semibold"
              >
                {{ ver }}
              </v-chip>
            </div>
          </div>
        </div>

        <v-btn
          block
          color="cyan"
          variant="flat"
          rounded="pill"
          class="font-bold text-black mt-1"
          @click.stop="emit('select', 'frost-client')"
        >
          <span>Continue with Frost Launcher Client</span>
          <v-icon end size="18">arrow_forward</v-icon>
        </v-btn>
      </div>

      <!-- Option 2: Continue with Official Minecraft -->
      <div
        data-testid="add-instance-choice-vanilla"
        role="button"
        tabindex="0"
        class="create-mode-card create-mode-card--vanilla cursor-pointer rounded-2xl border border-white/12 bg-white/[0.03] hover:border-primary/70 hover:bg-primary/5 p-5 flex flex-col justify-between gap-4 transition-all select-none"
        @click="emit('select', 'official')"
        @keydown.enter.prevent="emit('select', 'official')"
        @keydown.space.prevent="emit('select', 'official')"
      >
        <div class="flex flex-col gap-3">
          <div class="flex items-start justify-between gap-3">
            <div class="w-11 h-11 rounded-xl flex items-center justify-center flex-shrink-0 bg-emerald-500/15 border border-emerald-500/25">
              <img :src="BuiltinImages.minecraft" width="26" height="26" alt="Minecraft" class="object-contain" />
            </div>
            <v-chip size="x-small" color="success" variant="tonal" class="font-semibold">
              Original Minecraft Vanilla Feel
            </v-chip>
          </div>

          <div>
            <div class="text-base font-bold leading-snug">
              Continue with Official Minecraft
            </div>
            <div class="text-xs text-medium-emphasis mt-1 leading-relaxed">
              Standard Minecraft setup with original vanilla feel by default, access to every official release and snapshot version, plus optional loaders.
            </div>
          </div>

          <div class="flex flex-wrap gap-1.5 pt-1">
            <v-chip size="x-small" variant="tonal" color="success">
              Vanilla Default
            </v-chip>
            <v-chip size="x-small" variant="tonal" color="primary">
              All Standard Versions
            </v-chip>
            <v-chip size="x-small" variant="tonal">
              Optional Loaders
            </v-chip>
          </div>
        </div>

        <v-btn
          block
          color="primary"
          variant="tonal"
          rounded="pill"
          class="font-bold mt-1"
          @click.stop="emit('select', 'official')"
        >
          <span>Continue with Official Minecraft</span>
          <v-icon end size="18">arrow_forward</v-icon>
        </v-btn>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { BuiltinImages } from '@/constant'
import { FROST_CLIENT_SUPPORTED_VERSIONS } from '@/composables/frostClientBundle'

export type CreateInstanceModeChoice = 'frost-client' | 'official'

const emit = defineEmits<{
  (e: 'select', mode: CreateInstanceModeChoice): void
}>()
</script>

<style scoped>
.create-mode-card {
  box-shadow: 0 8px 24px rgb(0 0 0 / 0.16);
}
.create-mode-card:hover {
  transform: translateY(-2px);
}
</style>
