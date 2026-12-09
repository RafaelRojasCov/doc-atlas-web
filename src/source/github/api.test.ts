import { describe, expect, it } from 'vitest'
import { createApi, GhHttpError, type GhRepo } from './api'
import type { AuthDeps, Session } from './session'
import { docsEntries } from './tree'

const NOW = 1_000_000

function memAuth(session: Session, refreshed = 'new-token'): AuthDeps {
  let cur = session
  return {
    load: async () => cur,
    save: async (s) => {
      cur = s
    },
    clear: async () => {},
    refresh: async () => ({
      access_token: refreshed,
      expires_in: 28800,
      refresh_token: 'r2',
      refresh_token_expires_in: 15552000,
    }),
    withLock: (fn) => fn(),
    now: () => NOW,
  }
}

const session = (accessToken: string): Session => ({
  accessToken,
  accessExpiresAt: NOW + 3_600_000,
  refreshToken: 'r1',
  refreshExpiresAt: NOW + 10_000_000,
  user: { login: 'u', avatarUrl: 'a' },
})

interface Call {
  url: string
  headers: Record<string, string>
}

function fakeFetch(routes: Record<string, (call: Call) => Response>) {
  const calls: Call[] = []
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input).replace('https://api.github.com', '')
    const call = { url, headers: { ...(init?.headers as Record<string, string>) } }
    calls.push(call)
    const route = routes[url]
    if (!route) throw new Error(`ruta no prevista: ${url}`)
    return route(call)
  }) as typeof fetch
  return { fn, calls }
}

const ok = (body: unknown) => () => new Response(JSON.stringify(body), { status: 200 })
const status = (code: number) => () => new Response('{}', { status: code })
const raw = (o: Partial<{ full_name: string }> = {}) => ({
  full_name: 'o/r',
  private: false,
  default_branch: 'main',
  pushed_at: '2026-01-01T00:00:00Z',
  description: null,
  ...o,
})
const repo: GhRepo = { fullName: 'o/r', private: false, defaultBranch: 'main', pushedAt: '', description: null }

describe('docsEntries', () => {
  it('solo deja los .md bajo docs/ sin segmentos ocultos', () => {
    const entries = [
      { path: 'docs/product/PRD.md', type: 'blob', sha: 's1' },
      { path: 'docs/.github/x.md', type: 'blob', sha: 's2' },
      { path: 'docs/a/node_modules/b.md', type: 'blob', sha: 's3' },
      { path: 'docs/img.png', type: 'blob', sha: 's4' },
      { path: 'README.md', type: 'blob', sha: 's5' },
      { path: 'docs/adr', type: 'tree', sha: 's6' },
    ]
    expect(docsEntries(entries)).toEqual([{ path: 'product/PRD.md', sha: 's1' }])
  })
})

describe('createApi', () => {
  it('listRepos junta dos instalaciones y pagina', async () => {
    const page = (n: number, offset: number) =>
      ok({
        total_count: 150,
        repositories: Array.from({ length: n }, (_, i) => raw({ full_name: `o/r${offset + i}` })),
      })
    const { fn } = fakeFetch({
      '/user/installations': ok({ installations: [{ id: 1 }, { id: 2 }] }),
      '/user/installations/1/repositories?per_page=100&page=1': page(100, 0),
      '/user/installations/1/repositories?per_page=100&page=2': page(50, 100),
      '/user/installations/2/repositories?per_page=100&page=1': ok({
        total_count: 1,
        repositories: [raw({ full_name: 'x/y' })],
      }),
    })
    const repos = await createApi({ auth: memAuth(session('t')), fetch: fn }).listRepos()
    expect(repos).toHaveLength(151)
    expect(repos[0]).toEqual({
      fullName: 'o/r0',
      private: false,
      defaultBranch: 'main',
      pushedAt: '2026-01-01T00:00:00Z',
      description: null,
    })
    expect(repos[150].fullName).toBe('x/y')
  })

  it('countInstallations lee total_count de las instalaciones del usuario', async () => {
    const api = (body: unknown) =>
      createApi({ auth: memAuth(session('t')), fetch: fakeFetch({ '/user/installations?per_page=1': ok(body) }).fn })
    expect(await api({ total_count: 0, installations: [] }).countInstallations()).toBe(0)
    expect(await api({ total_count: 2, installations: [{ id: 1 }] }).countInstallations()).toBe(2)
  })

  it('detectDocs distingue none, docs y discovery', async () => {
    const api = (routes: Record<string, (c: Call) => Response>) =>
      createApi({ auth: memAuth(session('t')), fetch: fakeFetch(routes).fn })
    expect(await api({ '/repos/o/r/contents/docs?ref=main': status(404) }).detectDocs(repo)).toBe('none')
    expect(
      await api({ '/repos/o/r/contents/docs?ref=main': ok([{ name: 'a.md', type: 'file' }]) }).detectDocs(repo),
    ).toBe('docs')
    expect(
      await api({
        '/repos/o/r/contents/docs?ref=main': ok([{ name: 'product', type: 'dir' }]),
        '/repos/o/r/contents/docs/product?ref=main': ok([{ name: 'DECISION_REGISTER.md', type: 'file' }]),
      }).detectDocs(repo),
    ).toBe('discovery')
  })

  it('401 una vez: renueva y repite con el token nuevo', async () => {
    let n = 0
    const { fn, calls } = fakeFetch({
      '/user': () => (n++ === 0 ? new Response('{}', { status: 401 }) : new Response('{"login":"u","avatar_url":"a"}')),
    })
    const user = await createApi({ auth: memAuth(session('old')), fetch: fn }).getUser()
    expect(user).toEqual({ login: 'u', avatarUrl: 'a' })
    expect(calls.map((c) => c.headers.Authorization)).toEqual(['Bearer old', 'Bearer new-token'])
    expect(calls[0].headers['X-GitHub-Api-Version']).toBe('2022-11-28')
  })

  it('getUser con token explícito no usa la sesión', async () => {
    const { fn, calls } = fakeFetch({ '/user': ok({ login: 'u', avatar_url: 'a' }) })
    const auth = { ...memAuth(session('x')), load: async () => undefined }
    await createApi({ auth, fetch: fn }).getUser('given')
    expect(calls[0].headers.Authorization).toBe('Bearer given')
  })

  it('500 lanza GhHttpError con status 500', async () => {
    const { fn } = fakeFetch({ '/user': status(500) })
    const err = await createApi({ auth: memAuth(session('t')), fetch: fn }).getUser().catch((e) => e)
    expect(err).toBeInstanceOf(GhHttpError)
    expect(err.status).toBe(500)
  })

  it('blob envía Accept raw y devuelve el texto', async () => {
    const { fn, calls } = fakeFetch({
      '/repos/o/r/git/blobs/abc': () => new Response('# hola'),
    })
    const text = await createApi({ auth: memAuth(session('t')), fetch: fn }).blob('o/r', 'abc')
    expect(text).toBe('# hola')
    expect(calls[0].headers.Accept).toBe('application/vnd.github.raw+json')
  })
})
