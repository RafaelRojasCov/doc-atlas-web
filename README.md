# Doc Atlas

**English** · [Español (Chile)](README.es.md)

An interactive viewer for **Discovery & Architecture** documentation. Open a local folder and browse all
of its documentation: decisions, business rules, requirements, ADRs, backlog and acceptance criteria,
with traceability between IDs, Mermaid diagrams and an editable canvas.

**Try it:** https://docs-viewer.rafaelrojas.dev/ (includes a fictional sample project).

The interface is available in **English and Spanish**. It follows your browser's language and can be
switched from the language selector in the sidebar footer; the choice is remembered in the browser.

## Built for the `discovery-architecture` skill

Doc Atlas reads the document tree produced by the
[**discovery-architecture**](https://github.com/RafaelRojasCov/discovery-architecture-skill) skill
(for Claude Code, Antigravity and Gemini CLI). The skill drives the Discovery & Architecture phase of a
project and leaves in `docs/` a decision register, PRD, requirements, rules, glossary, risks, ADRs,
domain model, contracts, security, tests, roadmap and backlog, all with stable IDs:

```text
F§ → DEC → BR / FR / NFR → ADR → BL → AC      (plus RISK, ASM, LEG, TM… as side branches)
```

The typical flow:

1. Run the skill in your repository and answer the decision questions.
2. Open the repository folder (or its `docs/`) in Doc Atlas.
3. Read through the documentation, follow the trace of any ID and, with **right-click → Copy reference**,
   ask your agent for changes using the exact path and line.

It also opens any other Markdown folder, although traceability shines with this structure.

## Privacy and offline mode

Everything happens in your browser. Files are read locally and **never uploaded to any server**, and the
app only writes to the folder when you ask it to save an edited diagram (see below). Canvas layouts and
edited diagrams are otherwise kept in the browser's local storage. The only external connection is optional: the draw.io editor (`embed.diagrams.net`) is loaded
only if you click “Open in draw.io”.

- **Signing in with GitHub is optional** (see below). If you use it, documents are read straight from your
  browser to `api.github.com`. Token exchange and renewal go through a Cloudflare Worker that stores
  nothing. The session, downloaded copies and your local work stay in the browser, and
  **Disconnect GitHub** deletes all of them. The only other external connection is
  still draw.io.
- **The dialog says "upload", but nothing is uploaded.** When you pick a folder, Safari and Firefox use
  their generic form text ("Upload N files?") and Chrome asks whether the site can "see the files". In
  both cases the page only gets read permission inside the browser. Doc Atlas explains this before opening
  the dialog, and you can verify it in the *Network* tab of the developer tools.
- **Works offline.** A service worker caches the whole app on the first visit; afterwards it opens without
  internet. In Chrome and Edge it can also be **installed** as an app (install icon in the address bar).
- **No dependence on the website:** clone the repository and run `pnpm install && pnpm dev` to use it locally.

## Sign in with GitHub (optional)

Besides local folders, Doc Atlas can open your GitHub repositories, including private ones. It is
optional: without configuration, nothing GitHub-related appears. You need your own GitHub App and a tiny
Worker that only exchanges and renews tokens (it stores nothing). Repositories are read directly from the
browser.

### How it works

- Only repos that have a `docs/` folder are listed. If `docs/product/DECISION_REGISTER.md` exists, they
  get the **Discovery** badge.
- Only the default branch is read.
- **Reload** downloads only the files that changed.
- The latest copy remains available offline.
- **Disconnect GitHub** deletes the session, the downloaded copies and the local work (canvases, edited
  diagrams and tour progress) of the GitHub repos.
- Removing a repo with the X keeps its local work.
- To add more repos: https://github.com/settings/installations. To revoke the App:
  https://github.com/settings/apps/authorizations.

Limitation: login does not work in the installed app (PWA) on iOS/iPadOS. Use a browser tab there.

### 1. Register the GitHub App

On GitHub: Settings → Developer settings → GitHub Apps → New GitHub App.

| Setting | Value |
|---|---|
| Redirect URI | `https://docs-viewer.rafaelrojas.dev/` (for a fork, your own domain, with a trailing `/`) |
| Additional Redirect URI (optional) | `http://127.0.0.1:5199/`, to sign in from `pnpm dev`. Add it with "Add Redirect URI" |
| Setup URL | `https://docs-viewer.rafaelrojas.dev/`: when installation finishes, GitHub sends you back to Doc Atlas |
| Expire user authorization tokens | Enabled |
| Request user authorization (OAuth) during installation | Disabled |
| Redirect on update | Enabled: when you change the repos, GitHub returns to Doc Atlas and the window closes by itself |
| Webhook | Disabled |
| Repository permissions | Contents: **Read and write**, Pull requests: **Read and write** and Metadata: Read-only (the write permissions are only used by “Create pull request”; read-only still works for everything else) |
| Where can this GitHub App be installed? | Only on this account |

Create a Client secret and note down the Client ID and the App's address (`github.com/apps/<name>`).
Authorizing the App does not give it access to any repo: you have to **install** it and choose the
repos. Everything happens in a pop-up window, without leaving Doc Atlas: if the App is not installed when
you sign in with GitHub, the same window continues to the installation, and when it closes the repo
picker opens. If the browser blocks the pop-up, the same tab is used instead.

### 2. Deploy the Worker

The configuration lives in `worker/wrangler.jsonc` (`name: "doc-atlas-auth"`):

| Variable | What to set |
|---|---|
| `GITHUB_CLIENT_ID` | The App's Client ID (for a fork, your own) |
| `ALLOWED_ORIGINS` | `https://docs-viewer.rafaelrojas.dev,http://127.0.0.1:5199` |
| `ALLOWED_REDIRECT_URIS` | `https://docs-viewer.rafaelrojas.dev/,http://127.0.0.1:5199/` |

If you fork, replace the origins and redirects with those of your own domain. The `GITHUB_CLIENT_SECRET`
secret does not go in the file: store it with `wrangler secret put`.

```bash
cd worker && pnpm install
pnpm exec wrangler login
pnpm exec wrangler secret put GITHUB_CLIENT_SECRET
pnpm exec wrangler deploy
```

### 3. Configure the app

`wrangler deploy` prints the Worker URL (`https://doc-atlas-auth.<subdomain>.workers.dev`).

| Variable | Value |
|---|---|
| `VITE_GITHUB_CLIENT_ID` | The App's Client ID |
| `VITE_GITHUB_AUTH_URL` | The Worker URL, without a trailing `/` |
| `VITE_GITHUB_APP_SLUG` | Optional: the App's name in `github.com/apps/<name>`. Without it, Doc Atlas cannot take you to install it |

- **Locally:** put them in `.env.local` (there is a template in `.env.example`) and restart `pnpm dev`.
- **In production:** add them as repository *variables* (Settings → Secrets and variables →
  Actions → Variables). The Pages workflow passes them to the build.

## Opening a folder

- **Chrome, Edge and other Chromium browsers:** uses the File System Access API. The folder is remembered
  between visits (the browser asks for permission again) and **Reload** re-reads the files after you
  edit them.
- **Firefox and Safari:** the folder is chosen with the file picker. It stays loaded until the tab is
  closed; to see changes, open it again.

If the folder has a `docs/` subdirectory, that one is read; otherwise the folder itself. Hidden folders
and `node_modules` are ignored.

## Views

| View | What it's for |
|---|---|
| **Home** | Documented status, recommended reading path with progress, open decisions and a count per ID type. |
| **Take the tour** | All the documentation from start to finish as a series: acts (from map to plan), one chapter per document and one scene per `##` section. It advances at reading pace or with ← →; space pauses, C lists the chapters, Esc exits, and it remembers where you left off. |
| **Reader** | Markdown with Mermaid diagrams (zoom and pan), IDs as chips with a preview, glossary terms with their definition, a side table of contents and a guided path. |
| **Trace** (click any ID) | Definition, the `F§ → DEC → BR/FR/NFR → ADR → BL → AC` chain at depth 1–3, side branches and "where it's explained" with a jump to the line. |
| **Architecture** | The project's diagrams in reading order (OVERVIEW → C4 → domain → data → API). |
| **Components** | One page per `domain/` module: the IDs that govern it, diagrams and the documents that mention it. |
| **Canvas** | A rearrangeable graph (React Flow) of the module map, of any `flowchart`/C4/ER diagram, or of an ID's trace. **Export .drawio** and **Open in draw.io**. |
| **ID catalog** | All entities by type, with filters by status and by columns (Phase, Blocks, Priority…). |

Shortcut: **⌘K** / **Ctrl+K** searches IDs, documents and glossary terms.

### Saving edited diagrams

Edit a canvas in draw.io (**Open in draw.io**, then Save). The edit is kept in the browser, and a one-click
action appears next to the button:

- **Local folder** (Chrome, Edge): **Save to folder** asks for write permission and writes
  `docs/diagrams/<name>.drawio` (or `diagrams/` if the folder has no `docs/`).
- **GitHub repo**: **Create pull request** pushes `docs/diagrams/<name>.drawio` to a new branch
  (`doc-atlas/<name>-<timestamp>`) and opens a pull request against the default branch. This needs the
  GitHub App to have *Contents* and *Pull requests* set to Read and write; if you registered it earlier with
  read-only access, update the permissions in its settings and accept the change at
  https://github.com/settings/installations.
- The sample project and folders opened in Firefox/Safari cannot be written: use **Export .drawio**.

Edited diagrams are drawn on the canvas, with a **Show the original** toggle. When the project has a
`diagrams/<name>.drawio` file (for instance after the pull request is merged), **Reload** picks it up and the
canvas shows that version; your own unpublished edit in the browser takes precedence over it. Nodes that came
from the docs keep their link to the ID or document; boxes you add in draw.io are plain.

Nothing is written unless you click the button.

### Right-click → Copy reference

In every view, right-click opens a menu that copies the exact location of what you point at, ready to
paste into a conversation with your agent (in the interface language):

```text
File: my-project/docs/product/BUSINESS_RULES.md:13
Section: RES — Reservations
Element: table row (BR-RES-001)
Text: “BR-RES-001 | A plot cannot have two active reservations in the same season | A | DEC-001”
```

With text selected, the reference covers the selected lines. It can also copy just the path, the path
with the line, a title, an ID, a node's text or a diagram's Mermaid code.

## How it indexes

`src/core/indexer.ts` is pure (no I/O) and takes `{ path, text }[]`:

- **Prefixes** come from the "ID prefixes" table in the project's `README.md`, with sensible defaults.
- **Definition**: the table row whose first ID is in the source of truth for its type; `# ADR-NNNN — …`
  in `adr/`; the numbered sections of `PROJECT_FOUNDATION.md` as `F§n`.
- **Mentions** with ranges (`DEC-067…DEC-076`, `BR-RES-001…005`, `F§1–F§4`) and lists that carry the prefix.
- **Status**: a Status column, a bold status or the section heading; `~~ID~~` = superseded.
- **Mermaid**: common syntax errors are fixed on render and flagged so you can fix them in the document.

## Development

```bash
pnpm install
pnpm dev       # http://127.0.0.1:5199
pnpm build     # static build in dist/
```

Stack: React 19, TypeScript, Vite, Tailwind CSS, Motion, Lucide, Mermaid, React Flow and dagre.
Every push to `main` publishes the site to GitHub Pages via `.github/workflows/pages.yml`, served on the
custom domain `docs-viewer.rafaelrojas.dev` (configured in Settings → Pages, with a CNAME in DNS).

The sample project is entirely fictional and bilingual: [`demo/docs-en/`](demo/docs-en/README.md) in English and
[`demo/docs/`](demo/docs/README.md) in Spanish. The app loads the one that matches the interface language.

### Translations

UI texts live in `src/i18n/messages/<area>.ts`, one file per area with an `en` and an `es` catalog. Use
`useT()` in components and `tr()` elsewhere; never cache a translated string in a module-level constant.
A test (`pnpm test`) fails if a key is missing in one language or its `{placeholders}` differ. To add a
language, add it to `Lang`/`LANGS` in `src/i18n/index.ts` and a catalog to each message file.

## License

[MIT](LICENSE)
