-- Cousinade multi-familles — tables isolées dans la base Creamaxx
-- Tous les objets créés ici portent le préfixe Couz_. Aucune table existante n'est modifiée.
-- Exécuter dans Supabase > SQL Editor. Ne jamais exposer service_role dans le navigateur.
create extension if not exists pgcrypto;

create table if not exists public."Couz_cousinades" (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  created_at timestamptz not null default now()
);
-- Paramètres propres à chaque cousinade : noms de familles et mode de choix de la date.
alter table public."Couz_cousinades"
  add column if not exists family_names text[] not null default array['Granclement']::text[],
  add column if not exists date_mode text not null default 'poll',
  add column if not exists fixed_date date,
  add column if not exists date_options jsonb not null default '[]'::jsonb;

create table if not exists public."Couz_admins_global" (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public."Couz_admins_famille" (
  id uuid primary key default gen_random_uuid(),
  cousinade_id uuid not null references public."Couz_cousinades"(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (cousinade_id, user_id)
);
create table if not exists public."Couz_foyers" (
  id uuid primary key default gen_random_uuid(),
  cousinade_id uuid not null references public."Couz_cousinades"(id) on delete cascade,
  first_name text not null,
  last_name text not null,
  spouse text not null default '',
  email text not null default '',
  children jsonb not null default '[]'::jsonb,
  photo_url text,
  access_token_hash bytea not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint Couz_foyers_children_is_array check (jsonb_typeof(children) = 'array'),
  unique (cousinade_id, access_token_hash)
);
create index if not exists "Couz_foyers_cousinade_idx" on public."Couz_foyers"(cousinade_id);
create index if not exists "Couz_foyers_email_idx" on public."Couz_foyers"(lower(email));

alter table public."Couz_cousinades" enable row level security;
alter table public."Couz_admins_global" enable row level security;
alter table public."Couz_admins_famille" enable row level security;
alter table public."Couz_foyers" enable row level security;

create or replace function public."Couz_est_admin_global"()
returns boolean language sql stable security definer set search_path = public, extensions, auth
as $$ select exists (select 1 from public."Couz_admins_global" g where g.user_id = auth.uid()); $$;

create or replace function public."Couz_est_admin_famille"(p_cousinade_id uuid)
returns boolean language sql stable security definer set search_path = public, extensions, auth
as $$ select public."Couz_est_admin_global"() or exists (
  select 1 from public."Couz_admins_famille" a
  where a.user_id = auth.uid() and a.cousinade_id = p_cousinade_id
); $$;

revoke all on function public."Couz_est_admin_global"() from public;
revoke all on function public."Couz_est_admin_famille"(uuid) from public;
grant execute on function public."Couz_est_admin_global"() to authenticated;
grant execute on function public."Couz_est_admin_famille"(uuid) to authenticated;

drop policy if exists "Couz_cousinades_read" on public."Couz_cousinades";
create policy "Couz_cousinades_read" on public."Couz_cousinades"
for select to anon, authenticated using (true);
drop policy if exists "Couz_cousinades_global_manage" on public."Couz_cousinades";
create policy "Couz_cousinades_global_manage" on public."Couz_cousinades"
for all to authenticated using (public."Couz_est_admin_global"())
with check (public."Couz_est_admin_global"());

drop policy if exists "Couz_global_admin_self_read" on public."Couz_admins_global";
create policy "Couz_global_admin_self_read" on public."Couz_admins_global"
for select to authenticated using (user_id = auth.uid());
drop policy if exists "Couz_family_admin_read" on public."Couz_admins_famille";
create policy "Couz_family_admin_read" on public."Couz_admins_famille"
for select to authenticated using (
  user_id = auth.uid()
  or public."Couz_est_admin_global"()
  or public."Couz_est_admin_famille"(cousinade_id)
);
drop policy if exists "Couz_family_admin_global_manage" on public."Couz_admins_famille";
create policy "Couz_family_admin_global_manage" on public."Couz_admins_famille"
for all to authenticated using (public."Couz_est_admin_global"())
with check (public."Couz_est_admin_global"());

drop policy if exists "Couz_foyers_admin_manage" on public."Couz_foyers";
create policy "Couz_foyers_admin_manage" on public."Couz_foyers"
for all to authenticated using (public."Couz_est_admin_famille"(cousinade_id))
with check (public."Couz_est_admin_famille"(cousinade_id));

-- Inscription foyer par jeton secret ; aucune lecture publique des lignes.
create or replace function public."Couz_upsert_foyer"(
  p_slug text, p_access_token text, p_first_name text, p_last_name text,
  p_spouse text default '', p_email text default '',
  p_children jsonb default '[]'::jsonb, p_photo_url text default null
)
returns uuid language plpgsql security definer set search_path = public, extensions
as $$
declare v_cousinade_id uuid; v_id uuid; v_hash bytea;
begin
  if p_access_token is null or length(p_access_token) < 40 then raise exception 'Jeton foyer invalide'; end if;
  if nullif(trim(p_first_name), '') is null or nullif(trim(p_last_name), '') is null then raise exception 'Le prénom et le nom sont obligatoires'; end if;
  if p_children is null or jsonb_typeof(p_children) <> 'array' then raise exception 'La liste des enfants doit être un tableau JSON'; end if;
  select id into v_cousinade_id from public."Couz_cousinades" where slug = p_slug;
  if v_cousinade_id is null then raise exception 'Cousinade inconnue'; end if;
  v_hash := digest(p_access_token, 'sha256');
  insert into public."Couz_foyers"(cousinade_id,first_name,last_name,spouse,email,children,photo_url,access_token_hash,updated_at)
  values(v_cousinade_id,trim(p_first_name),trim(p_last_name),coalesce(trim(p_spouse),''),coalesce(trim(p_email),''),p_children,p_photo_url,v_hash,now())
  on conflict(cousinade_id,access_token_hash) do update set
    first_name=excluded.first_name,last_name=excluded.last_name,spouse=excluded.spouse,
    email=excluded.email,children=excluded.children,photo_url=excluded.photo_url,updated_at=now()
  returning id into v_id;
  return v_id;
end; $$;
revoke all on function public."Couz_upsert_foyer"(text,text,text,text,text,text,jsonb,text) from public;
grant execute on function public."Couz_upsert_foyer"(text,text,text,text,text,text,jsonb,text) to anon, authenticated;

-- Attribution d'un admin familial par un admin global ou l'admin de la cousinade cible.
create or replace function public."Couz_attribuer_admin_famille"(p_email text,p_cousinade_id uuid)
returns uuid language plpgsql security definer set search_path = public, extensions, auth
as $$
declare v_user_id uuid;
begin
  if p_cousinade_id is null or not public."Couz_est_admin_famille"(p_cousinade_id) then
    raise exception 'Droits administrateur requis pour cette cousinade';
  end if;
  if nullif(trim(p_email),'') is null then raise exception 'Adresse e-mail obligatoire'; end if;
  select id into v_user_id from auth.users where lower(email)=lower(trim(p_email)) limit 1;
  if v_user_id is null then raise exception 'Aucun utilisateur Auth ne correspond à cet e-mail'; end if;
  insert into public."Couz_admins_famille"(user_id,cousinade_id)
  values(v_user_id,p_cousinade_id) on conflict(user_id,cousinade_id) do nothing;
  return v_user_id;
end; $$;
revoke all on function public."Couz_attribuer_admin_famille"(text,uuid) from public;
grant execute on function public."Couz_attribuer_admin_famille"(text,uuid) to authenticated;

grant usage on schema public to anon, authenticated;
grant select on public."Couz_cousinades" to anon, authenticated;
grant insert,update,delete on public."Couz_cousinades" to authenticated;
grant select on public."Couz_admins_global" to authenticated;
grant select,insert,delete on public."Couz_admins_famille" to authenticated;
grant select,insert,update,delete on public."Couz_foyers" to authenticated;

-- Créer d'abord maxime@danion.fr dans Authentication > Users, puis exécuter ce script.
insert into public."Couz_admins_global"(user_id)
select id from auth.users where lower(email)=lower('maxime@danion.fr')
on conflict(user_id) do nothing;
insert into public."Couz_cousinades"(slug,name)
values('cousinade-2027','Cousinade 2027') on conflict(slug) do nothing;


-- Contenu applicatif complet : menus, votes, paiements, photos, options et paramètres.
-- Journal technique pour limiter les messages publics envoyés à l'organisateur.
create table if not exists public."Couz_notifications_log" (
  id uuid primary key default gen_random_uuid(),
  cousinade_id uuid not null references public."Couz_cousinades"(id) on delete cascade,
  ip_hash text not null,
  created_at timestamptz not null default now()
);
create index if not exists "Couz_notifications_log_rate_idx"
  on public."Couz_notifications_log"(cousinade_id, ip_hash, created_at);
alter table public."Couz_notifications_log" enable row level security;
revoke all on public."Couz_notifications_log" from anon, authenticated;
grant all on public."Couz_notifications_log" to service_role;

create table if not exists public."Couz_contenus" (
  cousinade_id uuid primary key references public."Couz_cousinades"(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public."Couz_contenus" enable row level security;
drop policy if exists "Couz_contenus_admin_read" on public."Couz_contenus";
create policy "Couz_contenus_admin_read" on public."Couz_contenus"
for select to authenticated using (public."Couz_est_admin_famille"(cousinade_id));
drop policy if exists "Couz_contenus_admin_write" on public."Couz_contenus";
create policy "Couz_contenus_admin_write" on public."Couz_contenus"
for all to authenticated using (public."Couz_est_admin_famille"(cousinade_id))
with check (public."Couz_est_admin_famille"(cousinade_id));
grant select,insert,update,delete on public."Couz_contenus" to authenticated;

-- Code secret distinct du jeton technique du foyer.
alter table public."Couz_foyers" add column if not exists access_code_hash bytea;

create or replace function public."Couz_upsert_foyer_v2"(
  p_slug text, p_access_token text, p_first_name text, p_last_name text,
  p_spouse text default '', p_email text default '', p_children jsonb default '[]'::jsonb,
  p_photo_url text default null, p_access_code text default null
) returns uuid
language plpgsql security definer set search_path = public, extensions, auth
as $$
declare v_cousinade_id uuid; v_id uuid; v_hash bytea;
begin
  if p_access_token is null or length(p_access_token) < 40 then raise exception 'Jeton foyer invalide'; end if;
  if p_access_code is null or length(p_access_code) < 8 then raise exception 'Code foyer trop court (8 caractères minimum)'; end if;
  if nullif(trim(p_first_name),'') is null or nullif(trim(p_last_name),'') is null then raise exception 'Prénom et nom obligatoires'; end if;
  if p_children is null or jsonb_typeof(p_children) <> 'array' then raise exception 'Liste des enfants invalide'; end if;
  select id into v_cousinade_id from public."Couz_cousinades" where slug=p_slug;
  if v_cousinade_id is null then raise exception 'Cousinade inconnue'; end if;
  v_hash := digest(p_access_token,'sha256');
  insert into public."Couz_foyers"(cousinade_id,first_name,last_name,spouse,email,children,photo_url,access_token_hash,access_code_hash,updated_at)
  values(v_cousinade_id,trim(p_first_name),trim(p_last_name),coalesce(trim(p_spouse),''),coalesce(trim(p_email),''),p_children,p_photo_url,v_hash,digest(p_access_code,'sha256'),now())
  on conflict(cousinade_id,access_token_hash) do update set
    first_name=excluded.first_name,last_name=excluded.last_name,spouse=excluded.spouse,email=excluded.email,
    children=excluded.children,photo_url=excluded.photo_url,access_code_hash=excluded.access_code_hash,updated_at=now()
  returning id into v_id;
  return v_id;
end; $$;
revoke all on function public."Couz_upsert_foyer_v2"(text,text,text,text,text,text,jsonb,text,text) from public;
grant execute on function public."Couz_upsert_foyer_v2"(text,text,text,text,text,text,jsonb,text,text) to anon,authenticated;

create or replace function public."Couz_connecter_foyer"(p_slug text,p_email text,p_access_code text)
returns jsonb language plpgsql security definer set search_path = public, extensions, auth
as $$
declare v_cousinade uuid; v_row public."Couz_foyers"%rowtype; v_token text; v_payload jsonb;
begin
  select id into v_cousinade from public."Couz_cousinades" where slug=p_slug;
  if v_cousinade is null then raise exception 'Cousinade inconnue'; end if;
  select * into v_row from public."Couz_foyers"
    where cousinade_id=v_cousinade and lower(email)=lower(trim(p_email))
      and access_code_hash=digest(p_access_code,'sha256') limit 1;
  if v_row.id is null then raise exception 'E-mail ou code foyer incorrect'; end if;
  v_token := encode(gen_random_bytes(48),'hex');
  update public."Couz_foyers" set access_token_hash=digest(v_token,'sha256'),updated_at=now() where id=v_row.id;
  select payload into v_payload from public."Couz_contenus" where cousinade_id=v_cousinade;
  return jsonb_build_object(
    'cousinade_id',v_cousinade,'access_token',v_token,
    'foyer',jsonb_build_object('id',v_row.id,'first_name',v_row.first_name,'last_name',v_row.last_name,
      'spouse',v_row.spouse,'email',v_row.email,'children',v_row.children,'photo_url',v_row.photo_url),
    'payload',v_payload
  );
end; $$;
revoke all on function public."Couz_connecter_foyer"(text,text,text) from public;
grant execute on function public."Couz_connecter_foyer"(text,text,text) to anon,authenticated;

-- Reconnexion persistante d'un foyer ayant explicitement choisi « Se souvenir de moi ».
-- Le jeton est un secret aléatoire conservé côté navigateur ; seule son empreinte est stockée ici.
create or replace function public."Couz_reconnecter_foyer"(p_slug text,p_access_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions, auth
as $$
declare v_cousinade uuid; v_row public."Couz_foyers"%rowtype; v_payload jsonb;
begin
  if p_access_token is null or length(p_access_token) < 40 then raise exception 'Session foyer invalide, reconnectez-vous'; end if;
  select id into v_cousinade from public."Couz_cousinades" where slug=p_slug;
  if v_cousinade is null then raise exception 'Cousinade inconnue'; end if;
  select * into v_row from public."Couz_foyers"
    where cousinade_id=v_cousinade and access_token_hash=digest(p_access_token,'sha256') limit 1;
  if v_row.id is null then raise exception 'Session foyer expirée ou invalide, reconnectez-vous'; end if;
  select payload into v_payload from public."Couz_contenus" where cousinade_id=v_cousinade;
  return jsonb_build_object(
    'cousinade_id',v_cousinade,
    'foyer',jsonb_build_object('id',v_row.id,'first_name',v_row.first_name,'last_name',v_row.last_name,
      'spouse',v_row.spouse,'email',v_row.email,'children',v_row.children,'photo_url',v_row.photo_url),
    'payload',v_payload
  );
end; $$;
revoke all on function public."Couz_reconnecter_foyer"(text,text) from public;
grant execute on function public."Couz_reconnecter_foyer"(text,text) to anon,authenticated;


create or replace function public."Couz_sauver_donnees_foyer"(p_slug text,p_access_token text,p_payload jsonb)
returns boolean language plpgsql security definer set search_path = public, extensions, auth
as $$
declare
  v_cousinade uuid; v_foyer uuid; v_notifications jsonb;
  v_old_photos jsonb := '[]'::jsonb; v_new_photos jsonb := '[]'::jsonb; v_input_photos jsonb := '[]'::jsonb;
  v_item jsonb; v_old_item jsonb; v_id text; v_owner text;
begin
  select id into v_cousinade from public."Couz_cousinades" where slug=p_slug;
  if v_cousinade is null then raise exception 'Cousinade inconnue'; end if;
  select id into v_foyer from public."Couz_foyers"
    where cousinade_id=v_cousinade and access_token_hash=digest(p_access_token,'sha256');
  if v_foyer is null then raise exception 'Session foyer invalide, reconnectez-vous'; end if;

  select coalesce(payload->'photos','[]'::jsonb) into v_old_photos
    from public."Couz_contenus" where cousinade_id=v_cousinade;
  v_old_photos := coalesce(v_old_photos,'[]'::jsonb);
  v_input_photos := coalesce(p_payload->'photos','[]'::jsonb);
  if jsonb_typeof(v_input_photos) <> 'array' then raise exception 'Liste de photos invalide'; end if;

  -- Un foyer ne peut retirer que les albums/photos dont il est l'auteur. Comparer à la liste reçue, avant sa normalisation.
  for v_old_item in select value from jsonb_array_elements(v_old_photos) loop
    v_id := v_old_item->>'id';
    if v_id is not null and not exists (
      select 1 from jsonb_array_elements(v_input_photos) n(value) where n.value->>'id'=v_id
    ) then
      v_owner := v_old_item->>'household_id';
      if v_owner is distinct from v_foyer::text then
        raise exception 'Suppression refusée : cette photo appartient à un autre foyer';
      end if;
    end if;
  end loop;

  -- L'auteur des photos existantes est conservé depuis la base (jamais depuis le navigateur).
  -- Toute nouvelle photo ajoutée par cette RPC est attribuée au foyer authentifié.
  v_new_photos := '[]'::jsonb;
  for v_item in select value from jsonb_array_elements(v_input_photos) loop
    v_id := v_item->>'id';
    select value into v_old_item from jsonb_array_elements(v_old_photos) old(value)
      where old.value->>'id'=v_id limit 1;
    if v_old_item is not null then
      v_item := jsonb_set(v_item,'{household_id}',coalesce(v_old_item->'household_id','null'::jsonb),true);
      v_item := jsonb_set(v_item,'{who}',coalesce(v_old_item->'who','"Anonyme"'::jsonb),true);
    else
      v_item := jsonb_set(v_item,'{household_id}',to_jsonb(v_foyer::text),true);
    end if;
    v_new_photos := v_new_photos || jsonb_build_array(v_item);
  end loop;

  select payload->'notifications' into v_notifications
    from public."Couz_contenus" where cousinade_id=v_cousinade;
  insert into public."Couz_contenus"(cousinade_id,payload,updated_at)
  values(v_cousinade,p_payload || jsonb_build_object('photos',v_new_photos,'notifications',coalesce(v_notifications,p_payload->'notifications','{}'::jsonb)),now())
  on conflict(cousinade_id) do update set payload=excluded.payload,updated_at=now();
  insert into public."Couz_menus"(cousinade_id,payload,updated_at) values(v_cousinade,coalesce(p_payload->'menu','{}'::jsonb),now())
    on conflict(cousinade_id) do update set payload=excluded.payload,updated_at=now();
  insert into public."Couz_votes"(cousinade_id,payload,updated_at) values(v_cousinade,jsonb_build_object('poll',coalesce(p_payload->'poll','{}'::jsonb),'votes',coalesce(p_payload->'votes','{}'::jsonb)),now())
    on conflict(cousinade_id) do update set payload=excluded.payload,updated_at=now();
  insert into public."Couz_paiements"(cousinade_id,payload,updated_at) values(v_cousinade,coalesce(p_payload->'payments','{}'::jsonb),now())
    on conflict(cousinade_id) do update set payload=excluded.payload,updated_at=now();
  insert into public."Couz_photos"(cousinade_id,payload,updated_at) values(v_cousinade,v_new_photos,now())
    on conflict(cousinade_id) do update set payload=excluded.payload,updated_at=now();
  insert into public."Couz_parametres"(cousinade_id,payload,updated_at) values(v_cousinade,jsonb_build_object('event',coalesce(p_payload->'event','{}'::jsonb),'options',coalesce(p_payload->'options','[]'::jsonb)),now())
    on conflict(cousinade_id) do update set payload=excluded.payload,updated_at=now();
  return true;
end; $$;
revoke all on function public."Couz_sauver_donnees_foyer"(text,text,jsonb) from public;
grant execute on function public."Couz_sauver_donnees_foyer"(text,text,jsonb) to anon,authenticated;


-- Tables métier dédiées : les contenus sont isolés par cousinade.
create table if not exists public."Couz_menus" (
  cousinade_id uuid primary key references public."Couz_cousinades"(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now()
);
create table if not exists public."Couz_votes" (
  cousinade_id uuid primary key references public."Couz_cousinades"(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now()
);
create table if not exists public."Couz_paiements" (
  cousinade_id uuid primary key references public."Couz_cousinades"(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now()
);
create table if not exists public."Couz_photos" (
  cousinade_id uuid primary key references public."Couz_cousinades"(id) on delete cascade,
  payload jsonb not null default '[]'::jsonb, updated_at timestamptz not null default now()
);
create table if not exists public."Couz_parametres" (
  cousinade_id uuid primary key references public."Couz_cousinades"(id) on delete cascade,
  payload jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now()
);
do $$
declare t text;
begin
  foreach t in array array['Couz_menus','Couz_votes','Couz_paiements','Couz_photos','Couz_parametres'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_read', t);
    execute format('create policy %I on public.%I for select to authenticated using (public."Couz_est_admin_famille"(cousinade_id))', t || '_admin_read', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin_write', t);
    execute format('create policy %I on public.%I for all to authenticated using (public."Couz_est_admin_famille"(cousinade_id)) with check (public."Couz_est_admin_famille"(cousinade_id))', t || '_admin_write', t);
    execute format('grant select,insert,update,delete on public.%I to authenticated', t);
  end loop;
end $$;


-- Permet à un administrateur familial de choisir une date fixe ou un sondage.
-- L'autorisation est vérifiée côté base : un admin ne peut modifier que sa cousinade.
create or replace function public."Couz_modifier_choix_date"(
  p_cousinade_id uuid,
  p_date_mode text,
  p_fixed_date date,
  p_date_options jsonb
)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentification requise.';
  end if;

  if not (
    exists (select 1 from public."Couz_admins_global" g where g.user_id = auth.uid())
    or exists (
      select 1 from public."Couz_admins_famille" a
      where a.user_id = auth.uid() and a.cousinade_id = p_cousinade_id
    )
  ) then
    raise exception 'Vous ne pouvez pas modifier cette cousinade.';
  end if;

  if p_date_mode not in ('fixed', 'poll') then
    raise exception 'Mode de date invalide.';
  end if;

  if p_date_mode = 'fixed' and p_fixed_date is null then
    raise exception 'Une date définitive est obligatoire.';
  end if;

  if p_date_mode = 'poll' and (
    p_date_options is null
    or jsonb_typeof(p_date_options) <> 'array'
    or jsonb_array_length(p_date_options) < 2
  ) then
    raise exception 'Le sondage doit proposer au moins deux dates.';
  end if;

  update public."Couz_cousinades"
  set date_mode = p_date_mode,
      fixed_date = case when p_date_mode = 'fixed' then p_fixed_date else null end,
      date_options = case when p_date_mode = 'poll' then p_date_options else '[]'::jsonb end
  where id = p_cousinade_id;

  if not found then
    raise exception 'Cousinade introuvable.';
  end if;
end;
$$;

revoke all on function public."Couz_modifier_choix_date"(uuid, text, date, jsonb) from public;
grant execute on function public."Couz_modifier_choix_date"(uuid, text, date, jsonb) to authenticated;


-- Invitations administrateur via Supabase Auth :
-- le droit est attribué immédiatement si le compte existe, sinon à la création du compte.
create table if not exists public."Couz_admin_invitations" (
  id uuid primary key default gen_random_uuid(),
  cousinade_id uuid not null references public."Couz_cousinades"(id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);
create unique index if not exists "Couz_admin_invitations_email_idx" on public."Couz_admin_invitations"(cousinade_id, lower(email));
alter table public."Couz_admin_invitations" enable row level security;
revoke all on public."Couz_admin_invitations" from anon, authenticated;

create or replace function public."Couz_inviter_admin_famille"(p_email text, p_cousinade_id uuid)
returns boolean language plpgsql security definer set search_path = public, extensions, auth
as $$
declare v_user_id uuid; v_email text;
begin
  if p_cousinade_id is null or not public."Couz_est_admin_famille"(p_cousinade_id) then
    raise exception 'Droits administrateur requis pour cette cousinade';
  end if;
  v_email := lower(trim(coalesce(p_email,'')));
  if v_email = '' or v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Adresse e-mail invalide';
  end if;
  select id into v_user_id from auth.users where lower(email)=v_email limit 1;
  if v_user_id is not null then
    insert into public."Couz_admins_famille"(user_id,cousinade_id)
    values(v_user_id,p_cousinade_id) on conflict(user_id,cousinade_id) do nothing;
  else
    insert into public."Couz_admin_invitations"(cousinade_id,email)
    values(p_cousinade_id,v_email)
    on conflict (cousinade_id, (lower(email))) do update set created_at=now();
  end if;
  return true;
end; $$;
revoke all on function public."Couz_inviter_admin_famille"(text,uuid) from public;
grant execute on function public."Couz_inviter_admin_famille"(text,uuid) to authenticated;

create or replace function public."Couz_activer_admin_invite"()
returns trigger language plpgsql security definer set search_path = public, auth
as $$
begin
  if new.email is not null then
    insert into public."Couz_admins_famille"(user_id,cousinade_id)
    select new.id, i.cousinade_id
    from public."Couz_admin_invitations" i
    where lower(i.email)=lower(new.email)
    on conflict(user_id,cousinade_id) do nothing;
    delete from public."Couz_admin_invitations" where lower(email)=lower(new.email);
  end if;
  return new;
end; $$;
drop trigger if exists "Couz_auth_user_admin_invite" on auth.users;
create trigger "Couz_auth_user_admin_invite"
after insert on auth.users
for each row execute function public."Couz_activer_admin_invite"();


-- Liste des administrateurs de la cousinade active (e-mails issus de Supabase Auth).
-- Accessible uniquement au super-admin ou à un admin familial de la cousinade concernée.
create or replace function public."Couz_lister_admins_famille"(p_cousinade_id uuid)
returns table(email text, role text)
language plpgsql stable security definer set search_path = public, auth
as $$
begin
  if p_cousinade_id is null or not public."Couz_est_admin_famille"(p_cousinade_id) then
    raise exception 'Droits administrateur requis pour cette cousinade';
  end if;
  return query
    select u.email::text, 'global'::text
    from public."Couz_admins_global" g join auth.users u on u.id = g.user_id
    union
    select u.email::text, 'family'::text
    from public."Couz_admins_famille" a join auth.users u on u.id = a.user_id
    where a.cousinade_id = p_cousinade_id
    order by 1;
end; $$;
revoke all on function public."Couz_lister_admins_famille"(uuid) from public;
grant execute on function public."Couz_lister_admins_famille"(uuid) to authenticated;

-- Retrait d'un administrateur familial : réservé au super-administrateur.
-- Le compte Auth est conservé ; seul son rôle pour la cousinade cible est retiré.
create or replace function public."Couz_supprimer_admin_famille"(p_email text, p_cousinade_id uuid)
returns boolean
language plpgsql security definer set search_path = public, auth
as $$
declare v_user_id uuid; v_email text;
begin
  if not public."Couz_est_admin_global"() then
    raise exception 'Seul le super-administrateur peut supprimer un administrateur familial';
  end if;
  if p_cousinade_id is null then raise exception 'Cousinade obligatoire'; end if;
  v_email := lower(trim(coalesce(p_email,'')));
  if v_email = '' then raise exception 'Adresse e-mail obligatoire'; end if;
  select id into v_user_id from auth.users where lower(email) = v_email limit 1;
  if v_user_id is not null then
    delete from public."Couz_admins_famille"
    where user_id = v_user_id and cousinade_id = p_cousinade_id;
  end if;
  delete from public."Couz_admin_invitations"
  where cousinade_id = p_cousinade_id and lower(email) = v_email;
  return true;
end; $$;
revoke all on function public."Couz_supprimer_admin_famille"(text,uuid) from public;
grant execute on function public."Couz_supprimer_admin_famille"(text,uuid) to authenticated;


-- Messagerie interne participant -> administrateurs (aucun e-mail envoyé).
create table if not exists public."Couz_messages_organisateur" (
  id uuid primary key default gen_random_uuid(),
  cousinade_id uuid not null references public."Couz_cousinades"(id) on delete cascade,
  sender_name text not null,
  sender_email text not null,
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
alter table public."Couz_messages_organisateur" enable row level security;
revoke all on public."Couz_messages_organisateur" from anon, authenticated;

create or replace function public."Couz_envoyer_message_organisateur"(
  p_slug text, p_name text, p_email text, p_message text
) returns uuid
language plpgsql security definer set search_path = public
as $$
declare v_cousinade uuid; v_id uuid;
begin
  select id into v_cousinade from public."Couz_cousinades" where slug = p_slug limit 1;
  if v_cousinade is null then raise exception 'Cousinade introuvable'; end if;
  if length(trim(coalesce(p_name,''))) < 2 or position('@' in coalesce(p_email,'')) < 2
     or length(trim(coalesce(p_message,''))) < 3 then raise exception 'Informations du message incomplètes'; end if;
  insert into public."Couz_messages_organisateur"(cousinade_id,sender_name,sender_email,message)
  values(v_cousinade,left(trim(p_name),160),left(trim(p_email),254),left(trim(p_message),4000))
  returning id into v_id;
  return v_id;
end; $$;
revoke all on function public."Couz_envoyer_message_organisateur"(text,text,text,text) from public;
grant execute on function public."Couz_envoyer_message_organisateur"(text,text,text,text) to anon, authenticated;

create or replace function public."Couz_lister_messages_organisateur"(p_cousinade_id uuid)
returns table(id uuid,sender_name text,sender_email text,message text,created_at timestamptz,read_at timestamptz)
language plpgsql security definer set search_path = public
as $$
begin
  if not (public."Couz_est_admin_global"() or exists (
    select 1 from public."Couz_admins_famille" a
    where a.user_id = auth.uid() and a.cousinade_id = p_cousinade_id
  )) then raise exception 'Accès administrateur requis'; end if;
  return query select m.id,m.sender_name,m.sender_email,m.message,m.created_at,m.read_at
  from public."Couz_messages_organisateur" m where m.cousinade_id=p_cousinade_id
  order by m.created_at desc limit 100;
end; $$;
revoke all on function public."Couz_lister_messages_organisateur"(uuid) from public;
grant execute on function public."Couz_lister_messages_organisateur"(uuid) to authenticated;

create or replace function public."Couz_marquer_message_lu"(p_message_id uuid)
returns boolean language plpgsql security definer set search_path = public
as $$
declare v_cousinade uuid;
begin
  select cousinade_id into v_cousinade from public."Couz_messages_organisateur" where id=p_message_id;
  if v_cousinade is null then return false; end if;
  if not (public."Couz_est_admin_global"() or exists (
    select 1 from public."Couz_admins_famille" a
    where a.user_id=auth.uid() and a.cousinade_id=v_cousinade
  )) then raise exception 'Accès administrateur requis'; end if;
  update public."Couz_messages_organisateur" set read_at=coalesce(read_at,now()) where id=p_message_id;
  return true;
end; $$;
revoke all on function public."Couz_marquer_message_lu"(uuid) from public;
grant execute on function public."Couz_marquer_message_lu"(uuid) to authenticated;


-- Simplification des administrateurs familiaux : rattachement direct à un foyer.
-- Le foyer garde son code secret ; l'identité Auth technique est créée à la première connexion admin.
alter table public."Couz_admins_famille" alter column user_id drop not null;
alter table public."Couz_admins_famille" add column if not exists foyer_id uuid references public."Couz_foyers"(id) on delete cascade;
create unique index if not exists "Couz_admins_famille_foyer_unique"
  on public."Couz_admins_famille"(cousinade_id, foyer_id) where foyer_id is not null;

create table if not exists public."Couz_foyer_auth" (
  foyer_id uuid primary key references public."Couz_foyers"(id) on delete cascade,
  user_id uuid not null unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public."Couz_foyer_auth" enable row level security;
revoke all on public."Couz_foyer_auth" from anon, authenticated;
grant select, insert, update, delete on public."Couz_foyer_auth" to service_role;

create or replace function public."Couz_est_admin_famille"(p_cousinade_id uuid)
returns boolean language sql stable security definer set search_path = public, extensions, auth
as $$ select public."Couz_est_admin_global"() or exists (
  select 1 from public."Couz_admins_famille" a
  left join public."Couz_foyer_auth" fa on fa.foyer_id = a.foyer_id
  where a.cousinade_id = p_cousinade_id and (a.user_id = auth.uid() or fa.user_id = auth.uid())
); $$;

create or replace function public."Couz_definir_admin_foyer"(p_foyer_id uuid, p_enabled boolean)
returns boolean language plpgsql security definer set search_path = public, auth
as $$
declare v_cousinade uuid; v_user_id uuid;
begin
  select cousinade_id into v_cousinade from public."Couz_foyers" where id = p_foyer_id;
  if v_cousinade is null then raise exception 'Foyer introuvable'; end if;
  if not public."Couz_est_admin_famille"(v_cousinade) then raise exception 'Droits administrateur requis'; end if;
  if p_enabled then
    select user_id into v_user_id from public."Couz_foyer_auth" where foyer_id = p_foyer_id;
    insert into public."Couz_admins_famille"(cousinade_id,user_id,foyer_id)
    values(v_cousinade,v_user_id,p_foyer_id)
    on conflict (cousinade_id,foyer_id) where foyer_id is not null do nothing;
  else
    delete from public."Couz_admins_famille" where cousinade_id = v_cousinade and foyer_id = p_foyer_id;
  end if;
  return true;
end; $$;
revoke all on function public."Couz_definir_admin_foyer"(uuid,boolean) from public;
grant execute on function public."Couz_definir_admin_foyer"(uuid,boolean) to authenticated;

-- Recherche ciblée d'un compte Auth par e-mail, exposée uniquement au rôle serveur.
create or replace function public."Couz_auth_user_id_by_email"(p_email text)
returns uuid language sql stable security definer set search_path = auth, public
as $$ select id from auth.users where lower(email) = lower(trim(p_email)) limit 1; $$;
revoke all on function public."Couz_auth_user_id_by_email"(text) from public, anon, authenticated;
grant execute on function public."Couz_auth_user_id_by_email"(text) to service_role;

-- Privilèges serveur requis par couz-household-auth (aucune clé service_role côté navigateur).
GRANT USAGE ON SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public."Couz_admins_famille" TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public."Couz_foyer_auth" TO service_role;
GRANT SELECT ON public."Couz_cousinades" TO service_role;


-- Afficher l'e-mail réel du foyer dans la liste des admins, jamais l'adresse technique Auth.
create or replace function public."Couz_lister_admins_famille"(p_cousinade_id uuid)
returns table(email text, role text)
language plpgsql stable security definer set search_path = public, auth
as $$
begin
  if p_cousinade_id is null or not public."Couz_est_admin_famille"(p_cousinade_id) then
    raise exception 'Droits administrateur requis pour cette cousinade';
  end if;
  return query
    select coalesce(f.email, u.email::text), 'family'::text
    from public."Couz_admins_famille" a
    left join public."Couz_foyers" f on f.id = a.foyer_id
    left join auth.users u on u.id = a.user_id
    where a.cousinade_id = p_cousinade_id and coalesce(f.email, u.email::text) is not null
    union
    select u.email::text, 'global'::text
    from public."Couz_admins_global" g join auth.users u on u.id = g.user_id
    order by 1;
end; $$;
revoke all on function public."Couz_lister_admins_famille"(uuid) from public;
grant execute on function public."Couz_lister_admins_famille"(uuid) to authenticated;


-- Options de parcours public et de choix du lieu pour chaque cousinade.
alter table public."Couz_cousinades"
  add column if not exists access_password_enabled boolean not null default true,
  add column if not exists place_mode text not null default 'poll',
  add column if not exists place_fixed_id text,
  add column if not exists place_options jsonb not null default '[]'::jsonb,
  add column if not exists restaurant_finalized boolean not null default true,
  add column if not exists menu_preview_enabled boolean not null default false,
  add column if not exists menu_enabled boolean not null default true,
  add column if not exists animations_enabled boolean not null default true;

-- Hash privé du mot de passe général : ne pas le placer dans Couz_cousinades,
-- dont les paramètres descriptifs sont lisibles publiquement.
create table if not exists public."Couz_acces_cousinade" (
  cousinade_id uuid primary key references public."Couz_cousinades"(id) on delete cascade,
  password_hash text not null,
  updated_at timestamptz not null default now()
);
alter table public."Couz_acces_cousinade" enable row level security;
revoke all on public."Couz_acces_cousinade" from anon, authenticated;

create or replace function public."Couz_modifier_options_evenement"(
  p_cousinade_id uuid,
  p_access_password_enabled boolean,
  p_access_password text,
  p_place_mode text,
  p_place_fixed_id text,
  p_place_options jsonb,
  p_restaurant_finalized boolean,
  p_menu_preview_enabled boolean,
  p_menu_enabled boolean default true,
  p_animations_enabled boolean default true
) returns void language plpgsql security definer set search_path = public, extensions, auth
as $$
begin
  if not public."Couz_est_admin_famille"(p_cousinade_id) then
    raise exception 'Vous ne pouvez pas modifier cette cousinade.';
  end if;
  if p_place_mode not in ('poll','fixed') then raise exception 'Mode de lieu invalide.'; end if;
  if p_place_options is null or jsonb_typeof(p_place_options) <> 'array' then raise exception 'Les propositions de lieux doivent être un tableau JSON.'; end if;
  if p_place_mode = 'fixed' and (p_place_fixed_id is null or not exists (
    select 1 from jsonb_array_elements(p_place_options) o where o->>'id'=p_place_fixed_id
  )) then raise exception 'Sélectionnez un lieu présent dans les propositions.'; end if;
  if coalesce(p_access_password_enabled,true) and nullif(p_access_password,'') is null and not exists (select 1 from public."Couz_acces_cousinade" where cousinade_id=p_cousinade_id) then
    raise exception 'Un mot de passe doit être défini lorsque la protection est activée.';
  end if;
  update public."Couz_cousinades" set
    access_password_enabled = coalesce(p_access_password_enabled,true),
    place_mode = p_place_mode,
    place_fixed_id = case when p_place_mode='fixed' then p_place_fixed_id else null end,
    place_options = p_place_options,
    restaurant_finalized = coalesce(p_restaurant_finalized,false),
    menu_preview_enabled = coalesce(p_menu_preview_enabled,false),
    menu_enabled = coalesce(p_menu_enabled,true),
    animations_enabled = coalesce(p_animations_enabled,true)
  where id=p_cousinade_id;
  if not found then raise exception 'Cousinade introuvable.'; end if;
  if coalesce(p_access_password_enabled,true) and nullif(p_access_password,'') is not null then
    insert into public."Couz_acces_cousinade"(cousinade_id,password_hash,updated_at)
    values(p_cousinade_id,crypt(p_access_password,gen_salt('bf')),now())
    on conflict(cousinade_id) do update set password_hash=excluded.password_hash,updated_at=now();
  end if;
end; $$;
revoke all on function public."Couz_modifier_options_evenement"(uuid,boolean,text,text,text,jsonb,boolean,boolean,boolean,boolean) from public;
grant execute on function public."Couz_modifier_options_evenement"(uuid,boolean,text,text,text,jsonb,boolean,boolean,boolean,boolean) to authenticated;

-- Migration des mots de passe existants vers la table privée.
insert into public."Couz_acces_cousinade"(cousinade_id,password_hash,updated_at)
select c.id,crypt(cn.payload #>> '{event,password}',gen_salt('bf')),now()
from public."Couz_cousinades" c
join public."Couz_contenus" cn on cn.cousinade_id=c.id
where nullif(cn.payload #>> '{event,password}','') is not null
on conflict(cousinade_id) do nothing;

create or replace function public."Couz_verifier_acces_cousinade"(p_slug text,p_password text)
returns boolean language sql stable security definer set search_path = public, extensions
as $$
  select exists (
    select 1 from public."Couz_cousinades" c
    where c.slug=p_slug and c.access_password_enabled=true
      and exists (select 1 from public."Couz_acces_cousinade" a
        where a.cousinade_id=c.id and a.password_hash=crypt(coalesce(p_password,''),a.password_hash))
  );
$$;
revoke all on function public."Couz_verifier_acces_cousinade"(text,text) from public;
grant execute on function public."Couz_verifier_acces_cousinade"(text,text) to anon,authenticated;
