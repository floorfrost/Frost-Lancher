import { getApps } from 'firebase/app'
import {
  get as dbGet,
  ref as dbRef,
  set as dbSet,
} from 'firebase/database'
import type { Unsubscribe as FirestoreUnsubscribe } from 'firebase/firestore'
import type { FrostLaunchPartnerServer, FrostLaunchPartnerServersPayload } from '@xmcl/runtime-api'
import { computed, readonly, ref, watch } from 'vue'
import type { DialogKey } from './dialog'
import {
  acquireFrostRealtimeDb,
  getFrostFirebaseApp,
  getFrostFirestoreDb,
  isFrostAdminEmail,
  releaseFrostRealtimeDb,
  useFrostAuth,
} from './frostAuth'
import {
  FROST_FIRESTORE_WRITE_TIMEOUT_MS,
  isPermissionDeniedError,
  resolveFirestoreActionError,
  withFirestoreTimeout,
} from './frostFirestoreSync'

export const PartnerServersDialogKey: DialogKey<void> = 'manage-partner-servers'

export const PARTNER_SERVERS_STORAGE_KEY = 'frost_partner_servers_v1'
export const PARTNER_SERVERS_FIRESTORE_COLLECTION = 'ownerUpdates'
export const PARTNER_SERVERS_FIRESTORE_DOC = 'partnerServers'
export const PARTNER_SERVERS_RTDB_PATH = 'ownerUpdates/partnerServers'

export const DEFAULT_PARTNER_BENEFITS =
  'Join via Frost Launcher to get a FREE Frost Title and an exclusive visual effect visible to everyone — making you stand out from other players!'

export interface PartnerServerEntry {
  id: string
  name: string
  host: string
  port: number
  enabled: boolean
  description?: string
  partnerBenefits?: string
  version?: string
  accountType?: 'cracked' | 'premium'
  region?: string
  isIndian?: boolean
  tags?: string[]
  updatedAt?: number
}

export interface PartnerServersState {
  configured: boolean
  updatedAt: number
  servers: PartnerServerEntry[]
  updatedByEmail?: string
  updatedByUid?: string
}

export interface AddPartnerServerInput {
  name: string
  address: string
  description?: string
  enabled?: boolean
}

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

function cloneDefaultServers(): PartnerServerEntry[] {
  return DEFAULT_PARTNER_SERVERS.map((s) => ({
    ...s,
    ...(s.tags ? { tags: [...s.tags] } : {}),
  }))
}

/**
 * Parse a Minecraft server address string such as `dark.mcwrite.net:20024`,
 * `play.example.com`, or `[2001:db8::1]:25565`.
 */
