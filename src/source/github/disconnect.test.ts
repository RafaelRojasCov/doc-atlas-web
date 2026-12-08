import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { idbGet, idbGetAllKeys, idbPut } from '../db'
import { idbCache } from './cache'
import { SESSION_EVENT } from './session'
import { wipeGithubLocalData } from '../workspace'
import { disconnectGithub } from './disconnect'

function memoryStorage(initial: Record<string, string>): Storage {
  const m = new Map(Object.entries(initial))
  return {
    get length() { return m.size },
    key: (i) => Array.from(m.keys())[i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
  }
}
const keysOf = (s: Storage) => Array.from({ length: s.length }, (_, i) => s.key(i)).sort()

afterEach(() => vi.unstubAllGlobals())

describe('wipeGithubLocalData', () => {
  it('borra el trabajo local de proyectos de GitHub', () => {
    const s = memoryStorage({
      'doc-atlas:ws:rafa/app:canvas-x.json': '1',
      'doc-atlas:ws:rafa/app2:y': '1',
      'doc-atlas:visited:rafa/app': '1',
      'doc-atlas:tour:rafa/app': '1',
      'doc-atlas:last': 'rafa/app',
    })
    wipeGithubLocalData(s)
    expect(keysOf(s)).toEqual([])
  })

  it('conserva carpetas locales, demo y ajustes', () => {
    const all = {
      'doc-atlas:ws:mi-carpeta:canvas.json': '1',
      'doc-atlas:visited:demo': '1',
      'doc-atlas:tour:mi-carpeta': '1',
      'doc-atlas:theme': 'dark',
      'doc-atlas:skip-folder-notice': '1',
      'doc-atlas:last': 'mi-carpeta',
    }
    const s = memoryStorage(all)
    wipeGithubLocalData(s)
    expect(keysOf(s)).toEqual(Object.keys(all).sort())
  })
})

describe('disconnectGithub', () => {
  it('vacía los almacenes de GitHub y conserva folders', async () => {
    vi.stubGlobal('localStorage', memoryStorage({ 'doc-atlas:last': 'rafa/app' }))
    await idbPut('gh-session', { a: 1 }, 'current')
    await idbPut('gh-repos', { fullName: 'o/a' })
    await idbPut('gh-snapshots', { fullName: 'o/a' })
    await idbPut('gh-blobs', 'x', 'sha')
    await idbPut('folders', { name: 'f' })

    await disconnectGithub()

    for (const st of ['gh-session', 'gh-repos', 'gh-snapshots', 'gh-blobs'] as const) {
      expect(await idbGetAllKeys(st)).toEqual([])
    }
    expect(await idbGetAllKeys('folders')).toEqual(['f'])
    expect(localStorage.getItem('doc-atlas:last')).toBeNull()
  })

  it('vacía los cuatro almacenes en una sola transacción y avisa del cambio de sesión', async () => {
    vi.stubGlobal('localStorage', memoryStorage({}))
    await idbPut('gh-session', { a: 1 }, 'current')
    await idbPut('gh-blobs', 'x', 'sha')
    const target = new EventTarget()
    vi.stubGlobal('window', target)
    const spy = vi.spyOn(IDBDatabase.prototype, 'transaction')
    const events = vi.fn()
    target.addEventListener(SESSION_EVENT, events)
    try {
      await disconnectGithub()
      const writes = spy.mock.calls.filter(([, mode]) => mode === 'readwrite')
      expect(writes).toHaveLength(1)
      expect([...writes[0][0]].sort()).toEqual(['gh-blobs', 'gh-repos', 'gh-session', 'gh-snapshots'])
      expect(events).toHaveBeenCalledTimes(1)
    } finally {
      spy.mockRestore()
    }
  })

  it('un blob o una instantánea que llegan después de desconectar no se guardan', async () => {
    vi.stubGlobal('localStorage', memoryStorage({}))
    await idbPut('gh-session', { a: 1 }, 'current')
    await idbCache.putBlob('antes', 'privado')
    expect(await idbCache.getBlob('antes')).toBe('privado')

    await disconnectGithub()
    // descargas que seguían en vuelo terminan ahora
    await idbCache.putBlob('tarde', 'privado')
    await idbCache.putSnapshot({ fullName: 'o/a', commitSha: 'c', files: [], savedAt: 1, truncated: false })

    expect(await idbGetAllKeys('gh-blobs')).toEqual([])
    expect(await idbGet('gh-snapshots', 'o/a')).toBeUndefined()
  })
})
