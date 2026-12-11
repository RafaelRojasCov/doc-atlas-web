import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLang } from '../../i18n/index.ts'
import {
  exchangeCode,
  getAccessToken,
  NotSignedInError,
  refreshTokens,
  RefreshRejectedError,
  SessionExpiredError,
  sessionFromTokens,
  TransientAuthError,
  type AuthDeps,
  type Session,
  type TokenResponse,
} from './session'

const NOW = 1_000_000
const user = { login: 'octo', avatarUrl: 'https://a/b.png' }

function makeSession(over: Partial<Session> = {}): Session {
  return {
    accessToken: 'old-access',
    accessExpiresAt: NOW + 10 * 60_000,
    refreshToken: 'old-refresh',
    refreshExpiresAt: NOW + 1e9,
    user,
    ...over,
  }
}

function makeDeps(initial: Session | undefined, refresh?: AuthDeps['refresh']) {
  let stored = initial
  let tail: Promise<unknown> = Promise.resolve()
  const state = {
    clear: vi.fn(async () => {
      stored = undefined
    }),
    refresh: vi.fn(
      refresh ??
        (async (): Promise<TokenResponse> => ({
          access_token: 'new-access',
          expires_in: 28800,
          refresh_token: 'new-refresh',
          refresh_token_expires_in: 15897600,
        })),
    ),
  }
  const deps: AuthDeps = {
    load: async () => stored,
    save: async (s) => {
      stored = s
    },
    clear: state.clear,
    refresh: state.refresh,
    withLock: <T>(fn: () => Promise<T>) => {
      const run = tail.then(fn, fn)
      tail = run.catch(() => undefined)
      return run
    },
    now: () => NOW,
  }
  return { deps, state, get stored() { return stored } }
}

