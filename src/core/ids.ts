import type { EntityStatus, FamilyInfo } from './types.ts'

/** Traceability chain rank: F§ → DEC → BR/FR/NFR → ADR → BL → AC. null = lateral. */
export const CHAIN: { label: string; families: string[] }[] = [
  { label: 'Fundación', families: ['F§'] },
  { label: 'Decisiones', families: ['DEC'] },
  { label: 'Requisitos y reglas', families: ['BR', 'FR', 'NFR'] },
  { label: 'Arquitectura', families: ['ADR'] },
  { label: 'Backlog', families: ['BL'] },
  { label: 'Aceptación', families: ['AC'] },
]

const DEFAULTS: Record<string, { label: string; source: string; color: string }> = {
  'F§': { label: 'Sección de la especificación', source: 'product/PROJECT_FOUNDATION.md', color: '#a78bfa' },
  DEC: { label: 'Decisión', source: 'product/DECISION_REGISTER.md', color: '#f59e0b' },
  ASM: { label: 'Hipótesis', source: 'product/DECISION_REGISTER.md', color: '#fbbf24' },
  BR: { label: 'Regla de negocio', source: 'product/BUSINESS_RULES.md', color: '#34d399' },
  FR: { label: 'Requerimiento funcional', source: 'product/FUNCTIONAL_REQUIREMENTS.md', color: '#22d3ee' },
  NFR: { label: 'Requerimiento no funcional', source: 'product/NON_FUNCTIONAL_REQUIREMENTS.md', color: '#38bdf8' },
  RISK: { label: 'Riesgo', source: 'product/RISKS.md', color: '#f87171' },
  LEG: { label: 'Pendiente legal', source: 'product/REGULATORY.md', color: '#fb923c' },
  ADR: { label: 'Decisión de arquitectura', source: 'adr/', color: '#818cf8' },
  TM: { label: 'Amenaza', source: 'security/THREAT_MODEL.md', color: '#f472b6' },
  AC: { label: 'Criterio de aceptación', source: 'testing/ACCEPTANCE_CRITERIA.md', color: '#a3e635' },
  BL: { label: 'Ítem de backlog', source: 'roadmap/BACKLOG.md', color: '#94a3b8' },
}
const EXTRA_COLORS = ['#e879f9', '#2dd4bf', '#facc15', '#60a5fa', '#c084fc', '#4ade80']

export function rankOf(family: string): number | null {
  const i = CHAIN.findIndex((c) => c.families.includes(family))
  return i < 0 ? null : i
}

export function familyOf(id: string): string {
  if (id.startsWith('F§')) return 'F§'
  return id.split('-')[0]
}

