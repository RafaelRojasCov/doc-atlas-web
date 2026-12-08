# Entrar con GitHub — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Login OAuth con una GitHub App (vía un Cloudflare Worker mínimo) para listar los repos de Rafael con `docs/` y abrirlos como proyectos de Doc Atlas, con caché por `sha` y copia sin conexión.

**Architecture:** El Worker solo canjea/renueva tokens (guarda el *client secret*). Todo lo demás corre en el navegador: un módulo `src/source/github/` (OAuth+PKCE, sesión con renovación serializada entre pestañas, cliente de la API REST, carga del repo con caché en IndexedDB) que se enchufa como `ProjectRef.kind: 'github'` en `src/source/index.ts`. Un `GithubProvider` de React expone sesión y acciones a la pantalla de inicio y la barra lateral.

**Tech Stack:** React 19, TypeScript 7, Vite 8, Tailwind 4, IndexedDB; Vitest + fake-indexeddb (nuevos, dev); Cloudflare Workers + wrangler (carpeta `worker/`, paquete aparte).

**Spec:** `docs/superpowers/specs/2026-12-07-github-login-design.md`

**Rama:** trabajar en `feat/github-login` (crearla desde `main` antes de la Tarea 1).

## Global Constraints

- Permisos de la GitHub App: **Contents: read**, **Metadata: read**. Nada más.
- Callback URLs: `https://docs-viewer.rafaelrojas.dev/` y `http://127.0.0.1:5199/`. `redirect_uri` = `location.origin + location.pathname`.
- «Request user authorization (OAuth) during installation» y «Redirect on update»: desactivados.
- Renovar el token de acceso si caduca en **menos de 5 minutos**; el de renovación es de un solo uso.
- Variables de Vite: `VITE_GITHUB_CLIENT_ID`, `VITE_GITHUB_AUTH_URL`. Si falta cualquiera, nada de GitHub aparece en la UI.
- El Worker no guarda nada y no hace `console.log` de peticiones ni respuestas.
- IndexedDB `doc-atlas` pasa de v1 a v2 **sin perder** el almacén `folders`.
- Las lecturas de repos van directo a `https://api.github.com`, nunca por el Worker.
- Solo rama por defecto; solo `.md` bajo `docs/`; excluir segmentos que empiezan por `.` y `node_modules`.
- Textos de UI en español. Sin nuevas dependencias de runtime en la app (solo dev).
- `pnpm lint`, `pnpm test` y `pnpm build` pasan al final de cada tarea.

## Review Focus

1. **Red caída al renovar** (Worker inaccesible, sin conexión): la sesión **no** se borra; solo un rechazo explícito del Worker (400) la borra. → test en Tarea 4.
2. **Abrir un repo recordado sin conexión o con la sesión caducada**: se abre la última instantánea con el aviso «Copia sin conexión del …», no un error. → test en Tarea 6.
3. **Dos pestañas renuevan a la vez**: la segunda usa los tokens que guardó la primera; nadie borra una sesión válida. → test en Tarea 4.
4. **Borrar el trabajo local al desconectar** no toca carpetas locales, el demo ni nombres parecidos (`dueño/repo` vs `dueño/repo2`). → test en Tarea 7.
5. **Más de 100 repos o varias instalaciones**: la lista pagina y junta todas. → test en Tarea 5.

---

### Task 1: Vitest y base de datos IndexedDB v2

**Files:**
- Create: `vitest.config.ts`, `src/source/db.ts`, `src/source/db.test.ts`
- Modify: `package.json` (devDeps `vitest`, `fake-indexeddb`; script `"test": "vitest run"`), `src/source/index.ts:24-51` (usar `db.ts`)

**Interfaces:**
- Produces (`src/source/db.ts`):
  - `type StoreName = 'folders' | 'gh-session' | 'gh-repos' | 'gh-snapshots' | 'gh-blobs'`
  - `openDb(): Promise<IDBDatabase>` — versión **2**; en `onupgradeneeded` crea cada almacén que no exista: `folders` (keyPath `name`), `gh-repos` (keyPath `fullName`), `gh-snapshots` (keyPath `fullName`), `gh-session` y `gh-blobs` (claves fuera de línea).
  - `idbGet<T>(store, key): Promise<T | undefined>`, `idbGetAll<T>(store): Promise<T[]>`, `idbPut(store, value, key?): Promise<void>`, `idbDelete(store, key): Promise<void>`, `idbClear(store): Promise<void>`

