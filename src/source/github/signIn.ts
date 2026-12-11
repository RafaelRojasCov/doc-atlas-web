import { tr } from '../../i18n/index.ts'
import { github } from './api'
import { INSTALL_URL } from './config'
import type { OAuthReturn } from './oauth'
import { authDeps, exchangeCode, sessionFromTokens } from './session'

/** Finish the sign-in GitHub sent us back from. `needsInstall`: signed in, but the App can't read any repo yet. */
export async function completeSignIn(oauth: Extract<OAuthReturn, { kind: 'code' }>): Promise<{ needsInstall: boolean }> {
  const t = await exchangeCode(oauth.code, oauth.verifier, oauth.redirectUri)
  const u = await github.getUser(t.access_token)
  await authDeps.save(sessionFromTokens(t, u, Date.now()))
  return { needsInstall: INSTALL_URL !== null && (await github.countInstallations().catch(() => -1)) === 0 }
}

/** Why a sign-in failed, as shown to the user. */
export const signInError = (e: unknown): string =>
  tr('githubsource.signInFailed', { error: e instanceof Error ? e.message : String(e) })
