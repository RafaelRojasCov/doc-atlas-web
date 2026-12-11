import { AnimatePresence, motion } from 'motion/react'
import { Code2, Maximize2, Minus, Plus, RotateCcw, TriangleAlert, X } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { docForLabel } from '../core/queries.ts'
import { scanIds } from '../core/indexer.ts'
import { repairMermaid } from '../core/mermaidFix.ts'
import { tr } from '../i18n/index.ts'
import { useT } from '../i18n/react.tsx'
import { useStore } from '../state/store.tsx'

let mermaidPromise: Promise<typeof import('mermaid').default> | null = null
let lastTheme = ''
let seq = 0
// mermaid.render is not re-entrant: serialize
let queue: Promise<unknown> = Promise.resolve()

async function getMermaid(theme: 'dark' | 'light') {
  mermaidPromise ??= import('mermaid').then((m) => m.default)
  const mermaid = await mermaidPromise
  if (lastTheme !== theme) {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: theme === 'dark' ? 'dark' : 'default',
      fontFamily: 'Inter, ui-sans-serif, system-ui',
      flowchart: { htmlLabels: true, curve: 'basis' },
      themeVariables: theme === 'dark' ? { background: 'transparent', primaryColor: '#27272a', lineColor: '#71717a' } : {},
    })
    lastTheme = theme
  }
  return mermaid
}

/** Renders the diagram; if the source has a syntax slip, retries with a lenient repair. */
function renderSvg(code: string, theme: 'dark' | 'light'): Promise<{ svg: string; repaired: string | null }> {
  const job = queue.then(async () => {
    const mermaid = await getMermaid(theme)
    try {
      await mermaid.parse(code)
      const { svg } = await mermaid.render(`da-mmd-${++seq}`, code)
      return { svg, repaired: null }
    } catch (e) {
      const fixed = repairMermaid(code)
      if (fixed === code) throw e
      const { svg } = await mermaid.render(`da-mmd-${++seq}`, fixed)
      return { svg, repaired: String((e as Error)?.message ?? e).split('\n').slice(0, 3).join(' ') }
    }
  })
  queue = job.catch(() => undefined)
  return job
}

/** Lazily rendered Mermaid diagram with zoom/pan and clickable IDs/components. */
export function MermaidBlock({ code, title, height = 640 }: { code: string; title?: string; height?: number }) {
  const t = useT()
  const { theme } = useStore()
  const host = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  const [svg, setSvg] = useState<string | null>(null)
  const [repaired, setRepaired] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [full, setFull] = useState(false)
  const [showCode, setShowCode] = useState(false)

  useEffect(() => {
    const el = host.current
    if (!el) return
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && (setVisible(true), io.disconnect()), { rootMargin: '400px' })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!visible) return
    let off = false
    renderSvg(code, theme)
      .then((r) => !off && (setSvg(r.svg), setRepaired(r.repaired), setErr(null)))
      .catch((e) => !off && setErr(String(e?.message ?? e)))
    return () => {
      off = true
    }
  }, [visible, code, theme])

  return (
    <div ref={host} className="not-prose my-5 overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900/60">
      <div className="flex items-center gap-2 border-b border-zinc-200 px-3 py-1.5 text-xs text-zinc-500 dark:border-zinc-800">
        <span className="font-medium uppercase tracking-wide text-violet-500">mermaid</span>
        {title && <span className="truncate">{title}</span>}
        {repaired && (
          <span title={t('mermaid.repairedTitle', { error: repaired })} className="flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-500">
            <TriangleAlert size={11} /> {t('mermaid.repaired')}
          </span>
        )}
        <div className="ml-auto flex items-center gap-1">
          <IconBtn title={t('mermaid.viewCode')} onClick={() => setShowCode((v) => !v)} active={showCode}>
            <Code2 size={14} />
          </IconBtn>
          <IconBtn title={t('mermaid.fullscreen')} onClick={() => setFull(true)}>
            <Maximize2 size={14} />
          </IconBtn>
        </div>
      </div>
      {showCode && <pre className="max-h-72 overflow-auto bg-zinc-950 p-3 font-mono text-xs text-zinc-300">{code}</pre>}
      {err ? (
        <div className="p-4 text-sm text-rose-400">
          {t('mermaid.renderFailed')} <span className="font-mono text-xs">{err.split('\n')[0]}</span>
          <pre className="mt-2 max-h-60 overflow-auto rounded bg-zinc-950 p-2 font-mono text-xs text-zinc-400">{code}</pre>
        </div>
      ) : svg ? (
        <ZoomPan svg={svg} height={height} />
      ) : (
        <div className="flex animate-pulse items-center justify-center text-xs text-zinc-500" style={{ height: 160 }}>
          {t('mermaid.drawing')}
        </div>
      )}
      {full && svg &&
        createPortal(
          <AnimatePresence>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="fixed inset-0 z-40 flex flex-col bg-zinc-950/90 p-6 backdrop-blur"
              onKeyDown={(e) => e.key === 'Escape' && setFull(false)}
            >
              <div className="mb-3 flex items-center text-sm text-zinc-300">
                <span className="truncate">{title}</span>
                <button className="ml-auto rounded-lg p-1.5 hover:bg-zinc-800" onClick={() => setFull(false)} title={t('mermaid.closeEsc')}>
                  <X size={18} />
                </button>
              </div>
              <div className="flex-1 overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900">
                <ZoomPan svg={svg} height="100%" fit onEscape={() => setFull(false)} />
              </div>
            </motion.div>
          </AnimatePresence>,
          document.body,
        )}
    </div>
  )
}

