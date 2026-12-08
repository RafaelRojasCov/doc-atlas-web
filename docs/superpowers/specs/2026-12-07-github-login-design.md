# Diseño — Entrar con GitHub y abrir repos como proyectos

Fecha: 2026-12-07 · Estado: borrador para aprobación (revisado por un lector independiente)

## Intención

Doc Atlas hoy abre carpetas locales. Rafael quiere, **para su uso personal**, iniciar sesión con su cuenta de
GitHub y ver la documentación de sus repositorios (públicos y privados) sin clonarlos ni elegir carpetas: entra,
ve la lista de sus repos que tienen documentación, abre uno y navega igual que con una carpeta.

No es una función para compartir documentación con otras personas.

## Objetivos

1. Botón **«Entrar con GitHub»** que hace un login OAuth real (GitHub App), sin pegar tokens a mano.
2. La sesión se recuerda en el navegador y se renueva sola; solo hay que volver a entrar tras ~6 meses sin usar
   la app, si se desconecta o si se revoca la App en GitHub.
3. Un selector **«Abrir repo de GitHub…»** que lista los repos accesibles que tienen `docs/`, marcando los
   generados por el skill discovery-architecture, con búsqueda.
4. Abrir un repo lo convierte en un proyecto más de Doc Atlas: todas las vistas, la traza, el recorrido y
   «Copiar referencia» funcionan sin cambios.
5. **Recargar** descarga solo los archivos que cambiaron; la última copia descargada se puede ver sin conexión.
6. Funciona en la web publicada (`https://docs-viewer.rafaelrojas.dev/`) y en local con `pnpm dev`
   (`http://127.0.0.1:5199/`).

## No objetivos (v1)

- Compartir enlaces a repos con otras personas o abrir repos sin iniciar sesión.
- Elegir rama, tag o commit: siempre la rama por defecto del repo.
- Repos de organizaciones (la App solo se instala en la cuenta personal; ver «Restricciones»).
- GitLab, Bitbucket u otros hosts de git.
- Escribir en los repos (la app sigue siendo de solo lectura).
- Enlaces permanentes a GitHub en «Copiar referencia» (buena idea para después).
- Desplegar el Worker desde CI: se despliega a mano con `wrangler deploy`.
- Login desde la app instalada en iOS/iPadOS (su vuelta de GitHub cae en otra vista con otro almacenamiento).
  v1 funciona en pestañas de cualquier navegador y en la app instalada de Chrome/Edge de escritorio, con el flujo
  de redirección. *(Decisión de Rafael.)*

## Anti-objetivos (sería un fracaso aunque funcione)

- Que el secreto de la App llegue al navegador o al repositorio.
- Que el Worker guarde, registre (`console.log`) o reenvíe tokens o contenido de los repos.
- Que la app quede rota o con botones muertos en una build sin configuración de GitHub (forks, `pnpm dev`
  sin variables): la opción de GitHub simplemente no aparece.
- Que el flujo de carpetas locales y el demo cambien de comportamiento.
- Pedir más permisos de los necesarios (nada de escritura, nada de scope `repo` de OAuth App).

## Restricciones

- La app es estática (GitHub Pages, DNS en Namecheap). No hay servidor propio salvo el Worker de este diseño.
- GitHub exige el *client secret* para canjear el código OAuth y su endpoint de token no admite CORS, aunque
  admita PKCE. Por eso hace falta el Worker como intermediario mínimo.
- La API REST de GitHub (`api.github.com`) sí admite CORS con `Authorization`: todas las lecturas de repos van
  directo del navegador a GitHub, no pasan por el Worker.
- Tokens de usuario de GitHub App: el de acceso (`ghu_…`) dura 8 h; el de renovación (`ghr_…`) ~6 meses y es
  **de un solo uso**: cada renovación devuelve uno nuevo (otros ~6 meses) e invalida el anterior.
  Límite de la API: 5.000 peticiones/hora por usuario.
- El endpoint de token de GitHub informa los errores con HTTP 200 y un campo `error` en el JSON.
- Un token de usuario de una GitHub App solo ve los repos donde la App está instalada **y** a los que el usuario
  tiene acceso.
