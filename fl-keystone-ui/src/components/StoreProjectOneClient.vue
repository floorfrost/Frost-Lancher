<template>
  <div class="oc-pkg-detail h-full w-full overflow-y-auto oc-scroll select-none px-6 lg:px-8 py-5">
    <div class="max-w-[1360px] mx-auto flex flex-col gap-4">
      <!-- Top Back Bar -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          class="oc-back-btn"
          @click="goBack"
        >
          <v-icon size="16">arrow_back</v-icon>
          <span>Back to Browse</span>
        </button>

        <div class="flex items-center gap-2">
          <button
            v-if="installed"
            type="button"
            class="oc-btn-secondary h-8 px-3.5 text-xs inline-flex items-center gap-1.5"
            @click="$emit('open')"
          >
            <v-icon size="15">play_arrow</v-icon>
            <span>{{ t('launch.launch') }}</span>
          </button>
          <a
            v-if="project.url"
            :href="project.url"
            target="browser"
            class="oc-btn-ghost h-8 px-3 text-xs inline-flex items-center gap-1.5 no-underline"
          >
            <span>Open Website</span>
            <v-icon size="14">open_in_new</v-icon>
          </a>
        </div>
      </div>

      <!-- 2-Column Package Detail (matches OneLauncher browser/package/) -->
      <div class="flex flex-col lg:flex-row gap-5 items-start">
        <!-- Left 280px Sidebar -->
        <aside class="w-full lg:w-[280px] flex-shrink-0 flex flex-col gap-3.5">
          <!-- Header Card -->
          <div class="oc-side-card overflow-hidden">
            <div class="h-24 w-full relative bg-[var(--oc-page)] overflow-hidden">
              <img
                v-if="heroBanner"
                :src="heroBanner"
                alt=""
                class="w-full h-full object-cover opacity-55"
              >
              <div
                v-else
                class="w-full h-full"
                style="background: linear-gradient(135deg, rgba(43, 75, 255, 0.28) 0%, rgba(16, 22, 32, 0.7) 100%)"
              />
            </div>

            <div class="p-4 pt-0 relative">
              <div class="oc-side-icon">
                <img
                  v-if="project.iconUrl"
                  :src="project.iconUrl"
                  :alt="project.localizedTitle || project.title"
                  class="w-full h-full object-cover rounded-[10px]"
                >
                <v-icon v-else size="28" class="text-[var(--oc-text-secondary)]">extension</v-icon>
              </div>

              <div class="pt-9 flex flex-col gap-2">
                <h1 class="text-lg font-bold leading-snug text-[var(--oc-text)] m-0">
                  {{ project.localizedTitle || project.title }}
                </h1>
                <p class="text-xs leading-relaxed text-[var(--oc-text-secondary)] m-0 select-text">
                  {{ project.localizedDescription || project.description }}
                </p>

                <!-- Categories -->
                <div v-if="project.categories.length > 0" class="flex flex-wrap gap-1.5 pt-1">
                  <span
                    v-for="cat in project.categories"
                    :key="cat.id"
                    class="oc-cat-pill"
                  >
                    {{ cat.text }}
                  </span>
                </div>

                <!-- Key Metrics -->
                <div class="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--oc-border)] text-xs">
                  <div>
                    <div class="text-[11px] text-[var(--oc-text-secondary)]">{{ t('modrinth.downloads') }}</div>
                    <div class="font-semibold text-[var(--oc-text)]">{{ getExpectedSize(project.downloads, '') }}</div>
                  </div>
                  <div>
                    <div class="text-[11px] text-[var(--oc-text-secondary)]">{{ t('modrinth.followers') }}</div>
                    <div class="font-semibold text-[var(--oc-text)]">{{ getExpectedSize(project.follows, '') }}</div>
                  </div>
                </div>

                <!-- Primary CTA -->
                <button
                  data-testid="store-install"
                  type="button"
                  class="oc-btn-primary w-full h-9 text-sm font-semibold inline-flex items-center justify-center gap-2 mt-1"
                  :disabled="installing"
                  @click="$emit('install')"
                >
                  <v-progress-circular
                    v-if="installing"
                    indeterminate
                    size="15"
                    width="2"
                  />
                  <v-icon v-else size="17">file_download</v-icon>
                  <span>{{ t('shared.install') }}</span>
                </button>
              </div>
            </div>
          </div>

          <!-- Authors Card -->
          <div v-if="loadingMembers || members.length > 0" class="oc-side-card p-4 flex flex-col gap-2.5">
            <h2 class="oc-side-title">AUTHORS</h2>
            <div v-if="loadingMembers" class="text-xs text-[var(--oc-text-secondary)]">Loading...</div>
            <div v-else class="flex flex-col gap-2">
              <div
                v-for="m in members"
                :key="m.id"
                class="flex items-center gap-2.5"
              >
                <div class="w-7 h-7 rounded-full overflow-hidden bg-[var(--oc-component)] flex items-center justify-center flex-shrink-0 border border-[var(--oc-border)]">
                  <img v-if="m.avatar" :src="m.avatar" :alt="m.name" class="w-full h-full object-cover">
                  <v-icon v-else size="15" class="text-[var(--oc-text-secondary)]">person</v-icon>
                </div>
                <div class="min-w-0">
                  <div class="text-xs font-medium text-[var(--oc-text)] truncate">{{ m.name }}</div>
                  <div v-if="m.role" class="text-[11px] text-[var(--oc-text-secondary)] truncate">{{ m.role }}</div>
                </div>
              </div>
            </div>
          </div>

          <!-- Details Card -->
          <div class="oc-side-card p-4 flex flex-col gap-2.5">
            <h2 class="oc-side-title">DETAILS</h2>
            <div class="flex flex-col gap-2 text-xs">
              <div v-if="project.createDate" class="flex items-center justify-between gap-2">
                <span class="text-[var(--oc-text-secondary)]">{{ t('modrinth.createAt') }}</span>
                <span class="font-medium text-[var(--oc-text)]">{{ getDateString(project.createDate, { dateStyle: 'medium' }) }}</span>
              </div>
              <div v-if="project.updateDate" class="flex items-center justify-between gap-2">
                <span class="text-[var(--oc-text-secondary)]">{{ t('modrinth.updateAt') }}</span>
                <span class="font-medium text-[var(--oc-text)]">{{ getDateString(project.updateDate, { dateStyle: 'medium' }) }}</span>
              </div>
              <div
                v-for="item in project.info"
                :key="item.name"
                class="flex items-center justify-between gap-2"
              >
                <span class="text-[var(--oc-text-secondary)] truncate">{{ item.name }}</span>
                <span class="font-medium text-[var(--oc-text)] truncate max-w-[140px]" :title="item.value">{{ item.value }}</span>
              </div>
            </div>
          </div>

          <!-- External Links Card -->
          <div v-if="validLinks.length > 0" class="oc-side-card p-4 flex flex-col gap-2">
            <h2 class="oc-side-title">LINKS</h2>
            <a
              v-for="link in validLinks"
              :key="link.name"
              :href="link.url"
              target="browser"
              class="flex items-center justify-between gap-2 py-1 text-xs font-medium text-[var(--oc-text)] hover:text-[var(--oc-brand)] no-underline transition-colors"
            >
              <span class="truncate">{{ link.name }}</span>
              <v-icon size="14">open_in_new</v-icon>
            </a>
          </div>
        </aside>

        <!-- Right Main Content Panel -->
        <section class="flex-1 min-w-0 w-full oc-main-card p-5 flex flex-col gap-4">
          <!-- Segmented Tabs: About | Versions | Gallery -->
          <div class="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--oc-border)] pb-3.5">
            <div class="oc-pkg-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                :aria-selected="activeTab === 'about'"
                class="oc-pkg-tab"
                :class="{ 'is-active': activeTab === 'about' }"
                @click="activeTab = 'about'"
              >
                About
              </button>
              <button
                type="button"
                role="tab"
                :aria-selected="activeTab === 'versions'"
                class="oc-pkg-tab"
                :class="{ 'is-active': activeTab === 'versions' }"
                @click="activeTab = 'versions'"
              >
                Versions ({{ versions.length }})
              </button>
              <button
                v-if="project.gallery.length > 0"
                type="button"
                role="tab"
                :aria-selected="activeTab === 'gallery'"
                class="oc-pkg-tab"
                :class="{ 'is-active': activeTab === 'gallery' }"
                @click="activeTab = 'gallery'"
              >
                Gallery ({{ project.gallery.length }})
              </button>
            </div>
          </div>

          <!-- Tab: About -->
          <div v-if="activeTab === 'about'" class="select-text">
            <div
              v-if="project.htmlDescription"
              class="markdown-body oc-markdown"
              v-html="project.htmlDescription"
            />
            <div v-else class="text-sm text-[var(--oc-text-secondary)] py-8 text-center">
              {{ project.localizedDescription || project.description }}
            </div>
          </div>

          <!-- Tab: Versions (inline OneClient table + release badges + Install button) -->
          <div v-else-if="activeTab === 'versions'" class="flex flex-col gap-2">
            <div
              v-if="versions.length === 0"
              class="text-sm text-[var(--oc-text-secondary)] py-8 text-center"
            >
              No versions available yet.
            </div>
            <div
              v-for="v in versions"
              :key="v.id"
              class="oc-ver-row"
            >
              <span
                class="oc-release-badge"
                :class="`is-${v.version_type || 'release'}`"
                :title="v.version_type"
              >
                {{ releaseLetter(v.version_type) }}
              </span>

              <div class="flex-1 min-w-0">
                <div class="text-sm font-medium text-[var(--oc-text)] truncate">
                  {{ v.name }}
                </div>
                <div class="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] text-[var(--oc-text-secondary)]">
                  <span v-if="v.game_versions.length">
                    {{ v.game_versions.slice(0, 4).join(', ') }}{{ v.game_versions.length > 4 ? ` +${v.game_versions.length - 4}` : '' }}
                  </span>
                  <span v-if="v.game_versions.length && v.loaders.length">·</span>
                  <span v-if="v.loaders.length">{{ v.loaders.join(', ') }}</span>
                </div>
              </div>

              <button
                type="button"
                class="oc-ver-install"
                :disabled="installing"
                @click="$emit('installVersion', v)"
              >
                <v-icon size="14">file_download</v-icon>
                <span>{{ t('shared.install') }}</span>
              </button>
            </div>
          </div>

          <!-- Tab: Gallery -->
          <div v-else-if="activeTab === 'gallery'" class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <button
              v-for="(g, idx) in project.gallery"
              :key="idx"
              type="button"
              class="oc-gallery-tile group"
              @click="lightboxUrl = g.rawUrl || g.url"
            >
              <img
                :src="g.url || g.rawUrl"
                :alt="g.description || project.title"
                loading="lazy"
                class="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              >
              <div
                v-if="g.description"
                class="oc-gallery-caption"
              >
                {{ g.description }}
              </div>
            </button>
          </div>
        </section>
      </div>
    </div>

    <!-- Simple Lightbox Overlay -->
    <div
      v-if="lightboxUrl"
      class="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-6"
      @click="lightboxUrl = ''"
    >
      <img
        :src="lightboxUrl"
        alt=""
        class="max-w-full max-h-full rounded-xl shadow-2xl object-contain"
        @click.stop
      >
      <button
        type="button"
        aria-label="Close preview"
        class="fixed top-5 right-5 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center border border-white/20"
        @click="lightboxUrl = ''"
      >
        <v-icon size="18">close</v-icon>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useDateString } from '@/composables/date'
