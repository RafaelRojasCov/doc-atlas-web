import { CHAIN, rankOf } from './ids.ts'
import type { Doc, Entity, Mention, ProjectModel } from './types.ts'

export interface TraceResult {
  focus: Entity
  columns: { label: string; rank: number; ids: { id: string; depth: number }[] }[]
  lateral: string[]
}

/**
 * Walk the undirected row-reference graph: upstream follows strictly falling rank,
 * downstream strictly rising rank.
 */
export function trace(model: ProjectModel, id: string, maxDepth = 3, perColumn = 40): TraceResult | null {
  const focus = model.entities.get(id)
  if (!focus) return null
  const fr = rankOf(focus.family)
  const found = new Map<string, number>()
  const lateral = new Set<string>()
  const walk = (dir: 1 | -1) => {
    let frontier = [id]
    for (let d = 1; d <= maxDepth && frontier.length; d++) {
      const next: string[] = []
      for (const cur of frontier) {
        const cr = rankOf(model.entities.get(cur)?.family ?? '')
        for (const nb of model.neighbors.get(cur) ?? []) {
          const e = model.entities.get(nb)
          if (!e || nb === id) continue
          const r = rankOf(e.family)
          if (r === null) {
            if (d === 1) lateral.add(nb)
            continue
          }
          const base = cr ?? fr
          if (base === null) {
            if (!found.has(nb)) found.set(nb, d), next.push(nb)
            continue
          }
          if ((dir === 1 && r > base) || (dir === -1 && r < base)) {
            if (!found.has(nb)) {
              found.set(nb, d)
              next.push(nb)
            }
          }
        }
      }
      frontier = next
      if (fr === null) break
    }
  }
  walk(1)
  walk(-1)
  // same-rank direct neighbors ("related")
  for (const nb of model.neighbors.get(id) ?? []) {
    const e = model.entities.get(nb)
    if (e && rankOf(e.family) !== null && rankOf(e.family) === fr && !found.has(nb)) found.set(nb, 1)
  }
  const columns = CHAIN.map((c, rank) => {
    const ids = [...found.entries()]
      .filter(([nid]) => rankOf(model.entities.get(nid)!.family) === rank)
      .sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0], undefined, { numeric: true }))
      .slice(0, perColumn)
      .map(([nid, depth]) => ({ id: nid, depth }))
    if (rank === fr) ids.unshift({ id, depth: 0 })
    return { label: c.label, rank, ids }
  })
  return {
    focus,
    columns,
    lateral: [...lateral].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
  }
}

/** Mentions of an ID grouped by document, archive last. */
export function mentionsByDoc(model: ProjectModel, id: string): { doc: Doc; items: Mention[] }[] {
  const groups = new Map<string, Mention[]>()
  for (const m of model.mentions.get(id) ?? []) {
    ;(groups.get(m.docPath) ?? groups.set(m.docPath, []).get(m.docPath)!).push(m)
  }
  return [...groups.entries()]
    .map(([p, items]) => ({ doc: model.docs.get(p)!, items }))
    .filter((g) => g.doc)
    .sort((a, b) => Number(a.doc.isArchive) - Number(b.doc.isArchive) || FOLDER_ORDER(a.doc.folder) - FOLDER_ORDER(b.doc.folder))
}

const ORDER = ['', 'product', 'architecture', 'domain', 'adr', 'api', 'database', 'persistence', 'security', 'testing', 'roadmap', 'runbooks', 'reviews', 'archive']
export const FOLDER_ORDER = (f: string) => {
  const i = ORDER.indexOf(f)
  return i < 0 ? ORDER.length - 1 : i
}

export const FOLDER_LABEL: Record<string, string> = {
  '': 'Raíz',
  product: 'Producto',
  architecture: 'Arquitectura',
  domain: 'Dominio',
  adr: 'ADR',
  api: 'API',
  database: 'Base de datos',
  persistence: 'Persistencia',
  security: 'Seguridad',
  testing: 'Pruebas',
  roadmap: 'Roadmap',
  runbooks: 'Runbooks',
  reviews: 'Revisiones',
  archive: 'Archivo (histórico)',
}

// ---------------------------------------------------------------- guided tour

export interface TourStep {
  n: number
  title: string
  why: string
  docs: string[]
}

const TOUR_SPEC: { title: string; why: string; candidates: (string | RegExp)[] }[] = [
  {
    title: 'El mapa',
    why: 'Fuentes de verdad, significado de los IDs y la cadena de trazabilidad. Úsalo como índice, no lo leas de corrido.',
    candidates: ['README.md'],
  },
  {
    title: 'Qué problema resuelve',
    why: 'Qué se construye, para quién, y qué incluye o excluye la primera versión.',
    candidates: ['product/PRD.md', 'product/MVP_SCOPE.md'],
  },
  {
    title: 'El lenguaje y las reglas',
    why: 'El glosario define los nombres canónicos; las reglas explican el comportamiento.',
    candidates: ['product/GLOSSARY.md', 'product/BUSINESS_RULES.md'],
  },
  {
    title: 'El modelo mental del sistema',
    why: 'Contenedores, módulos y servicios externos. Luego los diagramas C4 de contexto y contenedores.',
    candidates: ['architecture/OVERVIEW.md', 'architecture/C4_CONTEXT.md', 'architecture/C4_CONTAINERS.md'],
  },
  {
    title: 'El dominio',
    why: 'Mapa de módulos, y para cada uno: estado, comandos, eventos y responsabilidades.',
    candidates: ['domain/README.md', /^domain\/(?!README).+\.md$/],
  },
  {
    title: 'Implementación y verificación',
    why: 'Lo que se intercambia (API), lo que se guarda (datos) y cómo se verifica (aceptación).',
    candidates: [/^api\/.+\.md$/, /^database\/.+\.md$/, /^persistence\/.+\.md$/, 'testing/ACCEPTANCE_CRITERIA.md'],
  },
]

