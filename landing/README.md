# Hyro Visuals — web (Astro)

Reescritura ligera de byhyro.com. Stack: Astro · Supabase · Resend · Cloudflare · PayPal.

## Fase 1: landing (lista)

- `/` español, `/en/` inglés. Textos en `src/i18n/es.ts` y `src/i18n/en.ts`.
- Secciones en `src/components/landing/`. Estilos en `src/styles/global.css`.
- Orden: inicio (gráficas en vivo y tres datos que llevan a su sección), gráficas, «Así funciona», reseñas,
  preguntas y compra. Todas las tarjetas usan el mismo relleno (`--card` / `--card-2`), sin bordes.
- Único JS del cliente: `src/scripts/landing.ts` (~10 KB): menú, tema, idioma, modos del inicio, recorrido,
  galería, ticket de compra, reseñas, newsletter y búsqueda. El recorrido vive en `src/scripts/tour.ts`.
- Gráficas (`Gallery.astro`): las 40 fotos en tres filas que pasan solas (una por tipo), con CSS: cada fila va
  dos veces y se corre la mitad. También se mueven a mano (arrastrar con inercia o trackpad): `gallery()` en
  landing.ts corre el tiempo de esa animación. La búsqueda lleva a una gráfica con `gallery:go`.
- Rendimiento: las secciones de abajo llevan `content-visibility: auto` (lo enciende `lazyPaint` con
  `html.is-cv` cuando ya cargó; fuera de la pantalla no se pintan ni animan). El reproductor `.hvl` pide cuadros
  al ritmo de los loops (30 fps), no en cada refresco, y no rehace un lienzo en cada cuadro de una transición de
  tamaño. Nada de `backdrop-filter`; lo que se anima en bucle, con `transform`/`opacity` (en la tarjeta gráfica:
  las teclas del MIDI son svg sueltos por eso).
- «Así funciona» (`Tour.astro`) es un plano del programa, sin videos ni capturas, siempre en oscuro:
  `TourDesk.astro` (un estudio visto desde la silla: monitor y laptop tipo Mac con DAW, la mesa por detrás y un
  teclado MIDI que llega a las orillas) y `TourPanel.astro` (el panel de ajustes sobre el DAW) son HTML a
  1600 × 900 con los textos de la app en `d.mk`; `TourDaw.astro` dibuja los DAW y `TourBar.astro` la barra de
  la franja. Si cambia el tamaño del monitor, revisar en global.css lo que depende del alto de la franja
  (ancho ÷ 12): `.dk-strip-main`, `.daw-move`, `.dk-ghost`, `.dk-synth/.dk-samples` y `.dk-dim`. Las gráficas son grabaciones `.hvl` en vivo (`public/loops`,
  `public/tour/live`). Las tarjetas van en una fila de tres copias (no se acaba) y en cada paso un cursor hace la
  demostración. Un paso nuevo: su texto en `act.steps`, su id en `VIEWS` (Tour.astro), una `.pl-zone` en el
  dibujo y su demostración en `DEMOS` (y `STILL` para «reducir movimiento») en `tour.ts`.
- Cambio de idioma sin recargar: `swapLanguage` (landing.ts) trae la otra página y copia sus textos sobre esta,
  nodo por nodo (por eso ES y EN deben tener la misma estructura). Los hijos se emparejan por etiqueta, id y
  primera clase, y lo que no es texto (scripts, estilos) no cuenta: en byhyro.com Cloudflare agrega su script
  de estadísticas solo al abrir la página. Lo que arman los scripts se repinta con el evento `lang:change`. Si
  el título no quedó igual, se abre la otra página y `keepPlace` vuelve a la misma sección y tarjeta.
- `public/boot.js`: tema, idioma y «Mi cuenta» antes de pintar (archivo aparte por la CSP de `public/_headers`).
- Precios y reseñas reales de Supabase se leen **en el build** (`src/lib/supabase-rest.ts`) y el navegador
  los refresca. Si Supabase no responde, quedan los planes de respaldo (`FALLBACK_PLANS`). El «desde» de la
  cinta de arriba sale del plan más barato (`.js-from`).
- Fotos de las gráficas en `public/gallery/`, capturas del programa en `public/shots/`.

## Desarrollo

```sh
npm install
npm run dev      # http://localhost:4321
npm run build    # sale en dist/
```

Supabase: `astro.config.mjs` toma `VITE_SUPABASE_*` de `../.env.production` (las de la app) como
`PUBLIC_SUPABASE_*`, también con `npm run dev:landing`, así la vista local muestra precios y reseñas reales. Si
se definen en `.env` (ver `.env.example`) o en el entorno, mandan esas.

Astro 6 (Astro 7 pide Node ≥ 22.23.4).

## Siguiente fase

Login, registro, recuperar contraseña, checkout (PayPal) y dashboard del cliente: se agrega el adaptador de
Cloudflare y esas páginas se sirven en el servidor; la landing sigue siendo estática.
