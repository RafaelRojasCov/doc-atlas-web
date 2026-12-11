import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setLang } from '../../i18n/index.ts'
import type { GhApi } from './api'
import { GhHttpError } from './api'
import type { RepoCache, Snapshot } from './cache'
import { loadRepoDocs } from './repoSource'
import { NotSignedInError, SessionExpiredError, TransientAuthError } from './session'
import type { TreeEntry } from './tree'

function memCache(): RepoCache & { blobs: Map<string, string>; snaps: Map<string, Snapshot> } {
  const blobs = new Map<string, string>()
  const snaps = new Map<string, Snapshot>()
  return {
    blobs,
    snaps,
    getSnapshot: async (n) => snaps.get(n),
    putSnapshot: async (s) => void snaps.set(s.fullName, s),
    deleteSnapshot: async (n) => void snaps.delete(n),
    allSnapshots: async () => [...snaps.values()],
    getBlob: async (sha) => blobs.get(sha),
    putBlob: async (sha, t) => void blobs.set(sha, t),
    deleteBlobs: async (shas) => {
      for (const k of shas) blobs.delete(k)
    },
  }
}

interface Fake {
  api: GhApi
  calls: { head: number; tree: number; blob: number }
  commit: string
  files: Record<string, { sha: string; text: string }>
  truncated: boolean
  fail?: unknown
}

function fake(files: Fake['files']): Fake {
  const f: Fake = {
    calls: { head: 0, tree: 0, blob: 0 },
    commit: 'c1',
    files,
    truncated: false,
    api: {
      proposeFile: async () => ({ url: '', number: 0, branch: '' }),
      getUser: async () => ({ login: 'x', avatarUrl: '' }),
      listRepos: async () => [],
      countInstallations: async () => 1,
      detectDocs: async () => 'docs',
      headTree: async () => {
        f.calls.head++
        if (f.fail) throw f.fail
        return { commitSha: f.commit, treeSha: 't-' + f.commit }
      },
      tree: async () => {
        f.calls.tree++
        const entries: TreeEntry[] = Object.entries(f.files).map(([path, v]) => ({ path: 'docs/' + path, type: 'blob', sha: v.sha }))
        return { entries, truncated: f.truncated }
      },
      blob: async (_n, sha) => {
        f.calls.blob++
        const v = Object.values(f.files).find((x) => x.sha === sha)
        if (!v) throw new GhHttpError(404)
        return v.text
      },
    },
  }
  return f
}

const repo = { fullName: 'o/r', defaultBranch: 'main' }
const repoB = { fullName: 'o/b', defaultBranch: 'main' }
const two = () => ({ 'a.md': { sha: 's1', text: '# A' }, 'sub/b.md': { sha: 's2', text: '# B' } })
const sorted = (r: { files: { path: string }[] }) => r.files.map((x) => x.path).sort()

