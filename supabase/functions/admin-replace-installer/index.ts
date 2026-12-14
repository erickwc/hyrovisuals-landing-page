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
    const { versionId, platform, objectKey, sizeBytes } = body ?? {};
    if (typeof versionId !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(versionId)) return json({ error: "Versión inválida" }, 400);
    if (!["windows", "macos", "macos-intel"].includes(platform)) return json({ error: "Plataforma inválida" }, 400);
    if (typeof objectKey !== "string" || objectKey.length > 1024 || !Number.isSafeInteger(sizeBytes) || sizeBytes <= 0) return json({ error: "Archivo inválido" }, 400);

    const { data: version, error: versionError } = await admin.from("product_versions")
      .select("version, product_id").eq("id", versionId).maybeSingle();
    if (versionError) throw versionError;
    if (!version) return json({ error: "La versión ya no existe." }, 404);
    const { data: product, error: productError } = await admin.from("products").select("slug").eq("id", version.product_id).maybeSingle();
    if (productError) throw productError;
    if (!product) return json({ error: "No se encontró el producto." }, 404);

    const prefix = `${product.slug}/${version.version}/${platform}/`;
    if (!objectKey.startsWith(prefix) || objectKey.slice(prefix.length).includes("..")) return json({ error: "La ruta del instalador no coincide con la versión y plataforma." }, 400);

    const { data: previous, error: installerError } = await admin.from("product_installers")
      .select("object_key").eq("version_id", versionId).eq("platform", platform).maybeSingle();
    if (installerError) throw installerError;

    const { error: saveError } = await admin.from("product_installers").upsert({
      version_id: versionId, platform, object_key: objectKey, status: "uploaded",
      size_bytes: sizeBytes, uploaded_at: new Date().toISOString(),
    }, { onConflict: "version_id,platform" });
    if (saveError) throw saveError;

    if (previous?.object_key && previous.object_key !== objectKey) {
      const { data: shared, error: sharedError } = await admin.from("product_installers").select("id")
        .eq("object_key", previous.object_key).neq("version_id", versionId).limit(1);
      if (sharedError) throw sharedError;
      if (!shared?.length) {
        const url = await presignR2Url({ method: "DELETE", key: previous.object_key, expiresSeconds: 60 });
        const response = await fetch(url, { method: "DELETE" });
        if (!response.ok) {
          console.error("Previous installer deletion failed", { versionId, platform, status: response.status });
          return json({ error: "El instalador nuevo quedó activo, pero no se pudo borrar el archivo anterior de R2." }, 502);
        }
      }
    }

    const { error: auditError } = await admin.from("admin_audit_log").insert({
      admin_id: user.id, action: "upload_installer", entity: "product_installer", entity_id: versionId,
      detail: { platform, sizeBytes, replaced: Boolean(previous?.object_key) },
    });
    if (auditError) console.error("Installer audit failed", auditError.code);
    return json({ saved: true });
  } catch (error) {
    console.error("Installer replacement failed", error instanceof Error ? error.name : "database error");
    return json({ error: "No se pudo guardar el instalador. Vuelve a intentarlo." }, 500);
  }
});
