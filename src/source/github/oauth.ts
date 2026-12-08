import { GITHUB_CLIENT_ID } from './config'
import { codeChallenge, randomString } from './pkce'

export const OAUTH_KEY = 'doc-atlas:gh-oauth'

type Saved = { state: string; verifier: string; hash: string; redirectUri: string }

export function authorizeUrl(p: {
  clientId: string
  redirectUri: string
  state: string
  challenge: string
}): string {
  const q = new URLSearchParams({
    client_id: p.clientId,
    redirect_uri: p.redirectUri,
    state: p.state,
    code_challenge: p.challenge,
    code_challenge_method: 'S256',
  })
  return `https://github.com/login/oauth/authorize?${q}`
}

export async function startLogin(): Promise<void> {
  const verifier = randomString(32)
  const state = randomString(16)
  const redirectUri = location.origin + location.pathname
  const saved: Saved = { state, verifier, hash: location.hash, redirectUri }
  sessionStorage.setItem(OAUTH_KEY, JSON.stringify(saved))
  location.assign(
    authorizeUrl({
      clientId: GITHUB_CLIENT_ID,
      redirectUri,
      state,
      challenge: await codeChallenge(verifier),
    }),
  )
}

export type OAuthReturn =
  | { kind: 'code'; code: string; verifier: string; redirectUri: string }
  | { kind: 'error'; message: string }
  /** GitHub came back from installing the App (`setup_action`): suggest signing in. */
  | { kind: 'installed' }
  /** Nothing of ours to finish (no pending sign-in): the URL is cleaned, nothing is shown. */
  | { kind: 'none' }

function readSaved(storage: Pick<Storage, 'getItem'>): Saved | null {
  try {
    const raw = storage.getItem(OAUTH_KEY)
    if (!raw) return null
    const v = JSON.parse(raw) as Partial<Saved> | null
    return v && typeof v.state === 'string' && typeof v.verifier === 'string' ? (v as Saved) : null
  } catch {
    return null
  }
}

export function takeOAuthReturn(
  loc: { search: string; pathname: string; hash: string },
  storage: Pick<Storage, 'getItem' | 'removeItem'>,
  replace: (url: string) => void,
): OAuthReturn | null {
  const params = new URLSearchParams(loc.search)
  const code = params.get('code')
  const error = params.get('error')
  if (code === null && error === null && !params.has('setup_action')) return null

  const saved = readSaved(storage)
  storage.removeItem(OAUTH_KEY)
  replace(loc.pathname + (saved?.hash || loc.hash))

  if (params.has('setup_action')) return { kind: 'installed' }
  // without a pending sign-in from this tab, `code` and `error` are not ours: drop them silently
  if (!saved) return { kind: 'none' }
  if (params.get('state') !== saved.state) {
    return {
      kind: 'error',
      message: 'La respuesta de GitHub no coincide con el inicio de sesión. Vuelve a intentarlo.',
    }
  }
  if (error !== null) return { kind: 'error', message: params.get('error_description') || error }
  if (code === null) return { kind: 'none' }
  return { kind: 'code', code, verifier: saved.verifier, redirectUri: saved.redirectUri }
}
