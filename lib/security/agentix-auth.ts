import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

const AUTH_WINDOW_SECONDS = 300
const SIGNATURE_HEADER = 'x-agentix-signature'
const BODY_HASH_HEADER = 'x-agentix-body-sha256'
const DEV_ALLOWED_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]', '::1'])

export async function requireAgentixAuth(request: Request): Promise<Response | null> {
  const expectedToken = process.env.AGENTIX_API_TOKEN?.trim() || ''

  if (!expectedToken) {
    if (process.env.NODE_ENV === 'production') {
      return Response.json(
        {
          ok: false,
          error: 'agentix_token_not_configured',
          message: 'Set AGENTIX_API_TOKEN before exposing Agentix integration endpoints.',
        },
        { status: 500 },
      )
    }
    return null
  }

  const authHeader = request.headers.get('authorization') || ''
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return Response.json(
      { ok: false, error: 'unauthorized', message: 'Missing Agentix bearer token.' },
      {
        status: 401,
        headers: { 'WWW-Authenticate': 'Bearer realm="agentix"' },
      },
    )
  }

  const providedToken = authHeader.slice(7).trim()
  if (!constantTimeEqual(providedToken, expectedToken)) {
    return Response.json(
      { ok: false, error: 'forbidden', message: 'Invalid Agentix bearer token.' },
      { status: 403 },
    )
  }

  const timestamp = request.headers.get('x-agentix-timestamp')
  if (!timestamp) {
    return Response.json(
      { ok: false, error: 'missing_timestamp', message: 'Missing X-Agentix-Timestamp.' },
      { status: 401 },
    )
  }

  if (!isFreshTimestamp(timestamp)) {
    return Response.json(
      { ok: false, error: 'stale_request', message: 'Request timestamp is too old.' },
      { status: 401 },
    )
  }

  const signatureError = await verifyAgentixSignature(request, timestamp)
  if (signatureError) return signatureError

  return null
}

export function buildAgentixAuthHeaders(input: {
  method: string
  url: string
  source: string
  body?: string
  headers?: Record<string, string>
  bearerToken?: string
}): Record<string, string> {
  assertAllowedAgentixUpstream(input.url)

  const timestamp = Math.floor(Date.now() / 1000).toString()
  const token = input.bearerToken?.trim() || process.env.AGENTIX_API_TOKEN?.trim()
  const bodyHash = input.body ? sha256Hex(input.body) : ''
  const headers: Record<string, string> = {
    ...(input.headers || {}),
    'X-Agentix-Source': input.source,
    'X-Agentix-Timestamp': timestamp,
  }

  if (token) headers.Authorization = `Bearer ${token}`
  if (bodyHash) headers[BODY_HASH_HEADER] = bodyHash

  const secret = process.env.AGENTIX_HMAC_SECRET?.trim()
  if (secret) {
    headers[SIGNATURE_HEADER] = signAgentixRequest({
      secret,
      timestamp,
      method: input.method,
      url: input.url,
      source: input.source,
      bodyHash,
    })
  }

  return headers
}

export function assertAllowedAgentixUpstream(urlValue: string): void {
  const target = new URL(urlValue)
  const allowlist = parseAllowedUpstreams()

  if (allowlist.length === 0) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('AGENTIX_ALLOWED_UPSTREAMS must be configured in production.')
    }
    return
  }

  const hostname = target.hostname.toLowerCase()
  const origin = target.origin.toLowerCase()
  const allowed = allowlist.some((entry) => entry === origin || entry === hostname)

  if (allowed) return
  if (process.env.NODE_ENV !== 'production' && DEV_ALLOWED_HOSTS.has(hostname)) return

  throw new Error(`Blocked Agentix upstream: ${target.origin}`)
}

function parseAllowedUpstreams(): string[] {
  return (process.env.AGENTIX_ALLOWED_UPSTREAMS || '')
    .split(',')
    .map((entry) => normalizeUpstreamEntry(entry))
    .filter((entry): entry is string => Boolean(entry))
}

