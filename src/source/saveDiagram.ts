import { DIAGRAMS_DIR } from '../core/drawio.ts'
import { tr } from '../i18n/index.ts'
import { idbGet } from './db.ts'
import { github } from './github/api.ts'
import { getStoredRepos } from './github/repos.ts'
import type { ProjectRef } from './index.ts'

/**
 * Where an edited diagram goes. Both targets are explicit user actions (one button): the app never writes
 * anything on its own.
 * - local folder (File System Access API): `diagrams/<stem>.drawio` inside the docs folder
 * - GitHub repo: the same file on a new branch + a pull request against the default branch
 */

export type SaveTarget = 'folder' | 'pull-request'

/** What the project can do with an edited diagram; null when it can only be exported (demo, in-tab folders). */
export function saveTarget(p: ProjectRef | undefined, githubOn: boolean): SaveTarget | null {
  if (p?.kind === 'handle') return 'folder'
  if (p?.kind === 'github' && githubOn) return 'pull-request'
  return null
}

interface Saved {
  name: string
  root: string
  handle: FileSystemDirectoryHandle
}

/** Write `diagrams/<stem>.drawio` under the project's docs folder. Must run inside a click (asks for write access). */
export async function saveToFolder(p: ProjectRef, stem: string, xml: string): Promise<{ path: string; created: boolean }> {
  const saved = await idbGet<Saved>('folders', p.name)
  if (!saved) throw new Error(tr('source.folderForgotten'))
  if ((await saved.handle.requestPermission({ mode: 'readwrite' })) !== 'granted') throw new Error(tr('savediagram.noWriteAccess'))
  const { relPath, created } = await writeDiagramFile(saved.handle, stem, xml)
  return { path: `${saved.root}/${relPath}`, created }
}

/** Write `diagrams/<stem>.drawio` under `<folder>/docs` (or the folder itself when it has no docs/). */
export async function writeDiagramFile(folder: FileSystemDirectoryHandle, stem: string, xml: string): Promise<{ relPath: string; created: boolean }> {
  let base = folder
  try {
    base = await folder.getDirectoryHandle('docs')
  } catch {
    // no docs/ folder: the opened folder is the docs folder
  }
  const dir = await base.getDirectoryHandle(DIAGRAMS_DIR, { create: true })
  const file = `${stem}.drawio`
  let created = true
  try {
    await dir.getFileHandle(file)
    created = false
  } catch {
    // does not exist yet
  }
  const w = await (await dir.getFileHandle(file, { create: true })).createWritable()
  await w.write(xml)
  await w.close()
  return { relPath: `${DIAGRAMS_DIR}/${file}`, created }
}

/** Branch + commit + pull request in the project's repo. Returns the PR's address. */
export async function proposePullRequest(
  p: ProjectRef,
  stem: string,
  xml: string,
  title: string,
  now: Date = new Date(),
): Promise<{ url: string; number: number; path: string }> {
  const repo = (await getStoredRepos()).find((r) => r.fullName === p.name)
  const stamp = now.toISOString().replace(/\D/g, '').slice(0, 14)
  const path = `docs/${DIAGRAMS_DIR}/${stem}.drawio`
  const pr = await github.proposeFile({
    fullName: p.name,
    baseBranch: repo?.defaultBranch ?? 'main',
    path,
    content: xml,
    branch: `doc-atlas/${stem.slice(0, 60)}-${stamp}`,
    title: tr('savediagram.prTitle', { title }),
    body: tr('savediagram.prBody', { path }),
  })
  return { url: pr.url, number: pr.number, path }
}
