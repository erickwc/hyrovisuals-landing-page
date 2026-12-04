import { createClient } from "npm:@supabase/supabase-js@2";
import { firstKeyFrom } from "../_shared/keys.ts";
import { licenseNotice, receiptFrom } from "../_shared/receipt-email.ts";

const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, content-type, apikey, x-client-info, x-supabase-api-version",
  "access-control-allow-methods": "POST, OPTIONS",
  "content-type": "application/json",
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: CORS_HEADERS });
}

async function sendLicenseNotice(to: string, issueId: string, notice: ReturnType<typeof licenseNotice>) {
  const apiKey = Deno.env.get("RESEND_API_KEY");
  if (!apiKey) return false;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    signal: AbortSignal.timeout(8000),
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
      "idempotency-key": `manual-license/${issueId}`,
    },
    body: JSON.stringify({
      from: receiptFrom(),
      to: [to],
      ...notice,
    }),
  });
  if (!response.ok) console.error("Correo de emisión rechazado por Resend", response.status);
  return response.ok;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS_HEADERS });
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const publishableKey = firstKeyFrom("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
    const authorization = req.headers.get("authorization");
    if (!authorization) return json({ error: "No autenticado" }, 401);
    const asUser = createClient(url, publishableKey, { global: { headers: { authorization } } });
    const { data: isAdmin, error: accessError } = await asUser.rpc("is_admin");
    if (accessError || isAdmin !== true) return json({ error: "Solo administradores" }, 403);

    const input = await req.json().catch(() => null);
    if (!input || typeof input.userId !== "string" || !uuid.test(input.userId)
      || typeof input.productId !== "string" || !uuid.test(input.productId)
      || typeof input.planId !== "string" || !input.planId.trim()) {
      return json({ error: "Usuario, producto o plan inválido" }, 400);
    }
    const { userId, productId, planId, note } = input;
    const { data: issued, error: issueError } = await asUser.rpc("admin_issue_licenses", {
      p_user_id: userId,
      p_product_id: productId,
      p_plan_id: planId,
      p_note: typeof note === "string" ? note : null,
    });
    if (issueError || !issued?.length) return json({ error: "No se pudieron emitir las licencias" }, 400);

    // La emisión ya se confirmó. Un fallo de correo nunca debe provocar una segunda emisión.
    let emailSent = false;
    try {
      const secretKey = firstKeyFrom("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
      const admin = createClient(url, secretKey);
      const [{ data, error }, { data: product }] = await Promise.all([
        admin.auth.admin.getUserById(userId),
        admin.from("products").select("name").eq("id", productId).maybeSingle(),
      ]);
      const to = data?.user?.email;
      if (!error && to) {
        const { id, plan_id, created_at } = issued[0];
        const notice = licenseNotice(product?.name ?? "Hyro Visuals", plan_id, issued.length, id, created_at);
        emailSent = await sendLicenseNotice(to, id, notice);
      }
    } catch {
      console.error("No se pudo enviar el aviso de emisión de licencias");
    }
    return json({ emailSent });
  } catch {
    return json({ error: "No se pudo confirmar la emisión" }, 500);
  }
});
