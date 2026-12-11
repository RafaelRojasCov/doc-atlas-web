import { motion } from 'motion/react'
import { ArrowLeft, ArrowUpRight, Blocks, FileText, Link2 } from 'lucide-react'
import { useMemo } from 'react'
import { IdChip } from '../components/chips.tsx'
import { InlineMd } from '../components/Markdown.tsx'
import { MermaidBlock } from '../components/Mermaid.tsx'
import { CHAIN } from '../core/ids.ts'
import { componentInfo, components, FOLDER_LABEL } from '../core/queries.ts'
import type { Doc } from '../core/types.ts'
import { useT, useTn } from '../i18n/react.tsx'
import { useStore } from '../state/store.tsx'

export function ComponentsView() {
  const { model, route } = useStore()
  const list = useMemo(() => (model ? components(model) : []), [model])
  if (!model) return null
  const current = route.arg ? list.find((d) => d.name.replace(/\.md$/, '') === route.arg) : undefined
  return current ? <ComponentPage doc={current} /> : <ComponentGrid list={list} />
}

function ComponentGrid({ list }: { list: Doc[] }) {
  const t = useT()
  const tn = useTn()
  const { model, go } = useStore()
  const indexDoc = model?.docs.get('domain/README.md')
  if (!model) return null
  return (
    <div className="mx-auto max-w-6xl px-10 py-10">
      <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
        <Blocks className="text-violet-500" /> {t('components.title')}
      </h1>
      <p className="mt-1 max-w-3xl text-sm text-zinc-500">
        {t('components.intro')}
      </p>
      {indexDoc?.diagrams[0] && (
        <div className="mt-4">
          <MermaidBlock code={indexDoc.diagrams[0].code} title={t('components.moduleMap', { path: indexDoc.path })} height={460} />
        </div>
      )}
      <div className="mt-6 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {list.map((d, i) => {
          const fams = new Map<string, number>()
          for (const id of d.mentions) {
            const f = model.entities.get(id)?.family
            if (f) fams.set(f, (fams.get(f) ?? 0) + 1)
          }
          return (
            <motion.button
              key={d.path}
              data-ref-doc={d.path}
              data-ref-label={t('components.componentRef')}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.02, 0.4) }}
              onClick={() => go('components', d.name.replace(/\.md$/, ''))}
              className="group rounded-xl border border-zinc-200 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-violet-400/60 hover:shadow-lg dark:border-zinc-800 dark:bg-zinc-900/40"
            >
              <div className="font-mono text-[0.7rem] font-semibold text-violet-500">{d.name.replace(/\.md$/, '')}</div>
              <div className="mt-0.5 font-semibold leading-snug group-hover:text-violet-500">{d.title}</div>
              {d.header.sourceOf && <p className="mt-1.5 line-clamp-3 text-[0.78rem] leading-snug text-zinc-500">{d.header.sourceOf}</p>}
              <div className="mt-3 flex flex-wrap gap-1">
                {CHAIN.flatMap((c) => c.families)
                  .filter((f) => fams.get(f))
                  .map((f) => (
                    <span
                      key={f}
                      className="rounded px-1.5 py-0.5 font-mono text-[0.62rem]"
                      style={{ color: model.families.get(f)?.color, backgroundColor: `${model.families.get(f)?.color}1a` }}
                    >
                      {f} {fams.get(f)}
                    </span>
                  ))}
                {d.diagrams.length > 0 && <span className="rounded bg-zinc-500/10 px-1.5 py-0.5 text-[0.62rem] text-zinc-500">{tn('components.diagrams', d.diagrams.length)}</span>}
              </div>
            </motion.button>
          )
        })}
      </div>
    </div>
  )
}

