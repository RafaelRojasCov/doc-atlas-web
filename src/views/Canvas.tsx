import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useNodesInitialized,
  useNodesState,
  useReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { ArrowDownUp, ArrowLeftRight, Download, FileText, GitPullRequest, Hash, LayoutGrid, Loader2, PenTool, Save, Workflow } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { StatusBadge } from '../components/chips.tsx'
import { ConfirmDialog } from '../components/ConfirmDialog.tsx'
import { DrawioEditor } from '../components/DrawioEditor.tsx'
import { fileStem, toDrawio } from '../core/drawio.ts'
import { drawioToGraph, type ImportedGraph } from '../core/drawioImport.ts'
import type { GNode, Graph, GraphDir, Positions } from '../core/graph.ts'
import { canvasSources, graphFor } from '../core/graphs.ts'
import { autoLayout, groupBoxes, nodeSize } from '../core/layout.ts'
import { locale } from '../i18n/index.ts'
import { useT } from '../i18n/react.tsx'
import { githubEnabled } from '../source/github/config.ts'
import { proposePullRequest, saveTarget, saveToFolder } from '../source/saveDiagram.ts'
import { readWorkspace, saveAs, writeWorkspace } from '../source/workspace.ts'
import { useStore } from '../state/store.tsx'

type AtlasData = { node: GNode; dir: GraphDir; status?: string; refDoc?: string; refLine?: number }
type GroupData = { label: string; depth: number; dir: GraphDir }

interface SavedLayout {
  dir: GraphDir
  positions: Positions
}

export function CanvasView() {
  return (
    <ReactFlowProvider>
      <CanvasInner />
    </ReactFlowProvider>
  )
}