- [ ] **Step 1:** `pnpm add -D vitest fake-indexeddb`; añadir el script `test`; `vitest.config.ts` con `test: { include: ['src/**/*.test.ts', 'worker/src/**/*.test.ts'], environment: 'node' }` (sin los plugins de `vite.config.ts`).
- [ ] **Step 2: Write the failing test** `src/source/db.test.ts` (con `import 'fake-indexeddb/auto'`):
  - `migra de v1 a v2 conservando folders`: abre `doc-atlas` v1 a mano creando `folders` y un registro `{ name: 'mi-proyecto', root: 'mi-proyecto/docs' }`, lo cierra; `openDb()` → `db.version === 2`, contiene los cinco almacenes, y `idbGet('folders', 'mi-proyecto')` devuelve el registro intacto.
  - `put/get/delete/clear` sobre `gh-blobs` con clave `'abc'` y valor `'# hola'`.
- [ ] **Step 3:** Run `pnpm test` → FAIL (`db.ts` no existe).
- [ ] **Step 4:** Implementar `db.ts`; reescribir `db()`/`store()` de `src/source/index.ts` sobre `idbGet/idbGetAll/idbPut/idbDelete` sin cambiar su comportamiento.
- [ ] **Step 5:** Run `pnpm test && pnpm lint && pnpm build` → PASS. Abrir `pnpm dev`, comprobar que una carpeta recordada sigue en el selector.
- [ ] **Step 6: Commit** `feat(github): vitest e IndexedDB v2 con almacenes de GitHub`

### Task 2: Worker de canje de tokens

**Files:**
- Create: `worker/package.json` (devDeps `wrangler`, `@cloudflare/workers-types`, `typescript`), `worker/tsconfig.json`, `worker/wrangler.jsonc`, `worker/src/index.ts`, `worker/src/index.test.ts`

**Interfaces:**
- Produces: `worker/src/index.ts`
  - `interface Env { GITHUB_CLIENT_ID: string; GITHUB_CLIENT_SECRET: string; ALLOWED_ORIGINS: string; ALLOWED_REDIRECT_URIS: string }` (las dos últimas, listas separadas por comas)
  - `handle(req: Request, env: Env, upstream?: typeof fetch): Promise<Response>`; `export default { fetch: (req, env) => handle(req, env) }`
  - Contrato HTTP: `POST /token` `{ code, code_verifier, redirect_uri }` y `POST /refresh` `{ refresh_token }` → 200 `{ access_token, expires_in, refresh_token, refresh_token_expires_in }` o 400 `{ error, error_description? }`.
- `wrangler.jsonc`: `name: "doc-atlas-auth"`, `vars` con `GITHUB_CLIENT_ID: ""`, `ALLOWED_ORIGINS: "https://docs-viewer.rafaelrojas.dev,http://127.0.0.1:5199"`, `ALLOWED_REDIRECT_URIS: "https://docs-viewer.rafaelrojas.dev/,http://127.0.0.1:5199/"`. El secreto va con `wrangler secret put GITHUB_CLIENT_SECRET`.

- [ ] **Step 1: Write the failing tests** `worker/src/index.test.ts` (fake `upstream` que registra la petición y devuelve un JSON dado):
  - `OPTIONS de un origen permitido → 204` con `Access-Control-Allow-Origin` = ese origen, `Access-Control-Allow-Methods` incluye `POST`, `Access-Control-Allow-Headers` incluye `Content-Type`.
  - `POST /token desde origen no permitido → 403` y `upstream` no se llama.
  - `redirect_uri fuera de ALLOWED_REDIRECT_URIS → 400` y `upstream` no se llama.
  - `faltan campos → 400`.
  - `/token reenvía a GitHub`: URL `https://github.com/login/oauth/access_token`, `POST`, `Accept: application/json`, cuerpo form con `client_id`, `client_secret`, `code`, `redirect_uri`, `code_verifier`.
  - `/refresh` envía `grant_type=refresh_token`, `refresh_token`, `client_id`, `client_secret`.
  - `GitHub responde 200 con { error: 'bad_verification_code', error_description: 'x' } → 400` con esos dos campos.
  - `éxito → 200` solo con los cuatro campos del contrato (aunque GitHub mande `token_type`/`scope`) y con la cabecera CORS.
  - las respuestas 400 a un origen permitido también llevan `Access-Control-Allow-Origin` (si no, el navegador no puede leer el error).
  - `GET /token → 405`; `POST /otra → 404`.
- [ ] **Step 2:** Run `pnpm test` → FAIL.
- [ ] **Step 3:** Implementar `handle`. Sin `console.*`.
- [ ] **Step 4:** Run `pnpm test` → PASS; `cd worker && pnpm install && pnpm exec tsc --noEmit` → sin errores.
- [ ] **Step 5: Commit** `feat(github): worker de Cloudflare para canjear y renovar tokens`

