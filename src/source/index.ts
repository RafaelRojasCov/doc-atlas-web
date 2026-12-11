import { isDrawingPath } from '../core/drawio.ts'
import type { DocFile } from '../core/types.ts'
import { getLang, tr } from '../i18n/index.ts'
import { idbDelete, idbGet, idbGetAll, idbPut } from './db.ts'
import { githubEnabled } from './github/config.ts'
import { forgetRepo, getStoredRepos } from './github/repos.ts'
import { loadRepoDocs, type LoadResult } from './github/repoSource.ts'

export type { LoadResult }

/**
 * Where a project's Markdown comes from. Everything runs in the browser: nothing is uploaded anywhere.
 * - demo:   the fictional sample bundled with the app (demo/docs in Spanish, demo/docs-en in English;
 *           it follows the UI language)
 * - handle: a folder opened with the File System Access API; remembered in IndexedDB and re-read on «Recargar»
 * - files:  a folder picked with <input webkitdirectory> (browsers without that API); lives until the tab closes
 * - github: a repo's docs/ read through the GitHub API, cached per blob sha for offline use
 */
export interface ProjectRef {
  name: string
  /** what the project switcher shows under the name */
  path: string
  kind: 'demo' | 'handle' | 'files' | 'github'
  /** docs folder relative to what the user opened, e.g. `my-project/docs`, used by «Copiar referencia» */
  root?: string
}

export const DEMO = 'demo'
export const canPickDirectory = typeof window !== 'undefined' && 'showDirectoryPicker' in window

const demoFiles = {
  es: import.meta.glob('../../demo/docs/**/*.md', { query: '?raw', import: 'default' }),
  en: import.meta.glob('../../demo/docs-en/**/*.md', { query: '?raw', import: 'default' }),
}

/** Docs folder of the bundled sample in the current UI language (shown in «Copiar referencia»). */
export const demoRoot = () => (getLang() === 'en' ? 'demo/docs-en' : 'demo/docs')
const memory = new Map<string, { files: DocFile[]; root: string }>()

// ---------- IndexedDB: remembered folder handles ----------

interface Saved {
  name: string
  root: string
  handle: FileSystemDirectoryHandle
}

const savedFolders = () => idbGetAll<Saved>('folders').catch(() => [] as Saved[])
const savedFolder = (name: string) => idbGet<Saved>('folders', name)

// ---------- projects ----------

export async function listProjects(): Promise<ProjectRef[]> {
  const saved = await savedFolders()
  const repos = githubEnabled ? (await getStoredRepos().catch(() => [])).filter((r) => r.remembered) : []
  return [
    ...saved.map((s) => ({ name: s.name, path: tr('source.localFolder'), kind: 'handle' as const, root: s.root })),
    ...[...memory.entries()].map(([name, m]) => ({ name, path: tr('source.localFolderTab'), kind: 'files' as const, root: m.root })),
    ...repos.map((r) => ({
      name: r.fullName,
      path: 'GitHub · ' + r.defaultBranch + (r.private ? tr('source.githubPrivate') : ''),
      kind: 'github' as const,
      root: r.fullName.split('/').slice(1).join('/') + '/docs',
    })),
    { name: DEMO, path: tr('source.demo'), kind: 'demo' as const, root: demoRoot() },
  ]
}

/** Docs folder shown in «Copiar referencia» (relative to the folder the user opened). */
export async function docsRootOf(p: ProjectRef): Promise<string | null> {
  return p.root ?? null
}

export async function loadDocs(p: ProjectRef): Promise<LoadResult> {
  if (p.kind === 'github') {
    const stored = (await getStoredRepos()).find((r) => r.fullName === p.name)
    return loadRepoDocs({ fullName: p.name, defaultBranch: stored?.defaultBranch ?? 'main' })
  }
  return { files: await loadLocalDocs(p) }
}

