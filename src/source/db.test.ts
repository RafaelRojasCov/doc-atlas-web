import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { idbClear, idbDelete, idbGet, idbGetAll, idbPut, openDb } from './db.ts'

describe('openDb', () => {
  it('migra de v1 a v2 conservando folders', async () => {
    await new Promise<void>((ok, fail) => {
      const req = indexedDB.open('doc-atlas', 1)
      req.onupgradeneeded = () => {
        const folders = req.result.createObjectStore('folders', { keyPath: 'name' })
        folders.put({ name: 'mi-proyecto', root: 'mi-proyecto/docs' })
      }
      req.onsuccess = () => {
        req.result.close()
        ok()
      }
      req.onerror = () => fail(req.error)
    })

    const db = await openDb()
    expect(db.version).toBe(2)
    expect([...db.objectStoreNames].sort()).toEqual(['folders', 'gh-blobs', 'gh-repos', 'gh-session', 'gh-snapshots'])
    db.close()
    expect(await idbGet('folders', 'mi-proyecto')).toEqual({ name: 'mi-proyecto', root: 'mi-proyecto/docs' })
  })
})

describe('helpers', () => {
  it('put/get/delete/clear sobre gh-blobs', async () => {
    await idbPut('gh-blobs', '# hola', 'abc')
    expect(await idbGet('gh-blobs', 'abc')).toBe('# hola')
    expect(await idbGetAll('gh-blobs')).toEqual(['# hola'])
    await idbDelete('gh-blobs', 'abc')
    expect(await idbGet('gh-blobs', 'abc')).toBeUndefined()
    await idbPut('gh-blobs', 'x', 'k')
    await idbClear('gh-blobs')
    expect(await idbGetAll('gh-blobs')).toEqual([])
  })
})
