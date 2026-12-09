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
returns boolean language sql stable security definer set search_path = public, auth
as $$ select exists (select 1 from public."Couz_admins_global" g where g.user_id = auth.uid()); $$;

create or replace function public."Couz_est_admin_famille"(p_cousinade_id uuid)
returns boolean language sql stable security definer set search_path = public, auth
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
for select to authenticated using (user_id = auth.uid() or public."Couz_est_admin_global"());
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

-- Attribution d'un admin familial par le seul administrateur global.
create or replace function public."Couz_attribuer_admin_famille"(p_email text,p_cousinade_id uuid)
returns uuid language plpgsql security definer set search_path = public, auth
as $$
declare v_user_id uuid;
begin
  if not public."Couz_est_admin_global"() then raise exception 'Droits administrateur global requis'; end if;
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