describe('loadRepoDocs', () => {
  beforeEach(() => setLang('es'))
  afterEach(() => setLang('en'))

  it('primera carga descarga cada blob y guarda la instantánea', async () => {
    const f = fake(two())
    const cache = memCache()
    const r = await loadRepoDocs(repo, { api: f.api, cache, now: () => 5 })
    expect(sorted(r)).toEqual(['a.md', 'sub/b.md'])
    expect(r.files.find((x) => x.path === 'a.md')?.text).toBe('# A')
    expect(f.calls.blob).toBe(2)
    expect(cache.snaps.get('o/r')).toMatchObject({ commitSha: 'c1', savedAt: 5, truncated: false })
    expect(r.notice).toBeUndefined()
  })

  it('mismo commit → cero llamadas a tree y blob', async () => {
    const f = fake(two())
    const cache = memCache()
    await loadRepoDocs(repo, { api: f.api, cache })
    f.calls = { head: 0, tree: 0, blob: 0 }
    const r = await loadRepoDocs(repo, { api: f.api, cache })
    expect(sorted(r)).toEqual(['a.md', 'sub/b.md'])
    expect(f.calls).toEqual({ head: 1, tree: 0, blob: 0 })
  })

  it('commit nuevo con un archivo cambiado → solo descarga ese blob', async () => {
    const f = fake(two())
    const cache = memCache()
    await loadRepoDocs(repo, { api: f.api, cache })
    f.calls = { head: 0, tree: 0, blob: 0 }
    f.commit = 'c2'
    f.files = { 'a.md': { sha: 's1', text: '# A' }, 'c.md': { sha: 's3', text: '# C' } }
    const r = await loadRepoDocs(repo, { api: f.api, cache })
    expect(f.calls.blob).toBe(1)
    expect(sorted(r)).toEqual(['a.md', 'c.md'])
  })

  it('purga los blobs que ya no referencia ninguna instantánea', async () => {
    const f = fake(two())
    const cache = memCache()
    await loadRepoDocs(repo, { api: f.api, cache })
    f.commit = 'c2'
    f.files = { 'a.md': { sha: 's1', text: '# A' } }
    await loadRepoDocs(repo, { api: f.api, cache })
    expect([...cache.blobs.keys()]).toEqual(['s1'])
  })

  it('headTree lanza TypeError con instantánea → files de la caché y notice sin conexión', async () => {
    const f = fake(two())
    const cache = memCache()
    await loadRepoDocs(repo, { api: f.api, cache, now: () => 1000 })
    f.fail = new TypeError('Failed to fetch')
    const r = await loadRepoDocs(repo, { api: f.api, cache })
    expect(sorted(r)).toEqual(['a.md', 'sub/b.md'])
    expect(r.notice).toMatch(/^Copia sin conexión del /)
  })

  it('headTree lanza SessionExpiredError con instantánea → igual', async () => {
    const f = fake(two())
    const cache = memCache()
    await loadRepoDocs(repo, { api: f.api, cache })
    f.fail = new SessionExpiredError()
    const r = await loadRepoDocs(repo, { api: f.api, cache })
    expect(sorted(r)).toEqual(['a.md', 'sub/b.md'])
    expect(r.notice).toMatch(/^Copia sin conexión del /)
  })

  it('instantánea incompleta (falta un blob) se trata como si no hubiera', async () => {
    const f = fake(two())
    const cache = memCache()
    await loadRepoDocs(repo, { api: f.api, cache })
    cache.blobs.delete('s2')
    f.fail = new TypeError('Failed to fetch')
    await expect(loadRepoDocs(repo, { api: f.api, cache })).rejects.toThrow('No hay conexión con GitHub y este repo no tiene copia descargada.')
  })

  it('sin instantánea y TypeError → Error de sin conexión', async () => {
    const f = fake(two())
    f.fail = new TypeError('Failed to fetch')
    await expect(loadRepoDocs(repo, { api: f.api, cache: memCache() })).rejects.toThrow(
      'No hay conexión con GitHub y este repo no tiene copia descargada.',
    )
  })

  it('sin instantánea y sin sesión → pide entrar con GitHub', async () => {
    const f = fake(two())
    f.fail = new NotSignedInError()
    await expect(loadRepoDocs(repo, { api: f.api, cache: memCache() })).rejects.toThrow('Entra con GitHub para abrir este repo.')
  })

  it('copia sin conexión de un árbol truncado → ambos avisos', async () => {
    const f = fake(two())
    f.truncated = true
    const cache = memCache()
    await loadRepoDocs(repo, { api: f.api, cache })
    f.fail = new TypeError('Failed to fetch')
    const r = await loadRepoDocs(repo, { api: f.api, cache })
    expect(r.notice).toMatch(/^Copia sin conexión del .* · GitHub devolvió el árbol incompleto/)
  })

  it('un TypeError ajeno a la API (caché) se propaga sin aviso sin conexión', async () => {
    const f = fake(two())
    const cache = memCache()
    await loadRepoDocs(repo, { api: f.api, cache })
    f.commit = 'c2'
    cache.putSnapshot = async () => {
      throw new TypeError('boom')
    }
    await expect(loadRepoDocs(repo, { api: f.api, cache })).rejects.toThrow('boom')
  })

  it('truncated → notice del árbol incompleto', async () => {
    const f = fake(two())
    f.truncated = true
    const r = await loadRepoDocs(repo, { api: f.api, cache: memCache() })
    expect(r.notice).toBe('GitHub devolvió el árbol incompleto; puede faltar algún documento.')
  })

  it('GhHttpError 404 → se propaga', async () => {
    const f = fake(two())
    f.fail = new GhHttpError(404)
    await expect(loadRepoDocs(repo, { api: f.api, cache: memCache() })).rejects.toBeInstanceOf(GhHttpError)
  })

  it('GhHttpError 503 con instantánea → copia sin conexión', async () => {
    const f = fake(two())
    const cache = memCache()
    await loadRepoDocs(repo, { api: f.api, cache })
    f.fail = new GhHttpError(503)
    const r = await loadRepoDocs(repo, { api: f.api, cache })
    expect(sorted(r)).toEqual(['a.md', 'sub/b.md'])
    expect(r.notice).toMatch(/^Copia sin conexión del /)
  })

  it('GhHttpError 429 o TransientAuthError con instantánea → copia sin conexión', async () => {
    for (const fail of [new GhHttpError(429), new TransientAuthError('El servicio de acceso respondió 502')]) {
      const f = fake(two())
      const cache = memCache()
      await loadRepoDocs(repo, { api: f.api, cache })
      f.fail = fail
      expect((await loadRepoDocs(repo, { api: f.api, cache })).notice).toMatch(/^Copia sin conexión del /)
    }
  })

  it('fallo transitorio sin instantánea → mensaje de sin conexión', async () => {
    for (const fail of [new GhHttpError(503), new TransientAuthError('El servicio de acceso respondió 502')]) {
      const f = fake(two())
      f.fail = fail
      await expect(loadRepoDocs(repo, { api: f.api, cache: memCache() })).rejects.toThrow(
        'No hay conexión con GitHub y este repo no tiene copia descargada.',
      )
    }
  })

  it('GhHttpError 404 con instantánea → se propaga, sin copia', async () => {
    const f = fake(two())
    const cache = memCache()
    await loadRepoDocs(repo, { api: f.api, cache })
    f.fail = new GhHttpError(404)
    await expect(loadRepoDocs(repo, { api: f.api, cache })).rejects.toBeInstanceOf(GhHttpError)
  })

  it('la purga solo toca blobs de la instantánea anterior de este repo', async () => {
    const f = fake(two())
    const cache = memCache()
    // blobs que otra carga en curso (otro repo) está descargando: aún sin instantánea que los referencie
    cache.blobs.set('other-1', 'x')
    cache.blobs.set('other-2', 'y')
    await loadRepoDocs(repoB, { api: f.api, cache })
    f.commit = 'c2'
    f.files = { 'a.md': { sha: 's1', text: '# A' } }
    await loadRepoDocs(repoB, { api: f.api, cache })
    expect([...cache.blobs.keys()].sort()).toEqual(['other-1', 'other-2', 's1'])
  })

  it('la purga conserva los blobs que otra instantánea sigue usando', async () => {
    const f = fake(two())
    const cache = memCache()
    await loadRepoDocs(repo, { api: f.api, cache })
    await loadRepoDocs(repoB, { api: f.api, cache })
    f.commit = 'c2'
    f.files = { 'a.md': { sha: 's1', text: '# A' } }
    await loadRepoDocs(repoB, { api: f.api, cache })
    expect([...cache.blobs.keys()].sort()).toEqual(['s1', 's2'])
  })
})
