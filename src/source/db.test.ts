import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setLang } from '../i18n/index.ts'
import { blockedMessage, idbClear, idbClearMany, idbDelete, idbGet, idbGetAll, idbGetAllKeys, idbPut, idbPutIfPresent, openDb } from './db.ts'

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

describe('idbPutIfPresent', () => {
  it('escribe solo si la clave guardia existe', async () => {
    expect(await idbPutIfPresent('gh-session', 'current', 'gh-blobs', 'texto', 'sha1')).toBe(false)
    expect(await idbGet('gh-blobs', 'sha1')).toBeUndefined()
    await idbPut('gh-session', { a: 1 }, 'current')
    expect(await idbPutIfPresent('gh-session', 'current', 'gh-blobs', 'texto', 'sha1')).toBe(true)
    expect(await idbGet('gh-blobs', 'sha1')).toBe('texto')
    await idbClearMany(['gh-session', 'gh-blobs'])
  })
})

describe('idbClearMany', () => {
  it('vacía varios almacenes y deja el resto', async () => {
    await idbPut('gh-repos', { fullName: 'o/a' })
    await idbPut('gh-blobs', 'x', 'k')
    await idbPut('folders', { name: 'f' })
    await idbClearMany(['gh-repos', 'gh-blobs'])
    expect(await idbGetAllKeys('gh-repos')).toEqual([])
    expect(await idbGetAllKeys('gh-blobs')).toEqual([])
    expect(await idbGetAllKeys('folders')).toContain('f')
  })
})

describe('cambios de versión con otras pestañas', () => {
  beforeEach(() => setLang('es'))
  afterEach(() => setLang('en'))

  const openRaw = (version: number, upgrade?: (db: IDBDatabase) => void) =>
    new Promise<IDBDatabase>((ok, fail) => {
      const req = indexedDB.open('doc-atlas', version)
      req.onupgradeneeded = () => upgrade?.(req.result)
      req.onsuccess = () => ok(req.result)
      req.onerror = () => fail(req.error)
      req.onblocked = () => fail(new Error('blocked'))
    })
  const deleteDb = () =>
    new Promise<void>((ok, fail) => {
      const req = indexedDB.deleteDatabase('doc-atlas')
      req.onsuccess = () => ok()
      req.onerror = () => fail(req.error)
    })

  it('una conexión abierta se cierra cuando otra pestaña actualiza la versión', async () => {
    const db = await openDb()
    const newer = await openRaw(3) // would be blocked if `db` ignored versionchange
    expect(newer.version).toBe(3)
    newer.close()
    db.close()
    await deleteDb()
  })

  it('una pestaña vieja que no suelta la conexión → error con instrucciones, sin colgarse', async () => {
    await deleteDb()
    const old = await openRaw(1, (db) => db.createObjectStore('folders', { keyPath: 'name' }))
    await expect(openDb()).rejects.toThrow(blockedMessage())
    expect(blockedMessage()).toBe('Cierra las otras pestañas de Doc Atlas y recarga esta para terminar de actualizar.')
    old.close()
  })
})
