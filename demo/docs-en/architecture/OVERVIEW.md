# Architecture overview

> Source of truth for: principles, modules, allowed dependencies and key flows.
> Status: PROPOSED (Discovery, 2026-01-20).
> References: ADR-0001 · ADR-0002 · NFR-OPS-001 · [domain/README](../domain/README.md)

## 1. Principles

- Modular monolith: a single deployment, modules with their own data (ADR-0001).
- No servers to maintain: managed hosting (NFR-OPS-001).
- Reservation rules live in the domain, not in the interface.

**Patterns NOT applied yet:** microservices, message queues, distributed cache.

## 2. Containers

```mermaid
flowchart LR
  member([Member]) --> web[Web app<br/>mobile first]
  coord([Coordinator]) --> web
  web --> api[API<br/>modular monolith]
  api --> db[(Database)]
  jobs[Scheduled jobs] --> db
  api -.-> mail[Transactional email]
  jobs -.-> mail
```

## 3. Key flow: offer of a released plot

```mermaid
sequenceDiagram
  participant C as Coordinator
  participant A as API
  participant J as Jobs
  participant S as Waiting member
  C->>A: Releases plot (FR-PLOT-003)
  A->>A: Creates offer for the first on the list
  A-->>S: Email with the offer (72 h)
  alt accepts
    S->>A: Accepts (FR-RES-003)
    A->>A: Creates reservation
  else expires
    J->>A: Expires offer and moves to the next (BR-RES-004)
  end
```
