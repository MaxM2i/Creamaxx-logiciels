import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function readableError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object") {
    const value = error as Record<string, unknown>;
    const parts = [value.message, value.details, value.hint, value.code]
      .filter((part) => typeof part === "string" && part.trim())
      .map(String);
    if (parts.length) return parts.join(" — ");
    try { return JSON.stringify(error); } catch { return "Erreur serveur non détaillée."; }
  }
  return String(error);
}

Deno.serve(async (req) => {
  // Supabase envoie d'abord une requête OPTIONS (preflight CORS).
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "Méthode non autorisée." }, 405);

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const anon = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anon || !serviceKey) throw new Error("Configuration Supabase Edge incomplète.");

    const authHeader = req.headers.get("Authorization") || "";
    const callerClient = createClient(url, anon, { global: { headers: { Authorization: authHeader } } });
    const { data: { user: caller }, error: callerError } = await callerClient.auth.getUser();
    if (callerError || !caller) throw new Error("Authentification administrateur requise.");

    const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const firstName = String(body.first_name || "").trim();
    const cousinadeId = String(body.cousinade_id || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Adresse e-mail invalide.");
    if (password.length < 8) throw new Error("Le mot de passe doit contenir au moins 8 caractères.");
    if (!firstName || !cousinadeId) throw new Error("Prénom et cousinade obligatoires.");

    const { data: globalRole, error: globalError } = await admin
      .from("Couz_admins_global").select("user_id").eq("user_id", caller.id).maybeSingle();
    if (globalError) throw globalError;
    if (!globalRole) {
      const { data: familyRole, error: familyError } = await admin
        .from("Couz_admins_famille").select("user_id")
        .eq("user_id", caller.id).eq("cousinade_id", cousinadeId).maybeSingle();
      if (familyError) throw familyError;
      if (!familyRole) throw new Error("Vous devez être administrateur de cette cousinade pour ajouter un administrateur.");
    }

    // Recherche paginée : listUsers(1000) seul ne couvre pas les grandes instances.
    let existingUser = null;
    for (let page = 1; page <= 20; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw error;
      existingUser = data.users.find((u) => (u.email || "").toLowerCase() === email) || null;
      if (existingUser || data.users.length < 1000) break;
    }

    let userId: string;
    if (existingUser) {
      const { data, error } = await admin.auth.admin.updateUserById(existingUser.id, {
        password,
        email_confirm: true,
        user_metadata: { ...(existingUser.user_metadata || {}), first_name: firstName },
      });
      if (error) throw error;
      userId = data.user.id;
    } else {
      const { data, error } = await admin.auth.admin.createUser({
        email, password, email_confirm: true, user_metadata: { first_name: firstName },
      });
      if (error) throw error;
      userId = data.user.id;
    }

    // Attribution directe avec service_role : pas de RPC dépendant de auth.uid().
    const { error: grantError } = await admin.from("Couz_admins_famille").upsert(
      { user_id: userId, cousinade_id: cousinadeId },
      { onConflict: "user_id,cousinade_id", ignoreDuplicates: true },
    );
    if (grantError) throw grantError;

    return jsonResponse({ ok: true, user_id: userId, email });
  } catch (error) {
    return jsonResponse({ error: readableError(error) }, 400);
  }
});
