# Reservas (`reservations` · Reservation)

> Fuente de verdad de: modelo, invariantes, estados y casos de uso de las reservas.
> Estado: PROPUESTA (Discovery, 2026-01-20).
> Referencias: DEC-001 · DEC-003 · DEC-005 · BR-RES-001…BR-RES-005 · FR-RES-001…FR-RES-004

## 1. Propósito y alcance

Asigna parcelas a socios por temporada y gestiona la lista de espera.
**No pertenece a reservations:** el registro de visitas y el abandono (van a `plots`).

## 2. Modelo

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
  Reservation --> Offer : nace de
  Waitlist --> Offer : genera
```

## 3. Invariantes

| # | Invariante | Regla (BR) |
|---|---|---|
| 1 | Una parcela tiene a lo más una reserva activa por temporada | BR-RES-001 |
| 2 | Un socio tiene a lo más una reserva activa por temporada | BR-RES-002 |
| 3 | Una oferta vence a las 72 h | BR-RES-003 |

## 4. Estados

```mermaid
stateDiagram-v2
  [*] --> Ofrecida
  Ofrecida --> Activa: socio acepta
  Ofrecida --> Vencida: pasan 72 h
  Activa --> Renovada: renovación (BR-RES-005)
  Activa --> Liberada: coordinador libera
  Vencida --> [*]
  Liberada --> [*]
```

## 5. Casos de uso

| Caso de uso | Actor | FR |
|---|---|---|
| `Reserve(plotId)` | Socio | FR-RES-001 |
| `JoinWaitlist()` | Socio | FR-RES-002 |
| `ExpireOffers()` | Tareas | FR-RES-003 |
| `Renew(reservationId)` | Socio | FR-RES-004 |
