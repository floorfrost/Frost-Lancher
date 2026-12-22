<template>
  <v-dialog
    v-if="isAdmin"
    v-model="isShown"
    data-testid="share-update-dialog"
    max-width="640"
    :persistent="publishing"
  >
    <div class="surface-dialog-shell flex flex-col overflow-hidden">
      <!-- Header -->
      <div class="flex items-center justify-between gap-3 px-6 pt-6 pb-4">
        <div class="flex items-center gap-3 min-w-0">
          <div
            class="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
            style="background-color: rgba(var(--v-theme-primary), 0.14)"
          >
            <v-icon size="22" color="primary">campaign</v-icon>
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-2">
              <span class="text-base font-bold tracking-tight">Share Updates</span>
              <v-chip size="x-small" color="primary" variant="tonal" class="font-weight-bold">
                Admin
              </v-chip>
            </div>
            <div class="text-xs opacity-70 truncate">
              Send a 7-day update popup to all Frost Launcher users ({{ frostUser?.email }})
            </div>
          </div>
        </div>
        <v-btn
          icon
          variant="text"
          size="small"
          :disabled="publishing"
          @click="close"
        >
          <v-icon>close</v-icon>
        </v-btn>
      </div>

      <v-divider class="mx-6 opacity-20" />

      <!-- Form -->
      <form class="px-6 py-5 flex flex-col gap-4 overflow-y-auto max-h-[75vh]" @submit.prevent="onSubmit">
        <v-alert
          v-if="localError || publishError"
          type="error"
          variant="tonal"
          density="compact"
          rounded="lg"
          class="text-xs"
        >
          {{ localError || publishError }}
        </v-alert>

        <v-text-field
          v-model="title"
          data-testid="share-update-title"
          label="Title"
          placeholder="e.g. Frost Launcher Event & New Features!"
          prepend-inner-icon="title"
          variant="outlined"
          density="comfortable"
          rounded="lg"
          counter="120"
          maxlength="120"
          hide-details="auto"
          :disabled="publishing"
        />

        <v-textarea
          v-model="description"
          data-testid="share-update-description"
          label="Description"
          placeholder="Write your update message for all users..."
          prepend-inner-icon="notes"
          variant="outlined"
          density="comfortable"
          rounded="lg"
          rows="4"
          auto-grow
          hide-details="auto"
          :disabled="publishing"
        />

        <!-- Image URL or Local File -->
        <div class="flex flex-col gap-2">
          <div class="flex items-center gap-2">
            <v-text-field
              v-model="imageUrl"
              data-testid="share-update-image-url"
              label="Image URL (optional)"
              placeholder="https://example.com/banner.png or upload an image"
              prepend-inner-icon="image"
              variant="outlined"
              density="compact"
              rounded="lg"
              hide-details
              class="flex-1"
              :disabled="publishing || processingImage"
            />
            <input
              ref="fileInputRef"
              type="file"
              accept="image/*"
              class="hidden"
              @change="onPickImageFile"
            />
            <v-btn
              data-testid="share-update-image-upload"
              color="primary"
              variant="tonal"
              rounded="lg"
              :loading="processingImage"
              :disabled="publishing"
              @click="fileInputRef?.click()"
            >
              <v-icon start size="18">upload</v-icon>
              Upload
            </v-btn>
            <v-btn
              v-if="imageUrl"
              data-testid="share-update-image-clear"
              icon
              variant="text"
              color="error"
              size="small"
              title="Remove image"
              :disabled="publishing"
              @click="clearImage"
            >
              <v-icon size="18">delete</v-icon>
            </v-btn>
          </div>

          <div
            v-if="previewImageUrl"
            class="rounded-xl overflow-hidden border border-white/15 bg-black/20 flex items-center justify-center max-h-48"
          >
            <img
              :src="previewImageUrl"
              alt="Update preview"
              class="w-full max-h-48 object-cover"
              @error="imagePreviewFailed = true"
              @load="imagePreviewFailed = false"
            />
          </div>
          <div v-if="imagePreviewFailed" class="text-xs text-amber-400">
            Preview could not load from this URL. Check the link or upload an image file.
          </div>
        </div>

        <v-divider class="opacity-20" />

        <div class="flex items-center justify-between gap-2 flex-wrap">
          <span class="text-xs opacity-60">
            Valid for 7 days · Shown once per user · Auto-deleted after expiry
          </span>
          <div class="flex items-center gap-2 ml-auto">
            <v-btn
              variant="text"
              rounded="pill"
              :disabled="publishing"
              @click="close"
            >
              Cancel
            </v-btn>
            <v-btn
              data-testid="share-update-submit"
              type="submit"
              color="primary"
              variant="flat"
              rounded="pill"
              class="px-6 font-semibold"
              :loading="publishing"
              :disabled="!canSubmit"
            >
              <v-icon start size="18">send</v-icon>
              Share
            </v-btn>
          </div>
        </div>
      </form>
    </div>
  </v-dialog>
