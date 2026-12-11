import type { GEdge, GGroup, GNode, Graph, NodeShape, Positions } from './graph.ts'
import { esc, nodeLabel } from './drawio.ts'

/**
 * Reads a .drawio file (what draw.io saves after the user edited an exported canvas) back into a Graph the
 * canvas can draw. Cells exported by Doc Atlas (`n<index>`, `g-<group>`) are matched with the original graph
 * so they keep their link to an ID or a document; anything the user added becomes a plain box.
 * Hand-rolled tag scanner on purpose: it must run in the browser and in node tests without a DOM.
 */

interface Cell {
  id: string
  value: string
  style: string
  vertex: boolean
  edge: boolean
  source?: string
  target?: string
  geom?: { x: number; y: number }
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
const decode = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10))
    return ENTITIES[e.toLowerCase()] ?? m
  })

/** draw.io labels are HTML: keep the line breaks, drop the tags. */
function plainText(html: string): string {
  const withBreaks = html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(div|p|li)>/gi, '\n')
  return decode(withBreaks.replace(/<[^>]*>/g, ''))
    .replace(/\n{2,}/g, '\n')
    .trim()
}

const TAG = /<(\/?)([A-Za-z][\w:-]*)((?:\s+[\w:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/g
const ATTR = /([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g

function attrs(src: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of src.matchAll(ATTR)) out[m[1]] = decode(m[2] ?? m[3] ?? '')
  return out
}

/** `<diagram>` holds the model either as XML or deflated + base64 + URL-encoded. */
async function modelXml(xml: string): Promise<string> {
  const m = /<diagram\b[^>]*>([\s\S]*?)<\/diagram>/.exec(xml)
  if (!m) return xml
  const body = m[1].trim()
  if (body.startsWith('<')) return body
  const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0))
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return decodeURIComponent(await new Response(stream).text())
}

function readCells(xml: string): Cell[] {
  const cells: Cell[] = []
  let wrapper: Record<string, string> | null = null
  let last: Cell | undefined
  for (const m of xml.matchAll(TAG)) {
    const [, closing, name, raw] = m
    if (closing) {
      if (name === 'object' || name === 'UserObject') wrapper = null
      continue
    }
    const a = attrs(raw)
    if (name === 'object' || name === 'UserObject') wrapper = a
    else if (name === 'mxCell') {
      const id = a.id ?? wrapper?.id
      if (!id) continue
      last = {
        id,
        value: a.value ?? wrapper?.label ?? '',
        style: a.style ?? '',
        vertex: a.vertex === '1',
        edge: a.edge === '1',
        source: a.source,
        target: a.target,
      }
      cells.push(last)
    } else if (name === 'mxGeometry' && a.as === 'geometry' && last) last.geom = { x: Number(a.x ?? 0) || 0, y: Number(a.y ?? 0) || 0 }
  }
  return cells
}

const styleMap = (style: string) => Object.fromEntries(style.split(';').filter(Boolean).map((kv) => { const i = kv.indexOf('='); return i < 0 ? [kv, '1'] : [kv.slice(0, i), kv.slice(i + 1)] }))

function shapeOf(st: Record<string, string>): NodeShape {
  const shape = st.shape ?? ''
  if (shape.startsWith('cylinder')) return 'db'
  if (shape === 'hexagon' || 'rhombus' in st) return 'decision'
  if (st.dashed === '1') return 'external'
  if ('ellipse' in st) return 'round'
  return 'box'
}

export interface ImportedGraph {
  graph: Graph
  positions: Positions
}

/** null when the text is not a draw.io file with at least one node. */
export async function drawioToGraph(xml: string, base: Graph): Promise<ImportedGraph | null> {
  let cells: Cell[]
  try {
    cells = readCells(await modelXml(xml))
  } catch {
    return null
  }

  const cellToNode = new Map<string, string>()
  const baseByCell = new Map<string, GNode>()
  base.nodes.forEach((n, i) => baseByCell.set(`n${i}`, n))
  const groupCells = new Map(base.groups.map((g) => [`g-${esc(g.id)}`, g]))

  const nodes: GNode[] = []
  const positions: Positions = {}
  for (const c of cells) {
    if (!c.vertex || groupCells.has(c.id)) continue
    const orig = baseByCell.get(c.id)
    const text = plainText(c.value)
    const st = styleMap(c.style)
    let node: GNode
    if (orig && text === plainText(nodeLabel(orig))) node = orig
    else {
      const [first = '', ...rest] = text.split('\n')
      const label = first.replace(/^👤\s*/, '') || '·'
      const color = /^#[0-9a-f]{6}$/i.test(st.strokeColor ?? '') ? st.strokeColor : orig?.color
      node = { ...(orig ?? { id: `x-${c.id}`, shape: shapeOf(st) }), label, sub: rest.join('\n') || undefined, ...(color ? { color } : {}) } as GNode
    }
    nodes.push(node)
    cellToNode.set(c.id, node.id)
    positions[node.id] = { x: Math.round(c.geom?.x ?? 0), y: Math.round(c.geom?.y ?? 0) }
  }
  if (!nodes.length) return null

  // frames are derived from their members: keep the original groups that still have one (and their parents)
  const keep = new Set<string>()
  const byId = new Map(base.groups.map((g) => [g.id, g]))
  for (const n of nodes) for (let g = n.group ? byId.get(n.group) : undefined; g && !keep.has(g.id); g = g.parent ? byId.get(g.parent) : undefined) keep.add(g.id)
  const groups: GGroup[] = base.groups.filter((g) => keep.has(g.id))
  for (const [cell, g] of groupCells) if (keep.has(g.id)) cellToNode.set(cell, g.id)

  const edges: GEdge[] = []
  const used = new Set<string>()
  for (const c of cells) {
    if (!c.edge) continue
    const source = c.source && cellToNode.get(c.source)
    const target = c.target && cellToNode.get(c.target)
    if (!source || !target) continue
    const st = styleMap(c.style)
    let id = c.id
    for (let i = 2; used.has(id); i++) id = `${c.id}-${i}`
    used.add(id)
    edges.push({ id, source, target, label: plainText(c.value) || undefined, dashed: st.dashed === '1' || undefined, plain: st.endArrow === 'none' || undefined })
  }
  return { graph: { ...base, nodes, edges, groups }, positions }
}
