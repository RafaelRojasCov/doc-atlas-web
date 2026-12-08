import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { idbGetAllKeys, idbPut } from '../db'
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
})
