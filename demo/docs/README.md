# Huertia — Documentación de Discovery & Architecture

> Fuente de verdad de: índice maestro, configuración del proceso, prefijos de ID y mapa de fuentes de verdad.
> Estado: PROPUESTA (Discovery, 2026-01-20; sesión PO-2026-01-20: reservas y lista de espera aprobadas).
> Referencias: F§1–F§4 · DEC-001…DEC-006 · [PROJECT_FOUNDATION](product/PROJECT_FOUNDATION.md)

**Proyecto de ejemplo ficticio** incluido en Doc Atlas para probar la app. Huertia es una
aplicación web para que los vecinos de un huerto comunitario reserven parcelas por temporada.

*Versión en inglés: [demo/docs-en](https://github.com/RafaelRojasCov/doc-atlas-web/tree/main/demo/docs-en).*

## 1. Configuración del proceso

| Parámetro | Valor |
|---|---|
| Idioma de los documentos | Español |
| Aprobador | Product Owner (PO) |
| Prefijo de sesión | `PO-AAAA-MM-DD` |
| Códigos «Bloquea» | `ARQ` · `MVP` · `—` |

## 2. ¿Dónde está cada cosa?

| Pregunta | Fuente |
|---|---|
| ¿Qué se decidió y en qué estado está? | [DECISION_REGISTER](product/DECISION_REGISTER.md) |
| ¿Qué regla aplica? | [BUSINESS_RULES](product/BUSINESS_RULES.md) |
| ¿Qué debe hacer el sistema? | [FUNCTIONAL_REQUIREMENTS](product/FUNCTIONAL_REQUIREMENTS.md) |
| ¿Qué calidad se exige? | [NON_FUNCTIONAL_REQUIREMENTS](product/NON_FUNCTIONAL_REQUIREMENTS.md) |
| ¿Cómo se llama esto? | [GLOSSARY](product/GLOSSARY.md) |
| ¿Qué puede salir mal? | [RISKS](product/RISKS.md) |
| ¿Cómo está construido? | [OVERVIEW](architecture/OVERVIEW.md) |
| Módulos y reglas de reserva | [domain/README](domain/README.md) · [RESERVATIONS](domain/RESERVATIONS.md) |
| ¿Por qué esta tecnología? | [adr/](adr/README.md) |
| ¿Qué se acepta como terminado? | [ACCEPTANCE_CRITERIA](testing/ACCEPTANCE_CRITERIA.md) |
| ¿Qué viene después? | [BACKLOG](roadmap/BACKLOG.md) |

## 3. Prefijos de ID

| Prefijo | Tipo | Fuente de verdad |
|---|---|---|
| `F§n` | Sección de la especificación | `product/PROJECT_FOUNDATION.md` |
| `DEC-NNN` | Decisión | `product/DECISION_REGISTER.md` |
| `ASM-NNN` | Hipótesis | `product/DECISION_REGISTER.md` |
| `FR-<ÁREA>-NNN` | Requerimiento funcional | `product/FUNCTIONAL_REQUIREMENTS.md` |
| `NFR-<CAT>-NNN` | Requerimiento no funcional | `product/NON_FUNCTIONAL_REQUIREMENTS.md` |
| `BR-<ÁREA>-NNN` | Regla de negocio | `product/BUSINESS_RULES.md` |
| `RISK-<C\|T\|P>-NNN` | Riesgo | `product/RISKS.md` |
| `ADR-NNNN` | Decisión de arquitectura | `adr/` |
| `AC-<ÁREA>-NNN` | Criterio de aceptación | `testing/ACCEPTANCE_CRITERIA.md` |
| `BL-NNN` | Ítem de backlog | `roadmap/BACKLOG.md` |

Áreas: `RES` reservas · `PLOT` parcelas · `MEM` socios.