async function loadLocalDocs(p: ProjectRef): Promise<DocFile[]> {
  if (p.kind === 'demo') {
    const out: DocFile[] = []
    for (const [path, load] of Object.entries(demoFiles[getLang()])) out.push({ path: path.replace(/^.*\/demo\/docs(?:-en)?\//, ''), text: (await load()) as string })
    return out
  }
  if (p.kind === 'files') return memory.get(p.name)?.files ?? []
  const saved = await savedFolder(p.name)
  if (!saved) throw new Error(tr('source.folderForgotten'))
  if ((await saved.handle.queryPermission({ mode: 'read' })) !== 'granted')
    throw new Error(tr('source.needsPermission'))
  return readTree(saved.handle)
}

/**
 * Ask again for read access to a remembered folder. Must run inside a click handler (user gesture).
 * Returns false when the user says no.
 */
export async function ensureAccess(p: ProjectRef): Promise<boolean> {
  if (p.kind !== 'handle') return true
  const saved = await savedFolder(p.name)
  if (!saved) return false
  if ((await saved.handle.queryPermission({ mode: 'read' })) === 'granted') return true
  return (await saved.handle.requestPermission({ mode: 'read' })) === 'granted'
}

/** True when the project can be read now without asking (no user gesture needed). */
export async function hasAccess(p: ProjectRef): Promise<boolean> {
  if (p.kind !== 'handle') return true
  const saved = await savedFolder(p.name).catch(() => undefined)
  return !!saved && (await saved.handle.queryPermission({ mode: 'read' })) === 'granted'
}

export async function forgetProject(p: ProjectRef): Promise<void> {
  if (p.kind === 'handle') await idbDelete('folders', p.name)
  if (p.kind === 'files') memory.delete(p.name)
  if (p.kind === 'github') await forgetRepo(p.name)
}

const skip = (name: string) => name.startsWith('.') || name === 'node_modules'

/** Every .md under the folder's docs/ (or under the folder itself when it has no docs/). */
async function readTree(dir: FileSystemDirectoryHandle): Promise<DocFile[]> {
  const base = (await docsDir(dir)) ?? dir
  const out: DocFile[] = []
  const walk = async (d: FileSystemDirectoryHandle, prefix: string) => {
    for await (const entry of d.values()) {
      if (skip(entry.name)) continue
      if (entry.kind === 'directory') await walk(entry as FileSystemDirectoryHandle, `${prefix}${entry.name}/`)
      else if (entry.name.endsWith('.md') || (entry.name.endsWith('.drawio') && prefix === 'diagrams/')) out.push({ path: `${prefix}${entry.name}`, text: await (await (entry as FileSystemFileHandle).getFile()).text() })
    }
  }
  await walk(base, '')
  return out
}

async function docsDir(dir: FileSystemDirectoryHandle): Promise<FileSystemDirectoryHandle | null> {
  try {
    return await dir.getDirectoryHandle('docs')
  } catch {
    return null
  }
}

async function freeName(wanted: string): Promise<string> {
  const taken = new Set([DEMO, ...memory.keys(), ...(await savedFolders()).map((s) => s.name)])
  let name = wanted
  for (let i = 2; taken.has(name); i++) name = `${wanted} (${i})`
  return name
}

/** Chromium: pick a folder with the File System Access API and remember it. null if cancelled. */
export async function pickDirectory(): Promise<ProjectRef | null> {
  let handle: FileSystemDirectoryHandle
  try {
    handle = await window.showDirectoryPicker({ id: 'doc-atlas', mode: 'read' })
  } catch {
    return null
  }
  // opening the same folder again reuses its entry
  for (const s of await savedFolders()) if (await s.handle.isSameEntry(handle)) return { name: s.name, path: tr('source.localFolder'), kind: 'handle', root: s.root }
  const name = await freeName(handle.name)
  const root = (await docsDir(handle)) ? `${handle.name}/docs` : handle.name
  await idbPut('folders', { name, root, handle } satisfies Saved)
  return { name, path: tr('source.localFolder'), kind: 'handle', root }
}

/** Other browsers: `<input webkitdirectory>` file list → in-memory project. */
export async function addProjectFromFiles(files: FileList): Promise<ProjectRef | null> {
  const md = [...files].filter((f) => (f.name.endsWith('.md') || f.name.endsWith('.drawio')) && !f.webkitRelativePath.split('/').some(skip))
  if (!md.some((f) => f.name.endsWith('.md'))) return null
  const top = md[0].webkitRelativePath.split('/')[0]
  const hasDocs = md.some((f) => f.webkitRelativePath.split('/')[1] === 'docs')
  const strip = hasDocs ? `${top}/docs/` : `${top}/`
  const out: DocFile[] = []
  for (const f of md) {
    if (!f.webkitRelativePath.startsWith(strip)) continue
    const path = f.webkitRelativePath.slice(strip.length)
    if (f.name.endsWith('.md') || isDrawingPath(path)) out.push({ path, text: await f.text() })
  }
  memory.delete(top)
  const name = await freeName(top)
  const root = strip.replace(/\/$/, '')
  memory.set(name, { files: out, root })
  return { name, path: tr('source.localFolderTab'), kind: 'files', root }
}

/** Open a folder: File System Access API when available, else the hidden <input webkitdirectory>. */
export async function openFolder(fallbackInput: HTMLInputElement | null): Promise<ProjectRef | null> {
  if (canPickDirectory) return pickDirectory()
  fallbackInput?.click()
  return null
}
