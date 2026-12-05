import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405);

  const url = Deno.env.get('SUPABASE_URL')!;
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) return json({ error: 'Connexion requise.' }, 401);

  // Le client utilisateur vérifie le JWT de l'appelant.
  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) return json({ error: 'Session invalide.' }, 401);

  // Le service role reste uniquement dans l'environnement Edge, jamais dans le site.
  const adminClient = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerProfile, error: profileError } = await adminClient
    .from('profiles').select('role').eq('id', userData.user.id).maybeSingle();
  if (profileError) return json({ error: 'Impossible de vérifier les droits.' }, 500);
  if (!callerProfile || !['admin', 'super_admin'].includes(callerProfile.role)) {
    return json({ error: 'Droits administrateur requis.' }, 403);
  }

  let payload: { email?: string; display_name?: string };
  try { payload = await req.json(); } catch { return json({ error: 'Corps JSON invalide.' }, 400); }
  const email = String(payload.email ?? '').trim().toLowerCase();
  const displayName = String(payload.display_name ?? '').trim().slice(0, 100);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Adresse e-mail invalide.' }, 400);
  if (email === 'maxime@danion.fr') return json({ error: 'Cette adresse est réservée au super-administrateur.' }, 400);

  // Un admin peut créer d'autres admins, mais ne peut jamais attribuer le rôle super_admin.
  // La fonction ne reçoit aucun champ role du navigateur : le rôle créé est toujours 'admin'.

  const { data: created, error: createError } = await adminClient.auth.admin.createUser({
    email,
    password: 'Ping1max',
    email_confirm: true,
    user_metadata: { display_name: displayName || null, must_change_password: true },
  });
  if (createError || !created.user) {
    return json({ error: createError?.message ?? 'Création du compte impossible.' }, 400);
  }

  const { error: roleError } = await adminClient.from('profiles').upsert({
    id: created.user.id,
    email,
    display_name: displayName || null,
    role: 'admin',
    must_change_password: true,
  });
  if (roleError) {
    await adminClient.auth.admin.deleteUser(created.user.id);
    return json({ error: 'Le profil administrateur n’a pas pu être créé.' }, 500);
  }

  return json({
    ok: true,
    email,
    temporary_password: 'Ping1max',
    must_change_password: true,
    message: 'Compte administrateur créé. Le mot de passe devra être changé à la première connexion.',
  }, 201);
});
