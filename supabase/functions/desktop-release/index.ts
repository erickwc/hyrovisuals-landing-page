import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { firstKeyFrom } from "../_shared/keys.ts";

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return Response.json(body, { status, headers });
}

Deno.serve(async (request) => {
  if (request.method !== "GET") {
    return json({ error: "Method not allowed" }, 405, { allow: "GET" });
  }

  try {
    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      firstKeyFrom("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY"),
      { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } },
    );
    const { data, error } = await admin
      .from("product_versions")
      .select("version, products!inner(slug), product_installers(platform)")
      .eq("products.slug", "hyro-visuals")
      .eq("status", "published")
      .eq("product_installers.status", "uploaded")
      .maybeSingle();
    if (error) throw error;

    // Publish availability only. The account library still authorizes each download.
    const stable = /^v?(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})(?:\+[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*)?$/;
    const version = data && stable.test(data.version) ? data.version : null;
    const platforms = new Set(data?.product_installers.map((installer) => installer.platform));
    return json({
      windows: platforms.has("windows") ? version : null,
      macos: platforms.has("macos") ? version : null,
    }, 200, { "cache-control": "public, max-age=120" });
  } catch (error) {
    console.error("Could not load desktop release", error);
    return json({ error: "Release unavailable" }, 503, { "cache-control": "no-store" });
  }
});
