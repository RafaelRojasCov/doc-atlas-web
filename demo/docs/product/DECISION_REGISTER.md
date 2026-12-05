# Registro de decisiones

> Fuente de verdad de: decisiones de producto (DEC) e hipótesis de trabajo (ASM) con su estado.
> Estado: PROPUESTA (Discovery, 2026-01-20; PO-2026-01-20 aprobó DEC-003…DEC-005).
> Referencias: F§1–F§4 · [ADR](../adr/README.md)

## Estados

| Estado | Significado |
|---|---|
| APROBADA | Confirmada por el PO |
| PROPUESTA | Recomendación pendiente de aprobación |
| DIFERIDA | Se decidirá en una fase posterior |

**Bloquea**: `ARQ` · `MVP` · `—`.

## 1. Decisiones aprobadas

### 1.1 Confirmadas en la especificación fundacional

| ID | Decisión | Fuente | ADR |
|---|---|---|---|
| DEC-001 | Una parcela tiene como máximo un socio titular por temporada | F§1 | — |
| DEC-002 | La app es web y se usa principalmente desde el móvil | F§4 | ADR-0001 |

### 1.2 Aprobadas en PO-2026-01-20

| ID | Decisión | Detalle | ADR |
|---|---|---|---|
| DEC-003 | **Lista de espera por orden de inscripción** | Al liberarse una parcela se ofrece al primero de la lista; tiene 72 h para aceptar. | ADR-0002 |
| DEC-004 | **Una parcela sin actividad 30 días se marca como abandonada** | El coordinador confirma antes de liberarla. Precisado por DEC-006. | — |
| DEC-005 | **Temporadas de seis meses** | Otoño-invierno y primavera-verano; la renovación tiene prioridad sobre la lista. | — |

## 2. Decisiones propuestas y pendientes

| ID | Decisión | Estado | Recomendación | Bloquea | ADR |
|---|---|---|---|---|---|
| DEC-006 | ¿Cómo se mide la «actividad» de una parcela? | PROPUESTA | Registro de visita con un toque en la app; descartado: sensores (costo) y fotos (privacidad). | MVP | — |
| DEC-007 | ¿Se cobra una cuota por temporada? | DIFERIDA | Fuera del MVP: el huerto no cobra hoy. Revisar si aparece un costo de agua por parcela. | — | — |

## 3. Hipótesis de trabajo (ASM)

| ID | Hipótesis | Cómo se valida | Si es falsa |
|---|---|---|---|
| ASM-001 | Menos de 200 socios y 60 parcelas por huerto | Censo del huerto piloto | Revisar NFR-PRF-001 |
| ASM-002 | Los socios aceptan registrar sus visitas | Piloto de 4 semanas | Volver a DEC-006 |
