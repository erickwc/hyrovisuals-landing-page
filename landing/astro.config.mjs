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

// En `npm run dev:landing` las rutas de la app (login, checkout, cuenta…) no existen aquí: se mandan al servidor de
// la app (`npm run dev`, puerto 5173). Mantener igual que APP_ROUTES en ../vite.config.ts. En byhyro.com las
// atiende public/_redirects.
const APP_ROUTES = ['/login', '/register', '/recuperar-contrasena', '/checkout', '/cuenta', '/admin', '/legal', '/baja'];
const APP_DEV = process.env.HYRO_APP_DEV || 'http://localhost:5173';
const appRoutesInDev = {
  name: 'hyro-app-routes-dev',
  enforce: 'pre', // antes que el enrutador de Astro, que respondería 404
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const path = (req.url ?? '/').split(/[?#]/)[0];
      if (req.method !== 'GET' || !APP_ROUTES.some((r) => path === r || path.startsWith(`${r}/`))) return next();
      res.statusCode = 302;
      res.setHeader('Location', APP_DEV + req.url);
      res.end();
    });
  },
};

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
  vite: {
    plugins: [appRoutesInDev],
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(process.env.PUBLIC_SUPABASE_URL ?? ''),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(process.env.PUBLIC_SUPABASE_ANON_KEY ?? ''),
    },
  },
});