- Las rutas de la app usan el nombre del proyecto en el hash (`#/<proyecto>/<vista>/…`), y el nombre es la clave
  de `localStorage` (recorrido visitado, lienzos). Los nombres deben ser estables.
- La base de IndexedDB `doc-atlas` existe en versión 1 con el almacén `folders`; cualquier cambio debe migrar
  sin perder las carpetas recordadas.

## Enfoques considerados

1. **Token personal *fine-grained* pegado una vez.** Sin servidor, funciona igual en web y local. Contra: crearlo
   a mano y renovarlo cuando caduca; no es un «login». *Descartado por preferencia de Rafael.*
2. **GitHub App + Cloudflare Worker para el canje del token (elegido).** Login de verdad con un botón, permisos
   mínimos elegidos al instalar la App, tokens que se renuevan solos. Contra: registrar la App, desplegar y
   mantener un Worker pequeño; el canje del token pasa por ese Worker (de Rafael, sin almacenamiento).
3. **OAuth App clásica.** Descartada: su scope `repo` da lectura **y escritura** sobre todos los repos privados.
4. **Device flow.** Descartado: tampoco admite CORS, necesita el mismo intermediario y la experiencia (copiar un
   código) es peor.

Rafael eligió el enfoque 2 con el Worker en Cloudflare (`*.workers.dev`, sin tocar DNS).

## Diseño

### Piezas

```text
navegador (Doc Atlas) ──authorize──▶ github.com/login/oauth/authorize
        ▲                                   │ redirige con ?code&state
        │◀──────────────────────────────────┘
        │──POST /token, /refresh──▶ Worker (Cloudflare) ──▶ github.com/login/oauth/access_token
        │                              (guarda el client secret, nada más)
        │──lecturas con Bearer ghu_…──▶ api.github.com  (directo, CORS)
```

### 1. GitHub App (la registra Rafael)

- Nombre: «Doc Atlas (Rafael)» o similar. Sin webhook.
- Permisos de repositorio: **Contents: read**, **Metadata: read**. Ninguno más.
- «Where can this GitHub App be installed?»: **Only on this account**.
- Callback URLs: `https://docs-viewer.rafaelrojas.dev/` y `http://127.0.0.1:5199/`.
- «Expire user authorization tokens»: activado (tokens de 8 h con renovación).
- «Request user authorization (OAuth) during installation»: **desactivado**, y «Redirect on update» también.
  Esa vuelta trae `?code&installation_id&setup_action=…` sin el `state` ni el PKCE de la app, así que no se puede
  canjear de forma segura. Flujo: primero se instala la App en GitHub, luego se pulsa «Entrar con GitHub».
  *(Llamada del diseñador.)*
- Se instala en la cuenta personal eligiendo repos (o todos). Cambiar esa selección después se hace en GitHub.

El builder entrega una lista de pasos con los valores exactos para copiar y pegar.

### 2. Worker (`worker/` en este repo)

- Cloudflare Worker en TypeScript con `wrangler`, carpeta propia con su `package.json`/`wrangler.jsonc`, fuera de
  la build de Vite.
- Endpoints, ambos `POST` con JSON:
  - `/token` `{ code, code_verifier, redirect_uri }` → llama a `POST https://github.com/login/oauth/access_token`
    con `client_id`, `client_secret`, `code`, `redirect_uri`, `code_verifier` y `Accept: application/json`.
  - `/refresh` `{ refresh_token }` → mismo endpoint con `grant_type=refresh_token`.
  - Devuelven tal cual `access_token`, `expires_in`, `refresh_token`, `refresh_token_expires_in`. Si la respuesta
    de GitHub (que llega con 200) trae `error`, el Worker devuelve `error` / `error_description` con status 400.
- Configuración: `GITHUB_CLIENT_ID` y `ALLOWED_ORIGINS` como variables; `GITHUB_CLIENT_SECRET` como secreto
  (`wrangler secret put`). `redirect_uri` debe ser una de las dos URLs permitidas.
- CORS: solo responde a orígenes en `ALLOWED_ORIGINS` (`https://docs-viewer.rafaelrojas.dev`,
  `http://127.0.0.1:5199`); maneja `OPTIONS`. Cualquier otra ruta o método → 404/405.
- Sin almacenamiento, sin logs del cuerpo de peticiones ni respuestas.

