import { tr } from '../i18n/index.ts'
import type { ProjectRef } from './index.ts'

/**
 * Per-project app data (canvas layouts, edited .drawio files), kept in the browser's localStorage.
 * Never written into the opened folder: the app only reads it.
 */
const key = (p: ProjectRef, file: string) => `doc-atlas:ws:${p.name}:${file}`

export async function readWorkspace(p: ProjectRef, file: string): Promise<string | null> {
  return localStorage.getItem(key(p, file))
}

export async function writeWorkspace(p: ProjectRef, file: string, contents: string): Promise<string> {
  localStorage.setItem(key(p, file), contents)
  return tr('source.browserStorage')
}

/** Save an export as a browser download. */
export async function saveAs(filename: string, contents: string, mime = 'application/xml'): Promise<string | null> {
  const url = URL.createObjectURL(new Blob([contents], { type: mime }))
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return filename
}

/** Remove local work of every GitHub project (names contain `/`; local folders and the demo cannot). */
export function wipeGithubLocalData(storage: Storage = localStorage): void {
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i))
  for (const k of keys) {
    if (k === null) continue
    let name: string | null = null
    if (k.startsWith('doc-atlas:ws:')) name = k.slice('doc-atlas:ws:'.length).split(':')[0]
    else if (k.startsWith('doc-atlas:visited:')) name = k.slice('doc-atlas:visited:'.length)
    else if (k.startsWith('doc-atlas:tour:')) name = k.slice('doc-atlas:tour:'.length)
    else if (k === 'doc-atlas:last') name = storage.getItem(k)
    if (name?.includes('/')) storage.removeItem(k)
  }
}
