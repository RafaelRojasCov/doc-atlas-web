export interface DocFile {
  /** POSIX path relative to the docs root, e.g. `product/PRD.md` */
  path: string
  text: string
}

export interface DocHeader {
  sourceOf?: string
  status?: string
  refs?: string
}

export interface Heading {
  level: number
  text: string
  slug: string
  line: number
}

export interface Diagram {
  docPath: string
  line: number
  code: string
  /** nearest heading above the diagram */
  heading: string
  index: number
}

export interface Doc {
  path: string
  folder: string
  name: string
  title: string
  header: DocHeader
  headings: Heading[]
  diagrams: Diagram[]
  links: string[]
  text: string
  isArchive: boolean
  /** IDs mentioned anywhere in the doc */
  mentions: string[]
}

export type EntityStatus =
  | 'approved'
  | 'delegated'
  | 'proposed'
  | 'pending'
  | 'deferred'
  | 'superseded'
  | 'rejected'
  | 'accepted'
  | 'closed'
  | 'unknown'

export interface Entity {
  id: string
  family: string
  /** null = ghost (mentioned but never defined) */
  definedIn: string | null
  line: number
  section: string
  title: string
  columns: Record<string, string>
  status: EntityStatus
  statusText: string
  /** other docs that list this ID as a table row (not the source of truth) */
  listedIn: { docPath: string; line: number; columns: Record<string, string> }[]
}

export interface Mention {
  id: string
  docPath: string
  line: number
  section: string
  context: string
}

export interface Edge {
  a: string
  b: string
  docPath: string
  line: number
}

export interface FamilyInfo {
  family: string
  label: string
  source?: string
  rank: number | null
  color: string
}

export interface GlossaryTerm {
  key: string
  aliases: string[]
  definition: string
  docPath: string
  line: number
}

export interface ProjectModel {
  name: string
  title: string
  statusLine: string
  docs: Map<string, Doc>
  entities: Map<string, Entity>
  mentions: Map<string, Mention[]>
  edges: Edge[]
  neighbors: Map<string, Set<string>>
  families: Map<string, FamilyInfo>
  glossary: Map<string, GlossaryTerm>
  diagrams: Diagram[]
  /** edited diagrams stored next to the docs (`diagrams/<stem>.drawio`), by stem */
  drawings: Map<string, string>
  idRegex: RegExp
}
