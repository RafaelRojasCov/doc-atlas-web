import type { GhRepo } from './api.ts'
import type { StoredRepo } from './repos.ts'

/** The repo has never been checked for docs, or it got pushes since the last check. */
export const needsDetection = (r: StoredRepo): boolean => !r.detection || r.detection.pushedAt !== r.pushedAt

/** Repos worth showing in the picker: with docs (Discovery first), newest push first, filtered by name or description. */
export function pickerList(repos: StoredRepo[], query: string): StoredRepo[] {
  const q = query.trim().toLowerCase()
  const rank = (r: StoredRepo) => (r.detection?.kind === 'discovery' ? 0 : 1)
  return repos
    .filter((r) => r.detection?.kind === 'discovery' || r.detection?.kind === 'docs')
    .filter((r) => !q || r.fullName.toLowerCase().includes(q) || (r.description ?? '').toLowerCase().includes(q))
    .sort((a, b) => rank(a) - rank(b) || (a.pushedAt < b.pushedAt ? 1 : a.pushedAt > b.pushedAt ? -1 : 0))
}

/** GitHub's current listing, keeping what we know locally (remembered, last detection). */
export function mergeListed(stored: StoredRepo[], listed: GhRepo[]): StoredRepo[] {
  const prev = new Map(stored.map((r) => [r.fullName, r]))
  return listed.map((r) => {
    const p = prev.get(r.fullName)
    return { ...r, remembered: p?.remembered ?? false, ...(p?.detection ? { detection: p.detection } : {}) }
  })
}
