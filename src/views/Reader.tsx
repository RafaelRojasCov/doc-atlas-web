import { motion } from 'motion/react'
import { ArrowLeft, ArrowRight, Compass, Database, FileQuestion, ListTree, Quote, Workflow } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { InlineMd, Markdown } from '../components/Markdown.tsx'
import { FOLDER_LABEL, headerLine } from '../core/queries.ts'
import { useT, useTn } from '../i18n/react.tsx'
import { useStore } from '../state/store.tsx'

export function ReaderView() {
  const t = useT()
  const tn = useTn()
  const { model, route, go, sequence, markVisited } = useStore()
  const doc = model?.docs.get(route.arg)
  const article = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (doc) markVisited(doc.path)
  }, [doc, markVisited])

  // scroll to ?h=slug, ?line=N (nearest heading) or ?id=XXX (first chip, flashed)
  useEffect(() => {
    if (!doc) return
    const h = route.params.get('h')
    const line = Number(route.params.get('line') ?? 0)
    const id = route.params.get('id')
    const t = setTimeout(() => {
      let el: Element | null = null
      if (id) {
        const chips = [...(article.current?.querySelectorAll(`[data-hover-id]`) ?? [])]
        el = chips.find((c) => c.getAttribute('data-hover-id') === id) ?? chips.find((c) => (c.getAttribute('data-hover-id') ?? '').startsWith(id)) ?? null
        if (el && line) {
          // prefer the chip closest to the mention's section
          const heading = [...doc.headings].reverse().find((x) => x.line <= line)
          const sec = heading && document.getElementById(heading.slug)
          if (sec) {
            const after = chips.find((c) => c.getAttribute('data-hover-id') === id && sec.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING)
            if (after) el = after
          }
        }
        const row = el?.closest('tr')
        if (row) el = row
      } else if (h) el = document.getElementById(decodeURIComponent(h))
      else if (line) {
        const heading = [...doc.headings].reverse().find((x) => x.line <= line)
        if (heading) el = document.getElementById(heading.slug)
      }
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
        el.classList.add('flash')
        setTimeout(() => el?.classList.remove('flash'), 3000)
      }
    }, 120)
    return () => clearTimeout(t)
  }, [doc, route.params])

  const tourPos = useMemo(() => sequence.findIndex((s) => s.path === route.arg), [sequence, route.arg])
  if (!model) return null
  if (!doc)
    return (
      <div className="m-10 flex items-center gap-2 text-zinc-500">
        <FileQuestion size={18} /> {t('reader.notFound', { path: route.arg })}
      </div>
    )

  const toc = doc.headings.filter((h) => h.level >= 2 && h.level <= 3)
  const prev = tourPos > 0 ? sequence[tourPos - 1] : null
  const next = tourPos >= 0 && tourPos < sequence.length - 1 ? sequence[tourPos + 1] : null
  const step = tourPos >= 0 ? sequence[tourPos].step : null

  return (
    <div className="flex">
      <div className="min-w-0 flex-1 px-10 py-8">
        {step && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="sticky top-3 z-20 mx-auto mb-6 flex max-w-4xl items-center gap-3 rounded-xl border border-violet-500/25 bg-white/85 px-4 py-2.5 shadow-lg backdrop-blur dark:bg-zinc-900/85"
          >
            <Compass size={16} className="shrink-0 text-violet-500" />
            <div className="min-w-0 flex-1">
              <div className="text-[0.68rem] font-semibold uppercase tracking-wider text-violet-500">
                {t('reader.guided', { n: step.n, total: Math.max(...sequence.map((s) => s.step.n)), pos: tourPos + 1, len: sequence.length })}
              </div>
              <div className="truncate text-sm">
                <b>{step.title}.</b> <span className="text-zinc-500">{step.why}</span>
              </div>
            </div>
            <div className="flex shrink-0 gap-1">
              <TourBtn disabled={!prev} onClick={() => prev && go('doc', prev.path)} title={prev?.path}>
                <ArrowLeft size={14} /> {t('reader.prev')}
              </TourBtn>
              <TourBtn primary disabled={!next} onClick={() => next && go('doc', next.path)} title={next?.path}>
                {t('reader.next')} <ArrowRight size={14} />
              </TourBtn>
            </div>
          </motion.div>
        )}

        <div className="mx-auto max-w-4xl" data-ref-doc={doc.path}>
          <div className="mb-2 flex items-center gap-2 text-xs text-zinc-500">
            <span>{FOLDER_LABEL[doc.folder] ?? doc.folder}</span>
            <span>/</span>
            <span className="font-mono">{doc.name}</span>
            {doc.isArchive && <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-500">{t('reader.archived')}</span>}
          </div>

          {(doc.header.sourceOf || doc.header.status || doc.header.refs) && (
            <div className="mb-6 grid gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-[0.82rem] dark:border-zinc-800 dark:bg-zinc-900/50">
              {doc.header.sourceOf && (
                <HeaderLine icon={<Database size={13} />} label={t('reader.sourceOf')} line={headerLine(doc.text, /fuente de verdad|source of truth/i)}>
                  <InlineMd text={doc.header.sourceOf} model={model} docPath={doc.path} />
                </HeaderLine>
              )}
              {doc.header.status && (
                <HeaderLine icon={<Workflow size={13} />} label={t('reader.status')} line={headerLine(doc.text, /^>\s*\**(estado|status)/i)}>
                  <span className="line-clamp-3 hover:line-clamp-none">
                    <InlineMd text={doc.header.status} model={model} docPath={doc.path} />
                  </span>
                </HeaderLine>
              )}
              {doc.header.refs && (
                <HeaderLine icon={<Quote size={13} />} label={t('reader.refs')} line={headerLine(doc.text, /^>\s*\**(referencias|references)/i)}>
                  <span className="leading-7">
                    <InlineMd text={doc.header.refs} model={model} docPath={doc.path} />
                  </span>
                </HeaderLine>
              )}
            </div>
          )}

          <article ref={article} className="prose prose-zinc max-w-none dark:prose-invert prose-headings:scroll-mt-24 prose-a:text-violet-600 dark:prose-a:text-violet-300">
            <Markdown text={stripHeader(doc.text)} docPath={doc.path} model={model} />
          </article>
        </div>
      </div>

      {toc.length > 2 && (
        <aside className="sticky top-0 hidden h-screen w-60 shrink-0 overflow-y-auto border-l border-zinc-200 px-4 py-8 xl:block dark:border-zinc-800/80">
          <div className="mb-2 flex items-center gap-1.5 text-[0.65rem] font-semibold uppercase tracking-wider text-zinc-400">
            <ListTree size={12} /> {t('reader.onThisDoc')}
          </div>
          {toc.map((h) => (
            <a
              key={h.slug + h.line}
              href="#"
              onClick={(e) => {
                e.preventDefault()
                document.getElementById(h.slug)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }}
              className={`block truncate py-0.5 text-[0.75rem] text-zinc-500 hover:text-violet-500 ${h.level === 3 ? 'pl-3' : ''}`}
              title={h.text}
            >
              {h.text}
            </a>
          ))}
          {doc.diagrams.length > 0 && <div className="mt-4 text-[0.7rem] text-zinc-500">{tn('reader.diagrams', doc.diagrams.length)}</div>}
        </aside>
      )}
    </div>
  )
}

