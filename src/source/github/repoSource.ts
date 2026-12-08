import type { DocFile } from '../../core/types.ts'
import { GhHttpError, github, type GhApi, type GhRepo } from './api.ts'
import { exclusiveShas, idbCache, type RepoCache, type Snapshot } from './cache.ts'
import { NotSignedInError, SessionExpiredError, TransientAuthError } from './session.ts'
import { docsEntries } from './tree.ts'

export interface LoadResult {
  files: DocFile[]
  notice?: string
}

/** Marks an error thrown by the GitHub API, the only ones that may fall back to the offline copy. */
class ApiFailure {
  cause: unknown
  constructor(cause: unknown) {
    this.cause = cause
  }
}
const viaApi = async <T>(call: () => Promise<T>): Promise<T> => {
  try {
    return await call()
  } catch (e) {
    throw new ApiFailure(e)
  }
}

const CONCURRENCY = 8
const TRUNCATED = 'GitHub devolvió el árbol incompleto; puede faltar algún documento.'
const NO_NETWORK = 'No hay conexión con GitHub y este repo no tiene copia descargada.'
const NO_SESSION = 'Entra con GitHub para abrir este repo.'

/** Network down, Worker or GitHub temporarily failing: worth falling back to the offline copy. */
const isTransient = (e: unknown) =>
  e instanceof TypeError || e instanceof TransientAuthError || (e instanceof GhHttpError && (e.status >= 500 || e.status === 429))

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
    const head = await viaApi(() => api.headTree(repo.fullName, repo.defaultBranch))
    if (snap && cached && snap.commitSha === head.commitSha) return { files: cached, notice: snap.truncated ? TRUNCATED : undefined }

    const { entries, truncated } = await viaApi(() => api.tree(repo.fullName, head.treeSha))
    const docs = docsEntries(entries)
    const texts = new Map<string, string>()
    await mapLimit(docs, CONCURRENCY, async ({ sha }) => {
      let text = await cache.getBlob(sha)
      if (text === undefined) {
        text = await viaApi(() => api.blob(repo.fullName, sha))
        await cache.putBlob(sha, text)
      }
      texts.set(sha, text)
    })
    await cache.putSnapshot({ fullName: repo.fullName, commitSha: head.commitSha, files: docs, savedAt: now(), truncated })
    // only this repo's old blobs: another load in flight may be downloading blobs no snapshot references yet
    await cache.deleteBlobs(exclusiveShas(snap, await cache.allSnapshots()))
    return { files: docs.map((d) => ({ path: d.path, text: texts.get(d.sha) ?? '' })), notice: truncated ? TRUNCATED : undefined }
  } catch (err) {
    if (!(err instanceof ApiFailure)) throw err
    const e = err.cause
    const offline = isTransient(e)
    if (!offline && !(e instanceof NotSignedInError) && !(e instanceof SessionExpiredError)) throw e
    if (snap && cached) {
      const copy = 'Copia sin conexión del ' + new Date(snap.savedAt).toLocaleString('es')
      return { files: cached, notice: snap.truncated ? copy + ' · ' + TRUNCATED : copy }
    }
    throw new Error(offline ? NO_NETWORK : NO_SESSION)
  }
}
