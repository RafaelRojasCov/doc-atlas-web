import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLang } from '../../i18n/index.ts'
import { codeChallenge, randomString } from './pkce'
import { authorizeUrl, OAUTH_KEY, takeOAuthReturn } from './oauth'

function fakeStorage(initial?: unknown) {
  const data = new Map<string, string>()
  if (initial !== undefined) data.set(OAUTH_KEY, JSON.stringify(initial))
  return {
    getItem: (k: string) => data.get(k) ?? null,
    removeItem: (k: string) => void data.delete(k),
    has: (k: string) => data.has(k),
  }
}

const saved = { state: 'abc', verifier: 'ver', hash: '#/doc/x', redirectUri: 'https://x.dev/' }

describe('pkce', () => {
  it('codeChallenge cumple el vector de RFC 7636', async () => {
    expect(await codeChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    )
  })

  it('randomString usa base64url y no se repite', () => {
    const a = randomString(32)
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/)
    expect(randomString(32)).not.toBe(a)
  })
})

describe('authorizeUrl', () => {
  it('incluye los parámetros codificados', () => {
    const url = new URL(
      authorizeUrl({ clientId: 'id 1', redirectUri: 'https://x.dev/a?b', state: 's', challenge: 'c' }),
    )
    expect(url.origin + url.pathname).toBe('https://github.com/login/oauth/authorize')
    expect(url.searchParams.get('client_id')).toBe('id 1')
    expect(url.searchParams.get('redirect_uri')).toBe('https://x.dev/a?b')
    expect(url.searchParams.get('state')).toBe('s')
    expect(url.searchParams.get('code_challenge')).toBe('c')
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
  })
})

describe('takeOAuthReturn', () => {
  beforeEach(() => setLang('es'))
  afterEach(() => setLang('en'))

  const loc = (search: string) => ({ search, pathname: '/app/', hash: '#/otro' })

  it('no toca nada sin code, error ni setup_action', () => {
    const replace = vi.fn()
    const storage = fakeStorage(saved)
    expect(takeOAuthReturn(loc('?q=1'), storage, replace)).toBeNull()
    expect(replace).not.toHaveBeenCalled()
    expect(storage.has(OAUTH_KEY)).toBe(true)
  })

  it('devuelve el código si el state coincide y limpia la URL', () => {
    const replace = vi.fn()
    const storage = fakeStorage(saved)
    expect(takeOAuthReturn(loc('?code=c1&state=abc'), storage, replace)).toEqual({
      kind: 'code',
      code: 'c1',
      verifier: 'ver',
      redirectUri: 'https://x.dev/',
    })
    expect(storage.has(OAUTH_KEY)).toBe(false)
    expect(replace).toHaveBeenCalledWith('/app/#/doc/x')
  })

  it('error si el state no coincide', () => {
    const replace = vi.fn()
    expect(takeOAuthReturn(loc('?code=c1&state=otro'), fakeStorage(saved), replace)).toEqual({
      kind: 'error',
      message: 'La respuesta de GitHub no coincide con el inicio de sesión. Vuelve a intentarlo.',
    })
    expect(replace).toHaveBeenCalledWith('/app/#/doc/x')
  })

  it('code sin nada guardado → none y limpia la URL', () => {
    const replace = vi.fn()
    expect(takeOAuthReturn(loc('?code=c1&state=abc'), fakeStorage(), replace)).toEqual({ kind: 'none' })
    expect(replace).toHaveBeenCalledWith('/app/#/otro')
  })

  it('error sin nada guardado → none (no muestra error_description) y limpia la URL', () => {
    const replace = vi.fn()
    expect(
      takeOAuthReturn(loc('?error=access_denied&error_description=Texto+ajeno&state=abc'), fakeStorage(), replace),
    ).toEqual({ kind: 'none' })
    expect(replace).toHaveBeenCalledWith('/app/#/otro')
  })

  it('error con state distinto al guardado → error de no coincidencia, no error_description', () => {
    const replace = vi.fn()
    expect(
      takeOAuthReturn(loc('?error=access_denied&error_description=Texto+ajeno&state=otro'), fakeStorage(saved), replace),
    ).toEqual({
      kind: 'error',
      message: 'La respuesta de GitHub no coincide con el inicio de sesión. Vuelve a intentarlo.',
    })
  })

  it('setup_action sin nada guardado → installed', () => {
    const replace = vi.fn()
    expect(takeOAuthReturn(loc('?setup_action=install&installation_id=1'), fakeStorage(), replace)).toEqual({
      kind: 'installed',
    })
    expect(replace).toHaveBeenCalledWith('/app/#/otro')
  })

  it('setup_action aunque haya algo guardado → installed', () => {
    const replace = vi.fn()
    const storage = fakeStorage(saved)
    expect(takeOAuthReturn(loc('?setup_action=install&installation_id=1'), storage, replace)).toEqual({
      kind: 'installed',
    })
    expect(replace).toHaveBeenCalledWith('/app/#/doc/x')
    expect(storage.has(OAUTH_KEY)).toBe(false)
  })

  it('setup_action gana sobre code con state válido', () => {
    const replace = vi.fn()
    const storage = fakeStorage(saved)
    expect(takeOAuthReturn(loc('?setup_action=install&code=c1&state=abc'), storage, replace)).toEqual({
      kind: 'installed',
    })
    expect(storage.has(OAUTH_KEY)).toBe(false)
    expect(replace).toHaveBeenCalledWith('/app/#/doc/x')
  })

  it('devuelve error_description cuando GitHub informa de un error', () => {
    const replace = vi.fn()
    expect(
      takeOAuthReturn(
        loc('?error=access_denied&error_description=El+usuario+canceló&state=abc'),
        fakeStorage(saved),
        replace,
      ),
    ).toEqual({ kind: 'error', message: 'El usuario canceló' })
    expect(replace).toHaveBeenCalled()
  })
})
