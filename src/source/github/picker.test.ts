import { describe, expect, it } from 'vitest'
import type { DocsKind, GhRepo } from './api'
import { mergeListed, needsDetection, pickerList } from './picker'
import type { StoredRepo } from './repos'

const repo = (fullName: string, pushedAt: string, kind?: DocsKind, extra: Partial<StoredRepo> = {}): StoredRepo => ({
  fullName,
  private: false,
  defaultBranch: 'main',
  pushedAt,
  description: null,
  remembered: false,
  ...(kind ? { detection: { kind, pushedAt } } : {}),
  ...extra,
})

describe('needsDetection', () => {
  it('es verdadero sin detección', () => {
    expect(needsDetection(repo('o/a', '2026-01-01T00:00:00Z'))).toBe(true)
  })

  it('es verdadero si el repo recibió pushes después de detectar', () => {
    const r = repo('o/a', '2026-02-01T00:00:00Z', undefined, { detection: { kind: 'docs', pushedAt: '2026-01-01T00:00:00Z' } })
    expect(needsDetection(r)).toBe(true)
  })

  it('es falso si la detección corresponde al último push', () => {
    expect(needsDetection(repo('o/a', '2026-01-01T00:00:00Z', 'none'))).toBe(false)
  })
})

describe('pickerList', () => {
  const repos = [
    repo('o/sin-docs', '2026-05-01T00:00:00Z', 'none'),
    repo('o/sin-detectar', '2026-05-02T00:00:00Z'),
    repo('o/docs-viejo', '2026-01-01T00:00:00Z', 'docs'),
    repo('o/docs-nuevo', '2026-04-01T00:00:00Z', 'docs'),
    repo('o/discovery-viejo', '2026-02-01T00:00:00Z', 'discovery'),
    repo('rafa/doc-atlas', '2026-03-01T00:00:00Z', 'discovery', { description: 'Visor de Markdown' }),
  ]

  it('excluye los repos sin docs y los sin detectar, discovery primero y luego por push descendente', () => {
    expect(pickerList(repos, '').map((r) => r.fullName)).toEqual(['rafa/doc-atlas', 'o/discovery-viejo', 'o/docs-nuevo', 'o/docs-viejo'])
  })

  it('filtra por nombre sin distinguir mayúsculas', () => {
    expect(pickerList(repos, 'ATLAS').map((r) => r.fullName)).toEqual(['rafa/doc-atlas'])
  })

  it('filtra también por descripción', () => {
    expect(pickerList(repos, '  markdown ').map((r) => r.fullName)).toEqual(['rafa/doc-atlas'])
  })
})

describe('mergeListed', () => {
  it('toma los datos de GitHub y conserva remembered y detection de la caché', () => {
    const stored = [repo('o/a', '2026-01-01T00:00:00Z', 'docs', { remembered: true }), repo('o/viejo', '2026-01-01T00:00:00Z', 'docs')]
    const gh = (fullName: string, pushedAt: string, description: string | null): GhRepo => ({ fullName, private: true, defaultBranch: 'dev', pushedAt, description })
    const listed = [gh('o/a', '2026-02-01T00:00:00Z', 'nueva'), gh('o/b', '2026-03-01T00:00:00Z', null)]
    expect(mergeListed(stored, listed)).toEqual([
      { ...listed[0], remembered: true, detection: { kind: 'docs', pushedAt: '2026-01-01T00:00:00Z' } },
      { ...listed[1], remembered: false },
    ])
  })
})
