import { isDrawingPath } from '../../core/drawio.ts'

export interface TreeEntry {
  path: string
  type: string
  sha: string
}

const PREFIX = 'docs/'

export function docsEntries(entries: TreeEntry[]): { path: string; sha: string }[] {
  const out: { path: string; sha: string }[] = []
  for (const e of entries) {
    if (e.type !== 'blob' || !e.path.startsWith(PREFIX)) continue
    const rel = e.path.slice(PREFIX.length)
    if (!rel.endsWith('.md') && !isDrawingPath(rel)) continue
    if (rel.split('/').some((s) => s.startsWith('.') || s === 'node_modules')) continue
    out.push({ path: rel, sha: e.sha })
  }
  return out
}
