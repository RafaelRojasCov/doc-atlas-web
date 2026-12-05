# Backlog

> Fuente de verdad de: ítems de backlog (BL) por fase.
> Estado: PROPUESTA (Discovery, 2026-01-20).
> Referencias: [FUNCTIONAL_REQUIREMENTS](../product/FUNCTIONAL_REQUIREMENTS.md) · [RISKS](../product/RISKS.md)

Tipo: Épica, Historia, Técnica, Spike. Prioridad MoSCoW.

## MVP

| ID | Ítem | Tipo | Fase | Prio | FR/NFR/BR | ADR | Riesgo | DEC abierta |
|---|---|---|---|---|---|---|---|---|
| BL-001 | Esqueleto del monolito modular y despliegue | Técnica | MVP | M | NFR-OPS-001 | ADR-0001 | RISK-C-001 | — |
| BL-002 | Reservar parcela con restricción única | Historia | MVP | M | FR-RES-001 · BR-RES-001 · BR-RES-002 | ADR-0002 | RISK-T-001 | — |
| BL-003 | Lista de espera y ofertas con vencimiento | Historia | MVP | M | FR-RES-002 · FR-RES-003 · BR-RES-003 | ADR-0002 | — | — |
| BL-004 | Renovación de temporada | Historia | MVP | S | FR-RES-004 · BR-RES-005 | — | — | — |
| BL-005 | Registro de visitas y marca de abandono | Historia | MVP | M | FR-PLOT-001 · FR-PLOT-002 · FR-PLOT-003 | — | RISK-P-001 | DEC-006 |
| BL-006 | Recordatorio semanal de visita | Historia | MVP | C | BR-PLOT-003 | — | RISK-P-001 | DEC-006 |

## POST

| ID | Ítem | Tipo | Fase | Prio | FR/NFR/BR | ADR | Riesgo | DEC abierta |
|---|---|---|---|---|---|---|---|---|
| BL-007 | Mapa del huerto para el coordinador | Épica | POST | C | FR-PLOT-004 | — | — | — |

## Cobertura de riesgos

| Riesgo | BL |
|---|---|
| RISK-P-001 | BL-005 · BL-006 |
| RISK-T-001 | BL-002 |
| RISK-C-001 | BL-001 |