### Task 3: Configuración, PKCE y vuelta de GitHub

**Files:**
- Create: `src/source/github/config.ts`, `src/source/github/pkce.ts`, `src/source/github/oauth.ts`, `src/source/github/oauth.test.ts`, `.env.example`
- Modify: `.github/workflows/pages.yml` (env del paso `pnpm build` y un paso `pnpm test` antes)

**Interfaces:**
- Produces:
  - `config.ts`: `GITHUB_CLIENT_ID: string`, `GITHUB_AUTH_URL: string` (sin `/` final), `githubEnabled: boolean` (ambas no vacías), `GITHUB_API = 'https://api.github.com'`.
  - `pkce.ts`: `randomString(bytes: number): string` (base64url), `codeChallenge(verifier: string): Promise<string>` (SHA-256 → base64url, sin `=`).
  - `oauth.ts`:
    - `const OAUTH_KEY = 'doc-atlas:gh-oauth'`
    - `authorizeUrl(p: { clientId: string; redirectUri: string; state: string; challenge: string }): string` → `https://github.com/login/oauth/authorize?client_id&redirect_uri&state&code_challenge&code_challenge_method=S256`
    - `startLogin(): Promise<void>` — verifier = `randomString(32)`, state = `randomString(16)`; guarda `{ state, verifier, hash: location.hash, redirectUri }` en `sessionStorage[OAUTH_KEY]`; `location.assign(authorizeUrl(...))`.
    - `type OAuthReturn = { kind: 'code'; code: string; verifier: string; redirectUri: string } | { kind: 'error'; message: string } | { kind: 'ignored' }`
    - `takeOAuthReturn(loc: { search: string; pathname: string; hash: string }, storage: Pick<Storage, 'getItem' | 'removeItem'>, replace: (url: string) => void): OAuthReturn | null`
- Workflow: `env: VITE_GITHUB_CLIENT_ID: ${{ vars.VITE_GITHUB_CLIENT_ID }}` y `VITE_GITHUB_AUTH_URL: ${{ vars.VITE_GITHUB_AUTH_URL }}`.

- [ ] **Step 1: Write the failing tests** `oauth.test.ts`:
  - `codeChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk') === 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM'` (vector de RFC 7636).
  - `randomString(32)` solo tiene `[A-Za-z0-9_-]` y dos llamadas difieren.
  - `authorizeUrl` contiene los cinco parámetros codificados y `code_challenge_method=S256`.
  - `takeOAuthReturn` sin `code`/`error`/`setup_action` → `null` y no llama a `replace`.
  - con `code` + `state` que coincide → `{ kind: 'code', code, verifier, redirectUri }`, borra `OAUTH_KEY`, llama `replace(pathname + hashGuardado)`.
  - `state` distinto → `{ kind: 'error', message: 'La respuesta de GitHub no coincide con el inicio de sesión. Vuelve a intentarlo.' }`.
  - `code` sin nada guardado → `{ kind: 'ignored' }`; con `setup_action=install` → `{ kind: 'ignored' }` aunque haya algo guardado; ambos limpian la URL.
  - `error=access_denied&error_description=...` → `{ kind: 'error', message: <error_description> }`.
- [ ] **Step 2:** Run `pnpm test` → FAIL.
- [ ] **Step 3:** Implementar `config.ts`, `pkce.ts`, `oauth.ts` (Web Crypto: `crypto.getRandomValues`, `crypto.subtle.digest`). `.env.example` con las dos variables comentadas en español. Actualizar `pages.yml`.
- [ ] **Step 4:** Run `pnpm test && pnpm lint && pnpm build` → PASS.
- [ ] **Step 5: Commit** `feat(github): PKCE, inicio de sesión y lectura de la vuelta de GitHub`

### Task 4: Sesión y renovación

**Files:**
- Create: `src/source/github/session.ts`, `src/source/github/session.test.ts`

