import { tr } from '../i18n/index.ts'
import { FOLDER_LABEL, FOLDER_ORDER } from './queries.ts'
import type { Doc, ProjectModel } from './types.ts'

/**
 * «Hacer recorrido»: the whole documentation as a series. Acts group documents in reading order
 * (from the map to the plan), each document is a chapter, and each `##` section of it is a scene.
 */

export interface Scene {
  kind: 'title' | 'section'
  /** section heading (none for the intro before the first `##`) */
  heading?: string
  slug?: string
  /** 1-based line where the scene starts */
  line: number
  /** the document text with every line outside the scene blanked, so rendered lines keep their numbers */
  text: string
  words: number
  diagrams: number
}

export interface Chapter {
  /** 0-based position in the whole series */
  index: number
  act: Act
  doc: Doc
  scenes: Scene[]
  /** IDs whose source of truth is this document */
  defines: number
}

export interface Act {
  n: number
  title: string
  why: string
  chapters: Chapter[]
}

/** `key` names the `series.act.<key>.title|why` catalog entries, so the text follows the current language. */
const ACTS: { key: string; match: (string | RegExp)[] }[] = [
  { key: 'map', match: ['README.md'] },
  { key: 'origin', match: ['product/PROJECT_FOUNDATION.md', 'product/PRD.md', 'product/MVP_SCOPE.md', /^product\/(VISION|SCOPE|FOUNDATION)/i] },
  { key: 'decisions', match: [/^product\/DECISION/i, /^product\/.*DECISION/i] },
  { key: 'language', match: [/^product\/GLOSSARY/i, /^product\/BUSINESS_RULES/i] },
  { key: 'requirements', match: [/^product\/FUNCTIONAL/i, /^product\/NON_FUNCTIONAL/i, /^product\//] },
  { key: 'model', match: ['architecture/OVERVIEW.md', 'architecture/C4_CONTEXT.md', 'architecture/C4_CONTAINERS.md', /^architecture\//] },
  { key: 'adr', match: ['adr/README.md', /^adr\//] },
  { key: 'domain', match: ['domain/README.md', 'domain/MODULES.md', /^domain\//] },
  { key: 'data', match: [/^database\//, /^persistence\//, /^api\//] },
  { key: 'security', match: [/^security\//] },
  { key: 'testing', match: [/^testing\//] },
  { key: 'plan', match: [/^roadmap\//] },
  { key: 'ops', match: [/^runbooks\//, /^reviews\//] },
]

interface RawAct {
  title: () => string
  why: () => string
  docs: Doc[]
  /** folder of an act made of leftover documents (not one of ACTS) */
  rest?: string
}

export function buildSeries(model: ProjectModel): Act[] {
  const docs = [...model.docs.values()].filter((d) => !d.isArchive)
  const used = new Set<string>()
  const byPath = (a: Doc, b: Doc) => Number(!/README/i.test(a.name)) - Number(!/README/i.test(b.name)) || a.path.localeCompare(b.path, undefined, { numeric: true })
  const acts: RawAct[] = ACTS.map((spec) => {
    const picked: Doc[] = []
    for (const m of spec.match) {
      const hits = typeof m === 'string' ? docs.filter((d) => d.path === m) : docs.filter((d) => m.test(d.path)).sort(byPath)
      for (const d of hits) if (!used.has(d.path)) used.add(d.path), picked.push(d)
    }
    return { title: () => tr(`series.act.${spec.key}.title`), why: () => tr(`series.act.${spec.key}.why`), docs: picked }
  })
  // anything else, grouped by folder, after the main acts
  const rest = docs.filter((d) => !used.has(d.path)).sort((a, b) => FOLDER_ORDER(a.folder) - FOLDER_ORDER(b.folder) || byPath(a, b))
  for (const d of rest) {
    const title = () => (d.folder ? (FOLDER_LABEL[d.folder] ?? d.folder) : tr('series.otherDocs'))
    const last = acts[acts.length - 1]
    if (last.rest === d.folder) last.docs.push(d)
    else acts.push({ title, why: () => tr('series.complementary'), docs: [d], rest: d.folder })
  }

  const defines = new Map<string, number>()
  for (const e of model.entities.values()) if (e.definedIn) defines.set(e.definedIn, (defines.get(e.definedIn) ?? 0) + 1)

  let index = 0
  return acts
    .filter((a) => a.docs.length)
    .map((a, i) => {
      const act: Act = {
        n: i + 1,
        // read lazily: the series is built once per model but must follow the current language
        get title() {
          return a.title()
        },
        get why() {
          return a.why()
        },
        chapters: [],
      }
      act.chapters = a.docs.map((doc) => ({ index: index++, act, doc, scenes: scenesOf(doc), defines: defines.get(doc.path) ?? 0 }))
      return act
    })
}

export function chaptersOf(acts: Act[]): Chapter[] {
  return acts.flatMap((a) => a.chapters)
}

function scenesOf(doc: Doc): Scene[] {
  const lines = doc.text.split('\n')
  const hidden = new Set<number>() // 0-based lines never shown in scenes: the H1 and the header blockquote
  const h1 = doc.headings.find((h) => h.level === 1)
  if (h1) hidden.add(h1.line - 1)
  for (const i of headerBlock(lines)) hidden.add(i)

  const slice = (from: number, to: number) => lines.map((l, i) => (i >= from && i < to && !hidden.has(i) ? l : '')).join('\n')
  const words = (from: number, to: number) => slice(from, to).replace(/[|#>*`-]/g, ' ').split(/\s+/).filter(Boolean).length
  const diagrams = (from: number, to: number) => doc.diagrams.filter((d) => d.line - 1 >= from && d.line - 1 < to).length

  const scenes: Scene[] = [{ kind: 'title', line: h1?.line ?? 1, text: '', words: 0, diagrams: 0 }]
  const h2 = doc.headings.filter((h) => h.level === 2)
  const firstCut = h2.length ? h2[0].line - 1 : lines.length
  // intro before the first ##, if it says something
  const intro = slice(0, firstCut)
  if (intro.trim()) scenes.push({ kind: 'section', line: 1, text: intro, words: words(0, firstCut), diagrams: diagrams(0, firstCut) })
  h2.forEach((h, i) => {
    const from = h.line - 1
    const to = i + 1 < h2.length ? h2[i + 1].line - 1 : lines.length
    scenes.push({ kind: 'section', heading: h.text, slug: h.slug, line: h.line, text: slice(from, to), words: words(from, to), diagrams: diagrams(from, to) })
  })
  return scenes
}

/** 0-based lines of the top blockquote header (Fuente de verdad / Estado / Referencias, or Source of truth / Status / References). */
function headerBlock(lines: string[]): number[] {
  let i = 0
  while (i < lines.length && i < 6 && !lines[i].startsWith('>')) i++
  if (i >= 6 || i >= lines.length) return []
  const start = i
  while (i < lines.length && lines[i].startsWith('>')) i++
  const block = lines.slice(start, i).join(' ')
  return /fuente de verdad|source of truth|estado|status|referencias|references/i.test(block) ? Array.from({ length: i - start }, (_, k) => start + k) : []
}

/** Seconds a scene stays on screen in autoplay: ~220 words per minute plus time for each diagram. */
export function sceneSeconds(s: Scene): number {
  if (s.kind === 'title') return 7
  return Math.min(120, Math.max(8, Math.round(s.words / 3.7) + s.diagrams * 10))
}

export function minutes(seconds: number): string {
  const m = Math.round(seconds / 60)
  return m < 60 ? `${Math.max(1, m)} min` : `${Math.floor(m / 60)} h ${m % 60} min`
}