/** Remove the top blockquote header (rendered separately as a card). */
function stripHeader(text: string) {
  const lines = text.split('\n')
  let i = 0
  while (i < lines.length && !lines[i].startsWith('>') && i < 6) i++
  if (i >= lines.length || i >= 6) return text
  const start = i
  while (i < lines.length && lines[i].startsWith('>')) i++
  const block = lines.slice(start, i).join(' ')
  if (!/fuente de verdad|estado|referencias/i.test(block)) return text
  // blank the header instead of removing it, so rendered elements keep their source line numbers
  return [...lines.slice(0, start), ...lines.slice(start, i).map(() => ''), ...lines.slice(i)].join('\n')
}

function HeaderLine({ icon, label, line, children }: { icon: React.ReactNode; label: string; line?: number; children: React.ReactNode }) {
  const t = useT()
  return (
    <div className="flex gap-3" data-line={line} data-line-end={line} data-ref-label={t('reader.headerRef')}>
      <div className="flex w-40 shrink-0 items-center gap-1.5 self-start pt-0.5 text-[0.7rem] font-semibold uppercase tracking-wide text-zinc-400">
        {icon} {label}
      </div>
      <div className="min-w-0 flex-1 text-zinc-700 dark:text-zinc-300">{children}</div>
    </div>
  )
}

function TourBtn({ children, onClick, disabled, primary, title }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; primary?: boolean; title?: string }) {
  return (
    <button
      title={title}
      disabled={disabled}
      onClick={onClick}
      className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition disabled:opacity-30 ${
        primary ? 'bg-violet-600 text-white hover:bg-violet-500' : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800'
      }`}
    >
      {children}
    </button>
  )
}
