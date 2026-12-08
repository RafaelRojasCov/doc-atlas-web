import { describe, expect, it, vi } from 'vitest'
import { handle, type Env } from './index'

const ORIGIN = 'https://docs-viewer.rafaelrojas.dev'
const env: Env = {
  GITHUB_CLIENT_ID: 'cid',
  GITHUB_CLIENT_SECRET: 'sec',
  ALLOWED_ORIGINS: `${ORIGIN},http://127.0.0.1:5199`,
  ALLOWED_REDIRECT_URIS: `${ORIGIN}/,http://127.0.0.1:5199/`,
}

function fake(body: unknown = { access_token: 'a', expires_in: 1, refresh_token: 'r', refresh_token_expires_in: 2 }) {
  return vi.fn(async (..._args: Parameters<typeof fetch>) => new Response(JSON.stringify(body), { status: 200 }))
}

function post(path: string, body: unknown, origin: string | null = ORIGIN) {
  return new Request(`https://w.example${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(origin ? { Origin: origin } : {}) },
    body: JSON.stringify(body),
  })
}

const tokenBody = { code: 'c', code_verifier: 'v', redirect_uri: `${ORIGIN}/` }

describe('worker', () => {
  it('OPTIONS from allowed origin -> 204 with CORS', async () => {
    const res = await handle(
      new Request('https://w.example/token', { method: 'OPTIONS', headers: { Origin: ORIGIN } }),
      env,
      fake(),
    )
    expect(res.status).toBe(204)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN)
    expect(res.headers.get('Access-Control-Allow-Methods')).toContain('POST')
    expect(res.headers.get('Access-Control-Allow-Headers')).toContain('Content-Type')
  })

  it('POST /token from disallowed origin -> 403 without upstream', async () => {
    const up = fake()
    const res = await handle(post('/token', tokenBody, 'https://evil.example'), env, up)
    expect(res.status).toBe(403)
    expect(up).not.toHaveBeenCalled()
  })

  it('redirect_uri outside allow list -> 400 without upstream', async () => {
    const up = fake()
    const res = await handle(post('/token', { ...tokenBody, redirect_uri: 'https://evil.example/' }), env, up)
    expect(res.status).toBe(400)
    expect(up).not.toHaveBeenCalled()
  })

  it('missing fields -> 400', async () => {
    const up = fake()
    expect((await handle(post('/token', { code: 'c' }), env, up)).status).toBe(400)
    expect((await handle(post('/refresh', {}), env, up)).status).toBe(400)
    expect(up).not.toHaveBeenCalled()
  })

  it('/token forwards to GitHub', async () => {
    const up = fake()
    await handle(post('/token', tokenBody), env, up)
    const [url, init] = up.mock.calls[0]
    expect(url).toBe('https://github.com/login/oauth/access_token')
    expect(init?.method).toBe('POST')
    expect(new Headers(init?.headers).get('Accept')).toBe('application/json')
    const form = new URLSearchParams(String(init?.body))
    expect(Object.fromEntries(form)).toEqual({
      client_id: 'cid',
      client_secret: 'sec',
      code: 'c',
      redirect_uri: `${ORIGIN}/`,
      code_verifier: 'v',
    })
  })

  it('/refresh forwards grant_type=refresh_token', async () => {
    const up = fake()
    await handle(post('/refresh', { refresh_token: 'rt' }), env, up)
    const form = new URLSearchParams(String(up.mock.calls[0][1]?.body))
    expect(Object.fromEntries(form)).toEqual({
      grant_type: 'refresh_token',
      refresh_token: 'rt',
      client_id: 'cid',
      client_secret: 'sec',
    })
  })

  it('GitHub 200 with error -> 400 with error fields and CORS', async () => {
    const res = await handle(
      post('/token', tokenBody),
      env,
      fake({ error: 'bad_verification_code', error_description: 'x' }),
    )
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'bad_verification_code', error_description: 'x' })
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN)
  })

  it('GitHub non-2xx with error -> 502 upstream_error, not a rejection', async () => {
    for (const status of [500, 401, 422]) {
      const up = vi.fn(async () => new Response(JSON.stringify({ error: 'x', error_description: 'y' }), { status }))
      const res = await handle(post('/refresh', { refresh_token: 'rt' }), env, up as unknown as typeof fetch)
      expect(res.status).toBe(502)
      expect(await res.json()).toEqual({ error: 'upstream_error' })
    }
  })

  it('2xx without the four token fields -> 502 upstream_error', async () => {
    const full = { access_token: 'a', expires_in: 28800, refresh_token: 'r', refresh_token_expires_in: 15811200 }
    const bad: unknown[] = [
      { access_token: 'a', expires_in: 28800 },
      { ...full, refresh_token: '' },
      { ...full, access_token: '' },
      { ...full, expires_in: '28800' },
      { ...full, refresh_token_expires_in: null },
    ]
    for (const body of bad) {
      const res = await handle(post('/token', tokenBody), env, fake(body))
      expect(res.status).toBe(502)
      expect(await res.json()).toEqual({ error: 'upstream_error' })
    }
  })

  it('success -> 200 with only the four contract fields and CORS', async () => {
    const res = await handle(
      post('/token', tokenBody),
      env,
      fake({
        access_token: 'a',
        expires_in: 28800,
        refresh_token: 'r',
        refresh_token_expires_in: 15811200,
        token_type: 'bearer',
        scope: '',
      }),
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({
      access_token: 'a',
      expires_in: 28800,
      refresh_token: 'r',
      refresh_token_expires_in: 15811200,
    })
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN)
  })

  it('400 validation responses carry CORS for allowed origin', async () => {
    const res = await handle(post('/token', { code: 'c' }), env, fake())
    expect(res.status).toBe(400)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN)
  })

  it('GET /token -> 405; POST /otra -> 404', async () => {
    const get = new Request('https://w.example/token', { method: 'GET', headers: { Origin: ORIGIN } })
    expect((await handle(get, env, fake())).status).toBe(405)
    expect((await handle(post('/otra', {}), env, fake())).status).toBe(404)
  })

  it('transient upstream failures -> 502 upstream_error with CORS', async () => {
    const cases: Array<typeof fetch> = [
      vi.fn(async () => {
        throw new Error('network')
      }) as unknown as typeof fetch,
      vi.fn(async () => new Response('<html>oops</html>', { status: 200 })) as unknown as typeof fetch,
      vi.fn(async () => new Response(JSON.stringify({}), { status: 503 })) as unknown as typeof fetch,
      vi.fn(async () => new Response(JSON.stringify({ token_type: 'bearer' }), { status: 200 })) as unknown as typeof fetch,
    ]
    for (const up of cases) {
      const res = await handle(post('/refresh', { refresh_token: 'rt' }), env, up)
      expect(res.status).toBe(502)
      expect(await res.json()).toEqual({ error: 'upstream_error' })
      expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN)
    }
  })
})
