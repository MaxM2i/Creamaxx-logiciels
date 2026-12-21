import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

const escapeHtml = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (c) =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Méthode non autorisée." }, 405);

  try {
    const { slug, type, details = {} } = await req.json();
    if (typeof slug !== "string" || !/^[a-z0-9-]{2,80}$/i.test(slug)) return json({ error: "Cousinade invalide." }, 400);
    const allowed = ["payment_declared", "new_registration", "menu_saved", "participant_message"];
    if (!allowed.includes(type)) return json({ error: "Type de message invalide." }, 400);

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const resendKey = Deno.env.get("RESEND_API_KEY");
    const from = Deno.env.get("EMAIL_FROM");
    if (!supabaseUrl || !serviceKey || !resendKey || !from) {
      return json({ error: "Le service e-mail n'est pas entièrement configuré côté serveur." }, 503);
    }

    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false } });
    const { data: event, error: eventError } = await admin.from("Couz_cousinades")
      .select("id,name").eq("slug", slug).maybeSingle();
    if (eventError || !event) return json({ error: "Cousinade introuvable." }, 404);

    const { data: saved, error: savedError } = await admin.from("Couz_contenus")
      .select("payload").eq("cousinade_id", event.id).maybeSingle();
    if (savedError) return json({ error: "Paramètres de notification indisponibles." }, 500);

    const payload = saved?.payload ?? {};
    const settings = payload.notifications ?? {};
    const recipient = String(settings.adminEmail ?? "").trim();
    if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      return json({ error: "L'organisateur n'a pas configuré d'adresse e-mail valide." }, 400);
    }

    const preference: Record<string, string> = {
      payment_declared: "onPaymentDeclared",
      new_registration: "onNewRegistration",
      menu_saved: "onMenuSaved",
    };
    if (type !== "participant_message" && settings[preference[type]] !== true) {
      return json({ ok: true, skipped: true });
    }

    let subject = "";
    let textBody = "";
    if (type === "payment_declared") {
      const households = Array.isArray(details.households) ? details.households.slice(0, 30).map(String) : [];
      subject = `Virement déclaré — ${event.name}`;
      textBody = `Un virement a été déclaré pour : ${households.join(", ") || "un foyer"}.`;
    } else if (type === "new_registration") {
      subject = `Nouvelle inscription — ${event.name}`;
      textBody = `Nouveau foyer : ${String(details.household ?? "Non renseigné")}\nE-mail : ${String(details.email ?? "Non renseigné")}`;
    } else if (type === "menu_saved") {
      subject = `Menu enregistré — ${event.name}`;
      textBody = `Foyer : ${String(details.household ?? "Non renseigné")}\nParticipant : ${String(details.member ?? "Non renseigné")}`;
    } else {
      const name = String(details.name ?? "").trim().slice(0, 120);
      const email = String(details.email ?? "").trim().slice(0, 254);
      const message = String(details.message ?? "").trim().slice(0, 4000);
      if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !message) {
        return json({ error: "Nom, e-mail valide et message sont obligatoires." }, 400);
      }
      subject = `Message d'un participant — ${event.name}`;
      textBody = `De : ${name}\nE-mail : ${email}\n\n${message}`;
    }

    if (type === "participant_message") {
      const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(forwarded));
      const ipHash = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
      const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const { count, error: countError } = await admin.from("Couz_notifications_log")
        .select("id", { count: "exact", head: true })
        .eq("cousinade_id", event.id).eq("ip_hash", ipHash).gte("created_at", since);
      if (countError) return json({ error: "Contrôle anti-spam indisponible." }, 503);
      if ((count ?? 0) >= 5) return json({ error: "Trop de messages envoyés. Réessayez dans une heure." }, 429);
      const { error: logError } = await admin.from("Couz_notifications_log")
        .insert({ cousinade_id: event.id, ip_hash: ipHash });
      if (logError) return json({ error: "Contrôle anti-spam indisponible." }, 503);
    }

    const html = `<div style="font-family:Arial,sans-serif;white-space:pre-wrap"><h2>${escapeHtml(subject)}</h2><p>${escapeHtml(textBody)}</p></div>`;
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { "Authorization": `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [recipient], subject, text: textBody, html }),
    });
    if (!response.ok) {
      const detail = await response.text();
      console.error("Resend error:", detail);
      return json({ error: "Le fournisseur e-mail a refusé l'envoi." }, 502);
    }
    return json({ ok: true });
  } catch (error) {
    console.error(error);
    return json({ error: "Erreur lors de l'envoi du message." }, 500);
  }
});
