import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Méthode non autorisée." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    if (!url || !anon || !service) throw new Error("Configuration Supabase Edge incomplète.");
    const form = await req.formData();
    const file = form.get("file"), slug = String(form.get("slug") || ""), year = String(form.get("year") || ""), token = String(form.get("household_token") || "");
    if (!(file instanceof File) || !slug || !/^\d{4}$/.test(year)) return reply({ error: "Photo, cousinade ou année invalide." }, 400);
    if (!file.type.startsWith("image/") || file.size > 12 * 1024 * 1024) return reply({ error: "Image invalide ou supérieure à 12 Mo après optimisation." }, 400);
    const admin = createClient(url, service, { auth: { persistSession: false } });
    const { data: cousinade, error: cousinadeError } = await admin.from("Couz_cousinades").select("id").eq("slug", slug).single();
    if (cousinadeError || !cousinade) return reply({ error: "Cousinade introuvable." }, 404);
    let allowed = false;
    if (token.length >= 40) {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
      const hash = Array.from(new Uint8Array(digest)).map(v => v.toString(16).padStart(2, "0")).join("");
      const { data } = await admin.from("Couz_foyers").select("id").eq("cousinade_id", cousinade.id).eq("access_token_hash", `\\x${hash}`).maybeSingle();
      allowed = !!data;
    }
    if (!allowed) {
      const authHeader = req.headers.get("Authorization") || "";
      if (authHeader.startsWith("Bearer ")) {
        const userClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } });
        const { data: userData } = await userClient.auth.getUser();
        if (userData.user) {
          const [{ data: globalAdmin }, { data: familyAdmin }] = await Promise.all([
            admin.from("Couz_admins_global").select("user_id").eq("user_id", userData.user.id).maybeSingle(),
            admin.from("Couz_admins_famille").select("id").eq("user_id", userData.user.id).eq("cousinade_id", cousinade.id).maybeSingle()
          ]);
          allowed = !!globalAdmin || !!familyAdmin;
        }
      }
    }
    if (!allowed) return reply({ error: "Connectez-vous à votre foyer ou à votre compte administrateur pour ajouter des photos." }, 401);
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-90) || "photo.jpg";
    const path = `${slug}/${year}/${crypto.randomUUID()}-${safeName}`;
    const { error: uploadError } = await admin.storage.from("couz-photos").upload(path, file, { contentType: file.type, upsert: false, cacheControl: "31536000" });
    if (uploadError) throw uploadError;
    const { data: publicData } = admin.storage.from("couz-photos").getPublicUrl(path);
    return reply({ public_url: publicData.publicUrl, path });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    console.error("couz-photo-upload:", detail);
    return reply({ error: detail }, 400);
  }
});
