import type { DocFile } from '../../core/types.ts'
import { github, type GhApi, type GhRepo } from './api.ts'
import { idbCache, type RepoCache, type Snapshot } from './cache.ts'
import { NotSignedInError, SessionExpiredError } from './session.ts'
import { docsEntries } from './tree.ts'

export interface LoadResult {
  files: DocFile[]
  notice?: string
}

const CONCURRENCY = 8
const TRUNCATED = 'GitHub devolvió el árbol incompleto; puede faltar algún documento.'
const NO_NETWORK = 'No hay conexión con GitHub y este repo no tiene copia descargada.'
const NO_SESSION = 'Entra con GitHub para abrir este repo.'

/** The snapshot's files read from the blob cache, or null when any blob is missing. */
async function readSnapshot(s: Snapshot, cache: RepoCache): Promise<DocFile[] | null> {
  const files: DocFile[] = []
  for (const f of s.files) {
    const text = await cache.getBlob(f.sha)
    if (text === undefined) return null
    files.push({ path: f.path, text })
  }
  return files
}

async function mapLimit<T>(items: T[], limit: number, fn: (item: T) => Promise<void>): Promise<void> {
  let next = 0
  const worker = async () => {
    while (next < items.length) await fn(items[next++])
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
}

export async function loadRepoDocs(
  repo: Pick<GhRepo, 'fullName' | 'defaultBranch'>,
  deps: { api?: GhApi; cache?: RepoCache; now?: () => number } = {},
): Promise<LoadResult> {
  const api = deps.api ?? github
  const cache = deps.cache ?? idbCache
  const now = deps.now ?? Date.now
  const snap = await cache.getSnapshot(repo.fullName)
  const cached = snap ? await readSnapshot(snap, cache) : null

  try {
    const head = await api.headTree(repo.fullName, repo.defaultBranch)
    if (snap && cached && snap.commitSha === head.commitSha) return { files: cached, notice: snap.truncated ? TRUNCATED : undefined }

    const { entries, truncated } = await api.tree(repo.fullName, head.treeSha)
    const docs = docsEntries(entries)
    const texts = new Map<string, string>()
    await mapLimit(docs, CONCURRENCY, async ({ sha }) => {
      let text = await cache.getBlob(sha)
      if (text === undefined) {
        text = await api.blob(repo.fullName, sha)
        await cache.putBlob(sha, text)
      }
      texts.set(sha, text)
    })
    await cache.putSnapshot({ fullName: repo.fullName, commitSha: head.commitSha, files: docs, savedAt: now(), truncated })
    const keep = new Set<string>()
    for (const s of await cache.allSnapshots()) for (const f of s.files) keep.add(f.sha)
    await cache.purgeBlobs(keep)
    return { files: docs.map((d) => ({ path: d.path, text: texts.get(d.sha) ?? '' })), notice: truncated ? TRUNCATED : undefined }
  } catch (e) {
    const offline = e instanceof TypeError
    if (!offline && !(e instanceof NotSignedInError) && !(e instanceof SessionExpiredError)) throw e
    if (snap && cached) return { files: cached, notice: 'Copia sin conexión del ' + new Date(snap.savedAt).toLocaleString('es') }
    throw new Error(offline ? NO_NETWORK : NO_SESSION)
  }
}
