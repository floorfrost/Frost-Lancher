<template>
  <v-dialog
    v-model="isShown"
    :width="addService ? 700 : 480"
    :persistent="false"
    transition="fade-transition"
    content-class="elevation-0"
  >
    <!-- OneClient Frost Launcher Login Window Container -->
    <div
      class="oc-profile-dialog flex flex-col w-full overflow-hidden transition-all duration-300"
      :class="addService ? 'h-[80vh] max-h-[800px]' : 'max-h-[700px]'"
    >
      <div class="oc-profile-dialog__accent" aria-hidden="true" />

      <div class="flex items-center justify-between gap-3 px-6 pt-4 pb-3 border-b border-[var(--oc-border,rgba(255,255,255,0.1))]">
        <div class="flex items-center gap-2.5 min-w-0">
          <img
            :src="resolvedIsDark ? frostLogoDark : frostLogoLight"
            alt="Frost Launcher"
            class="h-6 w-auto object-contain select-none"
          >
          <span class="text-xs font-semibold text-[var(--oc-text-secondary,#8a91a6)]">
            · {{ addService ? 'Auth Services' : 'Minecraft Account Sign In' }}
          </span>
        </div>
        <button
          type="button"
          class="oc-profile-close"
          aria-label="Close"
          @click="isShown = false"
        >
          <v-icon size="17">close</v-icon>
        </button>
      </div>

      <transition name="fade-transition" mode="out-in">
        <div
          v-if="addService"
          :key="2"
          class="w-full flex-1 min-h-0 flex flex-col overflow-hidden"
        >
          <UserCardAddYggdrasilService
            class="w-full flex-1 min-h-0"
            @back="onBackFromAddService"
          />
        </div>
        <div
          v-else
          :key="1"
          class="flex flex-col w-full flex-1 min-h-0 relative overflow-y-auto invisible-scroll"
        >
          <div class="w-full flex justify-center items-start pt-5 px-6 pb-6">
            <UserLoginForm
              :inside="false"
              :options="options"
              class="w-full max-w-md"
              @login="onLogin()"
              @add-service="onAddService"
            />
          </div>
        </div>
      </transition>
    </div>
  </v-dialog>
</template>

<script lang="ts" setup>
import frostLogoDark from "@/assets/frost-logo-dark.png";
import frostLogoLight from "@/assets/frost-logo-light.png";
import { useService } from "@/composables";
import { useOneClientTheme } from "@/composables/oneClientTheme";
import { UserServiceKey } from "@xmcl/runtime-api";
import UserCardAddYggdrasilService from "./UserCardAddYggdrasilService.vue";
import UserLoginForm from "./UserLoginForm.vue";

const props = defineProps<{ value: boolean }>();
const emit = defineEmits(["input"]);

const isShown = computed({
  get: () => props.value,
  set: (val) => emit("input", val),
});

const { abortLogin } = useService(UserServiceKey);
const { resolvedIsDark } = useOneClientTheme();

const options = ref(undefined as any);
const addService = ref(false);

const onLogin = () => {
  options.value = undefined;
  isShown.value = false;
};

const onAddService = () => {
  addService.value = true;
};

const onBackFromAddService = () => {
  addService.value = false;
};

watch(isShown, (v) => {
  if (!v) {
    addService.value = false;
    options.value = undefined;
    // Dismissing the dialog while a login (e.g. device code / OAuth flow)
    // is in-flight would otherwise leave the backend login blocked
    // waiting for user interaction that will never come. Abort it so
    // the lock is released. No-op if no login is in progress.
    abortLogin();
  }
});
</script>

<style scoped>
.oc-profile-dialog {
  background: var(--oc-page-elevated, #151c22);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.12));
  border-radius: calc(16px * var(--oc-radius-scale, 1));
  box-shadow: var(--surface-shadow, 0 24px 48px -12px rgba(0, 0, 0, 0.68));
  color: var(--oc-text, #d5dbff);
  font-family: var(--oc-font-sans, 'Inter', sans-serif);
}

.oc-profile-dialog__accent {
  height: 3px;
  width: 100%;
  background: linear-gradient(90deg, var(--oc-brand, #2b4bff), var(--oc-brand-text, #93a8ff));
  flex-shrink: 0;
}

.oc-profile-close {
  width: 30px;
  height: 30px;
  border-radius: calc(8px * var(--oc-radius-scale, 1));
  border: 0;
  background: transparent;
  color: var(--oc-text-secondary, #8a91a6);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.oc-profile-close:hover {
  background: var(--oc-ghost-hover, rgba(255, 255, 255, 0.12));
  color: var(--oc-text, #ffffff);
}
</style>
