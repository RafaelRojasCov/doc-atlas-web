# Functional requirements

> Source of truth for: observable system behaviour (FR) with phase and surface.
> Status: PROPOSED (Discovery, 2026-01-20).
> References: F§3 · [BUSINESS_RULES](BUSINESS_RULES.md)

Phase: `MVP` · `POST`. Surface: `web` (mobile and desktop) · `jobs`.

## RES — Reservations

| ID | Requirement | Phase | Surface | Rules |
|---|---|---|---|---|
| FR-RES-001 | The member reserves a free plot for the current season | MVP | web | BR-RES-001 · BR-RES-002 |
| FR-RES-002 | The member joins the waitlist and sees their position | MVP | web | BR-RES-003 |
| FR-RES-003 | The system offers the released plot and expires the offer after 72 h | MVP | jobs | BR-RES-003 · BR-RES-004 |
| FR-RES-004 | The holder renews their plot for the following season | MVP | web | BR-RES-005 |

## PLOT — Plots

| ID | Requirement | Phase | Surface | Rules |
|---|---|---|---|---|
| FR-PLOT-001 | The member logs a visit to their plot | MVP | web | BR-PLOT-003 |
| FR-PLOT-002 | The system marks abandoned plots every night | MVP | jobs | BR-PLOT-001 |
| FR-PLOT-003 | The coordinator reviews and releases abandoned plots | MVP | web | BR-PLOT-002 |
| FR-PLOT-004 | The coordinator sees a map of the garden with the status of each plot | POST | web | — |
