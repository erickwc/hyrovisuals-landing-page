import { defineConfig } from 'astro/config';
import { existsSync, readFileSync } from 'node:fs';

// Supabase (precios y reseñas): las mismas variables públicas de la app (VITE_SUPABASE_* de ../.env.production)
// pasan a PUBLIC_SUPABASE_* también con `npm run dev:landing`, así la vista local muestra las reseñas reales.
// Las que ya vengan definidas (scripts/build-landing.mjs, Cloudflare) mandan.
const appEnv = new URL('../.env.production', import.meta.url);
if (existsSync(appEnv)) {
  for (const line of readFileSync(appEnv, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^VITE_(SUPABASE_[A-Z_]+)=(.*)$/);
    if (m && !process.env[`PUBLIC_${m[1]}`]) process.env[`PUBLIC_${m[1]}`] = m[2].trim();
  }
}

// Landing estática: HTML/CSS casi sin JS. Cuando lleguen login y dashboard se agrega el adaptador de Cloudflare
// y esas páginas se sirven en el servidor (prerender = false); la landing seguirá siendo estática.
export default defineConfig({
  site: 'https://byhyro.com',
  i18n: {
    locales: ['es', 'en'],
    defaultLocale: 'es',
    routing: { prefixDefaultLocale: false },
  },
  build: { inlineStylesheets: 'auto' },
  devToolbar: { enabled: false },
});
