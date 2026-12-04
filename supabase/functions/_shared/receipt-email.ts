// Correo de confirmación de compra al cliente (Resend), con el ticket de la web: papel claro, HYRO VISUALS en
// Monument Extended, los datos de la licencia, el total y un código de barras. Las mismas letras de la web
// (Monument Extended y Space Grotesk, servidas desde byhyro.com; donde el correo no carga fuentes, Arial Black y
// Arial). Sin las claves: están en la biblioteca. Sale desde orders@byhyro.com (RECEIPT_EMAIL_FROM para cambiarlo).
// Cumple el art. 21-B b de la Ley de Protección al Consumidor de El Salvador: confirma la orden con el número de
// pedido, el desglose, el total y la entrega. Sale una sola vez por compra (purchases.receipt_sent_at, migración
// 0017), en español o inglés.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { emailConfigured } from "./sale-email.ts";

/** Remitente del correo de compra: orders@byhyro.com (el dominio ya está verificado en Resend). */
export function receiptFrom(): string {
  return Deno.env.get("RECEIPT_EMAIL_FROM") || "Hyro Visuals <orders@byhyro.com>";
}

const SITE = "https://byhyro.com";

export type Lang = "es" | "en";

const COPY = {
  es: {
    subject: (product: string, order: string) => `Tu compra de ${product} · Pedido #${order}`,
    eyebrow: "Confirmación de compra",
    heading: "¡Gracias por tu compra!",
    intro: (name: string) =>
      `${name ? `Hola, ${name}. ` : ""}Tu pago se confirmó y tu licencia ya está en tu biblioteca, con tus claves de activación y los instaladores para Windows y macOS.`,
    order: "Pedido",
    date: "Fecha",
    license: "Licencia",
    keysCount: (n: number) => `${n} ${n === 1 ? "clave de activación" : "claves de activación"}`,
    keys: "Tus claves",
    subtotal: "Precio",
    discount: (code: string) => `Cupón ${code}`,
    total: "Total pagado",
    method: "Medio de pago",
    paypal: "PayPal",
    free: "Cupón del 100 % (sin cobro)",
    delivery: "Entrega",
    deliveryText: "Inmediata y digital: en tu biblioteca de byhyro.com",
    button: "Ir a mi biblioteca",
    test: "Compra de prueba: PayPal en modo pruebas, sin dinero real.",
    legal:
      "Tienes 8 días para retractarte si no has activado ninguna clave de esta compra. Para eso, o para cualquier reclamo, responde a este correo con tu número de pedido.",
    links: "Términos · Aviso de privacidad · Reembolsos",
    rights: "Todos los derechos reservados.",
    locale: "es-SV",
    software: "Licencia de software",
    lifetime: "De por vida",
    feats: ["40 gráficas", "Windows y macOS", "Pago único"],
    keysShort: "Claves",
    system: "Sistema",
    totalNote: "Pago único",
    months: ["ENE", "FEB", "MAR", "ABR", "MAY", "JUN", "JUL", "AGO", "SEP", "OCT", "NOV", "DIC"],
  },
  en: {
    subject: (product: string, order: string) => `Your ${product} purchase · Order #${order}`,
    eyebrow: "Purchase confirmation",
    heading: "Thanks for your purchase!",
    intro: (name: string) =>
      `${name ? `Hi, ${name}. ` : ""}Your payment was confirmed and your license is already in your library, with your activation keys and the installers for Windows and macOS.`,
    order: "Order",
    date: "Date",
    license: "License",
    keysCount: (n: number) => `${n} ${n === 1 ? "activation key" : "activation keys"}`,
    keys: "Your keys",
    subtotal: "Price",
    discount: (code: string) => `Coupon ${code}`,
    total: "Total paid",
    method: "Payment method",
    paypal: "PayPal",
    free: "100% coupon (no charge)",
    delivery: "Delivery",
    deliveryText: "Instant and digital: in your byhyro.com library",
    button: "Go to my library",
    test: "Test purchase: PayPal in test mode, no real money.",
    legal:
      "You have 8 days to withdraw if you haven't activated any key from this purchase. For that, or for any claim, reply to this email with your order number.",
    links: "Terms · Privacy notice · Refunds",
    rights: "All rights reserved.",
    locale: "en-US",
    software: "Software license",
    lifetime: "Lifetime",
    feats: ["40 graphs", "Windows & macOS", "One-time payment"],
    keysShort: "Keys",
    system: "System",
    totalNote: "One-time payment",
    months: ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"],
  },
} as const;

