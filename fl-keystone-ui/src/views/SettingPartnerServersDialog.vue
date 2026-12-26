<template>
  <v-dialog
    v-if="isAdmin"
    v-model="isShown"
    data-testid="partner-servers-dialog"
    max-width="700"
    :persistent="saving"
  >
    <div class="surface-dialog-shell flex flex-col overflow-hidden">
      <!-- Header -->
      <div class="flex items-center justify-between gap-3 px-6 pt-6 pb-4">
        <div class="flex items-center gap-3 min-w-0">
          <div
            class="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
            style="background-color: rgba(245, 158, 11, 0.16)"
          >
            <v-icon size="22" color="amber">workspace_premium</v-icon>
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="text-base font-bold tracking-tight">Add Partner Servers</span>
              <v-chip size="x-small" color="primary" variant="tonal" class="font-weight-bold">
                Admin
              </v-chip>
            </div>
            <div class="text-xs opacity-70 truncate">
              Syncs immediately to the Launcher Servers page and Frost Client ({{ frostUser?.email }})
            </div>
          </div>
        </div>
        <v-btn
          icon
          variant="text"
          size="small"
          :disabled="saving"
          @click="close"
        >
          <v-icon>close</v-icon>
        </v-btn>
      </div>

      <v-divider class="mx-6 opacity-20" />

      <div class="px-6 py-5 flex flex-col gap-5 overflow-y-auto max-h-[76vh]">
        <v-alert
          v-if="localError || saveError"
          type="error"
          variant="tonal"
          density="compact"
          rounded="lg"
          class="text-xs"
        >
          {{ localError || saveError }}
        </v-alert>

        <!-- Add New Partner Server -->
        <form class="flex flex-col gap-3 p-4 rounded-xl border border-white/10 bg-white/5" @submit.prevent="onAddPartner">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <span class="text-xs font-bold uppercase tracking-wider opacity-80">
              Add or Update Partner Server
            </span>
            <span class="text-[11px] opacity-60">
              Enter an existing name to update its IP, or click Edit below
            </span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <v-text-field
              v-model="newName"
              data-testid="partner-server-name-input"
              label="Server Name"
              placeholder="e.g. Dark SMP"
              prepend-inner-icon="badge"
              variant="outlined"
              density="comfortable"
              rounded="lg"
              hide-details="auto"
              :disabled="saving"
            />
            <v-text-field
              v-model="newAddress"
              data-testid="partner-server-ip-input"
              label="Minecraft Server IP Address"
              placeholder="e.g. dark.mcwrite.net:20024"
              prepend-inner-icon="dns"
              variant="outlined"
              density="comfortable"
              rounded="lg"
              hide-details="auto"
              :disabled="saving"
            />
          </div>

          <v-text-field
            v-model="newDescription"
            data-testid="partner-server-desc-input"
            label="Description (optional)"
            placeholder="Short server highlight or perks shown in launcher & Frost Client"
            prepend-inner-icon="notes"
            variant="outlined"
            density="compact"
            rounded="lg"
            hide-details="auto"
            :disabled="saving"
          />

          <div class="flex items-center justify-end gap-2 pt-1">
            <v-btn
              data-testid="partner-server-add-submit"
              type="submit"
              color="primary"
              variant="flat"
              rounded="pill"
              class="px-5 font-semibold"
              :loading="saving"
              :disabled="!canAdd"
            >
              <v-icon start size="18">add</v-icon>
              Add &amp; Update
            </v-btn>
          </div>
        </form>

        <!-- Manage Added Partner Servers -->
        <div class="flex flex-col gap-3">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-2">
              <span class="text-xs font-bold uppercase tracking-wider opacity-80">
                Manage Partner Servers
              </span>
              <v-chip size="x-small" color="amber" variant="tonal" class="font-weight-bold">
                {{ activeCount }} active / {{ partnerServers.length }} total
              </v-chip>
            </div>
            <span class="text-[11px] opacity-60">
              Toggle Keep/Pause, edit details, or remove from Partners
            </span>
          </div>

          <div
            v-if="partnerServers.length === 0"
            data-testid="partner-servers-empty"
            class="p-4 rounded-xl border border-dashed border-white/15 text-center text-xs opacity-70"
          >
            No partner servers added yet. Add a Minecraft server above to show it on the Servers page and in Frost Client.
          </div>

          <div v-else class="flex flex-col gap-2.5">
            <div
              v-for="server in partnerServers"
              :key="server.id"
              data-testid="partner-server-manage-row"
              class="p-3.5 rounded-xl border transition-colors flex flex-col gap-2.5"
              :class="server.enabled ? 'border-amber-500/35 bg-amber-500/10' : 'border-white/10 bg-white/5 opacity-75'"
            >
              <form v-if="editingId === server.id" class="flex flex-col gap-2.5" @submit.prevent="saveEdit(server.id)">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <v-text-field
                    v-model="editName"
                    data-testid="partner-server-edit-name"
                    label="Server Name"
                    variant="outlined"
                    density="compact"
                    rounded="lg"
                    hide-details
                    :disabled="saving"
                  />
                  <v-text-field
                    v-model="editAddress"
                    data-testid="partner-server-edit-ip"
                    label="IP Address"
                    variant="outlined"
                    density="compact"
                    rounded="lg"
                    hide-details
                    :disabled="saving"
                  />
                </div>
                <v-text-field
                  v-model="editDescription"
                  label="Description (optional)"
                  variant="outlined"
                  density="compact"
                  rounded="lg"
                  hide-details
                  :disabled="saving"
                />
                <div class="flex items-center justify-end gap-2">
                  <v-btn
                    size="small"
                    variant="text"
                    :disabled="saving"
                    @click="cancelEdit"
                  >
                    Cancel
                  </v-btn>
                  <v-btn
                    data-testid="partner-server-edit-save"
                    type="submit"
                    size="small"
                    color="primary"
                    variant="flat"
                    :loading="saving"
                  >
                    Save &amp; Update
                  </v-btn>
                </div>
              </form>

              <div v-else class="flex items-center justify-between gap-3 flex-wrap">
                <div class="flex items-center gap-3 min-w-0 flex-1">
                  <div class="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 flex-shrink-0">
                    <v-icon size="18">dns</v-icon>
                  </div>
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="text-sm font-semibold truncate">{{ server.name }}</span>
                      <v-chip
                        size="x-small"
                        :color="server.enabled ? 'success' : 'default'"
                        variant="tonal"
                        class="font-weight-bold"
                      >
                        {{ server.enabled ? 'Active' : 'Paused' }}
                      </v-chip>
                    </div>
                    <div class="text-xs font-mono opacity-75 truncate">
                      {{ formatPartnerServerAddress(server) }}
                    </div>
                  </div>
                </div>

                <div class="flex items-center gap-1.5 flex-shrink-0">
                  <v-switch
                    :model-value="server.enabled"
                    :data-testid="`partner-server-toggle-${server.id}`"
                    color="amber"
                    density="compact"
                    hide-details
                    inset
                    :disabled="saving"
                    :title="server.enabled ? 'Keep active in Partners' : 'Paused (hidden from Partners)'"
                    @update:model-value="onToggleServer(server.id, Boolean($event))"
                  />
                  <v-btn
                    :data-testid="`partner-server-edit-${server.id}`"
                    size="small"
                    variant="tonal"
                    color="primary"
                    rounded="pill"
                    title="Edit partner server"
                    :disabled="saving"
                    @click="startEdit(server)"
                  >
                    <v-icon start size="15">edit</v-icon>
                    Edit
                  </v-btn>
                  <v-btn
                    :data-testid="`partner-server-remove-${server.id}`"
                    icon
                    size="small"
                    variant="text"
                    color="error"
                    title="Remove from Partner Servers"
                    :disabled="saving"
                    @click="onRemoveServer(server)"
                  >
                    <v-icon size="18">delete</v-icon>
                  </v-btn>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <v-divider class="mx-6 opacity-20" />

      <div class="px-6 py-4 flex items-center justify-between gap-2 flex-wrap">
        <span class="text-xs opacity-60">
          Updates apply live to Servers &amp; Frost Client
        </span>
        <v-btn
          variant="text"
          rounded="pill"
          :disabled="saving"
          @click="close"
        >
          Close
        </v-btn>
      </div>
    </div>
  </v-dialog>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { useDialog } from '@/composables/dialog'
