import { tr } from '../i18n/index.ts'
import { isDrawingPath } from './drawio.ts'
import {
  buildFamilies,
  buildIdRegex,
  buildExactId,
  expandMatch,
  familyOf,
  normalizeStatus,
  stripMd,
} from './ids.ts'
import type {
  Diagram,
  Doc,
  DocFile,
  DocHeader,
  Edge,
  Entity,
  GlossaryTerm,
  Heading,
  Mention,
  ProjectModel,
} from './types.ts'

export function slugify(s: string): string {
  // matches github-slugger (used by rehype-slug) closely enough for our headings
  return stripMd(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-')
}

export function splitRow(line: string): string[] {
  let s = line.trim()
  if (s.startsWith('|')) s = s.slice(1)
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1)
  const cells: string[] = []
  let cur = ''
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (c === '\\' && s[i + 1] === '|') {
      cur += '\\|'
      i++
    } else if (c === '|') {
      cells.push(cur.trim())
      cur = ''
    } else cur += c
  }
  cells.push(cur.trim())
  return cells
}

const isSep = (l: string) => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l)

export function resolvePath(fromDoc: string, href: string): string | null {
  if (/^[a-z]+:/i.test(href) || href.startsWith('#')) return null
  const clean = href.split('#')[0].split('?')[0]
  if (!clean) return null
  const base = fromDoc.split('/').slice(0, -1)
  const parts = clean.startsWith('/') ? [] : [...base]
  for (const seg of clean.replace(/^\/?docs\//, '').split('/')) {
    if (seg === '..') parts.pop()
    else if (seg && seg !== '.') parts.push(seg)
  }
  return parts.join('/')
}

interface RawTable {
  docPath: string
  headers: string[]
  rows: { cells: string[]; line: number }[]
  line: number
  section: string
  sectionPath: string[]
}

interface ParsedDoc {
  doc: Doc
  tables: RawTable[]
  lineSections: string[]
}

function parseDoc(f: DocFile): ParsedDoc {
  const lines = f.text.split('\n')
  const headings: Heading[] = []
  const diagrams: Diagram[] = []
  const tables: RawTable[] = []
  const links = new Set<string>()
  const lineSections: string[] = []
  const stack: string[] = []
  let fence: string | null = null
  let fenceStart = 0
  let fenceBuf: string[] = []
  let current = ''
  let table: RawTable | null = null
  const slugCount = new Map<string, number>()

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    lineSections.push(current)
    const fm = line.match(/^\s*(```+|~~~+)\s*([\w-]*)/)
    if (fence) {
      if (fm && line.trim().startsWith(fence)) {
        if (fenceBuf[0] === '__mermaid__') {
          diagrams.push({
            docPath: f.path,
            line: fenceStart + 1,
            code: fenceBuf.slice(1).join('\n'),
            heading: current,
            index: diagrams.length,
          })
        }
        fence = null
      } else fenceBuf.push(line)
      continue
    }
    if (fm) {
      fence = fm[1]
      fenceStart = i
      fenceBuf = fm[2] === 'mermaid' ? ['__mermaid__'] : ['']
      table = null
      continue
    }
    const hm = line.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/)
    if (hm) {
      const level = hm[1].length
      const text = stripMd(hm[2])
      let slug = slugify(hm[2])
      const n = slugCount.get(slug) ?? 0
      slugCount.set(slug, n + 1)
      if (n) slug = `${slug}-${n}`
      headings.push({ level, text, slug, line: i + 1 })
      stack.length = level - 1
      stack[level - 1] = text
      current = text
      lineSections[i] = current
      table = null
      continue
    }
    for (const m of line.matchAll(/\]\(([^)\s]+)\)/g)) {
      const p = resolvePath(f.path, m[1])
      if (p && p.endsWith('.md')) links.add(p)
    }
    if (line.trim().startsWith('|')) {
      if (!table && i + 1 < lines.length && isSep(lines[i + 1])) {
        table = {
          docPath: f.path,
          headers: splitRow(line).map(stripMd),
          rows: [],
          line: i + 1,
          section: current,
          sectionPath: stack.filter(Boolean),
        }
        tables.push(table)
        i++
        lineSections.push(current)
        continue
      }
      if (table) table.rows.push({ cells: splitRow(line), line: i + 1 })
      continue
    }
    table = null
  }

  // header blockquote at the top
  const header: DocHeader = {}
  for (const l of lines.slice(0, 40)) {
    if (!l.startsWith('>')) continue
    const t = l.replace(/^>\s*/, '')
    const plain = stripMd(t)
    // documents may be in Spanish or English
    if (/^(fuente de verdad|source of truth)/i.test(plain)) header.sourceOf = plain.replace(/^(?:fuente de verdad(?: de)?|source of truth(?: of| for)?):?\s*/i, '')
    else if (/^(estado|status)\b/i.test(plain)) header.status = plain.replace(/^(estado|status):?\s*/i, '')
    else if (/^(referencias|references)/i.test(plain)) header.refs = plain.replace(/^(?:referencias|references):?\s*/i, '')
    else if (/^(última revisión|last review)/i.test(plain) && !header.status) header.status = plain
  }

  const parts = f.path.split('/')
  const h1 = headings.find((h) => h.level === 1)
  const doc: Doc = {
    path: f.path,
    folder: parts.length > 1 ? parts[0] : '',
    name: parts[parts.length - 1],
    title: h1?.text ?? parts[parts.length - 1].replace(/\.md$/, ''),
    header,
    headings,
    diagrams,
    links: [...links],
    text: f.text,
    isArchive: parts[0] === 'archive',
    mentions: [],
  }
  return { doc, tables, lineSections }
}

function findPrefixTable(readme: ParsedDoc | undefined) {
  if (!readme) return []
  const t = readme.tables.find(
    (t) => /prefijo|prefix/i.test(t.headers[0] ?? '') && t.headers.length >= 2 && t.rows.some((r) => /DEC|ADR/.test(r.cells[0])),
  )
  if (!t) return []
  const srcIdx = t.headers.findIndex((h) => /fuente|source/i.test(h))
  return t.rows.map((r) => ({ prefix: r.cells[0], type: r.cells[1] ?? '', source: srcIdx >= 0 ? r.cells[srcIdx] ?? '' : '' }))
}

const pickColumn = (cols: Record<string, string>, re: RegExp) => {
  for (const [k, v] of Object.entries(cols)) if (re.test(k)) return v
  return undefined
}

export function buildModel(name: string, files: DocFile[]): ProjectModel {
  const parsed = files
    .filter((f) => f.path.endsWith('.md'))
    .sort((a, b) => a.path.localeCompare(b.path))
    .map(parseDoc)
  const byPath = new Map(parsed.map((p) => [p.doc.path, p]))
  const readme = byPath.get('README.md')
  const families = buildFamilies(findPrefixTable(readme))
  const idRegex = buildIdRegex(families.keys())
  const exactId = buildExactId(families.keys())
  const pendingListings: { id: string; listing: Entity['listedIn'][number] }[] = []
  const isSourceFor = (family: string, path: string) => {
    const src = families.get(family)?.source
    if (!src) return false
    return src.endsWith('/') ? path.startsWith(src) : path === src
  }

  const entities = new Map<string, Entity>()
  const definitionRows = new Set<string>() // `${path}:${line}`

  // 1) Definitions from table rows in the family's source file
  for (const p of parsed) {
    for (const t of p.tables) {
      for (const r of t.rows) {
        const rawFirst = r.cells[0] ?? ''
        const first = stripMd(rawFirst)
        if (!exactId.test(first)) continue
        const id = first
        const family = familyOf(id)
        const columns: Record<string, string> = {}
        t.headers.forEach((h, i) => {
          if (i > 0 && r.cells[i] !== undefined) columns[h || `col${i}`] = r.cells[i]
        })
        if (!isSourceFor(family, p.doc.path)) {
          const e = entities.get(id)
          const listing = { docPath: p.doc.path, line: r.line, columns }
          if (e) e.listedIn.push(listing)
          else pendingListings.push({ id, listing })
          continue
        }
        if (entities.has(id) && entities.get(id)!.definedIn) continue
        const struck = /^\s*~~/.test(rawFirst)
        const statusCol = pickColumn(columns, /^(estado|status)$/i)
        const rowText = Object.values(columns).join(' ')
        const hint = t.sectionPath.join(' ')
        const explicit = statusCol ?? boldStatus(rowText)
        let status = struck ? 'superseded' : normalizeStatus(explicit ?? '', hint)
        if (status === 'unknown' && !statusCol && ['DEC', 'ASM', 'LEG'].includes(family)) status = normalizeStatus(rowText.slice(0, 160))
        const titleCol =
          pickColumn(columns, /^(decisi|regla|rule|requer|requirement|t[ií]tulo|title|criterio|criterion|riesgo|risk|amenaza|threat|[ií]tem|descrip|hip[oó]tesis|assumption|tema|topic|pendiente|pending)/i) ??
          Object.values(columns)[0] ??
          ''
        entities.set(id, {
          id,
          family,
          definedIn: p.doc.path,
          line: r.line,
          section: t.section,
          title: truncate(stripMd(titleCol), 220),
          columns,
          status,
          statusText: stripMd(statusCol ?? ''),
          listedIn: [],
        })
        definitionRows.add(`${p.doc.path}:${r.line}`)
      }
    }
  }

  // 2) ADR files: `# ADR-0001 — Title` + key/value table
  for (const p of parsed) {
    if (!p.doc.path.startsWith('adr/') || /template|0000/.test(p.doc.name)) continue
    const m = p.doc.text.match(/^#\s+(ADR-\d{3,5})\s*[—–:-]\s*(.+)$/m)
    if (!m) continue
    const id = m[1]
    const kv = p.tables.find((t) => /campo|field/i.test(t.headers[0] ?? ''))
    const columns: Record<string, string> = {}
    if (kv) for (const r of kv.rows) columns[stripMd(r.cells[0])] = r.cells[1] ?? ''
    else {
      // some ADRs use "- **Estado:** …" lines
      for (const l of p.doc.text.split('\n').slice(0, 30)) {
        const mm = l.match(/^[-*]?\s*\*\*([^*:]+):?\*\*:?\s*(.+)$/)
        if (mm) columns[mm[1].trim()] = mm[2]
      }
    }
    const statusCol = pickColumn(columns, /^(estado|status)$/i) ?? ''
    entities.set(id, {
      id,
      family: 'ADR',
      definedIn: p.doc.path,
      line: 1,
      section: '',
      title: stripMd(m[2]),
      columns,
      status: normalizeStatus(statusCol),
      statusText: stripMd(statusCol),
      listedIn: [],
    })
  }

  // 3) F§ from PROJECT_FOUNDATION numbered headings
  const foundationSrc = families.get('F§')?.source ?? 'product/PROJECT_FOUNDATION.md'
  const foundation = byPath.get(foundationSrc)
  if (foundation) {
    for (const h of foundation.doc.headings) {
      const m = h.text.match(/^(?:§\s*)?(\d+(?:\.\d+)*)\.?\s+(.+)$/)
      if (!m || h.level > 3) continue
      const id = `F§${m[1]}`
      if (entities.has(id)) continue
      entities.set(id, {
        id,
        family: 'F§',
        definedIn: foundation.doc.path,
        line: h.line,
        section: h.text,
        title: m[2],
        columns: { [tr('indexer.section')]: h.text },
        status: 'approved',
        // read lazily: the model is built once but must follow the current language
        get statusText() {
          return tr('indexer.immutable')
        },
        listedIn: [],
      })
    }
  }

  for (const { id, listing } of pendingListings.splice(0)) {
    const e = entities.get(id)
    if (e) e.listedIn.push(listing)
    else ghost(entities, id).listedIn.push(listing)
  }

  // 4) Mentions & edges
  const mentions = new Map<string, Mention[]>()
  const edges: Edge[] = []
  const rowOwner = new Map<string, string>() // `${path}:${line}` -> defining id
  for (const e of entities.values()) if (e.definedIn) rowOwner.set(`${e.definedIn}:${e.line}`, e.id)

  for (const p of parsed) {
    const lines = p.doc.text.split('\n')
    const docMentions = new Set<string>()
    const isAdr = p.doc.path.startsWith('adr/') ? entities.get(p.doc.text.match(/^#\s+(ADR-\d{3,5})/m)?.[1] ?? '') : undefined
    let inFence = false
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      if (/^\s*(```|~~~)/.test(line)) inFence = !inFence
      if (inFence && !/mermaid/.test(line)) {
        // still scan code: diagrams often carry IDs; cheap enough
      }
      const ids = scanIds(line, idRegex)
      if (!ids.length) continue
      const owner = rowOwner.get(`${p.doc.path}:${i + 1}`) ?? (isAdr && !isAdr.id.startsWith('ADR-NNNN') ? isAdr.id : undefined)
      const section = p.lineSections[i] ?? ''
      for (const id of ids) {
        if (id === owner) continue
        // IDs produced by expanding a range only count when they exist
        if (!entities.has(id) && !line.includes(id) && !entities.has(id.split('.')[0])) continue
        docMentions.add(id)
        if (!entities.has(id)) {
          // F§3.1 → F§3 fallback
          const parent = id.startsWith('F§') ? id.split('.')[0] : null
          if (!(parent && entities.has(parent))) ghost(entities, id)
        }
        const list = mentions.get(id) ?? []
        if (list.length < 400) list.push({ id, docPath: p.doc.path, line: i + 1, section, context: truncate(stripMd(line), 280) })
        mentions.set(id, list)
        if (owner && !p.doc.isArchive) edges.push({ a: owner, b: canonical(entities, id), docPath: p.doc.path, line: i + 1 })
      }
    }
    p.doc.mentions = [...docMentions]
  }

  const neighbors = new Map<string, Set<string>>()
  for (const e of edges) {
    if (e.a === e.b) continue
    ;(neighbors.get(e.a) ?? neighbors.set(e.a, new Set()).get(e.a)!).add(e.b)
    ;(neighbors.get(e.b) ?? neighbors.set(e.b, new Set()).get(e.b)!).add(e.a)
  }

  // 5) Glossary
  const glossary = new Map<string, GlossaryTerm>()
  const gloss = parsed.find((p) => /GLOSSARY|GLOSARIO/i.test(p.doc.name))
  if (gloss) {
    for (const t of gloss.tables) {
      const defIdx = t.headers.findIndex((h) => /definici|definition|significado|descrip/i.test(h))
      if (defIdx < 0) continue
      for (const r of t.rows) {
        const termCells = r.cells.slice(0, defIdx)
        const codes = termCells.flatMap((c) => [...c.matchAll(/`([^`]+)`/g)].map((m) => m[1]))
        const plain = termCells.map(stripMd).flatMap((c) => c.split(/\s*[·/]\s*/))
        const keys = [...new Set([...codes, ...plain].map((s) => s.trim()).filter((s) => s && s.length < 60 && s !== '—'))]
        if (!keys.length) continue
        const term: GlossaryTerm = {
          key: codes[0] ?? keys[0],
          aliases: keys,
          definition: stripMd(r.cells[defIdx] ?? ''),
          docPath: gloss.doc.path,
          line: r.line,
        }
        for (const k of keys) if (!glossary.has(k)) glossary.set(k, term)
      }
    }
  }

  const docs = new Map(parsed.map((p) => [p.doc.path, p.doc]))
  const title = readme?.doc.title ?? name
  return {
    name,
    title,
    statusLine: readme?.doc.header.status ?? '',
    docs,
    entities,
    mentions,
    edges,
    neighbors,
    families,
    glossary,
    diagrams: parsed.flatMap((p) => p.doc.diagrams),
    drawings: new Map(files.filter((f) => isDrawingPath(f.path)).map((f) => [f.path.slice('diagrams/'.length, -'.drawio'.length), f.text])),
    idRegex,
  }
}

function canonical(entities: Map<string, Entity>, id: string) {
  if (entities.has(id)) return id
  if (id.startsWith('F§')) {
    const parent = id.split('.')[0]
    if (entities.has(parent)) return parent
  }
  return id
}

function ghost(entities: Map<string, Entity>, id: string): Entity {
  const e: Entity = {
    id,
    family: familyOf(id),
    definedIn: null,
    line: 0,
    section: '',
    title: '',
    columns: {},
    status: 'unknown',
    statusText: '',
    listedIn: [],
  }
  entities.set(id, e)
  return e
}

function boldStatus(text: string): string | undefined {
  const m = text.match(/\*\*([^*]*(?:APROBAD|PROPUEST|PENDIENTE|DIFERID|SUPERSEDED|RECHAZAD|ACCEPTED|PROPOSED|CERRAD|APPROVED|PENDING|DEFERRED|REJECTED|CLOSED)[^*]*)\*\*/i)
  if (m) return m[1]
  return /SUPERSEDED/.test(text) ? 'SUPERSEDED' : undefined
}

function truncate(s: string, n: number) {
  return s.length > n ? s.slice(0, n - 1) + '…' : s
}

/** Find IDs in a line, expanding ranges and comma lists that carry the prefix (`DEC-029, 031, 053–056`). */
export function scanIds(line: string, re: RegExp): string[] {
  const out: string[] = []
  re.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(line))) {
    const raw = m[0]
    out.push(...expandMatch(raw))
    // carried-prefix list
    const last = raw.split(/\s?[…–]\s?/)[0]
    const pm = last.match(/^(.*-)(\d+)$/)
    if (!pm) continue
    const prefix = pm[1]
    const width = pm[2].length
    const rest = line.slice(m.index + raw.length)
    const lm = rest.match(new RegExp(`^(?:\\s*(?:,|y|e|and)\\s*\\d{${width}}(?:\\s?[…–]\\s?\\d{${width}})?(?![\\d-]))+`))
    if (lm) {
      for (const part of lm[0].matchAll(new RegExp(`(\\d{${width}})(?:\\s?[…–]\\s?(\\d{${width}}))?`, 'g'))) {
        if (part[2]) out.push(...expandMatch(`${prefix}${part[1]}…${part[2]}`))
        else out.push(prefix + part[1])
      }
      re.lastIndex = m.index + raw.length + lm[0].length
    }
  }
  return [...new Set(out)]
}
