# Huertia — Discovery & Architecture Documentation

> Source of truth for: master index, process configuration, ID prefixes and source-of-truth map.
> Status: PROPOSED (Discovery, 2026-01-20; session PO-2026-01-20: reservations and waitlist approved).
> References: F§1–F§4 · DEC-001…DEC-006 · [PROJECT_FOUNDATION](product/PROJECT_FOUNDATION.md)

**Fictional sample project** bundled with Doc Atlas so you can try the app. Huertia is a web
app that lets the neighbours of a community garden reserve plots by season.

*Spanish version: [demo/docs](https://github.com/RafaelRojasCov/doc-atlas-web/tree/main/demo/docs).*

## 1. Process configuration

| Parameter | Value |
|---|---|
| Document language | English |
| Approver | Product Owner (PO) |
| Session prefix | `PO-YYYY-MM-DD` |
| «Blocks» codes | `ARCH` · `MVP` · `—` |

## 2. Where is everything?

| Question | Source |
|---|---|
| What was decided, and what is its status? | [DECISION_REGISTER](product/DECISION_REGISTER.md) |
| Which rule applies? | [BUSINESS_RULES](product/BUSINESS_RULES.md) |
| What must the system do? | [FUNCTIONAL_REQUIREMENTS](product/FUNCTIONAL_REQUIREMENTS.md) |
| What quality is required? | [NON_FUNCTIONAL_REQUIREMENTS](product/NON_FUNCTIONAL_REQUIREMENTS.md) |
| What does this word mean? | [GLOSSARY](product/GLOSSARY.md) |
| What can go wrong? | [RISKS](product/RISKS.md) |
| How is it built? | [OVERVIEW](architecture/OVERVIEW.md) |
| Modules and reservation rules | [domain/README](domain/README.md) · [RESERVATIONS](domain/RESERVATIONS.md) |
| Why this technology? | [adr/](adr/README.md) |
| What counts as done? | [ACCEPTANCE_CRITERIA](testing/ACCEPTANCE_CRITERIA.md) |
| What comes next? | [BACKLOG](roadmap/BACKLOG.md) |

## 3. ID prefixes

| Prefix | Type | Source of truth |
|---|---|---|
| `F§n` | Specification section | `product/PROJECT_FOUNDATION.md` |
| `DEC-NNN` | Decision | `product/DECISION_REGISTER.md` |
| `ASM-NNN` | Assumption | `product/DECISION_REGISTER.md` |
| `FR-<AREA>-NNN` | Functional requirement | `product/FUNCTIONAL_REQUIREMENTS.md` |
| `NFR-<CAT>-NNN` | Non-functional requirement | `product/NON_FUNCTIONAL_REQUIREMENTS.md` |
| `BR-<AREA>-NNN` | Business rule | `product/BUSINESS_RULES.md` |
| `RISK-<C\|T\|P>-NNN` | Risk | `product/RISKS.md` |
| `ADR-NNNN` | Architecture decision | `adr/` |
| `AC-<AREA>-NNN` | Acceptance criterion | `testing/ACCEPTANCE_CRITERIA.md` |
| `BL-NNN` | Backlog item | `roadmap/BACKLOG.md` |

Areas: `RES` reservations · `PLOT` plots · `MEM` members.