export function buildTour(model: ProjectModel): TourStep[] {
  const paths = [...model.docs.keys()]
  return TOUR_SPEC.map((s, i) => ({
    n: i + 1,
    title: s.title,
    why: s.why,
    docs: s.candidates.flatMap((c) => (typeof c === 'string' ? (model.docs.has(c) ? [c] : []) : paths.filter((p) => c.test(p)))),
  })).filter((s) => s.docs.length)
}

/** Flattened reading order used by the reader's step bar. */
export function tourSequence(steps: TourStep[]): { path: string; step: TourStep }[] {
  return steps.flatMap((step) => step.docs.map((path) => ({ path, step })))
}

// ---------------------------------------------------------------- components

export interface ComponentInfo {
  doc: Doc
  key: string
  /** IDs mentioned in the component's own document, by family */
  idsByFamily: Map<string, string[]>
  /** other docs that link to or mention the component */
  relatedDocs: { doc: Doc; reason: string; count: number }[]
}

export function components(model: ProjectModel): Doc[] {
  return [...model.docs.values()].filter((d) => d.folder === 'domain' && !/README|MODULES/i.test(d.name))
}

export function componentInfo(model: ProjectModel, doc: Doc): ComponentInfo {
  const key = doc.name.replace(/\.md$/, '')
  const idsByFamily = new Map<string, string[]>()
  for (const id of doc.mentions) {
    const e = model.entities.get(id)
    if (!e) continue
    ;(idsByFamily.get(e.family) ?? idsByFamily.set(e.family, []).get(e.family)!).push(id)
  }
  for (const list of idsByFamily.values()) list.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))

  // words that name the component inside other docs: file stem + canonical names in the H1
  const names = new Set<string>([key])
  for (const m of doc.title.matchAll(/`([^`]+)`|\(([^)]+)\)/g)) (m[1] ?? m[2]).split(/[·,]/).forEach((n) => n.trim().length > 2 && names.add(n.trim()))
  const title = doc.title.split(/[—(–:]/)[0].trim()
  if (title.length > 3) names.add(title)
  const res = [...names].map((n) => new RegExp(`(?<![\\p{L}\\p{N}_])${escapeRe(n)}(?![\\p{L}\\p{N}_])`, 'u'))
  const related: ComponentInfo['relatedDocs'] = []
  for (const other of model.docs.values()) {
    if (other.path === doc.path || other.isArchive) continue
    const links = other.links.includes(doc.path)
    let count = 0
    for (const line of other.text.split('\n')) if (res.some((r) => r.test(line))) count++
    if (links || count >= 2) related.push({ doc: other, reason: links ? 'enlaza' : 'menciona', count: count + (links ? 5 : 0) })
  }
  related.sort((a, b) => FOLDER_ORDER(a.doc.folder) - FOLDER_ORDER(b.doc.folder) || b.count - a.count)
  return { doc, key, idsByFamily, relatedDocs: related }
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// ---------------------------------------------------------------- architecture list

const ARCH_ORDER: (string | RegExp)[] = [
  'architecture/OVERVIEW.md',
  'architecture/C4_CONTEXT.md',
  'architecture/C4_CONTAINERS.md',
  'domain/README.md',
  'domain/MODULES.md',
  /^architecture\//,
  /^database\/ERD\.md$/,
  /^(database|persistence)\//,
  /^api\//,
  /^security\//,
  /^domain\//,
  /.*/,
]

export function orderedDiagramDocs(model: ProjectModel): Doc[] {
  const withDiagrams = [...model.docs.values()].filter((d) => d.diagrams.length && !d.isArchive)
  const score = (p: string) => {
    const i = ARCH_ORDER.findIndex((c) => (typeof c === 'string' ? c === p : c.test(p)))
    return i < 0 ? ARCH_ORDER.length : i
  }
  return withDiagrams.sort((a, b) => score(a.path) - score(b.path) || a.path.localeCompare(b.path))
}

/** Docs whose filename stem appears as a word in a diagram label → clickable nodes. */
export function docForLabel(model: ProjectModel, label: string): Doc | undefined {
  const words = label.toUpperCase().replace(/[^A-Z0-9_ ]/g, ' ')
  for (const d of components(model)) {
    const stem = d.name.replace(/\.md$/, '').toUpperCase()
    if (stem.length >= 3 && new RegExp(`(^|\\s)${stem}S?(\\s|$)`).test(words)) return d
  }
  return undefined
}

/** 1-based line of a header blockquote entry (Fuente de verdad / Estado / Referencias). */
export function headerLine(text: string, re: RegExp): number | undefined {
  const i = text.split('\n').slice(0, 12).findIndex((l) => l.startsWith('>') && re.test(l))
  return i < 0 ? undefined : i + 1
}