import { useFrostAuth } from '@/composables/frostAuth'
import { useNotifier } from '@/composables/notifier'
import {
  DEFAULT_PARTNER_BENEFITS,
  PartnerServersDialogKey,
  type PartnerServerEntry,
  formatPartnerServerAddress,
  parsePartnerServerAddress,
  usePartnerServers,
} from '@/composables/partnerServers'

const { isShown, hide } = useDialog(PartnerServersDialogKey)
const { frostUser, isAdmin } = useFrostAuth()
const { notify } = useNotifier()
const {
  partnerServers,
  activePartnerServers,
  saving,
  saveError,
  addPartnerServer,
  savePartnerServersList,
  refreshRemotePartnerServers,
} = usePartnerServers()

const newName = ref('')
const newAddress = ref('')
const newDescription = ref('')
const localError = ref('')

const editingId = ref<string | null>(null)
const editName = ref('')
const editAddress = ref('')
const editDescription = ref('')

const activeCount = computed(() => activePartnerServers.value.length)
const canAdd = computed(() => Boolean(newName.value.trim() && newAddress.value.trim()))

watch(isShown, (open) => {
  if (open) {
    localError.value = ''
    editingId.value = null
    void refreshRemotePartnerServers()
  }
})

function close() {
  if (saving.value) return
  hide()
}

