// Vista temporal para revisar el diseño del admin con datos simulados (no se publica).
const url = import.meta.env.VITE_SUPABASE_URL as string;
const ref = new URL(url).hostname.split(".")[0];
const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
const exp = Math.floor(Date.now() / 1000) + 3600;
const user = { id: "u-admin", email: "administrador.largo@example.com", created_at: "2026-01-01T00:00:00Z", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {} };
const token = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: user.id, exp, role: "authenticated", email: user.email })}.sig`;
localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify({ access_token: token, token_type: "bearer", expires_in: 3600, expires_at: exp, refresh_token: "r", user }));

const emails = ["ana.lopez@example.com", "marco@example.com", "studio.norte@example.com", "j.rivas@example.com", "lucia.mendez@example.com"];
const plans = ["personal", "equipos", "personal", "personal", "estudio"];
const statuses = ["paid", "paid", "paid", "pending", "paid", "failed", "paid", "refunded"];
const rows: Record<string, unknown>[] = [];
let n = 0;
for (let d = new Date("2026-10-01T15:00:00Z"); d <= new Date("2026-11-02T15:00:00Z"); d.setUTCDate(d.getUTCDate() + 1)) {
  const count = (d.getUTCDate() * 7) % 4;
  for (let k = 0; k < count; k++) {
    n++;
    const plan = plans[n % plans.length];
    const amount = plan === "equipos" ? 50 : plan === "estudio" ? 120 : 20;
    const status = statuses[n % statuses.length];
    const at = new Date(d.getTime() + k * 3600_000).toISOString();
    rows.push({ id: `p${n}-0000-0000`, created_at: at, paid_at: status === "pending" || status === "failed" ? null : at, amount, fee_amount: +(amount * 0.045).toFixed(2), net_amount: +(amount * 0.955).toFixed(2), status, provider: null, plan_id: plan, settlement_id: n % 5 === 0 ? "s1" : null, user_id: `u${n % emails.length}`, settlements: n % 5 === 0 ? { status: "completed" } : null, coupon_id: n % 3 === 0 ? "c1" : null, discount_amount: n % 3 === 0 ? 4 : null, coupons: n % 3 === 0 ? { code: n % 2 ? "LANZAMIENTO" : "HYRO20" } : null });
  }
}

const realFetch = window.fetch.bind(window);
window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
  const u = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url);
  if (!u.href.startsWith(url)) return realFetch(input, init);
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
  if (u.pathname.startsWith("/auth/")) return json({ ...user });
  // checkout: "sb" es el client-id público de pruebas de PayPal (muestra los botones reales sin cuenta)
  if (u.pathname.startsWith("/functions/v1/paypal") && String(init?.body ?? "").includes('"config"')) return json({ enabled: true, clientId: "sb", env: "sandbox" });
  if (u.pathname.startsWith("/functions/v1/paypal")) {
    const live = { configured: true, credentialsOk: true };
    const sandbox = location.search.includes("nosandbox") ? { configured: false, credentialsOk: null } : { configured: true, credentialsOk: true };
    return json({ ...live, env: "live", live, sandbox, emailConfigured: false, emailFrom: "Hyro Ventas <ventas@byhyro.com>" });
  }
  // cupón del 100 %: la vista previa y el pedido gratis (para ver la pantalla de compra lista y el confeti)
  if (u.pathname.endsWith("/rpc/checkout_quote")) return json({ productId: "pr1", planId: "personal", price: 20, discount: 20, amount: 0, code: "GRATIS100", couponId: "c9" });
  if (u.pathname.endsWith("/rpc/checkout_claim_free")) return json({ purchaseId: "a1b2c3d4-0000-0000-0000-000000000000" });
  if (u.pathname.startsWith("/functions/v1/sale-notify")) return new Response(JSON.stringify({ error: "Falta el secreto RESEND_API_KEY en Supabase." }), { status: 400, headers: { "Content-Type": "application/json" } });
  if (init?.method === "PATCH") return json([{ id: true, provider: "paypal" }]);
  if (u.pathname.endsWith("/payment_methods")) return json([{ provider: "paypal", enabled: true, mode: "live", updated_at: "2026-11-17T04:35:25Z" }]);
  if (u.pathname.endsWith("/sale_notifications")) {
    const row = { enabled: true, emails: ["erickcaceres1720@gmail.com", "sorianoescobar2006@gmail.com"], updated_at: "2026-11-17T04:35:25Z" };
    return json(new Headers(init?.headers).get("Accept")?.includes("object") ? row : [row]);
  }
  if (u.pathname.endsWith("/gateway_fees")) return json([{ provider: "paypal", fee_percent: 0, updated_at: "2026-11-17T04:35:25Z" }]);
  const table = u.pathname.replace("/rest/v1/", "");
  const accept = new Headers(init?.headers).get("Accept") ?? "";
  let out: Record<string, unknown>[] = [];
  const empty = location.search.includes("empty") && ["plans", "product_versions", "product_installers"].includes(table);
  // Las escrituras (POST) se registran para revisar el proceso; devuelven lo enviado con un id nuevo.
  if (init?.method === "POST") {
    const body = JSON.parse(String(init.body ?? "{}"));
    const w = window as unknown as { __posts?: { table: string; body: unknown }[] };
    w.__posts = [...(w.__posts ?? []), { table, body }];
    const row = Array.isArray(body) ? body[0] : body;
    return json(accept.includes("object") ? { id: table === "products" ? "pr-new" : row.id, ...row } : [row]);
  }
  if (table === "admin_users") out = [{ user_id: user.id }];
  else if (table === "profiles") out = emails.map((email, i) => ({ id: `u${i}`, email, created_at: `2026-0${(i % 9) + 1}-12T10:00:00Z` }));
  else if (table === "products") out = [{ id: "pr1", slug: "hyro-visual", name: "Hyro Visual", version: "1.4.2" }];
  else if (table === "plans")
    out = [
      { id: "personal", product_id: "pr1", price_usd: 20, license_count: 1, active: true },
      { id: "equipos", product_id: "pr1", price_usd: 50, license_count: 5, active: true },
      { id: "estudio", product_id: "pr1", price_usd: 120, license_count: 10, active: false },
    ];
  else if (table === "plan_price_history") out = [{ id: "h1", old_price: 15, new_price: 20, changed_at: "2026-10-02T15:00:00Z" }];
  else if (table === "licenses")
    out = [
      { id: "l1", license_key: "HYRO-4F2A-91BC-77DE", plan_id: "personal", created_at: "2026-10-03T10:00:00Z", purchase_id: "x" },
      { id: "l2", license_key: "HYRO-8C1D-22EF-0A9B", plan_id: "equipos", created_at: "2026-10-20T10:00:00Z", purchase_id: "y" },
    ];
  else if (table === "reviews")
    out = [
      { id: "r1", user_id: "u1", product_id: "pr1", rating: 5, comment: "El visualizador más fluido que he usado, lo uso en todos mis videos.", hidden: false, created_at: "2026-10-30T10:00:00Z" },
      { id: "r2", user_id: "u2", product_id: "pr1", rating: 4, comment: "Muy bueno, solo me gustaría más plantillas.", hidden: false, created_at: "2026-10-22T10:00:00Z" },
      { id: "r3", user_id: "u3", product_id: "pr1", rating: 2, comment: "", hidden: true, created_at: "2026-10-12T10:00:00Z" },
    ];
  else if (table === "product_versions")
    out = [
      { id: "v3", product_id: "pr1", version: "1.5.0", status: "draft", changelog: "Nuevas plantillas de espectro y exportación 4K.", created_at: "2026-11-01T10:00:00Z", published_at: null },
      { id: "v2", product_id: "pr1", version: "1.4.2", status: "published", changelog: "Corrige el audio en macOS.", created_at: "2026-10-10T10:00:00Z", published_at: "2026-10-11T10:00:00Z" },
      { id: "v1", product_id: "pr1", version: "1.4.0", status: "previous", changelog: "", created_at: "2026-09-01T10:00:00Z", published_at: "2026-09-02T10:00:00Z" },
    ];
  else if (table === "product_installers")
    out = [
      { version_id: "v3", platform: "windows", status: "uploaded", size_bytes: 182000000 },
      { version_id: "v2", platform: "windows", status: "uploaded", size_bytes: 180000000 },
      { version_id: "v2", platform: "macos", status: "uploaded", size_bytes: 210000000 },
      { version_id: "v1", platform: "windows", status: "uploaded", size_bytes: 175000000 },
    ];
  else if (table === "announcements")
    out = [
      { id: "a1", title: "Hyro 1.5 ya casi llega", body: "Nuevas plantillas y exportación 4K.", status: "published", audience: "general", placement: "landing_banner", product_id: null, starts_at: "2026-11-01", ends_at: "2026-11-30", created_at: "", updated_at: "" },
      { id: "a2", title: "Descuento de Black Friday", body: "20% en todos los planes.", status: "scheduled", audience: "general", placement: "landing_banner", product_id: null, starts_at: "2026-11-27", ends_at: null, created_at: "", updated_at: "" },
      { id: "a3", title: "Guía de instalación", body: "Cómo instalar en macOS.", status: "draft", audience: "buyers", placement: "library", product_id: null, starts_at: null, ends_at: null, created_at: "", updated_at: "" },
    ];
  else if (table === "coupons")
    out = [
      { id: "c1", code: "HYRO20", discount_type: "percent", discount_value: 20, product_id: null, max_uses: 100, uses_count: 34, active: true, expires_at: "2026-11-06", created_at: "" },
      { id: "c2", code: "LANZAMIENTO", discount_type: "fixed", discount_value: 5, product_id: "pr1", max_uses: null, uses_count: 12, active: true, expires_at: null, created_at: "" },
      { id: "c3", code: "VERANO", discount_type: "percent", discount_value: 15, product_id: null, max_uses: 50, uses_count: 50, active: true, expires_at: null, created_at: "" },
      { id: "c4", code: "PRUEBA", discount_type: "percent", discount_value: 100, product_id: null, max_uses: null, uses_count: 2, active: false, expires_at: null, created_at: "" },
    ];
  else if (table === "purchases") {
    const q = u.searchParams;
    if (q.get("select") === "id") out = [];
    else {
      out = rows.filter((r) => {
        const st = q.get("status");
        if (st && r.status !== st.slice(3)) return false;
        for (const [key, val] of q.entries()) {
          if (key !== "paid_at" && key !== "created_at") continue;
          const v = r[key] as string | null;
          if (!v) return false;
          if (val.startsWith("gte.") && v < val.slice(4)) return false;
          if (val.startsWith("lt.") && v >= val.slice(3)) return false;
        }
        return true;
      });
      if (q.get("order")?.startsWith("created_at.desc")) out = [...out].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      if (q.get("limit")) out = out.slice(0, Number(q.get("limit")));
    }
  } else if (table === "settlements")
    out = [
      { id: "s2", period_start: "2026-10-16", period_end: "2026-10-31", status: "pending", gross_amount: 640, fees_amount: 28.8, net_amount: 611.2, partner_a_share: 305.6, partner_b_share: 305.6, partner_a_confirmed: true, partner_b_confirmed: false, created_at: "2026-11-01T10:00:00Z", completed_at: null },
      { id: "s1", period_start: "2026-10-01", period_end: "2026-10-15", status: "completed", gross_amount: 520, fees_amount: 23.4, net_amount: 496.6, partner_a_share: 248.3, partner_b_share: 248.3, partner_a_confirmed: true, partner_b_confirmed: true, created_at: "2026-10-16T10:00:00Z", completed_at: "2026-10-16T12:00:00Z" },
    ];
  if (empty) out = [];
  // maybeSingle() pide un arreglo: se respeta el filtro por id para que devuelva una sola fila
  const idFilter = u.searchParams.get("id");
  if (table === "plans" && idFilter?.startsWith("eq.")) out = out.filter((r) => r.id === idFilter.slice(3));
  return json(accept.includes("object") ? out[0] ?? null : out);
};

const [{ createRoot }, { MemoryRouter }, { App }] = await Promise.all([import("react-dom/client"), import("react-router-dom"), import("./App"), import("./styles/base.css")]);
createRoot(document.getElementById("root")!).render(
  <MemoryRouter initialEntries={[new URLSearchParams(location.search).get("r") ?? "/admin"]}>
    <App />
  </MemoryRouter>,
);
