# Domain model

> Source of truth for: context map, events and data ownership per module.
> Status: PROPOSED (Discovery, 2026-01-20).
> References: [GLOSSARY](../product/GLOSSARY.md) · [RESERVATIONS](RESERVATIONS.md)

## 1. Integration principles

Each module exclusively owns its data. Solid arrow = synchronous query; dotted = event.

## 2. Context map

```mermaid
flowchart LR
  subgraph core[Core]
    RES[Reservations]
    PLOT[Plots]
  end
  MEM[Members]
  RES --> MEM
  RES --> PLOT
  PLOT -.->|PlotReleased| RES
```

## 3. Events

| Event | Publisher | Consumers | Minimum payload |
|---|---|---|---|
| PlotReleased | Plots | Reservations | plotId, seasonId |
| PlotAbandoned | Plots | Members (notice to the coordinator) | plotId, lastVisitAt |
| ReservationCreated | Reservations | Plots | plotId, memberId |
