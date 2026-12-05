/**
 * Plain graph model shared by the canvas (React Flow), the auto-layout (dagre) and the draw.io export.
 * Built from the docs, never written back into them.
 */
export type GraphDir = 'LR' | 'TB'

export type NodeShape = 'box' | 'round' | 'person' | 'db' | 'decision' | 'external' | 'entity'

export interface GNode {
  id: string
  label: string
  /** second line: entity title, C4 technology, etc. */
  sub?: string
  shape: NodeShape
  /** accent color (ID family, C4 kind) */
  color?: string
  /** subgraph / boundary id */
  group?: string
  /** an ID of the project → click opens its trace */
  entityId?: string
  /** a document of the project → click opens it */
  docPath?: string
  /** chain column for trace graphs (layout hint) */
  rank?: number
}

export interface GEdge {
  id: string
  /** node id, or a group id when the edge points at a whole subgraph/boundary */
  source: string
  target: string
  label?: string
  dashed?: boolean
  /** undirected relation (ER, `---`) */
  plain?: boolean
}

export interface GGroup {
  id: string
  label: string
  parent?: string
}

export interface Graph {
  /** stable key used to store layouts and .drawio files */
  key: string
  title: string
  /** where it comes from, shown in the toolbar */
  source: string
  dir: GraphDir
  nodes: GNode[]
  edges: GEdge[]
  groups: GGroup[]
}

export type Positions = Record<string, { x: number; y: number }>