### 3. Configuración de la app

- Variables de Vite: `VITE_GITHUB_CLIENT_ID` y `VITE_GITHUB_AUTH_URL` (URL del Worker). El client ID no es secreto.
- Local: `.env.local` (ignorado por git) + un `.env.example` documentado.
- Producción: variables del repositorio en GitHub Actions (`vars.*`) pasadas al paso `pnpm build` del workflow
  de Pages.
- Si falta cualquiera de las dos, todo lo de GitHub se oculta.

### 4. Login y sesión (`src/source/github/auth.ts` o similar)

- **Entrar:** genera `state` y `code_verifier` (PKCE S256), los guarda en `sessionStorage` junto con el hash
  actual, y navega a `https://github.com/login/oauth/authorize?client_id&redirect_uri&state&code_challenge&code_challenge_method=S256`.
  `redirect_uri` = `location.origin + location.pathname` de la app.
- **Vuelta:** al arrancar, si `location.search` trae `code` y `state`: comprueba `state`, llama a `/token`,
  guarda la sesión, limpia la URL con `history.replaceState` y restaura el hash guardado. Si `state` no coincide
  o GitHub devuelve `error`, muestra un aviso y no guarda nada. Si la URL trae `setup_action` (vuelta de una
  instalación) o un `code` sin `state` guardado, **no** se canjea: se limpia la URL y se ofrece «Entrar con GitHub».
- **Sesión guardada** en IndexedDB: `access_token`, `refresh_token`, sus caducidades absolutas y el usuario
  (`login`, avatar) de `GET /user`.
- **Renovación:** antes de cada llamada a la API, si el token caduca en menos de 5 min se renueva con `/refresh`
  y se guardan **los dos** tokens nuevos. Como el token de renovación es de un solo uso, la renovación se serializa
  **entre pestañas** (`navigator.locks`): dentro del candado se vuelve a leer la sesión guardada y, si otra pestaña
  ya renovó, se usa esa sin llamar al Worker. Si la API responde 401, se intenta renovar una vez y se repite.
- **Sesión caducada** (renovación rechazada): antes de borrar, se vuelve a leer la sesión dentro del candado; si el
  token de renovación guardado cambió, otra pestaña renovó y no se borra nada. Si no, se borra la sesión y se
  avisa «La sesión de GitHub caducó» con el botón para entrar de nuevo. Las copias descargadas siguen abriéndose.
- **Desconectar:** borra **todo lo relacionado con GitHub** para que no queden restos de repos privados: la sesión,
  la lista de repos y su detección, las instantáneas y blobs, y el trabajo local de cada proyecto `github` en
  `localStorage` (lienzos y `.drawio` editados de `src/source/workspace.ts` — `doc-atlas:ws:<nombre>:…` —, páginas
  visitadas `doc-atlas:visited:<nombre>`, posición del recorrido y, si apunta a un repo, `doc-atlas:last`).
  Pide confirmación diciendo que ese trabajo se perderá. No revoca la App en GitHub; el aviso enlaza a la página
  de GitHub donde se revoca. *(Decisión de Rafael.)*

### 5. Lista de repos

- Repos accesibles: `GET /user/installations` y, por cada instalación,
  `GET /user/installations/{id}/repositories` (paginado). Se guarda `full_name`, `private`, `default_branch`,
  `pushed_at`, descripción.
- **Detección de documentación:** un repo «tiene docs» si existe `docs/` en la rama por defecto; se marca como
  **Discovery** si además existe `docs/product/DECISION_REGISTER.md`. Se comprueba en segundo plano con
  concurrencia limitada y se guarda por repo junto con `pushed_at`; solo se vuelve a comprobar si `pushed_at`
  cambió.
- El selector «Abrir repo de GitHub…» (diálogo con búsqueda) muestra solo los repos con docs, Discovery primero,
  luego por `pushed_at`. Mientras la detección avanza muestra un indicador; si un repo no tiene `docs/` no
  aparece. *(Llamada del diseñador: los repos con la documentación en la raíz quedan fuera en v1.)*
- Un enlace «¿Falta un repo?» lleva a la configuración de la instalación en GitHub para darle acceso.

### 6. Repo como proyecto