export function parsePartnerServerAddress(rawInput: string): { host: string; port: number } | undefined {
  let trimmed = rawInput.trim()
  if (!trimmed) return undefined
  trimmed = trimmed.replace(/^minecraft:\/\//i, '').replace(/\s*:\s*/g, ':').trim()
  if (!trimmed || /\s/.test(trimmed) || trimmed.includes('/') || trimmed.includes('\\')) {
    return undefined
  }

  if (trimmed.startsWith('[')) {
    const closeIdx = trimmed.indexOf(']')
    if (closeIdx <= 1) return undefined
    const host = trimmed.slice(1, closeIdx).trim()
    const rest = trimmed.slice(closeIdx + 1)
    if (!host) return undefined
    if (!rest) return { host, port: 25565 }
    if (!rest.startsWith(':')) return undefined
    const portStr = rest.slice(1)
    if (!/^\d{1,5}$/.test(portStr)) return undefined
    const port = Number.parseInt(portStr, 10)
    if (port < 1 || port > 65535) return undefined
    return { host, port }
  }

  const firstColon = trimmed.indexOf(':')
  const lastColon = trimmed.lastIndexOf(':')
  if (firstColon !== -1 && firstColon !== lastColon) {
    // Unbracketed IPv6 literal without explicit port
    return { host: trimmed, port: 25565 }
  }

  if (lastColon === -1) {
    return { host: trimmed, port: 25565 }
  }

  const host = trimmed.slice(0, lastColon).trim()
  const portStr = trimmed.slice(lastColon + 1).trim()
  if (!host || !/^\d{1,5}$/.test(portStr)) return undefined
  const port = Number.parseInt(portStr, 10)
  if (port < 1 || port > 65535) return undefined
  return { host, port }
}

export function formatPartnerServerAddress(server: { host: string; port?: number }): string {
  const host = server.host.trim()
  const port = server.port ?? 25565
  const formattedHost = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host
  return port !== 25565 ? `${formattedHost}:${port}` : formattedHost
}

export function createPartnerServerId(
  name: string,
  host: string,
  port: number,
  existingIds: Set<string>,
): string {
  const normalizedHost = host.trim().toLowerCase()
  if (normalizedHost === 'dark.mcwrite.net' && port === 20024 && !existingIds.has('darksmp')) {
    return 'darksmp'
  }
  const baseSlug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'partner-server'
  if (!existingIds.has(baseSlug)) return baseSlug
  let suffix = 2
  while (existingIds.has(`${baseSlug}-${suffix}`)) {
    suffix += 1
  }
  return `${baseSlug}-${suffix}`
}

export function normalizePartnerServerEntry(raw: unknown, index = 0): PartnerServerEntry | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const rec = raw as Record<string, unknown>

  const name = typeof rec.name === 'string' ? rec.name.trim() : ''
  if (!name) return undefined

  let parsed: { host: string; port: number } | undefined
  if (typeof rec.host === 'string' && rec.host.trim()) {
    const rawHost = rec.host.trim()
    const explicitPort = typeof rec.port === 'number' && Number.isFinite(rec.port) ? Math.trunc(rec.port) : undefined
    if (explicitPort && explicitPort >= 1 && explicitPort <= 65535) {
      const hostOnly = parsePartnerServerAddress(rawHost)?.host ?? rawHost
      parsed = { host: hostOnly, port: explicitPort }
    } else {
      parsed = parsePartnerServerAddress(rawHost)
    }
  } else if (typeof rec.address === 'string' && rec.address.trim()) {
    parsed = parsePartnerServerAddress(rec.address)
  }

  if (!parsed) return undefined

  const id = (typeof rec.id === 'string' ? rec.id.trim() : '') || `partner-${index + 1}-${parsed.host.toLowerCase()}`
  const enabled = typeof rec.enabled === 'boolean' ? rec.enabled : true
  const rawDescription = typeof rec.description === 'string' ? rec.description.trim() : ''
  const rawBenefits = typeof rec.partnerBenefits === 'string' ? rec.partnerBenefits.trim() : ''
  const rawVersion = typeof rec.version === 'string' ? rec.version.trim() : ''
  const accountType = rec.accountType === 'premium' ? 'premium' : 'cracked'
  const region = typeof rec.region === 'string' && rec.region.trim() ? rec.region.trim() : 'Global'
  const isIndian = typeof rec.isIndian === 'boolean' ? rec.isIndian : undefined
  const tags = Array.isArray(rec.tags)
    ? rec.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).map((t) => t.trim())
    : undefined
  const updatedAt = typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt) ? rec.updatedAt : undefined

  return {
    id,
    name,
    host: parsed.host,
    port: parsed.port,
    enabled,
    ...(rawDescription ? { description: rawDescription } : {}),
    ...(rawBenefits ? { partnerBenefits: rawBenefits } : {}),
    ...(rawVersion ? { version: rawVersion } : {}),
    accountType,
    region,
    ...(isIndian !== undefined ? { isIndian } : {}),
    ...(tags && tags.length > 0 ? { tags } : {}),
    ...(updatedAt !== undefined ? { updatedAt } : {}),
  }
}

