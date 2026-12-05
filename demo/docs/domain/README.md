# Modelo de dominio

> Fuente de verdad de: context map, eventos y propiedad de datos por módulo.
> Estado: PROPUESTA (Discovery, 2026-01-20).
> Referencias: [GLOSSARY](../product/GLOSSARY.md) · [RESERVATIONS](RESERVATIONS.md)

## 1. Principios de integración

Cada módulo es dueño exclusivo de sus datos. Flecha continua = consulta síncrona; punteada = evento.

## 2. Context map

```mermaid
flowchart LR
  subgraph core[Núcleo]
    RES[Reservations]
    PLOT[Plots]
  end
  MEM[Members]
  RES --> MEM
  RES --> PLOT
  PLOT -.->|PlotReleased| RES
```

## 3. Eventos

| Evento | Publicador | Consumidores | Payload mínimo |
|---|---|---|---|
| PlotReleased | Plots | Reservations | plotId, seasonId |
| PlotAbandoned | Plots | Members (aviso al coordinador) | plotId, lastVisitAt |
| ReservationCreated | Reservations | Plots | plotId, memberId |
