import { tr } from '../../i18n/index.ts'
import { GITHUB_API } from './config'
import { authDeps, getAccessToken, type AuthDeps } from './session'
import type { TreeEntry } from './tree'

export interface GhRepo {
  fullName: string
  private: boolean
  defaultBranch: string
  pushedAt: string
  description: string | null
}

export type DocsKind = 'discovery' | 'docs' | 'none'

export class GhHttpError extends Error {
  status: number
  constructor(status: number, message?: string) {
    super(message ?? tr('githubsource.httpStatus', { status }))
    this.name = 'GhHttpError'
    this.status = status
  }
}

/** A file to add or replace on a new branch, and the pull request that proposes it. */
export interface FileProposal {
  fullName: string
  baseBranch: string
  /** path in the repo, e.g. `docs/diagrams/modules.drawio` */
  path: string
  content: string
  /** wanted branch name; a short suffix is added if it already exists */
  branch: string
  title: string
  body: string
}

/** Thrown when the token cannot write: the App has read-only permissions or the repo was not granted. */
export class WriteDeniedError extends Error {
  constructor() {
    super(tr('githubsource.writeDenied'))
    this.name = 'WriteDeniedError'
  }
}

export interface GhApi {
  getUser(token?: string): Promise<{ login: string; avatarUrl: string }>
  listRepos(): Promise<GhRepo[]>
  /** How many installations of the App this user can see: 0 means it can read no repo yet. */
  countInstallations(): Promise<number>
  detectDocs(r: GhRepo): Promise<DocsKind>
  headTree(fullName: string, branch: string): Promise<{ commitSha: string; treeSha: string }>
  tree(fullName: string, treeSha: string): Promise<{ entries: TreeEntry[]; truncated: boolean }>
  blob(fullName: string, sha: string): Promise<string>
  /** Push `content` to a new branch from `baseBranch` and open a pull request. Returns the PR. */
  proposeFile(p: FileProposal): Promise<{ url: string; number: number; branch: string }>
}

interface RawRepo {
  full_name: string
  private: boolean
  default_branch: string
  pushed_at: string
  description: string | null
}

const PER_PAGE = 100