export function normalizePartnerServersPayload(raw: unknown): PartnerServersState | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const rec = raw as Record<string, unknown>
  if (!Array.isArray(rec.servers)) return undefined

  const seenIds = new Set<string>()
  const seenAddresses = new Set<string>()
  const servers: PartnerServerEntry[] = []

  rec.servers.forEach((item, index) => {
    const entry = normalizePartnerServerEntry(item, index)
    if (!entry) return
    const addrKey = `${entry.host.toLowerCase()}:${entry.port}`
    if (seenAddresses.has(addrKey)) return
    seenAddresses.add(addrKey)
    const uniqueId = seenIds.has(entry.id)
      ? createPartnerServerId(entry.name, entry.host, entry.port, seenIds)
      : entry.id
    seenIds.add(uniqueId)
    servers.push(uniqueId === entry.id ? entry : { ...entry, id: uniqueId })
  })

  const updatedAt = typeof rec.updatedAt === 'number' && Number.isFinite(rec.updatedAt) ? rec.updatedAt : 0
  const configured = typeof rec.configured === 'boolean' ? rec.configured : true
  const updatedByEmail = typeof rec.updatedByEmail === 'string' ? rec.updatedByEmail.trim() : undefined
  const updatedByUid = typeof rec.updatedByUid === 'string' ? rec.updatedByUid.trim() : undefined

  return {
    configured,
    updatedAt,
    servers,
    ...(updatedByEmail ? { updatedByEmail } : {}),
    ...(updatedByUid ? { updatedByUid } : {}),
  }
}

function readCachedState(
  storage: Pick<Storage, 'getItem'> | undefined = typeof window !== 'undefined' ? window.localStorage : undefined,
): PartnerServersState {
  if (storage) {
    try {
      const raw = storage.getItem(PARTNER_SERVERS_STORAGE_KEY)
      if (raw) {
        const parsed = normalizePartnerServersPayload(JSON.parse(raw))
        if (parsed) return parsed
      }
    } catch {
      // Fall back to default seeded partner server list
    }
  }
  return {
    configured: false,
    updatedAt: 0,
    servers: cloneDefaultServers(),
  }
}

function writeCachedState(
  state: PartnerServersState,
  storage: Pick<Storage, 'setItem'> | undefined = typeof window !== 'undefined' ? window.localStorage : undefined,
): void {
  if (!storage) return
  try {
    storage.setItem(PARTNER_SERVERS_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Ignore storage quota errors
  }
}

function decodeFirestoreValue(raw: unknown): unknown {
  if (!raw || typeof raw !== 'object') return undefined
  const rec = raw as Record<string, unknown>
  if ('stringValue' in rec) return typeof rec.stringValue === 'string' ? rec.stringValue : ''
  if ('booleanValue' in rec) return Boolean(rec.booleanValue)
  if ('integerValue' in rec) return Number(rec.integerValue)
  if ('doubleValue' in rec) return Number(rec.doubleValue)
  if ('nullValue' in rec) return null
  if ('arrayValue' in rec && rec.arrayValue && typeof rec.arrayValue === 'object') {
    const values = (rec.arrayValue as Record<string, unknown>).values
    return Array.isArray(values) ? values.map(decodeFirestoreValue) : []
  }
  if ('mapValue' in rec && rec.mapValue && typeof rec.mapValue === 'object') {
    const fields = (rec.mapValue as Record<string, unknown>).fields
    if (!fields || typeof fields !== 'object') return {}
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(fields as Record<string, unknown>)) {
      out[k] = decodeFirestoreValue(v)
    }
    return out
  }
  return undefined
}

export function decodeFirestorePartnerServersDocument(rawDoc: unknown): PartnerServersState | undefined {
  if (!rawDoc || typeof rawDoc !== 'object') return undefined
  const fields = (rawDoc as Record<string, unknown>).fields
  if (!fields || typeof fields !== 'object') return undefined
  const decoded: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(fields as Record<string, unknown>)) {
    decoded[k] = decodeFirestoreValue(v)
  }
  return normalizePartnerServersPayload(decoded)
}

function loadFirestore() {
  return import('firebase/firestore')
}

const initial = readCachedState()
const partnerState = ref<PartnerServersState>(initial)
const saving = ref(false)
const saveError = ref('')

let watcherInitialized = false
let unwatchFrostUser: (() => void) | undefined
let unsubFirestore: FirestoreUnsubscribe | undefined
let subscriptionEpoch = 0
let runtimeSyncCallback: ((payload: FrostLaunchPartnerServersPayload) => Promise<void> | void) | undefined

export function buildPartnerServersLaunchPayload(state: PartnerServersState = partnerState.value): FrostLaunchPartnerServersPayload {
  const servers: FrostLaunchPartnerServer[] = state.servers
    .filter((s) => s.enabled !== false)
    .map((s) => ({
      id: s.id,
      name: s.name,
      host: s.host,
      port: s.port || 25565,
      ...(s.description ? { description: s.description } : {}),
      ...(s.partnerBenefits ? { partnerBenefits: s.partnerBenefits } : {}),
    }))

  return {
    configured: state.configured,
    updatedAt: state.updatedAt,
    servers,
  }
}

