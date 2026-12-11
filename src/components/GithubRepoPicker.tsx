import { AnimatePresence, motion } from 'motion/react'
import { GitBranch, Loader2, Lock, Search, TriangleAlert, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useT } from '../i18n/react.tsx'
import { github } from '../source/github/api.ts'
import { INSTALLATIONS_URL, SETUP_URL } from '../source/github/config.ts'
import type { PopupMode } from '../source/github/popup.ts'
import { needsDetection, pickerList } from '../source/github/picker.ts'
import { getStoredRepos, mergeStoredRepos, rememberRepo, updateDetection, type StoredRepo } from '../source/github/repos.ts'
import { SessionExpiredError } from '../source/github/session.ts'
import { useStore } from '../state/store.tsx'

const CONCURRENCY = 4

interface Props {
  onClose(): void
  /** Open GitHub in the popup; false if the browser blocked it, and then the link is followed as usual. */
  onGithub(mode: PopupMode): boolean
  /** Changes when the repos the App can read may have: list them again. */
  version: number
}

/** Repos the GitHub App can read that have a docs/ folder. Detection runs in the background and is cached per push. */
export function GithubRepoPicker({ open, ...props }: Props & { open: boolean }) {
  return <AnimatePresence>{open && <PickerDialog key="gh-picker" {...props} />}</AnimatePresence>
}