**Interfaces:**
- Consumes: `idbGet/idbPut/idbDelete` (Tarea 1), `GITHUB_AUTH_URL` (Tarea 3).
- Produces:
  - `interface Session { accessToken: string; accessExpiresAt: number; refreshToken: string; refreshExpiresAt: number; user: { login: string; avatarUrl: string } }`
  - `interface TokenResponse { access_token: string; expires_in: number; refresh_token: string; refresh_token_expires_in: number }`
  - `class NotSignedInError extends Error`, `class SessionExpiredError extends Error` (mensaje `'La sesión de GitHub caducó'`), `class RefreshRejectedError extends Error`
  - `sessionFromTokens(t: TokenResponse, user: Session['user'], now: number): Session` (segundos → ms absolutos)
  - `interface AuthDeps { load(): Promise<Session | undefined>; save(s: Session): Promise<void>; clear(): Promise<void>; refresh(refreshToken: string): Promise<TokenResponse>; withLock<T>(fn: () => Promise<T>): Promise<T>; now(): number }`
  - `getAccessToken(deps: AuthDeps, staleToken?: string): Promise<string>`
  - `exchangeCode(code: string, verifier: string, redirectUri: string): Promise<TokenResponse>` y `refreshTokens(refreshToken: string): Promise<TokenResponse>` — `POST ${GITHUB_AUTH_URL}/token|/refresh`; 400 → `RefreshRejectedError` (con `error_description`); fallo de red → el `TypeError` original.
  - `authDeps: AuthDeps` — implementación real: IndexedDB `gh-session` clave `'current'`, `refreshTokens`, `navigator.locks.request('doc-atlas-gh-refresh', fn)`, `Date.now`. `save`/`clear` disparan `window.dispatchEvent(new Event('doc-atlas:gh-session'))`.
  - `const SESSION_EVENT = 'doc-atlas:gh-session'`

`getAccessToken`, regla exacta: sin sesión → `NotSignedInError`. Si no hay `staleToken` y faltan más de 5 min para `accessExpiresAt`, devuelve el token sin bloquear. Si no, dentro de `withLock`: relee; si el token guardado ya no es el viejo (`staleToken ?? el leído antes`) y faltan más de 5 min, lo devuelve sin llamar a `refresh`. Si no, `refresh(refreshToken)` y `save` con los dos tokens nuevos. Si `refresh` lanza `RefreshRejectedError`: relee; si el `refreshToken` guardado cambió, devuelve ese `accessToken`; si no, `clear()` y lanza `SessionExpiredError`. Cualquier otro error se propaga sin borrar nada.

- [ ] **Step 1: Write the failing tests** `session.test.ts` con un `AuthDeps` en memoria (`withLock` = cola de promesas):
  - `sin sesión → NotSignedInError`.
  - `token vigente (expira en 10 min) → lo devuelve y refresh no se llama`.
  - `expira en 4 min → refresh una vez y guarda access y refresh nuevos`.
  - `staleToken igual al guardado → renueva aunque esté vigente`.
  - `dos llamadas concurrentes con el token por caducar → refresh se llama una sola vez y ambas reciben el mismo token nuevo` (Review Focus 3).
  - `refresh rechazado pero otra pestaña ya guardó un refreshToken nuevo → devuelve el token guardado y no borra` (Review Focus 3).
  - `refresh rechazado sin cambios → clear() y SessionExpiredError`.
  - `refresh falla con TypeError (red) → propaga TypeError y la sesión sigue guardada` (Review Focus 1).
  - `sessionFromTokens(expires_in 28800, refresh_token_expires_in 15897600, now 1000) → accessExpiresAt 28_801_000, refreshExpiresAt 15_897_601_000`.
- [ ] **Step 2:** Run `pnpm test` → FAIL.
- [ ] **Step 3:** Implementar `session.ts`.
- [ ] **Step 4:** Run `pnpm test && pnpm lint && pnpm build` → PASS.
- [ ] **Step 5: Commit** `feat(github): sesión con renovación serializada entre pestañas`

### Task 5: Cliente de la API de GitHub

**Files:**
- Create: `src/source/github/api.ts`, `src/source/github/tree.ts`, `src/source/github/api.test.ts`

