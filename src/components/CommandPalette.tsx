import Fuse from 'fuse.js'
import { AnimatePresence, motion } from 'motion/react'
import { BookOpen, FileText, Hash, Search } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { familyOf } from '../core/ids.ts'
import { useT } from '../i18n/react.tsx'
import { useStore } from '../state/store.tsx'
import { StatusBadge } from './chips.tsx'

type Item =
  | { kind: 'id'; key: string; label: string; sub: string }
  | { kind: 'doc'; key: string; label: string; sub: string }
  | { kind: 'term'; key: string; label: string; sub: string }

export function CommandPalette() {
  const t = useT()
  const { paletteOpen, setPaletteOpen, model, go } = useStore()
  const [q, setQ] = useState('')
  const [sel, setSel] = useState(0)
  const input = useRef<HTMLInputElement>(null)

  const { fuse, items } = useMemo(() => {
    const items: Item[] = []
    if (model) {
      for (const d of model.docs.values()) items.push({ kind: 'doc', key: d.path, label: d.title, sub: d.path })
      for (const e of model.entities.values()) if (e.definedIn) items.push({ kind: 'id', key: e.id, label: e.id, sub: e.title })
      const seen = new Set<string>()
      for (const t of model.glossary.values()) {
        if (seen.has(t.key)) continue
        seen.add(t.key)
        items.push({ kind: 'term', key: t.key, label: t.aliases.join(' · '), sub: t.definition })
      }
    }
    return {
      items,
      fuse: new Fuse(items, { keys: [{ name: 'label', weight: 3 }, { name: 'key', weight: 3 }, { name: 'sub', weight: 1 }], threshold: 0.34, ignoreLocation: true }),
    }
  }, [model])

  const results = useMemo(() => {
    const s = q.trim()
    if (!s) return items.filter((i) => i.kind === 'doc').slice(0, 12)
    const exact = items.filter((i) => i.kind === 'id' && i.key.toLowerCase() === s.toLowerCase())
    const prefix = items.filter((i) => i.kind === 'id' && i.key.toLowerCase().startsWith(s.toLowerCase()) && !exact.includes(i)).slice(0, 8)
    const fz = fuse.search(s, { limit: 30 }).map((r) => r.item).filter((i) => !exact.includes(i) && !prefix.includes(i))
    return [...exact, ...prefix, ...fz].slice(0, 30)
  }, [q, fuse, items])

  useEffect(() => {
    if (paletteOpen) {
      setQ('')
      setSel(0)
      setTimeout(() => input.current?.focus(), 10)
    }
  }, [paletteOpen])
  useEffect(() => setSel(0), [q])

  const choose = (it: Item) => {
    setPaletteOpen(false)
    if (it.kind === 'doc') go('doc', it.key)
    else if (it.kind === 'id') go('id', it.key)
    else {
      const term = model?.glossary.get(it.key)
      if (term) go('doc', term.docPath, { line: String(term.line) })
    }
  }

  return (
    <AnimatePresence>
      {paletteOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-40 flex items-start justify-center bg-zinc-950/50 pt-[12vh] backdrop-blur-sm"
          onMouseDown={() => setPaletteOpen(false)}
        >
          <motion.div
            initial={{ y: -8, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: -8, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            onMouseDown={(e) => e.stopPropagation()}
            className="w-[640px] max-w-[92vw] overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-700 dark:bg-zinc-900"
          >
            <div className="flex items-center gap-2 border-b border-zinc-200 px-4 dark:border-zinc-800">
              <Search size={16} className="text-zinc-400" />
              <input
                ref={input}
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setPaletteOpen(false)
                  if (e.key === 'ArrowDown') (e.preventDefault(), setSel((s) => Math.min(results.length - 1, s + 1)))
                  if (e.key === 'ArrowUp') (e.preventDefault(), setSel((s) => Math.max(0, s - 1)))
                  if (e.key === 'Enter' && results[sel]) choose(results[sel])
                }}
                placeholder={t('palette.placeholder')}
                className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-zinc-400"
              />
              <kbd className="rounded border border-zinc-300 px-1.5 font-mono text-[0.65rem] text-zinc-400 dark:border-zinc-700">esc</kbd>
            </div>
            <div className="max-h-[56vh] overflow-y-auto p-1.5">
              {results.length === 0 && <div className="p-6 text-center text-sm text-zinc-500">{t('palette.empty')}</div>}
              {results.map((it, i) => {
                const e = it.kind === 'id' ? model?.entities.get(it.key) : undefined
                const color = it.kind === 'id' ? model?.families.get(familyOf(it.key))?.color : undefined
                return (
                  <button
                    key={`${it.kind}:${it.key}`}
                    onMouseEnter={() => setSel(i)}
                    onClick={() => choose(it)}
                    className={`flex w-full items-start gap-3 rounded-lg px-3 py-2 text-left ${i === sel ? 'bg-violet-500/10' : ''}`}
                  >
                    <span className="mt-0.5 text-zinc-400">
                      {it.kind === 'doc' ? <FileText size={15} /> : it.kind === 'id' ? <Hash size={15} style={{ color }} /> : <BookOpen size={15} className="text-violet-400" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className={`truncate text-sm ${it.kind === 'id' ? 'font-mono font-medium' : 'font-medium'}`} style={{ color }}>
                          {it.label}
                        </span>
                        {e && <StatusBadge status={e.status} />}
                      </span>
                      <span className="line-clamp-1 text-xs text-zinc-500">{it.sub}</span>
                    </span>
                  </button>
                )
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
