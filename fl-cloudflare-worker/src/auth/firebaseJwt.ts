import { HttpError } from '../utils/http'

const FIREBASE_JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
const DEFAULT_JWKS_TTL_MS = 3_600_000

export interface FirebaseAuthClaims {
  uid: string
  email: string
  emailVerified: boolean
  name: string
  picture: string
  signInProvider: string
}

interface JwtHeader {
  alg?: string
  kid?: string
  typ?: string
}

interface JwtPayload {
  iss?: string
  aud?: string
  sub?: string
  user_id?: string
  auth_time?: number
  iat?: number
  exp?: number
  email?: string
  email_verified?: boolean
  name?: string
  picture?: string
  firebase?: {
    sign_in_provider?: string
  }
}

interface CachedJwks {
  keys: Map<string, CryptoKey>
  expiresAtMs: number
}

let cachedJwks: CachedJwks | undefined
let pendingJwksFetch: Promise<Map<string, CryptoKey>> | undefined

function base64UrlToUint8Array(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4)
  const raw = atob(padded)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) {
    out[i] = raw.charCodeAt(i)
  }
  return out
}

function uint8ArrayToBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function parseMaxAgeMs(cacheControl: string | null): number {
  if (!cacheControl) return DEFAULT_JWKS_TTL_MS
  const match = /max-age=(\d+)/i.exec(cacheControl)
  if (!match) return DEFAULT_JWKS_TTL_MS
  const sec = Number.parseInt(match[1], 10)
  return Number.isFinite(sec) && sec > 0 ? Math.min(sec * 1000, 6 * 3_600_000) : DEFAULT_JWKS_TTL_MS
}

async function importJwkKeys(jwks: { keys?: Array<JsonWebKey & { kid?: string }> }): Promise<Map<string, CryptoKey>> {
  const map = new Map<string, CryptoKey>()
  for (const jwk of jwks.keys ?? []) {
    if (!jwk.kid) continue
    try {
      const key = await crypto.subtle.importKey(
        'jwk',
        jwk,
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
        false,
        ['verify'],
      )
      map.set(jwk.kid, key)
    } catch {
      // Skip malformed/unsupported key entry
    }
  }
  return map
}

async function getFirebasePublicKeys(forceRefresh = false): Promise<Map<string, CryptoKey>> {
  const now = Date.now()
  if (!forceRefresh && cachedJwks && now < cachedJwks.expiresAtMs && cachedJwks.keys.size > 0) {
    return cachedJwks.keys
  }
  if (!forceRefresh && pendingJwksFetch) {
    return pendingJwksFetch
  }
  pendingJwksFetch = (async () => {
    try {
      const response = await fetch(FIREBASE_JWKS_URL)
      if (!response.ok) {
        throw new Error(`JWKS fetch failed (${response.status})`)
      }
      const jwks = (await response.json()) as { keys?: Array<JsonWebKey & { kid?: string }> }
      const keys = await importJwkKeys(jwks)
      if (keys.size === 0) {
        throw new Error('Firebase JWKS contained zero valid keys')
      }
      cachedJwks = {
        keys,
        expiresAtMs: Date.now() + parseMaxAgeMs(response.headers.get('cache-control')),
      }
      return keys
    } finally {
      pendingJwksFetch = undefined
    }
  })()
  return pendingJwksFetch
}

export function clearFirebaseJwksCacheForTests(): void {
  cachedJwks = undefined
  pendingJwksFetch = undefined
}

