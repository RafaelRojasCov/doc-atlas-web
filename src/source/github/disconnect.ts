import { idbClear } from '../db'
import { wipeGithubLocalData } from '../workspace'
import { authDeps } from './session'

export const REVOKE_URL = 'https://github.com/settings/apps/authorizations'

/** Forget everything GitHub-related: session, repo list, snapshots, blobs and local work. */
export async function disconnectGithub(): Promise<void> {
  await authDeps.withLock(() => authDeps.clear())
  await idbClear('gh-repos')
  await idbClear('gh-snapshots')
  await idbClear('gh-blobs')
  wipeGithubLocalData()
}
