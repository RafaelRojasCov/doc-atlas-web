/**
 * Lenient repair for common Mermaid syntax slips found in the docs, used only after the
 * original code fails to parse. The UI flags repaired diagrams so the source can be fixed.
 *
 * - sequenceDiagram: `;` ends a statement, so `;` inside a message or note becomes `,`.
 * - stateDiagram: transition labels can't be quoted nor contain `[ ]` or `;`.
 * - classDiagram: relation labels can't be quoted nor contain a second `:`.
 */
export function repairMermaid(code: string): string {
  const lines = code.split('\n')
  const kind = (lines.find((l) => l.trim() && !l.trim().startsWith('%%')) ?? '').trim()
  const afterColon = (line: string, fn: (label: string) => string) => {
    const i = line.indexOf(':')
    if (i < 0) return line
    return line.slice(0, i + 1) + fn(line.slice(i + 1))
  }
  const unquote = (s: string) => s.replace(/^(\s*)"(.*)"\s*$/, '$1$2')

  if (kind.startsWith('sequenceDiagram')) {
    return lines.map((l) => (l.includes(':') ? afterColon(l, (t) => unquote(t).replace(/;/g, ',')) : l)).join('\n')
  }
  if (kind.startsWith('stateDiagram')) {
    return lines
      .map((l) => (/-->|^\s*\w+\s*:/.test(l) && l.includes(':') ? afterColon(l, (t) => unquote(t).replace(/;/g, ',').replace(/\[/g, '(').replace(/\]/g, ')')) : l))
      .join('\n')
  }
  if (kind.startsWith('classDiagram')) {
    return lines
      .map((l) =>
        /(--|\.\.|<\||\*|o)/.test(l) && / : /.test(l) ? l.replace(/ : (.*)$/, (_, t: string) => ` : ${unquote(t).replace(/:/g, '∶').replace(/"/g, '')}`) : l,
      )
      .join('\n')
  }
  return code
}
