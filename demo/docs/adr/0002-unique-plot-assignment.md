# ADR-0002 — Asignación de parcelas con restricción única

| Campo | Valor |
|---|---|
| Identificador | ADR-0002 |
| Título | Asignación de parcelas con restricción única |
| Fecha | 2026-01-20 |
| Estado | PROPOSED |
| Decisiones de negocio relacionadas (DEC) | DEC-001 (APROBADA) · DEC-003 (APROBADA) |
| Bloquea | MVP |

## Contexto

Dos socios pueden intentar reservar la misma parcela a la vez (RISK-T-001).

## Problema

¿Cómo se garantiza BR-RES-001 bajo concurrencia?

## Alternativas

### A. Índice único parcial en la base de datos
- **Ventajas:** la garantía la da la base; simple.
- **Desventajas:** el error de duplicado se traduce a un mensaje de negocio.

### B. Bloqueo en la aplicación
- **Ventajas:** control explícito.
- **Desventajas:** frágil con varias instancias.

## Decisión

Opción A: índice único sobre (`plot_id`, `season_id`) para reservas activas.

## Consecuencias

- Positivas: cubre BR-RES-001 y BR-RES-002 sin coordinación extra.
- Negativas: la oferta de lista de espera (DEC-003) se crea en la misma transacción.
