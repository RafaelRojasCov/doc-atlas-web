# Acceso a GitHub en ventana emergente

**Estado:** aprobado por Rafael el 2026-12-09.

## Por qué

Entrar con GitHub e instalar la App sacaba al usuario de Doc Atlas. Se quiere hacer todo sin que la app cambie de página.

## Enfoques

1. **Modal con iframe:** imposible. GitHub responde `X-Frame-Options: deny` y `frame-ancestors 'none'`.
2. **Ventana emergente (elegido):** GitHub se abre encima y Doc Atlas espera detrás con un modal propio. No cambia ni el
   Worker ni las URLs de la GitHub App.
3. **Device flow (copiar un código):** también obliga a abrir github.com, con un paso más.

## Diseño

- La ventana abre Doc Atlas con `?gh-popup=login|install|manage`. Se marca en su propio `sessionStorage` (que sobrevive al
  paso por GitHub) y `main.tsx` pinta `GithubPopup` en lugar de la app. Así `state` y PKCE siguen viviendo y
  comprobándose en una sola ventana, igual que con la redirección.
- La ventana canjea el código, guarda la sesión en IndexedDB y, si la App no está instalada, sigue a instalarla.
- Avisa por `BroadcastChannel`, no por `window.opener`: funciona aunque una página intermedia corte la relación (COOP).
  Por eso el canal se escucha siempre, aunque `popup.closed` diga que la ventana ya no está.
- La ventana principal relee la sesión y abre el selector, salvo si ya estaba viendo un repo: entonces lo recarga.
- Cerrar la ventana a mano quita la espera, relee la sesión y vuelve a pedir la lista del selector.
- Si el navegador bloquea la ventana, se usa la redirección de siempre.

## Límites

- Tras instalar en local, GitHub vuelve a la URL de producción (la Setup URL es una sola) y la ventana no se cierra sola.
- Al cambiar los repos de una instalación, GitHub solo vuelve si la App tiene activado «Redirect on update».
