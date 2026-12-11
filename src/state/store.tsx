import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { buildModel } from '../core/indexer.ts'
import { buildTour, tourSequence, type TourStep } from '../core/queries.ts'
import type { ProjectModel } from '../core/types.ts'
import { tr } from '../i18n/index.ts'
import { useLang } from '../i18n/react.tsx'
import { demoRoot, hasAccess, listProjects, loadDocs, type ProjectRef } from '../source/index.ts'

export type View = 'home' | 'doc' | 'id' | 'arch' | 'components' | 'catalog' | 'canvas' | 'tour'

export interface Route {
  project: string
  view: View
  arg: string
  params: URLSearchParams
}

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#\/?/, '')
  const [pathPart, query = ''] = raw.split('?')
  const segs = pathPart.split('/')
  const project = decodeURIComponent(segs[0] ?? '')
  const view = (segs[1] as View) || 'home'
  const arg = decodeURIComponent(segs.slice(2).join('/'))
  return { project, view, arg, params: new URLSearchParams(query) }
}

export function hrefFor(project: string, view: View, arg = '', params?: Record<string, string>): string {
  const q = params && Object.keys(params).length ? `?${new URLSearchParams(params)}` : ''
  return `#/${encodeURIComponent(project)}/${view}${arg ? `/${arg.split('/').map(encodeURIComponent).join('/')}` : ''}${q}`
}

interface Store {
  projects: ProjectRef[]
  refreshProjects: () => Promise<void>
  model: ProjectModel | null
  loading: boolean
  error: string | null
  notice: string | null
  route: Route
  go: (view: View, arg?: string, params?: Record<string, string>) => void
  goProject: (name: string) => void
  /** Back to the welcome screen, and stay there on the next visit (forgets the last project). */
  closeProject: () => void
  reload: () => void
  tour: TourStep[]
  sequence: { path: string; step: TourStep }[]
  visited: Set<string>
  markVisited: (path: string) => void
  paletteOpen: boolean
  setPaletteOpen: (v: boolean) => void
  theme: 'dark' | 'light'
  toggleTheme: () => void
}

const Ctx = createContext<Store | null>(null)
export const useStore = () => {
  const s = useContext(Ctx)
  if (!s) throw new Error('no store')
  return s
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<ProjectRef[]>([])
  const [route, setRoute] = useState(() => parseHash(location.hash))
  const [model, setModel] = useState<ProjectModel | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [nonce, setNonce] = useState(0)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [theme, setTheme] = useState<'dark' | 'light'>(() => (localStorage.getItem('doc-atlas:theme') as 'light') ?? 'dark')
  const [visited, setVisited] = useState<Set<string>>(new Set())

  const refreshProjects = useCallback(async () => setProjects(await listProjects()), [])
  useEffect(() => void refreshProjects(), [refreshProjects])

  // The bundled sample is written in both languages and follows the UI language: on a switch, refresh
  // ONLY its entry (new root and label) so the load effect below reloads it and no other project kind.
  const [lang] = useLang()
  useEffect(() => {
    setProjects((prev) =>
      prev.some((p) => p.kind === 'demo')
        ? prev.map((p) => (p.kind === 'demo' ? { ...p, path: tr('source.demo'), root: demoRoot() } : p))
        : prev,
    )
  }, [lang])

  useEffect(() => {
    const on = () => setRoute(parseHash(location.hash))
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])

  // default project
  useEffect(() => {
    if (!route.project && projects.length) {
      // reopen the last project only when it needs no new permission (the demo or a granted folder)
      const last = localStorage.getItem('doc-atlas:last')
      const p = projects.find((x) => x.name === last && x.kind !== 'files')
      if (p) void hasAccess(p).then((ok) => ok && !parseHash(location.hash).project && (location.hash = hrefFor(p.name, 'home')))
    }
  }, [route.project, projects])

  const ref = projects.find((p) => p.name === route.project)
  useEffect(() => {
    if (!ref) return
    let cancelled = false
    setLoading(true)
    setError(null)
    setNotice(null)
    loadDocs(ref)
      .then(({ files, notice }) => {
        if (cancelled) return
        setNotice(notice ?? null)
        const m = buildModel(ref.name, files)
        setModel(m)
        localStorage.setItem('doc-atlas:last', ref.name)
        setVisited(new Set(JSON.parse(localStorage.getItem(`doc-atlas:visited:${ref.name}`) ?? '[]')))
      })
      .catch((e) => !cancelled && setError(e instanceof Error ? e.message : String(e)))
      .finally(() => !cancelled && setLoading(false))
    return () => {
      cancelled = true
    }
    // `ref` changes identity when the list is refreshed or, for the sample, when the language changes
  }, [ref, nonce])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    localStorage.setItem('doc-atlas:theme', theme)
  }, [theme])

  const tour = useMemo(() => (model ? buildTour(model) : []), [model])
  const sequence = useMemo(() => tourSequence(tour), [tour])

  const markVisited = useCallback(
    (path: string) => {
      if (!model) return
      setVisited((prev) => {
        if (prev.has(path)) return prev
        const next = new Set(prev).add(path)
        localStorage.setItem(`doc-atlas:visited:${model.name}`, JSON.stringify([...next]))
        return next
      })
    },
    [model],
  )

  const store: Store = {
    projects,
    refreshProjects,
    model: model && model.name === route.project ? model : null,
    loading,
    error,
    notice,
    route,
    go: (view, arg = '', params) => {
      location.hash = hrefFor(route.project, view, arg, params)
    },
    goProject: (name) => {
      location.hash = hrefFor(name, 'home')
    },
    closeProject: () => {
      localStorage.removeItem('doc-atlas:last')
      location.hash = '#/'
    },
    reload: () => setNonce((n) => n + 1),
    tour,
    sequence,
    visited,
    markVisited,
    paletteOpen,
    setPaletteOpen,
    theme,
    toggleTheme: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')),
  }
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>
}
