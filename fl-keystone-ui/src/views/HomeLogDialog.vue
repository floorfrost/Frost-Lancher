<template>
  <v-dialog
    v-model="isShown"
    :width="1200"
    :content-props="{ 'aria-labelledby': 'log-dialog-title' }"
  >
    <div data-testid="log-dialog" class="oc-log-dialog flex flex-col overflow-hidden">
      <!-- OneClient Modal Header -->
      <header class="oc-log-dialog__header select-none">
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="oc-log-dialog__emblem" aria-hidden="true">
              <v-icon size="20">article</v-icon>
            </div>
            <div class="min-w-0">
              <h2 id="log-dialog-title" class="oc-log-dialog__title truncate">
                {{ t("logsCrashes.title") }}
              </h2>
              <div class="oc-log-dialog__subtitle truncate">
                {{ instanceName }}
              </div>
            </div>
          </div>

          <button
            type="button"
            class="oc-btn-ghost h-8 w-8 inline-flex items-center justify-center cursor-pointer"
            :aria-label="t('shared.close')"
            @click="hide"
          >
            <v-icon size="18">close</v-icon>
          </button>
        </div>

        <!-- OneClient Segmented Tabs -->
        <nav class="oc-log-tabs" role="tablist" :aria-label="t('logsCrashes.title')">
          <button
            type="button"
            role="tab"
            :aria-selected="data.tab === 0"
            :disabled="data.loadingList"
            class="oc-log-tab"
            :class="{ 'is-active': data.tab === 0 }"
            @click="goLog"
          >
            <v-icon size="16">description</v-icon>
            <span>{{ t("logsCrashes.logs") }}</span>
            <span v-if="data.logs.length > 0" class="oc-log-tab__badge">
              {{ data.logs.length }}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            :aria-selected="data.tab === 1"
            :disabled="data.loadingList"
            class="oc-log-tab"
            :class="{ 'is-active': data.tab === 1 }"
            @click="goCrash"
          >
            <v-icon size="16">bug_report</v-icon>
            <span>{{ t("logsCrashes.crashes") }}</span>
            <span v-if="data.crashes.length > 0" class="oc-log-tab__badge">
              {{ data.crashes.length }}
            </span>
          </button>

          <button
            v-if="data.serverLogs.length > 0"
            type="button"
            role="tab"
            :aria-selected="data.tab === 2"
            :disabled="data.loadingList"
            class="oc-log-tab"
            :class="{ 'is-active': data.tab === 2 }"
            @click="goServerLogs"
          >
            <v-icon size="16">dns</v-icon>
            <span>{{ t("logsCrashes.serverLogs") }}</span>
            <span class="oc-log-tab__badge">
              {{ data.serverLogs.length }}
            </span>
          </button>
        </nav>
      </header>

      <div class="oc-log-dialog__body">
        <v-tabs-window v-model="data.tab" class="bg-transparent">
          <v-tabs-window-item :value="0">
            <TabItem
              log
              :visible="data.tab === 0 && isShown"
              :files="data.logs"
              :refreshing="data.loadingList"
              :get-file-content="_getLogContent"
              :remove-file="removeLog"
              :show-file="_showLog"
            />
          </v-tabs-window-item>
          <v-tabs-window-item :value="1">
            <TabItem
              :visible="data.tab === 1 && isShown"
              :files="data.crashes"
              :refreshing="data.loadingList"
              :get-file-content="_getCrashReportContent"
              :get-launch-id="_getCrashReportLaunchId"
              :remove-file="removeCrashReport"
              :show-file="_showCrashReport"
            />
          </v-tabs-window-item>
          <v-tabs-window-item :value="2">
            <TabItem
              log
              :visible="data.tab === 2 && isShown"
              :files="data.serverLogs"
              :refreshing="data.loadingList"
              :get-file-content="_getServerLogContent"
              :remove-file="removeServerLog"
              :show-file="_showServerLog"
            />
          </v-tabs-window-item>
        </v-tabs-window>
      </div>
    </div>
  </v-dialog>
</template>

<script lang="ts" setup>
import { useService } from "@/composables";
import { kInstance } from "@/composables/instance";
import { injection } from "@/util/inject";
import { InstanceLogServiceKey } from "@xmcl/runtime-api";
import { useDialog } from "../composables/dialog";
import TabItem from "./HomeLogDialogTab.vue";

const {
  listLogs,
  listCrashReports,
  listServerLogs,
  removeLog: rmLog,
  removeCrashReport: rmCrash,
  removeServerLog: rmServerLog,
  getCrashReportContent,
  findLaunchByCrashReport,
  getLogContent,
  getServerLogContent,
  showLog,
  showCrash: showCrashReport,
  showServerLog: showServerLogFile,
} = useService(InstanceLogServiceKey);
const { isShown, hide } = useDialog("log");
const { t } = useI18n();

