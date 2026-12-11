# Decision register

> Source of truth for: product decisions (DEC) and working assumptions (ASM) with their status.
> Status: PROPOSED (Discovery, 2026-01-20; PO-2026-01-20 approved DEC-003…DEC-005).
> References: F§1–F§4 · [ADR](../adr/README.md)

## Statuses

| Status | Meaning |
|---|---|
| APPROVED | Confirmed by the PO |
| PROPOSED | Recommendation pending approval |
| DEFERRED | To be decided in a later phase |

**Blocks**: `ARCH` · `MVP` · `—`.

## 1. Approved decisions

### 1.1 Confirmed in the foundational specification

| ID | Decision | Source | ADR |
|---|---|---|---|
| DEC-001 | A plot has at most one holder member per season | F§1 | — |
| DEC-002 | The app is web-based and used mainly from a phone | F§4 | ADR-0001 |

### 1.2 Approved in PO-2026-01-20

| ID | Decision | Detail | ADR |
|---|---|---|---|
| DEC-003 | **Waitlist in order of sign-up** | When a plot is released it is offered to the first on the list, who has 72 h to accept. | ADR-0002 |
| DEC-004 | **A plot with no activity for 30 days is marked as abandoned** | The coordinator confirms before releasing it. Refined by DEC-006. | — |
| DEC-005 | **Six-month seasons** | Autumn-winter and spring-summer; renewal takes priority over the waitlist. | — |

## 2. Proposed and pending decisions

| ID | Decision | Status | Recommendation | Blocks | ADR |
|---|---|---|---|---|---|
| DEC-006 | How is a plot's «activity» measured? | PROPOSED | One-tap visit logging in the app; discarded: sensors (cost) and photos (privacy). | MVP | — |
| DEC-007 | Is a fee charged per season? | DEFERRED | Out of the MVP: the garden does not charge today. Review if a per-plot water cost appears. | — | — |

## 3. Working assumptions (ASM)

| ID | Assumption | How it is validated | If false |
|---|---|---|---|
| ASM-001 | Fewer than 200 members and 60 plots per garden | Census of the pilot garden | Review NFR-PRF-001 |
| ASM-002 | Members agree to log their visits | 4-week pilot | Go back to DEC-006 |