describe('getAccessToken', () => {
  beforeEach(() => setLang('es'))
  afterEach(() => setLang('en'))

  it('sin sesión → NotSignedInError', async () => {
    const { deps } = makeDeps(undefined)
    await expect(getAccessToken(deps)).rejects.toBeInstanceOf(NotSignedInError)
  })

  it('token vigente (expira en 10 min) → lo devuelve y refresh no se llama', async () => {
    const t = makeDeps(makeSession())
    expect(await getAccessToken(t.deps)).toBe('old-access')
    expect(t.state.refresh).not.toHaveBeenCalled()
  })

  it('expira en 4 min → refresh una vez y guarda access y refresh nuevos', async () => {
    const t = makeDeps(makeSession({ accessExpiresAt: NOW + 4 * 60_000 }))
    expect(await getAccessToken(t.deps)).toBe('new-access')
    expect(t.state.refresh).toHaveBeenCalledTimes(1)
    expect(t.state.refresh).toHaveBeenCalledWith('old-refresh')
    expect(t.stored?.accessToken).toBe('new-access')
    expect(t.stored?.refreshToken).toBe('new-refresh')
    expect(t.stored?.user).toEqual(user)
  })

  it('staleToken igual al guardado → renueva aunque esté vigente', async () => {
    const t = makeDeps(makeSession())
    expect(await getAccessToken(t.deps, 'old-access')).toBe('new-access')
    expect(t.state.refresh).toHaveBeenCalledTimes(1)
  })

  it('dos llamadas concurrentes con el token por caducar → refresh una sola vez y mismo token', async () => {
    const t = makeDeps(makeSession({ accessExpiresAt: NOW + 60_000 }))
    const [a, b] = await Promise.all([getAccessToken(t.deps), getAccessToken(t.deps)])
    expect(t.state.refresh).toHaveBeenCalledTimes(1)
    expect(a).toBe('new-access')
    expect(b).toBe('new-access')
  })

  it('refresh rechazado pero otra pestaña ya guardó un refreshToken nuevo → devuelve el guardado y no borra', async () => {
    let t!: ReturnType<typeof makeDeps>
    t = makeDeps(makeSession({ accessExpiresAt: NOW + 60_000 }), async () => {
      await t.deps.save(makeSession({ accessToken: 'other-access', refreshToken: 'other-refresh' }))
      throw new RefreshRejectedError('bad_refresh_token')
    })
    expect(await getAccessToken(t.deps)).toBe('other-access')
    expect(t.state.clear).not.toHaveBeenCalled()
  })

  it('refresh rechazado sin cambios → clear() y SessionExpiredError', async () => {
    const t = makeDeps(makeSession({ accessExpiresAt: NOW + 60_000 }), async () => {
      throw new RefreshRejectedError('bad_refresh_token')
    })
    const err = await getAccessToken(t.deps).catch((e) => e)
    expect(err).toBeInstanceOf(SessionExpiredError)
    expect(err.message).toBe('La sesión de GitHub caducó')
    expect(t.state.clear).toHaveBeenCalledTimes(1)
  })

  it('refresh falla con TypeError (red) → propaga TypeError y la sesión sigue guardada', async () => {
    const t = makeDeps(makeSession({ accessExpiresAt: NOW + 60_000 }), async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(getAccessToken(t.deps)).rejects.toBeInstanceOf(TypeError)
    expect(t.stored).toBeDefined()
    expect(t.state.clear).not.toHaveBeenCalled()
  })

  it('refresh falla con Error plano (502) → propaga y la sesión sigue guardada', async () => {
    const t = makeDeps(makeSession({ accessExpiresAt: NOW + 60_000 }), async () => {
      throw new Error('upstream_error')
    })
    const err = await getAccessToken(t.deps).catch((e) => e)
    expect(err).toBeInstanceOf(Error)
    expect(err).not.toBeInstanceOf(RefreshRejectedError)
    expect(t.stored).toBeDefined()
    expect(t.state.clear).not.toHaveBeenCalled()
  })
})

describe('getAccessToken con TransientAuthError', () => {
  it('refresh lanza TransientAuthError → se propaga y la sesión no se borra', async () => {
    const t = makeDeps(makeSession({ accessExpiresAt: NOW + 60_000 }), async () => {
      throw new TransientAuthError('El servicio de acceso respondió 502')
    })
    const err = await getAccessToken(t.deps).catch((e) => e)
    expect(err).toBeInstanceOf(TransientAuthError)
    expect(err).not.toBeInstanceOf(RefreshRejectedError)
    expect(t.stored).toBeDefined()
    expect(t.state.clear).not.toHaveBeenCalled()
  })
})

describe('sessionFromTokens', () => {
  it('convierte segundos a ms absolutos', () => {
    const s = sessionFromTokens(
      { access_token: 'a', expires_in: 28800, refresh_token: 'r', refresh_token_expires_in: 15897600 },
      user,
      1000,
    )
    expect(s.accessExpiresAt).toBe(28_801_000)
    expect(s.refreshExpiresAt).toBe(15_897_601_000)
    expect(s.accessToken).toBe('a')
    expect(s.refreshToken).toBe('r')
  })
})

describe('exchangeCode / refreshTokens', () => {
  afterEach(() => vi.unstubAllGlobals())
  const ok: TokenResponse = { access_token: 'a', expires_in: 1, refresh_token: 'r', refresh_token_expires_in: 2 }
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })

  it('refreshTokens: 200 devuelve los tokens y envía JSON', async () => {
    const f = vi.fn(async () => json(200, ok))
    vi.stubGlobal('fetch', f)
    expect(await refreshTokens('rt')).toEqual(ok)
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url.endsWith('/refresh')).toBe(true)
    expect(JSON.parse(init.body as string)).toEqual({ refresh_token: 'rt' })
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json')
  })

  it('exchangeCode: envía code, code_verifier y redirect_uri a /token', async () => {
    const f = vi.fn(async () => json(200, ok))
    vi.stubGlobal('fetch', f)
    await exchangeCode('c', 'v', 'https://x/')
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url.endsWith('/token')).toBe(true)
    expect(JSON.parse(init.body as string)).toEqual({ code: 'c', code_verifier: 'v', redirect_uri: 'https://x/' })
  })

  it('400 → RefreshRejectedError con error_description', async () => {
    vi.stubGlobal('fetch', async () => json(400, { error: 'bad_verification_code', error_description: 'caducado' }))
    const err = await exchangeCode('c', 'v', 'u').catch((e) => e)
    expect(err).toBeInstanceOf(RefreshRejectedError)
    expect(err.message).toBe('caducado')
  })

  it('400 sin descripción → mensaje = error', async () => {
    vi.stubGlobal('fetch', async () => json(400, { error: 'bad_refresh_token' }))
    const err = await refreshTokens('x').catch((e) => e)
    expect(err).toBeInstanceOf(RefreshRejectedError)
    expect(err.message).toBe('bad_refresh_token')
  })

  it('502 → TransientAuthError, no RefreshRejectedError', async () => {
    vi.stubGlobal('fetch', async () => json(502, { error: 'upstream_error' }))
    const err = await refreshTokens('x').catch((e) => e)
    expect(err).toBeInstanceOf(TransientAuthError)
    expect(err).not.toBeInstanceOf(RefreshRejectedError)
  })

  it('200 con cuerpo ilegible → TransientAuthError', async () => {
    vi.stubGlobal('fetch', async () => new Response('<html>', { status: 200 }))
    await expect(refreshTokens('x')).rejects.toBeInstanceOf(TransientAuthError)
  })

  it('fallo de red → propaga el TypeError original', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch')
    })
    await expect(refreshTokens('x')).rejects.toBeInstanceOf(TypeError)
  })
})
