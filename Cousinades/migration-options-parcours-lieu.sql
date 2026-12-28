-- Migration à exécuter dans Supabase SQL Editor pour les cousinades déjà installées.
-- Tous les objets sont préfixés Couz_ ; aucune table Creamaxx existante n'est touchée.
alter table public."Couz_cousinades"
  add column if not exists access_password_enabled boolean not null default true,
  add column if not exists place_mode text not null default 'poll',
  add column if not exists place_fixed_id text,
  add column if not exists place_options jsonb not null default '[]'::jsonb,
  add column if not exists restaurant_finalized boolean not null default true,
  add column if not exists menu_preview_enabled boolean not null default false;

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
  p_menu_preview_enabled boolean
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
    menu_preview_enabled = coalesce(p_menu_preview_enabled,false)
  where id=p_cousinade_id;
  if not found then raise exception 'Cousinade introuvable.'; end if;
  if coalesce(p_access_password_enabled,true) and nullif(p_access_password,'') is not null then
    insert into public."Couz_acces_cousinade"(cousinade_id,password_hash,updated_at)
    values(p_cousinade_id,crypt(p_access_password,gen_salt('bf')),now())
    on conflict(cousinade_id) do update set password_hash=excluded.password_hash,updated_at=now();
  end if;
end; $$;
revoke all on function public."Couz_modifier_options_evenement"(uuid,boolean,text,text,text,jsonb,boolean,boolean) from public;
grant execute on function public."Couz_modifier_options_evenement"(uuid,boolean,text,text,text,jsonb,boolean,boolean) to authenticated;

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
