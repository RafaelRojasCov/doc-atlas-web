import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { github } from '../source/github/api.ts'
import { GithubLoading, type GithubLoadingPhase } from '../components/GithubLoading.tsx'
import { GithubRepoPicker } from '../components/GithubRepoPicker.tsx'
import { githubEnabled, INSTALL_URL } from '../source/github/config.ts'
import { disconnectGithub } from '../source/github/disconnect.ts'
import { startLogin, type OAuthReturn } from '../source/github/oauth.ts'
import { authDeps, exchangeCode, SESSION_EVENT, sessionFromTokens, type Session } from '../source/github/session.ts'
import { useStore } from './store.tsx'

/** Post-disconnect notice; GithubNotice links the second part to REVOKE_URL. */
export const DISCONNECTED_LEAD = 'GitHub desconectado. Para revocar el acceso de la App,'
export const DISCONNECTED_LINK = 've a la configuración de GitHub'

/** `expired`: offer to sign in again · `disconnected`: link to revoke the App on GitHub */
export type GithubNoticeKind = 'info' | 'expired' | 'disconnected'

interface Github {
  enabled: boolean
  user: Session['user'] | null
  busy: boolean
  notice: string | null
  noticeKind: GithubNoticeKind | null
  login(): void
  logout(): Promise<void>
  dismissNotice(): void
  openPicker(): void
}

const Ctx = createContext<Github | null>(null)
export const useGithub = () => {
  const g = useContext(Ctx)
  if (!g) throw new Error('no github')
  return g
}

export function GithubProvider({ oauth, children }: { oauth: OAuthReturn | null; children: ReactNode }) {
  const { refreshProjects, projects, route, reload } = useStore()
  const [user, setUser] = useState<Session['user'] | null>(null)
  const [busy, setBusy] = useState(() => githubEnabled && oauth?.kind === 'code')
  const [notice, setNoticeState] = useState<{ text: string; kind: GithubNoticeKind } | null>(() => {
    if (!githubEnabled) return null
    if (oauth?.kind === 'error') return { text: oauth.message, kind: 'info' }
    return null
  })
  const [picker, setPicker] = useState(false)
  // full-screen wait from GitHub's return until the app is usable or we leave to install the App
  const [loading, setLoading] = useState<GithubLoadingPhase | null>(() => (githubEnabled && oauth?.kind === 'code' ? 'signing-in' : null))
  // back from installing the App: open the picker if signed in, otherwise suggest signing in (decided once the session is read)
  const installedReturn = useRef(githubEnabled && oauth?.kind === 'installed')
  const hadSession = useRef(false)
  const loggingOut = useRef(false)
  const oauthTaken = useRef(false)
  const onRepo = projects.find((p) => p.name === route.project)?.kind === 'github'
  // the repo may have started loading before the sign-in finished: reload it once the session exists
  const afterSignIn = useRef(() => {})
  useEffect(() => {
    afterSignIn.current = () => {
      if (onRepo) reload()
    }
  })

  const setNotice = (text: string | null, kind: GithubNoticeKind = 'info') => setNoticeState(text === null ? null : { text, kind })

  // read the session now and whenever it changes (sign-in, refresh, sign-out, expiry)
  useEffect(() => {
    if (!githubEnabled) return
    let alive = true
    const load = async () => {
      const s = await authDeps.load().catch(() => undefined)
      if (!alive) return
      if (installedReturn.current) {
        installedReturn.current = false
        if (s) setPicker(true)
        else setNoticeState({ text: 'GitHub App instalada. Pulsa «Entrar con GitHub» para conectarla.', kind: 'info' })
      }
      if (!s) setPicker(false)
      if (s) setNoticeState((n) => (n?.kind === 'expired' ? null : n))
      else if (hadSession.current && !loggingOut.current) setNoticeState({ text: 'La sesión de GitHub caducó', kind: 'expired' })
      hadSession.current = !!s
      setUser(s ? s.user : null)
    }
    void load()
    window.addEventListener(SESSION_EVENT, load)
    return () => {
      alive = false
      window.removeEventListener(SESSION_EVENT, load)
    }
  }, [])

  // finish the sign-in GitHub sent us back from (runs once: the code is single-use)
  useEffect(() => {
    if (!githubEnabled || oauth?.kind !== 'code' || oauthTaken.current) return
    oauthTaken.current = true
    void (async () => {
      try {
        const t = await exchangeCode(oauth.code, oauth.verifier, oauth.redirectUri)
        const u = await github.getUser(t.access_token)
        await authDeps.save(sessionFromTokens(t, u, Date.now()))
        // signed in but the App reads no repo yet: go choose repos on GitHub, which comes back to the Setup URL
        if (INSTALL_URL && (await github.countInstallations().catch(() => -1)) === 0) {
          setLoading('to-install')
          // a beat to read why we're leaving
          await new Promise((r) => setTimeout(r, 1200))
          location.assign(INSTALL_URL)
          return
        }
        setLoading(null)
        afterSignIn.current()
      } catch (e) {
        setLoading(null)
        setNotice(`No se pudo entrar con GitHub: ${e instanceof Error ? e.message : String(e)}`)
      } finally {
        setBusy(false)
      }
    })()
  }, [oauth])

  const login = useCallback(() => {
    startLogin().catch((e) => {
      setNotice(`No se pudo iniciar la conexión con GitHub: ${e instanceof Error ? e.message : String(e)}`)
    })
  }, [])

  const logout = async () => {
    loggingOut.current = true
    setBusy(true)
    try {
      await disconnectGithub()
      await refreshProjects()
      if (onRepo) location.hash = '#/'
      setNotice(`${DISCONNECTED_LEAD} ${DISCONNECTED_LINK}.`, 'disconnected')
    } catch (e) {
      setNotice(`No se pudo desconectar GitHub: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      hadSession.current = false
      loggingOut.current = false
      setBusy(false)
    }
  }

  const value: Github = {
    enabled: githubEnabled,
    user,
    busy,
    notice: notice?.text ?? null,
    noticeKind: notice?.kind ?? null,
    login,
    logout,
    dismissNotice: () => setNotice(null),
    openPicker: () => setPicker(true),
  }
  return (
    <Ctx.Provider value={value}>
      {children}
      <GithubLoading phase={loading} />
      {user && <GithubRepoPicker open={picker} onClose={() => setPicker(false)} />}
    </Ctx.Provider>
  )
}
