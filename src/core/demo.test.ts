/// <reference types="node" />
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildModel } from './indexer.ts'
import { mermaidToGraph } from './mermaidGraph.ts'
import { trace } from './queries.ts'
import type { DocFile, ProjectModel } from './types.ts'

/** The bundled sample exists in Spanish (demo/docs) and English (demo/docs-en) and must index to the same model. */

const root = fileURLToPath(new URL('../../demo', import.meta.url))

function read(dir: string): DocFile[] {
  const out: DocFile[] = []
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name)
      if (statSync(p).isDirectory()) walk(p)
      else if (name.endsWith('.md')) out.push({ path: relative(join(root, dir), p).split('\\').join('/'), text: readFileSync(p, 'utf8') })
    }
  }
  walk(join(root, dir))
  return out
}

const files = { es: read('docs'), en: read('docs-en') }
const models: Record<'es' | 'en', ProjectModel> = { es: buildModel('demo', files.es), en: buildModel('demo', files.en) }

const countBy = <T>(items: Iterable<T>, key: (t: T) => string) => {
  const m: Record<string, number> = {}
  for (const i of items) m[key(i)] = (m[key(i)] ?? 0) + 1
  return Object.fromEntries(Object.entries(m).sort(([a], [b]) => a.localeCompare(b)))
}

describe.each(['es', 'en'] as const)('sample project (%s)', (lang) => {
  const m = models[lang]
  it('indexes 16 docs and the expected IDs', () => {
    expect(m.docs.size).toBe(16)
    expect(m.entities.size).toBe(52)
    expect([...m.entities.values()].filter((e) => !e.definedIn)).toEqual([])
  })
  it('has the README title of its language', () => {
    expect(m.title).toBe(lang === 'en' ? 'Huertia — Discovery & Architecture Documentation' : 'Huertia — Documentación de Discovery & Architecture')
    expect(m.docs.get('README.md')?.header.status).toMatch(lang === 'en' ? /^PROPOSED/ : /^PROPUESTA/)
  })
})

describe('Spanish and English samples build the same model', () => {
  const es = models.es
  const en = models.en
  const defined = (m: ProjectModel) => [...m.entities.values()].filter((e) => e.definedIn)

  it('has the same file tree', () => {
    expect(files.en.map((f) => f.path).sort()).toEqual(files.es.map((f) => f.path).sort())
  })
  it('has the same line count per file (line-oriented layout)', () => {
    for (const f of files.es) {
      const en = files.en.find((x) => x.path === f.path)!
      expect(en.text.split('\n').length, f.path).toBe(f.text.split('\n').length)
    }
  })
  it('has the same entities per family', () => {
    expect(countBy(es.entities.values(), (e) => e.family)).toEqual(countBy(en.entities.values(), (e) => e.family))
    expect([...en.entities.keys()].sort()).toEqual([...es.entities.keys()].sort())
  })
  it('has the same ID prefix table (families and source files)', () => {
    const fam = (m: ProjectModel) => [...m.families.values()].map((f) => [f.family, f.source]).sort()
    expect(fam(en)).toEqual(fam(es))
  })
  it('has the same statuses', () => {
    expect(countBy(defined(en), (e) => e.status)).toEqual(countBy(defined(es), (e) => e.status))
    for (const e of defined(es)) expect(en.entities.get(e.id)?.status, e.id).toBe(e.status)
  })
  it('defines every ID in the same file and line', () => {
    for (const e of defined(es)) {
      const o = en.entities.get(e.id)!
      expect([o.definedIn, o.line], e.id).toEqual([e.definedIn, e.line])
    }
  })
  it('has the same traceability', () => {
    expect(en.edges.length).toBe(es.edges.length)
    for (const id of ['DEC-001', 'DEC-003', 'BR-RES-001', 'ADR-0002', 'RISK-P-001', 'BL-005', 'F§1']) {
      const a = trace(es, id)!
      const b = trace(en, id)!
      expect(b.columns.map((c) => c.ids.length), id).toEqual(a.columns.map((c) => c.ids.length))
      expect(b.columns.flatMap((c) => c.ids.map((x) => x.id)).sort(), id).toEqual(a.columns.flatMap((c) => c.ids.map((x) => x.id)).sort())
      expect((en.neighbors.get(id) ?? new Set()).size, id).toBe((es.neighbors.get(id) ?? new Set()).size)
    }
  })
  it('has the same diagrams', () => {
    expect(en.diagrams.length).toBe(es.diagrams.length)
    expect(en.diagrams.length).toBeGreaterThanOrEqual(5)
    expect(en.diagrams.map((d) => [d.docPath, d.line, d.code.split('\n')[0]])).toEqual(es.diagrams.map((d) => [d.docPath, d.line, d.code.split('\n')[0]]))
  })
  it('turns the diagrams into graphs of the same shape', () => {
    const shape = (m: ProjectModel) =>
      m.diagrams.map((d) => {
        const g = mermaidToGraph(d.code, 'k', 't', 's')
        return g ? [g.nodes.length, g.edges.length] : null
      })
    expect(shape(en)).toEqual(shape(es))
    expect(shape(en).filter(Boolean).length).toBeGreaterThanOrEqual(2)
  })
  it('has the same glossary size, doc links and headings', () => {
    expect(new Set(en.glossary.values()).size).toBe(new Set(es.glossary.values()).size)
    for (const [path, d] of es.docs) {
      const o = en.docs.get(path)!
      expect(o.links.filter((l) => es.docs.has(l)).sort(), path).toEqual(d.links.filter((l) => es.docs.has(l)).sort())
      expect(o.headings.map((h) => [h.level, h.line]), path).toEqual(d.headings.map((h) => [h.level, h.line]))
    }
  })
})
