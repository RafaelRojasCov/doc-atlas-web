import { describe, expect, it } from 'vitest'
import { toDrawio } from './drawio'
import { drawioToGraph } from './drawioImport'
import type { Graph } from './graph'

const base: Graph = {
  key: 'modules',
  title: 'Modules',
  source: 'x',
  dir: 'LR',
  groups: [{ id: 'core', label: 'Core' }],
  nodes: [
    { id: 'A', label: 'Alpha', sub: 'first & best', shape: 'round', color: '#ff0000', entityId: 'DEC-001', group: 'core' },
    { id: 'B', label: 'Beta', shape: 'box', docPath: 'product/B.md' },
  ],
  edges: [{ id: 'e1', source: 'A', target: 'B', label: 'uses', dashed: true }],
}
const pos = { A: { x: 10, y: 20 }, B: { x: 300, y: 40 } }

describe('drawioToGraph', () => {
  it('round-trips an export, keeping links to IDs and documents', async () => {
    const r = (await drawioToGraph(toDrawio(base, pos), base))!
    expect(r.graph.nodes).toEqual(base.nodes)
    expect(r.graph.edges).toEqual([{ id: 'e1', source: 'A', target: 'B', label: 'uses', dashed: true }])
    expect(r.graph.groups).toEqual(base.groups)
    expect(r.positions).toEqual(pos)
  })

  it('reflects edits: moved, renamed, added and deleted nodes', async () => {
    let xml = toDrawio(base, pos)
    xml = xml.replace('x="300" y="40"', 'x="500" y="90"') // move B
    xml = xml.replace('&lt;b&gt;Alpha&lt;/b&gt;', '&lt;b&gt;Alpha 2&lt;/b&gt;') // rename A
    xml = xml.replace(
      '</root>',
      '<mxCell id="new1" value="Gamma" style="ellipse;strokeColor=#00ff00;" vertex="1" parent="1"><mxGeometry x="5" y="6" width="80" height="40" as="geometry" /></mxCell>' +
        '<mxCell id="ne" value="" style="endArrow=none;" edge="1" parent="1" source="n1" target="new1"><mxGeometry relative="1" as="geometry" /></mxCell></root>',
    )
    const r = (await drawioToGraph(xml, base))!
    expect(r.positions.B).toEqual({ x: 500, y: 90 })
    const a = r.graph.nodes.find((n) => n.id === 'A')!
    expect(a.label).toBe('Alpha 2')
    expect(a.entityId).toBe('DEC-001') // still linked
    const g = r.graph.nodes.find((n) => n.id === 'x-new1')!
    expect(g).toMatchObject({ label: 'Gamma', shape: 'round', color: '#00ff00' })
    expect(r.graph.edges.find((e) => e.id === 'ne')).toMatchObject({ source: 'B', target: 'x-new1', plain: true })

    // delete A: its edge and (now empty) group go with it
    const without = xml.replace(/<mxCell id="n0"[\s\S]*?<\/mxCell>/, '')
    const r2 = (await drawioToGraph(without, base))!
    expect(r2.graph.nodes.map((n) => n.id)).toEqual(['B', 'x-new1'])
    expect(r2.graph.edges.map((e) => e.id)).toEqual(['ne'])
    expect(r2.graph.groups).toEqual([])
  })

  it('reads draw.io files that wrap cells in <object> and compress the model', async () => {
    const model = '<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/><object label="Hi &lt;b&gt;there&lt;/b&gt;" id="7"><mxCell style="rounded=1;" vertex="1" parent="1"><mxGeometry x="1" y="2" width="9" height="9" as="geometry"/></mxCell></object></root></mxGraphModel>'
    const plain = await drawioToGraph(`<mxfile><diagram id="d">${model}</diagram></mxfile>`, base)
    expect(plain!.graph.nodes).toMatchObject([{ id: 'x-7', label: 'Hi there' }])
    const bytes = new TextEncoder().encode(encodeURIComponent(model))
    const deflated = await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer()
    const b64 = btoa(String.fromCharCode(...new Uint8Array(deflated)))
    expect((await drawioToGraph(`<mxfile><diagram id="d">${b64}</diagram></mxfile>`, base))!.graph.nodes[0].label).toBe('Hi there')
  })

  it('returns null for anything that is not a drawing', async () => {
    expect(await drawioToGraph('hello', base)).toBeNull()
    expect(await drawioToGraph('<mxfile><diagram>!!!notbase64</diagram></mxfile>', base)).toBeNull()
  })
})
