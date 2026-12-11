# Backlog

> Source of truth for: backlog items (BL) by phase.
> Status: PROPOSED (Discovery, 2026-01-20).
> References: [FUNCTIONAL_REQUIREMENTS](../product/FUNCTIONAL_REQUIREMENTS.md) · [RISKS](../product/RISKS.md)

Type: Epic, Story, Technical, Spike. Priority MoSCoW.

## MVP

| ID | Item | Type | Phase | Prio | FR/NFR/BR | ADR | Risk | Open DEC |
|---|---|---|---|---|---|---|---|---|
| BL-001 | Modular monolith skeleton and deployment | Technical | MVP | M | NFR-OPS-001 | ADR-0001 | RISK-C-001 | — |
| BL-002 | Reserve a plot with a unique constraint | Story | MVP | M | FR-RES-001 · BR-RES-001 · BR-RES-002 | ADR-0002 | RISK-T-001 | — |
| BL-003 | Waitlist and offers with expiry | Story | MVP | M | FR-RES-002 · FR-RES-003 · BR-RES-003 | ADR-0002 | — | — |
| BL-004 | Season renewal | Story | MVP | S | FR-RES-004 · BR-RES-005 | — | — | — |
| BL-005 | Visit logging and abandonment flag | Story | MVP | M | FR-PLOT-001 · FR-PLOT-002 · FR-PLOT-003 | — | RISK-P-001 | DEC-006 |
| BL-006 | Weekly visit reminder | Story | MVP | C | BR-PLOT-003 | — | RISK-P-001 | DEC-006 |

## POST

| ID | Item | Type | Phase | Prio | FR/NFR/BR | ADR | Risk | Open DEC |
|---|---|---|---|---|---|---|---|---|
| BL-007 | Garden map for the coordinator | Epic | POST | C | FR-PLOT-004 | — | — | — |

## Risk coverage

| Risk | BL |
|---|---|
| RISK-P-001 | BL-005 · BL-006 |
| RISK-T-001 | BL-002 |
| RISK-C-001 | BL-001 |