**Interfaces:**
- Consumes: `getAccessToken`, `authDeps`, `AuthDeps` (Tarea 4); `GITHUB_API` (Tarea 3).
- Produces:
  - `tree.ts`: `interface TreeEntry { path: string; type: string; sha: string }`; `docsEntries(entries: TreeEntry[]): { path: string; sha: string }[]` — `type === 'blob'`, ruta empieza por `docs/` y acaba en `.md`, ningún segmento empieza por `.` ni es `node_modules`; devuelve la ruta **sin** `docs/`.
  - `api.ts`:
    - `interface GhRepo { fullName: string; private: boolean; defaultBranch: string; pushedAt: string; description: string | null }`
    - `type DocsKind = 'discovery' | 'docs' | 'none'`
    - `class GhHttpError extends Error { status: number }`
    - `interface GhApi` con los métodos de abajo; `createApi(deps?: { auth?: AuthDeps; fetch?: typeof fetch }): GhApi`
      - `getUser(token?: string): Promise<{ login: string; avatarUrl: string }>` — `GET /user`; con `token` explícito lo usa en vez de la sesión (hace falta justo después del canje, antes de guardar la sesión)
      - `listRepos(): Promise<GhRepo[]>` — `GET /user/installations`, luego por instalación `GET /user/installations/{id}/repositories?per_page=100&page=n` hasta juntar `total_count`
      - `detectDocs(r: GhRepo): Promise<DocsKind>` — `GET /repos/{fullName}/contents/docs?ref={defaultBranch}`: 404 → `'none'`; si incluye un `dir` llamado `product`, `GET …/contents/docs/product?ref=…` y si tiene `DECISION_REGISTER.md` → `'discovery'`; si no → `'docs'`
      - `headTree(fullName: string, branch: string): Promise<{ commitSha: string; treeSha: string }>` — `GET /repos/{fullName}/branches/{branch}` → `commit.sha`, `commit.commit.tree.sha`
      - `tree(fullName: string, treeSha: string): Promise<{ entries: TreeEntry[]; truncated: boolean }>` — `GET …/git/trees/{treeSha}?recursive=1`
      - `blob(fullName: string, sha: string): Promise<string>` — `GET …/git/blobs/{sha}` con `Accept: application/vnd.github.raw+json`
    - `const github = createApi()`
  - Todas las peticiones: `Authorization: Bearer <token>`, `X-GitHub-Api-Version: 2022-11-28`. Un 401 → `getAccessToken(auth, tokenUsado)` y se repite **una** vez. Otros no-2xx → `GhHttpError`.

- [ ] **Step 1: Write the failing tests** `api.test.ts` (fake `fetch` por URL, `AuthDeps` en memoria):
  - `docsEntries` con `docs/product/PRD.md`, `docs/.github/x.md`, `docs/a/node_modules/b.md`, `docs/img.png`, `README.md`, `docs/adr` (`tree`) → solo `[{ path: 'product/PRD.md', sha }]`.
  - `listRepos junta dos instalaciones y pagina`: instalación 1 con `total_count: 150` en dos páginas de 100 y 50, instalación 2 con 1 → 151 repos, con `fullName`/`defaultBranch`/`pushedAt` mapeados (Review Focus 5).
  - `detectDocs`: 404 → `'none'`; `docs/` sin `product` → `'docs'`; con `product/DECISION_REGISTER.md` → `'discovery'`.
  - `401 una vez → renueva y repite; la segunda respuesta 200 se devuelve` y la segunda petición lleva el token nuevo.
  - `500 → GhHttpError con status 500`.
  - `blob envía Accept application/vnd.github.raw+json y devuelve el texto`.
- [ ] **Step 2:** Run `pnpm test` → FAIL.
- [ ] **Step 3:** Implementar `tree.ts` y `api.ts`.
- [ ] **Step 4:** Run `pnpm test && pnpm lint && pnpm build` → PASS.
- [ ] **Step 5: Commit** `feat(github): cliente de la API REST y filtro de docs`

### Task 6: Repos como proyectos (caché, sin conexión, integración)

**Files:**
- Create: `src/source/github/repoSource.ts`, `src/source/github/cache.ts`, `src/source/github/repos.ts`, `src/source/github/repoSource.test.ts`
- Modify: `src/source/index.ts` (kind `github`, `listProjects`, `loadDocs`, `hasAccess`, `ensureAccess`, `forgetProject`), `src/state/store.tsx:94-105` (usar `LoadResult`, nuevo `notice`), `src/App.tsx` (aviso discreto encima de la vista si hay `notice`)

**Interfaces:**
- Consumes: `GhRepo`, `GhApi`, `github`, `docsEntries`, `NotSignedInError`, `SessionExpiredError` (Tareas 4–5); `idb*` (Tarea 1).
- Produces:
  - `cache.ts`: `interface Snapshot { fullName: string; commitSha: string; files: { path: string; sha: string }[]; savedAt: number; truncated: boolean }`; `interface RepoCache { getSnapshot(n: string): Promise<Snapshot | undefined>; putSnapshot(s: Snapshot): Promise<void>; deleteSnapshot(n: string): Promise<void>; allSnapshots(): Promise<Snapshot[]>; getBlob(sha: string): Promise<string | undefined>; putBlob(sha: string, text: string): Promise<void>; purgeBlobs(keep: Set<string>): Promise<void> }`; `idbCache: RepoCache` (almacenes `gh-snapshots`, `gh-blobs`).
  - `repos.ts`: `interface StoredRepo extends GhRepo { remembered: boolean; detection?: { kind: DocsKind; pushedAt: string } }`; `getStoredRepos(): Promise<StoredRepo[]>`, `putStoredRepo(r: StoredRepo): Promise<void>`, `rememberRepo(r: GhRepo): Promise<void>`, `forgetRepo(fullName: string): Promise<void>` (pone `remembered: false` y borra la instantánea; **no** toca `localStorage`).
  - `repoSource.ts`: `interface LoadResult { files: DocFile[]; notice?: string }`; `loadRepoDocs(repo: Pick<GhRepo, 'fullName' | 'defaultBranch'>, deps?: { api?: GhApi; cache?: RepoCache; now?: () => number }): Promise<LoadResult>`.
  - `src/source/index.ts`: `ProjectRef.kind` añade `'github'`; `loadDocs(p): Promise<LoadResult>` (los otros tipos devuelven `{ files }`); `LoadResult` reexportado.
  - Store: `notice: string | null` en `Store`.

