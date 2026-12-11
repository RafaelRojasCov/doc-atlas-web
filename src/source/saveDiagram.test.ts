import { describe, expect, it } from 'vitest'
import { saveTarget, writeDiagramFile } from './saveDiagram'
import type { ProjectRef } from './index'

class FakeDir {
  dirs = new Map<string, FakeDir>()
  files = new Map<string, string>()
  async getDirectoryHandle(name: string, o?: { create?: boolean }) {
    let d = this.dirs.get(name)
    if (!d) {
      if (!o?.create) throw new Error('NotFound')
      d = new FakeDir()
      this.dirs.set(name, d)
    }
    return d
  }
  async getFileHandle(name: string, o?: { create?: boolean }) {
    if (!this.files.has(name)) {
      if (!o?.create) throw new Error('NotFound')
      this.files.set(name, '')
    }
    return { createWritable: async () => ({ write: async (t: string) => void this.files.set(name, t), close: async () => {} }) }
  }
}
const asHandle = (d: FakeDir) => d as unknown as FileSystemDirectoryHandle

describe('writeDiagramFile', () => {
  it('escribe en docs/diagrams y distingue crear de actualizar', async () => {
    const root = new FakeDir()
    root.dirs.set('docs', new FakeDir())
    expect(await writeDiagramFile(asHandle(root), 'modules', '<a/>')).toEqual({ relPath: 'diagrams/modules.drawio', created: true })
    expect(root.dirs.get('docs')!.dirs.get('diagrams')!.files.get('modules.drawio')).toBe('<a/>')
    expect((await writeDiagramFile(asHandle(root), 'modules', '<b/>')).created).toBe(false)
    expect(root.dirs.get('docs')!.dirs.get('diagrams')!.files.get('modules.drawio')).toBe('<b/>')
  })

  it('sin docs/ usa la propia carpeta', async () => {
    const root = new FakeDir()
    await writeDiagramFile(asHandle(root), 'x', '<a/>')
    expect(root.dirs.get('diagrams')!.files.get('x.drawio')).toBe('<a/>')
  })
})

describe('saveTarget', () => {
  const p = (kind: ProjectRef['kind']): ProjectRef => ({ name: 'n', path: '', kind })
  it('carpeta local → guardar; repo de GitHub → pull request; el resto solo exporta', () => {
    expect(saveTarget(p('handle'), false)).toBe('folder')
    expect(saveTarget(p('github'), true)).toBe('pull-request')
    expect(saveTarget(p('github'), false)).toBeNull()
    expect(saveTarget(p('files'), true)).toBeNull()
    expect(saveTarget(p('demo'), true)).toBeNull()
    expect(saveTarget(undefined, true)).toBeNull()
  })
})
