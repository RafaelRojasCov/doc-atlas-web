# Acceptance criteria

> Source of truth for: acceptance criteria (AC) in Given / When / Then format.
> Status: PROPOSED (Discovery, 2026-01-20).
> References: [FUNCTIONAL_REQUIREMENTS](../product/FUNCTIONAL_REQUIREMENTS.md) · [BACKLOG](../roadmap/BACKLOG.md)

| ID | Criterion (Given / When / Then) | Traceability | Suite |
|---|---|---|---|
| AC-RES-001 | **Given** a free plot, **when** a member without a reservation reserves it, **then** it becomes active in their name | FR-RES-001 · BR-RES-001 · BL-002 | e2e |
| AC-RES-002 | **Given** two members reserving the same plot at the same time, **when** both confirm, **then** only one gets the reservation | FR-RES-001 · BR-RES-001 · ADR-0002 · BL-002 | integration |
| AC-RES-003 | **Given** an unanswered offer, **when** 72 h pass, **then** it is offered to the next member on the list | FR-RES-003 · BR-RES-004 · BL-003 | integration |
| AC-RES-004 | **Given** a holder, **when** they renew before the end of the season, **then** they keep their plot | FR-RES-004 · BR-RES-005 · BL-004 | e2e |
| AC-PLOT-001 | **Given** a plot with no visits in 30 days, **when** the nightly job runs, **then** it is marked as abandoned | FR-PLOT-002 · BR-PLOT-001 · BL-005 | integration |
| AC-PLOT-002 | **Given** an abandoned plot, **when** a member tries to release it, **then** the system rejects it | FR-PLOT-003 · BR-PLOT-002 · BL-005 | e2e |
