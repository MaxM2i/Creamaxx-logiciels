-- Migration autonome pour les droits administrateur rattachés aux foyers.
-- À exécuter une seule fois dans Supabase > SQL Editor.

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
