# Hyro Visuals — web (Astro)

Reescritura ligera de byhyro.com. Stack: Astro · Supabase · Resend · Cloudflare · PayPal.

## Fase 1: landing (lista)

- `/` español, `/en/` inglés. Textos en `src/i18n/es.ts` y `src/i18n/en.ts`.
- Secciones en `src/components/landing/`. Estilos en `src/styles/global.css`.
- Único JS del cliente: `src/scripts/landing.ts` (~10 KB): menú, tema, idioma, modos del inicio, recorrido,
  galería, ticket de compra, reseñas, newsletter y búsqueda. El recorrido vive en `src/scripts/tour.ts`.
- «Así funciona» (`Tour.astro`) es un plano del programa, sin videos ni capturas, siempre en oscuro:
  `TourDesk.astro` (un estudio: dos monitores con DAW, teclado e interfaz) y `TourPanel.astro` (el panel de
  ajustes sobre el DAW) son HTML a 1600 × 900 con los textos de la app en `d.mk`; `TourDaw.astro` dibuja los DAW
  y `TourBar.astro` la barra de la franja. Las gráficas son grabaciones `.hvl` en vivo (`public/loops`,
  `public/tour/live`). Las tarjetas van en una fila de tres copias (no se acaba) y en cada paso un cursor hace la
  demostración. Un paso nuevo: su texto en `act.steps`, su id en `VIEWS` (Tour.astro), una `.pl-zone` en el
  dibujo y su demostración en `DEMOS` (y `STILL` para «reducir movimiento») en `tour.ts`.
- Cambio de idioma sin recargar: `swapLanguage` (landing.ts) trae la otra página y copia sus textos sobre esta,
  nodo por nodo (por eso ES y EN deben tener la misma estructura). Lo que arman los scripts se repinta con el
  evento `lang:change`. Si falla, se abre la otra página y `keepPlace` vuelve a la misma sección y tarjeta.
- `public/boot.js`: tema, idioma y «Mi cuenta» antes de pintar (archivo aparte por la CSP de `public/_headers`).
- Precios y reseñas reales de Supabase se leen **en el build** (`src/lib/supabase-rest.ts`) y el navegador
  los refresca. Si Supabase no responde, quedan los planes de respaldo (`FALLBACK_PLANS`).
- Fotos de las gráficas en `public/gallery/`, capturas del programa en `public/shots/`.
- Sin animaciones todavía (intro, visuales en vivo, cintas, mascota): se agregan después.

## Desarrollo

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # sale en dist/
```

Variables en `.env` (ver `.env.example`): `PUBLIC_SUPABASE_URL` y `PUBLIC_SUPABASE_ANON_KEY` (públicas por diseño).

Astro 6 (Astro 7 pide Node ≥ 22.23.4).

## Siguiente fase

Login, registro, recuperar contraseña, checkout (PayPal) y dashboard del cliente: se agrega el adaptador de
Cloudflare y esas páginas se sirven en el servidor; la landing sigue siendo estática.
