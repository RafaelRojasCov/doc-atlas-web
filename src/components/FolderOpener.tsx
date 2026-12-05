import { AnimatePresence, motion } from 'motion/react'
import { FolderOpen, ShieldCheck, WifiOff } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { addProjectFromFiles, canPickDirectory, openFolder, type ProjectRef } from '../source/index.ts'

const SKIP_KEY = 'doc-atlas:skip-folder-notice'

/**
 * «Abrir carpeta» with a short notice first: the browser's own dialog may say «subir» (upload) even though
 * the files are only read inside the browser. The picker is opened from the notice's button so it keeps
 * the user gesture the browser requires.
 */
export function useFolderOpener(onOpened: (p: ProjectRef) => void | Promise<void>): { open: () => void; ui: ReactNode } {
  const input = useRef<HTMLInputElement>(null)
  const [notice, setNotice] = useState(false)
  const [skip, setSkip] = useState(false)

  const pick = async () => {
    const p = await openFolder(input.current)
    if (p) await onOpened(p)
  }
  const open = () => {
    if (localStorage.getItem(SKIP_KEY) === '1') void pick()
    else setNotice(true)
  }
  const proceed = () => {
    if (skip) localStorage.setItem(SKIP_KEY, '1')
    setNotice(false)
    void pick()
  }

  const ui = (
    <>
      <input
        ref={input}
        type="file"
        className="hidden"
        webkitdirectory=""
        onChange={async (e) => {
          if (!e.target.files) return
          const p = await addProjectFromFiles(e.target.files)
          e.target.value = ''
          if (p) await onOpened(p)
        }}
      />
      <AnimatePresence>
        {notice && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 grid place-items-center bg-zinc-950/60 p-4 backdrop-blur-sm"
            onClick={() => setNotice(false)}
          >
            <motion.div
              initial={{ y: 8, scale: 0.98 }}
              animate={{ y: 0, scale: 1 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-labelledby="folder-notice-title"
              className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 text-left shadow-2xl dark:border-zinc-700 dark:bg-zinc-900"
            >
              <div className="flex items-center gap-2">
                <ShieldCheck size={20} className="text-emerald-500" />
                <h2 id="folder-notice-title" className="text-base font-semibold">
                  Tu carpeta no sale de tu equipo
                </h2>
              </div>
              <p className="mt-3 text-sm text-zinc-600 dark:text-zinc-300">
                {canPickDirectory ? (
                  <>
                    El navegador te preguntará si permites que el sitio <b>vea los archivos</b> de la carpeta.
                  </>
                ) : (
                  <>
                    El navegador te preguntará si quieres <b>«subir»</b> los archivos. Es su texto genérico para cualquier selector de carpetas.
                  </>
                )}{' '}
                Doc Atlas solo los <b>lee dentro del navegador</b>: no se envían a ningún servidor y la app nunca escribe en la carpeta.
              </p>
              <ul className="mt-3 space-y-1.5 text-xs text-zinc-500">
                <li className="flex gap-2">
                  <WifiOff size={14} className="mt-0.5 shrink-0" /> Funciona sin conexión: puedes desconectar internet antes de abrirla.
                </li>
                <li className="flex gap-2">
                  <ShieldCheck size={14} className="mt-0.5 shrink-0" /> Para comprobarlo, abre las herramientas de desarrollo (pestaña Network): no verás tus documentos salir.
                </li>
              </ul>
              <div className="mt-5 flex items-center gap-3">
                <label className="flex items-center gap-1.5 text-xs text-zinc-500">
                  <input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} /> No volver a mostrar
                </label>
                <button onClick={() => setNotice(false)} className="ml-auto rounded-lg px-3 py-1.5 text-sm text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800">
                  Cancelar
                </button>
                <button onClick={proceed} autoFocus className="flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-violet-500">
                  <FolderOpen size={15} /> Elegir carpeta
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
  return { open, ui }
}
