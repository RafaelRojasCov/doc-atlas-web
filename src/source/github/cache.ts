import { idbDelete, idbGet, idbGetAll, idbPut, idbGetAllKeys } from '../db.ts'

export interface Snapshot {
  fullName: string
  commitSha: string
  files: { path: string; sha: string }[]
  savedAt: number
  truncated: boolean
}

export interface RepoCache {
  getSnapshot(fullName: string): Promise<Snapshot | undefined>
  putSnapshot(s: Snapshot): Promise<void>
  deleteSnapshot(fullName: string): Promise<void>
  allSnapshots(): Promise<Snapshot[]>
  getBlob(sha: string): Promise<string | undefined>
  putBlob(sha: string, text: string): Promise<void>
  purgeBlobs(keep: Set<string>): Promise<void>
}

export const idbCache: RepoCache = {
  getSnapshot: (n) => idbGet<Snapshot>('gh-snapshots', n),
  putSnapshot: (s) => idbPut('gh-snapshots', s),
  deleteSnapshot: (n) => idbDelete('gh-snapshots', n),
  allSnapshots: () => idbGetAll<Snapshot>('gh-snapshots'),
  getBlob: (sha) => idbGet<string>('gh-blobs', sha),
  putBlob: (sha, text) => idbPut('gh-blobs', text, sha),
  async purgeBlobs(keep) {
    for (const key of await idbGetAllKeys('gh-blobs')) if (!keep.has(String(key))) await idbDelete('gh-blobs', key)
  },
}