export function registerPartnerServersRuntimeSync(
  handler: ((payload: FrostLaunchPartnerServersPayload) => Promise<void> | void) | undefined,
): void {
  runtimeSyncCallback = handler
  if (handler) {
    void Promise.resolve(handler(buildPartnerServersLaunchPayload(partnerState.value))).catch(() => {})
  }
}

async function applyIncomingPartnerState(candidate: PartnerServersState | undefined, force = false): Promise<void> {
  if (!candidate) return
  if (force || candidate.updatedAt > partnerState.value.updatedAt || (!partnerState.value.configured && candidate.configured) || (candidate.updatedAt === partnerState.value.updatedAt && candidate.configured && JSON.stringify(candidate.servers) !== JSON.stringify(partnerState.value.servers))) {
    const normalized: PartnerServersState = {
      ...candidate,
      configured: true,
    }
    partnerState.value = normalized
    writeCachedState(normalized)
    if (runtimeSyncCallback) {
      await Promise.resolve(runtimeSyncCallback(buildPartnerServersLaunchPayload(normalized))).catch(() => {})
    }
  }
}

async function fetchPublicPartnerServersFromRest(): Promise<PartnerServersState | undefined> {
  if (typeof fetch !== 'function' || getApps().length === 0) return undefined
  const opts = getFrostFirebaseApp().options as { projectId?: string; apiKey?: string } | undefined
  const projectId = typeof opts?.projectId === 'string' ? opts.projectId.trim() : ''
  if (!projectId) return undefined
  const keyQuery = typeof opts?.apiKey === 'string' && opts.apiKey.trim()
    ? `?key=${encodeURIComponent(opts.apiKey.trim())}`
    : ''
  const url =
    `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}` +
    `/databases/(default)/documents/${PARTNER_SERVERS_FIRESTORE_COLLECTION}/${PARTNER_SERVERS_FIRESTORE_DOC}${keyQuery}`
  try {
    const response = await fetch(url, { cache: 'no-store' })
    if (!response.ok) return undefined
    const json = await response.json()
    return decodeFirestorePartnerServersDocument(json)
  } catch {
    return undefined
  }
}

function stopSubscriptions() {
  subscriptionEpoch += 1
  unsubFirestore?.()
  unsubFirestore = undefined
}

export function resetPartnerServersForTesting() {
  unwatchFrostUser?.()
  unwatchFrostUser = undefined
  stopSubscriptions()
  watcherInitialized = false
  runtimeSyncCallback = undefined
  saving.value = false
  saveError.value = ''
  partnerState.value = {
    configured: false,
    updatedAt: 0,
    servers: cloneDefaultServers(),
  }
}

