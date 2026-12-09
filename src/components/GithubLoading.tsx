import { GitBranch, Loader2 } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'

/** `signing-in`: finishing the sign-in GitHub sent us back from · `to-install`: leaving for GitHub to install the App */
export type GithubLoadingPhase = 'signing-in' | 'to-install'

const TEXT: Record<GithubLoadingPhase, { title: string; detail: string }> = {
  'signing-in': { title: 'Conectando con GitHub…', detail: 'Verificando tu cuenta.' },
  'to-install': {
    title: 'Falta elegir tus repos',
    detail: 'Te llevamos a GitHub para instalar la App y elegir qué repos puede leer.',
  },
}

/** Full-screen wait between GitHub's authorization and what comes next (the app, or installing the App). */
export function GithubLoading({ phase }: { phase: GithubLoadingPhase | null }) {
  return (
    <AnimatePresence>
      {phase && (
        <motion.div
          key="gh-loading"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-[60] grid place-items-center bg-white/90 p-6 backdrop-blur-sm dark:bg-zinc-950/90"
        >
          <div className="flex max-w-sm flex-col items-center text-center">
            <div className="relative grid size-14 place-items-center rounded-2xl bg-violet-500/10 ring-1 ring-violet-500/20">
              <GitBranch size={24} className="text-violet-500" />
              <Loader2 size={18} className="absolute -right-1.5 -bottom-1.5 animate-spin rounded-full bg-white text-violet-500 dark:bg-zinc-950" />
            </div>
            <motion.div key={phase} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="mt-4">
              <p className="text-base font-semibold text-zinc-900 dark:text-zinc-100">{TEXT[phase].title}</p>
              <p className="mt-1 text-sm text-zinc-500">{TEXT[phase].detail}</p>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
