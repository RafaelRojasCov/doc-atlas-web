# Business rules

> Source of truth for: verifiable business rules (BR).
> Status: PROPOSED (Discovery, 2026-01-20).
> References: DEC-001…DEC-006 · [GLOSSARY](GLOSSARY.md)

Statuses: `A` approved · `P` proposed.

## RES — Reservations

| ID | Rule | Status | Source |
|---|---|---|---|
| BR-RES-001 | A plot cannot have two active reservations in the same season | A | DEC-001 |
| BR-RES-002 | A member can have at most one active reservation per season | A | DEC-001 |
| BR-RES-003 | A released plot is offered to the first member on the waitlist, who has 72 h to accept | A | DEC-003 |
| BR-RES-004 | If the offer expires without a response, it moves to the next member on the list | A | DEC-003 |
| BR-RES-005 | A holder who renews before the end of the season keeps their plot | A | DEC-005 |

## PLOT — Plots

| ID | Rule | Status | Source |
|---|---|---|---|
| BR-PLOT-001 | A plot with no visits logged in 30 days is marked as abandoned | A | DEC-004 |
| BR-PLOT-002 | Only the coordinator can release an abandoned plot | A | DEC-004 |
| BR-PLOT-003 | A visit is logged with one tap from the plot's page | P | DEC-006 |