import type { StoreProjectType } from '@/composables/useSearchedItems'
import { getExpectedSize } from '@/util/size'
import type { StoreProject } from './StoreProject.vue'
import type { StoreProjectVersion } from './StoreProjectInstallVersionDialog.vue'
import type { TeamMember } from './StoreProjectMembers.vue'

const props = defineProps<{
  project: StoreProject
  members: TeamMember[]
  loadingMembers: boolean
  teamError: any
  versions: StoreProjectVersion[]
  installed?: boolean
  installing?: boolean
  contentType?: StoreProjectType
}>()

defineEmits<{
  (event: 'install'): void
  (event: 'installVersion', version: StoreProjectVersion): void
  (event: 'open'): void
}>()

const { t } = useI18n()
const { getDateString } = useDateString()
const router = useRouter()

const activeTab = ref<'about' | 'versions' | 'gallery'>('about')
const lightboxUrl = ref('')

const heroBanner = computed(() =>
  props.project.gallery.find(g => g.rawUrl || g.url)?.rawUrl
  || props.project.gallery.find(g => g.url)?.url
  || '',
)

const validLinks = computed(() =>
  (props.project.links || []).filter(l => l && l.url && l.name),
)

function releaseLetter(type?: string) {
  switch (type?.toLowerCase()) {
    case 'beta': return 'B'
    case 'alpha': return 'A'
    default: return 'R'
  }
}

