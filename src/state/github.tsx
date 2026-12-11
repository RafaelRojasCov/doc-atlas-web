import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { tr } from '../i18n/index.ts'
import { useT } from '../i18n/react.tsx'
import { GithubLoading, type GithubLoadingPhase } from '../components/GithubLoading.tsx'
import { GithubRepoPicker } from '../components/GithubRepoPicker.tsx'
import { GithubWaiting } from '../components/GithubWaiting.tsx'
import { githubEnabled, SETUP_URL } from '../source/github/config.ts'
import { disconnectGithub } from '../source/github/disconnect.ts'
import { startLogin, type OAuthReturn } from '../source/github/oauth.ts'
import { openPopup, POPUP_CHANNEL, type PopupMessage, type PopupMode } from '../source/github/popup.ts'
import { authDeps, notify, SESSION_EVENT, type Session } from '../source/github/session.ts'
import { completeSignIn, signInError } from '../source/github/signIn.ts'
import { useStore } from './store.tsx'

/** Post-disconnect notice; GithubNotice links the second part to REVOKE_URL. */
export const disconnectedLead = () => tr('state.disconnectedLead')
export const disconnectedLink = () => tr('state.disconnectedLink')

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
  useT() // re-render on a language switch: stored notices are translated when read
  const { refreshProjects, projects, route, reload } = useStore()
  const [user, setUser] = useState<Session['user'] | null>(null)
  const [busy, setBusy] = useState(() => githubEnabled && oauth?.kind === 'code')
  const [notice, setNoticeState] = useState<{ text: () => string; kind: GithubNoticeKind } | null>(() => {
    if (!githubEnabled) return null
    if (oauth?.kind === 'error') return { text: () => oauth.message, kind: 'info' }
    return null
  })
  const [picker, setPicker] = useState(false)
  // full-screen wait from GitHub's return until the app is usable or we leave to install the App
  const [loading, setLoading] = useState<GithubLoadingPhase | null>(() => (githubEnabled && oauth?.kind === 'code' ? 'signing-in' : null))
  // back from installing the App: open the picker if signed in, otherwise suggest signing in (decided once the session is read)
  const installedReturn = useRef(githubEnabled && oauth?.kind === 'installed')
  // what GitHub is open for in the popup, while we wait for it
  const [waiting, setWaiting] = useState<PopupMode | null>(null)
  const popup = useRef<Window | null>(null)
  // this tab opened the popup: the others only reread the session
  const ownsPopup = useRef(false)
  const [reposVersion, setReposVersion] = useState(0)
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

  // `text` as a function is translated each time it is read, so the notice follows a language switch
  const setNotice = (text: string | (() => string) | null, kind: GithubNoticeKind = 'info') =>
    setNoticeState(text === null ? null : { text: typeof text === 'function' ? text : () => text, kind })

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
        else setNoticeState({ text: () => tr('state.installed'), kind: 'info' })
      }
      if (!s) setPicker(false)
      if (s) setNoticeState((n) => (n?.kind === 'expired' ? null : n))
      else if (hadSession.current && !loggingOut.current) setNoticeState({ text: () => tr('state.sessionExpired'), kind: 'expired' })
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
        // signed in but the App reads no repo yet: go choose repos on GitHub, which comes back to the Setup URL
        if ((await completeSignIn(oauth)).needsInstall) {
          setLoading('to-install')
          // a beat to read why we're leaving
          await new Promise((r) => setTimeout(r, 1200))
          location.assign(SETUP_URL)
          return
        }
        setLoading(null)
        afterSignIn.current()
      } catch (e) {
        setLoading(null)
        setNotice(signInError(e))
      } finally {
        setBusy(false)
      }
    })()
  }, [oauth])

  // the popup's reports. Always listening: a page in between may make the popup look closed while it is still open
  const onPopupMessage = useRef<(m: PopupMessage) => void>(() => {})
  useEffect(() => {
    onPopupMessage.current = (m) => {
      const own = ownsPopup.current
      if (m.type === 'installing') {
        if (own) setWaiting((w) => w && 'install')
        afterSignIn.current()
      } else {
        ownsPopup.current = false
        setWaiting(null)
        if (m.type === 'signed-in') {
          if (own && !onRepo) setPicker(true)
          afterSignIn.current()
        }
        if (m.type === 'installed') {
          installedReturn.current = own
          setReposVersion((n) => n + 1)
        }
        if (m.type === 'error' && own) setNotice(m.message)
      }
      notify()
    }
  })
  useEffect(() => {
    if (!githubEnabled) return
    const channel = new BroadcastChannel(POPUP_CHANNEL)
    channel.onmessage = (e: MessageEvent<PopupMessage>) => onPopupMessage.current(e.data)
    return () => channel.close()
  }, [])

  // the popup closed without a word: stop waiting, and see what got done in it
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => {
      if (!popup.current?.closed) return
      setWaiting(null)
      setReposVersion((n) => n + 1)
      notify()
    }, 500)
    return () => clearInterval(timer)
  }, [waiting])

  const openGithub = useCallback((mode: PopupMode): boolean => {
    const w = openPopup(mode)
    if (!w) return false
    w.focus()
    popup.current = w
    ownsPopup.current = true
    setWaiting(mode)
    return true
  }, [])

  const focusPopup = useCallback(() => popup.current?.focus(), [])
  const cancelPopup = useCallback(() => {
    ownsPopup.current = false
    popup.current?.close()
    setWaiting(null)
  }, [])

  const login = useCallback(() => {
    // a notice from an earlier try is out of date; the expired one goes away with the new session
    setNoticeState((n) => (n?.kind === 'expired' ? n : null))
    if (openGithub('login')) return
    startLogin().catch((e) => {
      const error = e instanceof Error ? e.message : String(e)
      setNotice(() => tr('state.loginFailed', { error }))
    })
  }, [openGithub])

  const logout = async () => {
    loggingOut.current = true
    setBusy(true)
    try {
      await disconnectGithub()
      await refreshProjects()
      if (onRepo) location.hash = '#/'
      setNotice(() => `${disconnectedLead()} ${disconnectedLink()}.`, 'disconnected')
    } catch (e) {
      const error = e instanceof Error ? e.message : String(e)
      setNotice(() => tr('state.logoutFailed', { error }))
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
    notice: notice?.text() ?? null,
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
      {user && <GithubRepoPicker open={picker} onClose={() => setPicker(false)} onGithub={openGithub} version={reposVersion} />}
      <GithubWaiting mode={waiting} onFocus={focusPopup} onCancel={cancelPopup} />
    </Ctx.Provider>
  )
}
