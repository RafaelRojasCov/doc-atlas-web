import { useEffect, useRef, useState } from 'react'
import { INSTALLATIONS_URL, SETUP_URL } from '../source/github/config.ts'
import { startLogin, type OAuthReturn } from '../source/github/oauth.ts'
import { finishPopup, postToApp, type PopupMessage, type PopupMode } from '../source/github/popup.ts'
import { completeSignIn, signInError } from '../source/github/signIn.ts'
import { GithubLoading, type GithubLoadingPhase } from './GithubLoading.tsx'

/** What the GitHub popup shows instead of the app, on its way to GitHub (`start`) and back (`oauth`). */
export function GithubPopup({ start, oauth }: { start: PopupMode | null; oauth: OAuthReturn | null }) {
  const [phase, setPhase] = useState<GithubLoadingPhase>(oauth?.kind === 'code' ? 'signing-in' : 'opening')
  const ran = useRef(false)

  useEffect(() => {
    // runs once: the code is single-use
    if (ran.current) return
    ran.current = true

    const finish = (message: PopupMessage | null) => {
      finishPopup(message)
      // only seen if the browser refuses to close the window
      setPhase('done')
    }

    void (async () => {
      try {
        if (start === 'login') return await startLogin()
        if (start === 'install') return location.replace(SETUP_URL)
        if (start === 'manage') return location.replace(INSTALLATIONS_URL)

        if (oauth?.kind === 'installed') return finish({ type: 'installed' })
        if (oauth?.kind === 'error') return finish({ type: 'error', message: oauth.message })
        // nothing of ours to finish: the app behind notices the window closing
        if (oauth?.kind !== 'code') return finish(null)

        const { needsInstall } = await completeSignIn(oauth)
        if (!needsInstall) return finish({ type: 'signed-in' })
        postToApp({ type: 'installing' })
        setPhase('to-install')
        // a beat to read what comes next
        await new Promise((r) => setTimeout(r, 1200))
        location.assign(SETUP_URL)
      } catch (e) {
        finish({ type: 'error', message: signInError(e) })
      }
    })()
  }, [start, oauth])

  return <GithubLoading phase={phase} />
}
