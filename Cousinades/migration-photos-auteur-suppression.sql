-- Migration Cousinades : attribution des photos et contrôle des suppressions par auteur.
-- À exécuter dans Supabase SQL Editor après sauvegarde.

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
