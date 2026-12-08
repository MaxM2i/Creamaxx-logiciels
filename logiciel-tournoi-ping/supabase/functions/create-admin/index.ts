
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return json({ error: 'Méthode non autorisée.' }, 405);
  }

  let stage = 'initialisation';

  try {
    // Vérification des variables d'environnement
    stage = 'configuration';

    const url = Deno.env.get('SUPABASE_URL');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!url || !anonKey || !serviceKey) {
      console.error('Configuration incomplète :', {
        url: !!url,
        anonKey: !!anonKey,
        serviceKey: !!serviceKey,
      });
      return json({ error: 'Configuration Supabase incomplète.' }, 500);
    }

    // Vérification de la session de l'appelant
    stage = 'authentification';

    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader.startsWith('Bearer ')) {
      return json({ error: 'Connexion requise.' }, 401);
    }

    const token = authHeader.slice(7);

    const userClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: userData, error: userError } =
      await userClient.auth.getUser(token);

    if (userError || !userData.user) {
      console.error('Erreur authentification :', userError?.message);
      return json({ error: 'Session invalide.' }, 401);
    }

    // Client privilégié, uniquement côté serveur
    const adminClient = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    // Vérification du rôle
    stage = 'verification_role';

    const { data: callerProfile, error: profileError } =
      await adminClient
        .from('profiles')
        .select('role')
        .eq('id', userData.user.id)
        .maybeSingle();

    if (profileError) {
      console.error('Erreur profil :', profileError);
      return json({
        error: 'Impossible de vérifier les droits.',
        stage,
      }, 500);
    }

    if (!callerProfile ||
        !['admin', 'super_admin'].includes(callerProfile.role)) {
      return json({ error: 'Droits administrateur requis.' }, 403);
    }

    // Lecture des données
    stage = 'lecture_donnees';

    let payload: { email?: string; display_name?: string };

    try {
      payload = await req.json();
    } catch {
      return json({ error: 'Corps JSON invalide.' }, 400);
    }

    const operation = String((payload as any).operation ?? 'create');
    if (operation === 'update' || operation === 'delete') {
      if (callerProfile.role !== 'super_admin') {
        return json({ error: 'Seul le super-administrateur peut modifier ou supprimer les administrateurs.' }, 403);
      }
      const targetId = String((payload as any).id ?? '');
      if (!targetId || targetId === userData.user.id) {
        return json({ error: 'Compte cible invalide.' }, 400);
      }
      const { data: target, error: targetError } = await adminClient
        .from('profiles').select('id,role').eq('id', targetId).maybeSingle();
      if (targetError || !target || target.role !== 'admin') {
        return json({ error: 'Seul un compte administrateur standard peut être modifié ou supprimé.' }, 404);
      }
      if (operation === 'delete') {
        const { error: deleteError } = await adminClient.auth.admin.deleteUser(targetId);
        if (deleteError) return json({ error: deleteError.message }, 400);
        return json({ ok: true, message: 'Compte administrateur supprimé.' });
      }
      const email = String((payload as any).email ?? '').trim().toLowerCase();
      const displayName = String((payload as any).display_name ?? '').trim().slice(0, 100);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return json({ error: 'Adresse e-mail invalide.' }, 400);
      }
      const { error: authUpdateError } = await adminClient.auth.admin.updateUserById(targetId, {
        email,
        user_metadata: { display_name: displayName || null },
      });
      if (authUpdateError) return json({ error: authUpdateError.message }, 400);
      const { error: profileUpdateError } = await adminClient.from('profiles')
        .update({ email, display_name: displayName || null }).eq('id', targetId);
      if (profileUpdateError) return json({ error: 'Compte Auth modifié, mais profil non synchronisé : ' + profileUpdateError.message }, 500);
      return json({ ok: true, message: 'Compte administrateur modifié.' });
    }

    const email = String(payload.email ?? '').trim().toLowerCase();
    const displayName = String(payload.display_name ?? '').trim().slice(0, 100);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: 'Adresse e-mail invalide.' }, 400);
    }

    if (email === 'maxime@danion.fr') {
      return json({
        error: 'Cette adresse est réservée au super-administrateur.',
      }, 400);
    }

    // Création du compte
    stage = 'creation_compte';

    const { data: created, error: createError } =
      await adminClient.auth.admin.createUser({
        email,
        password: 'Ping1max',
        email_confirm: true,
        user_metadata: {
          display_name: displayName || null,
          must_change_password: true,
        },
      });

    if (createError || !created.user) {
      console.error('Erreur création utilisateur :', createError);
      return json({
        error: createError?.message ?? 'Création impossible.',
        stage,
      }, 400);
    }

    // Attribution du rôle administrateur
    stage = 'attribution_role';

    const { error: roleError } = await adminClient
      .from('profiles')
      .upsert({
        id: created.user.id,
        email,
        display_name: displayName || null,
        role: 'admin',
        must_change_password: true,
      });

    if (roleError) {
      console.error('Erreur attribution rôle :', roleError);

      await adminClient.auth.admin.deleteUser(created.user.id);

      return json({
        error: 'Impossible de créer le profil administrateur.',
        stage,
      }, 500);
    }

    return json({
      ok: true,
      email,
      temporary_password: 'Ping1max',
      must_change_password: true,
      message: 'Compte administrateur créé.',
    }, 201);

  } catch (error) {
    console.error('Erreur create-admin :', {
      stage,
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });

    return json({
      error: 'Une erreur serveur est survenue.',
      stage,
    }, 500);
  }
});