export async function verifyFirebaseIdToken(
  rawToken: string,
  expectedProjectId: string,
  nowMs = Date.now(),
): Promise<FirebaseAuthClaims> {
  const token = rawToken.trim()
  const parts = token.split('.')
  if (parts.length !== 3) {
    throw new HttpError(401, 'Malformed authentication token.', 'invalid_token')
  }

  let header: JwtHeader
  let payload: JwtPayload
  try {
    header = JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(parts[0]))) as JwtHeader
    payload = JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(parts[1]))) as JwtPayload
  } catch {
    throw new HttpError(401, 'Invalid authentication token encoding.', 'invalid_token')
  }

  if (header.alg !== 'RS256' || !header.kid) {
    throw new HttpError(401, 'Unsupported authentication token algorithm.', 'invalid_token')
  }

  const nowSec = Math.floor(nowMs / 1000)
  const expectedIssuer = `https://securetoken.google.com/${expectedProjectId}`
  if (
    payload.aud !== expectedProjectId ||
    payload.iss !== expectedIssuer ||
    typeof payload.sub !== 'string' ||
    !payload.sub.trim() ||
    payload.sub.length > 128
  ) {
    throw new HttpError(401, 'Authentication token claims do not match project.', 'invalid_token')
  }

  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new HttpError(401, 'Authentication token has expired.', 'token_expired')
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new HttpError(401, 'Authentication token issued-at time is invalid.', 'invalid_token')
  }
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300) {
    throw new HttpError(401, 'Authentication token auth_time is invalid.', 'invalid_token')
  }

  let keys = await getFirebasePublicKeys(false)
  let verifyKey = keys.get(header.kid)
  if (!verifyKey) {
    keys = await getFirebasePublicKeys(true)
    verifyKey = keys.get(header.kid)
  }
  if (!verifyKey) {
    throw new HttpError(401, 'Unknown Firebase signing key.', 'invalid_token')
  }

  const signedBytes = new TextEncoder().encode(`${parts[0]}.${parts[1]}`)
  const sigBytes = base64UrlToUint8Array(parts[2])
  const valid = await crypto.subtle.verify(
    { name: 'RSASSA-PKCS1-v1_5' },
    verifyKey,
    sigBytes,
    signedBytes,
  )
  if (!valid) {
    throw new HttpError(401, 'Invalid Firebase token signature.', 'invalid_token')
  }

  return {
    uid: payload.sub.trim(),
    email: typeof payload.email === 'string' ? payload.email.trim() : '',
    emailVerified: payload.email_verified === true,
    name: typeof payload.name === 'string' ? payload.name.trim() : '',
    picture: typeof payload.picture === 'string' ? payload.picture.trim() : '',
    signInProvider: typeof payload.firebase?.sign_in_provider === 'string' ? payload.firebase.sign_in_provider : '',
  }
}

export function extractBearerToken(request: Request): string {
  const auth = request.headers.get('Authorization') || ''
  if (auth.startsWith('Bearer ')) {
    return auth.slice(7).trim()
  }
  return ''
}

export async function requireFirebaseAuth(request: Request, env: Env): Promise<FirebaseAuthClaims> {
  const token = extractBearerToken(request)
  if (!token) {
    throw new HttpError(401, 'Missing Bearer authentication token.', 'unauthorized')
  }
  return verifyFirebaseIdToken(token, env.FIREBASE_PROJECT_ID)
}

export function isAdminClaims(claims: FirebaseAuthClaims, adminEmail: string): boolean {
  const emailMatch = claims.email.trim().toLowerCase() === adminEmail.trim().toLowerCase()
  if (!emailMatch) return false
  return claims.emailVerified || claims.signInProvider === 'google.com'
}

export function requireAdmin(claims: FirebaseAuthClaims, adminEmail: string): void {
  if (!isAdminClaims(claims, adminEmail)) {
    throw new HttpError(403, `Admin access restricted to ${adminEmail}.`, 'forbidden')
  }
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  )
}

export async function createWsTicket(
  claims: FirebaseAuthClaims,
  secret: string,
  ttlMs = 60_000,
): Promise<{ ticket: string; expiresAt: number }> {
  const expiresAt = Date.now() + ttlMs
  const payload = JSON.stringify({
    uid: claims.uid,
    email: claims.email,
    name: claims.name,
    exp: expiresAt,
  })
  const payloadB64 = uint8ArrayToBase64Url(new TextEncoder().encode(payload))
  const key = await importHmacKey(secret)
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64))
  const sigB64 = uint8ArrayToBase64Url(new Uint8Array(sig))
  return {
    ticket: `${payloadB64}.${sigB64}`,
    expiresAt,
  }
}

export async function verifyWsTicket(
  ticket: string,
  secret: string,
  nowMs = Date.now(),
): Promise<FirebaseAuthClaims> {
  const parts = ticket.trim().split('.')
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new HttpError(401, 'Invalid WebSocket ticket.', 'invalid_ticket')
  }
  const key = await importHmacKey(secret)
  const sigBytes = base64UrlToUint8Array(parts[1])
  const valid = await crypto.subtle.verify(
    'HMAC',
    key,
    sigBytes,
    new TextEncoder().encode(parts[0]),
  )
  if (!valid) {
    throw new HttpError(401, 'Invalid WebSocket ticket signature.', 'invalid_ticket')
  }
  const data = JSON.parse(new TextDecoder().decode(base64UrlToUint8Array(parts[0]))) as {
    uid?: string
    email?: string
    name?: string
    exp?: number
  }
  if (!data.uid || typeof data.exp !== 'number' || data.exp <= nowMs) {
    throw new HttpError(401, 'WebSocket ticket expired.', 'ticket_expired')
  }
  return {
    uid: data.uid,
    email: data.email || '',
    emailVerified: true,
    name: data.name || '',
    picture: '',
    signInProvider: 'ticket',
  }
}
