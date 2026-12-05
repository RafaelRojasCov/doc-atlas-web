# Requerimientos no funcionales

> Fuente de verdad de: requisitos de calidad (NFR) con objetivo medible y verificación.
> Estado: PROPUESTA (Discovery, 2026-01-20).
> Referencias: F§4 · ASM-001 · [ADR](../adr/README.md)

| ID | Requisito (con objetivo medible) | Estado | Verificación |
|---|---|---|---|
| NFR-PRF-001 | Reservar una parcela responde en p95 < 800 ms con 50 socios concurrentes (ASM-001) | P | Prueba de carga en staging |
| NFR-PRF-002 | La ficha de parcela carga en < 2 s en un móvil con 3G | P | Lighthouse en perfil móvil |
| NFR-PRV-001 | Solo se guardan nombre, correo y parcela del socio | A | Revisión del esquema |
| NFR-OPS-001 | El costo mensual de operación es menor a 10 USD | P | Factura del proveedor |
| NFR-ACC-001 | Cumple WCAG 2.2 AA en los flujos de reserva | P | Auditoría con axe |