export function createApi(deps: { auth?: AuthDeps; fetch?: typeof fetch } = {}): GhApi {
  const auth = deps.auth ?? authDeps
  const doFetch = deps.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a))

  const send = (path: string, token: string, accept?: string, write?: { method: string; body: unknown }) =>
    doFetch(GITHUB_API + path, {
      method: write?.method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: accept ?? 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        ...(write ? { 'Content-Type': 'application/json' } : {}),
      },
      body: write ? JSON.stringify(write.body) : undefined,
    })

  async function request(
    path: string,
    opts: { token?: string; accept?: string; write?: { method: string; body: unknown } } = {},
  ): Promise<Response> {
    if (opts.token !== undefined) {
      const res = await send(path, opts.token, opts.accept, opts.write)
      if (!res.ok) throw new GhHttpError(res.status)
      return res
    }
    let token = await getAccessToken(auth)
    let res = await send(path, token, opts.accept, opts.write)
    if (res.status === 401) {
      token = await getAccessToken(auth, token)
      res = await send(path, token, opts.accept, opts.write)
    }
    if (!res.ok) throw new GhHttpError(res.status)
    return res
  }

  const json = async <T>(path: string, token?: string): Promise<T> =>
    (await request(path, { token })).json() as Promise<T>

  const repoPath = (fullName: string) => fullName.split('/').map(encodeURIComponent).join('/')

  const mapRepo = (r: RawRepo): GhRepo => ({
    fullName: r.full_name,
    private: r.private,
    defaultBranch: r.default_branch,
    pushedAt: r.pushed_at,
    description: r.description ?? null,
  })

  async function listDir(r: GhRepo, dir: string): Promise<{ name: string; type: string }[] | undefined> {
    try {
      return await json(`/repos/${repoPath(r.fullName)}/contents/${dir}?ref=${encodeURIComponent(r.defaultBranch)}`)
    } catch (e) {
      if (e instanceof GhHttpError && e.status === 404) return undefined
      throw e
    }
  }

  return {
    async getUser(token) {
      const u = await json<{ login: string; avatar_url: string }>('/user', token)
      return { login: u.login, avatarUrl: u.avatar_url }
    },

    async listRepos() {
      const { installations } = await json<{ installations: { id: number }[] }>('/user/installations')
      const repos: GhRepo[] = []
      for (const inst of installations) {
        let got = 0
        for (let page = 1; ; page++) {
          const res = await json<{ total_count: number; repositories: RawRepo[] }>(
            `/user/installations/${inst.id}/repositories?per_page=${PER_PAGE}&page=${page}`,
          )
          repos.push(...res.repositories.map(mapRepo))
          got += res.repositories.length
          if (res.repositories.length === 0 || got >= res.total_count) break
        }
      }
      return repos
    },

    async countInstallations() {
      return (await json<{ total_count: number }>('/user/installations?per_page=1')).total_count
    },

    async detectDocs(r) {
      const top = await listDir(r, 'docs')
      if (!top) return 'none'
      if (!top.some((e) => e.type === 'dir' && e.name === 'product')) return 'docs'
      const product = await listDir(r, 'docs/product')
      return product?.some((e) => e.name === 'DECISION_REGISTER.md') ? 'discovery' : 'docs'
    },

    async headTree(fullName, branch) {
      const b = await json<{ commit: { sha: string; commit: { tree: { sha: string } } } }>(
        `/repos/${repoPath(fullName)}/branches/${encodeURIComponent(branch)}`,
      )
      return { commitSha: b.commit.sha, treeSha: b.commit.commit.tree.sha }
    },

    async tree(fullName, treeSha) {
      const t = await json<{ tree: TreeEntry[]; truncated: boolean }>(
        `/repos/${repoPath(fullName)}/git/trees/${encodeURIComponent(treeSha)}?recursive=1`,
      )
      return { entries: t.tree, truncated: t.truncated }
    },

    async blob(fullName, sha) {
      const res = await request(`/repos/${repoPath(fullName)}/git/blobs/${encodeURIComponent(sha)}`, {
        accept: 'application/vnd.github.raw+json',
      })
      return res.text()
    },

    async proposeFile(p) {
      const repoUrl = `/repos/${repoPath(p.fullName)}`
      const post = (path: string, method: string, body: unknown) => request(repoUrl + path, { write: { method, body } })
      const head = await json<{ commit: { sha: string } }>(`${repoUrl}/branches/${encodeURIComponent(p.baseBranch)}`)
      const commitSha = head.commit.sha

      // the file may already exist on the base branch: replacing it needs its blob sha
      let existing: string | undefined
      try {
        existing = (await json<{ sha: string }>(`${repoUrl}/contents/${encodeURI(p.path)}?ref=${encodeURIComponent(p.baseBranch)}`)).sha
      } catch (e) {
        if (!(e instanceof GhHttpError && e.status === 404)) throw e
      }

      let branch = p.branch
      try {
        for (let attempt = 0; ; attempt++) {
          try {
            await post('/git/refs', 'POST', { ref: `refs/heads/${branch}`, sha: commitSha })
            break
          } catch (e) {
            // 422: that branch name is taken, try another once or twice
            if (e instanceof GhHttpError && e.status === 422 && attempt < 2) branch = `${p.branch}-${Math.random().toString(36).slice(2, 6)}`
            else throw e
          }
        }
        await post(`/contents/${encodeURI(p.path)}`, 'PUT', {
          message: p.title,
          content: toBase64(p.content),
          branch,
          ...(existing ? { sha: existing } : {}),
        })
        const pr = (await (await post('/pulls', 'POST', { title: p.title, body: p.body, head: branch, base: p.baseBranch })).json()) as {
          html_url: string
          number: number
        }
        return { url: pr.html_url, number: pr.number, branch }
      } catch (e) {
        // 403/404 on a write: the App only has read access (or this repo was not granted)
        if (e instanceof GhHttpError && (e.status === 403 || e.status === 404)) throw new WriteDeniedError()
        throw e
      }
    },
  }
}

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

export const github = createApi()
