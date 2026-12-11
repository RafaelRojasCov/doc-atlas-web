# Reservations (`reservations` · Reservation)

> Source of truth for: model, invariants, states and use cases of reservations.
> Status: PROPOSED (Discovery, 2026-01-20).
> References: DEC-001 · DEC-003 · DEC-005 · BR-RES-001…BR-RES-005 · FR-RES-001…FR-RES-004

## 1. Purpose and scope

Assigns plots to members by season and manages the waitlist.
**Does not belong to reservations:** visit logging and abandonment (they go to `plots`).

## 2. Model

```mermaid
classDiagram
  class Reservation {
    id
    plotId
    memberId
    seasonId
    status
  }
  class Waitlist {
    memberId
    joinedAt
  }
  class Offer {
    plotId
    memberId
    expiresAt
  }
  Reservation --> Offer : born from
  Waitlist --> Offer : generates
```

## 3. Invariants

| # | Invariant | Rule (BR) |
|---|---|---|
| 1 | A plot has at most one active reservation per season | BR-RES-001 |
| 2 | A member has at most one active reservation per season | BR-RES-002 |
| 3 | An offer expires after 72 h | BR-RES-003 |

## 4. States

```mermaid
stateDiagram-v2
  [*] --> Offered
  Offered --> Active: member accepts
  Offered --> Expired: 72 h pass
  Active --> Renewed: renewal (BR-RES-005)
  Active --> Released: coordinator releases
  Expired --> [*]
  Released --> [*]
```

## 5. Use cases

| Use case | Actor | FR |
|---|---|---|
| `Reserve(plotId)` | Member | FR-RES-001 |
| `JoinWaitlist()` | Member | FR-RES-002 |
| `ExpireOffers()` | Jobs | FR-RES-003 |
| `Renew(reservationId)` | Member | FR-RES-004 |