/** Mounted only while open, so every opening starts fresh. */
function PickerDialog({ onClose, onGithub, version }: Props) {
  const t = useT()
  const { refreshProjects, goProject } = useStore()
  const [repos, setRepos] = useState<StoredRepo[]>([])
  const [query, setQuery] = useState('')
  const [listing, setListing] = useState(true)
  const [pending, setPending] = useState(0)
  // a message key (translated when drawn, so it follows a language switch) or text that came ready-made
  const [error, setError] = useState<{ key: string } | { text: string } | null>(null)
  // the App is installed nowhere: nothing to list until repos are chosen on GitHub
  const [notInstalled, setNotInstalled] = useState(false)
  // set when a repo is chosen: background work stops writing before the choice is stored
  const stopped = useRef(false)

  useEffect(() => {
    let unmounted = false
    const cancelled = () => unmounted || stopped.current

    const detect = async (todo: StoredRepo[]) => {
      let next = 0
      let failure: unknown = null
      setPending(todo.length)
      const worker = async () => {
        while (!cancelled() && next < todo.length) {
          const r = todo[next++]
          try {
            const detection = { kind: await github.detectDocs(r), pushedAt: r.pushedAt }
            if (cancelled()) return
            await updateDetection(r.fullName, detection)
            setRepos((rs) => rs.map((x) => (x.fullName === r.fullName ? { ...x, detection } : x)))
          } catch (e) {
            if (!(failure instanceof SessionExpiredError)) failure = e
          } finally {
            if (!cancelled()) setPending((n) => n - 1)
          }
        }
      }
      await Promise.all(Array.from({ length: CONCURRENCY }, worker))
      if (failure && !cancelled())
        setError(failure instanceof SessionExpiredError ? { text: failure.message } : { key: 'github.picker.detectFailed' })
    }

    void (async () => {
      const stored = await getStoredRepos().catch(() => [] as StoredRepo[])
      if (cancelled()) return
      setRepos(stored)
      setListing(true)
      setPending(0)
      setError(null)
      setNotInstalled(false)
      try {
        const listed = await github.listRepos()
        if (cancelled()) return
        if (!listed.length && (await github.countInstallations().catch(() => -1)) === 0) {
          if (cancelled()) return
          setNotInstalled(true)
        }
        const merged = await mergeStoredRepos(listed)
        if (cancelled()) return
        setRepos(merged)
        setListing(false)
        await detect(merged.filter(needsDetection))
      } catch (e) {
        if (cancelled()) return
        setListing(false)
        setError(e instanceof SessionExpiredError ? { text: e.message } : { key: 'github.picker.listFailed' })
      }
    })()

    return () => {
      unmounted = true
    }
  }, [version])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const shown = useMemo(() => pickerList(repos, query), [repos, query])
  const searching = listing || pending > 0

  const choose = async (r: StoredRepo) => {
    stopped.current = true
    try {
      await rememberRepo(r)
      await refreshProjects()
      onClose()
      goProject(r.fullName)
    } catch {
      setError({ key: 'github.picker.openFailed' })
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 grid place-items-center bg-zinc-950/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 8, scale: 0.98 }}
        animate={{ y: 0, scale: 1 }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-labelledby="gh-picker-title"
        className="flex max-h-[80vh] w-full max-w-lg flex-col rounded-2xl border border-zinc-200 bg-white text-left shadow-2xl dark:border-zinc-700 dark:bg-zinc-900"
      >
        <div className="flex items-center gap-2 p-5 pb-3">
          <GitBranch size={20} className="text-violet-500" />
          <h2 id="gh-picker-title" className="text-base font-semibold">
            {t('github.picker.title')}
          </h2>
          <button title={t('github.picker.close')} onClick={onClose} className="ml-auto rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200">
            <X size={16} />
          </button>
        </div>
        <div className="px-5">
          <label className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-sm focus-within:border-violet-400 dark:border-zinc-700 dark:bg-zinc-950/40">
            <Search size={14} className="text-zinc-400" />
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('github.picker.search')}
              className="flex-1 bg-transparent outline-none placeholder:text-zinc-400"
            />
          </label>
          <div className="mt-2 flex min-h-5 items-center gap-1.5 text-xs text-zinc-500">
            {searching && (
              <>
                <Loader2 size={12} className="animate-spin" /> {t('github.picker.searching')}
              </>
            )}
            {error && (
              <span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                <TriangleAlert size={12} /> {'key' in error ? t(error.key) : error.text}
              </span>
            )}
          </div>
        </div>
        <div className="mt-1 min-h-24 flex-1 overflow-y-auto px-3 pb-2">
          {shown.map((r) => (
            <button
              key={r.fullName}
              onClick={() => void choose(r)}
              className="flex w-full flex-col rounded-lg px-2.5 py-2 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <span className="flex items-center gap-1.5 text-sm">
                <span className="truncate font-medium">{r.fullName}</span>
                {r.private && <Lock size={12} className="shrink-0 text-zinc-400" aria-label={t('github.picker.private')} />}
                {r.detection?.kind === 'discovery' && (
                  <span className="shrink-0 rounded-full bg-violet-500/10 px-1.5 py-px text-[0.62rem] font-semibold text-violet-600 ring-1 ring-violet-500/20 dark:text-violet-300">
                    Discovery
                  </span>
                )}
              </span>
              {r.description && <span className="truncate text-xs text-zinc-500">{r.description}</span>}
            </button>
          ))}
          {notInstalled && !searching && (
            <div className="flex flex-col items-center gap-3 px-2.5 py-6 text-center text-sm text-zinc-500">
              <p>
                {t('github.picker.notInstalled1')}
                <br />
                {t('github.picker.notInstalled2')}
              </p>
              <a
                href={SETUP_URL}
                onClick={(e) => {
                  if (onGithub('install')) e.preventDefault()
                }}
                className="flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500"
              >
                <GitBranch size={16} /> {t('github.picker.chooseRepos')}
              </a>
            </div>
          )}
          {!notInstalled && !shown.length && !searching && (
            <div className="px-2.5 py-6 text-center text-sm text-zinc-500">
              {query.trim() ? t('github.picker.noMatch') : t('github.picker.noDocs')}
            </div>
          )}
        </div>
        <div className="border-t border-zinc-200 px-5 py-3 text-xs dark:border-zinc-800">
          <a
            href={INSTALLATIONS_URL}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => {
              if (onGithub('manage')) e.preventDefault()
            }}
            className="text-violet-500 underline"
          >
            {t('github.picker.missing')}
          </a>
          <span className="text-zinc-500">{t('github.picker.missingHint')}</span>
        </div>
      </motion.div>
    </motion.div>
  )
}
