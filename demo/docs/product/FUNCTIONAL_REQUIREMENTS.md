# Requerimientos funcionales

> Fuente de verdad de: comportamiento observable del sistema (FR) con fase y superficie.
> Estado: PROPUESTA (Discovery, 2026-01-20).
> Referencias: F§3 · [BUSINESS_RULES](BUSINESS_RULES.md)

Fase: `MVP` · `POST`. Superficie: `web` (móvil y escritorio) · `jobs`.

## RES — Reservas

| ID | Requerimiento | Fase | Superficie | Reglas |
|---|---|---|---|---|
| FR-RES-001 | El socio reserva una parcela libre para la temporada en curso | MVP | web | BR-RES-001 · BR-RES-002 |
| FR-RES-002 | El socio se inscribe en la lista de espera y ve su posición | MVP | web | BR-RES-003 |
| FR-RES-003 | El sistema ofrece la parcela liberada y vence la oferta a las 72 h | MVP | jobs | BR-RES-003 · BR-RES-004 |
| FR-RES-004 | El titular renueva su parcela para la temporada siguiente | MVP | web | BR-RES-005 |

## PLOT — Parcelas

| ID | Requerimiento | Fase | Superficie | Reglas |
|---|---|---|---|---|
| FR-PLOT-001 | El socio registra una visita a su parcela | MVP | web | BR-PLOT-003 |
| FR-PLOT-002 | El sistema marca parcelas abandonadas cada noche | MVP | jobs | BR-PLOT-001 |
| FR-PLOT-003 | El coordinador revisa y libera parcelas abandonadas | MVP | web | BR-PLOT-002 |
| FR-PLOT-004 | El coordinador ve un mapa del huerto con el estado de cada parcela | POST | web | — |
