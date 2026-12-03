import { createHmac, randomUUID } from 'crypto'
import { readFile } from 'fs/promises'
import { join } from 'path'
import type { LaunchOptions } from '@xmcl/runtime-api'

export const DEFAULT_FROST_VERIFY_API_URL = 'https://frost-collab.vercel.app'
export const DEFAULT_FROST_CLIENT_SIGNING_KEY = ''
export const DEFAULT_FROST_HEARTBEAT_INTERVAL_MS = 45_000
export const FROST_COLLAB_CONFIG_FILE = 'frost-collab.json'

export interface FrostPresenceConfig {
  enabled: boolean
  apiUrl: string
  clientSecret: string
  heartbeatIntervalMs: number
}

export interface FrostPlayerIdentity {
  username: string
  uuid: string
}

export interface FrostHeartbeatPayload {
  username: string
  uuid: string
  launcherVersion: string
  launchId: string
  minecraftVersion?: string
}

interface RawFrostConfigFile {
  enabled?: boolean
  apiUrl?: string
  clientSecret?: string
  heartbeatIntervalMs?: number
}

interface LoggerLike {
  log: (...args: any[]) => void
  warn: (...args: any[]) => void
}

/**
 * Normalize and validate an HTTP(S) base URL for the Frost Verify API.
 */
export function normalizeApiBaseUrl(rawUrl: string | undefined): string {
  const trimmed = (rawUrl ?? '').trim().replace(/\/+$/, '')
  if (!trimmed) return ''
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return ''
    }
    return parsed.toString().replace(/\/+$/, '')
  } catch {
    return ''
  }
}

/**
 * Extract the launched player's username and UUID from launch user profile.
 */
export function resolveFrostPlayerIdentity(user?: LaunchOptions['user']): FrostPlayerIdentity | undefined {
  if (!user) return undefined
  const selectedProfile = user.selectedProfile ? user.profiles?.[user.selectedProfile] : undefined
  const username = (selectedProfile?.name || user.username || '').trim()
  if (!username) return undefined
  const uuid = (selectedProfile?.id || user.selectedProfile || '').trim()
  return { username, uuid }
}

/**
 * Create an HMAC-SHA256 signature over timestamp, nonce, and serialized body.
 */
export function signFrostPayload(
  body: string,
  clientSecret: string,
  timestamp: string,
  nonce: string,
): string {
  return createHmac('sha256', clientSecret)
    .update(`${timestamp}.${nonce}.${body}`)
    .digest('hex')
}

/**
 * Load Frost presence config from environment overrides and optional `<appDataPath>/frost-collab.json`.
 */
export async function loadFrostPresenceConfig(
  appDataPath: string,
  env: NodeJS.ProcessEnv = process.env,
): Promise<FrostPresenceConfig> {
  let fileConfig: RawFrostConfigFile = {}
  try {
    const raw = await readFile(join(appDataPath, FROST_COLLAB_CONFIG_FILE), 'utf-8')
    const parsed = JSON.parse(raw)
    if (parsed && typeof parsed === 'object') {
      fileConfig = parsed as RawFrostConfigFile
    }
  } catch {
    // Optional override file; fall back silently to env/defaults.
  }

  const rawInterval = env.FROST_HEARTBEAT_INTERVAL_MS
    ? Number(env.FROST_HEARTBEAT_INTERVAL_MS)
    : fileConfig.heartbeatIntervalMs
  const heartbeatIntervalMs = Number.isFinite(rawInterval) && (rawInterval as number) >= 5_000
    ? Math.floor(rawInterval as number)
    : DEFAULT_FROST_HEARTBEAT_INTERVAL_MS

  const apiUrl = normalizeApiBaseUrl(
    env.FROST_VERIFY_API_URL ?? fileConfig.apiUrl ?? DEFAULT_FROST_VERIFY_API_URL,
  )
  const clientSecret = (
    env.FROST_CLIENT_SIGNING_KEY ?? fileConfig.clientSecret ?? DEFAULT_FROST_CLIENT_SIGNING_KEY
  ).trim()

  const envEnabled = env.FROST_PRESENCE_ENABLED
  const enabledFlag = envEnabled !== undefined
    ? envEnabled !== 'false' && envEnabled !== '0'
    : (fileConfig.enabled ?? true)

  return {
    enabled: enabledFlag && !!apiUrl,
    apiUrl,
    clientSecret,
    heartbeatIntervalMs,
  }
}