function ComponentPage({ doc }: { doc: Doc }) {
  const t = useT()
  const { model, go } = useStore()
  const info = useMemo(() => (model ? componentInfo(model, doc) : null), [model, doc])
  if (!model || !info) return null
  const byFolder = new Map<string, typeof info.relatedDocs>()
  for (const r of info.relatedDocs) (byFolder.get(r.doc.folder) ?? byFolder.set(r.doc.folder, []).get(r.doc.folder)!).push(r)
  const lateral = [...info.idsByFamily.keys()].filter((f) => !CHAIN.some((c) => c.families.includes(f)))

  return (
    <div className="mx-auto max-w-6xl px-10 py-8" data-ref-doc={doc.path} data-ref-label={t('components.componentRef')}>
      <button onClick={() => go('components')} className="flex items-center gap-1 text-xs text-zinc-500 hover:text-violet-500">
        <ArrowLeft size={13} /> {t('components.title')}
      </button>
      <div className="mt-3 flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <div className="font-mono text-sm font-semibold text-violet-500">{info.key}</div>
          <h1 className="text-2xl font-bold tracking-tight">{doc.title}</h1>
          {doc.header.sourceOf && (
            <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-300">
              <InlineMd text={doc.header.sourceOf} model={model} docPath={doc.path} />
            </p>
          )}
        </div>
        <button onClick={() => go('doc', doc.path)} className="flex shrink-0 items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-sm font-medium text-white hover:bg-violet-500">
          {t('components.readDoc')} <ArrowUpRight size={15} />
        </button>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <section className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-zinc-500">{t('components.governing')}</h2>
            {CHAIN.map((c) => {
              const ids = c.families.flatMap((f) => info.idsByFamily.get(f) ?? [])
              if (!ids.length) return null
              return (
                <div key={c.label} className="mb-3 grid grid-cols-[8.5rem_1fr] gap-2">
                  <div className="pt-0.5 text-xs font-medium text-zinc-500">
                    {c.label} <span className="text-zinc-400">({ids.length})</span>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {ids.map((id) => (
                      <IdChip key={id} raw={id} compact dim={model.entities.get(id)?.status === 'superseded'} />
                    ))}
                  </div>
                </div>
              )
            })}
            {lateral.length > 0 && (
              <div className="grid grid-cols-[8.5rem_1fr] gap-2">
                <div className="pt-0.5 text-xs font-medium text-zinc-500">{t('components.lateral')}</div>
                <div className="flex flex-wrap gap-1">
                  {lateral.flatMap((f) => info.idsByFamily.get(f)!).map((id) => (
                    <IdChip key={id} raw={id} compact />
                  ))}
                </div>
              </div>
            )}
          </section>
          {doc.diagrams.map((g) => (
            <div key={g.line}>
              <div className="text-sm font-medium text-zinc-600 dark:text-zinc-300">§ {g.heading}</div>
              <MermaidBlock code={g.code} title={t('components.lineTitle', { name: doc.name, line: g.line })} />
            </div>
          ))}
          <section className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900/40">
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-zinc-500">{t('components.structure')}</h2>
            <div className="columns-2 gap-6 text-[0.8rem]">
              {doc.headings
                .filter((h) => h.level === 2 || h.level === 3)
                .map((h) => (
                  <button
                    key={h.line}
                    onClick={() => go('doc', doc.path, { h: h.slug })}
                    className={`block w-full truncate py-0.5 text-left text-zinc-600 hover:text-violet-500 dark:text-zinc-400 ${h.level === 3 ? 'pl-3 text-zinc-500' : ''}`}
                  >
                    {h.text}
                  </button>
                ))}
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-wider text-zinc-500">
            <Link2 size={14} /> {t('components.whereElse')}
          </h2>
          {[...byFolder.entries()].map(([folder, items]) => (
            <div key={folder}>
              <div className="mb-1 text-xs font-medium text-zinc-400">{FOLDER_LABEL[folder] ?? folder}</div>
              {items.slice(0, 12).map((r) => (
                <button
                  key={r.doc.path}
                  onClick={() => go('doc', r.doc.path)}
                  className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-[0.8rem] hover:bg-zinc-100 dark:hover:bg-zinc-800/60"
                >
                  <FileText size={12} className="shrink-0 text-zinc-400" />
                  <span className="truncate">{r.doc.title}</span>
                  <span className="ml-auto shrink-0 text-[0.65rem] text-zinc-400">{r.reason === 'enlaza' ? t('components.links') : `${r.count}×`}</span>
                </button>
              ))}
            </div>
          ))}
        </aside>
      </div>
    </div>
  )
}
