import { tr } from '../i18n/index.ts'

/** IndexedDB `doc-atlas`: remembered folder handles (v1) plus the GitHub stores added in v2. */

export type StoreName = 'folders' | 'gh-session' | 'gh-repos' | 'gh-snapshots' | 'gh-blobs'

const VERSION = 2

/** Why opening the database failed while an older tab still holds it; read when needed, so it follows the language. */
export const blockedMessage = (): string => tr('source.dbBlocked')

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
    let blocked = false
    req.onsuccess = () => {
      const db = req.result
      // the other tab closed after we gave up: nobody will use this connection
      if (blocked) return db.close()
      // let a newer version (another tab) upgrade instead of being blocked by this connection
      db.onversionchange = () => db.close()
      ok(db)
    }
    req.onerror = () => fail(req.error)
    // an older tab still holds a connection and did not close it: fail instead of waiting forever
    req.onblocked = () => {
      blocked = true
      fail(new Error(blockedMessage()))
    }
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

/** Resolve when the transaction commits, reject when it fails or aborts. */
const done = (tx: IDBTransaction): Promise<void> =>
  new Promise((ok, fail) => {
    tx.oncomplete = () => ok()
    tx.onerror = () => fail(tx.error)
    tx.onabort = () => fail(tx.error)
  })

/**
 * Put `value` into `store` only if `guardKey` exists in `guardStore`, checked and written in one transaction,
 * so a write that races with clearing the guard never lands after it. Resolves to whether it was written.
 */
export async function idbPutIfPresent(guardStore: StoreName, guardKey: IDBValidKey, store: StoreName, value: unknown, key?: IDBValidKey): Promise<boolean> {
  const db = await openDb()
  try {
    const tx = db.transaction([guardStore, store], 'readwrite')
    let wrote = false
    const req = tx.objectStore(guardStore).count(guardKey)
    req.onsuccess = () => {
      if (req.result > 0) {
        tx.objectStore(store).put(value, key)
        wrote = true
      }
    }
    await done(tx)
    return wrote
  } finally {
    db.close()
  }
}

/** Clear several stores in one transaction: either all are emptied or none is. */
export async function idbClearMany(stores: StoreName[]): Promise<void> {
  const db = await openDb()
  try {
    const tx = db.transaction(stores, 'readwrite')
    for (const name of stores) tx.objectStore(name).clear()
    await done(tx)
  } finally {
    db.close()
  }
}
