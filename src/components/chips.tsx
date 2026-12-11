import { AnimatePresence, motion } from 'motion/react'
import { BookOpen, FileText, Ghost } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { expandMatch, familyOf, STATUS_META } from '../core/ids.ts'
import type { EntityStatus } from '../core/types.ts'
import { useT } from '../i18n/react.tsx'
import { useStore } from '../state/store.tsx'

export function useFamilyColor() {
  const { model } = useStore()
  return (id: string) => model?.families.get(familyOf(id))?.color ?? '#a1a1aa'
}

/** Chip for an ID or a range (`DEC-067…DEC-076`). Hover → card; click → trace view. */
export function IdChip({ raw, compact = false, dim = false }: { raw: string; compact?: boolean; dim?: boolean }) {
  const { go, model } = useStore()
  const color = useFamilyColor()(raw)
  const first = expandMatch(raw)[0]
  const e = model?.entities.get(first)
  const superseded = e?.status === 'superseded'
  return (
    <span
      role="link"
      tabIndex={0}
      data-hover-id={raw}
      onKeyDown={(ev) => ev.key === 'Enter' && go('id', first)}
      onClick={(ev) => {
        ev.preventDefault()
        ev.stopPropagation()
        go('id', first)
      }}
      className={`not-prose inline-flex cursor-pointer items-center whitespace-nowrap rounded-md font-mono font-medium ring-1 ring-inset transition hover:brightness-125 ${
        compact ? 'px-1 py-0 text-[0.72rem]' : 'px-1.5 py-px text-[0.78em]'
      } ${superseded ? 'line-through opacity-60' : ''} ${dim ? 'opacity-50' : ''}`}
      style={{ color, backgroundColor: `${color}1a`, ['--tw-ring-color' as string]: `${color}40` }}
    >
      {raw}
    </span>
  )
}

export function StatusBadge({ status, text }: { status: EntityStatus; text?: string }) {
  const m = STATUS_META[status]
  if (status === 'unknown') return null
  return (
    <span title={text} className={`inline-flex items-center rounded-full px-2 py-0.5 text-[0.7rem] font-medium ring-1 ring-inset ${m.cls}`}>
      {m.label}
    </span>
  )
}

export function TermChip({ term, children }: { term: string; children: ReactNode }) {
  return (
    <code data-hover-term={term} className="cursor-help underline decoration-violet-400/50 decoration-dotted underline-offset-4">
      {children}
    </code>
  )
}

/** Single floating hover card for every `[data-hover-id]` / `[data-hover-term]`, including Mermaid SVG nodes. */
export function HoverLayer() {
  const tt = useT()
  const { model } = useStore()
  const [state, setState] = useState<{ kind: 'id' | 'term'; key: string; rect: DOMRect } | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const overCard = useRef(false)

  useEffect(() => {
    const onOver = (ev: MouseEvent) => {
      const el = (ev.target as Element)?.closest?.('[data-hover-id],[data-hover-term]') as HTMLElement | null
      if (!el) return
      window.clearTimeout(timer.current)
      const id = el.getAttribute('data-hover-id')
      const term = el.getAttribute('data-hover-term')
      timer.current = window.setTimeout(
        () => setState({ kind: id ? 'id' : 'term', key: (id ?? term)!, rect: el.getBoundingClientRect() }),
        260,
      )
    }
    const onOut = (ev: MouseEvent) => {
      const el = (ev.target as Element)?.closest?.('[data-hover-id],[data-hover-term]')
      if (!el) return
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => !overCard.current && setState(null), 180)
    }
    const onScroll = () => setState(null)
    document.addEventListener('mouseover', onOver)
    document.addEventListener('mouseout', onOut)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      document.removeEventListener('mouseover', onOver)
      document.removeEventListener('mouseout', onOut)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [])

  let body: ReactNode = null
  if (state && model) {
    if (state.kind === 'id') {
      const ids = expandMatch(state.key)
      const e = model.entities.get(ids[0])
      const fam = model.families.get(familyOf(ids[0]))
      body = (
        <>
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-semibold" style={{ color: fam?.color }}>
              {ids.length > 1 ? state.key : ids[0]}
            </span>
            <span className="text-xs text-zinc-500">{fam?.label}</span>
            {e && <StatusBadge status={e.status} />}
          </div>
          {ids.length > 1 ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {ids.slice(0, 40).map((i) => (
                <span key={i} className="rounded bg-zinc-800 px-1 font-mono text-[0.7rem] text-zinc-300">
                  {i}
                </span>
              ))}
            </div>
          ) : e?.definedIn ? (
            <>
              <p className="mt-1.5 line-clamp-5 text-[0.8rem] leading-snug text-zinc-300">{e.title}</p>
              <p className="mt-2 flex items-center gap-1 text-[0.7rem] text-zinc-500">
                <FileText size={11} /> {e.definedIn}
                {e.section && <span className="truncate">· {e.section}</span>}
              </p>
            </>
          ) : (
            <p className="mt-1.5 flex items-center gap-1 text-xs text-zinc-500">
              <Ghost size={12} /> {tt('chips.undefinedId')}
            </p>
          )}
        </>
      )
    } else {
      const t = model.glossary.get(state.key)
      if (t)
        body = (
          <>
            <div className="flex items-center gap-2">
              <BookOpen size={13} className="text-violet-400" />
              <span className="font-mono text-sm font-semibold text-violet-300">{t.key}</span>
              <span className="truncate text-xs text-zinc-500">{t.aliases.filter((a) => a !== t.key).slice(0, 3).join(' · ')}</span>
            </div>
            <p className="mt-1.5 line-clamp-6 text-[0.8rem] leading-snug text-zinc-300">{t.definition}</p>
          </>
        )
    }
  }

  const pos = state
    ? (() => {
        const w = 360
        const left = Math.min(Math.max(8, state.rect.left), window.innerWidth - w - 8)
        const below = state.rect.bottom + 8
        const top = below + 180 > window.innerHeight ? Math.max(8, state.rect.top - 8 - 170) : below
        return { left, top, width: w }
      })()
    : null

  return (
    <AnimatePresence>
      {state && body && pos && (
        <motion.div
          key={state.key}
          initial={{ opacity: 0, y: 4, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 4, scale: 0.98 }}
          transition={{ duration: 0.12 }}
          onMouseEnter={() => (overCard.current = true)}
          onMouseLeave={() => {
            overCard.current = false
            setState(null)
          }}
          className="fixed z-50 rounded-xl border border-zinc-700/70 bg-zinc-900/95 p-3 text-zinc-100 shadow-2xl backdrop-blur"
          style={pos}
        >
          {body}
        </motion.div>
      )}
    </AnimatePresence>
  )
}