function esc(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
}

const money = (n: number, currency = "USD") => new Intl.NumberFormat("en-US", { style: "currency", currency }).format(n);
const capitalize = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

type Row = { label: string; value: string; strong?: boolean; accent?: boolean };

const INK = "#0b0b0b";
const PAPER = "#efece6";
const MUTED = "#6e6a63";
const RED = "#ff2a3d";
const BACKGROUND = "#050505";
const DISPLAY = "'Monument Extended','Arial Black',Arial,sans-serif";
const BODY = "'Space Grotesk',Helvetica,Arial,sans-serif";

/** Filas «etiqueta … valor» dentro del ticket. */
function rowsHtml(rows: Row[]) {
  return rows
    .map(
      (r) => `<tr>
      <td style="padding:5px 0;font-family:${BODY};font-size:12px;color:${MUTED};">${esc(r.label)}</td>
      <td style="padding:5px 0;font-family:${BODY};font-size:${r.strong ? "15px" : "12.5px"};font-weight:${r.strong ? 700 : 600};color:${r.accent ? RED : INK};text-align:right;">${esc(r.value)}</td>
    </tr>`,
    )
    .join("");
}

/** Código de barras (como el del ticket de la web) con celdas de tabla: se ve igual en cualquier correo. */
function barcodeHtml(code: string) {
  const cells: string[] = [];
  let seed = 7;
  for (const ch of code) seed = (seed * 31 + ch.charCodeAt(0)) % 9973;
  for (let i = 0; i < 64; i++) {
    seed = (seed * 16807) % 2147483647;
    const w = 1 + (seed % 3);
    cells.push(`<td width="${w}" style="width:${w}px;height:36px;padding:0;background-color:${i % 2 ? PAPER : INK};font-size:0;line-height:0;">&nbsp;</td>`);
  }
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;"><tr>${cells.join("")}</tr></table>`;
}

/** Paper cutouts rendered with table cells so they survive email CSS filtering. */
function ticketEdge(edge: "top" | "bottom") {
  const radius = edge === "top" ? "0 0 8px 8px" : "8px 8px 0 0";
  return `<tr aria-hidden="true"><td style="padding:0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed;border-collapse:collapse;"><tr>
      ${Array.from({ length: 32 }, () => `<td style="height:5px;padding:0;font-size:0;line-height:0;"><div style="height:5px;width:70%;margin:0 auto;background-color:${BACKGROUND};border-radius:${radius};">&nbsp;</div></td>`).join("")}
    </tr></table>
  </td></tr>`;
}

