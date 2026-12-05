import { AnimatePresence, motion } from 'motion/react'
import { Check, ClipboardCopy, Code2, FileText, Hash, Heading, MapPin, TextSelect, Type } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { graphKind } from '../core/mermaidGraph.ts'
import type { Doc, ProjectModel } from '../core/types.ts'
import { docsRootOf } from '../source/index.ts'
import { useStore } from '../state/store.tsx'

/**
 * Right-click «Copiar referencia»: anywhere inside an element marked `data-ref-doc` (a document) whose
 * descendants carry `data-line`/`data-line-end` (1-based source lines), copy the absolute file path,
 * the exact lines, the section and the clicked text, ready to paste into a change request.
 * The browser/webview context menu is disabled everywhere in the app (only this menu exists).
 */

interface Target {
  /** undefined when the click maps to a view, not a document (then absPath is the docs folder) */
  doc?: Doc
  absPath: string
  start?: number
  end?: number
  kind: string
  heading?: string
  section?: string
  id?: string
  nodeLabel?: string
  diagramCode?: string
  selection?: string
  text: string
}

const KIND: Record<string, string> = {
  h1: 'título H1',
  h2: 'título H2',
  h3: 'título H3',
  h4: 'título H4',
  h5: 'título H5',
  h6: 'título H6',
  p: 'párrafo',
  li: 'elemento de lista',
  tr: 'fila de tabla',
  table: 'tabla',
  blockquote: 'cita',
  pre: 'bloque de código',
  dt: 'término',
  dd: 'definición',
}

const clean = (s: string) => s.replace(/\s+/g, ' ').trim()
const clip = (s: string, n = 400) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

function sectionPath(doc: Doc, line: number): string | undefined {
  const chain: { level: number; text: string }[] = []
  for (const h of doc.headings) {
    if (h.line > line) break
    while (chain.length && chain.at(-1)!.level >= h.level) chain.pop()
    chain.push({ level: h.level, text: h.text })
  }
  // the H1 is the document title: keep it only when it's the only heading
  const parts = chain.length > 1 ? chain.filter((c) => c.level > 1) : chain
  return parts.length ? parts.map((c) => c.text).join(' › ') : undefined
}

export function formatRef(t: Target): string {
  const loc = t.start ? `:${t.start}${t.end && t.end !== t.start ? `-${t.end}` : ''}` : ''
  const lines = [`Archivo: ${t.absPath}${loc}`]
  if (t.section) lines.push(`Sección: ${t.section}`)
  const extra = [t.id, t.nodeLabel && `nodo «${t.nodeLabel}»`].filter(Boolean).join(', ')
  lines.push(`Elemento: ${t.kind}${extra ? ` (${extra})` : ''}`)
  const text = t.selection ?? t.text
  if (text) lines.push(`${t.selection ? 'Selección' : 'Texto'}: «${clip(text)}»`)
  return lines.join('\n')
}

const VIEW_LABEL: Record<string, string> = {
  home: 'Inicio',
  doc: 'Lector',
  id: 'Traza',
  arch: 'Arquitectura',
  components: 'Componentes',
  catalog: 'Catálogo de IDs',
  canvas: 'Lienzo',
}

/** Reference for a click outside any marked element: ID chip → its row; else the view's document. */
function fallback(model: ProjectModel, el: Element, view: string, arg: string): { doc?: Doc; line?: number; label: string; id?: string } {
  const entityRef = (id: string | null | undefined) => {
    const e = id ? model.entities.get(id) : undefined
    const doc = e?.definedIn ? model.docs.get(e.definedIn) : undefined
    return doc ? { doc, line: e!.line, label: 'definición del ID', id: id! } : null
  }
  const chip = entityRef(el.closest('[data-hover-id]')?.getAttribute('data-hover-id'))
  if (chip) return chip
  if (view === 'doc' && model.docs.get(arg)) return { doc: model.docs.get(arg), label: 'documento' }
  if (view === 'id') return entityRef(arg) ?? { label: 'vista «Traza»' }
  if (view === 'components' && arg && model.docs.get(`domain/${arg}.md`)) return { doc: model.docs.get(`domain/${arg}.md`), label: 'componente' }
  if (view === 'canvas') {
    if (arg.startsWith('trace:')) return entityRef(arg.slice(6)) ?? { label: 'vista «Lienzo»' }
    const m = /^diagram:(.+):(\d+)$/.exec(arg)
    const path = m ? m[1] : 'domain/README.md'
    const doc = model.docs.get(path)
    const d = m ? doc?.diagrams[Number(m[2])] : doc?.diagrams.find((x) => graphKind(x.code) === 'flowchart')
    if (doc && d) return { doc, line: d.line, label: 'diagrama Mermaid' }
  }
  return { label: `vista «${VIEW_LABEL[view] ?? view}»` }
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const ta = Object.assign(document.createElement('textarea'), { value: text })
    document.body.append(ta)
    ta.select()
    document.execCommand('copy')
    ta.remove()
  }
}

