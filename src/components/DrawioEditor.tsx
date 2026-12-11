import { motion } from 'motion/react'
import { Globe, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { tr } from '../i18n/index.ts'
import { useLang, useT } from '../i18n/react.tsx'

const ORIGIN = 'https://embed.diagrams.net'

/**
 * draw.io editor through its embed protocol (postMessage, proto=json). The diagram comes in as XML and
 * every save goes back to `onSave`; the caller decides where it is stored (the browser; the project's docs/ only when the user then asks to save to the folder or open a pull request).
 */
export function DrawioEditor({ xml, title, dark, savedTo, onSave, onClose }: {
  xml: string
  title: string
  dark: boolean
  savedTo: string
  onSave: (xml: string) => Promise<void>
  onClose: () => void
}) {
  const t = useT()
  const [lang] = useLang()
  const frame = useRef<HTMLIFrameElement>(null)
  const xmlRef = useRef(xml)

  useEffect(() => {
    const post = (msg: object) => frame.current?.contentWindow?.postMessage(JSON.stringify(msg), ORIGIN)
    const onMessage = async (ev: MessageEvent) => {
      if (ev.origin !== ORIGIN || typeof ev.data !== 'string') return
      let msg: { event?: string; xml?: string; exit?: boolean }
      try {
        msg = JSON.parse(ev.data)
      } catch {
        return
      }
      if (msg.event === 'init') post({ action: 'load', xml: xmlRef.current, title, autosave: 0 })
      else if (msg.event === 'save' && msg.xml) {
        try {
          await onSave(msg.xml)
          xmlRef.current = msg.xml
          post({ action: 'status', message: tr('drawioeditor.saved', { path: savedTo }), modified: false })
        } catch (e) {
          post({ action: 'dialog', title: tr('drawioeditor.saveFailed'), message: String(e), button: 'OK' })
        }
        if (msg.exit) onClose()
      } else if (msg.event === 'exit') onClose()
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [title, savedTo, onSave, onClose])

  const params = new URLSearchParams({ embed: '1', proto: 'json', spin: '1', saveAndExit: '1', lang, ui: dark ? 'dark' : 'kennedy', libraries: '1', noExitBtn: '0' })
  return createPortal(
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="fixed inset-0 z-50 flex flex-col bg-zinc-950/80 p-4 backdrop-blur-sm">
      <div className="flex items-center gap-3 rounded-t-xl border border-b-0 border-zinc-700 bg-zinc-900 px-4 py-2 text-xs text-zinc-300">
        <span className="font-semibold text-zinc-100">draw.io · {title}</span>
        <span className="flex items-center gap-1 text-amber-300/90">
          <Globe size={13} /> {t('drawioeditor.online')}
        </span>
        <span className="text-zinc-500">{t('drawioeditor.saveNote', { path: savedTo })}</span>
        <button onClick={onClose} className="ml-auto rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white" title={t('drawioeditor.closeNoSave')}>
          <X size={16} />
        </button>
      </div>
      <iframe ref={frame} title="draw.io" src={`${ORIGIN}/?${params}`} className="flex-1 rounded-b-xl border border-zinc-700 bg-white" />
    </motion.div>,
    document.body,
  )
}
