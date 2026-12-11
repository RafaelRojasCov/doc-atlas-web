import { describe, expect, it } from 'vitest'
import { catalogs, getLang, setLang, tr, trn } from './index'

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',')

describe('catalogs', () => {
  it('have the same keys in English and Spanish', () => {
    const en = Object.keys(catalogs.en)
    const es = Object.keys(catalogs.es)
    expect(en.filter((k) => !(k in catalogs.es))).toEqual([])
    expect(es.filter((k) => !(k in catalogs.en))).toEqual([])
  })

  it('use the same {placeholders} in both languages', () => {
    const bad = Object.keys(catalogs.en).filter(
      (k) => k in catalogs.es && placeholders(catalogs.en[k]) !== placeholders(catalogs.es[k]),
    )
    expect(bad).toEqual([])
  })

  it('give every plural key both forms', () => {
    for (const lang of ['en', 'es'] as const) {
      const keys = Object.keys(catalogs[lang])
      for (const k of keys.filter((k) => k.endsWith('.one'))) expect(keys, `${lang} ${k}`).toContain(k.replace(/\.one$/, '.other'))
      for (const k of keys.filter((k) => k.endsWith('.other'))) expect(keys, `${lang} ${k}`).toContain(k.replace(/\.other$/, '.one'))
    }
  })

  it('leave no empty strings', () => {
    for (const lang of ['en', 'es'] as const)
      for (const [k, v] of Object.entries(catalogs[lang])) expect(v.trim(), `${lang} ${k}`).not.toBe('')
  })
})

describe('tr / trn', () => {
  it('switches language, fills params and falls back to the key', () => {
    catalogs.en['test.hi'] = 'Hi {name}'
    catalogs.es['test.hi'] = 'Hola {name}'
    catalogs.en['test.n.one'] = '{n} file'
    catalogs.en['test.n.other'] = '{n} files'
    catalogs.es['test.n.one'] = '{n} archivo'
    catalogs.es['test.n.other'] = '{n} archivos'
    try {
      setLang('en')
      expect(getLang()).toBe('en')
      expect(tr('test.hi', { name: 'Ana' })).toBe('Hi Ana')
      expect(trn('test.n', 1)).toBe('1 file')
      expect(trn('test.n', 3)).toBe('3 files')
      setLang('es')
      expect(tr('test.hi', { name: 'Ana' })).toBe('Hola Ana')
      expect(trn('test.n', 1)).toBe('1 archivo')
      expect(trn('test.n', 0)).toBe('0 archivos')
      expect(tr('test.missing')).toBe('test.missing')
    } finally {
      for (const c of [catalogs.en, catalogs.es]) for (const k of Object.keys(c)) if (k.startsWith('test.')) delete c[k]
      setLang('en')
    }
  })
})
