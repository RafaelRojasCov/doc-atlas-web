import { Search, Table2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { StatusBadge } from '../components/chips.tsx'
import { CHAIN, STATUS_META } from '../core/ids.ts'
import type { Entity, EntityStatus } from '../core/types.ts'
import { useT } from '../i18n/react.tsx'
import { useStore } from '../state/store.tsx'
import { Pill } from './Architecture.tsx'

const PAGE = 150

/** One generic table for every ID family, filterable by family, status, short columns and text. */
export function CatalogView() {
  const t = useT()
  const { model, route, go } = useStore()
  const families = useMemo(() => {
    if (!model) return []
    const counts = new Map<string, number>()
    for (const e of model.entities.values()) if (e.definedIn) counts.set(e.family, (counts.get(e.family) ?? 0) + 1)
    const order = [...CHAIN.flatMap((c) => c.families), ...[...counts.keys()].sort()]
    return [...new Set(order)].filter((f) => counts.get(f)).map((f) => ({ f, n: counts.get(f)! }))
  }, [model])
  const fam = route.params.get('f') ?? families[1]?.f ?? families[0]?.f ?? 'DEC'
  const [status, setStatus] = useState<EntityStatus | null>(null)
  const [q, setQ] = useState('')
  const [facet, setFacet] = useState<Record<string, string>>({})
  const [limit, setLimit] = useState(PAGE)

  const rows = useMemo(() => (model ? [...model.entities.values()].filter((e) => e.family === fam && e.definedIn) : []), [model, fam])
  const statuses = useMemo(() => {
    const m = new Map<EntityStatus, number>()
    for (const e of rows) m.set(e.status, (m.get(e.status) ?? 0) + 1)
    return [...m.entries()].filter(([s]) => s !== 'unknown')
  }, [rows])
  // short categorical columns (Fase, Bloquea, Prioridad, Tamaño…) become facets
  const facets = useMemo(() => {
    const cols = new Map<string, Map<string, number>>()
    for (const e of rows)
      for (const [k, v] of Object.entries(e.columns)) {
        const val = v.replace(/[*`~]/g, '').trim()
        if (!val || val.length > 22) continue
        ;(cols.get(k) ?? cols.set(k, new Map()).get(k)!).set(val, (cols.get(k)!.get(val) ?? 0) + 1)
      }
    return [...cols.entries()]
      .filter(([k, vals]) => vals.size >= 2 && vals.size <= 12 && [...vals.values()].reduce((a, b) => a + b, 0) >= rows.length * 0.6 && !/^(adr|id)$/i.test(k))
      .slice(0, 3)
  }, [rows])

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    return rows
      .filter((e) => !status || e.status === status)
      .filter((e) => Object.entries(facet).every(([k, v]) => !v || (e.columns[k] ?? '').replace(/[*`~]/g, '').trim() === v))
      .filter((e) => !s || e.id.toLowerCase().includes(s) || Object.values(e.columns).some((v) => v.toLowerCase().includes(s)))
      .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }))
  }, [rows, status, facet, q])

  if (!model) return null
  const label = model.families.get(fam)?.label

  return (
    <div className="mx-auto max-w-7xl px-10 py-10">
      <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
        <Table2 className="text-violet-500" /> {t('catalog.title')}
      </h1>
      <p className="mt-1 text-sm text-zinc-500">{t('catalog.intro')}</p>

      <div className="mt-5 flex flex-wrap gap-1.5">
        {families.map(({ f, n }) => (
          <button
            key={f}
            onClick={() => {
              setStatus(null)
              setFacet({})
              setLimit(PAGE)
              go('catalog', '', { f })
            }}
            className={`rounded-lg px-2.5 py-1 font-mono text-xs font-semibold ring-1 transition ${fam === f ? 'ring-2' : 'opacity-70 hover:opacity-100'}`}
            style={{ color: model.families.get(f)?.color, backgroundColor: `${model.families.get(f)?.color}${fam === f ? '26' : '12'}`, ['--tw-ring-color' as string]: `${model.families.get(f)?.color}55` }}
          >
            {f} <span className="font-normal opacity-70">{n}</span>
          </button>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search size={14} className="absolute left-2.5 top-2 text-zinc-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t('catalog.filter', { label: label?.toLowerCase() ?? '' })}
            className="w-72 rounded-lg border border-zinc-200 bg-white py-1.5 pl-8 pr-3 text-sm outline-none focus:border-violet-400 dark:border-zinc-800 dark:bg-zinc-900"
          />
        </div>
        {statuses.length > 1 && (
          <>
            <Pill active={!status} onClick={() => setStatus(null)}>
              {t('catalog.allStatuses')}
            </Pill>
            {statuses.map(([s, n]) => (
              <Pill key={s} active={status === s} onClick={() => setStatus(status === s ? null : s)}>
                {STATUS_META[s].label} · {n}
              </Pill>
            ))}
          </>
        )}
        {facets.map(([k, vals]) => (
          <select
            key={k}
            value={facet[k] ?? ''}
            onChange={(e) => setFacet((f) => ({ ...f, [k]: e.target.value }))}
            className="rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs dark:border-zinc-800 dark:bg-zinc-900"
          >
            <option value="">{t('catalog.facetAll', { k })}</option>
            {[...vals.entries()]
              .sort((a, b) => b[1] - a[1])
              .map(([v, n]) => (
                <option key={v} value={v}>
                  {v} ({n})
                </option>
              ))}
          </select>
        ))}
        <span className="ml-auto text-xs text-zinc-500">{t('catalog.rows', { n: filtered.length })}</span>
      </div>

      <div className="mt-3 overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
        <table className="w-full text-left text-[0.8rem]">
          <thead className="bg-zinc-100 text-[0.68rem] uppercase tracking-wider text-zinc-500 dark:bg-zinc-900">
            <tr>
              <th className="px-3 py-2">ID</th>
              <th className="px-3 py-2">{t('catalog.colDescription')}</th>
              {facets.map(([k]) => (
                <th key={k} className="px-3 py-2">
                  {k}
                </th>
              ))}
              <th className="px-3 py-2">{t('catalog.colStatus')}</th>
              <th className="px-3 py-2 text-right">{t('catalog.colLinks')}</th>
            </tr>
          </thead>
          <tbody>
            {filtered.slice(0, limit).map((e) => (
              <Row key={e.id} e={e} facets={facets.map(([k]) => k)} links={model.neighbors.get(e.id)?.size ?? 0} color={model.families.get(fam)?.color} onClick={() => go('id', e.id)} />
            ))}
          </tbody>
        </table>
        {filtered.length > limit && (
          <button onClick={() => setLimit((l) => l + PAGE)} className="w-full border-t border-zinc-200 py-2 text-sm text-violet-500 hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900">
            {t('catalog.showMore', { n: filtered.length - limit })}
          </button>
        )}
      </div>
    </div>
  )
}

function Row({ e, facets, links, color, onClick }: { e: Entity; facets: string[]; links: number; color?: string; onClick: () => void }) {
  const t = useT()
  return (
    <tr onClick={onClick} data-ref-doc={e.definedIn ?? undefined} data-line={e.line} data-line-end={e.line} data-ref-label={t('catalog.idDefRef')} data-ref-id={e.id} className={`cursor-pointer border-t border-zinc-200 hover:bg-violet-500/5 dark:border-zinc-800/80 ${e.status === 'superseded' ? 'opacity-50' : ''}`}>
      <td className="whitespace-nowrap px-3 py-2 align-top font-mono font-semibold" style={{ color }}>
        {e.id}
      </td>
      <td className="px-3 py-2 align-top text-zinc-700 dark:text-zinc-300">
        <span className="line-clamp-2">{e.title}</span>
        {e.section && <span className="text-[0.68rem] text-zinc-400">{e.section}</span>}
      </td>
      {facets.map((k) => (
        <td key={k} className="whitespace-nowrap px-3 py-2 align-top text-xs text-zinc-500">
          {(e.columns[k] ?? '').replace(/[*`~]/g, '')}
        </td>
      ))}
      <td className="px-3 py-2 align-top">
        <StatusBadge status={e.status} text={e.statusText} />
      </td>
      <td className="px-3 py-2 text-right align-top font-mono text-xs text-zinc-400">{links}</td>
    </tr>
  )
}
