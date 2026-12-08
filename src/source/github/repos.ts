import { idbGet, idbGetAll, idbPut } from '../db.ts'
import type { DocsKind, GhRepo } from './api.ts'
import { idbCache, type RepoCache } from './cache.ts'

export interface StoredRepo extends GhRepo {
  remembered: boolean
  detection?: { kind: DocsKind; pushedAt: string }
}

export const getStoredRepos = (): Promise<StoredRepo[]> => idbGetAll<StoredRepo>('gh-repos')
export const putStoredRepo = (r: StoredRepo): Promise<void> => idbPut('gh-repos', r)

export async function rememberRepo(r: GhRepo): Promise<void> {
  const prev = await idbGet<StoredRepo>('gh-repos', r.fullName)
  await putStoredRepo({ ...prev, ...r, remembered: true })
}

/** Stop listing the repo and drop its offline copy. Does not touch localStorage. */
export async function forgetRepo(fullName: string, cache: RepoCache = idbCache): Promise<void> {
  const prev = await idbGet<StoredRepo>('gh-repos', fullName)
  if (prev) await putStoredRepo({ ...prev, remembered: false })
  await cache.deleteSnapshot(fullName)
  const keep = new Set<string>()
  for (const s of await cache.allSnapshots()) for (const f of s.files) keep.add(f.sha)
  await cache.purgeBlobs(keep)
}
