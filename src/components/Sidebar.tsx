import { AnimatePresence, motion } from 'motion/react'
import {
  Blocks,
  BookMarked,
  ChevronDown,
  ChevronRight,
  Clapperboard,
  CircleCheck,
  FileText,
  FolderOpen,
  GitBranch,
  Home,
  Languages,
  LogOut,
  Moon,
  Network,
  Plus,
  RefreshCw,
  Search,
  Sun,
  Table2,
  Workflow,
  X,
} from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { FOLDER_LABEL, FOLDER_ORDER } from '../core/queries.ts'
import { ensureAccess, forgetProject } from '../source/index.ts'
import { LANGS, type Lang } from '../i18n/index.ts'
import { useLang, useT, useTn } from '../i18n/react.tsx'
import { ConfirmDialog } from './ConfirmDialog.tsx'
import { useFolderOpener } from './FolderOpener.tsx'
import { GithubNotice } from './GithubNotice.tsx'
import { useGithub } from '../state/github.tsx'
import { hrefFor, useStore, type View } from '../state/store.tsx'

export function Sidebar() {
  const { model, route, projects, goProject, closeProject, setPaletteOpen, reload, theme, toggleTheme, visited, refreshProjects } = useStore()
  const [open, setOpen] = useState<Record<string, boolean>>({ product: true, architecture: true, domain: true })
  const [menu, setMenu] = useState(false)
  const [confirmDisconnect, setConfirmDisconnect] = useState(false)
  const gh = useGithub()
  const t = useT()
  const tn = useTn()
  const [lang, setLang] = useLang()
  // the welcome screen shows the GitHub notice itself
  const onWelcome = !route.project || !projects.some((p) => p.name === route.project)

  const folders = useMemo(() => {
    if (!model) return []
    const g = new Map<string, string[]>()
    for (const d of model.docs.values()) (g.get(d.folder) ?? g.set(d.folder, []).get(d.folder)!).push(d.path)
    return [...g.entries()].sort((a, b) => FOLDER_ORDER(a[0]) - FOLDER_ORDER(b[0]))
  }, [model])

  const addProject = async () => {
    setMenu(false)
    folder.open()
  }
  const folder = useFolderOpener(async (p) => {
    await refreshProjects()
    goProject(p.name)
  })

  return (
    <aside className="flex w-72 shrink-0 flex-col border-r border-zinc-200 bg-white/70 dark:border-zinc-800/80 dark:bg-zinc-900/40">
      {/* project switcher */}
      <div className="relative flex items-center gap-1 border-b border-zinc-200 p-3 dark:border-zinc-800/80">
        <button
          onClick={() => setMenu((m) => !m)}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition hover:bg-zinc-100 dark:hover:bg-zinc-800/70"
        >
          <div className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-violet-500 to-amber-400 text-sm font-bold text-white shadow">
            {(route.project || '?').slice(0, 1).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{route.project || 'Doc Atlas'}</div>
            <div className="truncate text-[0.7rem] text-zinc-500">{tn('sidebar.projects', projects.length)}</div>
          </div>
          <ChevronDown size={15} className="text-zinc-400" />
        </button>
        {!onWelcome && (
          <button
            title={t('sidebar.closeProject')}
            aria-label={t('sidebar.closeProject')}
            onClick={() => {
              setMenu(false)
              closeProject()
            }}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-200"
          >
            <X size={16} />
          </button>
        )}
        <AnimatePresence>
          {menu && (
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              className="absolute left-3 right-3 top-full z-30 mt-1 rounded-xl border border-zinc-200 bg-white p-1 shadow-xl dark:border-zinc-700 dark:bg-zinc-900"
            >
              {projects.map((p) => (
                <div key={p.name} className="group flex items-center rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800">
                  <button
                    onClick={async () => {
                      setMenu(false)
                      if (await ensureAccess(p)) {
                        goProject(p.name)
                        if (p.name === route.project) reload()
                      }
                    }}
                    className={`flex min-w-0 flex-1 flex-col px-2.5 py-1.5 text-left text-sm ${p.name === route.project ? 'text-violet-600 dark:text-violet-300' : ''}`}
                  >
                    <span className="truncate font-medium">{p.name}</span>
                    <span className="truncate text-[0.68rem] text-zinc-500">{p.path}</span>
                  </button>
                  {p.kind !== 'demo' && (
                    <button
                      title={p.kind === 'github' ? t('sidebar.forgetGithub') : t('sidebar.forgetLocal')}
                      onClick={async () => {
                        await forgetProject(p)
                        await refreshProjects()
                        if (p.name === route.project) location.hash = '#/'
                      }}
                      className="mr-1 hidden rounded p-1 text-zinc-400 hover:bg-zinc-200 hover:text-zinc-700 group-hover:block dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              ))}
              <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />
              <button onClick={addProject} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800">
                <Plus size={14} /> {t('sidebar.openFolder')}
              </button>
              {gh.user && (
                <MenuBtn
                  onClick={() => {
                    setMenu(false)
                    gh.openPicker()
                  }}
                >
                  <GitBranch size={14} /> {t('sidebar.openRepo')}
                </MenuBtn>
              )}
              {gh.enabled && !gh.user && (
                <MenuBtn
                  onClick={() => {
                    setMenu(false)
                    gh.login()
                  }}
                >
                  <GitBranch size={14} /> {t('sidebar.signIn')}
                </MenuBtn>
              )}
              {!onWelcome && (
                <MenuBtn
                  onClick={() => {
                    setMenu(false)
                    closeProject()
                  }}
                >
                  <X size={14} /> {t('sidebar.closeProject')}
                </MenuBtn>
              )}
              {gh.user && (
                <MenuBtn
                  onClick={() => {
                    setMenu(false)
                    setConfirmDisconnect(true)
                  }}
                >
                  <LogOut size={14} /> {t('sidebar.disconnect')}
                </MenuBtn>
              )}
            </motion.div>
          )}
        </AnimatePresence>
        {folder.ui}
        {!onWelcome && <GithubNotice className="mt-2" />}
        <ConfirmDialog
          open={confirmDisconnect}
          tone="danger"
          title={t('sidebar.disconnectTitle')}
          confirmLabel={t('sidebar.disconnectConfirm')}
          onCancel={() => setConfirmDisconnect(false)}
          onConfirm={() => {
            setConfirmDisconnect(false)
            void gh.logout()
          }}
        >
          <p>{t('sidebar.disconnectBody1')}</p>
          <p>{t('sidebar.disconnectBody2')}</p>
        </ConfirmDialog>
      </div>

      <div className="flex gap-1.5 p-3 pb-1">
        <button
          onClick={() => setPaletteOpen(true)}
          className="flex flex-1 items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-sm text-zinc-500 transition hover:border-violet-400/60 dark:border-zinc-800 dark:bg-zinc-900"
        >
          <Search size={14} /> {t('sidebar.search')}
          <kbd className="ml-auto rounded border border-zinc-300 px-1 font-mono text-[0.65rem] dark:border-zinc-700">⌘K</kbd>
        </button>
      </div>

      <nav className="space-y-0.5 px-3 py-2">
        <NavItem view="home" icon={<Home size={15} />} label={t('sidebar.nav.home')} />
        <NavItem view="tour" icon={<Clapperboard size={15} />} label={t('sidebar.nav.tour')} />
        <NavItem view="arch" icon={<Network size={15} />} label={t('sidebar.nav.arch')} />
        <NavItem view="components" icon={<Blocks size={15} />} label={t('sidebar.nav.components')} />
        <NavItem view="canvas" icon={<Workflow size={15} />} label={t('sidebar.nav.canvas')} />
        <NavItem view="catalog" icon={<Table2 size={15} />} label={t('sidebar.nav.catalog')} />
      </nav>

      <div className="flex items-center px-5 pb-1 pt-3 text-[0.65rem] font-semibold uppercase tracking-wider text-zinc-400">
        <BookMarked size={12} className="mr-1.5" /> {t('sidebar.documents')}
      </div>
      <div className="flex-1 overflow-y-auto px-3 pb-3">
        {folders.map(([folder, paths]) => {
          const isOpen = open[folder] ?? folder === ''
          return (
            <div key={folder} className="mb-0.5">
              {folder && (
                <button
                  onClick={() => setOpen((o) => ({ ...o, [folder]: !isOpen }))}
                  className={`flex w-full items-center gap-1 rounded-md px-2 py-1 text-[0.8rem] font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800/60 ${
                    folder === 'archive' ? 'opacity-60' : ''
                  }`}
                >
                  {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  {isOpen ? <FolderOpen size={13} /> : <FolderOpen size={13} className="opacity-60" />}
                  <span className="ml-1">{FOLDER_LABEL[folder] ?? folder}</span>
                  <span className="ml-auto text-[0.65rem] text-zinc-400">{paths.length}</span>
                </button>
              )}
              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    {paths.map((p) => {
                      const active = route.view === 'doc' && route.arg === p
                      const name = p.split('/').pop()!.replace(/\.md$/, '')
                      return (
                        <a
                          key={p}
                          data-ref-doc={p}
                          data-ref-label={t('sidebar.refDoc')}
                          href={hrefFor(route.project, 'doc', p)}
                          className={`group flex items-center gap-1.5 rounded-md py-1 text-[0.78rem] ${folder ? 'pl-7' : 'pl-2'} pr-2 ${
                            active
                              ? 'bg-violet-500/10 font-medium text-violet-700 dark:text-violet-300'
                              : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800/60 dark:hover:text-zinc-200'
                          }`}
                        >
                          <FileText size={12} className="shrink-0 opacity-60" />
                          <span className="truncate">{name}</span>
                          {visited.has(p) && <CircleCheck size={11} className="ml-auto shrink-0 text-emerald-500/70" />}
                        </a>
                      )
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>

      <div className="flex items-center gap-1 border-t border-zinc-200 p-2 text-zinc-500 dark:border-zinc-800/80">
        <FooterBtn title={t('sidebar.reload')} onClick={reload}>
          <RefreshCw size={14} />
        </FooterBtn>
        <FooterBtn title={t('sidebar.theme')} onClick={toggleTheme}>
          {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
        </FooterBtn>
        <label className="flex items-center gap-1 rounded-md px-1.5 py-1 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100">
          <Languages size={14} />
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value as Lang)}
            aria-label={t('sidebar.language')}
            title={t('sidebar.language')}
            className="cursor-pointer bg-transparent text-[0.7rem] outline-none [&>option]:bg-white [&>option]:text-zinc-800 dark:[&>option]:bg-zinc-900 dark:[&>option]:text-zinc-200"
          >
            {LANGS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        {model && (
          <span className="ml-auto pr-2 text-[0.68rem]">
            {t('sidebar.stats', { docs: model.docs.size, ids: [...model.entities.values()].filter((e) => e.definedIn).length })}
          </span>
        )}
      </div>
    </aside>
  )
}

function NavItem({ view, icon, label }: { view: View; icon: ReactNode; label: string }) {
  const { route } = useStore()
  const active = route.view === view || (view === 'catalog' && false)
  return (
    <a
      href={hrefFor(route.project, view)}
      className={`relative flex items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm transition ${
        active ? 'font-medium text-violet-700 dark:text-violet-200' : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800/60'
      }`}
    >
      {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-lg bg-violet-500/10 ring-1 ring-violet-500/20" />}
      <span className="relative">{icon}</span>
      <span className="relative">{label}</span>
    </a>
  )
}

function MenuBtn({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800">
      {children}
    </button>
  )
}

function FooterBtn({ children, onClick, title }: { children: ReactNode; onClick: () => void; title: string }) {
  return (
    <button title={title} onClick={onClick} className="rounded-md p-1.5 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100">
      {children}
    </button>
  )
}
