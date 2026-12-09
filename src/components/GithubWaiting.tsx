import { GitBranch, Loader2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect } from 'react'
import type { PopupMode } from '../source/github/popup.ts'

const DETAIL: Record<PopupMode, string> = {
  login: 'Autoriza el acceso ahí y volverás aquí automáticamente.',
  install: 'Instala la App y elige qué repos puede leer. Al terminar volverás aquí.',
  manage: 'Elige qué repos puede leer la App y guarda. Si la ventana sigue abierta, ciérrala para volver aquí.',
}

/** Over the app while GitHub is open in the popup. A click outside brings the popup forward: it may be behind. */
export function GithubWaiting({ mode, onFocus, onCancel }: { mode: PopupMode | null; onFocus(): void; onCancel(): void }) {
  const open = mode !== null

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      // only this dialog, not the repo picker under it
      e.stopImmediatePropagation()
      onCancel()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [open, onCancel])

  return (
    <AnimatePresence>
      {mode && (
        <motion.div
          key="gh-waiting"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[60] grid place-items-center bg-zinc-950/60 p-4 backdrop-blur-sm"
          onClick={onFocus}
        >
          <motion.div
            initial={{ y: 8, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 8, scale: 0.98 }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="gh-waiting-title"
            aria-describedby="gh-waiting-body"
            className="flex w-full max-w-sm flex-col items-center rounded-2xl border border-zinc-200 bg-white p-6 text-center shadow-2xl dark:border-zinc-700 dark:bg-zinc-900"
          >
            <div className="relative grid size-14 place-items-center rounded-2xl bg-violet-500/10 ring-1 ring-violet-500/20">
              <GitBranch size={24} className="text-violet-500" />
              <Loader2 size={18} className="absolute -right-1.5 -bottom-1.5 animate-spin rounded-full bg-white text-violet-500 dark:bg-zinc-900" />
            </div>
            <h2 id="gh-waiting-title" className="mt-4 text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Continúa en la ventana de GitHub
            </h2>
            <p id="gh-waiting-body" className="mt-1 text-sm text-zinc-500">
              {DETAIL[mode]}
            </p>
            <div className="mt-5 flex gap-2">
              <button
                onClick={onCancel}
                className="rounded-lg border border-zinc-300 px-3.5 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                Cancelar
              </button>
              <button
                autoFocus
                onClick={onFocus}
                className="rounded-lg bg-violet-600 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-violet-500"
              >
                Ver la ventana
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
