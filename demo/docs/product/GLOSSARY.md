# Glosario

> Fuente de verdad de: lenguaje ubicuo, módulos y entidades canónicas.
> Estado: PROPUESTA (Discovery, 2026-01-20).
> Referencias: F§2 · [domain/README](../domain/README.md)

## 1. Términos de negocio

| Término (ES) | Término canónico (EN) | Definición |
|---|---|---|
| Parcela | Plot | Porción numerada del huerto que cultiva un socio |
| Socio | Member | Vecino inscrito en el huerto |
| Coordinador | Coordinator | Voluntario que administra parcelas y temporadas |
| Temporada | Season | Período de seis meses de una reserva (DEC-005) |
| Reserva | Reservation | Asignación de una parcela a un socio por una temporada |
| Lista de espera | Waitlist | Cola de socios sin parcela, por orden de inscripción (DEC-003) |
| Visita | Visit | Registro de que el socio trabajó su parcela (DEC-006) |

## 2. Módulos canónicos

| Módulo | Responsabilidad | Entidades |
|---|---|---|
| Reservations | Reservas, renovaciones y lista de espera | Reservation, Waitlist, Offer |
| Plots | Parcelas, visitas y abandono | Plot, Visit |
| Members | Socios, roles e invitaciones | Member |