`loadRepoDocs`, regla exacta: `headTree` → si la instantánea tiene el mismo `commitSha`, devuelve sus archivos desde la caché sin más peticiones. Si no: `tree` → `docsEntries` → descarga (concurrencia 8) los `sha` que no estén en caché, `putBlob` → `putSnapshot` → `purgeBlobs(sha de todas las instantáneas)`. `truncated` → `notice: 'GitHub devolvió el árbol incompleto; puede faltar algún documento.'`. Si `headTree`/`tree`/`blob` lanza `TypeError` (red), `NotSignedInError` o `SessionExpiredError` y hay instantánea completa en caché → `{ files, notice: 'Copia sin conexión del ' + new Date(savedAt).toLocaleString('es') }`; sin instantánea → lanza `Error` con `'No hay conexión con GitHub y este repo no tiene copia descargada.'` (red) o `'Entra con GitHub para abrir este repo.'` (sesión). Otros errores se propagan.

`ProjectRef` de un repo recordado: `name: fullName`, `path: 'GitHub · ' + defaultBranch + (private ? ' · privado' : '')`, `root: <nombre del repo sin dueño> + '/docs'`. Orden en `listProjects`: carpetas recordadas, carpetas en memoria, repos recordados, demo. `hasAccess`/`ensureAccess` → `true` para `github`. `forgetProject` → `forgetRepo`.

- [ ] **Step 1: Write the failing tests** `repoSource.test.ts` (fake `GhApi` y `RepoCache` en memoria, contando llamadas):
  - `primera carga descarga cada blob y guarda la instantánea` (dos `.md` bajo `docs/` → dos `DocFile` con rutas sin `docs/`).
  - `mismo commit → cero llamadas a tree y blob`.
  - `commit nuevo con un archivo cambiado → solo descarga ese blob`; el archivo borrado del árbol no aparece en el resultado.
  - `purga los blobs que ya no referencia ninguna instantánea`.
  - `headTree lanza TypeError con instantánea → files de la caché y notice que empieza por 'Copia sin conexión del '` (Review Focus 2).
  - `headTree lanza SessionExpiredError con instantánea → igual` (Review Focus 2).
  - `sin instantánea y TypeError → Error 'No hay conexión con GitHub y este repo no tiene copia descargada.'`.
  - `truncated → notice del árbol incompleto`.
  - `GhHttpError 404 → se propaga`.
- [ ] **Step 2:** Run `pnpm test` → FAIL.
- [ ] **Step 3:** Implementar `cache.ts`, `repos.ts`, `repoSource.ts`; integrar en `index.ts`, `store.tsx` y `App.tsx` (aviso en ámbar pequeño, mismo estilo que el error actual pero no bloqueante).
- [ ] **Step 4:** Run `pnpm test && pnpm lint && pnpm build` → PASS. En `pnpm dev`, carpetas y demo se comportan igual.
- [ ] **Step 5: Commit** `feat(github): abrir repos como proyectos con caché y copia sin conexión`

### Task 7: Desconectar

**Files:**
- Create: `src/source/github/disconnect.ts`, `src/source/github/disconnect.test.ts`
- Modify: `src/source/workspace.ts` (nueva función)

**Interfaces:**
- Consumes: `idbClear`, `idbDelete` (Tarea 1); `authDeps` (Tarea 4).
- Produces:
  - `workspace.ts`: `wipeGithubLocalData(storage?: Storage): void` — borra las claves `doc-atlas:ws:<n>:…`, `doc-atlas:visited:<n>`, `doc-atlas:tour:<n>` y `doc-atlas:last` cuando el nombre de proyecto `<n>` contiene `/` (las carpetas locales y `demo` no pueden contenerlo; en `ws` el nombre es lo que hay entre `doc-atlas:ws:` y el siguiente `:`, y los nombres de GitHub no tienen `:`).
  - `disconnect.ts`: `disconnectGithub(): Promise<void>` — `authDeps.clear()`, `idbClear` de `gh-repos`, `gh-snapshots` y `gh-blobs`, `wipeGithubLocalData()`.
  - `REVOKE_URL = 'https://github.com/settings/apps/authorizations'`

