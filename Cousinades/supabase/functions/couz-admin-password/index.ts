import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authHeader = req.headers.get("Authorization") || "";
    const callerClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
    const { data: { user: caller }, error: callerError } = await callerClient.auth.getUser();
    if (callerError || !caller) throw new Error("Authentification administrateur requise.");
    const admin = createClient(url, serviceKey);
    const { data: globalRole, error: roleError } = await admin.from("Couz_admins_global").select("user_id").eq("user_id", caller.id).maybeSingle();
    if (roleError || !globalRole) throw new Error("Seul le super-administrateur peut définir ce mot de passe.");
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const firstName = String(body.first_name || "").trim();
    const cousinadeId = String(body.cousinade_id || "");
    if (!email || password.length < 8 || !firstName || !cousinadeId) throw new Error("Adresse, mot de passe (8 caractères minimum) et cousinade obligatoires.");
    const { error: inviteError } = await admin.rpc("Couz_inviter_admin_famille", { p_email: email, p_cousinade_id: cousinadeId });
    if (inviteError) throw inviteError;
    const { data: found } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const existing = found.users.find((u) => (u.email || "").toLowerCase() === email);
    if (existing) {
      const { error } = await admin.auth.admin.updateUserById(existing.id, { password, email_confirm: true, user_metadata: { first_name: firstName } });
      if (error) throw error;
    } else {
      const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { first_name: firstName } });
      if (error) throw error;
    }
    const { error: grantError } = await admin.rpc("Couz_inviter_admin_famille", { p_email: email, p_cousinade_id: cousinadeId });
    if (grantError) throw grantError;
    return new Response(JSON.stringify({ ok: true }), { headers: { ...cors, "Content-Type": "application/json" } });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message || String(error) }), { status: 400, headers: { ...cors, "Content-Type": "application/json" } });
  }
});
