import { idbDelete, idbGet, idbGetAll, idbPutIfPresent } from '../db.ts'
import { SESSION_KEY } from './session.ts'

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
  deleteBlobs(shas: Iterable<string>): Promise<void>
}

/** Shas of `old` that no snapshot in `remaining` references: the blobs only `old` was keeping. */
export function exclusiveShas(old: Snapshot | undefined, remaining: Snapshot[]): Set<string> {
  const out = new Set<string>(old?.files.map((f) => f.sha) ?? [])
  for (const s of remaining) for (const f of s.files) out.delete(f.sha)
  return out
}

// Writes land only while a GitHub session exists, checked in the same transaction: a download that finishes
// after «Desconectar GitHub» cleared everything cannot write private content back.
const ifSignedIn = (store: 'gh-snapshots' | 'gh-blobs', value: unknown, key?: IDBValidKey) =>
  idbPutIfPresent('gh-session', SESSION_KEY, store, value, key).then(() => undefined)

export const idbCache: RepoCache = {
  getSnapshot: (n) => idbGet<Snapshot>('gh-snapshots', n),
  putSnapshot: (s) => ifSignedIn('gh-snapshots', s),
  deleteSnapshot: (n) => idbDelete('gh-snapshots', n),
  allSnapshots: () => idbGetAll<Snapshot>('gh-snapshots'),
  getBlob: (sha) => idbGet<string>('gh-blobs', sha),
  putBlob: (sha, text) => ifSignedIn('gh-blobs', text, sha),
  async deleteBlobs(shas) {
    for (const sha of shas) await idbDelete('gh-blobs', sha)
  },
}
