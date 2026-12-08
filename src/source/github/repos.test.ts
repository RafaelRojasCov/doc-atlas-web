import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { idbGet, idbPut } from '../db'
import { idbCache } from './cache'
import { forgetRepo, mergeStoredRepos, rememberRepo, updateDetection, type StoredRepo } from './repos'

describe('forgetRepo', () => {
  it('borra la instantánea y los blobs exclusivos, conserva los compartidos', async () => {
    const gh = { private: true, defaultBranch: 'main', pushedAt: '', description: null }
    await idbPut('gh-session', { a: 1 }, 'current') // the cache writes only while signed in
    await rememberRepo({ fullName: 'o/a', ...gh })
    const snap = (fullName: string, shas: string[]) => ({
      fullName, commitSha: 'c', savedAt: 1, truncated: false, files: shas.map((sha) => ({ path: sha + '.md', sha })),
    })
    await idbCache.putSnapshot(snap('o/a', ['shared', 'only-a']))
    await idbCache.putSnapshot(snap('o/b', ['shared', 'only-b']))
    for (const s of ['shared', 'only-a', 'only-b', 'in-flight']) await idbCache.putBlob(s, s)

    await forgetRepo('o/a')

    expect(await idbCache.getSnapshot('o/a')).toBeUndefined()
    expect(await idbCache.getBlob('only-a')).toBeUndefined()
    expect(await idbCache.getBlob('shared')).toBe('shared')
    expect(await idbCache.getBlob('only-b')).toBe('only-b')
    expect(await idbCache.getBlob('in-flight')).toBe('in-flight') // not o/a's: another load may own it
    expect((await idbGet<StoredRepo>('gh-repos', 'o/a'))?.remembered).toBe(false)
  })
})

describe('escrituras en segundo plano del selector', () => {
  const gh = (fullName: string, pushedAt = '2026-02-01T00:00:00Z') => ({ fullName, private: false, defaultBranch: 'main', pushedAt, description: null })

  it('updateDetection solo cambia detection y conserva remembered', async () => {
    await rememberRepo(gh('o/det'))
    await updateDetection('o/det', { kind: 'docs', pushedAt: '2026-02-01T00:00:00Z' })
    expect(await idbGet<StoredRepo>('gh-repos', 'o/det')).toEqual({ ...gh('o/det'), remembered: true, detection: { kind: 'docs', pushedAt: '2026-02-01T00:00:00Z' } })
  })

  it('updateDetection no crea la fila si no existe', async () => {
    await updateDetection('o/no-existe', { kind: 'none', pushedAt: '' })
    expect(await idbGet<StoredRepo>('gh-repos', 'o/no-existe')).toBeUndefined()
  })

  it('fusionar el listado después de rememberRepo conserva remembered y detection', async () => {
    await rememberRepo(gh('o/rec', '2026-01-01T00:00:00Z'))
    await updateDetection('o/rec', { kind: 'discovery', pushedAt: '2026-01-01T00:00:00Z' })
    const merged = await mergeStoredRepos([{ ...gh('o/rec'), description: 'nueva' }, gh('o/nuevo')])
    const expected = [
      { ...gh('o/rec'), description: 'nueva', remembered: true, detection: { kind: 'discovery', pushedAt: '2026-01-01T00:00:00Z' } },
      { ...gh('o/nuevo'), remembered: false },
    ]
    expect(merged).toEqual(expected)
    expect(await idbGet<StoredRepo>('gh-repos', 'o/rec')).toEqual(expected[0])
    expect(await idbGet<StoredRepo>('gh-repos', 'o/nuevo')).toEqual(expected[1])
  })
})