export interface FrostPresenceTrackerOptions {
  appVersion: string
  fetchFn: (input: string, init?: RequestInit) => Promise<Response>
  getConfig: () => Promise<FrostPresenceConfig>
  logger: LoggerLike
  nowFn?: () => number
  nonceFn?: () => string
}

interface ActiveSession {
  timer: ReturnType<typeof setInterval>
  payload: FrostHeartbeatPayload
  config: FrostPresenceConfig
}

/**
 * Manage signed Frost Launcher presence heartbeats across active client game sessions.
 */
export function createFrostPresenceTracker(options: FrostPresenceTrackerOptions) {
  const sessions = new Map<string, ActiveSession>()
  const nowFn = options.nowFn ?? Date.now
  const nonceFn = options.nonceFn ?? randomUUID
  let loggedUnconfigured = false

  const sendSignedHeartbeat = async (
    method: 'POST' | 'DELETE',
    config: FrostPresenceConfig,
    payload: FrostHeartbeatPayload,
  ) => {
    const body = JSON.stringify(payload)
    const timestamp = String(nowFn())
    const nonce = nonceFn()
    const headers: Record<string, string> = {
      'content-type': 'application/json',
      'x-frost-client': 'frost-launcher',
      'x-frost-timestamp': timestamp,
      'x-frost-nonce': nonce,
    }
    if (config.clientSecret) {
      headers['x-frost-signature'] = signFrostPayload(body, config.clientSecret, timestamp, nonce)
    }

    const timeoutMs = method === 'DELETE' ? 2_500 : 5_000
    try {
      const response = await options.fetchFn(`${config.apiUrl}/api/heartbeat`, {
        method,
        headers,
        body,
        signal: AbortSignal.timeout(timeoutMs),
      })
      if (!response.ok) {
        options.logger.warn(`Frost presence ${method} returned HTTP ${response.status}`)
      }
    } catch (error) {
      options.logger.warn(`Frost presence ${method} failed: ${(error as Error)?.message ?? String(error)}`)
    }
  }

  const clearSessionTimer = (launchId: string) => {
    const existing = sessions.get(launchId)
    if (!existing) return undefined
    clearInterval(existing.timer)
    sessions.delete(launchId)
    return existing
  }

  return {
    async onStart(event: {
      launchId: string
      side?: 'client' | 'server'
      user?: LaunchOptions['user']
      minecraft?: string
    }) {
      if (event.side === 'server') return
      const identity = resolveFrostPlayerIdentity(event.user)
      if (!identity) return

      const config = await options.getConfig()
      if (!config.enabled || !config.apiUrl) {
        if (!loggedUnconfigured) {
          loggedUnconfigured = true
          options.logger.log('Frost collab verify API URL not configured; skipping presence heartbeat')
        }
        return
      }

      clearSessionTimer(event.launchId)

      const payload: FrostHeartbeatPayload = {
        username: identity.username,
        uuid: identity.uuid,
        launcherVersion: options.appVersion,
        launchId: event.launchId,
        minecraftVersion: event.minecraft,
      }

      await sendSignedHeartbeat('POST', config, payload)

      const timer = setInterval(() => {
        void sendSignedHeartbeat('POST', config, payload)
      }, config.heartbeatIntervalMs)
      timer.unref?.()

      sessions.set(event.launchId, { timer, payload, config })
    },

    async onExit(launchId: string) {
      const existing = clearSessionTimer(launchId)
      if (!existing) return
      await sendSignedHeartbeat('DELETE', existing.config, existing.payload)
    },

    async dispose() {
      const active = Array.from(sessions.keys())
      await Promise.allSettled(active.map(async (launchId) => {
        const existing = clearSessionTimer(launchId)
        if (existing) {
          await sendSignedHeartbeat('DELETE', existing.config, existing.payload)
        }
      }))
    },

    get activeCount() {
      return sessions.size
    },
  }
}
