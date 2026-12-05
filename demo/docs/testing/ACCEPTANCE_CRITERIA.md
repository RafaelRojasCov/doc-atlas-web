# Criterios de aceptación

> Fuente de verdad de: criterios de aceptación (AC) en formato Dado / Cuando / Entonces.
> Estado: PROPUESTA (Discovery, 2026-01-20).
> Referencias: [FUNCTIONAL_REQUIREMENTS](../product/FUNCTIONAL_REQUIREMENTS.md) · [BACKLOG](../roadmap/BACKLOG.md)

| ID | Criterio (Dado / Cuando / Entonces) | Trazabilidad | Suite |
|---|---|---|---|
| AC-RES-001 | **Dado** una parcela libre, **cuando** un socio sin reserva la reserva, **entonces** queda activa a su nombre | FR-RES-001 · BR-RES-001 · BL-002 | e2e |
| AC-RES-002 | **Dado** dos socios reservando la misma parcela a la vez, **cuando** ambos confirman, **entonces** solo uno obtiene la reserva | FR-RES-001 · BR-RES-001 · ADR-0002 · BL-002 | integración |
| AC-RES-003 | **Dado** una oferta sin respuesta, **cuando** pasan 72 h, **entonces** se ofrece al siguiente de la lista | FR-RES-003 · BR-RES-004 · BL-003 | integración |
| AC-RES-004 | **Dado** un titular, **cuando** renueva antes del cierre, **entonces** conserva su parcela | FR-RES-004 · BR-RES-005 · BL-004 | e2e |
| AC-PLOT-001 | **Dado** una parcela sin visitas en 30 días, **cuando** corre la tarea nocturna, **entonces** queda marcada como abandonada | FR-PLOT-002 · BR-PLOT-001 · BL-005 | integración |
| AC-PLOT-002 | **Dado** una parcela abandonada, **cuando** un socio intenta liberarla, **entonces** el sistema lo rechaza | FR-PLOT-003 · BR-PLOT-002 · BL-005 | e2e |