function IconBtn({ children, onClick, title, active }: { children: ReactNode; onClick: () => void; title: string; active?: boolean }) {
  return (
    <button
      title={title}
      onClick={onClick}
      className={`rounded-md p-1 transition hover:bg-zinc-200 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100 ${active ? 'text-violet-500' : ''}`}
    >
      {children}
    </button>
  )
}

function ZoomPan({ svg, height, fit = true, onEscape }: { svg: string; height: number | string; fit?: boolean; onEscape?: () => void }) {
  const tt = useT()
  const { model, go } = useStore()
  // inline: adapt the box height to the diagram's aspect ratio (capped by `height`)
  const [autoH, setAutoH] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [t, setT] = useState({ x: 0, y: 0, k: 1 })
  const drag = useRef<{ x: number; y: number; ox: number; oy: number; moved: boolean } | null>(null)

  const fitView = () => {
    const b = box.current
    const s = inner.current?.querySelector('svg')
    if (!b || !s) return
    const vb = s.viewBox.baseVal
    const w = vb?.width || s.getBoundingClientRect().width
    const h = vb?.height || s.getBoundingClientRect().height
    s.setAttribute('width', String(w))
    s.setAttribute('height', String(h))
    s.style.maxWidth = 'none'
    let bh = b.clientHeight
    if (typeof height === 'number') {
      const want = Math.round(Math.min(height, Math.max(220, (b.clientWidth * h) / w + 24)))
      if (want !== autoH) setAutoH(want)
      bh = want
    }
    const k = Math.min(b.clientWidth / w, bh / h, 1.6) * 0.94
    setT({ k, x: (b.clientWidth - w * k) / 2, y: (bh - h * k) / 2 })
  }

  // inject + decorate
  useEffect(() => {
    const el = inner.current
    if (!el) return
    el.innerHTML = svg
    if (model) decorate(el, model, go)
    if (fit) requestAnimationFrame(fitView)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [svg, model])

  useEffect(() => {
    const b = box.current
    if (!b) return
    const onWheel = (e: WheelEvent) => {
      // inline: let the page scroll unless pinching / ⌘/Ctrl; fullscreen: wheel always zooms
      if (!onEscape && !e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      const r = b.getBoundingClientRect()
      const mx = e.clientX - r.left
      const my = e.clientY - r.top
      setT((p) => {
        const k = Math.min(6, Math.max(0.15, p.k * Math.exp(-e.deltaY * 0.0022)))
        return { k, x: mx - ((mx - p.x) * k) / p.k, y: my - ((my - p.y) * k) / p.k }
      })
    }
    b.addEventListener('wheel', onWheel, { passive: false })
    return () => b.removeEventListener('wheel', onWheel)
  }, [onEscape])

  useEffect(() => {
    if (!onEscape) return
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onEscape()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onEscape])

  const zoom = (f: number) => {
    const b = box.current!
    const mx = b.clientWidth / 2
    const my = b.clientHeight / 2
    setT((p) => {
      const k = Math.min(6, Math.max(0.15, p.k * f))
      return { k, x: mx - ((mx - p.x) * k) / p.k, y: my - ((my - p.y) * k) / p.k }
    })
  }

  const onDown = (e: RPointerEvent) => {
    if ((e.target as Element).closest('.da-click')) return
    drag.current = { x: e.clientX, y: e.clientY, ox: t.x, oy: t.y, moved: false }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const onMove = (e: RPointerEvent) => {
    const d = drag.current
    if (!d) return
    d.moved = true
    setT((p) => ({ ...p, x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y }))
  }

  return (
    <div
      ref={box}
      className="mermaid-host relative cursor-grab touch-none select-none overflow-hidden active:cursor-grabbing"
      style={{ height: autoH ?? height }}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={() => (drag.current = null)}
      onDoubleClick={fitView}
    >
      <div ref={inner} style={{ transform: `translate(${t.x}px, ${t.y}px) scale(${t.k})`, transformOrigin: '0 0' }} className="absolute left-0 top-0" />
      <div className="absolute bottom-2 right-2 flex items-center gap-0.5 rounded-lg border border-zinc-200 bg-white/90 p-0.5 text-zinc-600 shadow-sm dark:border-zinc-700 dark:bg-zinc-900/90 dark:text-zinc-300">
        <IconBtn title={tt('mermaid.zoomOut')} onClick={() => zoom(1 / 1.25)}>
          <Minus size={14} />
        </IconBtn>
        <span className="w-10 text-center font-mono text-[0.68rem]">{Math.round(t.k * 100)}%</span>
        <IconBtn title={tt('mermaid.zoomIn')} onClick={() => zoom(1.25)}>
          <Plus size={14} />
        </IconBtn>
        <IconBtn title={tt('mermaid.fit')} onClick={fitView}>
          <RotateCcw size={14} />
        </IconBtn>
      </div>
      <div className="pointer-events-none absolute bottom-2 left-3 text-[0.65rem] text-zinc-400">{tt('mermaid.hint')}</div>
    </div>
  )
}

/** Make nodes clickable: IDs → trace view, labels naming a domain module → its component page. */
function decorate(el: HTMLElement, model: NonNullable<ReturnType<typeof useStore>['model']>, go: ReturnType<typeof useStore>['go']) {
  const nodes = el.querySelectorAll<SVGGElement>('g.node, g.cluster, g.actor, g[id^="entity"], g.classGroup')
  nodes.forEach((g) => {
    const label = (g.textContent ?? '').replace(/\s+/g, ' ').trim()
    if (!label) return
    const ids = scanIds(label, model.idRegex).filter((i) => model.entities.has(i))
    const doc = docForLabel(model, label)
    if (!ids.length && !doc) return
    g.classList.add('da-click')
    if (ids.length) g.setAttribute('data-hover-id', ids[0])
    g.addEventListener('click', (e) => {
      e.stopPropagation()
      if (doc && !ids.length) go('components', doc.name.replace(/\.md$/, ''))
      else go('id', ids[0])
    })
    const t = document.createElementNS('http://www.w3.org/2000/svg', 'title')
    t.textContent = doc && !ids.length ? tr('mermaid.openComponent', { name: doc.name.replace(/\.md$/, '') }) : tr('mermaid.viewTrace', { id: ids[0] })
    g.prepend(t)
  })
}
