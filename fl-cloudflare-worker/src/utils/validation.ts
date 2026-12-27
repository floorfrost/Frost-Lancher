import type { PartnerServerEntry } from '../types'

export const MAX_COSMETIC_URL_CHARS = 1_400_000
export const MAX_OWNER_UPDATE_IMAGE_CHARS = 950_000
export const MAX_CHAT_MESSAGE_CHARS = 2_000
export const DEFAULT_PARTNER_BENEFITS =
  'Join via Frost Launcher to get a FREE Frost Title and an exclusive visual effect visible to everyone — making you stand out from other players!'

export const DEFAULT_PARTNER_SERVERS: PartnerServerEntry[] = [
  {
    id: 'darksmp',
    name: 'Dark SMP',
    host: 'dark.mcwrite.net',
    port: 20024,
    enabled: true,
    version: '1.20.x - 1.21.x',
    accountType: 'cracked',
    region: 'Global',
    tags: ['Partner', 'Free Frost Title', 'SMP', 'Survival', 'Cracked & Premium'],
    description:
      `Official Frost Launcher Partner SMP server featuring survival multiplayer adventures, active community events, and custom progression. Partner Benefits: ${DEFAULT_PARTNER_BENEFITS}`,
    partnerBenefits: DEFAULT_PARTNER_BENEFITS,
  },
]

const ALLOWED_IMAGE_URL_RE = /^(https?:\/\/|data:image\/(?:png|jpe?g|webp|gif|bmp|avif);base64,)/i

export function isValidCosmeticUrl(url: string | null | undefined): boolean {
  if (!url) return true
  const trimmed = url.trim()
  if (!trimmed) return true
  if (trimmed.length > MAX_COSMETIC_URL_CHARS) return false
  return ALLOWED_IMAGE_URL_RE.test(trimmed)
}

export function isValidOwnerUpdateImageUrl(url: string | null | undefined): boolean {
  if (!url) return true
  const trimmed = url.trim()
  if (!trimmed) return true
  if (trimmed.length > MAX_OWNER_UPDATE_IMAGE_CHARS) return false
  return ALLOWED_IMAGE_URL_RE.test(trimmed)
}

export function sanitizeRoomId(raw: string): string {
  return raw.trim().replace(/[/\\#?.[\]$]+/g, '-').slice(0, 64)
}

export function sanitizeChatKey(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9_-]+/g, '').slice(0, 160)
}

export function isValidUid(raw: unknown): raw is string {
  return typeof raw === 'string' && raw.trim().length > 0 && raw.trim().length <= 128 && !raw.includes('/')
}

export function normalizePartnerServers(raw: unknown): PartnerServerEntry[] {
  if (!Array.isArray(raw)) return []
  const result: PartnerServerEntry[] = []
  const seen = new Set<string>()
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i]
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 100) : ''
    const host = typeof rec.host === 'string' ? rec.host.trim().slice(0, 255) : ''
    if (!name || !host) continue
    const rawPort = typeof rec.port === 'number' && Number.isFinite(rec.port) ? Math.trunc(rec.port) : 25565
    const port = rawPort >= 1 && rawPort <= 65535 ? rawPort : 25565
    const id = (typeof rec.id === 'string' && rec.id.trim()) || `partner-${i + 1}`
    if (seen.has(id)) continue
    seen.add(id)
    result.push({
      id,
      name,
      host,
      port,
      enabled: rec.enabled !== false,
      ...(typeof rec.description === 'string' && rec.description.trim() ? { description: rec.description.trim().slice(0, 2000) } : {}),
      ...(typeof rec.partnerBenefits === 'string' && rec.partnerBenefits.trim() ? { partnerBenefits: rec.partnerBenefits.trim().slice(0, 1000) } : {}),
      ...(typeof rec.version === 'string' && rec.version.trim() ? { version: rec.version.trim().slice(0, 80) } : {}),
      ...(rec.accountType === 'cracked' || rec.accountType === 'premium' ? { accountType: rec.accountType } : {}),
      ...(typeof rec.region === 'string' && rec.region.trim() ? { region: rec.region.trim().slice(0, 80) } : {}),
      ...(Array.isArray(rec.tags) ? { tags: rec.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 12) } : {}),
      ...(typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt) ? { updatedAt: rec.updatedAt } : {}),
    })
  }
  return result
}