function normalizeUpstreamEntry(entry: string): string | null {
  const value = entry.trim().toLowerCase()
  if (!value) return null

  if (value.startsWith('http://') || value.startsWith('https://')) {
    try {
      return new URL(value).origin.toLowerCase()
    } catch {
      return null
    }
  }

  return value
}

function isFreshTimestamp(value: string): boolean {
  const seconds = Number.parseInt(value, 10)
  if (!Number.isFinite(seconds)) return false
  const now = Math.floor(Date.now() / 1000)
  return Math.abs(now - seconds) <= AUTH_WINDOW_SECONDS
}

function constantTimeEqual(a: string, b: string): boolean {
  const maxLength = Math.max(a.length, b.length)
  let mismatch = a.length ^ b.length

  for (let index = 0; index < maxLength; index += 1) {
    mismatch |= (a.charCodeAt(index) || 0) ^ (b.charCodeAt(index) || 0)
  }

  return mismatch === 0
}

async function verifyAgentixSignature(request: Request, timestamp: string): Promise<Response | null> {
  const signatureRequired =
    process.env.NODE_ENV === 'production' ||
    process.env.AGENTIX_REQUIRE_SIGNATURE === 'true' ||
    Boolean(process.env.AGENTIX_HMAC_SECRET?.trim())

  if (!signatureRequired) return null

  const secret = process.env.AGENTIX_HMAC_SECRET?.trim()
  if (!secret) {
    return Response.json(
      {
        ok: false,
        error: 'agentix_hmac_secret_not_configured',
        message: 'Set AGENTIX_HMAC_SECRET before exposing signed Agentix endpoints.',
      },
      { status: 500 },
    )
  }

  const provided = request.headers.get(SIGNATURE_HEADER)?.trim() || ''
  if (!provided) {
    return Response.json(
      { ok: false, error: 'missing_signature', message: 'Missing X-Agentix-Signature.' },
      { status: 401 },
    )
  }

  const source = request.headers.get('x-agentix-source')?.trim() || ''
  const bodyHash = request.headers.get(BODY_HASH_HEADER)?.trim() || ''
  const bodyText = shouldVerifyBody(request) ? await request.clone().text() : ''

  if (bodyText && !bodyHash) {
    return Response.json(
      { ok: false, error: 'missing_body_hash', message: 'Missing X-Agentix-Body-Sha256.' },
      { status: 401 },
    )
  }

  if (bodyHash) {
    const actualBodyHash = sha256Hex(bodyText)
    if (!constantTimeEqualHex(bodyHash, actualBodyHash)) {
      return Response.json(
        { ok: false, error: 'invalid_body_hash', message: 'Invalid Agentix request body hash.' },
        { status: 403 },
      )
    }
  }

  const expected = signAgentixRequest({
    secret,
    timestamp,
    method: request.method,
    url: request.url,
    source,
    bodyHash,
  })

  if (!constantTimeEqualHex(provided, expected)) {
    return Response.json(
      { ok: false, error: 'invalid_signature', message: 'Invalid Agentix request signature.' },
      { status: 403 },
    )
  }

  return null
}

function shouldVerifyBody(request: Request): boolean {
  return !['GET', 'HEAD'].includes(request.method.toUpperCase())
}

function signAgentixRequest(input: {
  secret: string
  timestamp: string
  method: string
  url: string
  source: string
  bodyHash?: string
}): string {
  const url = new URL(input.url)
  const canonical = [
    input.timestamp,
    input.method.toUpperCase(),
    url.pathname,
    input.source,
    input.bodyHash || '',
  ].join('\n')

  return createHmac('sha256', input.secret).update(canonical).digest('hex')
}

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (!/^[a-f0-9]{64}$/i.test(a) || !/^[a-f0-9]{64}$/i.test(b)) return false
  const left = Buffer.from(a, 'hex')
  const right = Buffer.from(b, 'hex')
  return left.length === right.length && timingSafeEqual(left, right)
}