</template>

<script lang="ts" setup>
import { computed, ref, watch } from 'vue'
import { useDialog } from '@/composables/dialog'
import { useFrostAuth } from '@/composables/frostAuth'
import { useNotifier } from '@/composables/notifier'
import {
  ShareOwnerUpdateDialogKey,
  compressOwnerUpdateImageFile,
  isValidOwnerUpdateImageUrl,
  useOwnerUpdates,
} from '@/composables/ownerUpdates'

const { isShown, hide } = useDialog(ShareOwnerUpdateDialogKey)
const { frostUser, isAdmin } = useFrostAuth()
const { notify } = useNotifier()
const { publishUpdate, publishing, publishError } = useOwnerUpdates()

const title = ref('')
const description = ref('')
const imageUrl = ref('')
const localError = ref('')
const processingImage = ref(false)
const imagePreviewFailed = ref(false)
const fileInputRef = ref<HTMLInputElement | null>(null)

const previewImageUrl = computed(() => {
  const val = imageUrl.value.trim()
  return val && isValidOwnerUpdateImageUrl(val) ? val : ''
})

const canSubmit = computed(() =>
  Boolean(title.value.trim() && description.value.trim() && !processingImage.value),
)

watch(isShown, (open) => {
  if (open) {
    localError.value = ''
    imagePreviewFailed.value = false
  }
})

watch(imageUrl, () => {
  imagePreviewFailed.value = false
})

function clearImage() {
  imageUrl.value = ''
  imagePreviewFailed.value = false
  if (fileInputRef.value) {
    fileInputRef.value.value = ''
  }
}

async function onPickImageFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  localError.value = ''
  processingImage.value = true
  try {
    imageUrl.value = await compressOwnerUpdateImageFile(file)
  } catch (e) {
    localError.value = e instanceof Error ? e.message : 'Could not load image file.'
  } finally {
    processingImage.value = false
    input.value = ''
  }
}

function close() {
  if (publishing.value) return
  hide()
}

async function onSubmit() {
  localError.value = ''
  if (!title.value.trim()) {
    localError.value = 'Please enter a title for your update.'
    return
  }
  if (!description.value.trim()) {
    localError.value = 'Please enter a description for your update.'
    return
  }
  const trimmedImage = imageUrl.value.trim()
  if (trimmedImage && !isValidOwnerUpdateImageUrl(trimmedImage)) {
    localError.value = 'Please enter a valid http(s) image URL or upload an image file.'
    return
  }

  try {
    await publishUpdate({
      title: title.value,
      description: description.value,
      imageUrl: trimmedImage || undefined,
    })
    title.value = ''
    description.value = ''
    clearImage()
    hide()
    notify({
      level: 'success',
      title: 'Update Shared',
      body: 'Your update has been published to all Frost Launcher users.',
    })
  } catch (e) {
    localError.value = e instanceof Error ? e.message : 'Failed to publish update.'
  }
}
</script>