function goBack() {
  const query = props.contentType && props.contentType !== 'modpack'
    ? { type: props.contentType }
    : undefined
  router.push({ path: '/store', query })
}
</script>

<style scoped>
.oc-pkg-detail {
  background: var(--oc-page, #11171f);
  color: var(--oc-text, #f0f4fa);
}

.oc-back-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 32px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  background: var(--oc-page-elevated, #18202c);
  color: var(--oc-text, #f0f4fa);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  appearance: none;
  transition: border-color 140ms ease, background-color 140ms ease;
}

.oc-back-btn:hover {
  border-color: var(--oc-border-hover, rgba(255, 255, 255, 0.2));
  background: var(--oc-component, rgba(255, 255, 255, 0.06));
}

.oc-side-card,
.oc-main-card {
  border-radius: 12px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.08));
  background: var(--oc-page-elevated, #18202c);
}

.oc-side-icon {
  position: absolute;
  top: -30px;
  left: 16px;
  width: 60px;
  height: 60px;
  padding: 4px;
  border-radius: 12px;
  background: var(--oc-page-elevated, #18202c);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.12));
  display: flex;
  align-items: center;
  justify-content: center;
}

.oc-side-title {
  margin: 0;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  color: var(--oc-text-secondary, #93a1b5);
}

.oc-cat-pill {
  padding: 2px 8px;
  border-radius: 999px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.1));
  background: var(--oc-component, rgba(255, 255, 255, 0.05));
  color: var(--oc-text-secondary, #93a1b5);
  font-size: 11px;
  font-weight: 500;
}

.oc-pkg-tabs {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 3px;
  border-radius: 10px;
  background: var(--oc-page, #11171f);
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.08));
}

.oc-pkg-tab {
  height: 30px;
  padding: 0 14px;
  border-radius: 7px;
  border: none;
  background: transparent;
  color: var(--oc-text-secondary, #93a1b5);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
  appearance: none;
  transition: background-color 140ms ease, color 140ms ease;
}

.oc-pkg-tab.is-active {
  background: var(--oc-brand, #2b4bff);
  color: #ffffff;
  font-weight: 600;
}

.oc-ver-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.07));
  background: var(--oc-page, #11171f);
}

.oc-release-badge {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.oc-release-badge.is-release {
  background: rgba(34, 197, 94, 0.16);
  color: #4ade80;
}

.oc-release-badge.is-beta {
  background: rgba(245, 158, 11, 0.18);
  color: #fbbf24;
}

.oc-release-badge.is-alpha {
  background: rgba(239, 68, 68, 0.18);
  color: #f87171;
}

.oc-ver-install {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 12px;
  border-radius: 7px;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.12));
  background: var(--oc-component, rgba(255, 255, 255, 0.06));
  color: var(--oc-text, #f0f4fa);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  appearance: none;
  flex-shrink: 0;
  transition: background-color 140ms ease, border-color 140ms ease;
}

.oc-ver-install:hover:not(:disabled) {
  background: var(--oc-brand, #2b4bff);
  border-color: var(--oc-brand, #2b4bff);
  color: #ffffff;
}

.oc-gallery-tile {
  position: relative;
  aspect-ratio: 16 / 9;
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid var(--oc-border, rgba(255, 255, 255, 0.08));
  background: var(--oc-page, #11171f);
  padding: 0;
  cursor: pointer;
  appearance: none;
}

.oc-gallery-caption {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 8px 10px;
  background: linear-gradient(0deg, rgba(0, 0, 0, 0.78) 0%, transparent 100%);
  color: #f0f4fa;
  font-size: 11.5px;
  text-align: left;
}

.oc-markdown {
  background: transparent !important;
  color: var(--oc-text, #f0f4fa) !important;
  font-size: 14px;
  line-height: 1.6;
}

.oc-markdown :deep(img) {
  max-width: 100%;
  border-radius: 8px;
}

.oc-scroll::-webkit-scrollbar {
  width: 6px;
}

.oc-scroll::-webkit-scrollbar-thumb {
  background: var(--oc-border, rgba(255, 255, 255, 0.14));
  border-radius: 999px;
}
</style>