function layout(opts: {
  t: (typeof COPY)[Lang];
  name: string;
  isTest: boolean;
  productName: string;
  planName: string;
  orderNo: string;
  date: string;
  keysCount: number;
  info: Row[];
  money: Row[];
  total: string;
  code: string;
  issuanceIntro?: string;
}) {
  const { t } = opts;
  const issuance = opts.issuanceIntro !== undefined;
  const label = (text: string) => `<span style="font-family:${BODY};font-size:10px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${MUTED};">${esc(text)}</span>`;
  const feats = (issuance ? ["Windows y macOS"] : t.feats)
    .map((f) => `<span style="display:inline-block;margin:0 14px 6px 0;font-family:${BODY};font-size:10.5px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#3b3934;"><span style="display:inline-block;width:6px;height:6px;margin:0 7px 1px 0;background-color:${RED};"></span>${esc(f)}</span>`)
    .join("");
  const cell = (title: string, value: string) => `<td valign="top" style="padding:0 10px 0 0;">${label(title)}<div style="margin-top:4px;font-family:${BODY};font-size:15px;font-weight:700;letter-spacing:0.02em;text-transform:uppercase;color:${INK};">${esc(value)}</div></td>`;

  return `<!doctype html>
<html lang="${t.locale.slice(0, 2)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark light">
<style>
  @font-face { font-family: 'Monument Extended'; src: url(${SITE}/fonts/monument-extended-ultrabold.woff2) format('woff2'); font-weight: 800; }
  @font-face { font-family: 'Space Grotesk'; src: url(${SITE}/fonts/SpaceGrotesk-Regular.ttf) format('truetype'); font-weight: 400; }
  @font-face { font-family: 'Space Grotesk'; src: url(${SITE}/fonts/SpaceGrotesk-Bold.ttf) format('truetype'); font-weight: 700; }
</style>
</head>
<body style="margin:0;padding:0;background-color:#050505;">
<div style="background-color:#050505;padding:44px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;margin:0 auto;border-collapse:collapse;">
<tr><td>
  <div style="font-family:${DISPLAY};font-weight:800;font-size:22px;letter-spacing:0.02em;color:#f3f1ec;margin-bottom:36px;">HYRO</div>
  <p style="margin:0 0 10px;font-family:${BODY};font-size:11px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${RED};">${esc(issuance ? "Emisión de licencia" : t.eyebrow)}</p>
  <h1 style="margin:0 0 14px;font-family:${DISPLAY};font-weight:800;font-size:26px;line-height:1.05;letter-spacing:0.02em;text-transform:uppercase;color:#f3f1ec;">${esc(issuance ? "Tu licencia ya está en tu cuenta" : t.heading)}</h1>
  <p style="margin:0 0 26px;font-family:${BODY};font-size:14px;line-height:1.6;color:#a9a69f;">${esc(opts.issuanceIntro ?? t.intro(opts.name))}</p>
  ${opts.isTest ? `<p style="margin:0 0 18px;padding:9px 12px;border-radius:10px;background-color:rgba(255,42,61,0.14);font-family:${BODY};font-size:12px;font-weight:700;color:#f3f1ec;">${esc(t.test)}</p>` : ""}

  <!-- el ticket -->
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;background-color:${PAPER};${issuance ? "" : "border-radius:14px;"}">
  ${issuance ? ticketEdge("top") : ""}
  <tr><td style="padding:26px 24px 24px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;"><tr>
      <td>${label(t.software)}</td>
      <td style="text-align:right;font-family:${BODY};font-size:11px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${INK};">${esc(issuance ? "Emisión" : t.order)} #${esc(opts.orderNo)}</td>
    </tr></table>
    <div style="margin:18px 0 4px;font-family:${DISPLAY};font-weight:800;font-size:40px;line-height:0.95;letter-spacing:0.01em;text-transform:uppercase;color:${INK};">${esc(opts.productName)}</div>
    <div style="margin:10px 0 14px;"><span style="display:inline-block;padding:6px 12px;border-radius:6px;background-color:${RED};font-family:${BODY};font-size:10.5px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#ffffff;">${esc(issuance ? "Cortesía de Hyro" : t.lifetime)}</span></div>
    <div>${feats}</div>
    <div style="margin:20px -6px;border-top:2px dashed #c4bfb5;"></div>
    ${label(t.license)}
    <div style="margin:6px 0 18px;font-family:${DISPLAY};font-weight:800;font-size:22px;letter-spacing:0.03em;text-transform:uppercase;color:${INK};">${esc(opts.planName)}</div>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;"><tr>
      ${cell(t.date, opts.date)}
      ${cell(t.keysShort, String(opts.keysCount).padStart(2, "0"))}
      ${cell(t.system, "WIN · MAC")}
    </tr></table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-top:16px;">${rowsHtml(opts.info)}</table>
    ${issuance ? "" : `
    <div style="margin:14px 0 10px;border-top:1.5px solid ${INK};"></div>
    ${opts.money.length ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;">${rowsHtml(opts.money)}</table>` : ""}
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-top:8px;"><tr>
      <td valign="bottom">${label(t.total)}<div style="margin-top:6px;font-family:${BODY};font-size:11px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${MUTED};">USD &nbsp;·&nbsp; <span style="color:${RED};">${esc(t.totalNote)}</span></div></td>
      <td valign="bottom" style="text-align:right;font-family:${DISPLAY};font-weight:800;font-size:40px;line-height:1;color:${INK};">${esc(opts.total)}</td>
    </tr></table>
    `}
    <div style="margin:22px 0 20px;text-align:center;">
      <a href="${SITE}/cuenta/biblioteca" style="display:block;padding:16px 20px;border-radius:999px;background-color:${INK};color:#f3f1ec;text-decoration:none;font-family:${BODY};font-size:12.5px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;">${esc(t.button)}</a>
    </div>
    ${barcodeHtml(opts.code)}
    <div style="margin-top:7px;font-family:${BODY};font-size:9.5px;letter-spacing:0.3em;color:${MUTED};">${esc(opts.code)}</div>
  </td></tr>
  ${issuance ? ticketEdge("bottom") : ""}
  </table>

  ${issuance ? "" : `
  <p style="margin:26px 0 10px;font-family:${BODY};font-size:12px;line-height:1.6;color:#8d8a86;">${esc(t.legal)}</p>
  <p style="margin:0;font-family:${BODY};font-size:12px;"><a href="${SITE}/legal/terminos" style="color:#b9b6b1;text-decoration:none;">${esc(t.links.split(" · ")[0])}</a> <span style="color:#6b6762;">·</span> <a href="${SITE}/legal/privacidad" style="color:#b9b6b1;text-decoration:none;">${esc(t.links.split(" · ")[1])}</a> <span style="color:#6b6762;">·</span> <a href="${SITE}/legal/reembolsos" style="color:#b9b6b1;text-decoration:none;">${esc(t.links.split(" · ")[2])}</a></p>`}
  <p style="margin:34px 0 0;font-family:${BODY};font-size:11px;color:#6b6762;">&copy; ${new Date().getFullYear()} HYRO. ${esc(t.rights)}</p>
</td></tr>
</table>
</div>
</body>
</html>`;
}

export function licenseNotice(productName: string, planId: string, keysCount: number, issueId: string, createdAt: string) {
  const planName = capitalize(planId);
  const reference = issueId.slice(0, 8).toUpperCase();
  const date = new Intl.DateTimeFormat("es-SV", {
    day: "numeric", month: "short", year: "numeric", timeZone: "America/El_Salvador",
  }).format(new Date(createdAt));
  const intro = `Hyro ha emitido una licencia de ${productName} para tu cuenta. Puedes consultar ${keysCount === 1 ? "tu clave" : "tus claves"} de activación en tu biblioteca.`;
  return {
    subject: `${productName} · Licencia emitida · Plan ${planName}`,
    text: `Tu licencia ya está en tu cuenta\n\n${intro}\n\nPlan: ${planName}\nFecha: ${date}\nClaves: ${keysCount}\nEmisión: #${reference}\n\nIr a mi biblioteca: ${SITE}/cuenta/biblioteca`,
    html: layout({
      t: COPY.es, name: "", isTest: false, productName, planName, orderNo: reference, date, keysCount,
      info: [], money: [], total: "", code: `HV-${reference}`, issuanceIntro: intro,
    }),
  };
}

/** Envía la confirmación de una compra pagada a su dueño. "skipped" si ya salió, no está pagada o falta Resend. */
export async function sendPurchaseReceipt(admin: SupabaseClient, purchaseId: string, lang: Lang = "es"): Promise<"sent" | "skipped"> {
  if (!emailConfigured()) return "skipped";

  // se marca primero: si dos llamadas llegan a la vez, solo una envía el correo
  const { data: claimed } = await admin
    .from("purchases")
    .update({ receipt_sent_at: new Date().toISOString() })
    .eq("id", purchaseId)
    .eq("status", "paid")
    .is("receipt_sent_at", null)
    .select("id, user_id, product_id, plan_id, provider, amount, currency, discount_amount, created_at, coupons(code)")
    .maybeSingle();
  if (!claimed) return "skipped";

  try {
    const [{ data: buyer }, { data: product }, { data: plan }, { count: licenseCount }] = await Promise.all([
      admin.from("profiles").select("email, name").eq("id", claimed.user_id).maybeSingle(),
      admin.from("products").select("name").eq("id", claimed.product_id).maybeSingle(),
      admin.from("plans").select("license_count").eq("product_id", claimed.product_id).eq("id", claimed.plan_id).maybeSingle(),
      admin.from("licenses").select("id", { count: "exact", head: true }).eq("purchase_id", claimed.id),
    ]);
    const to = buyer?.email;
    if (!to) throw new Error("La compra no tiene correo de cliente");

    const t = COPY[lang] ?? COPY.es;
    const productName = product?.name ?? "Hyro Visuals";
    const keysCount = Number(plan?.license_count ?? licenseCount ?? 1);
    const currency = claimed.currency || "USD";
    const amount = Number(claimed.amount);
    const discount = Number(claimed.discount_amount) || 0;
    const coupon = (claimed.coupons as { code?: string } | null)?.code ?? "";
    const orderNo = String(claimed.id).slice(0, 8).toUpperCase();
    const isTest = claimed.provider === "paypal_sandbox";
    const date = new Intl.DateTimeFormat(t.locale, { dateStyle: "long", timeZone: "America/El_Salvador" }).format(new Date(claimed.created_at));
    // la fecha del ticket, como en la web: 29 NOV 2026
    const local = new Date(new Date(claimed.created_at).toLocaleString("en-US", { timeZone: "America/El_Salvador" }));
    const ticketDate = `${local.getDate()} ${t.months[local.getMonth()]} ${local.getFullYear()}`;
    const planName = capitalize(String(claimed.plan_id));
    const code = `HV-${String(claimed.plan_id).slice(0, 3).toUpperCase()}-${keysCount}K-${local.getFullYear()}`;
    const firstName = String(buyer?.name ?? "").trim().split(/\s+/)[0] ?? "";

    const details: Row[] = [
      { label: t.order, value: `#${orderNo}` },
      { label: t.date, value: date },
      { label: t.license, value: `${productName} · ${capitalize(String(claimed.plan_id))} · ${t.keysCount(keysCount)}` },
      { label: t.method, value: amount > 0 ? t.paypal : t.free },
      { label: t.delivery, value: t.deliveryText },
    ];
    const moneyRows: Row[] = [
      ...(discount > 0
        ? [
            { label: t.subtotal, value: money(amount + discount, currency) },
            { label: t.discount(coupon), value: `−${money(discount, currency)}`, accent: true },
          ]
        : []),
      { label: t.total, value: `${money(amount, currency)} ${currency}`, strong: true },
    ];

    const text = [
      t.heading,
      "",
      t.intro(firstName),
      "",
      ...details.map((r) => `${r.label}: ${r.value}`),
      ...moneyRows.map((r) => `${r.label}: ${r.value}`),
      "",
      `${t.button}: ${SITE}/cuenta/biblioteca`,
      "",
      t.legal,
    ].join("\n");

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: receiptFrom(),
        to: [to],
        // las respuestas (retracto, reclamos) llegan a orders@ (RECEIPT_REPLY_TO para mandarlas a otro correo)
        reply_to: Deno.env.get("RECEIPT_REPLY_TO") || "orders@byhyro.com",
        subject: `${isTest ? "[PRUEBA] " : ""}${t.subject(productName, orderNo)}`,
        html: layout({
          t, name: firstName, isTest, productName, planName, orderNo, date: ticketDate, keysCount,
          info: details.filter((r) => r.label === t.method || r.label === t.delivery),
          money: moneyRows.filter((r) => !r.strong),
          total: money(amount, currency),
          code,
        }),
        text,
      }),
    });
    if (!res.ok) throw new Error(`Resend respondió ${res.status}: ${await res.text()}`);
    return "sent";
  } catch (err) {
    // no salió: se libera para poder reintentar
    await admin.from("purchases").update({ receipt_sent_at: null }).eq("id", purchaseId);
    throw err;
  }
}