- Nuevo `ProjectRef.kind: 'github'`. `name` = `owner/repo` (no puede chocar con carpetas locales porque estas
  no contienen `/`; el enrutado ya codifica el nombre). `path` = «GitHub · `<rama>`» (+ «privado» si aplica).
  `root` = `repo/docs`, para «Copiar referencia».
- Abrir un repo desde el selector lo añade a los **repos recordados** (IndexedDB), que aparecen en el selector
  de proyectos de la barra lateral como las carpetas; la X lo quita de la lista y borra su copia descargada, pero
  **conserva** su trabajo local en `localStorage`, igual que hoy con las carpetas. *(Decisión de Rafael.)*
- `loadDocs` para `github`:
  1. Obtiene el commit de la rama por defecto y su árbol recursivo (`git/trees/{sha}?recursive=1`).
  2. Filtra los `.md` bajo `docs/`, con las mismas reglas de exclusión que las carpetas (ocultos,
     `node_modules`), y quita el prefijo `docs/` de la ruta.
  3. Descarga cada blob que no esté en caché (`git/blobs/{sha}` con `Accept: application/vnd.github.raw+json`),
     con concurrencia limitada, y lo guarda por `sha`.
  4. Guarda la **instantánea** del repo (sha del commit, lista ruta→sha, fecha) y devuelve los `DocFile[]`.
- Si el commit no cambió desde la última instantánea, no descarga nada. Si el árbol viene truncado, se muestra
  un aviso y se usa lo recibido.
- **Sin conexión o sin sesión:** si la red falla o no hay sesión válida y existe una instantánea, se abre esa
  copia con un aviso discreto «Copia sin conexión del `<fecha>`». Sin instantánea → error claro con el botón de
  entrar.
- Los blobs que ya no referencia ninguna instantánea se pueden purgar al guardar una nueva.

### 7. Interfaz

- **Pantalla de inicio:** botón «Entrar con GitHub» junto a «Abrir carpeta»; con sesión, muestra avatar/usuario,
  «Abrir repo de GitHub…» y los repos recordados junto a las carpetas recordadas.
- **Selector de proyectos (barra lateral):** los repos recordados aparecen en la lista con su `path`; nueva
  entrada «Abrir repo de GitHub…» bajo «Abrir carpeta de proyecto…»; con sesión, «Desconectar GitHub».
- Mismo lenguaje visual que el resto (Tailwind, componentes existentes); textos en español.

### 8. Almacenamiento

IndexedDB `doc-atlas` sube a versión 2 manteniendo `folders` y añade almacenes para: sesión de GitHub, repos
recordados (+ resultado de detección), instantáneas y blobs. La forma exacta de los almacenes la decide el
builder.

### 9. Textos de privacidad

Actualizar el README (sección «Privacidad y modo sin conexión») y el aviso de la pantalla de inicio: el login con
GitHub es opcional; las lecturas van directo de tu navegador a GitHub; el canje del token pasa por un Worker que
no guarda nada; la sesión, las copias y el trabajo local se guardan en tu navegador y «Desconectar» los borra
todos. Documentar en el
README cómo registrar la App y desplegar el Worker para quien haga un fork.

## Lo que queda al builder

- Estructura de archivos dentro de `src/source/` y de `worker/`, nombres y forma de los almacenes de IndexedDB.
- Valores de concurrencia, paginación, purga de blobs.
- Cómo se ven exactamente el diálogo del selector y los avisos, dentro del estilo actual.
- Estrategia de pruebas: el proyecto no tiene framework de tests; decidir si añadir Vitest para la lógica pura
  (PKCE, filtrado del árbol, caché por sha, renovación) además de `pnpm lint`, `pnpm build` y una prueba manual
  del login de punta a punta.

## Lo que hace Rafael (cuentas suyas)

1. Registrar la GitHub App con los valores de la sección 1 e instalarla en su cuenta.
2. Crear la cuenta de Cloudflare, `wrangler login`, `wrangler secret put GITHUB_CLIENT_SECRET`, `wrangler deploy`.
3. Añadir `VITE_GITHUB_CLIENT_ID` y `VITE_GITHUB_AUTH_URL` como variables del repositorio en GitHub y en
   `.env.local`.
