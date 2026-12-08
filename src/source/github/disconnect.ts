import { idbClearMany } from '../db'
import { wipeGithubLocalData } from '../workspace'
import { authDeps, notify } from './session'

export const REVOKE_URL = 'https://github.com/settings/apps/authorizations'

/**
 * Forget everything GitHub-related: session, repo list, snapshots, blobs and local work. The four stores are
 * cleared in one transaction, and cache writes need the session in the same transaction (see cache.ts), so a
 * download still in flight cannot write private content back afterwards.
 */
export async function disconnectGithub(): Promise<void> {
  await authDeps.withLock(() => idbClearMany(['gh-session', 'gh-repos', 'gh-snapshots', 'gh-blobs']))
  notify()
  wipeGithubLocalData()
}
