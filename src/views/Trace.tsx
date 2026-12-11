import { motion } from 'motion/react'
import { ArrowUpRight, ChevronDown, FileText, GitBranch, Ghost, Layers, MapPin, Rows3, Workflow } from 'lucide-react'
import { useMemo, useState } from 'react'
import { IdChip, StatusBadge } from '../components/chips.tsx'
import { InlineMd } from '../components/Markdown.tsx'
import { FOLDER_LABEL, mentionsByDoc, trace } from '../core/queries.ts'
import { useT, useTn } from '../i18n/react.tsx'
import { useStore } from '../state/store.tsx'

export function TraceView() {
  const t = useT()
  const tn = useTn()
  const { model, route, go } = useStore()
  const id = route.arg
  const [depth, setDepth] = useState(2)
  const [showAllMentions, setShowAllMentions] = useState(false)
  const [includeArchive, setIncludeArchive] = useState(false)
  const tr = useMemo(() => (model ? trace(model, id, depth) : null), [model, id, depth])
  const groups = useMemo(() => (model ? mentionsByDoc(model, id) : []), [model, id])
  if (!model) return null
  const e = model.entities.get(id)
  if (!e || !tr)
    return (
      <div className="m-10 flex items-center gap-2 text-zinc-500">
        <Ghost size={18} /> {t('trace.notFound', { id })}
      </div>
    )
  const fam = model.families.get(e.family)
  const visibleGroups = groups.filter((g) => includeArchive || !g.doc.isArchive)
  const shownGroups = showAllMentions ? visibleGroups : visibleGroups.slice(0, 8)
  const longCols = Object.entries(e.columns).filter(([, v]) => v && v !== '—')

  return (
    <div className="mx-auto max-w-[1400px] px-10 py-8">
      {/* header */}
      <div className="flex items-start gap-4" data-ref-doc={e.definedIn ?? undefined} data-line={e.definedIn ? e.line : undefined} data-line-end={e.definedIn ? e.line : undefined} data-ref-label={t('trace.idDefRef')}>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
            <span className="rounded-md px-1.5 py-0.5 font-medium" style={{ color: fam?.color, backgroundColor: `${fam?.color}1a` }}>
              {fam?.label ?? e.family}
            </span>
            {e.definedIn && (
              <span className="flex items-center gap-1">
                <FileText size={12} /> {e.definedIn}
                {e.section && <> · {e.section}</>}
              </span>
            )}
          </div>
          <h1 className="mt-2 flex flex-wrap items-center gap-3">
            <span className="font-mono text-3xl font-bold tracking-tight" style={{ color: fam?.color }}>
              {e.id}
            </span>
            <StatusBadge status={e.status} text={e.statusText} />
          </h1>
          {e.title && <p className="mt-2 max-w-4xl text-lg leading-snug text-zinc-700 dark:text-zinc-200">{e.title}</p>}
          {!e.definedIn && (
            <p className="mt-3 flex items-center gap-2 text-sm text-amber-500">
              <Ghost size={15} /> {t('trace.noRow', { source: fam?.source ?? t('trace.unknownSource') })}
            </p>
          )}
        </div>
        {e.definedIn && (
          <button
            onClick={() => go('doc', e.definedIn!, { id: e.id, line: String(e.line) })}
            className="flex shrink-0 items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-sm font-medium text-white shadow hover:bg-violet-500"
          >
            {t('trace.viewInDoc')} <ArrowUpRight size={15} />
          </button>
        )}
      </div>

      {longCols.length > 0 && <Details cols={longCols} />}

      {/* chain */}
      <section className="mt-8">
        <div className="mb-3 flex items-center gap-2">
          <GitBranch size={16} className="text-violet-500" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">{t('trace.chain')}</h2>
          <span className="text-xs text-zinc-500">F§ → DEC → BR/FR/NFR → ADR → BL → AC</span>
          <button
            onClick={() => go('canvas', `trace:${id}`, { depth: String(depth) })}
            className="ml-auto flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-violet-500 hover:bg-violet-500/10"
            title={t('trace.canvasTitle')}
          >
            <Workflow size={13} /> {t('trace.viewCanvas')}
          </button>
          <div className="flex items-center gap-1 text-xs text-zinc-500">
            {t('trace.depth')}
            {[1, 2, 3].map((d) => (
              <button
                key={d}
                onClick={() => setDepth(d)}
                className={`size-6 rounded-md font-mono ${depth === d ? 'bg-violet-600 text-white' : 'hover:bg-zinc-200 dark:hover:bg-zinc-800'}`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-6 gap-3">
          {tr.columns.map((c) => {
            const isFocusCol = c.ids.some((x) => x.depth === 0)
            return (
              <div
                key={c.label}
                className={`rounded-xl border p-2.5 ${
                  isFocusCol ? 'border-violet-500/40 bg-violet-500/5' : 'border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/40'
                }`}
              >
                <div className="mb-2 flex items-center justify-between px-1 text-[0.68rem] font-semibold uppercase tracking-wider text-zinc-400">
                  {c.label}
                  <span className="font-mono">{c.ids.length || ''}</span>
                </div>
                <div className="flex max-h-[420px] flex-col gap-1.5 overflow-y-auto">
                  {c.ids.length === 0 && <div className="px-1 py-3 text-center text-xs text-zinc-400">—</div>}
                  {c.ids.map(({ id: nid, depth: d }) => {
                    const ne = model.entities.get(nid)!
                    return (
                      <motion.button
                        layout
                        key={nid}
                        onClick={() => d !== 0 && go('id', nid)}
                        initial={{ opacity: 0, y: 4 }}
                        animate={{ opacity: d === 0 ? 1 : d === 1 ? 1 : 0.62, y: 0 }}
                        className={`rounded-lg border px-2 py-1.5 text-left transition ${
                          d === 0
                            ? 'border-violet-500/60 bg-violet-500/15 shadow-[0_0_0_3px_rgba(139,92,246,0.15)]'
                            : 'border-zinc-200 hover:border-violet-400/50 hover:bg-violet-500/5 dark:border-zinc-800'
                        } ${ne.status === 'superseded' ? 'opacity-50' : ''}`}
                        data-hover-id={nid}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[0.72rem] font-semibold" style={{ color: model.families.get(ne.family)?.color }}>
                            {nid}
                          </span>
                          {d > 1 && <span className="text-[0.6rem] text-zinc-400">+{d}</span>}
                        </div>
                        <div className="line-clamp-2 text-[0.7rem] leading-tight text-zinc-500">{ne.title || '—'}</div>
                      </motion.button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
        {tr.lateral.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-1.5 rounded-xl border border-dashed border-zinc-300 px-3 py-2 dark:border-zinc-800">
            <Layers size={13} className="text-zinc-400" />
            <span className="mr-1 text-xs text-zinc-500">{t('trace.lateral')}</span>
            {tr.lateral.map((l) => (
              <IdChip key={l} raw={l} compact />
            ))}
          </div>
        )}
      </section>

      {/* mentions */}
      <section className="mt-10">
        <div className="mb-3 flex items-center gap-2">
          <MapPin size={16} className="text-violet-500" />
          <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">{t('trace.whereExplained')}</h2>
          <span className="text-xs text-zinc-500">
            {tn('trace.docs', visibleGroups.length)} · {tn('trace.mentions', visibleGroups.reduce((n, g) => n + g.items.length, 0))}
          </span>
          {groups.some((g) => g.doc.isArchive) && (
            <label className="ml-auto flex items-center gap-1.5 text-xs text-zinc-500">
              <input type="checkbox" checked={includeArchive} onChange={(ev) => setIncludeArchive(ev.target.checked)} /> {t('trace.includeArchive')}
            </label>
          )}
        </div>
        <div className="grid gap-3 lg:grid-cols-2">
          {shownGroups.map(({ doc, items }) => (
            <div key={doc.path} data-ref-doc={doc.path} className="rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900/40">
              <button onClick={() => go('doc', doc.path, { id, line: String(items[0].line) })} className="group flex w-full items-center gap-2 text-left">
                <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[0.65rem] font-medium text-zinc-500 dark:bg-zinc-800">{FOLDER_LABEL[doc.folder] ?? doc.folder}</span>
                <span className="truncate text-sm font-medium group-hover:text-violet-500">{doc.title}</span>
                <span className="ml-auto shrink-0 text-xs text-zinc-400">{items.length}×</span>
              </button>
              <div className="mt-2 space-y-1.5">
                {items.slice(0, 3).map((m) => (
                  <button
                    key={m.line}
                    data-line={m.line}
                    data-line-end={m.line}
                    data-ref-label={t('trace.mentionRef')}
                    onClick={() => go('doc', doc.path, { id, line: String(m.line) })}
                    className="block w-full rounded-lg px-2 py-1 text-left text-[0.75rem] leading-snug text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800/60"
                  >
                    {m.section && <span className="mr-1 text-zinc-400">§ {m.section} ·</span>}
                    <Highlight text={m.context} id={id} />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        {visibleGroups.length > 8 && (
          <button onClick={() => setShowAllMentions((v) => !v)} className="mt-3 flex items-center gap-1 text-sm text-violet-500 hover:underline">
            <ChevronDown size={14} className={showAllMentions ? 'rotate-180' : ''} />
            {showAllMentions ? t('trace.seeLess') : t('trace.seeAllDocs', { n: visibleGroups.length })}
          </button>
        )}
      </section>

      {e.listedIn.length > 0 && (
        <section className="mt-10">
          <div className="mb-3 flex items-center gap-2">
            <Rows3 size={16} className="text-violet-500" />
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-500">{t('trace.alsoRow')}</h2>
          </div>
          <div className="space-y-2">
            {e.listedIn.map((l) => (
              <button
                key={l.docPath + l.line}
                onClick={() => go('doc', l.docPath, { id, line: String(l.line) })}
                className="block w-full rounded-xl border border-zinc-200 p-3 text-left text-[0.78rem] hover:border-violet-400/50 dark:border-zinc-800"
              >
                <div className="mb-1 font-medium text-zinc-600 dark:text-zinc-300">{l.docPath}</div>
                <div className="line-clamp-2 text-zinc-500">
                  {Object.entries(l.columns)
                    .map(([k, v]) => `${k}: ${v.replace(/[*`~]/g, '')}`)
                    .join(' · ')}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function Details({ cols }: { cols: [string, string][] }) {
  const t = useT()
  const { model, route } = useStore()
  const total = cols.reduce((n, [, v]) => n + v.length, 0)
  const [open, setOpen] = useState(total < 900)
  if (!model) return null
  return (
    <div className="relative mt-5 rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/40">
      <div className={`grid gap-x-6 gap-y-3 p-4 text-[0.82rem] ${open ? '' : 'max-h-44 overflow-hidden'}`}>
        {cols.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[9rem_1fr] gap-3">
            <div className="pt-0.5 text-[0.7rem] font-semibold uppercase tracking-wide text-zinc-400">{k}</div>
            <div className="leading-relaxed text-zinc-700 dark:text-zinc-300">
              <InlineMd text={v} model={model} docPath={route.arg} />
            </div>
          </div>
        ))}
      </div>
      {!open && (
        <button
          onClick={() => setOpen(true)}
          className="absolute inset-x-0 bottom-0 flex h-16 items-end justify-center rounded-b-xl bg-gradient-to-t from-white pb-2 text-xs font-medium text-violet-500 dark:from-zinc-900"
        >
          {t('trace.fullDetail')}
        </button>
      )}
    </div>
  )
}

function Highlight({ text, id }: { text: string; id: string }) {
  const i = text.indexOf(id)
  if (i < 0) return <>{text}</>
  const start = Math.max(0, i - 110)
  const pre = (start > 0 ? '…' : '') + text.slice(start, i)
  return (
    <>
      {pre}
      <mark className="rounded bg-violet-500/20 px-0.5 font-mono text-violet-600 dark:text-violet-300">{id}</mark>
      {text.slice(i + id.length, i + id.length + 140)}
    </>
  )
}
