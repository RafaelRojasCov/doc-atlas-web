# ADR-0001 — Modular monolith on managed hosting

| Field | Value |
|---|---|
| Identifier | ADR-0001 |
| Title | Modular monolith on managed hosting |
| Date | 2026-01-20 |
| Status | ACCEPTED (PO-2026-01-20) |
| Related business decisions (DEC) | DEC-002 (APPROVED) |
| Blocks | ARCH |

## Context

The garden is maintained by volunteers (F§4) and the cost must be minimal (NFR-OPS-001).

## Problem

Which deployment style minimises maintenance and cost?

## Alternatives

### A. Modular monolith on managed hosting
- **Pros:** a single deployment, no servers to patch.
- **Cons:** limited vertical scaling (acceptable given ASM-001).

### B. Microservices
- **Pros:** independent scaling.
- **Cons:** cost and complexity far above what is needed.

## Decision

Option A: a single application with the modules `reservations`, `plots` and `members`.

## Consequences

- Positive: mitigates RISK-C-001.
- Negative: splitting a module out later requires a new ADR.

## Evolution strategy

Review if active members exceed 1,000 or NFR-PRF-001 stops being met.