- [ ] **Step 1: Write the failing tests** `disconnect.test.ts` con un `Storage` en memoria:
  - borra `doc-atlas:ws:rafa/app:canvas-x.json`, `doc-atlas:visited:rafa/app`, `doc-atlas:tour:rafa/app`, `doc-atlas:ws:rafa/app2:y`, y `doc-atlas:last` = `rafa/app`.
  - conserva `doc-atlas:ws:mi-carpeta:canvas.json`, `doc-atlas:visited:demo`, `doc-atlas:tour:mi-carpeta`, `doc-atlas:theme`, `doc-atlas:skip-folder-notice` y `doc-atlas:last` = `mi-carpeta` (Review Focus 4).
  - `disconnectGithub` (con `fake-indexeddb`) deja vacíos `gh-session`, `gh-repos`, `gh-snapshots`, `gh-blobs` y conserva `folders`.
- [ ] **Step 2:** Run `pnpm test` → FAIL.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** Run `pnpm test && pnpm lint && pnpm build` → PASS.
- [ ] **Step 5: Commit** `feat(github): desconectar borra sesión, copias y trabajo local de GitHub`

### Task 8: Interfaz — login, selector de repos, barra lateral

**Files:**
- Create: `src/state/github.tsx`, `src/components/GithubRepoPicker.tsx`, `src/source/github/picker.ts`, `src/source/github/picker.test.ts`
- Modify: `src/main.tsx`, `src/views/Welcome.tsx`, `src/components/Sidebar.tsx`

**Interfaces:**
- Consumes: todo lo anterior.
- Produces:
  - `picker.ts`: `needsDetection(r: StoredRepo): boolean` (sin `detection` o `detection.pushedAt !== r.pushedAt`); `pickerList(repos: StoredRepo[], query: string): StoredRepo[]` — solo `detection.kind` `discovery`/`docs`, `discovery` primero, luego `pushedAt` descendente, filtro por `fullName`/`description` sin distinguir mayúsculas.
  - `github.tsx`: `GithubProvider({ oauth, children }: { oauth: OAuthReturn | null; children: ReactNode })` dentro de `StoreProvider`; `useGithub(): { enabled: boolean; user: Session['user'] | null; busy: boolean; notice: string | null; login(): void; logout(): Promise<void>; dismissNotice(): void }`.
  - `GithubRepoPicker({ open, onClose }: { open: boolean; onClose(): void })`.
- `main.tsx`: antes de `createRoot`, si `githubEnabled`, `const oauth = takeOAuthReturn(location, sessionStorage, (u) => history.replaceState(null, '', u))`.

Comportamiento:
- `GithubProvider`: lee la sesión al montar y en cada `SESSION_EVENT`. `oauth.kind === 'code'` → `busy`, `exchangeCode` → `github.getUser(access_token)` → `authDeps.save(sessionFromTokens(...))`. `'error'` → `notice` con el mensaje. `'ignored'` → `notice: 'GitHub App instalada. Pulsa «Entrar con GitHub» para conectarla.'`. Si una sesión existente desaparece por caducidad → `notice: 'La sesión de GitHub caducó'`. `logout()`: `disconnectGithub()`, `refreshProjects()`, y si la ruta actual es un repo, `location.hash = '#/'`.
- Picker: diálogo con buscador; muestra `getStoredRepos()` al instante, luego `github.listRepos()` (fusiona conservando `remembered`/`detection`), y detecta en segundo plano (concurrencia 4) los que `needsDetection`, guardando cada resultado. Indicador «Buscando documentación…» mientras quedan pendientes. Cada fila: `fullName`, candado si es privado, insignia «Discovery» si aplica, descripción. Elegir → `rememberRepo` → `refreshProjects` → `goProject(fullName)`. Pie con enlace «¿Falta un repo?» a `https://github.com/settings/installations`.
- Welcome: si `enabled` y sin sesión, botón «Entrar con GitHub» (icono `Github` de lucide) junto a «Abrir carpeta»; con sesión, avatar + `login` y botón «Abrir repo de GitHub…». La lista «Carpetas recientes» pasa a «Recientes» e incluye repos (icono distinto para `github`). Aviso del provider (si hay) con botón para cerrarlo; si la sesión caducó, con el botón de entrar.
- Sidebar (menú de proyectos): repos recordados ya salen por `projects`; añadir «Abrir repo de GitHub…» bajo «Abrir carpeta de proyecto…» (solo con sesión; sin sesión y `enabled`, «Entrar con GitHub»); con sesión, «Desconectar GitHub», que pide `confirm('Se borrarán la sesión, las copias descargadas y el trabajo local (lienzos, diagramas editados y avance del recorrido) de tus repos de GitHub. ¿Continuar?')` y después muestra un aviso con enlace a `REVOKE_URL` para revocar la App en GitHub. La X de un repo dice «Quitar de la lista (conserva tu trabajo local)».
- Con `githubEnabled === false` nada de esto se renderiza.

