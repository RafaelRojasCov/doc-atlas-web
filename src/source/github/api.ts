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

export interface GhApi {
  getUser(token?: string): Promise<{ login: string; avatarUrl: string }>
  listRepos(): Promise<GhRepo[]>
  /** How many installations of the App this user can see: 0 means it can read no repo yet. */
  countInstallations(): Promise<number>
  detectDocs(r: GhRepo): Promise<DocsKind>
  headTree(fullName: string, branch: string): Promise<{ commitSha: string; treeSha: string }>
  tree(fullName: string, treeSha: string): Promise<{ entries: TreeEntry[]; truncated: boolean }>
  blob(fullName: string, sha: string): Promise<string>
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

  const send = (path: string, token: string, accept?: string) =>
    doFetch(GITHUB_API + path, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: accept ?? 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
    })

  async function request(path: string, opts: { token?: string; accept?: string } = {}): Promise<Response> {
    if (opts.token !== undefined) {
      const res = await send(path, opts.token, opts.accept)
      if (!res.ok) throw new GhHttpError(res.status)
      return res
    }
    let token = await getAccessToken(auth)
    let res = await send(path, token, opts.accept)
    if (res.status === 401) {
      token = await getAccessToken(auth, token)
      res = await send(path, token, opts.accept)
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
  }
}

export const github = createApi()
