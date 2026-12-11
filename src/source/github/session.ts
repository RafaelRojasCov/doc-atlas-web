import { tr } from '../../i18n/index.ts'
import { idbDelete, idbGet, idbPut } from '../db'
import { GITHUB_AUTH_URL } from './config'

export const SESSION_EVENT = 'doc-atlas:gh-session'

export const SESSION_KEY = 'current'
const LOCK_NAME = 'doc-atlas-gh-refresh'
const MARGIN_MS = 5 * 60_000

export interface Session {
  accessToken: string
  accessExpiresAt: number
  refreshToken: string
  refreshExpiresAt: number
  user: { login: string; avatarUrl: string }
}

export interface TokenResponse {
  access_token: string
  expires_in: number
  refresh_token: string
  refresh_token_expires_in: number
}

export class NotSignedInError extends Error {
  constructor() {
    super(tr('githubsource.notSignedIn'))
    this.name = 'NotSignedInError'
  }
}

export class SessionExpiredError extends Error {
  constructor() {
    super(tr('githubsource.sessionExpired'))
    this.name = 'SessionExpiredError'
  }
}

export class RefreshRejectedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RefreshRejectedError'
  }
}

/** The Worker failed for a reason other than rejecting the request (5xx, bad gateway…): retry later, keep the session. */
export class TransientAuthError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TransientAuthError'
  }
}

export function sessionFromTokens(t: TokenResponse, user: Session['user'], now: number): Session {
  return {
    accessToken: t.access_token,
    accessExpiresAt: now + t.expires_in * 1000,
    refreshToken: t.refresh_token,
    refreshExpiresAt: now + t.refresh_token_expires_in * 1000,
    user,
  }
}

export interface AuthDeps {
  load(): Promise<Session | undefined>
  save(s: Session): Promise<void>
  clear(): Promise<void>
  refresh(refreshToken: string): Promise<TokenResponse>
  withLock<T>(fn: () => Promise<T>): Promise<T>
  now(): number
}

export async function getAccessToken(deps: AuthDeps, staleToken?: string): Promise<string> {
  const first = await deps.load()
  if (!first) throw new NotSignedInError()
  const fresh = (s: Session) => s.accessExpiresAt - deps.now() > MARGIN_MS
  if (staleToken === undefined && fresh(first)) return first.accessToken
  const stale = staleToken ?? first.accessToken

  return deps.withLock(async () => {
    const cur = await deps.load()
    if (!cur) throw new NotSignedInError()
    if (cur.accessToken !== stale && fresh(cur)) return cur.accessToken
    try {
      const t = await deps.refresh(cur.refreshToken)
      const next = sessionFromTokens(t, cur.user, deps.now())
      await deps.save(next)
      return next.accessToken
    } catch (e) {
      if (!(e instanceof RefreshRejectedError)) throw e
      const latest = await deps.load()
      if (latest && latest.refreshToken !== cur.refreshToken) return latest.accessToken
      await deps.clear()
      throw new SessionExpiredError()
    }
  })
}

async function postToken(path: string, body: unknown): Promise<TokenResponse> {
  const res = await fetch(`${GITHUB_AUTH_URL}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (res.ok) {
    try {
      return (await res.json()) as TokenResponse
    } catch {
      throw new TransientAuthError(tr('githubsource.authUnreadable'))
    }
  }
  if (res.status === 400) {
    const data = (await res.json().catch(() => ({}))) as { error?: string; error_description?: string }
    throw new RefreshRejectedError(data.error_description ?? data.error ?? tr('githubsource.authRejected'))
  }
  throw new TransientAuthError(tr('githubsource.authStatus', { status: res.status }))
}

export const exchangeCode = (code: string, verifier: string, redirectUri: string): Promise<TokenResponse> =>
  postToken('/token', { code, code_verifier: verifier, redirect_uri: redirectUri })

export const refreshTokens = (refreshToken: string): Promise<TokenResponse> =>
  postToken('/refresh', { refresh_token: refreshToken })

let memoryQueue: Promise<unknown> = Promise.resolve()

function withLock<T>(fn: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) return navigator.locks.request(LOCK_NAME, fn)
  const run = memoryQueue.then(fn, fn)
  memoryQueue = run.catch(() => undefined)
  return run
}

/** Tell this tab's listeners the stored session changed. */
export function notify() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SESSION_EVENT))
}

export const authDeps: AuthDeps = {
  load: () => idbGet<Session>('gh-session', SESSION_KEY),
  save: async (s) => {
    await idbPut('gh-session', s, SESSION_KEY)
    notify()
  },
  clear: async () => {
    await idbDelete('gh-session', SESSION_KEY)
    notify()
  },
  refresh: refreshTokens,
  withLock,
  now: () => Date.now(),
}