- [ ] **Step 1: Write the failing tests** `picker.test.ts`:
  - `needsDetection` verdadero sin `detection` y con `pushedAt` distinto; falso si coincide.
  - `pickerList` excluye `none` y sin detectar, ordena `discovery` antes que `docs` y por `pushedAt` descendente, y filtra `'ATLAS'` contra `rafa/doc-atlas`.
- [ ] **Step 2:** Run `pnpm test` → FAIL.
- [ ] **Step 3:** Implementar `picker.ts`, `github.tsx`, `GithubRepoPicker.tsx` y los cambios en `main.tsx`, `Welcome.tsx`, `Sidebar.tsx`.
- [ ] **Step 4:** Run `pnpm test && pnpm lint && pnpm build` → PASS.
- [ ] **Step 5: Verificación en navegador sin GitHub real:** `pnpm dev` sin `.env.local` → ningún botón de GitHub, carpetas y demo igual. Con `.env.local` de prueba (`VITE_GITHUB_CLIENT_ID=prueba`, `VITE_GITHUB_AUTH_URL=http://127.0.0.1:9`) → aparece «Entrar con GitHub» y lleva a `github.com/login/oauth/authorize` con los cinco parámetros; abrir `http://127.0.0.1:5199/?code=x&state=y` → aviso de no coincidencia y URL limpia.
- [ ] **Step 6: Commit** `feat(github): entrar con GitHub, selector de repos y desconectar en la interfaz`

### Task 9: Textos de privacidad y guía de configuración

**Files:**
- Modify: `README.md` (sección «Privacidad y modo sin conexión» + nueva sección «Entrar con GitHub (opcional)»), `src/views/Welcome.tsx` (aviso de privacidad cuando `githubEnabled`)

- [ ] **Step 1:** README, privacidad: el login con GitHub es opcional; las lecturas van directo del navegador a `api.github.com`; el canje del token pasa por un Worker que no guarda nada; la sesión, las copias y el trabajo local se guardan en el navegador y «Desconectar GitHub» los borra todos; la única otra conexión sigue siendo draw.io.
- [ ] **Step 2:** README, «Entrar con GitHub (opcional)»: pasos para registrar la GitHub App con los valores de *Global Constraints* (permisos, callback URLs, solo esta cuenta, tokens que caducan, sin OAuth en la instalación, sin webhook), instalarla eligiendo repos, desplegar el Worker (`cd worker && pnpm install && pnpm exec wrangler login && pnpm exec wrangler secret put GITHUB_CLIENT_SECRET && pnpm exec wrangler deploy`, con `GITHUB_CLIENT_ID` en `wrangler.jsonc`), y poner `VITE_GITHUB_CLIENT_ID`/`VITE_GITHUB_AUTH_URL` en `.env.local` y en las variables del repositorio en GitHub. Nota: el login no funciona en la app instalada en iOS/iPadOS.
- [ ] **Step 3:** Welcome: con `githubEnabled`, añadir al aviso de privacidad una frase corta equivalente al paso 1.
- [ ] **Step 4:** Run `pnpm lint && pnpm build` → PASS.
- [ ] **Step 5: Commit** `docs: privacidad y configuración de Entrar con GitHub`

### Después del plan: prueba de punta a punta (con Rafael)

Requiere las cuentas de Rafael, así que no es una tarea de subagente:
1. Rafael registra e instala la App, despliega el Worker y crea `.env.local` (README, Tarea 9).
2. En `pnpm dev`: entrar, abrir el selector, ver repos con `docs/` marcados, abrir uno privado, recargar (sin descargas si no hubo commits), desconectar la red y reabrirlo (copia sin conexión), desconectar GitHub (confirma, borra, vuelve a inicio).
3. Rafael añade las variables al repositorio y despliega; repetir el login en `https://docs-viewer.rafaelrojas.dev/`.
