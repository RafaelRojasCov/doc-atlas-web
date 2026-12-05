import { BookOpenCheck, Clapperboard, FolderOpen, Lock, Sparkles } from 'lucide-react'
import { useFolderOpener } from '../components/FolderOpener.tsx'
import { canPickDirectory, DEMO, ensureAccess } from '../source/index.ts'
import { hrefFor, useStore } from '../state/store.tsx'

export const SKILL_URL = 'https://github.com/RafaelRojasCov/discovery-architecture-skill'

export function Welcome() {
  const { refreshProjects, goProject, projects } = useStore()
  const recent = projects.filter((p) => p.kind !== 'demo')
  const folder = useFolderOpener(async (p) => {
    await refreshProjects()
    goProject(p.name)
  })

  return (
    <div className="flex min-h-[80vh] flex-col items-center justify-center px-6 text-center">
      <div className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-violet-500 to-amber-400 text-2xl font-bold text-white shadow-xl">A</div>
      <h1 className="mt-5 text-2xl font-bold">Doc Atlas</h1>
      <p className="mt-2 max-w-lg text-sm text-zinc-500">
        Navega la documentación de Discovery &amp; Architecture de un proyecto: decisiones, reglas, requerimientos, ADR, backlog y criterios de aceptación, con trazabilidad entre IDs, diagramas y
        un lienzo editable. Abre una carpeta con <code>docs/README.md</code> (o la propia carpeta <code>docs/</code>).
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <button onClick={folder.open} className="flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500">
          <FolderOpen size={16} /> Abrir carpeta
        </button>
        <button
          onClick={() => goProject(DEMO)}
          className="flex items-center gap-2 rounded-xl border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
        >
          <Sparkles size={16} /> Ver proyecto de ejemplo
        </button>
        <button
          onClick={() => (location.hash = hrefFor(DEMO, 'tour'))}
          className="flex items-center gap-2 rounded-xl border border-zinc-300 px-4 py-2 text-sm font-medium hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800"
        >
          <Clapperboard size={16} /> Recorrido de ejemplo
        </button>
      </div>

      {recent.length > 0 && (
        <div className="mt-6 w-full max-w-sm text-left">
          <div className="mb-1 text-[0.7rem] font-semibold uppercase tracking-wider text-zinc-500">Carpetas recientes</div>
          {recent.map((p) => (
            <button
              key={p.name}
              onClick={async () => {
                if (await ensureAccess(p)) goProject(p.name)
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <FolderOpen size={14} className="text-violet-400" />
              <span className="font-medium">{p.name}</span>
              <span className="ml-auto truncate text-[0.68rem] text-zinc-500">{p.root}</span>
            </button>
          ))}
        </div>
      )}

      <div className="mt-8 grid max-w-2xl gap-3 text-left text-xs text-zinc-500 sm:grid-cols-2">
        <div className="flex gap-2 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
          <Lock size={15} className="mt-0.5 shrink-0 text-emerald-500" />
          <span>
            Todo ocurre en tu navegador: los archivos se leen localmente y no se suben a ningún servidor, aunque el diálogo del navegador diga «subir». Funciona sin conexión y nunca escribe en la carpeta.
            {!canPickDirectory && ' En este navegador la carpeta se olvida al cerrar la pestaña (Chrome y Edge la recuerdan).'}
          </span>
        </div>
        <div className="flex gap-2 rounded-xl border border-zinc-200 p-3 dark:border-zinc-800">
          <BookOpenCheck size={15} className="mt-0.5 shrink-0 text-amber-500" />
          <span>
            Pensada para la documentación que genera el skill{' '}
            <a href={SKILL_URL} target="_blank" rel="noreferrer" className="text-violet-500 underline">
              discovery-architecture
            </a>{' '}
            (IDs F§, DEC, BR, FR, NFR, ADR, BL, AC…), pero abre cualquier carpeta de Markdown.
          </span>
        </div>
      </div>

      {folder.ui}
    </div>
  )
}
