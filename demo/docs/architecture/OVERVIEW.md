# Visión general de la arquitectura

> Fuente de verdad de: principios, módulos, dependencias permitidas y flujos clave.
> Estado: PROPUESTA (Discovery, 2026-01-20).
> Referencias: ADR-0001 · ADR-0002 · NFR-OPS-001 · [domain/README](../domain/README.md)

## 1. Principios

- Monolito modular: un solo despliegue, módulos con datos propios (ADR-0001).
- Sin servidores que mantener: hosting gestionado (NFR-OPS-001).
- Las reglas de reserva viven en el dominio, no en la interfaz.

**Patrones que NO se aplican todavía:** microservicios, colas de mensajería, caché distribuida.

## 2. Contenedores

```mermaid
flowchart LR
  socio([Socio]) --> web[App web<br/>móvil primero]
  coord([Coordinador]) --> web
  web --> api[API<br/>monolito modular]
  api --> db[(Base de datos)]
  jobs[Tareas programadas] --> db
  api -.-> mail[Correo transaccional]
  jobs -.-> mail
```

## 3. Flujo clave: oferta de parcela liberada

```mermaid
sequenceDiagram
  participant C as Coordinador
  participant A as API
  participant J as Tareas
  participant S as Socio en espera
  C->>A: Libera parcela (FR-PLOT-003)
  A->>A: Crea oferta para el primero de la lista
  A-->>S: Correo con la oferta (72 h)
  alt acepta
    S->>A: Acepta (FR-RES-003)
    A->>A: Crea reserva
  else vence
    J->>A: Vence oferta y pasa al siguiente (BR-RES-004)
  end
```
