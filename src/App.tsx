import { AnimatePresence, motion } from 'motion/react'
import { GitBranch, Loader2, TriangleAlert } from 'lucide-react'
import { useEffect } from 'react'
import { HoverLayer } from './components/chips.tsx'
import { CommandPalette } from './components/CommandPalette.tsx'
import { RefMenu } from './components/RefMenu.tsx'
import { Sidebar } from './components/Sidebar.tsx'
import { useT } from './i18n/react.tsx'
import { useGithub } from './state/github.tsx'
import { useStore } from './state/store.tsx'
import { ArchitectureView } from './views/Architecture.tsx'
import { CanvasView } from './views/Canvas.tsx'
import { CatalogView } from './views/Catalog.tsx'
import { ComponentsView } from './views/Components.tsx'
import { HomeView } from './views/Home.tsx'
import { ReaderView } from './views/Reader.tsx'
import { TourView } from './views/Tour.tsx'
import { TraceView } from './views/Trace.tsx'
import { Welcome } from './views/Welcome.tsx'

export default function App() {
  const { model, error, notice, route, setPaletteOpen, projects } = useStore()
  const gh = useGithub()
  const t = useT()
  const offerSignIn = gh.enabled && !gh.user && projects.find((p) => p.name === route.project)?.kind === 'github'

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setPaletteOpen])

  let body
  if (!route.project || (projects.length && !projects.some((p) => p.name === route.project))) body = <Welcome />
  else if (error)
    body = (
      <div className="m-10 flex items-start gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-300">
        <TriangleAlert size={18} className="shrink-0" />
        <div>
          {t('app.loadFailed', { error })}
          {offerSignIn && (
            <button
              onClick={gh.login}
              disabled={gh.busy}
              className="mt-2 flex items-center gap-1.5 rounded-md bg-violet-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-violet-500 disabled:opacity-60"
            >
              <GitBranch size={13} /> {t('app.signIn')}
            </button>
          )}
        </div>
      </div>
    )
  else if (!model)
    body = (
      <div className="flex h-full min-h-[60vh] items-center justify-center gap-2 text-sm text-zinc-500">
        <Loader2 className="animate-spin" size={16} /> {t('app.indexing')}
      </div>
    )
  else {
    const views = {
      home: <HomeView />,
      doc: <ReaderView key={route.arg} />,
      id: <TraceView key={route.arg} />,
      arch: <ArchitectureView />,
      components: <ComponentsView key={route.arg} />,
      catalog: <CatalogView />,
      canvas: <CanvasView key={route.arg} />,
      tour: <TourView />,
    }
    body = views[route.view] ?? <HomeView />
  }

  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar />
      <main id="main-scroll" className="relative flex-1 overflow-y-auto">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${route.project}/${route.view}/${route.arg}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            className="min-h-full"
          >
            {notice && model && !error && (
              <div role="status" className="mx-6 mt-3 flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs text-amber-700 dark:text-amber-300">
                <TriangleAlert size={14} /> <div>{notice}</div>
              </div>
            )}
            {body}
          </motion.div>
        </AnimatePresence>
      </main>
      <CommandPalette />
      <HoverLayer />
      <RefMenu />
    </div>
  )
}
