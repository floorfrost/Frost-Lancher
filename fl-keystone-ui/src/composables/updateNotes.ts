import { readonly, ref } from 'vue'

export type UpdateNoteCategory = 'Feature' | 'Multiplayer' | 'Fix' | 'UI'

export interface UpdateNoteItem {
  category: UpdateNoteCategory
  text: string
}

export interface UpdateNoteRelease {
  version: string
  tag: string
  title: string
  date: string
  summary: string
  highlights: UpdateNoteItem[]
  releaseUrl: string
  source: 'bundled' | 'github' | 'merged'
  prerelease?: boolean
}

export interface GithubReleaseRecord {
  tag_name?: string
  name?: string
  body?: string
  published_at?: string
  html_url?: string
  draft?: boolean
  prerelease?: boolean
}

const GITHUB_RELEASES_API = 'https://api.github.com/repos/floorfrost/Frost-Lancher/releases?per_page=25'
const GITHUB_RELEASE_TAG_BASE = 'https://github.com/floorfrost/Frost-Lancher/releases/tag'

export function normalizeVersion(raw: string): string {
  return raw.trim().replace(/^v/i, '')
}

function parseVersionTuple(raw: string): [number[], string] {
  const clean = normalizeVersion(raw)
  const [numericPart, prePart = ''] = clean.split('-', 2)
  const nums = numericPart
    .split('.')
    .map((part) => {
      const parsed = Number.parseInt(part, 10)
      return Number.isFinite(parsed) ? parsed : 0
    })
  return [nums, prePart]
}

export function compareSemverDesc(a: string, b: string): number {
  const [numsA, preA] = parseVersionTuple(a)
  const [numsB, preB] = parseVersionTuple(b)
  const maxLen = Math.max(numsA.length, numsB.length)
  for (let i = 0; i < maxLen; i++) {
    const va = numsA[i] ?? 0
    const vb = numsB[i] ?? 0
    if (va !== vb) return vb - va
  }
  if (!preA && preB) return -1
  if (preA && !preB) return 1
  return preB.localeCompare(preA)
}

export function categorizeNoteLine(line: string): UpdateNoteCategory {
  const lower = line.toLowerCase()
  if (/(fix|bug|crash|error|timeout|prevent|guard|cleanup|repair)/.test(lower)) {
    return 'Fix'
  }
  if (/(multiplayer|together|relay|webrtc|turn|firebase|friend|server|nat|group|lan|modrinth)/.test(lower)) {
    return 'Multiplayer'
  }
  if (/(ui|page|sidebar|drawer|tab|badge|dialog|overlay|theme|closet|wheel|visual)/.test(lower)) {
    return 'UI'
  }
  return 'Feature'
}

