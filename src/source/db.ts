/** IndexedDB `doc-atlas`: remembered folder handles (v1) plus the GitHub stores added in v2. */

export type StoreName = 'folders' | 'gh-session' | 'gh-repos' | 'gh-snapshots' | 'gh-blobs'

const VERSION = 2

export function openDb(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const req = indexedDB.open('doc-atlas', VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      const make = (name: StoreName, options?: IDBObjectStoreParameters) => {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, options)
      }
      make('folders', { keyPath: 'name' })
      make('gh-repos', { keyPath: 'fullName' })
      make('gh-snapshots', { keyPath: 'fullName' })
      make('gh-session')
      make('gh-blobs')
    }
    req.onsuccess = () => ok(req.result)
    req.onerror = () => fail(req.error)
  })
}

async function run<T>(name: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb()
  return new Promise<T>((ok, fail) => {
    const req = fn(db.transaction(name, mode).objectStore(name))
    req.onsuccess = () => ok(req.result)
    req.onerror = () => fail(req.error)
  }).finally(() => db.close())
}

export const idbGet = <T>(store: StoreName, key: IDBValidKey): Promise<T | undefined> => run<T | undefined>(store, 'readonly', (s) => s.get(key))
export const idbGetAll = <T>(store: StoreName): Promise<T[]> => run<T[]>(store, 'readonly', (s) => s.getAll())
export const idbGetAllKeys = (store: StoreName): Promise<IDBValidKey[]> => run<IDBValidKey[]>(store, 'readonly', (s) => s.getAllKeys())
export const idbPut = async (store: StoreName, value: unknown, key?: IDBValidKey): Promise<void> => {
  await run(store, 'readwrite', (s) => s.put(value, key))
}
export const idbDelete = async (store: StoreName, key: IDBValidKey): Promise<void> => {
  await run(store, 'readwrite', (s) => s.delete(key))
}
export const idbClear = async (store: StoreName): Promise<void> => {
  await run(store, 'readwrite', (s) => s.clear())
}

/**
 * Read-modify-write records of a keyPath store in one transaction, so no other write can land between the
 * read and the write. `fn` returns the new record, or undefined to leave it alone. Resolves to what was written.
 */
export async function idbUpdateEach<T>(store: StoreName, keys: IDBValidKey[], fn: (prev: T | undefined, key: IDBValidKey) => T | undefined): Promise<(T | undefined)[]> {
  const db = await openDb()
  return new Promise<(T | undefined)[]>((ok, fail) => {
    const tx = db.transaction(store, 'readwrite')
    const s = tx.objectStore(store)
    const out: (T | undefined)[] = keys.map(() => undefined)
    keys.forEach((key, i) => {
      const req = s.get(key)
      req.onsuccess = () => {
        const next = fn(req.result as T | undefined, key)
        if (next !== undefined) {
          out[i] = next
          s.put(next)
        }
      }
    })
    tx.oncomplete = () => ok(out)
    tx.onerror = () => fail(tx.error)
    tx.onabort = () => fail(tx.error)
  }).finally(() => db.close())
}
