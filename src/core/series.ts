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

const ACTS: { title: string; why: string; match: (string | RegExp)[] }[] = [
  { title: 'El mapa', why: 'Dónde está cada cosa, qué significa cada prefijo de ID y cómo se encadenan.', match: ['README.md'] },
  {
    title: 'El origen',
    why: 'Qué se construye, para quién y qué entra en la primera versión.',
    match: ['product/PROJECT_FOUNDATION.md', 'product/PRD.md', 'product/MVP_SCOPE.md', /^product\/(VISION|SCOPE|FOUNDATION)/i],
  },
  { title: 'Las decisiones', why: 'Las preguntas que se respondieron y las que siguen abiertas.', match: [/^product\/DECISION/i, /^product\/.*DECISION/i] },
  { title: 'El lenguaje y las reglas', why: 'Los nombres canónicos y las reglas que gobiernan el comportamiento.', match: [/^product\/GLOSSARY/i, /^product\/BUSINESS_RULES/i] },
  {
    title: 'Lo que debe hacer',
    why: 'Requisitos funcionales y no funcionales, riesgos y supuestos.',
    match: [/^product\/FUNCTIONAL/i, /^product\/NON_FUNCTIONAL/i, /^product\//],
  },
  {
    title: 'El modelo mental',
    why: 'Contenedores, módulos y servicios externos: la forma del sistema.',
    match: ['architecture/OVERVIEW.md', 'architecture/C4_CONTEXT.md', 'architecture/C4_CONTAINERS.md', /^architecture\//],
  },
  { title: 'Las decisiones técnicas', why: 'Cada ADR: el contexto, la opción elegida y lo que cuesta.', match: ['adr/README.md', /^adr\//] },
  { title: 'El dominio', why: 'El mapa de módulos y, para cada uno, su estado, comandos y eventos.', match: ['domain/README.md', 'domain/MODULES.md', /^domain\//] },
  { title: 'Datos y contratos', why: 'Lo que se guarda y lo que se intercambia.', match: [/^database\//, /^persistence\//, /^api\//] },
  { title: 'La seguridad', why: 'Amenazas, controles y privacidad.', match: [/^security\//] },
  { title: 'Cómo se verifica', why: 'Criterios de aceptación y estrategia de pruebas.', match: [/^testing\//] },
  { title: 'El plan', why: 'Fases, backlog y lo que viene después.', match: [/^roadmap\//] },
  { title: 'La operación', why: 'Runbooks y revisiones.', match: [/^runbooks\//, /^reviews\//] },
]

export function buildSeries(model: ProjectModel): Act[] {
  const docs = [...model.docs.values()].filter((d) => !d.isArchive)
  const used = new Set<string>()
  const byPath = (a: Doc, b: Doc) => Number(!/README/i.test(a.name)) - Number(!/README/i.test(b.name)) || a.path.localeCompare(b.path, undefined, { numeric: true })
  const acts: { title: string; why: string; docs: Doc[] }[] = ACTS.map((spec) => {
    const picked: Doc[] = []
    for (const m of spec.match) {
      const hits = typeof m === 'string' ? docs.filter((d) => d.path === m) : docs.filter((d) => m.test(d.path)).sort(byPath)
      for (const d of hits) if (!used.has(d.path)) used.add(d.path), picked.push(d)
    }
    return { title: spec.title, why: spec.why, docs: picked }
  })
  // anything else, grouped by folder, after the main acts
  const rest = docs.filter((d) => !used.has(d.path)).sort((a, b) => FOLDER_ORDER(a.folder) - FOLDER_ORDER(b.folder) || byPath(a, b))
  for (const d of rest) {
    const title = d.folder ? (FOLDER_LABEL[d.folder] ?? d.folder) : 'Otros documentos'
    const last = acts[acts.length - 1]
    if (last.title === title && !ACTS.some((a) => a.title === title)) last.docs.push(d)
    else acts.push({ title, why: 'Documentos complementarios.', docs: [d] })
  }

  const defines = new Map<string, number>()
  for (const e of model.entities.values()) if (e.definedIn) defines.set(e.definedIn, (defines.get(e.definedIn) ?? 0) + 1)

  let index = 0
  return acts
    .filter((a) => a.docs.length)
    .map((a, i) => {
      const act: Act = { n: i + 1, title: a.title, why: a.why, chapters: [] }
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

/** 0-based lines of the top blockquote header (Fuente de verdad / Estado / Referencias). */
function headerBlock(lines: string[]): number[] {
  let i = 0
  while (i < lines.length && i < 6 && !lines[i].startsWith('>')) i++
  if (i >= 6 || i >= lines.length) return []
  const start = i
  while (i < lines.length && lines[i].startsWith('>')) i++
  const block = lines.slice(start, i).join(' ')
  return /fuente de verdad|estado|referencias/i.test(block) ? Array.from({ length: i - start }, (_, k) => start + k) : []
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
