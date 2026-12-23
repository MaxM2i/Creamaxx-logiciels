import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
async function technicalAuthEmail(slug: string, email: string) {
  const bytes = new TextEncoder().encode(`${slug.toLowerCase()}|${email.toLowerCase()}`);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = Array.from(new Uint8Array(digest)).map((v) => v.toString(16).padStart(2, "0")).join("").slice(0, 32);
  return `couz-${hash}@cousinade.invalid`;
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return reply({ error: "Méthode non autorisée." }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!, anon = Deno.env.get("SUPABASE_ANON_KEY")!, service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    if (!url || !anon || !service) throw new Error("Configuration Supabase Edge incomplète.");
    const { action, slug, email, access_code } = await req.json();
    if (action !== "login" || !slug || !email || !access_code) return reply({ error: "Identifiants foyer incomplets." }, 400);
    const publicClient = createClient(url, anon, { auth: { persistSession: false } });
    const { data: connected, error: connectError } = await publicClient.rpc("Couz_connecter_foyer", { p_slug: slug, p_email: email, p_access_code: access_code });
    if (connectError || !connected?.foyer?.id) return reply({ error: "E-mail ou code foyer incorrect." }, 401);
    const admin = createClient(url, service, { auth: { persistSession: false } });
    const { data: cousinade, error: cousinadeError } = await admin.from("Couz_cousinades").select("id").eq("slug", slug).single();
    if (cousinadeError || !cousinade) throw cousinadeError || new Error("Cousinade introuvable.");
    const { data: adminRow, error: adminCheckError } = await admin.from("Couz_admins_famille").select("id").eq("cousinade_id", cousinade.id).eq("foyer_id", connected.foyer.id).maybeSingle();
    if (adminCheckError) throw adminCheckError;
    if (!adminRow) return reply({ is_admin: false });
    if (String(access_code).length < 8) return reply({ error: "Le code de ce foyer doit comporter au moins 8 caractères pour être utilisé comme identifiant administrateur. Modifiez-le depuis Mon foyer." }, 400);
    const normalizedEmail = String(email).trim().toLowerCase();
    // Identité technique isolée : ne jamais modifier le mot de passe d'un compte Auth
    // éventuellement utilisé par une autre application Creamaxx avec le même e-mail.
    const authEmail = await technicalAuthEmail(slug, normalizedEmail);
    const { data: foundId, error: lookupError } = await admin.rpc("Couz_auth_user_id_by_email", { p_email: authEmail });
    if (lookupError) throw lookupError;
    let userId = foundId as string | null;
    if (userId) {
      const { error } = await admin.auth.admin.updateUserById(userId, { password: access_code, email: authEmail, email_confirm: true, user_metadata: { first_name: connected.foyer.first_name, household_id: connected.foyer.id, cousinade_slug: slug, household_email: normalizedEmail } });
      if (error) throw error;
    } else {
      const { data, error } = await admin.auth.admin.createUser({ email: authEmail, password: access_code, email_confirm: true, user_metadata: { first_name: connected.foyer.first_name, household_id: connected.foyer.id, cousinade_slug: slug, household_email: normalizedEmail } });
      if (error) throw error;
      userId = data.user?.id || null;
    }
    if (!userId) throw new Error("Impossible de créer l'identité Auth du foyer.");
    const { error: mapError } = await admin.from("Couz_foyer_auth").upsert({ foyer_id: connected.foyer.id, user_id: userId, updated_at: new Date().toISOString() }, { onConflict: "foyer_id" });
    if (mapError) throw mapError;
    const { error: linkError } = await admin.from("Couz_admins_famille").update({ user_id: userId }).eq("cousinade_id", cousinade.id).eq("foyer_id", connected.foyer.id);
    if (linkError) throw linkError;
    return reply({ is_admin: true, email: normalizedEmail, auth_email: authEmail });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    console.error("couz-household-auth:", detail);
    return reply({ error: detail }, 400);
  }
});
