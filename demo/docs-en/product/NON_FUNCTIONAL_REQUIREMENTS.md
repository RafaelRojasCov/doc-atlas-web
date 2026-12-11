# Non-functional requirements

> Source of truth for: quality requirements (NFR) with a measurable target and verification.
> Status: PROPOSED (Discovery, 2026-01-20).
> References: F§4 · ASM-001 · [ADR](../adr/README.md)

| ID | Requirement (with measurable target) | Status | Verification |
|---|---|---|---|
| NFR-PRF-001 | Reserving a plot responds in p95 < 800 ms with 50 concurrent members (ASM-001) | P | Load test on staging |
| NFR-PRF-002 | The plot page loads in < 2 s on a 3G phone | P | Lighthouse on the mobile profile |
| NFR-PRV-001 | Only the member's name, email and plot are stored | A | Schema review |
| NFR-OPS-001 | The monthly running cost is under 10 USD | P | Provider invoice |
| NFR-ACC-001 | Meets WCAG 2.2 AA in the reservation flows | P | Audit with axe |
