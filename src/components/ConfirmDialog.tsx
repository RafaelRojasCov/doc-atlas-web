import { TriangleAlert } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useT } from '../i18n/react.tsx'

interface Props {
  open: boolean
  title: string
  children: ReactNode
  confirmLabel: string
  cancelLabel?: string
  /** `danger`: the action deletes something and cannot be undone */
  tone?: 'danger' | 'default'
  onConfirm(): void
  onCancel(): void
}

/** In-app replacement for window.confirm: Escape or a click outside cancels, and focus starts on «Cancelar». */
export function ConfirmDialog({ open, title, children, confirmLabel, cancelLabel, tone = 'default', onConfirm, onCancel }: Props) {
  const t = useT()
  const id = useId()

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onCancel()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onCancel])

  const danger = tone === 'danger'
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="confirm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 grid place-items-center bg-zinc-950/60 p-4 backdrop-blur-sm"
          onClick={onCancel}
        >
          <motion.div
            initial={{ y: 8, scale: 0.98 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: 8, scale: 0.98 }}
            onClick={(e) => e.stopPropagation()}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby={`${id}-title`}
            aria-describedby={`${id}-body`}
            className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-5 text-left shadow-2xl dark:border-zinc-700 dark:bg-zinc-900"
          >
            <div className="flex gap-3">
              {danger && (
                <div className="grid size-9 shrink-0 place-items-center rounded-full bg-red-500/10 ring-1 ring-red-500/20">
                  <TriangleAlert size={17} className="text-red-600 dark:text-red-400" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <h2 id={`${id}-title`} className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
                  {title}
                </h2>
                <div id={`${id}-body`} className="mt-1.5 space-y-2 text-sm text-zinc-600 dark:text-zinc-400">
                  {children}
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                autoFocus
                onClick={onCancel}
                className="rounded-lg border border-zinc-300 px-3.5 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
              >
                {cancelLabel ?? t('confirm.cancel')}
              </button>
              <button
                onClick={onConfirm}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-medium text-white ${danger ? 'bg-red-600 hover:bg-red-500' : 'bg-violet-600 hover:bg-violet-500'}`}
              >
                {confirmLabel}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  )
}
