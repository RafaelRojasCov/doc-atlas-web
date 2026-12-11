import { useSyncExternalStore, type ReactNode } from 'react'
import { getLang, setLang, subscribeLang, tr, trn, type Lang } from './index.ts'

/** Current language, re-rendering the component when it changes. */
export function useLang(): [Lang, (l: Lang) => void] {
  return [useSyncExternalStore(subscribeLang, getLang), setLang]
}

/** `const t = useT()` → `t('area.key', { name })`. Re-renders on a language switch. */
export function useT() {
  useSyncExternalStore(subscribeLang, getLang)
  return tr
}

/** Same for plurals: `const tn = useTn()` → `tn('area.key', count)`. */
export function useTn() {
  useSyncExternalStore(subscribeLang, getLang)
  return trn
}

/**
 * Remounts everything below when the language changes, so values computed once (useMemo, useState
 * initialisers, cached labels) are rebuilt in the new language. Place it INSIDE the providers that hold
 * long-lived state (store, GitHub session) so that state survives the switch.
 */
export function LangBoundary({ children }: { children: ReactNode }) {
  const [lang] = useLang()
  return <div key={lang} className="contents">{children}</div>
}