function CanvasInner() {
  const t = useT()
  const { model, route, go, projects, theme } = useStore()
  const project = projects.find((p) => p.name === route.project)
  const key = route.arg || 'modules'
  const depth = Number(route.params.get('depth') ?? 2)
  const graph = useMemo(() => (model ? graphFor(model, key, depth) : null), [model, key, depth])
  const sources = useMemo(() => (model ? canvasSources(model) : []), [model])
  const stem = fileStem(key)
  const flow = useReactFlow()

  const [dir, setDir] = useState<GraphDir>('LR')
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<AtlasData>>([])
  const [savedAt, setSavedAt] = useState<string | null>(null)
  // what the browser has stored for this diagram: layout, the draw.io edit, and the edit last published
  const [stored, setStored] = useState<{ layout: SavedLayout | null; local: string | null; published: string | null } | null>(null)
  const [imported, setImported] = useState<ImportedGraph | null>(null)
  const [original, setOriginal] = useState(false)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [drawio, setDrawio] = useState<string | null>(null)
  const [msg, setMsg] = useState<string | null>(null)
  const [msgLink, setMsgLink] = useState<string | null>(null)
  const [acting, setActing] = useState(false)
  const saveTimer = useRef<number | undefined>(undefined)
  const needsFit = useRef(false)
  const initialized = useNodesInitialized()
  useEffect(() => {
    if (initialized && needsFit.current) {
      needsFit.current = false
      flow.fitView({ padding: 0.12, duration: 250 })
    }
  }, [initialized, nodes, flow])

  const toNodes = useCallback(
    (g: Graph, pos: Positions, d: GraphDir): Node<AtlasData>[] =>
      g.nodes.map((n) => ({
        id: n.id,
        type: 'atlas',
        position: pos[n.id] ?? { x: 0, y: 0 },
        data: {
          node: n,
          dir: d,
          status: n.entityId ? model?.entities.get(n.entityId)?.status : undefined,
          // trace graphs: each node points at the row that defines its ID (for «Copiar referencia»)
          refDoc: g.key.startsWith('trace:') && n.entityId ? (model?.entities.get(n.entityId)?.definedIn ?? undefined) : undefined,
          refLine: g.key.startsWith('trace:') && n.entityId ? model?.entities.get(n.entityId)?.line : undefined,
        },
        style: { width: nodeSize(n).w },
      })),
    [model],
  )

  // 1) what the browser has stored for this diagram
  useEffect(() => {
    setStored(null)
    if (!project) return
    let cancelled = false
    ;(async () => {
      const read = (f: string) => readWorkspace(project, f).catch(() => null)
      const [rawLayout, rawLocal, rawPublished] = await Promise.all([read(`layout-${stem}.json`), read(`${stem}.drawio`), read(`${stem}.published`)])
      if (cancelled) return
      let layout: SavedLayout | null = null
      try {
        layout = rawLayout ? JSON.parse(rawLayout) : null
      } catch {
        layout = null
      }
      setStored({ layout, local: rawLocal?.trim() ? rawLocal : null, published: rawPublished?.trim() ? rawPublished : null })
    })()
    return () => {
      cancelled = true
    }
  }, [project, stem])

  // 2) the edited diagram: your unpublished edit wins; otherwise the one in the repo/folder (after a merge it
  // is the same or newer); otherwise whatever was last saved here
  const repoXml = model?.drawings.get(stem) ?? null
  const local = stored?.local ?? null
  const edited = !stored ? null : local && local !== stored.published ? local : (repoXml ?? local)
  const editedFrom: 'local' | 'repo' | null = !edited ? null : edited === local ? 'local' : 'repo'
  const dirty = !!edited && edited !== repoXml
  useEffect(() => {
    setImported(null)
    if (!edited || !graph) return
    let cancelled = false
    void drawioToGraph(edited, graph).then((r) => !cancelled && setImported(r))
    return () => {
      cancelled = true
    }
  }, [edited, graph])
  const showEdited = !!imported && !original
  const shown = showEdited ? imported.graph : graph

  // 3) the nodes: positions from the edit, or the saved/auto layout of the original
  useEffect(() => {
    if (!shown || !stored) return
    const saved = showEdited ? null : stored.layout
    const d = saved?.dir ?? shown.dir
    const pos = showEdited && imported ? imported.positions : { ...autoLayout(shown, d), ...(saved?.positions ?? {}) }
    setDir(d)
    setNodes(toNodes(shown, pos, d))
    setSavedAt(saved ? 'guardada' : null)
    needsFit.current = true
  }, [shown, showEdited, imported, stored, toNodes, setNodes])

  const positions = (): Positions => Object.fromEntries(nodes.filter((n) => n.type === 'atlas').map((n) => [n.id, { x: Math.round(n.position.x), y: Math.round(n.position.y) }]))

  const persist = (pos: Positions, d: GraphDir) => {
    if (!project || showEdited) return // layouts belong to the original diagram
    window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(async () => {
      try {
        await writeWorkspace(project, `layout-${stem}.json`, JSON.stringify({ dir: d, positions: pos } satisfies SavedLayout, null, 1))
        setSavedAt(new Date().toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' }))
      } catch (e) {
        setMsg(t('canvas.saveFailed', { error: String(e) }))
      }
    }, 400)
  }

  const relayout = (d: GraphDir) => {
    if (!shown) return
    const pos = autoLayout(shown, d)
    setDir(d)
    setNodes(toNodes(shown, pos, d))
    persist(pos, d)
    needsFit.current = true
  }

  const groups: Node<GroupData>[] = useMemo(() => {
    if (!shown?.groups.length) return []
    const pos = Object.fromEntries(nodes.map((n) => [n.id, n.position]))
    return groupBoxes(shown, pos).map((b) => ({
      id: `group:${b.id}`,
      type: 'frame',
      position: { x: b.x, y: b.y },
      data: { label: b.label, depth: b.depth, dir },
      width: b.w,
      height: b.h,
      measured: { width: b.w, height: b.h },
      draggable: false,
      selectable: false,
      focusable: false,
      zIndex: -1,
    }))
  }, [shown, nodes, dir])

  const groupIds = useMemo(() => new Set(shown?.groups.map((g) => g.id) ?? []), [shown])
  const edges: Edge[] = useMemo(
    () =>
      (shown?.edges ?? []).map((e) => ({
        id: e.id,
        source: groupIds.has(e.source) ? `group:${e.source}` : e.source,
        target: groupIds.has(e.target) ? `group:${e.target}` : e.target,
        label: e.label,
        type: 'smoothstep',
        markerEnd: e.plain ? undefined : { type: MarkerType.ArrowClosed, width: 16, height: 16 },
        style: { strokeDasharray: e.dashed ? '5 4' : undefined, strokeWidth: 1.4 },
        labelStyle: { fontSize: 10 },
        labelBgPadding: [4, 2] as [number, number],
        labelBgBorderRadius: 4,
      })),
    [shown, groupIds],
  )

  if (!model) return null
  const open = (n: GNode) => (n.entityId ? go('id', n.entityId) : n.docPath ? go('doc', n.docPath) : undefined)
  const where = t('canvas.where')

  const exportFile = async () => {
    if (!shown) return
    const out = await saveAs(`${stem}.drawio`, toDrawio(shown, positions()))
    if (out) setMsg(t('canvas.exported', { out }))
  }

  const target = saveTarget(project, githubEnabled)
  // one action for an edited diagram: write it to the opened folder, or propose it as a pull request
  // remember which edit left the browser: once the repo has a file, it (not an older local copy) is what to show
  const markPublished = async (xml: string) => {
    if (!project) return
    await writeWorkspace(project, `${stem}.drawio`, xml)
    await writeWorkspace(project, `${stem}.published`, xml)
    setStored((s) => (s ? { ...s, local: xml, published: xml } : s))
  }
  const publishEdit = async () => {
    if (!edited || !project || !target || !graph) return
    setActing(true)
    setMsg(null)
    setMsgLink(null)
    try {
      if (target === 'folder') {
        const r = await saveToFolder(project, stem, edited)
        await markPublished(edited)
        setMsg(t(r.created ? 'canvas.folderCreated' : 'canvas.folderUpdated', { path: r.path }))
      } else {
        const r = await proposePullRequest(project, stem, edited, graph.title)
        await markPublished(edited)
        setMsg(t('canvas.prDone', { n: r.number }))
        setMsgLink(r.url)
      }
    } catch (e) {
      setMsg(t('canvas.actionFailed', { error: e instanceof Error ? e.message : String(e) }))
    } finally {
      setActing(false)
    }
  }

  return (
    <div className="flex h-screen flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-zinc-200 bg-white/80 px-5 py-3 dark:border-zinc-800 dark:bg-zinc-900/60">
        <Workflow size={18} className="text-violet-500" />
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{graph?.title ?? t('canvas.fallbackTitle')}</div>
          <div className="truncate text-[0.7rem] text-zinc-500">
            {t('canvas.counts', { source: graph?.source ?? '', nodes: shown?.nodes.length ?? 0, edges: shown?.edges.length ?? 0 })}
          </div>
        </div>
        <select
          value={key.startsWith('trace:') ? '' : key}
          onChange={(e) => go('canvas', e.target.value)}
          className="ml-3 max-w-[22rem] rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
        >
          {key.startsWith('trace:') && <option value="">{graph?.title}</option>}
          {groupBy(sources).map(([g, list]) => (
            <optgroup key={g} label={g}>
              {list.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.title}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        {key.startsWith('trace:') && (
          <select value={depth} onChange={(e) => go('canvas', key, { depth: e.target.value })} className="rounded-lg border border-zinc-200 bg-white px-2 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900">
            {[1, 2, 3].map((d) => (
              <option key={d} value={d}>
                {t('canvas.depthN', { d })}
              </option>
            ))}
          </select>
        )}
        <div className="ml-auto flex items-center gap-1.5">
          <ToolButton onClick={() => relayout(dir === 'LR' ? 'TB' : 'LR')} title={t('canvas.orientTitle')}>
            {dir === 'LR' ? <ArrowLeftRight size={14} /> : <ArrowDownUp size={14} />} {dir === 'LR' ? t('canvas.horizontal') : t('canvas.vertical')}
          </ToolButton>
          <ToolButton onClick={() => relayout(dir)} title={t('canvas.relayoutTitle')}>
            <LayoutGrid size={14} /> {t('canvas.relayout')}
          </ToolButton>
          <ToolButton onClick={exportFile} title={t('canvas.exportTitle')}>
            <Download size={14} /> {t('canvas.export')}
          </ToolButton>
          <ToolButton primary onClick={() => graph && setDrawio(edited ?? toDrawio(graph, positions()))} title={edited ? t('canvas.openEditedTitle') : t('canvas.openCurrentTitle')}>
            <PenTool size={14} /> {edited ? t('canvas.openEdited') : t('canvas.open')}
          </ToolButton>
          {dirty && target && (
            <ToolButton primary disabled={acting} onClick={publishEdit} title={t(target === 'folder' ? 'canvas.toFolderTitle' : 'canvas.prTitle')}>
              {acting ? <Loader2 size={14} className="animate-spin" /> : target === 'folder' ? <Save size={14} /> : <GitPullRequest size={14} />}{' '}
              {t(target === 'folder' ? 'canvas.toFolder' : 'canvas.pr')}
            </ToolButton>
          )}
        </div>
      </div>
      <div className="flex items-center gap-3 border-b border-zinc-200 bg-zinc-50 px-5 py-1.5 text-[0.7rem] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950">
        <span>{t('canvas.hint')}</span>
        <span>{savedAt ? (savedAt === 'guardada' ? t('canvas.layoutSaved', { where }) : t('canvas.layoutSavedAt', { time: savedAt, where })) : t('canvas.layoutAuto', { where })}</span>
        {edited && (
          <span className="rounded bg-violet-500/10 px-1.5 py-0.5 text-violet-600 dark:text-violet-300">
            {editedFrom === 'repo' ? t('canvas.editedRepo', { file: `diagrams/${stem}.drawio` }) : t('canvas.editedLocal')}
          </span>
        )}
        {imported && (
          <button className="text-violet-500 hover:underline" onClick={() => setOriginal((o) => !o)}>
            {original ? t('canvas.showEdited') : t('canvas.showOriginal')}
          </button>
        )}
        {edited && !imported && <span className="text-amber-600 dark:text-amber-400">{t('canvas.editedUnreadable')}</span>}
        {editedFrom === 'local' && (
          <button
            className="text-violet-500 hover:underline"
            onClick={() => setConfirmDiscard(true)}
          >
            {t('canvas.discardEdit')}
          </button>
        )}
        <ConfirmDialog
          open={confirmDiscard}
          tone="danger"
          title={t('canvas.discardTitle')}
          confirmLabel={t('canvas.discardConfirm')}
          onCancel={() => setConfirmDiscard(false)}
          onConfirm={async () => {
            setConfirmDiscard(false)
            if (!project) return
            await writeWorkspace(project, `${stem}.drawio`, '')
            await writeWorkspace(project, `${stem}.published`, '')
            setStored((s) => (s ? { ...s, local: null, published: null } : s))
          }}
        >
          <p>{t('canvas.discardBody')}</p>
        </ConfirmDialog>
        {msg && (
          <span className="ml-auto flex min-w-0 items-center gap-2 text-emerald-600 dark:text-emerald-400">
            <span className="truncate" title={msg}>{msg}</span>
            {msgLink && (
              <a href={msgLink} target="_blank" rel="noreferrer" className="shrink-0 font-medium text-violet-500 hover:underline">
                {t('canvas.prOpen')}
              </a>
            )}
          </span>
        )}
      </div>
      <div className="relative flex-1" {...diagramRef(model, key)}>
        {graph ? (
          <ReactFlow<Node<AtlasData | GroupData>, Edge>
            nodes={[...groups, ...nodes] as Node<AtlasData | GroupData>[]}
            edges={edges}
            nodeTypes={NODE_TYPES}
            onNodesChange={(ch) => {
              // group frames are derived from member positions, not part of the node state
              for (const g of groups) ch.removeForNode(g.id)
              onNodesChange(ch as never)
            }}
            onNodeDragStop={() => persist(positions(), dir)}
            onNodeDoubleClick={(_, n) => n.type === 'atlas' && open((n.data as AtlasData).node)}
            forceColorMode={theme}
            minZoom={0.1}
            maxZoom={2.5}
            fitView
            proOptions={{ hideAttribution: true }}
          >
            <Background variant={BackgroundVariant.Dots} gap={18} size={1} />
            <Controls showInteractive={false} />
            <MiniMap pannable zoomable nodeColor={(n) => ((n.data as AtlasData).node?.color ?? '#a1a1aa')} maskColor={theme === 'dark' ? 'rgb(9 9 11 / 0.7)' : 'rgb(244 244 245 / 0.7)'} />
          </ReactFlow>
        ) : (
          <div className="p-10 text-sm text-zinc-500">{t('canvas.noGraph', { key })}</div>
        )}
      </div>
      {drawio && graph && project && (
        <DrawioEditor
          xml={drawio}
          title={graph.title}
          dark={theme === 'dark'}
          savedTo={t('canvas.savedTo', { where, file: `${stem}.drawio` })}
          onSave={async (xml) => {
            await writeWorkspace(project, `${stem}.drawio`, xml)
            setOriginal(false)
            setStored((s) => (s ? { ...s, local: xml } : s))
          }}
          onClose={() => setDrawio(null)}
        />
      )}
    </div>
  )
}

/** A canvas made from a documented diagram references that diagram's source lines. */
function diagramRef(model: ReturnType<typeof useStore>['model'], key: string) {
  const m = /^diagram:(.+):(\d+)$/.exec(key)
  const doc = m && model?.docs.get(m[1])
  const d = doc?.diagrams[Number(m![2])]
  if (!doc || !d) return {}
  return { 'data-ref-doc': doc.path, 'data-line': d.line, 'data-line-end': d.line + d.code.split('\n').length + 1, 'data-ref-kind': 'diagram' }
}

function groupBy<T extends { group: string }>(list: T[]): [string, T[]][] {
  const m = new Map<string, T[]>()
  for (const x of list) (m.get(x.group) ?? m.set(x.group, []).get(x.group)!).push(x)
  return [...m.entries()]
}

function ToolButton({ children, onClick, title, primary, disabled }: { children: React.ReactNode; onClick: () => void; title: string; primary?: boolean; disabled?: boolean }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition disabled:cursor-wait disabled:opacity-60 ${
        primary ? 'bg-violet-600 text-white hover:bg-violet-500' : 'bg-white text-zinc-700 ring-1 ring-zinc-200 hover:ring-violet-400 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-700'
      }`}
    >
      {children}
    </button>
  )
}

// ---------------------------------------------------------------- node renderers

function AtlasNode({ data, selected }: NodeProps<Node<AtlasData>>) {
  const t = useT()
  const { node: n, dir, status, refDoc, refLine } = data
  const color = n.color ?? '#8b5cf6'
  const [tp, sp] = dir === 'LR' ? [Position.Left, Position.Right] : [Position.Top, Position.Bottom]
  const linked = n.entityId || n.docPath
  const rounded = n.shape === 'round' || n.shape === 'person' ? 'rounded-2xl' : n.shape === 'entity' ? 'rounded-md' : 'rounded-xl'
  return (
    <div
      className={`${rounded} border bg-white px-3 py-2 text-left shadow-sm transition dark:bg-zinc-900 ${n.shape === 'external' ? 'border-dashed' : ''} ${selected ? 'ring-2 ring-violet-500/60' : ''}`}
      style={{ borderColor: color, borderLeftWidth: n.shape === 'entity' ? 1 : 4, minHeight: nodeSize(n).h }}
      title={linked ? t('canvas.dblClick') : undefined}
      data-ref-doc={refDoc}
      data-line={refDoc ? refLine : undefined}
      data-line-end={refDoc ? refLine : undefined}
      data-ref-label={refDoc ? t('canvas.idDefRef') : undefined}
    >
      <Handle type="target" position={tp} className="!size-1.5 !border-0 !bg-zinc-400" />
      <div className="flex items-start gap-1.5">
        {n.shape === 'db' && <span className="mt-0.5 text-[0.6rem] text-zinc-400">⛁</span>}
        {n.shape === 'person' && <span className="mt-0.5 text-[0.7rem]">👤</span>}
        <span className={`min-w-0 flex-1 whitespace-pre-line break-words text-[0.8rem] font-semibold leading-snug ${n.entityId === n.label ? 'font-mono' : ''}`} style={n.entityId ? { color } : undefined}>
          {n.label}
        </span>
        {n.entityId ? <Hash size={11} className="mt-0.5 shrink-0 text-zinc-400" /> : n.docPath ? <FileText size={11} className="mt-0.5 shrink-0 text-zinc-400" /> : null}
      </div>
      {n.sub && <div className={`mt-0.5 whitespace-pre-line text-[0.68rem] leading-snug text-zinc-500 ${n.shape === 'entity' ? 'font-mono' : 'line-clamp-3'}`}>{n.sub}</div>}
      {status && status !== 'unknown' && (
        <div className="mt-1">
          <StatusBadge status={status as never} />
        </div>
      )}
      <Handle type="source" position={sp} className="!size-1.5 !border-0 !bg-zinc-400" />
    </div>
  )
}

function FrameNode({ data }: NodeProps<Node<GroupData>>) {
  const [tp, sp] = data.dir === 'LR' ? [Position.Left, Position.Right] : [Position.Top, Position.Bottom]
  return (
    <div className="pointer-events-none h-full w-full rounded-2xl border border-dashed border-zinc-300 bg-zinc-500/[0.03] dark:border-zinc-700 dark:bg-white/[0.02]">
      <Handle type="target" position={tp} className="!opacity-0" />
      <div className="px-3 py-1.5 text-[0.7rem] font-semibold uppercase tracking-wide text-zinc-500">{data.label}</div>
      <Handle type="source" position={sp} className="!opacity-0" />
    </div>
  )
}

const NODE_TYPES = { atlas: AtlasNode, frame: FrameNode }
