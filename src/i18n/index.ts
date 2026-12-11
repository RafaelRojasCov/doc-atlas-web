/**
 * UI translations. Pure TypeScript (no React) so core/ and source/ can use it too.
 *
 * - Catalogs live in `messages/<area>.ts`, each `export default { es: {...}, en: {...} }`; they are
 *   merged here with import.meta.glob. Keys are `<area>.<name>`; values may hold `{param}` placeholders.
 * - `tr(key, params)` reads the CURRENT language at call time. Never cache its result in a module-level
 *   constant: use a function or a getter, or a language switch will not reach it.
 * - `trn(key, n, params)` picks `<key>.one` / `<key>.other` with Intl.PluralRules and passes `{n}`.
 * - The language is stored in localStorage; without a stored choice it follows the browser (es* → Spanish,
 *   anything else → English).
 */
export type Lang = 'en' | 'es'
export type Params = Record<string, string | number>
export type Catalog = Record<string, string>

export const LANGS: { code: Lang; label: string }[] = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
]

const STORAGE_KEY = 'doc-atlas:lang'

const modules = import.meta.glob<{ default: { es: Catalog; en: Catalog } }>('./messages/*.ts', { eager: true })
export const catalogs: Record<Lang, Catalog> = { en: {}, es: {} }
for (const m of Object.values(modules)) {
  Object.assign(catalogs.en, m.default.en)
  Object.assign(catalogs.es, m.default.es)
}

const isLang = (v: unknown): v is Lang => v === 'en' || v === 'es'

function detect(): Lang {
  try {
    const saved = globalThis.localStorage?.getItem(STORAGE_KEY)
    if (isLang(saved)) return saved
  } catch {
    // storage blocked: fall through to the browser language
  }
  const langs = globalThis.navigator?.languages ?? [globalThis.navigator?.language]
  return langs.some((l) => l?.toLowerCase().startsWith('es')) ? 'es' : 'en'
}

let current: Lang = detect()
const listeners = new Set<() => void>()

function applyToDocument(l: Lang) {
  if (typeof document !== 'undefined') document.documentElement.lang = l
}
applyToDocument(current)

export const getLang = (): Lang => current

export function setLang(l: Lang) {
  if (l === current) return
  current = l
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, l)
  } catch {
    // storage blocked: the choice lasts until the page closes
  }
  applyToDocument(l)
  listeners.forEach((fn) => fn())
}

export function subscribeLang(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

function fill(text: string, params?: Params) {
  return params ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k]) : m)) : text
}

/** Translate `key` into the current language (falls back to English, then to the key itself). */
export function tr(key: string, params?: Params): string {
  return fill(catalogs[current][key] ?? catalogs.en[key] ?? key, params)
}

/** Plural form: looks up `<key>.one` or `<key>.other` for `n` and exposes `{n}`. */
export function trn(key: string, n: number, params?: Params): string {
  const form = new Intl.PluralRules(current).select(n) === 'one' ? 'one' : 'other'
  return tr(`${key}.${form}`, { n, ...params })
}

/** BCP 47 tag for Intl / toLocale* formatting in the current language. */
export const locale = (): string => (current === 'es' ? 'es-CL' : 'en-US')
