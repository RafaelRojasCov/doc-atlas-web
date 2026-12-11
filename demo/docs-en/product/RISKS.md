# Risks

> Source of truth for: risks (RISK) with probability, impact and mitigation.
> Status: PROPOSED (Discovery, 2026-01-20).
> References: DEC-004 · DEC-006 · [BACKLOG](../roadmap/BACKLOG.md)

| ID | Risk | P | I | Mitigation (numbered, actionable) | Phase |
|---|---|---|---|---|---|
| RISK-P-001 | Members do not log visits and active plots are marked as abandoned | M | H | 1. Coordinator confirmation (BR-PLOT-002). 2. Weekly reminder (BL-006). | MVP |
| RISK-T-001 | Two members reserve the same plot at the same time | L | H | 1. Unique constraint in the database (ADR-0002). | MVP |
| RISK-C-001 | The garden has nobody to maintain the app | M | M | 1. Managed hosting with no servers of our own (ADR-0001). | MVP |