export function RefMenu() {
  const { model, projects, route } = useStore()
  const [root, setRoot] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; t: Target } | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const project = projects.find((p) => p.name === route.project)
  useEffect(() => {
    setRoot(null)
    if (project) docsRootOf(project).then(setRoot, () => setRoot(null))
  }, [project])

  useEffect(() => {
    const onContext = (ev: MouseEvent) => {
      // the right button is reserved for «Copiar referencia»: never show the browser/webview menu
      ev.preventDefault()
      if (!model) return
      const el = (ev.target as Element).closest ? (ev.target as Element) : (ev.target as Node).parentElement
      if (!el) return
      const absOf = (p?: string) => {
        const base = root?.replace(/\/$/, '') ?? route.project
        return p ? `${base}/${p}` : `${base}/`
      }

      let scope = el.closest('[data-ref-doc]')
      const scopedDoc = scope ? model.docs.get(scope.getAttribute('data-ref-doc') ?? '') : undefined
      if (!scopedDoc) scope = null

      if (!scope) {
        // no marked element: fall back to the ID under the cursor, then to what the current view shows
        const fb = fallback(model, el, route.view, route.arg)
        setMenu({
          x: ev.clientX,
          y: ev.clientY,
          t: {
            doc: fb.doc,
            absPath: absOf(fb.doc?.path),
            start: fb.line,
            end: fb.line,
            kind: fb.label,
            section: fb.doc && fb.line ? sectionPath(fb.doc, fb.line) : undefined,
            id: fb.id,
            text: clip(clean(el.textContent ?? ''), 300),
          },
        })
        return
      }
      const doc = scopedDoc!

      const lineEl = el.closest('[data-line]')
      const inScope = lineEl && scope.contains(lineEl) ? lineEl : scope.hasAttribute('data-line') ? scope : null
      let start = Number(inScope?.getAttribute('data-line')) || undefined
      let end = Number(inScope?.getAttribute('data-line-end')) || start
      const tag = inScope?.tagName.toLowerCase() ?? ''
      const diagramEl = el.closest('[data-ref-kind="diagram"]')
      const isDiagram = !!diagramEl && scope.contains(diagramEl)

      // selected text inside the same document widens the line range to the selection
      const sel = window.getSelection()
      let selection: string | undefined
      if (sel && !sel.isCollapsed && sel.rangeCount) {
        const r = sel.getRangeAt(0)
        const a = (r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentElement) as Element | null
        const b = (r.endContainer.nodeType === 1 ? r.endContainer : r.endContainer.parentElement) as Element | null
        if (a && b && scope.contains(a) && scope.contains(b)) {
          selection = clean(sel.toString())
          const s = Number(a.closest('[data-line]')?.getAttribute('data-line'))
          const e = Number(b.closest('[data-line-end]')?.getAttribute('data-line-end'))
          if (s) start = Math.min(start ?? s, s)
          if (e) end = Math.max(end ?? e, e)
        }
      }

      const nodeEl = el.closest('g.node, .node, .react-flow__node')
      const nodeLabel = nodeEl ? clean(nodeEl.textContent ?? '') || undefined : undefined
      const id = el.closest('[data-hover-id]')?.getAttribute('data-hover-id') ?? scope.closest('[data-ref-id]')?.getAttribute('data-ref-id') ?? undefined
      const diagram = isDiagram && start ? doc.diagrams.find((d) => d.line === start || (d.line >= start! && d.line <= (end ?? start!))) : undefined
      const heading = /^h[1-6]$/.test(tag) ? clean(inScope!.textContent ?? '') : undefined
      const text = isDiagram ? (nodeLabel ?? clean(diagram?.code.split('\n')[0] ?? '')) : clean((inScope ?? scope ?? el).textContent ?? '')

      setMenu({
        x: ev.clientX,
        y: ev.clientY,
        t: {
          doc,
          absPath: absOf(doc.path),
          start,
          end,
          kind: isDiagram ? 'diagrama Mermaid' : ((inScope ?? scope).getAttribute('data-ref-label') ?? KIND[tag] ?? 'elemento'),
          heading,
          section: start ? sectionPath(doc, start) : undefined,
          id,
          nodeLabel,
          diagramCode: diagram?.code,
          selection,
          text,
        },
      })
    }
    const close = () => setMenu(null)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    document.addEventListener('contextmenu', onContext)
    window.addEventListener('keydown', onKey)
    window.addEventListener('blur', close)
    document.addEventListener('scroll', close, true)
    return () => {
      document.removeEventListener('contextmenu', onContext)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('blur', close)
      document.removeEventListener('scroll', close, true)
    }
  }, [model, root, route.project, route.view, route.arg])

  const run = async (label: string, text: string) => {
    setMenu(null)
    await copy(text)
    setToast(label)
    setTimeout(() => setToast(null), 1800)
  }

  const t = menu?.t
  const loc = t?.start ? `${t.absPath}:${t.start}${t.end && t.end !== t.start ? `-${t.end}` : ''}` : t?.absPath
  // keep the menu on screen
  const pos = menu && { left: Math.min(menu.x, window.innerWidth - 300), top: Math.min(menu.y, window.innerHeight - 330) }

  return (
    <>
      <AnimatePresence>
        {menu && t && (
          <>
            <div className="fixed inset-0 z-[60]" onMouseDown={() => setMenu(null)} onContextMenu={(e) => (e.preventDefault(), setMenu(null))} />
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.08 }}
              style={pos!}
              className="fixed z-[61] w-[290px] overflow-hidden rounded-xl border border-zinc-200 bg-white p-1 text-sm shadow-2xl dark:border-zinc-700 dark:bg-zinc-900"
            >
              <div className="truncate px-2.5 pb-1 pt-1.5 font-mono text-[0.65rem] text-zinc-500" title={loc}>
                {t.doc?.path ?? 'docs/'}
                {t.start ? `:${t.start}${t.end && t.end !== t.start ? `-${t.end}` : ''}` : ''} · {t.kind}
              </div>
              <Item icon={<ClipboardCopy size={14} />} primary onClick={() => run('Referencia copiada', formatRef(t))}>
                Copiar referencia
              </Item>
              <Item icon={<MapPin size={14} />} onClick={() => run('Ruta y línea copiadas', loc!)}>
                Copiar ruta y línea
              </Item>
              <Item icon={<FileText size={14} />} onClick={() => run('Ruta copiada', t.absPath)}>
                Copiar ruta del archivo
              </Item>
              <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />
              {t.selection && (
                <Item icon={<TextSelect size={14} />} onClick={() => run('Selección copiada', t.selection!)}>
                  Copiar texto seleccionado
                </Item>
              )}
              {t.heading && (
                <Item icon={<Heading size={14} />} onClick={() => run('Título copiado', t.heading!)}>
                  Copiar título
                </Item>
              )}
              {t.id && (
                <Item icon={<Hash size={14} />} onClick={() => run('ID copiado', t.id!)}>
                  Copiar ID <span className="font-mono text-xs text-zinc-500">{t.id}</span>
                </Item>
              )}
              {t.nodeLabel && (
                <Item icon={<Type size={14} />} onClick={() => run('Nodo copiado', t.nodeLabel!)}>
                  Copiar texto del nodo
                </Item>
              )}
              {t.diagramCode && (
                <Item icon={<Code2 size={14} />} onClick={() => run('Código del diagrama copiado', `\`\`\`mermaid\n${t.diagramCode}\n\`\`\``)}>
                  Copiar código del diagrama
                </Item>
              )}
              {!t.heading && !t.diagramCode && !t.nodeLabel && t.text && (
                <Item icon={<Type size={14} />} onClick={() => run('Texto copiado', t.text)}>
                  Copiar texto del elemento
                </Item>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="fixed bottom-5 left-1/2 z-[62] flex -translate-x-1/2 items-center gap-2 rounded-full bg-zinc-900 px-4 py-2 text-xs font-medium text-white shadow-lg dark:bg-zinc-100 dark:text-zinc-900"
          >
            <Check size={14} className="text-emerald-400 dark:text-emerald-600" /> {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

function Item({ icon, children, onClick, primary }: { icon: ReactNode; children: ReactNode; onClick: () => void; primary?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left hover:bg-violet-500/10 ${primary ? 'font-medium text-violet-700 dark:text-violet-300' : 'text-zinc-700 dark:text-zinc-200'}`}
    >
      <span className="text-zinc-400">{icon}</span>
      {children}
    </button>
  )
}
