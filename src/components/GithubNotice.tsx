import { GitBranch, Info, X } from 'lucide-react'
import { REVOKE_URL } from '../source/github/disconnect.ts'
import { useGithub } from '../state/github.tsx'

/** The GitHub provider's notice: sign-in errors, expiry (with «Entrar con GitHub») and the post-disconnect revoke link. */
export function GithubNotice({ className = '' }: { className?: string }) {
  const { enabled, notice, noticeKind, dismissNotice, login, busy } = useGithub()
  if (!enabled || !notice) return null
  return (
    <div role="status" className={`flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-left text-xs text-amber-700 dark:text-amber-300 ${className}`}>
      <Info size={14} className="mt-px shrink-0" />
      <div className="min-w-0 flex-1">
        {noticeKind === 'disconnected' ? (
          <>
            GitHub desconectado. Para revocar el acceso de la App,{' '}
            <a href={REVOKE_URL} target="_blank" rel="noreferrer" className="underline">
              ve a la configuración de GitHub
            </a>
            .
          </>
        ) : (
          notice
        )}
        {noticeKind === 'expired' && (
          <button
            onClick={login}
            disabled={busy}
            className="mt-1.5 flex items-center gap-1.5 rounded-md bg-violet-600 px-2 py-1 font-medium text-white hover:bg-violet-500 disabled:opacity-60"
          >
            <GitBranch size={12} /> Entrar con GitHub
          </button>
        )}
      </div>
      <button title="Cerrar aviso" onClick={dismissNotice} className="shrink-0 rounded p-0.5 hover:bg-amber-500/20">
        <X size={13} />
      </button>
    </div>
  )
}
