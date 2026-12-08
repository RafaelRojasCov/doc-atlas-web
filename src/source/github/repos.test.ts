import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { idbGet } from '../db'
import { idbCache } from './cache'
import { forgetRepo, rememberRepo, type StoredRepo } from './repos'

describe('forgetRepo', () => {
  it('borra la instantánea y los blobs exclusivos, conserva los compartidos', async () => {
    const gh = { private: true, defaultBranch: 'main', pushedAt: '', description: null }
    await rememberRepo({ fullName: 'o/a', ...gh })
    const snap = (fullName: string, shas: string[]) => ({
      fullName, commitSha: 'c', savedAt: 1, truncated: false, files: shas.map((sha) => ({ path: sha + '.md', sha })),
    })
    await idbCache.putSnapshot(snap('o/a', ['shared', 'only-a']))
    await idbCache.putSnapshot(snap('o/b', ['shared', 'only-b']))
    for (const s of ['shared', 'only-a', 'only-b']) await idbCache.putBlob(s, s)

    await forgetRepo('o/a')

    expect(await idbCache.getSnapshot('o/a')).toBeUndefined()
    expect(await idbCache.getBlob('only-a')).toBeUndefined()
    expect(await idbCache.getBlob('shared')).toBe('shared')
    expect(await idbCache.getBlob('only-b')).toBe('only-b')
    expect((await idbGet<StoredRepo>('gh-repos', 'o/a'))?.remembered).toBe(false)
  })
})
