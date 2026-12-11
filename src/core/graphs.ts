import { tr } from '../i18n/index.ts'
import type { GEdge, GNode, Graph } from './graph.ts'
import { familyOf, rankOf } from './ids.ts'
import { graphKind, mermaidToGraph } from './mermaidGraph.ts'
import { components, docForLabel, orderedDiagramDocs, trace } from './queries.ts'
import type { ProjectModel } from './types.ts'

export interface CanvasSource {
  key: string
  title: string
  group: string
}

/** Every graph the canvas can open: the module map, each convertible diagram, and traces. */
export function canvasSources(model: ProjectModel): CanvasSource[] {
  // translated fields are getters: the list is memoized per model but must follow the current language
  const out: CanvasSource[] = [
    {
      key: 'modules',
      get title() {
        return tr('graphs.modules')
      },
      get group() {
        return tr('graphs.generated')
      },
    },
  ]
  for (const d of orderedDiagramDocs(model)) {
    d.diagrams.forEach((g, i) => {
      if (!graphKind(g.code)) return
      out.push({ key: `diagram:${d.path}:${i}`, title: g.heading && g.heading !== d.title ? `${d.title} · ${g.heading}` : d.title, group: d.path })
    })
  }
  return out
}

export function graphFor(model: ProjectModel, key: string, depth = 2): Graph | null {
  if (key === 'modules') return modulesGraph(model)
  if (key.startsWith('trace:')) return traceGraph(model, key.slice(6), depth)
  const m = /^diagram:(.+):(\d+)$/.exec(key)
  if (m) return diagramGraph(model, m[1], Number(m[2]))
  return null
}

/** Link diagram nodes to the project: exact IDs → trace, domain module names → document. */
function annotate(model: ProjectModel, g: Graph): Graph {
  for (const n of g.nodes) {
    const text = `${n.label} ${n.id}`
    const id = [...text.matchAll(new RegExp(model.idRegex.source, model.idRegex.flags.replace('g', '') + 'g'))].map((x) => x[0]).find((x) => model.entities.get(x)?.definedIn)
    if (id) {
      n.entityId = id
      n.color ??= model.families.get(familyOf(id))?.color
    }
    n.docPath ??= docForLabel(model, text)?.path
  }
  return g
}

export function diagramGraph(model: ProjectModel, docPath: string, index: number): Graph | null {
  const doc = model.docs.get(docPath)
  const d = doc?.diagrams[index]
  if (!doc || !d) return null
  const g = mermaidToGraph(d.code, `diagram:${docPath}:${index}`, d.heading && d.heading !== doc.title ? `${doc.title} · ${d.heading}` : doc.title, '')
  if (!g) return null
  Object.defineProperty(g, 'source', { enumerable: true, configurable: true, get: () => tr('graphs.diagramSource', { path: docPath, line: d.line }) })
  return annotate(model, g)
}

/**
 * Domain module map: the first convertible diagram of domain/README.md (the documented context map);
 * otherwise one node per domain document, with edges from markdown links between them.
 */
export function modulesGraph(model: ProjectModel): Graph {
  for (const p of ['domain/README.md', 'domain/MODULES.md']) {
    const doc = model.docs.get(p)
    const i = doc?.diagrams.findIndex((d) => graphKind(d.code) === 'flowchart') ?? -1
    if (doc && i >= 0) {
      const g = diagramGraph(model, p, i)
      if (g) {
        // not spread: that would freeze the diagram's lazy `source` in the current language
        return Object.defineProperties(g, {
          key: { value: 'modules', enumerable: true, writable: true, configurable: true },
          title: { enumerable: true, configurable: true, get: () => tr('graphs.modules') },
        })
      }
    }
  }
  const list = components(model)
  const nodes: GNode[] = list.map((d) => ({ id: d.path, label: d.name.replace(/\.md$/, ''), sub: d.title, shape: 'box', docPath: d.path, color: '#8b5cf6' }))
  const edges: GEdge[] = []
  for (const a of list) for (const b of list) if (a !== b && a.links.includes(b.path)) edges.push({ id: `e${edges.length}`, source: a.path, target: b.path })
  return {
    key: 'modules',
    get title() {
      return tr('graphs.modules')
    },
    get source() {
      return tr('graphs.modulesSource')
    },
    dir: 'LR',
    nodes,
    edges,
    groups: [],
  }
}

/** Traceability graph around one ID: the chain columns plus laterals, edges from the reference graph. */
export function traceGraph(model: ProjectModel, id: string, depth = 2): Graph | null {
  const t = trace(model, id, depth, 10)
  if (!t) return null
  const ids = new Set<string>(t.columns.flatMap((c) => c.ids.map((x) => x.id)))
  const lateral = t.lateral.slice(0, 10)
  lateral.forEach((x) => ids.add(x))
  const nodes: GNode[] = [...ids].map((x) => {
    const e = model.entities.get(x)!
    const fam = model.families.get(e.family)
    return {
      id: x,
      label: x,
      sub: e.title,
      shape: x === id ? 'round' : 'box',
      color: fam?.color,
      entityId: x,
      rank: rankOf(e.family) ?? undefined,
    }
  })
  const edges: GEdge[] = []
  const seen = new Set<string>()
  for (const a of ids) {
    for (const b of model.neighbors.get(a) ?? []) {
      if (!ids.has(b) || a === b) continue
      const k = [a, b].sort().join('|')
      if (seen.has(k)) continue
      seen.add(k)
      const ra = rankOf(model.entities.get(a)!.family)
      const rb = rankOf(model.entities.get(b)!.family)
      const isLateral = ra === null || rb === null
      // upstream → downstream along the chain; laterals point at the chain node
      const [s, d] = isLateral ? (ra === null ? [b, a] : [a, b]) : ra! <= rb! ? [a, b] : [b, a]
      edges.push({ id: `e${edges.length}`, source: s, target: d, dashed: isLateral || ra === rb })
    }
  }
  return {
    key: `trace:${id}`,
    get title() {
      return tr('graphs.trace', { id })
    },
    get source() {
      return tr('graphs.traceSource', { depth })
    },
    dir: 'LR',
    nodes,
    edges,
    groups: [],
  }
}
