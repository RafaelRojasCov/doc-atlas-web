import type { GEdge, GGroup, GNode, Graph, GraphDir, NodeShape } from './graph.ts'

/** Mermaid kinds that can become an editable box-and-arrow graph. */
export function graphKind(code: string): 'flowchart' | 'c4' | 'er' | null {
  const head = (code.split('\n').find((l) => l.trim() && !l.trim().startsWith('%%')) ?? '').trim()
  if (/^(flowchart|graph)\b/.test(head)) return 'flowchart'
  if (/^C4(Context|Container|Component|Deployment)\b/.test(head)) return 'c4'
  if (/^erDiagram\b/.test(head)) return 'er'
  return null
}

export function mermaidToGraph(code: string, key: string, title: string, source: string): Graph | null {
  const kind = graphKind(code)
  const base = { key, title, source }
  let g: Omit<Graph, 'key' | 'title' | 'source'> | null = null
  if (kind === 'flowchart') g = parseFlowchart(code)
  else if (kind === 'c4') g = parseC4(code)
  else if (kind === 'er') g = parseEr(code)
  if (!g || !g.nodes.length) return null
  return { ...base, ...g }
}

const cleanLabel = (s: string) =>
  s
    .trim()
    .replace(/^"(.*)"$/s, '$1')
    .replace(/^`(.*)`$/s, '$1')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/\*\*|__|`/g, '')
    .replace(/#quot;/g, '"')
    .replace(/&amp;/g, '&')
    .trim()

// ---------------------------------------------------------------- flowchart

const SHAPES: [open: string, close: string, shape: NodeShape][] = [
  ['([', '])', 'round'],
  ['[[', ']]', 'box'],
  ['[(', ')]', 'db'],
  ['((', '))', 'round'],
  ['{{', '}}', 'decision'],
  ['[/', '/]', 'box'],
  ['[\\', '\\]', 'box'],
  ['[/', '\\]', 'box'],
  ['[\\', '/]', 'box'],
  ['[', ']', 'box'],
  ['(', ')', 'round'],
  ['{', '}', 'decision'],
  ['>', ']', 'box'],
]

/** Edge operators, longest first; `label` forms (`-- text -->`) are handled separately. */
const EDGE_RE = /^\s*(<?(?:-{2,}[->ox]|={2,}[=>ox]|-\.+-[>]?|~{3,}))(?:\|([^|]*)\|)?/
const TEXT_EDGE_RE = /^\s*(<?)(--|==|-\.)\s+(.+?)\s+(-{2,}>|-{3,}|={2,}>|={3,}|\.->|\.-)/

function parseFlowchart(code: string) {
  const lines = code.split('\n')
  const headIdx = lines.findIndex((l) => l.trim() && !l.trim().startsWith('%%'))
  const head = lines[headIdx].trim()
  const d = head.split(/\s+/)[1]?.toUpperCase()
  const dir: GraphDir = d === 'TB' || d === 'TD' || d === 'BT' ? 'TB' : 'LR'
  const nodes = new Map<string, GNode>()
  const edges: GEdge[] = []
  const groups: GGroup[] = []
  const stack: string[] = []

  const touch = (id: string, label?: string, shape?: NodeShape) => {
    const n = nodes.get(id)
    if (!n) nodes.set(id, { id, label: label ?? id, shape: shape ?? 'box', group: stack.at(-1) })
    else if (label) Object.assign(n, { label, shape: shape ?? n.shape })
  }

  /** Read `id[label]:::cls` at the start of s; returns ids (with `&`) and the rest. */
  const readNodes = (s: string): { ids: string[]; rest: string } | null => {
    const ids: string[] = []
    let rest = s
    for (;;) {
      const m = /^\s*([A-Za-z0-9_À-ɏ][\w.À-ɏ-]*?)(?=[\s[({>&;:]|-[-.]|==|$)/.exec(rest)
      if (!m) return ids.length ? { ids, rest } : null
      const id = m[1]
      rest = rest.slice(m[0].length)
      let label: string | undefined
      let shape: NodeShape | undefined
      for (const [o, c, sh] of SHAPES) {
        if (!rest.startsWith(o)) continue
        const body = rest.slice(o.length)
        const end = findClose(body, c)
        if (end < 0) continue
        label = cleanLabel(body.slice(0, end))
        shape = sh
        rest = body.slice(end + c.length)
        break
      }
      rest = rest.replace(/^:::[\w-]+/, '')
      touch(id, label, shape)
      ids.push(id)
      const amp = /^\s*&\s*/.exec(rest)
      if (!amp) return { ids, rest }
      rest = rest.slice(amp[0].length)
    }
  }

  for (const raw of lines.slice(headIdx + 1)) {
    for (const stmt of splitStatements(raw)) {
      const s = stmt.trim()
      if (!s || s.startsWith('%%')) continue
      const sg = /^subgraph\s+(.+)$/.exec(s)
      if (sg) {
        const m = /^([\w.-]+)\s*\[(.*)\]\s*$/.exec(sg[1].trim())
        const id = m ? m[1] : `sg${groups.length}`
        groups.push({ id, label: cleanLabel(m ? m[2] : sg[1]), parent: stack.at(-1) })
        stack.push(id)
        continue
      }
      if (s === 'end') {
        stack.pop()
        continue
      }
      if (/^(classDef|class|style|linkStyle|click|direction|accTitle|accDescr)\b/.test(s)) continue

      let left = readNodes(s)
      if (!left) continue
      let rest = left.rest
      for (;;) {
        let label: string | undefined
        let op: string
        const t = TEXT_EDGE_RE.exec(rest)
        const e = t ? null : EDGE_RE.exec(rest)
        if (t) {
          op = t[2] + t[4]
          label = cleanLabel(t[3])
          rest = rest.slice(t[0].length)
        } else if (e) {
          op = e[1]
          label = e[2] ? cleanLabel(e[2]) : undefined
          rest = rest.slice(e[0].length)
        } else break
        const right = readNodes(rest)
        if (!right) break
        const dashed = op.includes('.')
        const plain = !/[>ox]$/.test(op)
        for (const a of left.ids)
          for (const b of right.ids) {
            edges.push({ id: `e${edges.length}`, source: a, target: b, label: label || undefined, dashed, plain })
          }
        left = right
        rest = right.rest
      }
    }
  }
  // an edge to a subgraph id points at the subgraph itself (endpoint = group id), not at a new node
  for (const g of groups) nodes.delete(g.id)
  const list = [...nodes.values()]
  const kept = groups.filter((g) => list.some((n) => n.group === g.id) || groups.some((c) => c.parent === g.id))
  const ends = new Set([...list.map((n) => n.id), ...kept.map((g) => g.id)])
  return { dir, nodes: list, edges: edges.filter((e) => ends.has(e.source) && ends.has(e.target)), groups: kept }
}

function splitStatements(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let q = false
  let depth = 0
  for (const ch of line) {
    if (ch === '"') q = !q
    else if (!q && '[({'.includes(ch)) depth++
    else if (!q && '])}'.includes(ch)) depth = Math.max(0, depth - 1)
    if (ch === ';' && !q && depth === 0) {
      out.push(cur)
      cur = ''
    } else cur += ch
  }
  out.push(cur)
  return out
}

function findClose(body: string, close: string): number {
  let q = false
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '"') q = !q
    else if (!q && body.startsWith(close, i)) return i
  }
  return -1
}

// ---------------------------------------------------------------- C4

const C4_COLORS: Record<string, string> = { person: '#a78bfa', system: '#818cf8', container: '#22d3ee', component: '#34d399', external: '#94a3b8' }

function parseC4(code: string) {
  const nodes: GNode[] = []
  const edges: GEdge[] = []
  const groups: GGroup[] = []
  const stack: string[] = []
  for (const raw of code.split('\n')) {
    const s = raw.trim()
    if (s === '}') {
      stack.pop()
      continue
    }
    const m = /^(\w+)\s*\((.*)\)\s*(\{)?\s*$/.exec(s)
    if (!m) continue
    const [, fn, argStr, brace] = m
    const args = splitArgs(argStr)
    const f = fn.toLowerCase()
    if (/boundary$/.test(f) || f === 'enterprise_boundary') {
      groups.push({ id: args[0], label: args[1] ?? args[0], parent: stack.at(-1) })
      if (brace) stack.push(args[0])
      continue
    }
    if (/^(bi)?rel/.test(f)) {
      if (args.length >= 2)
        edges.push({ id: `e${edges.length}`, source: args[0], target: args[1], label: [args[2], args[3] && `[${args[3]}]`].filter(Boolean).join(' '), plain: f.startsWith('birel') })
      continue
    }
    if (/^(update|layout|title)/.test(f)) continue
    const ext = f.endsWith('_ext')
    const isPerson = f.startsWith('person')
    const isDb = /db/.test(f)
    const isContainer = f.startsWith('container')
    const isComponent = f.startsWith('component')
    const tech = isContainer || isComponent ? args[2] : undefined
    const desc = isContainer || isComponent ? args[3] : args[2]
    nodes.push({
      id: args[0],
      label: args[1] ?? args[0],
      sub: [tech && `[${tech}]`, desc].filter(Boolean).join(' '),
      shape: isPerson ? 'person' : isDb ? 'db' : ext ? 'external' : 'box',
      color: ext ? C4_COLORS.external : isPerson ? C4_COLORS.person : isContainer ? C4_COLORS.container : isComponent ? C4_COLORS.component : C4_COLORS.system,
      group: stack.at(-1),
    })
  }
  return { dir: 'TB' as GraphDir, nodes, edges: edges.filter((e) => nodes.some((n) => n.id === e.source) && nodes.some((n) => n.id === e.target)), groups }
}

function splitArgs(s: string): string[] {
  const out: string[] = []
  let cur = ''
  let q = false
  for (const ch of s) {
    if (ch === '"') {
      q = !q
      continue
    }
    if (ch === ',' && !q) {
      out.push(cur.trim())
      cur = ''
    } else cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out.map((a) => a.replace(/^\$\w+\s*=\s*/, '').trim())
}

// ---------------------------------------------------------------- ER

function parseEr(code: string) {
  const nodes = new Map<string, GNode>()
  const edges: GEdge[] = []
  const touch = (id: string) => nodes.get(id) ?? nodes.set(id, { id, label: id, shape: 'entity', color: '#38bdf8' }).get(id)!
  let inEntity: GNode | null = null
  const attrs = new Map<string, string[]>()
  for (const raw of code.split('\n').slice(1)) {
    const s = raw.trim()
    if (!s || s.startsWith('%%')) continue
    if (inEntity) {
      if (s === '}') inEntity = null
      else (attrs.get(inEntity.id) ?? attrs.set(inEntity.id, []).get(inEntity.id)!).push(s.split(/\s+/).slice(0, 2).reverse().join(': '))
      continue
    }
    const ent = /^([\w-]+)(?:\s*\["?([^"\]]+)"?\])?\s*\{\s*$/.exec(s)
    if (ent) {
      inEntity = touch(ent[1])
      if (ent[2]) inEntity.label = ent[2]
      continue
    }
    const rel = /^([\w-]+)\s+([|}o][|o]?(?:--|\.\.)[|o]?[|{o])\s+([\w-]+)\s*:\s*(.+)$/.exec(s)
    if (rel) {
      touch(rel[1])
      touch(rel[3])
      edges.push({ id: `e${edges.length}`, source: rel[1], target: rel[3], label: `${cleanLabel(rel[4])} ${rel[2]}`, dashed: rel[2].includes('..'), plain: true })
      continue
    }
    const lone = /^([\w-]+)$/.exec(s)
    if (lone) touch(lone[1])
  }
  for (const [id, a] of attrs) {
    const n = nodes.get(id)!
    n.sub = a.slice(0, 8).join('\n') + (a.length > 8 ? `\n… +${a.length - 8}` : '')
  }
  return { dir: 'LR' as GraphDir, nodes: [...nodes.values()], edges, groups: [] }
}
