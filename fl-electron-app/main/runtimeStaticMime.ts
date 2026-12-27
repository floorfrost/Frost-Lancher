import { isAbsolute, normalize, relative, resolve } from 'path'

const STATIC_MIME_TYPES: Record<string, string> = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.html': 'text/html',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.weba': 'audio/webm',
}

export interface ParsedByteRange {
  start: number
  end: number
  length: number
}

/**
 * Safely decode a percent-encoded URL pathname into a normalized relative path segment.
 */
export function decodeRuntimePathname(rawPathname: string): string {
  const pathOnly = rawPathname.split('?')[0].split('#')[0]
  try {
    return decodeURIComponent(pathOnly)
  } catch {
    return pathOnly
  }
}

/**
 * Resolve a runtime renderer asset path inside `rendererRoot`, decoding percent-encoded characters
 * such as `%20` while blocking directory traversal outside `rendererRoot`.
 */
export function resolveRuntimeRendererAssetPath(rendererRoot: string, rawPathname: string): string | null {
  const decoded = decodeRuntimePathname(rawPathname).replace(/^[/\\]+/, '')
  const normalized = normalize(decoded)
  const rootResolved = resolve(rendererRoot)
  const candidate = resolve(rootResolved, normalized)
  const rel = relative(rootResolved, candidate)
  if (!rel || rel === '..' || rel.startsWith('..\\') || rel.startsWith('../') || isAbsolute(rel)) {
    return null
  }
  return candidate
}

/**
 * Resolve the Content-Type for bundled renderer static assets served via the custom protocol.
 */
export function getRuntimeStaticMimeType(pathname: string): string {
  const cleanPath = decodeRuntimePathname(pathname)
  const lastSlash = Math.max(cleanPath.lastIndexOf('/'), cleanPath.lastIndexOf('\\'))
  const lastDot = cleanPath.lastIndexOf('.')
  if (lastDot <= lastSlash) {
    return ''
  }
  const ext = cleanPath.slice(lastDot).toLowerCase()
  return STATIC_MIME_TYPES[ext] ?? ''
}

/**
 * Parse a single HTTP `Range: bytes=...` header against a known byte length.
 * Returns `null` when the header is missing, malformed, or outside `[0, totalSize - 1]`.
 */
export function parseHttpByteRange(rangeHeader: string, totalSize: number): ParsedByteRange | null {
  if (!Number.isFinite(totalSize) || totalSize <= 0) {
    return null
  }
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim())
  if (!match) {
    return null
  }
  const [, startStr, endStr] = match
  if (!startStr && !endStr) {
    return null
  }

  let start: number
  let end: number
  if (!startStr) {
    const suffixLength = Number.parseInt(endStr, 10)
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) {
      return null
    }
    start = Math.max(0, totalSize - suffixLength)
    end = totalSize - 1
  } else {
    start = Number.parseInt(startStr, 10)
    end = endStr ? Math.min(totalSize - 1, Number.parseInt(endStr, 10)) : totalSize - 1
  }

  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= totalSize || end < start) {
    return null
  }
  return {
    start,
    end,
    length: end - start + 1,
  }
}
