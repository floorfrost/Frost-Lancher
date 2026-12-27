export const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type',
  'Access-Control-Max-Age': '86400',
}

export function withCors(response: Response): Response {
  const headers = new Headers(response.headers)
  for (const [k, v] of Object.entries(CORS_HEADERS)) {
    headers.set(k, v)
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

export function jsonOk(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  })
}

export function jsonError(message: string, status = 400, code?: string): Response {
  return new Response(
    JSON.stringify({
      error: message,
      ...(code ? { code } : {}),
    }),
    {
      status,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...CORS_HEADERS,
      },
    },
  )
}

export async function readJsonBody<T>(request: Request, maxBytes = 2_000_000): Promise<T> {
  const contentLengthHeader = request.headers.get('content-length')
  if (contentLengthHeader) {
    const len = Number.parseInt(contentLengthHeader, 10)
    if (Number.isFinite(len) && len > maxBytes) {
      throw new HttpError(413, 'Request body exceeds maximum size limit.', 'payload_too_large')
    }
  }
  const text = await request.text()
  if (text.length > maxBytes) {
    throw new HttpError(413, 'Request body exceeds maximum size limit.', 'payload_too_large')
  }
  if (!text.trim()) {
    return {} as T
  }
  try {
    return JSON.parse(text) as T
  } catch {
    throw new HttpError(400, 'Invalid JSON payload.', 'invalid_json')
  }
}

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message)
  }
}
