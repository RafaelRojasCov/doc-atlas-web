import { idbGet, idbGetAll, idbPut, idbUpdateEach } from '../db.ts'
import type { DocsKind, GhRepo } from './api.ts'
import { exclusiveShas, idbCache, type RepoCache } from './cache.ts'
import { mergeListed } from './picker.ts'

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

/** Store a detection result, changing nothing else in the row (no-op if the row is gone). */
export async function updateDetection(fullName: string, detection: StoredRepo['detection']): Promise<void> {
  await idbUpdateEach<StoredRepo>('gh-repos', [fullName], (prev) => (prev ? { ...prev, detection } : undefined))
}

/** Save GitHub's listing, keeping `remembered` and `detection` as stored at write time. Returns the merged rows. */
export async function mergeStoredRepos(listed: GhRepo[]): Promise<StoredRepo[]> {
  const byName = new Map(listed.map((r) => [r.fullName, r]))
  const rows = await idbUpdateEach<StoredRepo>('gh-repos', [...byName.keys()], (prev, key) => mergeListed(prev ? [prev] : [], [byName.get(key as string)!])[0])
  return rows.filter((r): r is StoredRepo => r !== undefined)
}

/** Stop listing the repo and drop its offline copy. Does not touch localStorage. */
export async function forgetRepo(fullName: string, cache: RepoCache = idbCache): Promise<void> {
  const prev = await idbGet<StoredRepo>('gh-repos', fullName)
  if (prev) await putStoredRepo({ ...prev, remembered: false })
  const old = await cache.getSnapshot(fullName)
  await cache.deleteSnapshot(fullName)
  await cache.deleteBlobs(exclusiveShas(old, await cache.allSnapshots()))
}
