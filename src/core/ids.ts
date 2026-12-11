import { tr } from '../i18n/index.ts'
import type { EntityStatus, FamilyInfo } from './types.ts'

const chainStep = (key: string, families: string[]) => ({
  get label() {
    return tr(key)
  },
  families,
})

/** Traceability chain rank: F§ → DEC → BR/FR/NFR → ADR → BL → AC. null = lateral. */
export const CHAIN: { label: string; families: string[] }[] = [
  chainStep('ids.chain.foundation', ['F§']),
  chainStep('ids.chain.decisions', ['DEC']),
  chainStep('ids.chain.requirements', ['BR', 'FR', 'NFR']),
  chainStep('ids.chain.architecture', ['ADR']),
  chainStep('ids.chain.backlog', ['BL']),
  chainStep('ids.chain.acceptance', ['AC']),
]

/** `label` is a catalog key: it is translated when read, not when the model is built. */
const DEFAULTS: Record<string, { label: string; source: string; color: string }> = {
  'F§': { label: 'ids.fam.foundation', source: 'product/PROJECT_FOUNDATION.md', color: '#a78bfa' },
  DEC: { label: 'ids.fam.dec', source: 'product/DECISION_REGISTER.md', color: '#f59e0b' },
  ASM: { label: 'ids.fam.asm', source: 'product/DECISION_REGISTER.md', color: '#fbbf24' },
  BR: { label: 'ids.fam.br', source: 'product/BUSINESS_RULES.md', color: '#34d399' },
  FR: { label: 'ids.fam.fr', source: 'product/FUNCTIONAL_REQUIREMENTS.md', color: '#22d3ee' },
  NFR: { label: 'ids.fam.nfr', source: 'product/NON_FUNCTIONAL_REQUIREMENTS.md', color: '#38bdf8' },
  RISK: { label: 'ids.fam.risk', source: 'product/RISKS.md', color: '#f87171' },
  LEG: { label: 'ids.fam.leg', source: 'product/REGULATORY.md', color: '#fb923c' },
  ADR: { label: 'ids.fam.adr', source: 'adr/', color: '#818cf8' },
  TM: { label: 'ids.fam.tm', source: 'security/THREAT_MODEL.md', color: '#f472b6' },
  AC: { label: 'ids.fam.ac', source: 'testing/ACCEPTANCE_CRITERIA.md', color: '#a3e635' },
  BL: { label: 'ids.fam.bl', source: 'roadmap/BACKLOG.md', color: '#94a3b8' },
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
  const labels = new Map<string, () => string>()
  const info = (family: string, label: () => string, source: string | undefined, color: string): FamilyInfo => ({
    family,
    get label() {
      return label()
    },
    source,
    rank: rankOf(family),
    color,
  })
  for (const [family, d] of Object.entries(DEFAULTS)) {
    const label = () => tr(d.label)
    labels.set(family, label)
    map.set(family, info(family, label, d.source, d.color))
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
    const own = stripMd(r.type)
    const label = own ? () => own : (labels.get(family) ?? (() => family))
    labels.set(family, label)
    map.set(family, info(family, label, src?.replace(/^docs\//, '') ?? prev?.source, prev?.color ?? EXTRA_COLORS[extra++ % EXTRA_COLORS.length]))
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
    ['delegated', first(/APROBAD[AO] \(DELEGADA\)|\(DELEGADA|APPROVED \(DELEGATED\)|\(DELEGATED/)],
    ['approved', first(/APROBAD[AO]|APPROVED/)],
    ['accepted', first(/ACCEPTED|ACEPTAD/)],
    ['proposed', first(/PROPUEST[AO]|PROPOSED/)],
    ['pending', first(/PENDIENTE|PENDING|ABIERT[AO]/)],
    ['deferred', first(/DIFERID[AO]|DEFERRED/)],
    ['closed', first(/CERRAD[AO]|CLOSED|DONE|HECHO/)],
  ]
  cands.sort((x, y) => x[1] - y[1])
  if (cands[0][1] !== Infinity) {
    // superseded wins anywhere: it changes how the row must be read
    if (t.includes('SUPERSEDED')) return 'superseded'
    return cands[0][0]
  }
  const h = sectionHint.toLowerCase()
  if (/aprobad|approved/.test(h)) return 'approved'
  if (/propuest|proposed/.test(h)) return 'proposed'
  if (/pendiente|abiert|pending/.test(h)) return 'pending'
  if (/diferid|deferred/.test(h)) return 'deferred'
  return 'unknown'
}

export const STATUS_META: Record<EntityStatus, { label: string; cls: string }> = {
  approved: { get label() { return tr('ids.status.approved') }, cls: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30' },
  delegated: { get label() { return tr('ids.status.delegated') }, cls: 'bg-teal-500/15 text-teal-300 ring-teal-500/30' },
  accepted: { get label() { return tr('ids.status.accepted') }, cls: 'bg-emerald-500/15 text-emerald-300 ring-emerald-500/30' },
  proposed: { get label() { return tr('ids.status.proposed') }, cls: 'bg-sky-500/15 text-sky-300 ring-sky-500/30' },
  pending: { get label() { return tr('ids.status.pending') }, cls: 'bg-amber-500/15 text-amber-300 ring-amber-500/30' },
  deferred: { get label() { return tr('ids.status.deferred') }, cls: 'bg-violet-500/15 text-violet-300 ring-violet-500/30' },
  superseded: { get label() { return tr('ids.status.superseded') }, cls: 'bg-zinc-500/15 text-zinc-400 ring-zinc-500/30 line-through' },
  rejected: { get label() { return tr('ids.status.rejected') }, cls: 'bg-rose-500/15 text-rose-300 ring-rose-500/30' },
  closed: { get label() { return tr('ids.status.closed') }, cls: 'bg-zinc-500/15 text-zinc-300 ring-zinc-500/30' },
  unknown: { get label() { return tr('ids.status.unknown') }, cls: 'bg-zinc-500/10 text-zinc-500 ring-zinc-500/20' },
}
