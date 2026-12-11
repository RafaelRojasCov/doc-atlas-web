import { AnimatePresence, motion } from 'motion/react'
import {
  BookOpen,
  CircleCheck,
  Clapperboard,
  Database,
  Home,
  ListVideo,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Table2,
  Workflow,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { InlineMd, Markdown } from '../components/Markdown.tsx'
import { buildSeries, chaptersOf, minutes, sceneSeconds, type Chapter, type Scene } from '../core/series.ts'
import { FOLDER_LABEL } from '../core/queries.ts'
import { useT, useTn } from '../i18n/react.tsx'
import { useStore } from '../state/store.tsx'

type Frame = { kind: 'opening' } | { kind: 'scene'; chapter: Chapter; scene: Scene; s: number } | { kind: 'finale' }

const posKey = (project: string) => `doc-atlas:tour:${project}`

export function TourView() {
  const t = useT()
  const { model, go, visited, markVisited } = useStore()
  const acts = useMemo(() => (model ? buildSeries(model) : []), [model])
  const chapters = useMemo(() => chaptersOf(acts), [acts])
  const frames = useMemo<Frame[]>(
    () => [{ kind: 'opening' }, ...chapters.flatMap((chapter) => chapter.scenes.map((scene, s) => ({ kind: 'scene' as const, chapter, scene, s }))), { kind: 'finale' }],
    [chapters],
  )
  const total = useMemo(() => chapters.reduce((t, c) => t + c.scenes.reduce((x, s) => x + sceneSeconds(s), 0), 0), [chapters])
  const saved = useMemo(() => (model ? Number(localStorage.getItem(posKey(model.name)) ?? 0) : 0), [model])

  const [i, setI] = useState(0)
  const [dir, setDir] = useState(1)
  const [playing, setPlaying] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [list, setList] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)

  const frame = frames[Math.min(i, frames.length - 1)]
  const duration = frame.kind === 'scene' ? sceneSeconds(frame.scene) : 0

  const jump = useCallback(
    (to: number | ((cur: number) => number)) => {
      setI((cur) => {
        const n = Math.max(0, Math.min(frames.length - 1, typeof to === 'function' ? to(cur) : to))
        setDir(n >= cur ? 1 : -1)
        return n
      })
      setElapsed(0)
    },
    [frames.length],
  )
  const next = useCallback(() => jump((c) => c + 1), [jump])
  const prev = useCallback(() => jump((c) => c - 1), [jump])
  const firstOf = (c: Chapter) => frames.findIndex((f) => f.kind === 'scene' && f.chapter === c)

  // remember the position and mark chapters as seen
  useEffect(() => {
    if (!model) return
    if (frame.kind === 'scene') {
      localStorage.setItem(posKey(model.name), String(i))
      markVisited(frame.chapter.doc.path)
    }
    if (frame.kind === 'finale') {
      localStorage.removeItem(posKey(model.name))
      setPlaying(false)
    }
    scroller.current?.scrollTo({ top: 0 })
  }, [i, frame, model, markVisited])

  // autoplay clock
  useEffect(() => {
    if (!playing || list || frame.kind !== 'scene') return
    let last = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const dt = (now - last) / 1000
      last = now
      if (!document.hidden) setElapsed((e) => e + dt)
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, list, frame])
  useEffect(() => {
    if (playing && duration && elapsed >= duration) next()
  }, [elapsed, duration, playing, next])

  const start = (at: number) => {
    jump(at || 1)
    setPlaying(true)
  }

  // keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key !== 'Escape' && document.querySelector('.fixed.inset-0.z-40')) return
      if (e.key === 'ArrowRight' || e.key === 'PageDown') (e.preventDefault(), next())
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') (e.preventDefault(), prev())
      else if (e.key === ' ') {
        e.preventDefault()
        if (frame.kind === 'opening') start(0)
        else setPlaying((p) => !p)
      } else if (e.key.toLowerCase() === 'c') setList((l) => !l)
      else if (e.key === 'Escape') {
        if (list) setList(false)
        else if (!document.querySelector('.fixed.inset-0.z-40')) go('home')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!model) return null
  const chapter = frame.kind === 'scene' ? frame.chapter : null
  const progress = frame.kind === 'scene' && duration ? Math.min(1, elapsed / duration) : 0

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-white text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* top bar */}
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-zinc-200 px-4 dark:border-zinc-800/80">
        <Clapperboard size={16} className="shrink-0 text-violet-500" />
        <div className="min-w-0 flex-1 truncate text-xs">
          <span className="font-semibold">{model.name}</span>
          {chapter && (
            <>
              <span className="text-zinc-400">{` · ${t('tour.act', { n: chapter.act.n, title: chapter.act.title })} · `}</span>
              <span className="text-zinc-500">
                {t('tour.chapterOf', { n: chapter.index + 1, total: chapters.length })}
                {frame.kind === 'scene' && frame.s > 0 && ` · ${t('tour.sceneOf', { s: frame.s, total: chapter.scenes.length - 1 })}`}
              </span>
            </>
          )}
        </div>
        {chapter && (
          <TopBtn
            title={t('tour.openInReaderTitle')}
            onClick={() => go('doc', chapter.doc.path, frame.kind === 'scene' && frame.scene.slug ? { h: frame.scene.slug } : undefined)}
          >
            <BookOpen size={15} /> <span className="hidden sm:inline">{t('tour.reader')}</span>
          </TopBtn>
        )}
        <TopBtn title={t('tour.chaptersTitle')} onClick={() => setList((l) => !l)} active={list}>
          <ListVideo size={15} /> <span className="hidden sm:inline">{t('tour.chapters')}</span>
        </TopBtn>
        <TopBtn title={t('tour.exitTitle')} onClick={() => go('home')}>
          <X size={16} />
        </TopBtn>
      </div>

      {/* stage */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        <AnimatePresence mode="popLayout" initial={false} custom={dir}>
          <motion.div
            key={i}
            custom={dir}
            variants={{
              enter: (d: number) => ({ opacity: 0, x: d * 60 }),
              center: { opacity: 1, x: 0 },
              exit: (d: number) => ({ opacity: 0, x: d * -60 }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            ref={scroller}
            className="absolute inset-0 overflow-y-auto"
          >
            {frame.kind === 'opening' && (
              <Opening
                title={model.title}
                name={model.name}
                acts={acts.length}
                chapters={chapters.length}
                minutes={minutes(total)}
                resume={saved > 0 && saved < frames.length - 1 ? frames[saved] : undefined}
                onStart={() => start(1)}
                onResume={() => start(saved)}
              />
            )}
            {frame.kind === 'scene' && frame.scene.kind === 'title' && <TitleCard chapter={frame.chapter} />}
            {frame.kind === 'scene' && frame.scene.kind === 'section' && <SceneBody chapter={frame.chapter} scene={frame.scene} />}
            {frame.kind === 'finale' && (
              <Finale
                chapters={chapters.length}
                seen={chapters.filter((c) => visited.has(c.doc.path)).length}
                ids={[...model.entities.values()].filter((e) => e.definedIn).length}
                diagrams={model.diagrams.length}
                onRestart={() => start(1)}
                onHome={() => go('home')}
                onCatalog={() => go('catalog')}
              />
            )}
          </motion.div>
        </AnimatePresence>

        {/* chapter list */}
        <AnimatePresence>
          {list && (
            <motion.aside
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="absolute inset-y-0 right-0 z-10 w-full max-w-sm overflow-y-auto border-l border-zinc-200 bg-white/95 p-4 shadow-2xl backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/95"
            >
              {acts.map((a) => (
                <div key={a.n} className="mb-4">
                  <div className="text-[0.65rem] font-semibold uppercase tracking-wider text-violet-500">{t('tour.actLabel', { n: a.n })}</div>
                  <div className="mb-1.5 text-sm font-semibold">{a.title}</div>
                  {a.chapters.map((c) => {
                    const current = chapter === c
                    return (
                      <button
                        key={c.doc.path}
                        onClick={() => {
                          jump(firstOf(c))
                          setList(false)
                        }}
                        className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[0.8rem] ${
                          current ? 'bg-violet-500/10 text-violet-700 dark:text-violet-300' : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'
                        }`}
                      >
                        <span className="w-6 shrink-0 text-right font-mono text-[0.7rem] text-zinc-400">{c.index + 1}</span>
                        <span className="min-w-0 flex-1 truncate">{c.doc.title}</span>
                        <span className="shrink-0 text-[0.65rem] text-zinc-400">{minutes(c.scenes.reduce((t, s) => t + sceneSeconds(s), 0))}</span>
                        {visited.has(c.doc.path) ? <CircleCheck size={13} className="shrink-0 text-emerald-500" /> : <span className="w-[13px] shrink-0" />}
                      </button>
                    )
                  })}
                </div>
              ))}
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      {/* transport */}
      <div className="shrink-0 border-t border-zinc-200 px-4 pb-3 pt-2.5 dark:border-zinc-800/80">
        <div className="flex h-2 items-center gap-[3px]">
          {chapters.map((c) => {
            const here = chapter === c
            const done = chapter ? c.index < chapter.index : frame.kind === 'finale'
            const fill = here && frame.kind === 'scene' ? (frame.s + progress) / c.scenes.length : done ? 1 : 0
            return (
              <button
                key={c.doc.path}
                title={`${c.index + 1}. ${c.doc.title}`}
                onClick={() => jump(firstOf(c))}
                className={`group relative h-1.5 flex-1 overflow-hidden rounded-full transition-[height] hover:h-2 ${here ? 'bg-violet-500/25' : 'bg-zinc-200 dark:bg-zinc-800'}`}
              >
                <span className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-violet-500 to-amber-400" style={{ width: `${fill * 100}%` }} />
              </button>
            )
          })}
        </div>
        <div className="mt-2 flex items-center gap-2">
          <TransportBtn title={t('tour.prevTitle')} onClick={prev} disabled={i === 0}>
            <SkipBack size={16} />
          </TransportBtn>
          <button
            title={t('tour.playTitle')}
            onClick={() => (frame.kind === 'opening' ? start(1) : frame.kind === 'finale' ? start(1) : setPlaying((p) => !p))}
            className="grid size-9 place-items-center rounded-full bg-violet-600 text-white shadow-lg shadow-violet-600/30 hover:bg-violet-500"
          >
            {playing && frame.kind === 'scene' ? <Pause size={16} /> : <Play size={16} className="translate-x-px" />}
          </button>
          <TransportBtn title={t('tour.nextTitle')} onClick={next} disabled={i === frames.length - 1}>
            <SkipForward size={16} />
          </TransportBtn>
          <div className="ml-2 min-w-0 flex-1 truncate text-xs text-zinc-500">
            {frame.kind === 'scene'
              ? frame.scene.kind === 'title'
                ? frame.chapter.doc.title
                : `${frame.chapter.doc.title} — ${frame.scene.heading ?? t('tour.intro')}`
              : frame.kind === 'opening'
                ? t('tour.openingHint')
                : t('tour.theEnd')}
          </div>
          {frame.kind === 'scene' && (
            <span className="shrink-0 font-mono text-[0.68rem] tabular-nums text-zinc-400">
              {playing ? `${Math.max(0, Math.ceil(duration - elapsed))} s` : t('tour.paused')}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}

function Opening(props: {
  title: string
  name: string
  acts: number
  chapters: number
  minutes: string
  resume?: Frame
  onStart: () => void
  onResume: () => void
}) {
  const t = useT()
  const r = props.resume?.kind === 'scene' ? props.resume.chapter : null
  return (
    <div className="flex min-h-full flex-col items-center justify-center bg-gradient-to-b from-zinc-950 via-violet-950 to-zinc-950 px-6 text-center text-white">
      <motion.div initial={{ opacity: 0, letterSpacing: '0.6em' }} animate={{ opacity: 1, letterSpacing: '0.3em' }} transition={{ duration: 1.2 }} className="text-xs font-semibold uppercase text-violet-300">
        {t('tour.openingName', { name: props.name })}
      </motion.div>
      <motion.h1 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3, duration: 0.8 }} className="mt-5 max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
        {props.title}
      </motion.h1>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9 }} className="mt-5 text-sm text-zinc-300">
        {t('tour.openingStats', { acts: props.acts, chapters: props.chapters, minutes: props.minutes })}
      </motion.p>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2 }} className="mt-8 flex flex-wrap justify-center gap-3">
        {r && (
          <button onClick={props.onResume} className="flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-zinc-900 hover:bg-zinc-200">
            <Play size={16} /> {t('tour.resume', { n: r.index + 1 })}
          </button>
        )}
        <button
          onClick={props.onStart}
          className={`flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold ${r ? 'border border-white/30 hover:bg-white/10' : 'bg-white text-zinc-900 hover:bg-zinc-200'}`}
        >
          {r ? <RotateCcw size={16} /> : <Play size={16} />} {r ? t('tour.fromStart') : t('tour.begin')}
        </button>
      </motion.div>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.6 }} className="mt-10 max-w-md text-xs leading-relaxed text-zinc-400">
        {t('tour.howTo')}
      </motion.p>
    </div>
  )
}

function TitleCard({ chapter }: { chapter: Chapter }) {
  const t = useT()
  const tn = useTn()
  const { model } = useStore()
  const { doc, act } = chapter
  const firstOfAct = act.chapters[0] === chapter
  const sections = chapter.scenes.length - 1
  const time = chapter.scenes.reduce((t, s) => t + sceneSeconds(s), 0)
  if (!model) return null
  return (
    <div data-ref-doc={doc.path} className="flex min-h-full flex-col items-center justify-center bg-gradient-to-br from-zinc-950 via-zinc-900 to-violet-950 px-8 py-12 text-center text-white">
      {firstOfAct && (
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="mb-10">
          <div className="text-xs font-semibold uppercase tracking-[0.35em] text-amber-300">{t('tour.actLabel', { n: act.n })}</div>
          <div className="mt-2 text-2xl font-semibold text-zinc-100">{act.title}</div>
          <div className="mx-auto mt-1 max-w-md text-sm text-zinc-400">{act.why}</div>
        </motion.div>
      )}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: firstOfAct ? 0.5 : 0.1 }} className="text-xs font-semibold uppercase tracking-[0.3em] text-violet-300">
        {t('tour.chapterN', { n: chapter.index + 1 })}
      </motion.div>
      <motion.h1
        initial={{ opacity: 0, y: 18, filter: 'blur(6px)' }}
        animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
        transition={{ delay: firstOfAct ? 0.7 : 0.25, duration: 0.7 }}
        data-line={doc.headings.find((h) => h.level === 1)?.line}
        data-ref-label={t('tour.docTitleRef')}
        className="mt-3 max-w-3xl text-3xl font-bold leading-tight tracking-tight sm:text-5xl"
      >
        {doc.title}
      </motion.h1>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: firstOfAct ? 1.1 : 0.6 }} className="mt-3 font-mono text-xs text-zinc-400">
        {FOLDER_LABEL[doc.folder] ?? doc.folder} / {doc.name}
      </motion.div>
      {doc.header.sourceOf && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: firstOfAct ? 1.3 : 0.8 }}
          className="mt-8 flex max-w-2xl items-start gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-left text-sm text-zinc-300"
        >
          <Database size={14} className="mt-1 shrink-0 text-violet-300" />
          <span>
            <span className="text-zinc-500">{t('tour.sourceOf')} </span>
            <InlineMd text={doc.header.sourceOf} model={model} docPath={doc.path} />
          </span>
        </motion.div>
      )}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: firstOfAct ? 1.5 : 1 }} className="mt-6 flex flex-wrap justify-center gap-2 text-xs text-zinc-300">
        <Pill>{sections ? tn('tour.scenes', sections) : t('tour.oneScene')}</Pill>
        {doc.diagrams.length > 0 && (
          <Pill>
            <Workflow size={12} /> {tn('tour.diagrams', doc.diagrams.length)}
          </Pill>
        )}
        {chapter.defines > 0 && (
          <Pill>
            <Table2 size={12} /> {tn('tour.defines', chapter.defines)}
          </Pill>
        )}
        <Pill>~{minutes(time)}</Pill>
      </motion.div>
    </div>
  )
}

function SceneBody({ chapter, scene }: { chapter: Chapter; scene: Scene }) {
  const t = useT()
  const { model } = useStore()
  if (!model) return null
  return (
    <div className="mx-auto max-w-4xl px-8 py-10" data-ref-doc={chapter.doc.path}>
      <div className="mb-4 flex items-center gap-2 text-[0.7rem] font-semibold uppercase tracking-wider text-violet-500">
        <span>{chapter.doc.title}</span>
        {!scene.heading && <span className="text-zinc-400">· {t('tour.intro')}</span>}
      </div>
      <article className="prose prose-zinc max-w-none dark:prose-invert prose-h2:mt-0 prose-h2:text-3xl prose-h2:tracking-tight prose-a:text-violet-600 dark:prose-a:text-violet-300">
        <Markdown text={scene.text} docPath={chapter.doc.path} model={model} />
      </article>
    </div>
  )
}

function Finale(props: { chapters: number; seen: number; ids: number; diagrams: number; onRestart: () => void; onHome: () => void; onCatalog: () => void }) {
  const t = useT()
  return (
    <div className="flex min-h-full flex-col items-center justify-center bg-gradient-to-b from-zinc-950 via-violet-950 to-zinc-950 px-6 text-center text-white">
      <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.8 }} className="text-5xl font-bold tracking-tight">
        {t('tour.end')}
      </motion.div>
      <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} className="mt-4 text-sm text-zinc-300">
        {t('tour.seen', { seen: props.seen, chapters: props.chapters, ids: props.ids, diagrams: props.diagrams })}
      </motion.p>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 }} className="mt-8 flex flex-wrap justify-center gap-3">
        <button onClick={props.onHome} className="flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-zinc-900 hover:bg-zinc-200">
          <Home size={16} /> {t('tour.goHome')}
        </button>
        <button onClick={props.onCatalog} className="flex items-center gap-2 rounded-full border border-white/30 px-5 py-2.5 text-sm font-semibold hover:bg-white/10">
          <Table2 size={16} /> {t('tour.exploreIds')}
        </button>
        <button onClick={props.onRestart} className="flex items-center gap-2 rounded-full border border-white/30 px-5 py-2.5 text-sm font-semibold hover:bg-white/10">
          <RotateCcw size={16} /> {t('tour.watchAgain')}
        </button>
      </motion.div>
    </div>
  )
}

function Pill({ children }: { children: ReactNode }) {
  return <span className="flex items-center gap-1 rounded-full border border-white/15 bg-white/5 px-2.5 py-1">{children}</span>
}

function TopBtn({ children, onClick, title, active }: { children: ReactNode; onClick: () => void; title: string; active?: boolean }) {
  return (
    <button
      title={title}
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium ${active ? 'bg-violet-500/15 text-violet-600 dark:text-violet-300' : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'}`}
    >
      {children}
    </button>
  )
}

function TransportBtn({ children, onClick, title, disabled }: { children: ReactNode; onClick: () => void; title: string; disabled?: boolean }) {
  return (
    <button title={title} onClick={onClick} disabled={disabled} className="grid size-8 place-items-center rounded-full text-zinc-600 hover:bg-zinc-100 disabled:opacity-30 dark:text-zinc-300 dark:hover:bg-zinc-800">
      {children}
    </button>
  )
}
