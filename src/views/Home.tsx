import { motion } from 'motion/react'
import { ArrowRight, CircleCheck, Circle, CircleDot, Clapperboard, Compass, GitBranch, Network, Play, Search } from 'lucide-react'
import { useMemo } from 'react'
import { IdChip, StatusBadge } from '../components/chips.tsx'
import { InlineMd } from '../components/Markdown.tsx'
import { CHAIN } from '../core/ids.ts'
import { headerLine } from '../core/queries.ts'
import { buildSeries, minutes, sceneSeconds } from '../core/series.ts'
import { useStore } from '../state/store.tsx'

export function HomeView() {
  const { model, tour, sequence, visited, go, setPaletteOpen } = useStore()
  const stats = useMemo(() => {
    if (!model) return new Map<string, number>()
    const m = new Map<string, number>()
    for (const e of model.entities.values()) if (e.definedIn) m.set(e.family, (m.get(e.family) ?? 0) + 1)
    return m
  }, [model])
  const series = useMemo(() => {
    const acts = model ? buildSeries(model) : []
    const chapters = acts.flatMap((a) => a.chapters)
    return { acts: acts.length, chapters: chapters.length, seconds: chapters.reduce((t, c) => t + c.scenes.reduce((x, s) => x + sceneSeconds(s), 0), 0) }
  }, [model])
  const open = useMemo(
    () =>
      model
        ? [...model.entities.values()]
            .filter((e) => e.family === 'DEC' && e.definedIn && ['pending', 'proposed'].includes(e.status))
            .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }))
        : [],
    [model],
  )
  if (!model) return null
  const readme = model.docs.get('README.md')
  const titleLine = readme?.headings.find((h) => h.level === 1)?.line
  const statusLine = readme ? headerLine(readme.text, /estado/i) : undefined
  const nextDoc = sequence.find((s) => !visited.has(s.path)) ?? sequence[0]
  const done = sequence.filter((s) => visited.has(s.path)).length
  const example = [...model.entities.values()].find((e) => e.id.startsWith('DEC-') && e.definedIn)?.id ?? [...model.entities.keys()][0]

  return (
    <div className="mx-auto max-w-6xl px-10 py-10">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <div className="text-xs font-semibold uppercase tracking-widest text-violet-500">{model.name}</div>
        <h1 className="mt-2 text-3xl font-bold leading-tight tracking-tight" data-ref-doc="README.md" data-line={titleLine} data-line-end={titleLine} data-ref-label="título del proyecto">{model.title}</h1>
        {model.statusLine && (
          <div data-ref-doc="README.md" data-line={statusLine} data-line-end={statusLine} data-ref-label="estado documentado" className="mt-4 rounded-xl border border-zinc-200 bg-white p-4 text-sm leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900/50 dark:text-zinc-300">
            <div className="mb-1 text-[0.68rem] font-semibold uppercase tracking-wider text-zinc-400">Estado documentado</div>
            <div className="line-clamp-4 hover:line-clamp-none">
              <InlineMd text={model.statusLine} model={model} docPath="README.md" />
            </div>
          </div>
        )}
      </motion.div>

      <motion.button
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.05 }}
        onClick={() => go('tour')}
        className="group mt-6 flex w-full items-center gap-4 overflow-hidden rounded-2xl bg-gradient-to-r from-zinc-950 via-violet-950 to-zinc-900 p-5 text-left text-white shadow-xl ring-1 ring-violet-500/20 transition hover:ring-violet-400/50"
      >
        <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-zinc-900 shadow-lg transition group-hover:scale-105">
          <Play size={20} className="translate-x-0.5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2 text-lg font-semibold">
            <Clapperboard size={17} className="text-amber-300" /> Hacer recorrido
          </span>
          <span className="block text-sm text-zinc-300">
            Toda la documentación de principio a fin, como una serie: {series.acts} actos, {series.chapters} capítulos, unos {minutes(series.seconds)}.
          </span>
        </span>
        <ArrowRight size={18} className="shrink-0 text-zinc-400 transition group-hover:translate-x-1 group-hover:text-white" />
      </motion.button>

      {/* tour */}
      <section className="mt-10">
        <div className="mb-4 flex items-end gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Compass size={18} className="text-violet-500" /> Ruta recomendada
            </h2>
            <p className="text-sm text-zinc-500">No leas docs/ de corrido: sigue el mapa y luego una pregunta a través de sus fuentes.</p>
          </div>
          {nextDoc && (
            <button
              onClick={() => go('doc', nextDoc.path)}
              className="ml-auto flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium text-white shadow-lg shadow-violet-600/20 hover:bg-violet-500"
            >
              {done ? 'Continuar' : 'Empezar'} la ruta <ArrowRight size={16} />
            </button>
          )}
        </div>
        <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
          <motion.div className="h-full bg-gradient-to-r from-violet-500 to-amber-400" initial={{ width: 0 }} animate={{ width: `${(done / Math.max(1, sequence.length)) * 100}%` }} />
        </div>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {tour.map((s, i) => {
            const v = s.docs.filter((d) => visited.has(d)).length
            const state = v === s.docs.length ? 'done' : v ? 'partial' : 'todo'
            return (
              <motion.div
                key={s.n}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/40"
              >
                <div className="flex items-center gap-2">
                  <span className="grid size-6 place-items-center rounded-full bg-violet-500/15 text-xs font-bold text-violet-500">{s.n}</span>
                  <span className="font-semibold">{s.title}</span>
                  <span className="ml-auto text-emerald-500">
                    {state === 'done' ? <CircleCheck size={16} /> : state === 'partial' ? <CircleDot size={16} className="text-amber-400" /> : <Circle size={16} className="text-zinc-400" />}
                  </span>
                </div>
                <p className="mt-1.5 text-[0.8rem] leading-snug text-zinc-500">{s.why}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {s.docs.slice(0, 8).map((d) => (
                    <button
                      key={d}
                      data-ref-doc={d}
                      data-ref-label="documento"
                      onClick={() => go('doc', d)}
                      className={`rounded-md border px-1.5 py-0.5 font-mono text-[0.68rem] transition hover:border-violet-400 ${
                        visited.has(d) ? 'border-emerald-500/30 text-emerald-600 dark:text-emerald-400' : 'border-zinc-200 text-zinc-600 dark:border-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {d.split('/').pop()!.replace('.md', '')}
                    </button>
                  ))}
                  {s.docs.length > 8 && <span className="text-[0.68rem] text-zinc-400">+{s.docs.length - 8}</span>}
                </div>
              </motion.div>
            )
          })}
        </div>
      </section>

      {/* follow a topic */}
      <section className="mt-10 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/40">
          <h2 className="flex items-center gap-2 font-semibold">
            <GitBranch size={17} className="text-violet-500" /> Sigue un tema por sus IDs
          </h2>
          <p className="mt-1 text-sm text-zinc-500">
            Cada ID es un hilo: de la especificación a la decisión, la regla, el ADR, el backlog y el criterio de aceptación. Abre uno y verás toda su cadena y dónde se explica.
          </p>
          <button
            onClick={() => setPaletteOpen(true)}
            className="mt-4 flex w-full items-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-sm text-zinc-500 hover:border-violet-400 dark:border-zinc-700"
          >
            <Search size={15} /> Buscar un ID o un tema…
            {example && (
              <>
                <span className="ml-auto text-xs">p. ej.</span>
                <IdChip raw={example} compact />
              </>
            )}
          </button>
          <div className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {CHAIN.flatMap((c) => c.families).map((f) => {
              const fam = model.families.get(f)
              const n = stats.get(f) ?? 0
              if (!n) return null
              return (
                <button key={f} onClick={() => go('catalog', '', { f })} className="rounded-lg border border-zinc-200 p-2 text-left transition hover:border-violet-400 dark:border-zinc-800">
                  <div className="font-mono text-xs font-semibold" style={{ color: fam?.color }}>
                    {f}
                  </div>
                  <div className="text-xl font-bold tabular-nums">{n}</div>
                  <div className="truncate text-[0.62rem] text-zinc-500">{fam?.label}</div>
                </button>
              )
            })}
          </div>
          <button onClick={() => go('arch')} className="mt-5 flex items-center gap-2 text-sm font-medium text-violet-500 hover:underline">
            <Network size={15} /> Ver la arquitectura ({model.diagrams.length} diagramas)
          </button>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900/40">
          <h2 className="font-semibold">Decisiones abiertas</h2>
          <p className="mt-1 text-sm text-zinc-500">{open.length ? 'Propuestas o pendientes de respuesta del aprobador.' : 'No hay decisiones abiertas.'}</p>
          <div className="mt-3 max-h-80 space-y-1.5 overflow-y-auto">
            {open.map((e) => {
              const blocks = Object.entries(e.columns).find(([k]) => /bloquea/i.test(k))?.[1]
              return (
                <button key={e.id} data-ref-doc={e.definedIn ?? undefined} data-line={e.line} data-line-end={e.line} data-ref-label="definición del ID" data-ref-id={e.id} onClick={() => go('id', e.id)} className="block w-full rounded-lg px-2 py-1.5 text-left hover:bg-zinc-100 dark:hover:bg-zinc-800/60">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-amber-500">{e.id}</span>
                    <StatusBadge status={e.status} />
                    {blocks && blocks !== '—' && <span className="ml-auto rounded bg-rose-500/10 px-1.5 text-[0.65rem] text-rose-400">bloquea {blocks.replace(/[*`]/g, '')}</span>}
                  </div>
                  <div className="line-clamp-1 text-xs text-zinc-500">{e.title}</div>
                </button>
              )
            })}
          </div>
        </div>
      </section>
    </div>
  )
}
