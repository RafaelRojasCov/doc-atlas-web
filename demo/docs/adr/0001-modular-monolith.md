# ADR-0001 — Monolito modular en hosting gestionado

| Campo | Valor |
|---|---|
| Identificador | ADR-0001 |
| Título | Monolito modular en hosting gestionado |
| Fecha | 2026-01-20 |
| Estado | ACCEPTED (PO-2026-01-20) |
| Decisiones de negocio relacionadas (DEC) | DEC-002 (APROBADA) |
| Bloquea | ARQ |

## Contexto

El huerto lo mantienen voluntarios (F§4) y el costo debe ser mínimo (NFR-OPS-001).

## Problema

¿Qué estilo de despliegue minimiza mantenimiento y costo?

## Alternativas

### A. Monolito modular en hosting gestionado
- **Ventajas:** un solo despliegue, sin servidores que parchar.
- **Desventajas:** escala vertical limitada (aceptable por ASM-001).

### B. Microservicios
- **Ventajas:** escalado independiente.
- **Desventajas:** costo y complejidad muy por encima de la necesidad.

## Decisión

Opción A: una sola aplicación con módulos `reservations`, `plots` y `members`.

## Consecuencias

- Positivas: mitiga RISK-C-001.
- Negativas: separar un módulo más adelante exige un ADR nuevo.

## Estrategia de evolución

Revisar si se superan 1 000 socios activos o NFR-PRF-001 deja de cumplirse.
