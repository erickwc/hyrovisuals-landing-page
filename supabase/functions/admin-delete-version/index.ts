import { createClient } from "npm:@supabase/supabase-js@2";
import { firstKeyFrom } from "../_shared/keys.ts";
import { presignR2Url } from "../_shared/r2.ts";

const CORS_HEADERS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, content-type, apikey, x-client-info, x-supabase-api-version",
  "access-control-allow-methods": "POST, OPTIONS",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS_HEADERS, "content-type": "application/json" } });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS_HEADERS });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const publishableKey = firstKeyFrom("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
    const secretKey = firstKeyFrom("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");

    const authHeader = req.headers.get("authorization") ?? "";
    const userRes = await fetch(`${Deno.env.get("SUPABASE_URL")}/auth/v1/user`, {
      headers: { authorization: authHeader, apikey: publishableKey },
    });
    if (!userRes.ok) return json({ error: "No autenticado" }, 401);
    const user = await userRes.json();
    if (!user?.id) return json({ error: "No autenticado" }, 401);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, secretKey);
    const { data: adminRow, error: adminError } = await admin.from("admin_users").select("user_id").eq("user_id", user.id).maybeSingle();
    if (adminError) throw adminError;
    if (!adminRow) return json({ error: "Solo administradores" }, 403);

    const body = await req.json().catch(() => null);
    const versionId = body?.versionId;
    if (typeof versionId !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(versionId)) {
      return json({ error: "Versión inválida" }, 400);
    }

    const { data: version, error: versionError } = await admin.from("product_versions")
      .select("version, product_installers(object_key)").eq("id", versionId).maybeSingle();
    if (versionError) throw versionError;
    if (!version) return json({ deleted: true });

    const keys = [...new Set<string>(version.product_installers.map((file: { object_key: string }) => file.object_key))];
    if (keys.length) {
      const { data: shared, error: sharedError } = await admin.from("product_installers").select("object_key")
        .in("object_key", keys).neq("version_id", versionId);
      if (sharedError) throw sharedError;
      const sharedKeys = new Set(shared.map((file) => file.object_key));
      for (const key of keys) {
        if (sharedKeys.has(key)) continue;
        const url = await presignR2Url({ method: "DELETE", key, expiresSeconds: 60 });
        const response = await fetch(url, { method: "DELETE" });
        if (!response.ok) {
          console.error("R2 installer deletion failed", { versionId, status: response.status });
          return json({ error: "No se pudo borrar un instalador de Cloudflare R2. Reintenta para completar la eliminación." }, 502);
        }
      }
    }

    const { data: deleted, error: deleteError } = await admin.from("product_versions")
      .delete().eq("id", versionId).select("id").maybeSingle();
    if (deleteError) throw deleteError;
    if (deleted) {
      const { error: auditError } = await admin.from("admin_audit_log").insert({
        admin_id: user.id, action: "delete_version", entity: "product_version", entity_id: versionId,
        detail: { version: version.version },
      });
      if (auditError) console.error("Version deletion audit failed", auditError.code);
    }
    return json({ deleted: true });
  } catch (error) {
    console.error("Version deletion failed", error instanceof Error ? error.name : "database error");
    return json({ error: "No se pudo completar la eliminación de la versión. Vuelve a intentarlo." }, 500);
  }
});
