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
  return 'el almacenamiento del navegador'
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
