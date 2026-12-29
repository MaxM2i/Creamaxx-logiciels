-- Cousinades : visibilité du sondage lieu / onglet menus et stockage des photos.
-- À exécuter dans le SQL Editor du projet Supabase Cousinades.

alter table public."Couz_cousinades"
  add column if not exists menu_enabled boolean not null default true,
  add column if not exists animations_enabled boolean not null default true;

-- Le bucket est public en lecture uniquement. Les dépôts sont effectués par
-- l'Edge Function couz-photo-upload avec service_role après validation du foyer/admin.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('couz-photos', 'couz-photos', true, 12582912,
        array['image/jpeg','image/png','image/webp','image/gif','image/heic','image/heif'])
on conflict (id) do update set public = true, file_size_limit = 12582912,
  allowed_mime_types = excluded.allowed_mime_types;

-- Nouvelle signature avec le réglage d'affichage de l'onglet Menu.
create or replace function public."Couz_modifier_options_evenement"(
  p_cousinade_id uuid,
  p_access_password_enabled boolean,
  p_access_password text,
  p_place_mode text,
  p_place_fixed_id text,
  p_place_options jsonb,
  p_restaurant_finalized boolean,
  p_menu_preview_enabled boolean,
  p_menu_enabled boolean,
  p_animations_enabled boolean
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
