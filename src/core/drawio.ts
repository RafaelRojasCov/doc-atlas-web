import type { GNode, Graph, Positions } from './graph.ts'
import { groupBoxes, nodeSize } from './layout.ts'

export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\n/g, '&#10;')
const html = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>')

/** Mix a #rrggbb color with white (t = share of white). */
function tint(hex: string, t: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex)
  if (!m) return '#ffffff'
  const n = parseInt(m[1], 16)
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * t))
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

function nodeStyle(n: GNode): string {
  const color = n.color ?? '#8b5cf6'
  const base = `whiteSpace=wrap;html=1;strokeColor=${color};fillColor=${tint(color, 0.86)};fontColor=#18181b;strokeWidth=2;spacing=6;fontSize=12;`
  switch (n.shape) {
    case 'round':
      return `rounded=1;arcSize=40;${base}`
    case 'person':
      return `rounded=1;arcSize=30;${base}`
    case 'db':
      return `shape=cylinder3;boundedLbl=1;backgroundOutline=1;size=10;${base}`
    case 'decision':
      return `shape=hexagon;perimeter=hexagonPerimeter2;size=0.08;${base}`
    case 'external':
      return `rounded=1;dashed=1;${base.replace(/fillColor=[^;]+/, 'fillColor=#f4f4f5')}`
    case 'entity':
      return `rounded=0;align=left;verticalAlign=top;${base}`
    default:
      return `rounded=1;arcSize=12;${base}`
  }
}

export function nodeLabel(n: GNode): string {
  const title = n.shape === 'person' ? `👤 ${n.label}` : n.label
  const sub = n.sub ? `<br><font style="font-size:10px" color="#52525b">${html(n.sub)}</font>` : ''
  return `<b>${html(title)}</b>${sub}`
}

/**
 * draw.io (diagrams.net) file from a graph and its current positions. Groups become dashed frames behind
 * the nodes; nodes keep their family/C4 color; edges are orthogonal with the original label.
 */
export function toDrawio(g: Graph, pos: Positions): string {
  const cells: string[] = ['<mxCell id="0" />', '<mxCell id="1" parent="0" />']
  const cid = new Map<string, string>()
  g.nodes.forEach((n, i) => cid.set(n.id, `n${i}`))
  for (const grp of g.groups) cid.set(grp.id, `g-${esc(grp.id)}`)

  for (const b of groupBoxes(g, pos)) {
    cells.push(
      `<mxCell id="g-${esc(b.id)}" value="${esc(b.label)}" style="rounded=1;arcSize=4;dashed=1;fillColor=none;strokeColor=#a1a1aa;verticalAlign=top;align=left;spacingLeft=10;spacingTop=4;fontStyle=1;fontColor=#52525b;html=1;" vertex="1" parent="1"><mxGeometry x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" as="geometry" /></mxCell>`,
    )
  }
  for (const n of g.nodes) {
    const p = pos[n.id] ?? { x: 0, y: 0 }
    const { w, h } = nodeSize(n)
    const tip = [n.entityId, n.docPath].filter(Boolean).join(' · ')
    cells.push(
      `<mxCell id="${cid.get(n.id)}" value="${esc(nodeLabel(n))}" style="${nodeStyle(n)}${tip ? `tooltip=${esc(tip).replace(/;/g, ',')};` : ''}" vertex="1" parent="1"><mxGeometry x="${p.x}" y="${p.y}" width="${w}" height="${h}" as="geometry" /></mxCell>`,
    )
  }
  for (const e of g.edges) {
    const s = cid.get(e.source)
    const t = cid.get(e.target)
    if (!s || !t) continue
    const style = `edgeStyle=orthogonalEdgeStyle;rounded=1;html=1;strokeColor=#71717a;fontSize=10;fontColor=#3f3f46;labelBackgroundColor=#ffffff;${e.dashed ? 'dashed=1;' : ''}${e.plain ? 'endArrow=none;' : 'endArrow=block;endFill=1;'}`
    cells.push(`<mxCell id="${e.id}" value="${esc(e.label ?? '')}" style="${style}" edge="1" parent="1" source="${s}" target="${t}"><mxGeometry relative="1" as="geometry" /></mxCell>`)
  }
  const name = esc(g.title)
  return `<mxfile host="Doc Atlas" agent="Doc Atlas"><diagram id="doc-atlas" name="${name}"><mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="0" pageScale="1" math="0" shadow="0"><root>${cells.join('')}</root></mxGraphModel></diagram></mxfile>`
}

/** Where an edited diagram lives under the docs folder: `diagrams/<stem>.drawio`. */
export const DIAGRAMS_DIR = 'diagrams'
export const isDrawingPath = (relPath: string) => /^diagrams\/[^/]+\.drawio$/.test(relPath)

/** File-system friendly name for a graph key. */
export function fileStem(key: string): string {
  return key.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 120) || 'grafo'
}
