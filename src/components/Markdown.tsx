import { memo, type ReactNode } from 'react'
import ReactMarkdown, { type Components } from 'react-markdown'
import rehypeSlug from 'rehype-slug'
import remarkGfm from 'remark-gfm'
import { resolvePath } from '../core/indexer.ts'
import type { ProjectModel } from '../core/types.ts'
import { tr } from '../i18n/index.ts'
import { useStore } from '../state/store.tsx'
import { IdChip, TermChip } from './chips.tsx'
import { MermaidBlock } from './Mermaid.tsx'

type HNode = {
  type: string
  tagName?: string
  value?: string
  children?: HNode[]
  properties?: Record<string, unknown>
  position?: { start: { line: number }; end: { line: number } }
}

/**
 * rehype plugin: stamp every block-level element with its source lines (`data-line`, `data-line-end`)
 * so «Copiar referencia» can point at the exact place in the .md file.
 */
const LINE_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'li', 'tr', 'table', 'blockquote', 'pre', 'hr', 'img', 'dt', 'dd'])
function rehypeLines() {
  return (tree: HNode) => {
    const walk = (node: HNode) => {
      if (node.type === 'element' && node.position && LINE_TAGS.has(node.tagName ?? '')) {
        node.properties = { ...node.properties, dataLine: node.position.start.line, dataLineEnd: node.position.end.line }
      }
      node.children?.forEach(walk)
    }
    walk(tree)
  }
}

/** rehype plugin: wrap known IDs in text nodes as <span data-id>. Skips code, pre and links. */
function rehypeIds(re: RegExp) {
  return () => (tree: HNode) => {
    const walk = (node: HNode, skip: boolean) => {
      if (!node.children) return
      const out: HNode[] = []
      for (const child of node.children) {
        if (child.type === 'text' && !skip && child.value) {
          re.lastIndex = 0
          const v = child.value
          let last = 0
          let m: RegExpExecArray | null
          let any = false
          while ((m = re.exec(v))) {
            any = true
            if (m.index > last) out.push({ type: 'text', value: v.slice(last, m.index) })
            out.push({ type: 'element', tagName: 'span', properties: { dataId: m[0] }, children: [{ type: 'text', value: m[0] }] })
            last = m.index + m[0].length
          }
          if (any) {
            if (last < v.length) out.push({ type: 'text', value: v.slice(last) })
            continue
          }
          out.push(child)
          continue
        }
        if (child.type === 'element') walk(child, skip || ['code', 'pre', 'a'].includes(child.tagName ?? ''))
        out.push(child)
      }
      node.children = out
    }
    walk(tree, false)
  }
}

function textOf(children: ReactNode): string {
  if (typeof children === 'string') return children
  if (Array.isArray(children)) return children.map(textOf).join('')
  if (children && typeof children === 'object' && 'props' in children) return textOf((children as { props: { children: ReactNode } }).props.children)
  return ''
}

function makeComponents(model: ProjectModel, docPath: string, go: ReturnType<typeof useStore>['go']): Components {
  return {
    span: ({ node: _n, ...props }) => {
      const id = (props as Record<string, unknown>)['data-id'] as string | undefined
      if (id) return <IdChip raw={id} />
      return <span {...props} />
    },
    a: ({ node: _n, href = '', children, ...props }) => {
      const target = resolvePath(docPath, href)
      if (target && model.docs.has(target)) {
        const hash = href.split('#')[1]
        return (
          <a
            {...props}
            href={`#`}
            onClick={(e) => {
              e.preventDefault()
              go('doc', target, hash ? { h: hash } : undefined)
            }}
            className="text-violet-600 no-underline hover:underline dark:text-violet-300"
          >
            {children}
          </a>
        )
      }
      if (href.startsWith('#')) {
        return (
          <a
            {...props}
            href="#"
            onClick={(e) => {
              e.preventDefault()
              document.getElementById(decodeURIComponent(href.slice(1)))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }}
          >
            {children}
          </a>
        )
      }
      const external = /^[a-z]+:/i.test(href)
      return (
        <a {...props} href={external ? href : undefined} target="_blank" rel="noreferrer" title={external ? href : tr('markdown.outsideDocs', { href })}>
          {children}
        </a>
      )
    },
    code: ({ node: _n, className, children, ...props }) => {
      const text = textOf(children)
      if (!className && !text.includes('\n')) {
        if (model.entities.has(text)) return <IdChip raw={text} />
        if (model.glossary.has(text)) return <TermChip term={text}>{children}</TermChip>
      }
      return (
        <code className={className} {...props}>
          {children}
        </code>
      )
    },
    pre: ({ node, children, ...props }) => {
      const codeEl = (node?.children?.[0] ?? null) as unknown as { properties?: { className?: string[] } } | null
      const cls = codeEl?.properties?.className ?? []
      if (cls.includes('language-mermaid')) {
        return (
          <div data-line={node?.position?.start.line} data-line-end={node?.position?.end.line} data-ref-kind="diagram">
            <MermaidBlock code={textOf(children).replace(/\n$/, '')} />
          </div>
        )
      }
      return (
        <pre {...props} className="overflow-x-auto">
          {children}
        </pre>
      )
    },
    table: ({ node: _n, ...props }) => <table {...props} />,
  }
}

export const Markdown = memo(function Markdown({ text, docPath, model }: { text: string; docPath: string; model: ProjectModel }) {
  const { go } = useStore()
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeLines, rehypeSlug, rehypeIds(model.idRegex)]} components={makeComponents(model, docPath, go)}>
      {text}
    </ReactMarkdown>
  )
})

/** Small inline renderer for table cells and header lines (no block elements). */
export function InlineMd({ text, model, docPath = '' }: { text: string; model: ProjectModel; docPath?: string }) {
  const { go } = useStore()
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeIds(model.idRegex)]}
      components={{ ...makeComponents(model, docPath, go), p: ({ children }) => <>{children}</> }}
    >
      {text.replace(/<br\s*\/?>/gi, '  \n')}
    </ReactMarkdown>
  )
}