const { path, name: instanceName } = injection(kInstance);

const data = reactive({
  tab: null as any as number,
  loadingContent: false,
  loadingList: false,
  logs: [] as string[],
  crashes: [] as string[],
  serverLogs: [] as string[],
});
const _getLogContent = (name: string) => getLogContent(path.value, name);
const _getCrashReportContent = (name: string) =>
  getCrashReportContent(path.value, name);
const _getCrashReportLaunchId = (name: string) =>
  findLaunchByCrashReport(path.value, name).then((launch) => launch?.launchId);
const _getServerLogContent = (name: string) =>
  getServerLogContent(path.value, name);
const _showLog = (name: string) => showLog(path.value, name);
const _showCrashReport = (name: string) => showCrashReport(path.value, name);
const _showServerLog = (name: string) => showServerLogFile(path.value, name);

function loadLogs() {
  data.loadingList = true;
  listLogs(path.value)
    .then((l) => {
      data.logs = l;
    })
    .finally(() => {
      data.loadingList = false;
    });
}
function loadCrashes() {
  data.loadingList = true;
  listCrashReports(path.value)
    .then((l) => {
      data.crashes = l;
    })
    .finally(() => {
      data.loadingList = false;
    });
}
function loadServerLogs() {
  data.loadingList = true;
  listServerLogs(path.value)
    .then((l) => {
      data.serverLogs = l;
    })
    .finally(() => {
      data.loadingList = false;
    });
}
async function removeLog(name: string) {
  await rmLog(path.value, name);
  loadLogs();
}
async function removeCrashReport(name: string) {
  await rmCrash(path.value, name);
  loadCrashes();
}
async function removeServerLog(name: string) {
  await rmServerLog(path.value, name);
  loadServerLogs();
}
watch(isShown, (s) => {
  if (s) {
    data.tab = 0;
    loadLogs();
    // Eagerly load the server logs so the Server Logs tab only appears when
    // the instance has actually produced any (and its badge count is right).
    loadServerLogs();
  } else {
    data.logs = [];
    data.crashes = [];
    data.serverLogs = [];
  }
});
function goLog() {
  data.tab = 0;

  loadLogs();
}
function goCrash() {
  data.tab = 1;
  loadCrashes();
}
function goServerLogs() {
  data.tab = 2;
  loadServerLogs();
}
</script>

<style scoped>
.oc-log-dialog {
  background: var(--oc-page, #11171c);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  border-radius: calc(14px * var(--oc-radius-scale, 1));
  box-shadow: 0 24px 60px -12px rgba(0, 0, 0, 0.65);
  color: var(--oc-text, #d5dbff);
}

.oc-log-dialog__header {
  display: flex;
  flex-direction: column;
  gap: 14px;
  padding: 16px 20px 14px;
  background: var(--oc-page-elevated, #151c22);
  border-bottom: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
}

.oc-log-dialog__emblem {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  background: var(--oc-brand-soft, rgba(43, 75, 255, 0.22));
  color: var(--oc-brand, #2b4bff);
  flex-shrink: 0;
}

.oc-log-dialog__title {
  margin: 0;
  font-size: 17px;
  font-weight: 600;
  line-height: 1.25;
  color: var(--oc-text, #d5dbff);
}

.oc-log-dialog__subtitle {
  margin-top: 2px;
  font-size: 12px;
  color: var(--oc-text-secondary, #8a91a6);
}

.oc-log-tabs {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  width: fit-content;
  max-width: 100%;
  padding: 4px;
  border-radius: calc(10px * var(--oc-radius-scale, 1));
  background: var(--oc-component, #1e2730);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
}

.oc-log-tab {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 32px;
  padding: 0 12px;
  border-radius: calc(7px * var(--oc-radius-scale, 1));
  font-size: 13px;
  font-weight: 500;
  color: var(--oc-text-secondary, #8a91a6);
  background: transparent;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease;
}

.oc-log-tab:hover:not(.is-active):not(:disabled) {
  background: var(--oc-ghost-hover, rgba(255, 255, 255, 0.1));
  color: var(--oc-text, #d5dbff);
}

.oc-log-tab.is-active {
  background: var(--oc-brand, #2b4bff);
  color: var(--oc-on-brand, #ffffff);
}

.oc-log-tab:disabled {
  opacity: 0.5;
  cursor: default;
}

.oc-log-tab__badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 18px;
  padding: 0 6px;
  border-radius: 9999px;
  font-size: 11px;
  font-weight: 600;
  background: rgba(255, 255, 255, 0.14);
  color: inherit;
}

.oc-log-tab:not(.is-active) .oc-log-tab__badge {
  background: var(--oc-ghost, rgba(255, 255, 255, 0.08));
  color: var(--oc-text-secondary, #8a91a6);
}

.oc-log-dialog__body {
  background: var(--oc-page, #11171c);
}
</style>
