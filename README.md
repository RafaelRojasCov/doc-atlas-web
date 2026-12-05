# Doc Atlas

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
app nunca escribe en la carpeta. Las disposiciones del lienzo y los diagramas editados se guardan en el
almacenamiento local del navegador. La única conexión externa es opcional: el editor de draw.io
(`embed.diagrams.net`) se carga solo si pulsas «Abrir en draw.io».

- **El diálogo dice «subir», pero no se sube nada.** Al elegir una carpeta, Safari y Firefox usan su texto
  genérico de formularios («¿Subir N archivos?») y Chrome pregunta si el sitio puede «ver los archivos».
  En ambos casos la página solo obtiene permiso de lectura dentro del navegador. Doc Atlas lo explica
  antes de abrir el diálogo, y puedes comprobarlo en la pestaña *Network* de las herramientas de desarrollo.
- **Funciona offline.** Un service worker guarda la app completa en la primera visita; después abre sin
  internet. En Chrome y Edge también se puede **instalar** como app (icono de instalar en la barra de direcciones).
- **Sin depender de la web:** clona el repositorio y ejecuta `pnpm install && pnpm dev` para usarla en local.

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

El proyecto de ejemplo vive en [`demo/docs/`](demo/docs/README.md) y es completamente ficticio.

## Licencia

[MIT](LICENSE)