export function parseGithubReleaseBody(body: string, fallbackTitle?: string): UpdateNoteItem[] {
  const items: UpdateNoteItem[] = []
  const seen = new Set<string>()
  const lines = (body || '').split(/\r?\n/)
  for (const rawLine of lines) {
    const trimmed = rawLine.trim()
    if (!trimmed) continue
    if (/^\*{0,2}Full Changelog\*{0,2}:/i.test(trimmed)) continue
    if (/^#{1,4}\s*What's Changed/i.test(trimmed)) continue
    const cleaned = trimmed
      .replace(/^[-*•]\s+/, '')
      .replace(/^#{1,6}\s+/, '')
      .replace(/\s+by\s+@[\w-]+\s+in\s+https?:\/\/\S+$/i, '')
      .trim()
    if (!cleaned || seen.has(cleaned.toLowerCase())) continue
    seen.add(cleaned.toLowerCase())
    items.push({
      category: categorizeNoteLine(cleaned),
      text: cleaned,
    })
  }
  if (items.length === 0 && fallbackTitle) {
    items.push({
      category: categorizeNoteLine(fallbackTitle),
      text: fallbackTitle,
    })
  }
  return items
}

export const BUNDLED_UPDATE_NOTES: UpdateNoteRelease[] = [
  {
    version: '0.78.11',
    tag: 'v0.78.11',
    title: 'OneClient UI Redesign, Custom Wallpapers & Executable Icon Fix',
    date: '2026-12-22',
    summary: 'Redesigned Home, Instance Settings, and Logs & Crash Reports to match the OneClient look with vivid bundled wallpapers, Inter typography, larger branding, fixed Windows EXE/setup icons, and removed unused stage animations.',
    releaseUrl: `${GITHUB_RELEASE_TAG_BASE}/v0.78.11`,
    source: 'bundled',
    highlights: [
      { category: 'UI', text: 'Updated Home branding, Inter typography, compact vivid instance cards, and directional backdrop lighting without dimming vignettes.' },
      { category: 'UI', text: 'Bundled crisp WebP wallpaper presets across Minecraft versions and themed Instance Settings and Logs & Crash Reports dialogs to match OneClient.' },
      { category: 'Fix', text: 'Regenerated multi-size BMP DIB icons for Windows executables and installers, and removed unused My Stuff and Home stage animation assets.' },
    ],
  },
  {
    version: '0.78.10',
    tag: 'v0.78.10',
    title: 'Horizon Mod Registry UI Redesign & Filtering Fixes',
    date: '2026-12-21',
    summary: 'Fixed collapsed mod cards in the Horizon Mod Registry, added frosted-glass styling, fixed shaderpack & search filtering, and added project details & pagination.',
    releaseUrl: `${GITHUB_RELEASE_TAG_BASE}/v0.78.10`,
    source: 'bundled',
    highlights: [
      { category: 'Fix', text: 'Fixed flexbox height collapse across Content / WASM, Native Rust, and Shaders lists plus the oversized Native Rust info alert in Horizon Mod Registry.' },
      { category: 'Fix', text: 'Included shaderpack entries under Shaders, guarded missing project tags during search, and replaced the silent 80-item cutoff with incremental pagination.' },
      { category: 'UI', text: 'Redesigned Horizon Mod Registry rows, segmented tabs, category count pills, Popular/A-Z sorting, and markdown project detail dialog to match Frost Launcher frosted-glass surfaces.' },
    ],
  },
  {
    version: '0.78.9',
    tag: 'v0.78.9',
    title: 'Horizon Rust Engine, LGPL-3.0 Licensing & Account Safeguards',
    date: '2026-12-20',
    summary: 'Integrated the open-source Horizon native Rust + wgpu engine with .hmod mod support, migrated project licensing to LGPL-3.0, and added Microsoft account lock indicators for offline profiles.',
    releaseUrl: `${GITHUB_RELEASE_TAG_BASE}/v0.78.9`,
    source: 'bundled',
    highlights: [
      { category: 'Feature', text: 'Added Horizon (Rust) edition & modloader with automated engine download, server jar resource preparation, and native .hmod mod registry browsing.' },
      { category: 'UI', text: 'Added lock indicators and Microsoft Terms & Conditions hover tooltips on Horizon instances when using an offline/non-licensed account.' },
      { category: 'Fix', text: 'Hardened Horizon archive extraction, atomic downloads, and migrated Frost Launcher to LGPL-3.0-or-later with MIT notices preserved.' },
    ],
  },
  {
    version: '0.78.8',
    tag: 'v0.78.8',
    title: 'Dark SMP Partner Spotlight & Adaptive Motion Quality',
    date: '2026-12-16',
    summary: 'Updated Partner Server Dark SMP to dark.mcwrite.net:20024 in 1st place with exclusive Partner Benefits & card effects, plus hardware-aware animation tiers.',
    releaseUrl: `${GITHUB_RELEASE_TAG_BASE}/v0.78.8`,
    source: 'bundled',
    highlights: [
      { category: 'Multiplayer', text: 'Updated Official Partner Server Dark SMP to dark.mcwrite.net:20024 and promoted Partner Servers to 1st place across the Servers hub.' },
      { category: 'UI', text: 'Added animated Frost-Gold aura, shimmer border, and sparkle effects on Partner Server cards along with the Partner Benefits callout (Free Frost Title & visible effect when joining via Frost Launcher).' },
      { category: 'Feature', text: 'Added dedicated Partner Servers filter tab and hardware-aware Animation & Performance motion quality tiers (Auto, Ultra Frost, Balanced, Lite).' },
    ],
  },
  {
    version: '0.78.7',
    tag: 'v0.78.7',
    title: 'General Optimizations',
    date: '2026-12-15',
    summary: 'Applied general optimizations across the launcher.',
    releaseUrl: `${GITHUB_RELEASE_TAG_BASE}/v0.78.7`,
    source: 'bundled',
    highlights: [
      { category: 'Feature', text: 'Applied general performance and responsiveness optimizations across the launcher.' },
    ],
  },
  {
    version: '0.78.6',
    tag: 'v0.78.6',
    title: 'Update Notes Page & Live Release History',
    date: '2026-12-15',
    summary: 'Dedicated Update Notes page next to Minecraft Together showing changes for every version.',
    releaseUrl: `${GITHUB_RELEASE_TAG_BASE}/v0.78.6`,
    source: 'bundled',
    highlights: [
      { category: 'UI', text: 'Added a dedicated Update Notes page directly beside Minecraft Together in all sidebar layouts.' },
      { category: 'Feature', text: 'Displays full per-version change notes combining offline release history and live GitHub Releases updates.' },
      { category: 'Feature', text: 'Includes search and category filters (Feature, Multiplayer, Fix, UI), installed version badge, and direct Check for Updates trigger.' },
    ],
  },
  {
    version: '0.78.5',
    tag: 'v0.78.5',
    title: 'Automatic Firebase Relay Tunnel & Live Friend Online Presence',
    date: '2026-12-15',
    summary: 'Zero-config CGNAT relay tunneling for multiplayer servers plus live Online/Offline friend indicators.',
    releaseUrl: `${GITHUB_RELEASE_TAG_BASE}/v0.78.5`,
    source: 'bundled',
    highlights: [
      { category: 'Multiplayer', text: 'Added built-in automatic Firebase Realtime Database TCP Relay fallback so friends connect behind Symmetric NAT / CGNAT without manual TURN setup.' },
      { category: 'Feature', text: 'Added live Firebase presence tracking on launcher connect/disconnect and sorted Online friends above Offline friends.' },
      { category: 'UI', text: 'Added real-time Online/Offline status badges across Friend Search, Incoming Requests, Sent Requests, Friends list, and Invite Friend menu.' },
      { category: 'Fix', text: 'Removed hardcoded privatePort 35565 lock in NodeDataChannel and prevented premature port exposure before the server accepts TCP connections.' },
      { category: 'Fix', text: 'Stopped evicting Firebase room peers after failed WebRTC retries and added atomic transaction cleanup when leaving groups.' },
    ],
  },
  {
    version: '0.78.4',
    tag: 'v0.78.4',
    title: 'UPnP/LAN Fallback, Custom TURN Relay & Join UX',
    date: '2026-12-14',
    summary: 'Improved multiplayer connectivity controls and member join experience.',
    releaseUrl: `${GITHUB_RELEASE_TAG_BASE}/v0.78.4`,
    source: 'bundled',
    highlights: [
      { category: 'Multiplayer', text: 'Added Custom TURN Relay settings in Minecraft Together settings and Server Manager.' },
      { category: 'Multiplayer', text: 'Improved UPnP and direct/LAN fallback flows for joining hosted group servers.' },
      { category: 'UI', text: 'Refined Friend Join UX and error feedback in Minecraft Together.' },
    ],
  },
  {
    version: '0.78.3',
    tag: 'v0.78.3',
    title: 'Together Group Server Manager & Modrinth Auto-Dependencies',
    date: '2026-12-14',
    summary: 'Built-in Paper/Spigot/Fabric/Purpur/Vanilla group servers and automatic plugin dependency resolution.',
    releaseUrl: `${GITHUB_RELEASE_TAG_BASE}/v0.78.3`,
    source: 'bundled',
    highlights: [
      { category: 'Multiplayer', text: 'Added dedicated Minecraft Together Server Manager drawer with Console, RAM/Settings, Software installer, and Plugins & Mods browser.' },
      { category: 'Fix', text: 'Migrated PaperMC version lookups to Fill v3 API and automatically resolved required Modrinth dependencies (such as ViaVersion for ViaBackwards).' },
      { category: 'Feature', text: 'Added server profile persistence, version selection, and Delete Server controls.' },
    ],
  },
  {
    version: '0.78.2',
    tag: 'v0.78.2',
    title: 'Firebase Friends & Real-Time Group Signaling',
    date: '2026-12-14',
    summary: 'Cloud account friends, friend codes, invites, and Firebase room signaling.',
    releaseUrl: `${GITHUB_RELEASE_TAG_BASE}/v0.78.2`,
    source: 'bundled',
    highlights: [
      { category: 'Feature', text: 'Added Frost user directory, Friend Code search, friend requests, and Firebase Realtime Database groups.' },
      { category: 'Multiplayer', text: 'Moved Together room coordination and peer signaling to Firebase Realtime Database.' },
    ],
  },
  {
    version: '0.78.1',
    tag: 'v0.78.1',
    title: 'Native Elytra & Authlib Compatibility Fixes',
    date: '2026-12-10',
    summary: 'Fixes for custom capes with native elytras and authlib configuration options.',
    releaseUrl: `${GITHUB_RELEASE_TAG_BASE}/v0.78.1`,
    source: 'bundled',
    highlights: [
      { category: 'Fix', text: 'Restored native default elytra rendering when using custom capes.' },
      { category: 'Fix', text: 'Refined authlib options for instance profiles.' },
    ],
  },
  {
    version: '0.78.0',
    tag: 'v0.78.0',
    title: 'Custom Cosmetics Closet & 26.x Frost Modpack',
    date: '2026-12-09',
    summary: 'Unified Cosmetics Closet, local cape/skin sync, and bundled 26.x Frost modpack.',
    releaseUrl: `${GITHUB_RELEASE_TAG_BASE}/v0.78.0`,
    source: 'bundled',
    highlights: [
      { category: 'Feature', text: 'Added custom Cosmetics Closet with local cape and skin synchronization.' },
      { category: 'Feature', text: 'Bundled default 26.x Frost modpack support.' },
    ],
  },
  {
    version: '0.77.0',
    tag: 'v0.77.0',
    title: 'FrostCollab Presence & Audio Polish',
    date: '2026-12-03',
    summary: 'Added FrostCollab presence verification and background audio polish.',
    releaseUrl: `${GITHUB_RELEASE_TAG_BASE}/v0.77.0`,
    source: 'bundled',
    highlights: [
      { category: 'Feature', text: 'Added FrostCollab presence verification.' },
      { category: 'UI', text: 'Polished default launcher background music behavior.' },
    ],
  },
  {
    version: '0.76.0',
    tag: 'v0.76.0',
    title: 'Frost UI Overhaul & Profile/Closet Redesign',
    date: '2026-11-28',
    summary: 'Visual overhaul introducing Sovereign stance and redesigned Profile & Closet.',
    releaseUrl: `${GITHUB_RELEASE_TAG_BASE}/v0.76.0`,
    source: 'bundled',
    highlights: [
      { category: 'UI', text: 'Redesigned Profile & Closet views with Sovereign stance presentation and updated launcher styling.' },
    ],
  },
  {
    version: '0.75.0',
    tag: 'v0.75.0',
    title: 'In-Game Overlay Redesign & .asar.gz Auto-Updater',
    date: '2026-11-17',
    summary: 'Overlay refinement, direct installer link, and full compressed .asar auto-update recognition.',
    releaseUrl: `${GITHUB_RELEASE_TAG_BASE}/v0.75.0`,
    source: 'bundled',
    highlights: [
      { category: 'UI', text: 'Refined in-game overlay aesthetics and Modpack Market transitions.' },
      { category: 'Fix', text: 'Updated the updater to recognize `.asar.gz` packages and attach all release update files.' },
    ],
  },
  {
    version: '0.74.0',
    tag: 'v0.74.0',
    title: 'Animation Radial Wheel & Release Pipeline',
    date: '2026-11-16',
    summary: 'Radial wheel for animations, overlay window focus fixes, and release automation.',
    releaseUrl: `${GITHUB_RELEASE_TAG_BASE}/v0.74.0`,
    source: 'bundled',
    highlights: [
      { category: 'Feature', text: 'Added animation radial wheel and improved in-game overlay window focus.' },
      { category: 'Fix', text: 'Fixed automated Windows release workflow packaging.' },
    ],
  },
]

export const CURRENT_LAUNCHER_VERSION = BUNDLED_UPDATE_NOTES[0]?.version || '0.78.11'

export function resolveInstalledVersion(runtimeVersion?: string): string {
  const clean = normalizeVersion(runtimeVersion || '')
  const major = Number.parseInt(clean.split('.')[0] || '0', 10)
  // Dev Electron launches report the Electron runtime version (e.g. 43.8.1) instead of app package.json.
  if (!clean || clean === '0.0.0' || (Number.isFinite(major) && major >= 10)) {
    return CURRENT_LAUNCHER_VERSION
  }
  return clean
}

export function mergeReleaseNotes(
  bundled: UpdateNoteRelease[],
  githubReleases: GithubReleaseRecord[],
): UpdateNoteRelease[] {
  const byVersion = new Map<string, UpdateNoteRelease>()
  for (const item of bundled) {
    byVersion.set(normalizeVersion(item.version), item)
  }

  for (const rel of githubReleases) {
    if (!rel || rel.draft || !rel.tag_name) continue
    const version = normalizeVersion(rel.tag_name)
    if (!version) continue
    const publishedDate = rel.published_at ? rel.published_at.slice(0, 10) : ''
    const existing = byVersion.get(version)
    const parsedRemote = parseGithubReleaseBody(rel.body || '', rel.name || rel.tag_name)
    const remoteHasRealBullets =
      parsedRemote.length > 0 &&
      !(parsedRemote.length === 1 && parsedRemote[0].text === (rel.name || rel.tag_name))

    if (existing) {
      byVersion.set(version, {
        ...existing,
        date: publishedDate || existing.date,
        releaseUrl: rel.html_url || existing.releaseUrl,
        prerelease: rel.prerelease,
        highlights: remoteHasRealBullets && existing.highlights.length === 0
          ? parsedRemote
          : existing.highlights,
        source: 'merged',
      })
    } else {
      byVersion.set(version, {
        version,
        tag: rel.tag_name,
        title: (rel.name || rel.tag_name).replace(/^Frost Launcher\s+/i, ''),
        date: publishedDate || 'Unknown',
        summary: remoteHasRealBullets
          ? parsedRemote[0].text
          : `Release ${rel.tag_name} published on GitHub.`,
        highlights: parsedRemote,
        releaseUrl: rel.html_url || `${GITHUB_RELEASE_TAG_BASE}/${encodeURIComponent(rel.tag_name)}`,
        source: 'github',
        prerelease: rel.prerelease,
      })
    }
  }

  return Array.from(byVersion.values()).sort((a, b) => compareSemverDesc(a.version, b.version))
}

export function useUpdateNotes() {
  const notes = ref<UpdateNoteRelease[]>([...BUNDLED_UPDATE_NOTES])
  const loading = ref(false)
  const error = ref('')
  const lastSyncedAt = ref<number | undefined>(undefined)

  async function refresh(): Promise<void> {
    if (loading.value) return
    loading.value = true
    error.value = ''
    try {
      const response = await fetch(GITHUB_RELEASES_API, {
        headers: { Accept: 'application/vnd.github+json' },
      })
      if (!response.ok) {
        throw new Error(`GitHub returned HTTP ${response.status}`)
      }
      const payload = (await response.json()) as GithubReleaseRecord[]
      if (Array.isArray(payload)) {
        notes.value = mergeReleaseNotes(BUNDLED_UPDATE_NOTES, payload)
        lastSyncedAt.value = Date.now()
      }
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'Could not fetch releases from GitHub.'
    } finally {
      loading.value = false
    }
  }

  return {
    notes: readonly(notes),
    loading: readonly(loading),
    error: readonly(error),
    lastSyncedAt: readonly(lastSyncedAt),
    refresh,
  }
}
