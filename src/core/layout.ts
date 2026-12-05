import dagre from '@dagrejs/dagre'
import type { GNode, Graph, GraphDir, Positions } from './graph.ts'

export const NODE_W = 220

/** Height estimate shared by the canvas nodes and the draw.io export. */
export function nodeSize(n: GNode): { w: number; h: number } {
  const labelLines = Math.max(1, Math.ceil(n.label.length / 26)) + (n.label.match(/\n/g)?.length ?? 0)
  const subLines = n.sub ? Math.min(n.shape === 'entity' ? 9 : 3, (n.sub.match(/\n/g)?.length ?? 0) + Math.ceil(n.sub.length / 38)) : 0
  return { w: NODE_W, h: 26 + labelLines * 18 + subLines * 15 + (n.shape === 'person' ? 14 : 0) }
}

/** Automatic placement with dagre; groups (subgraphs, C4 boundaries) stay together. */
export function autoLayout(g: Graph, dir: GraphDir = g.dir): Positions {
  const dg = new dagre.graphlib.Graph({ compound: true, multigraph: true })
  dg.setGraph({ rankdir: dir, nodesep: 36, ranksep: dir === 'LR' ? 90 : 70, marginx: 20, marginy: 20 })
  dg.setDefaultEdgeLabel(() => ({}))
  for (const grp of g.groups) dg.setNode(`group:${grp.id}`, { label: grp.label })
  for (const grp of g.groups) if (grp.parent) dg.setParent(`group:${grp.id}`, `group:${grp.parent}`)
  for (const n of g.nodes) {
    const { w, h } = nodeSize(n)
    dg.setNode(n.id, { width: w, height: h })
    if (n.group && g.groups.some((x) => x.id === n.group)) dg.setParent(n.id, `group:${n.group}`)
  }
  // dagre can't route to compound nodes: an edge to a group is laid out against one of its members
  const groupIds = new Set(g.groups.map((x) => x.id))
  const proxy = (id: string): string | undefined => {
    if (!groupIds.has(id)) return id
    const n = g.nodes.find((x) => x.group === id)
    if (n) return n.id
    const child = g.groups.find((x) => x.parent === id)
    return child ? proxy(child.id) : undefined
  }
  for (const e of g.edges) {
    const s = proxy(e.source)
    const t = proxy(e.target)
    if (s && t && s !== t) dg.setEdge(s, t, { minlen: 1 }, e.id)
  }
  dagre.layout(dg)
  const pos: Positions = {}
  for (const n of g.nodes) {
    const p = dg.node(n.id)
    const { w, h } = nodeSize(n)
    pos[n.id] = { x: Math.round(p.x - w / 2), y: Math.round(p.y - h / 2) }
  }
  return pos
}

/** Bounding boxes of groups from the current node positions (innermost first gets the smallest pad). */
export function groupBoxes(g: Graph, pos: Positions): { id: string; label: string; x: number; y: number; w: number; h: number; depth: number }[] {
  const depthOf = (id: string): number => {
    const p = g.groups.find((x) => x.id === id)?.parent
    return p ? 1 + depthOf(p) : 0
  }
  const members = (id: string): string[] => [
    ...g.nodes.filter((n) => n.group === id).map((n) => n.id),
    ...g.groups.filter((c) => c.parent === id).flatMap((c) => members(c.id)),
  ]
  const maxDepth = Math.max(0, ...g.groups.map((x) => depthOf(x.id)))
  const out = []
  for (const grp of g.groups) {
    const ids = members(grp.id).filter((id) => pos[id])
    if (!ids.length) continue
    const d = depthOf(grp.id)
    const pad = 18 + (maxDepth - d) * 14
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const id of ids) {
      const n = g.nodes.find((x) => x.id === id)!
      const { w, h } = nodeSize(n)
      x0 = Math.min(x0, pos[id].x); y0 = Math.min(y0, pos[id].y)
      x1 = Math.max(x1, pos[id].x + w); y1 = Math.max(y1, pos[id].y + h)
    }
    out.push({ id: grp.id, label: grp.label, x: x0 - pad, y: y0 - pad - 22, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 + 22, depth: d })
  }
  return out.sort((a, b) => a.depth - b.depth)
}
