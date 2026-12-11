# Doc Atlas

[English](README.md) · **Español (Chile)**

Visor interactivo de documentación de **Discovery & Architecture**. Abres una carpeta local y navegas
toda su documentación: decisiones, reglas de negocio, requerimientos, ADR, backlog y criterios de
aceptación, con trazabilidad entre IDs, diagramas Mermaid y un lienzo editable.

**Pruébalo:** https://docs-viewer.rafaelrojas.dev/ (incluye un proyecto de ejemplo ficticio).

## Pensado para el skill `discovery-architecture`

Doc Atlas lee el árbol de documentos que genera el skill
[**discovery-architecture**](https://github.com/RafaelRojasCov/discovery-architecture-skill)
(para Claude Code, Antigravity y Gemini CLI). El skill conduce la fase de Discovery & Architecture de un
proyecto y deja en `docs/` un registro de decisiones, PRD, requerimientos, reglas, glosario, riesgos,
ADR, modelo de dominio, contratos, seguridad, pruebas, roadmap y backlog, todo con IDs estables:

```text
F§ → DEC → BR / FR / NFR → ADR → BL → AC      (más RISK, ASM, LEG, TM… como laterales)
```

El flujo típico:

1. Ejecutas el skill en tu repositorio y responde las preguntas de decisión.
2. Abres la carpeta del repositorio (o su `docs/`) en Doc Atlas.
3. Recorres la documentación, sigues la traza de cualquier ID y, con **clic derecho → Copiar referencia**,
   le pides al agente cambios con la ruta y la línea exactas.

También abre cualquier otra carpeta de Markdown, aunque la trazabilidad brilla con esa estructura.

## Privacidad y modo sin conexión

Todo ocurre en tu navegador. Los archivos se leen localmente y **no se suben a ningún servidor**, y la
app solo escribe en la carpeta cuando tú pides guardar un diagrama editado (ver más abajo). Las
disposiciones del lienzo y los diagramas editados quedan, por lo demás, en el almacenamiento local del navegador. La única conexión externa es opcional: el editor de draw.io
(`embed.diagrams.net`) se carga solo si pulsas «Abrir en draw.io».

- **Entrar con GitHub es opcional** (ver más abajo). Si lo usas, los documentos se leen directo desde tu
  navegador a `api.github.com`. El canje y la renovación del token pasan por un Worker de Cloudflare que no
  guarda nada.
  La sesión, las copias descargadas y tu trabajo local quedan en el navegador, y **Desconectar GitHub**
  los borra todos. La única otra conexión externa sigue siendo draw.io.
- **El diálogo dice «subir», pero no se sube nada.** Al elegir una carpeta, Safari y Firefox usan su texto
  genérico de formularios («¿Subir N archivos?») y Chrome pregunta si el sitio puede «ver los archivos».
  En ambos casos la página solo obtiene permiso de lectura dentro del navegador. Doc Atlas lo explica
  antes de abrir el diálogo, y puedes comprobarlo en la pestaña *Network* de las herramientas de desarrollo.
- **Funciona offline.** Un service worker guarda la app completa en la primera visita; después abre sin
  internet. En Chrome y Edge también se puede **instalar** como app (icono de instalar en la barra de direcciones).
- **Sin depender de la web:** clona el repositorio y ejecuta `pnpm install && pnpm dev` para usarla en local.

## Entrar con GitHub (opcional)

Además de carpetas locales, Doc Atlas puede abrir tus repositorios de GitHub, incluso los privados.
Es opcional: sin configuración no aparece nada de GitHub. Necesitas una GitHub App propia y un Worker
diminuto que solo canjea y renueva tokens (no guarda nada). Los repositorios se leen directo desde el
navegador.

### Cómo se usa

- Solo aparecen los repos que tienen una carpeta `docs/`. Si existe `docs/product/DECISION_REGISTER.md`,
  llevan la insignia **Discovery**.
- Se lee solo la rama por defecto.
- **Recargar** descarga únicamente los archivos que cambiaron.
- La última copia queda disponible sin conexión.
- **Desconectar GitHub** borra la sesión, las copias descargadas y el trabajo local (lienzos, diagramas
  editados y progreso del recorrido) de los repos de GitHub.
- Quitar un repo con la X conserva su trabajo local.
- Para añadir más repos: https://github.com/settings/installations. Para revocar la App:
  https://github.com/settings/apps/authorizations.

Limitación: el login no funciona en la app instalada (PWA) en iOS/iPadOS. Ahí usa una pestaña del navegador.

### 1. Registrar la GitHub App

En GitHub: Settings → Developer settings → GitHub Apps → New GitHub App.

| Ajuste | Valor |
|---|---|
| Redirect URI | `https://docs-viewer.rafaelrojas.dev/` (si es un fork, tu propio dominio, con `/` final) |
| Redirect URI adicional (opcional) | `http://127.0.0.1:5199/`, para entrar desde `pnpm dev`. Se añade con «Add Redirect URI» |
| Setup URL | `https://docs-viewer.rafaelrojas.dev/`: al terminar de instalar, GitHub te devuelve a Doc Atlas |
| Expire user authorization tokens | Activado |
| Request user authorization (OAuth) during installation | Desactivado |
| Redirect on update | Activado: al cambiar los repos, GitHub vuelve a Doc Atlas y la ventana se cierra sola |
| Webhook | Desactivado |
| Permisos de repositorio | Contents: **Read and write**, Pull requests: **Read and write** y Metadata: Read-only (los permisos de escritura solo los usa «Crear pull request»; con solo lectura todo lo demás sigue funcionando) |
| Where can this GitHub App be installed? | Only on this account |

Crea un Client secret y guarda el Client ID y el nombre de la App en su dirección
(`github.com/apps/<nombre>`). Autorizar la App no le da acceso a ningún repo: hay que **instalarla**
y elegir los repos. Todo pasa en una ventana emergente, sin salir de Doc Atlas: si al entrar con GitHub
la App no está instalada, la misma ventana sigue a instalarla y al cerrarse se abre el selector de repos.
Si el navegador bloquea la ventana, se usa la misma pestaña.

### 2. Desplegar el Worker

La configuración está en `worker/wrangler.jsonc` (`name: "doc-atlas-auth"`):

| Variable | Qué poner |
|---|---|
| `GITHUB_CLIENT_ID` | El Client ID de la App (si es un fork, el tuyo) |
| `ALLOWED_ORIGINS` | `https://docs-viewer.rafaelrojas.dev,http://127.0.0.1:5199` |
| `ALLOWED_REDIRECT_URIS` | `https://docs-viewer.rafaelrojas.dev/,http://127.0.0.1:5199/` |

Si haces un fork, cambia los orígenes y las redirecciones por los de tu dominio. El secreto
`GITHUB_CLIENT_SECRET` no va en el archivo: se guarda con `wrangler secret put`.

```bash
cd worker && pnpm install
pnpm exec wrangler login
pnpm exec wrangler secret put GITHUB_CLIENT_SECRET
pnpm exec wrangler deploy
```

### 3. Configurar la app

`wrangler deploy` muestra la URL del Worker (`https://doc-atlas-auth.<subdominio>.workers.dev`).

| Variable | Valor |
|---|---|
| `VITE_GITHUB_CLIENT_ID` | El Client ID de la App |
| `VITE_GITHUB_AUTH_URL` | La URL del Worker, sin `/` final |
| `VITE_GITHUB_APP_SLUG` | Opcional: el nombre de la App en `github.com/apps/<nombre>`. Sin él, Doc Atlas no puede llevarte a instalarla |

- **En local:** ponlas en `.env.local` (hay un modelo en `.env.example`) y reinicia `pnpm dev`.
- **En producción:** añádelas como *variables* del repositorio (Settings → Secrets and variables →
  Actions → Variables). El workflow de Pages las pasa al build.

## Abrir una carpeta

- **Chrome, Edge y otros navegadores Chromium:** usa la File System Access API. La carpeta se recuerda
  entre visitas (el navegador vuelve a pedir permiso) y **Recargar** relee los archivos tras editarlos.
- **Firefox y Safari:** se elige la carpeta con el selector de archivos. Queda cargada hasta cerrar la
  pestaña; para ver cambios, ábrela otra vez.

Si la carpeta tiene un subdirectorio `docs/`, se lee ese; si no, la propia carpeta. Se ignoran las
carpetas ocultas y `node_modules`.

## Vistas

| Vista | Para qué |
|---|---|
| **Inicio** | Estado documentado, ruta de lectura recomendada con progreso, decisiones abiertas y conteo por tipo de ID. |
| **Hacer recorrido** | Toda la documentación de principio a fin como una serie: actos (del mapa al plan), un capítulo por documento y una escena por sección `##`. Avanza solo a ritmo de lectura o con ← →; espacio pausa, C lista los capítulos, Esc sale, y recuerda dónde quedaste. |
| **Lector** | Markdown con diagramas Mermaid (zoom y desplazamiento), IDs como chips con vista previa, términos del glosario con su definición, índice lateral y ruta guiada. |
| **Traza** (clic en cualquier ID) | Definición, cadena `F§ → DEC → BR/FR/NFR → ADR → BL → AC` con profundidad 1–3, laterales y «dónde se explica» con salto a la línea. |
| **Arquitectura** | Los diagramas del proyecto en orden de lectura (OVERVIEW → C4 → dominio → datos → API). |
| **Componentes** | Una página por módulo de `domain/`: IDs que lo gobiernan, diagramas y documentos que lo mencionan. |
| **Lienzo** | Grafo reorganizable (React Flow) del mapa de módulos, de cualquier diagrama `flowchart`/C4/ER o de la traza de un ID. **Exportar .drawio** y **Abrir en draw.io**. |
| **Catálogo** | Todas las entidades por tipo, con filtros por estado y por columnas (Fase, Bloquea, Prioridad…). |

Atajo: **⌘K** / **Ctrl+K** busca IDs, documentos y términos del glosario.

### Guardar diagramas editados

Edita un lienzo en draw.io (**Abrir en draw.io** y Guardar). La edición queda en el navegador y junto al
botón aparece una acción de un clic:

- **Carpeta local** (Chrome, Edge): **Guardar en la carpeta** pide permiso de escritura y escribe
  `docs/diagrams/<nombre>.drawio` (o `diagrams/` si la carpeta no tiene `docs/`).
- **Repo de GitHub**: **Crear pull request** sube `docs/diagrams/<nombre>.drawio` a una rama nueva
  (`doc-atlas/<nombre>-<fecha>`) y abre un pull request contra la rama por defecto. Requiere que la GitHub App
  tenga *Contents* y *Pull requests* en Read and write; si la registraste antes con solo lectura, cambia los
  permisos en sus ajustes y acepta el cambio en https://github.com/settings/installations.
- El proyecto de ejemplo y las carpetas abiertas en Firefox/Safari no se pueden escribir: usa **Exportar .drawio**.

Los diagramas editados se dibujan en el lienzo, con un interruptor **Ver el original**. Cuando el proyecto
tiene un archivo `diagrams/<nombre>.drawio` (por ejemplo, tras mergear el pull request), **Recargar** lo
recoge y el lienzo muestra esa versión; tu edición sin publicar en el navegador tiene prioridad. Los nodos que
vienen de los documentos conservan su enlace al ID o al documento; las cajas que agregues en draw.io son simples.

No se escribe nada si no pulsas el botón.

### Clic derecho → Copiar referencia

En todas las vistas, el clic derecho abre un menú que copia la ubicación exacta de lo que señalas, lista
para pegarla en una conversación con tu agente:

```text
Archivo: mi-proyecto/docs/product/BUSINESS_RULES.md:13
Sección: RES — Reservas
Elemento: fila de tabla (BR-RES-001)
Texto: «BR-RES-001 | Una parcela no puede tener dos reservas activas en la misma temporada | A | DEC-001»
```

Con texto seleccionado, la referencia cubre las líneas de la selección. También copia solo la ruta, la
ruta con la línea, un título, un ID, el texto de un nodo o el código Mermaid de un diagrama.

## Cómo indexa

`src/core/indexer.ts` es puro (sin E/S) y recibe `{ path, text }[]`:

- **Prefijos** desde la tabla «Prefijos de ID» del `README.md` del proyecto, con valores por defecto.
- **Definición**: la fila de tabla cuyo primer ID está en la fuente de verdad de su tipo; `# ADR-NNNN — …`
  en `adr/`; las secciones numeradas de `PROJECT_FOUNDATION.md` como `F§n`.
- **Menciones** con rangos (`DEC-067…DEC-076`, `BR-RES-001…005`, `F§1–F§4`) y listas que arrastran el prefijo.
- **Estado**: columna Estado/Status, un estado en negrita o el encabezado de la sección; `~~ID~~` = superseded.
- **Mermaid**: los errores de sintaxis comunes se corrigen al dibujar y se marcan para arreglarlos en el documento.

## Desarrollo

```bash
pnpm install
pnpm dev       # http://127.0.0.1:5199
pnpm build     # build estático en dist/
```

Stack: React 19, TypeScript, Vite, Tailwind CSS, Motion, Lucide, Mermaid, React Flow y dagre.
Cada push a `main` publica el sitio en GitHub Pages con `.github/workflows/pages.yml`, servido en el
dominio propio `docs-viewer.rafaelrojas.dev` (configurado en Settings → Pages, con un CNAME en el DNS).

El proyecto de ejemplo es completamente ficticio y bilingüe: [`demo/docs/`](demo/docs/README.md) en español y
[`demo/docs-en/`](demo/docs-en/README.md) en inglés. La app carga el que corresponde al idioma de la interfaz.

### Traducciones

La interfaz está en **español e inglés**: sigue el idioma del navegador y se cambia con el selector del
pie de la barra lateral (la elección queda guardada en el navegador).

Los textos viven en `src/i18n/messages/<área>.ts`, un archivo por área con un catálogo `en` y otro `es`.
Usa `useT()` en los componentes y `tr()` en el resto; no guardes un texto traducido en una constante de
módulo. Un test (`pnpm test`) falla si falta una clave en un idioma o si difieren sus `{marcadores}`.
Para añadir un idioma, agrégalo a `Lang`/`LANGS` en `src/i18n/index.ts` y un catálogo a cada archivo de mensajes.

## Licencia

[MIT](LICENSE)
