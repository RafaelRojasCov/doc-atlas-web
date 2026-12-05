import { ArrowUpRight, Network, Workflow } from 'lucide-react'
import { useMemo, useState } from 'react'
import { InlineMd } from '../components/Markdown.tsx'
import { MermaidBlock } from '../components/Mermaid.tsx'
import { graphKind } from '../core/mermaidGraph.ts'
import { FOLDER_LABEL, orderedDiagramDocs } from '../core/queries.ts'
import { useStore } from '../state/store.tsx'

/** Curated, ordered walk through the project's own diagrams: OVERVIEW → C4 → domain → data → API. */
export function ArchitectureView() {
  const { model, go } = useStore()
  const docs = useMemo(() => (model ? orderedDiagramDocs(model) : []), [model])
  const folders = useMemo(() => [...new Set(docs.map((d) => d.folder))], [docs])
  const [folder, setFolder] = useState<string | null>(null)
  if (!model) return null
  const shown = folder ? docs.filter((d) => d.folder === folder) : docs

  return (
    <div className="mx-auto max-w-6xl px-10 py-10">
      <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
        <Network className="text-violet-500" /> Arquitectura
      </h1>
      <p className="mt-1 max-w-3xl text-sm text-zinc-500">
        Los diagramas del proyecto en orden de lectura: visión general, contexto C4, contenedores, dominio, datos y API. Arrastra para mover, ⌘/Ctrl + rueda para hacer zoom, y haz clic en un
        nodo con un ID o con el nombre de un módulo para seguirlo.
      </p>

      <div className="sticky top-0 z-10 -mx-2 mt-5 flex flex-wrap gap-1.5 bg-zinc-50/90 px-2 py-2 backdrop-blur dark:bg-zinc-950/90">
        <Pill active={!folder} onClick={() => setFolder(null)}>
          Todos · {model.diagrams.filter((d) => !model.docs.get(d.docPath)?.isArchive).length}
        </Pill>
        {folders.map((f) => (
          <Pill key={f} active={folder === f} onClick={() => setFolder(f)}>
            {FOLDER_LABEL[f] ?? f} · {docs.filter((d) => d.folder === f).reduce((n, d) => n + d.diagrams.length, 0)}
          </Pill>
        ))}
      </div>

      <div className="mt-4 space-y-10">
        {shown.map((d, i) => (
          <section key={d.path} className="scroll-mt-16" data-ref-doc={d.path}>
            <div className="flex items-start gap-3">
              <span className="mt-1 grid size-7 shrink-0 place-items-center rounded-full bg-violet-500/15 text-xs font-bold text-violet-500">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold">{d.title}</h2>
                  <span className="font-mono text-xs text-zinc-500">{d.path}</span>
                  <button onClick={() => go('doc', d.path)} className="ml-auto flex items-center gap-1 text-xs font-medium text-violet-500 hover:underline">
                    Leer documento <ArrowUpRight size={13} />
                  </button>
                </div>
                {d.header.sourceOf && (
                  <p className="mt-0.5 text-[0.82rem] text-zinc-500">
                    <InlineMd text={d.header.sourceOf} model={model} docPath={d.path} />
                  </p>
                )}
              </div>
            </div>
            <div className="pl-10">
              {d.diagrams.map((g, gi) => (
                <div key={g.line} data-line={g.line} data-line-end={g.line + g.code.split('\n').length + 1} data-ref-kind="diagram">
                  <div className="mt-4 flex items-center gap-3">
                    {g.heading && g.heading !== d.title && (
                      <button onClick={() => go('doc', d.path, { line: String(g.line) })} className="text-sm font-medium text-zinc-600 hover:text-violet-500 dark:text-zinc-300">
                        § {g.heading}
                      </button>
                    )}
                    {graphKind(g.code) && (
                      <button
                        onClick={() => go('canvas', `diagram:${d.path}:${gi}`)}
                        className="ml-auto flex items-center gap-1 text-xs font-medium text-violet-500 hover:underline"
                        title="Reorganiza este diagrama y expórtalo a draw.io"
                      >
                        <Workflow size={13} /> Abrir en lienzo
                      </button>
                    )}
                  </div>
                  <MermaidBlock code={g.code} title={`${d.name} · línea ${g.line}`} height={i < 3 ? 760 : 620} />
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  )
}

export function Pill({ children, active, onClick }: { children: React.ReactNode; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full px-3 py-1 text-xs font-medium transition ${
        active ? 'bg-violet-600 text-white' : 'bg-white text-zinc-600 ring-1 ring-zinc-200 hover:ring-violet-400 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-800'
      }`}
    >
      {children}
    </button>
  )
}
