# ADR-0002 — Plot assignment with a unique constraint

| Field | Value |
|---|---|
| Identifier | ADR-0002 |
| Title | Plot assignment with a unique constraint |
| Date | 2026-01-20 |
| Status | PROPOSED |
| Related business decisions (DEC) | DEC-001 (APPROVED) · DEC-003 (APPROVED) |
| Blocks | MVP |

## Context

Two members may try to reserve the same plot at the same time (RISK-T-001).

## Problem

How is BR-RES-001 guaranteed under concurrency?

## Alternatives

### A. Partial unique index in the database
- **Pros:** the guarantee comes from the database; simple.
- **Cons:** the duplicate-key error has to be translated into a business message.

### B. Application-level lock
- **Pros:** explicit control.
- **Cons:** fragile with several instances.

## Decision

Option A: a unique index on (`plot_id`, `season_id`) for active reservations.

## Consequences

- Positive: covers BR-RES-001 and BR-RES-002 with no extra coordination.
- Negative: the waitlist offer (DEC-003) is created in the same transaction.