/** Build the family table from README's prefix table rows (prefix cell, type cell, source cell). */
export function buildFamilies(rows: { prefix: string; type: string; source: string }[]): Map<string, FamilyInfo> {
  const map = new Map<string, FamilyInfo>()
  for (const [family, d] of Object.entries(DEFAULTS)) {
    map.set(family, { family, label: d.label, source: d.source, rank: rankOf(family), color: d.color })
  }
  let extra = 0
  for (const r of rows) {
    const p = r.prefix.replace(/`/g, '').trim()
    const m = p.match(/^(F§|[A-Z]{1,6})(?=[-§]|n|$)/)
    if (!m) continue
    const family = m[1]
    if (family === 'PO') continue
    const src = r.source.match(/`([^`]+)`/)?.[1] ?? r.source.match(/\(([^)]+\.md)\)/)?.[1] ?? r.source.match(/\[([^\]]+)\]/)?.[1]
    const prev = map.get(family)
    map.set(family, {
      family,
      label: stripMd(r.type) || prev?.label || family,
      source: src?.replace(/^docs\//, '') ?? prev?.source,
      rank: rankOf(family),
      color: prev?.color ?? EXTRA_COLORS[extra++ % EXTRA_COLORS.length],
    })
  }
  return map
}

export function buildIdRegex(families: Iterable<string>): RegExp {
  const fams = [...families].filter((f) => f !== 'F§').sort((a, b) => b.length - a.length)
  // FAM(-SEG)*-NNN[a]  |  F§n(.m)*
  const core = `(?:${fams.join('|')})(?:-[A-Z][A-Z0-9]{0,9})*-\\d{1,5}[a-z]?`
  const f = `F§\\d+(?:\\.\\d+)*`
  // optional range tail: …|– then full ID or bare number
  const tail = `(?:\\s?[…–]\\s?(?:${core}|${f}|\\d{1,5}))?`
  return new RegExp(`(?<![A-Za-z0-9_-])(?:${core}|${f})${tail}(?![A-Za-z0-9])`, 'g')
}

export function buildExactId(families: Iterable<string>): RegExp {
  const fams = [...families].filter((f) => f !== 'F§').sort((a, b) => b.length - a.length)
  return new RegExp(`^(?:(?:${fams.join('|')})(?:-[A-Z][A-Z0-9]{0,9})*-\\d{1,5}[a-z]?|F§\\d+(?:\\.\\d+)*)$`)
}

/** Expand a match like `DEC-067…DEC-076`, `BR-RES-001…005`, `F§1–F§4` into the IDs it names. */
export function expandMatch(raw: string): string[] {
  const parts = raw.split(/\s?[…–]\s?/)
  const a = parts[0]
  if (parts.length < 2) return [a]
  const b = parts[1]
  if (a.startsWith('F§')) {
    const na = Number(a.slice(2).split('.')[0])
    const nb = Number(b.replace('F§', '').split('.')[0])
    if (a.includes('.') || !(nb > na) || nb - na > 200) return [a, b.startsWith('F§') ? b : `F§${b}`]
    return Array.from({ length: nb - na + 1 }, (_, i) => `F§${na + i}`)
  }
  const ma = a.match(/^(.*-)(\d+)([a-z]?)$/)
  if (!ma) return [a]
  const prefix = ma[1]
  const width = ma[2].length
  const na = Number(ma[2])
  let nb: number
  if (/^\d+$/.test(b)) nb = Number(b)
  else {
    const mb = b.match(/^(.*-)(\d+)[a-z]?$/)
    if (!mb || mb[1] !== prefix) return [a, b]
    nb = Number(mb[2])
  }
  if (!(nb > na) || nb - na > 500) return [a]
  return Array.from({ length: nb - na + 1 }, (_, i) => prefix + String(na + i).padStart(width, '0'))
}

export function stripMd(s: string): string {
  return s
    .replace(/~~/g, '')
    .replace(/\*\*|__/g, '')
    .replace(/`/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/\\\|/g, '|')
    .trim()
}

export function normalizeStatus(text: string, sectionHint = ''): EntityStatus {
  const t = (text || '').toUpperCase()
  const first = (re: RegExp) => {
    const m = t.match(re)
    return m ? m.index! : Infinity
  }
  const cands: [EntityStatus, number][] = [
    ['superseded', first(/SUPERSEDED|REEMPLAZAD/)],
    ['rejected', first(/RECHAZAD|REJECTED/)],
    ['delegated', first(/APROBAD[AO] \(DELEGADA\)|\(DELEGADA/)],
    ['approved', first(/APROBAD[AO]|APPROVED/)],
    ['accepted', first(/ACCEPTED|ACEPTAD/)],
    ['proposed', first(/PROPUEST[AO]|PROPOSED/)],
    ['pending', first(/PENDIENTE|PENDING|ABIERT[AO]/)],
    ['deferred', first(/DIFERID[AO]|DEFERRED/)],
    ['closed', first(/CERRAD[AO]|DONE|HECHO/)],
  ]
  cands.sort((x, y) => x[1] - y[1])
  if (cands[0][1] !== Infinity) {
    // superseded wins anywhere: it changes how the row must be read
    if (t.includes('SUPERSEDED')) return 'superseded'
    return cands[0][0]
  }
  const h = sectionHint.toLowerCase()
  if (/aprobad/.test(h)) return 'approved'
  if (/propuest/.test(h)) return 'proposed'
  if (/pendiente|abiert/.test(h)) return 'pending'
  if (/diferid/.test(h)) return 'deferred'
  return 'unknown'
}

export const STATUS_META: Record<EntityStatus, { label: string; cls: string }> = {
  approved: { label: 'Aprobada', cls: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30' },
  delegated: { label: 'Aprobada (delegada)', cls: 'bg-teal-500/15 text-teal-300 ring-teal-500/30' },
  accepted: { label: 'Aceptada', cls: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30' },
  proposed: { label: 'Propuesta', cls: 'bg-sky-500/15 text-sky-300 ring-sky-500/30' },
  pending: { label: 'Pendiente', cls: 'bg-amber-500/15 text-amber-300 ring-amber-500/30' },
  deferred: { label: 'Diferida', cls: 'bg-violet-500/15 text-violet-300 ring-violet-500/30' },
  superseded: { label: 'Superseded', cls: 'bg-zinc-500/15 text-zinc-400 ring-zinc-500/30 line-through' },
  rejected: { label: 'Rechazada', cls: 'bg-rose-500/15 text-rose-300 ring-rose-500/30' },
  closed: { label: 'Cerrada', cls: 'bg-zinc-500/15 text-zinc-300 ring-zinc-500/30' },
  unknown: { label: '—', cls: 'bg-zinc-500/10 text-zinc-500 ring-zinc-500/20' },
}
