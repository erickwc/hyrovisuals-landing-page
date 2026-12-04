/* Datos públicos de la landing desde Supabase, sin cargar supabase-js: fetch directo a la API REST con la clave
   pública (los permisos los ponen las políticas RLS). Se usa en el build (HTML ya con precios y reseñas) y en el
   navegador (para refrescarlos sin volver a publicar). */

const SB_URL = import.meta.env.PUBLIC_SUPABASE_URL as string | undefined;
const SB_KEY = import.meta.env.PUBLIC_SUPABASE_ANON_KEY as string | undefined;
const PRODUCT_SLUG = 'hyro-visuals';
/** Versión vigente de los documentos legales (la misma de la app). */
export const LEGAL_VERSION = '2026-11-23';

export type Plan = { id: string; price: number; keys: number };
export type Review = { name: string | null; avatarUrl: string | null; rating: number; text: string; instagram: string | null };
export type Announcement = { id: string; title: string; body: string; badge: string; tone: 'red' | 'dark' | 'light' | 'auto'; endsAt: string | null; countdown: boolean; sticky: boolean };

/** Respaldo mientras llegan los planes reales (mantenerlos iguales a Supabase). */
export const FALLBACK_PLANS: Plan[] = [
  { id: 'personal', price: 20, keys: 1 },
  { id: 'equipos', price: 50, keys: 3 },
];

async function rest<T>(path: string, init: RequestInit = {}): Promise<T | null> {
  if (!SB_URL || !SB_KEY) throw new Error('Falta configurar Supabase (PUBLIC_SUPABASE_URL / PUBLIC_SUPABASE_ANON_KEY)');
  const res = await fetch(`${SB_URL}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, 'Content-Type': 'application/json', ...(init.headers as Record<string, string>) },
  });
  if (!res.ok) throw new Error(`Supabase respondió ${res.status}`);
  const body = await res.text();
  return body ? (JSON.parse(body) as T) : null;
}

/** Planes activos del producto, del más barato al más caro (los mismos del panel admin y del checkout). */
export async function fetchPlans(): Promise<Plan[]> {
  const products = await rest<{ id: string }[]>(`products?select=id&slug=eq.${PRODUCT_SLUG}`);
  const product = products?.[0];
  if (!product) return [];
  const rows = await rest<{ id: string; price_usd: number | string; license_count: number }[]>(
    `plans?select=id,price_usd,license_count&active=eq.true&product_id=eq.${product.id}&order=price_usd.asc`,
  );
  return (rows ?? []).map((r) => ({ id: r.id, price: Number(r.price_usd), keys: Number(r.license_count) || 1 })).filter((p) => p.price > 0);
}

/** Reseñas publicadas por clientes con compra. */
export async function fetchReviews(): Promise<Review[]> {
  // ya vienen en el orden que eligió el admin (sort_order) y, después, las más recientes
  const rows = await rest<{ rating: number; comment: string | null; author: string | null; avatar_url: string | null; instagram: string | null }[]>('rpc/public_reviews', {
    method: 'POST',
    body: '{}',
  });
  return (rows ?? [])
    .filter((r) => r.comment?.trim())
    .map((r) => ({
      name: r.author,
      avatarUrl: r.avatar_url && /^https:\/\//.test(r.avatar_url) ? r.avatar_url : null,
      rating: Math.max(1, Math.min(5, Math.round(Number(r.rating) || 5))),
      text: r.comment!.trim(),
      instagram: r.instagram && /^[A-Za-z0-9._]{1,30}$/.test(r.instagram) ? r.instagram : null,
    }));
}

/** Anuncios para la landing publicados en /admin/anuncios (las políticas RLS ya filtran fechas y público). */
export async function fetchAnnouncements(): Promise<Announcement[]> {
  type Row = { id: string; title: string; body: string | null; starts_at: string | null; ends_at: string | null; badge?: string | null; tone?: string | null; countdown?: boolean | null; sticky?: boolean | null };
  const q = (cols: string) => rest<Row[]>(`announcements?select=${cols}&placement=eq.landing_banner&status=eq.published&order=created_at.desc`);
  const base = 'id,title,body,starts_at,ends_at';
  const styled = base + ',badge,tone,countdown';
  const rows = await q(styled + ',sticky').catch(() => q(styled).catch(() => q(base)));
  const now = new Date().toISOString();
  return (rows ?? [])
    .filter((a) => (!a.starts_at || a.starts_at <= now) && (!a.ends_at || a.ends_at >= now))
    .map((a) => ({
      id: a.id, title: a.title, body: a.body ?? '', badge: a.badge?.trim() ?? '', tone: a.tone === 'dark' || a.tone === 'light' || a.tone === 'auto' ? a.tone : 'red',
      endsAt: a.ends_at, countdown: !!a.countdown && !!a.ends_at, sticky: a.sticky ?? true,
    }));
}

/** Secciones que el admin ocultó (ids: graficas, accion, resenas, preguntas, cintas, comprar). */
export async function fetchHiddenSections(): Promise<string[]> {
  const rows = await rest<{ value: { hidden?: unknown } }[]>('site_settings?select=value&key=eq.landing');
  const hidden = rows?.[0]?.value?.hidden;
  return Array.isArray(hidden) ? hidden.filter((h): h is string => typeof h === 'string' && /^[a-z]+$/.test(h)) : [];
}

/** Regla CSS que oculta esas secciones y los enlaces del menú y del pie que llevan a ellas. */
export const hiddenCss = (ids: string[]) =>
  ids.length
    ? ids.map((id) => `#${id}, :is(.nav-links, .mobile-menu, .foot-col) a[href="#${id}"]`).join(', ') + ' { display: none !important; }'
    : '';

/** Perfil del cliente con sesión (su foto) y si es administrador. Va con el token de su sesión: las políticas RLS
 *  solo le dejan leer lo suyo. Si el token venció, Supabase responde 401 y se queda lo guardado. */
export async function fetchAccount(userId: string, token: string) {
  const auth = { headers: { Authorization: `Bearer ${token}` } };
  const id = encodeURIComponent(userId);
  const [profiles, admins] = await Promise.all([
    rest<{ name: string | null; avatar_url: string | null }[]>(`profiles?select=name,avatar_url&id=eq.${id}`, auth),
    rest<{ user_id: string }[]>(`admin_users?select=user_id&user_id=eq.${id}`, auth).catch(() => null),
  ]);
  return {
    name: profiles?.[0]?.name ?? null,
    avatarUrl: profiles?.[0]?.avatar_url ?? null,
    isAdmin: admins ? admins.length > 0 : null,
  };
}

/** Newsletter: la función valida el correo, guarda la autorización y limita por IP. */
export async function subscribe(email: string, lang: string) {
  await rest('rpc/newsletter_subscribe', {
    method: 'POST',
    body: JSON.stringify({ p_email: email.trim().toLowerCase(), p_lang: lang === 'en' ? 'en' : 'es', p_source: 'landing', p_version: LEGAL_VERSION }),
  });
}
