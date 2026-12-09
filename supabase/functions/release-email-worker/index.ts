import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { firstKeyFrom } from "../_shared/keys.ts";

const LIBRARY = "https://byhyro.com/cuenta/biblioteca";
const FROM = Deno.env.get("RELEASE_EMAIL_FROM") ||
  Deno.env.get("RECEIPT_EMAIL_FROM") || "Hyro Visuals <orders@byhyro.com>";

type Delivery = {
  delivery_id: number;
  attempt: number;
  expired: boolean;
  subject: string;
  message: string;
  version: string;
  product: string;
  email: string | null;
  unsubscribe_token: string | null;
};
type Result = "sent" | "retry" | "failed" | "skipped";

const escape = (value: string) => value.replace(/[&<>"']/g, (char) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

async function deliver(row: Delivery, apiKey: string): Promise<Result> {
  if (!row.email) return "skipped";
  if (row.expired || row.attempt > 5) return "failed";
  const retry: Result = row.attempt < 5 ? "retry" : "failed";
  // Keep the payload of older, subscription-based deliveries stable across retries.
  const unsubscribe = row.unsubscribe_token
    ? `https://byhyro.com/baja?t=${encodeURIComponent(row.unsubscribe_token)}` : null;
  const title = `${row.product} · ${row.version}`;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
        "idempotency-key": `hyro-release/${row.delivery_id}`,
      },
      body: JSON.stringify({
        from: FROM,
        to: [row.email],
        subject: row.subject,
        text: `${title}\n\n${row.message}\n\nIr a mi biblioteca: ${LIBRARY}${unsubscribe ? `\n\nDarte de baja de las novedades: ${unsubscribe}` : ""}`,
        html: `<div style="background:#0b0b0b;color:#f4f2ef;padding:32px 20px;font-family:Arial,sans-serif">
          <div style="max-width:480px;margin:auto">
            <p style="color:#aaa;font-size:12px;text-transform:uppercase">Nueva versión</p>
            <h1 style="font-size:24px">${escape(title)}</h1>
            <p style="font-size:15px;line-height:1.6">${escape(row.message).replace(/\r?\n/g, "<br>")}</p>
            <p><a href="${LIBRARY}" style="display:inline-block;background:#fff;color:#111;padding:12px 20px;border-radius:8px;text-decoration:none">Ir a mi biblioteca</a></p>
            ${unsubscribe ? `<p style="margin-top:24px"><a href="${unsubscribe}" style="color:#aaa;font-size:12px">Darte de baja de las novedades</a></p>` : ""}
          </div>
        </div>`,
        ...(unsubscribe ? { headers: { "List-Unsubscribe": `<${unsubscribe}>` } } : {}),
      }),
    });
    if (response.ok) return "sent";
    console.error("Resend rechazó un aviso de versión", row.delivery_id, response.status);
    return response.status === 409 || response.status === 429 || response.status >= 500 ? retry : "failed";
  } catch {
    return retry;
  }
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { allow: "POST" } });
  const token = request.headers.get("x-hyro-worker");
  if (!token || !/^[\da-f-]{72}$/.test(token)) return new Response(null, { status: 401 });
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return new Response(null, { status: 503 });

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    firstKeyFrom("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY"),
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
  );
  const { data, error } = await admin.rpc("claim_release_emails", { p_token: token });
  if (error) return new Response(null, { status: error.code === "42501" ? 403 : 503 });

  const deliveries = data as Delivery[];
  for (const row of deliveries) {
    const result = await deliver(row, key);
    const { error: saveError } = await admin.rpc("finish_release_email", {
      p_id: row.delivery_id, p_attempt: row.attempt, p_result: result,
    });
    if (saveError) console.error("No se pudo registrar el resultado del aviso", row.delivery_id, saveError.code);
    // Pace requests so this worker leaves part of the Resend rate limit for purchase emails.
    if (result !== "skipped" && row !== deliveries.at(-1)) await new Promise((resolve) => setTimeout(resolve, 300));
  }
  return Response.json({ checked: deliveries.length });
});