async function onAddPartner() {
  localError.value = ''
  try {
    await addPartnerServer({
      name: newName.value,
      address: newAddress.value,
      description: newDescription.value,
      enabled: true,
    })
    const addedLabel = `${newName.value.trim()} (${newAddress.value.trim()})`
    newName.value = ''
    newAddress.value = ''
    newDescription.value = ''
    notify({
      level: 'success',
      title: 'Partner Server Updated',
      body: `${addedLabel} is now live on Servers and Frost Client.`,
    })
  } catch (e) {
    localError.value = e instanceof Error ? e.message : 'Failed to add partner server.'
  }
}

async function onToggleServer(id: string, enabled: boolean) {
  localError.value = ''
  const next = partnerServers.value.map((s) => (s.id === id ? { ...s, enabled, updatedAt: Date.now() } : s))
  try {
    await savePartnerServersList(next)
    notify({
      level: 'info',
      title: enabled ? 'Partner Server Enabled' : 'Partner Server Paused',
      body: 'Updated on Servers page and Frost Client.',
    })
  } catch (e) {
    localError.value = e instanceof Error ? e.message : 'Failed to update partner server.'
  }
}

function startEdit(server: PartnerServerEntry) {
  localError.value = ''
  editingId.value = server.id
  editName.value = server.name
  editAddress.value = formatPartnerServerAddress(server)
  editDescription.value = server.description ?? ''
}

function cancelEdit() {
  editingId.value = null
}

async function saveEdit(id: string) {
  localError.value = ''
  const trimmedName = editName.value.trim()
  if (!trimmedName) {
    localError.value = 'Please enter a server name.'
    return
  }
  const parsed = parsePartnerServerAddress(editAddress.value)
  if (!parsed) {
    localError.value = 'Please enter a valid Minecraft server IP address.'
    return
  }
  const duplicate = partnerServers.value.find(
    (s) => s.id !== id && s.host.toLowerCase() === parsed.host.toLowerCase() && s.port === parsed.port,
  )
  if (duplicate) {
    localError.value = `Another partner server already uses ${formatPartnerServerAddress(parsed)}.`
    return
  }

  const next = partnerServers.value.map((s) => {
    if (s.id !== id) return s
    return {
      ...s,
      name: trimmedName,
      host: parsed.host,
      port: parsed.port,
      description: editDescription.value.trim() || `Official Frost Launcher Partner server (${trimmedName}). Partner Benefits: ${DEFAULT_PARTNER_BENEFITS}`,
      updatedAt: Date.now(),
    }
  })

  try {
    await savePartnerServersList(next)
    editingId.value = null
    notify({
      level: 'success',
      title: 'Partner Server Updated',
      body: `${trimmedName} (${formatPartnerServerAddress(parsed)}) synced everywhere.`,
    })
  } catch (e) {
    localError.value = e instanceof Error ? e.message : 'Failed to save partner server.'
  }
}

async function onRemoveServer(server: PartnerServerEntry) {
  localError.value = ''
  const next = partnerServers.value.filter((s) => s.id !== server.id)
  try {
    await savePartnerServersList(next)
    if (editingId.value === server.id) {
      editingId.value = null
    }
    notify({
      level: 'info',
      title: 'Partner Server Removed',
      body: `${server.name} removed from Servers and Frost Client.`,
    })
  } catch (e) {
    localError.value = e instanceof Error ? e.message : 'Failed to remove partner server.'
  }
}
</script>