export function usePartnerServers() {
  const { frostUser, isAdmin } = useFrostAuth()

  if (!watcherInitialized) {
    watcherInitialized = true
    unwatchFrostUser = watch(
      frostUser,
      (user) => {
        stopSubscriptions()
        saveError.value = ''

        if (getApps().length === 0) return

        if (!user?.uid) {
          void fetchPublicPartnerServersFromRest().then((remote) => {
            if (remote) applyIncomingPartnerState(remote)
          })
          return
        }

        const epoch = subscriptionEpoch
        void Promise.all([getFrostFirestoreDb(), loadFirestore()])
          .then(([db, { doc, onSnapshot }]) => {
            if (epoch !== subscriptionEpoch) return
            unsubFirestore = onSnapshot(
              doc(db, PARTNER_SERVERS_FIRESTORE_COLLECTION, PARTNER_SERVERS_FIRESTORE_DOC),
              (snap) => {
                if (!snap.exists()) return
                applyIncomingPartnerState(normalizePartnerServersPayload(snap.data()))
              },
              () => {
                // Fall back cleanly if Firestore is temporarily offline
              },
            )
          })
          .catch(() => {
            // Non-fatal if Firestore unavailable
          })
      },
      { immediate: true },
    )
  }

  const partnerServers = computed(() => partnerState.value.servers)
  const activePartnerServers = computed(() => partnerState.value.servers.filter((s) => s.enabled !== false))
  const isConfigured = computed(() => partnerState.value.configured)
  const lastUpdatedAt = computed(() => partnerState.value.updatedAt)

  async function savePartnerServersList(nextServers: PartnerServerEntry[]): Promise<PartnerServersState> {
    const user = frostUser.value
    if (!user?.uid || !isFrostAdminEmail(user.email)) {
      const err = new Error('Only the Frost Launcher admin (floorfrost@gmail.com) can manage Partner Servers.')
      saveError.value = err.message
      throw err
    }

    const nextUpdatedAt = Math.max(Date.now(), (partnerState.value.updatedAt || 0) + 1)
    const sanitizedPayload = normalizePartnerServersPayload({
      configured: true,
      updatedAt: nextUpdatedAt,
      servers: nextServers,
      updatedByEmail: user.email?.trim() || 'floorfrost@gmail.com',
      updatedByUid: user.uid,
    })

    const payload: PartnerServersState = sanitizedPayload ?? {
      configured: true,
      updatedAt: nextUpdatedAt,
      servers: [],
      updatedByEmail: user.email?.trim() || 'floorfrost@gmail.com',
      updatedByUid: user.uid,
    }

    saving.value = true
    saveError.value = ''
    const previous = partnerState.value

    try {
      let firestoreError: unknown
      let rtdbError: unknown

      const firestoreWrite = withFirestoreTimeout(
        (async () => {
          const [db, { doc, setDoc }] = await Promise.all([getFrostFirestoreDb(), loadFirestore()])
          await setDoc(doc(db, PARTNER_SERVERS_FIRESTORE_COLLECTION, PARTNER_SERVERS_FIRESTORE_DOC), {
            id: PARTNER_SERVERS_FIRESTORE_DOC,
            ...payload,
          })
        })(),
        FROST_FIRESTORE_WRITE_TIMEOUT_MS,
        'Timed out writing Partner Servers to Cloud Firestore.',
      ).catch((e) => {
        firestoreError = e
        throw e
      })

      const rtdbWrite = withFirestoreTimeout(
        (async () => {
          const consumerId = `partner-servers-publish:${payload.updatedAt}`
          const rtdb = acquireFrostRealtimeDb(consumerId)
          try {
            await dbSet(dbRef(rtdb, PARTNER_SERVERS_RTDB_PATH), payload)
          } finally {
            releaseFrostRealtimeDb(consumerId)
          }
        })(),
        FROST_FIRESTORE_WRITE_TIMEOUT_MS,
        'Timed out writing Partner Servers to Firebase Realtime Database.',
      ).catch((e) => {
        rtdbError = e
        throw e
      })

      firestoreWrite.catch(() => {})
      rtdbWrite.catch(() => {})

      let savedSomewhere = false
      try {
        await Promise.any([firestoreWrite, rtdbWrite])
        savedSomewhere = true
      } catch {
        savedSomewhere = false
      }

      if (!savedSomewhere) {
        partnerState.value = previous
        const err = firestoreError || rtdbError
        const diagnostic = await resolveFirestoreActionError('ownerUpdates', err)
        if (diagnostic && diagnostic !== (err instanceof Error ? err.message : '')) {
          throw new Error(diagnostic)
        }
        if (isPermissionDeniedError(err)) {
          throw new Error(
            'Firebase permission denied on ownerUpdates. Allow read/write on ownerUpdates (write restricted to floorfrost@gmail.com) in Firebase Console.',
          )
        }
        throw err instanceof Error ? err : new Error('Failed to publish Partner Servers.')
      }

      await applyIncomingPartnerState(payload, true)
      return payload
    } catch (e) {
      saveError.value = e instanceof Error ? e.message : 'Failed to update Partner Servers.'
      throw e
    } finally {
      saving.value = false
    }
  }

  async function addPartnerServer(input: AddPartnerServerInput): Promise<PartnerServersState> {
    const name = input.name.trim()
    if (!name) {
      const err = new Error('Please enter the partner server name.')
      saveError.value = err.message
      throw err
    }

    const parsed = parsePartnerServerAddress(input.address)
    if (!parsed) {
      const err = new Error('Please enter a valid Minecraft server IP address (e.g. dark.mcwrite.net:20024).')
      saveError.value = err.message
      throw err
    }

    const current = partnerState.value.servers
    const addrKey = `${parsed.host.toLowerCase()}:${parsed.port}`
    const matchingByName = current.find((s) => s.name.trim().toLowerCase() === name.toLowerCase())
    const duplicate = current.find(
      (s) => `${s.host.toLowerCase()}:${s.port}` === addrKey && (!matchingByName || s.id !== matchingByName.id),
    )
    if (duplicate) {
      const err = new Error(`A partner server with address ${formatPartnerServerAddress(parsed)} already exists (${duplicate.name}).`)
      saveError.value = err.message
      throw err
    }

    if (matchingByName) {
      const next = current.map((s) => {
        if (s.id !== matchingByName.id) return s
        const nextDesc = input.description?.trim()
          || s.description
          || `Official Frost Launcher Partner server (${name}). Partner Benefits: ${DEFAULT_PARTNER_BENEFITS}`
        return {
          ...s,
          name,
          host: parsed.host,
          port: parsed.port,
          enabled: input.enabled !== undefined ? input.enabled : s.enabled,
          description: nextDesc,
          updatedAt: Date.now(),
        }
      })
      return savePartnerServersList(next)
    }

    const existingIds = new Set(current.map((s) => s.id))
    const description = input.description?.trim() ||
      `Official Frost Launcher Partner server (${name}). Partner Benefits: ${DEFAULT_PARTNER_BENEFITS}`

    const newEntry: PartnerServerEntry = {
      id: createPartnerServerId(name, parsed.host, parsed.port, existingIds),
      name,
      host: parsed.host,
      port: parsed.port,
      enabled: input.enabled !== false,
      version: '1.20.x - 1.21.x',
      accountType: 'cracked',
      region: 'Global',
      tags: ['Partner', 'Free Frost Title', 'SMP', 'Cracked & Premium'],
      description,
      partnerBenefits: DEFAULT_PARTNER_BENEFITS,
      updatedAt: Date.now(),
    }

    return savePartnerServersList([...current, newEntry])
  }

  async function refreshRemotePartnerServers(): Promise<void> {
    if (getApps().length === 0) return
    try {
      const user = frostUser.value
      const candidates: PartnerServersState[] = []

      if (user?.uid) {
        const [db, { doc, getDoc }] = await Promise.all([getFrostFirestoreDb(), loadFirestore()])
        const snap = await withFirestoreTimeout(
          getDoc(doc(db, PARTNER_SERVERS_FIRESTORE_COLLECTION, PARTNER_SERVERS_FIRESTORE_DOC)),
          FROST_FIRESTORE_WRITE_TIMEOUT_MS,
          'Timed out loading Partner Servers.',
        ).catch(() => undefined)
        if (snap?.exists()) {
          const decoded = normalizePartnerServersPayload(snap.data())
          if (decoded) candidates.push(decoded)
        }
      }

      const restData = await fetchPublicPartnerServersFromRest()
      if (restData) candidates.push(restData)

      if (isFrostAdminEmail(user?.email)) {
        const consumerId = `partner-servers-read:${Date.now()}`
        try {
          const rtdb = acquireFrostRealtimeDb(consumerId)
          const rtdbSnap = await dbGet(dbRef(rtdb, PARTNER_SERVERS_RTDB_PATH)).catch(() => undefined)
          if (rtdbSnap?.exists()) {
            const decoded = normalizePartnerServersPayload(rtdbSnap.val())
            if (decoded) candidates.push(decoded)
          }
        } finally {
          releaseFrostRealtimeDb(consumerId)
        }
      }

      const newest = candidates.sort((a, b) => b.updatedAt - a.updatedAt)[0]
      if (newest) {
        await applyIncomingPartnerState(newest)
      }
    } catch {
      // Non-fatal if offline
    }
  }

  return {
    isAdmin,
    partnerServers,
    activePartnerServers,
    isConfigured,
    lastUpdatedAt,
    saving: readonly(saving),
    saveError: readonly(saveError),
    savePartnerServersList,
    addPartnerServer,
    refreshRemotePartnerServers,
    getLaunchPayload: () => buildPartnerServersLaunchPayload(partnerState.value),
  }
}
