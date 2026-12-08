-- Créamaxx Tournoi TT : périmètre des administrateurs et gestion globale du super-admin
-- À exécuter dans Supabase > SQL Editor après mise à jour du site et déploiement
-- de la fonction Edge create-admin mise à jour.

create or replace function public.is_super_admin()
returns boolean
language sql stable security definer set search_path=public,pg_temp
as $$
  select exists (
    select 1 from public.profiles p
    where p.id=auth.uid() and p.role='super_admin'
  );
$$;

create or replace function public.can_manage_tournament(p_tournament_id bigint)
returns boolean
language sql stable security definer set search_path=public,pg_temp
as $$
  select public.is_super_admin() or exists (
    select 1 from public.tournaments t
    where t.id=p_tournament_id and t.created_by=auth.uid()
  );
$$;

-- Un administrateur standard ne peut modifier que ses propres tournois.
-- Le super-admin peut gérer tous les tournois.
drop policy if exists tournaments_admin_insert on public.tournaments;
create policy tournaments_admin_insert
  on public.tournaments for insert to authenticated
  with check (public.is_tournament_admin() and created_by=auth.uid());

drop policy if exists tournaments_admin_update on public.tournaments;
create policy tournaments_admin_update
  on public.tournaments for update to authenticated
  using (public.is_super_admin() or (public.is_tournament_admin() and created_by=auth.uid()))
  with check (public.is_super_admin() or (public.is_tournament_admin() and created_by=auth.uid()));

drop policy if exists entries_admin_update on public.entries;
create policy entries_admin_update
  on public.entries for update to authenticated
  using (public.can_manage_tournament(tournament_id))
  with check (public.can_manage_tournament(tournament_id));

drop policy if exists matches_admin_insert on public.matches;
create policy matches_admin_insert
  on public.matches for insert to authenticated
  with check (public.can_manage_tournament(tournament_id));

-- Le navigateur ne doit pas pouvoir supprimer ou modifier les rôles via profiles.
-- La modification/suppression d'un compte admin passe par la fonction Edge sécurisée.

-- Les fonctions d'arbitrage et de saisie admin respectent aussi le périmètre du tournoi.
create or replace function public.decide_match_score(p_match_id bigint,p_decision text,p_reason text default '')
returns void language plpgsql security definer set search_path=public,pg_temp
as $$
declare m public.matches%rowtype; admin_user boolean;
begin
 if auth.uid() is null then raise exception 'Connexion requise.'; end if;
 select * into m from public.matches where id=p_match_id for update;
 if not found then raise exception 'Rencontre introuvable.'; end if;
 admin_user:=public.can_manage_tournament(m.tournament_id);
 if not admin_user and (auth.uid() not in (m.player_a,m.player_b) or auth.uid()=m.submitted_by) then
   raise exception 'Seul l’adversaire direct peut prendre cette décision.';
 end if;
 if p_decision='confirm' then
   if m.status<>'review' and not (admin_user and m.status='disputed') then raise exception 'Aucun score à valider.'; end if;
   update public.matches set status='confirmed',confirmed_by=auth.uid(),contested_by=null,dispute='',updated_at=now() where id=p_match_id;
 elsif p_decision='contest' then
   if admin_user or m.status<>'review' or length(trim(coalesce(p_reason,'')))=0 then raise exception 'Contestation impossible ou motif manquant.'; end if;
   update public.matches set status='disputed',contested_by=auth.uid(),dispute=left(trim(p_reason),1000),updated_at=now() where id=p_match_id;
 elsif p_decision='reopen' and admin_user then
   update public.matches set status='todo',sets_a=null,sets_b=null,submitted_by=null,confirmed_by=null,contested_by=null,dispute='',updated_at=now() where id=p_match_id;
 else raise exception 'Décision non autorisée.'; end if;
end;
$$;

create or replace function public.admin_set_match_score(p_match_id bigint,p_sets_a integer,p_sets_b integer)
returns void language plpgsql security definer set search_path=public,pg_temp
as $$
declare m public.matches%rowtype;
begin
 if auth.uid() is null then raise exception 'Connexion requise.'; end if;
 select * into m from public.matches where id=p_match_id for update;
 if not found or not public.can_manage_tournament(m.tournament_id) then raise exception 'Droits insuffisants sur ce tournoi.'; end if;
 if p_sets_a not between 0 and 3 or p_sets_b not between 0 and 3 or p_sets_a=p_sets_b or greatest(p_sets_a,p_sets_b)<>3 or least(p_sets_a,p_sets_b)>2 then raise exception 'Score invalide : 3 manches gagnantes.'; end if;
 update public.matches set sets_a=p_sets_a,sets_b=p_sets_b,status='review',submitted_by=auth.uid(),confirmed_by=null,contested_by=null,dispute='',updated_at=now() where id=p_match_id;
end;
$$;
