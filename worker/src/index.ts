// Canjea el código OAuth (con PKCE) y renueva tokens de la GitHub App.
// Existe solo porque el endpoint de GitHub exige el client secret y no admite CORS.
// No guarda nada y no registra nada.

export interface Env {
  GITHUB_CLIENT_ID: string
  GITHUB_CLIENT_SECRET: string
  /** Lista separada por comas. */
  ALLOWED_ORIGINS: string
  /** Lista separada por comas. */
  ALLOWED_REDIRECT_URIS: string
}

const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token'

const list = (s: string) =>
  s
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean)

function json(body: unknown, status: number, origin: string | null): Response {
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin)
    headers.set('Vary', 'Origin')
  }
  return new Response(JSON.stringify(body), { status, headers })
}

export async function handle(req: Request, env: Env, upstream: typeof fetch = fetch): Promise<Response> {
  const reqOrigin = req.headers.get('Origin')
  const origin = reqOrigin && list(env.ALLOWED_ORIGINS).includes(reqOrigin) ? reqOrigin : null

  if (req.method === 'OPTIONS') {
    if (!origin) return new Response(null, { status: 403 })
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
      },
    })
  }

  if (!origin) return json({ error: 'forbidden_origin' }, 403, null)

  const path = new URL(req.url).pathname
  if (path !== '/token' && path !== '/refresh') return json({ error: 'not_found' }, 404, origin)
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, origin)

  let body: Record<string, unknown>
  try {
    const parsed: unknown = await req.json()
    body = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
  } catch {
    return json({ error: 'invalid_request' }, 400, origin)
  }
  const str = (k: string) => (typeof body[k] === 'string' && body[k] ? (body[k] as string) : null)

  const form = new URLSearchParams()
  if (path === '/token') {
    const code = str('code')
    const verifier = str('code_verifier')
    const redirect = str('redirect_uri')
    if (!code || !verifier || !redirect) return json({ error: 'invalid_request' }, 400, origin)
    if (!list(env.ALLOWED_REDIRECT_URIS).includes(redirect)) return json({ error: 'invalid_redirect_uri' }, 400, origin)
    form.set('client_id', env.GITHUB_CLIENT_ID)
    form.set('client_secret', env.GITHUB_CLIENT_SECRET)
    form.set('code', code)
    form.set('redirect_uri', redirect)
    form.set('code_verifier', verifier)
  } else {
    const refresh = str('refresh_token')
    if (!refresh) return json({ error: 'invalid_request' }, 400, origin)
    form.set('grant_type', 'refresh_token')
    form.set('refresh_token', refresh)
    form.set('client_id', env.GITHUB_CLIENT_ID)
    form.set('client_secret', env.GITHUB_CLIENT_SECRET)
  }

  let data: Record<string, unknown>
  let status: number
  try {
    const res = await upstream(GITHUB_TOKEN_URL, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    })
    data = (await res.json()) as Record<string, unknown>
    status = res.status
  } catch {
    // Fallo transitorio (red o cuerpo no JSON): 502, no un rechazo definitivo.
    return json({ error: 'upstream_error' }, 502, origin)
  }

  // Cualquier respuesta no 2xx es un fallo de GitHub, no un rechazo: 502 aunque traiga `error`,
  // para que el cliente no borre la sesión por un fallo transitorio.
  if (status < 200 || status >= 300) return json({ error: 'upstream_error' }, 502, origin)

  // GitHub devuelve los rechazos (código o refresh token inválido) con HTTP 200 y un campo `error`.
  if (typeof data.error === 'string') {
    const out: { error: string; error_description?: string } = { error: data.error }
    if (typeof data.error_description === 'string') out.error_description = data.error_description
    return json(out, 400, origin)
  }

  // Sin los cuatro campos (p. ej. la App no tiene activado «Expire user authorization tokens»), no hay sesión renovable.
  const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0
  const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
  if (!text(data.access_token) || !text(data.refresh_token) || !num(data.expires_in) || !num(data.refresh_token_expires_in)) {
    return json({ error: 'upstream_error' }, 502, origin)
  }

  return json(
    {
      access_token: data.access_token,
      expires_in: data.expires_in,
      refresh_token: data.refresh_token,
      refresh_token_expires_in: data.refresh_token_expires_in,
    },
    200,
    origin,
  )
}

export default { fetch: (req: Request, env: Env) => handle(req, env) }
