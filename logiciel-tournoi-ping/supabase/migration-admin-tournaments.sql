-- Créamaxx Tournoi TT : suivi du créateur des tournois
-- À exécuter une seule fois dans Supabase > SQL Editor.
alter table public.tournaments
  add column if not exists created_by uuid references public.profiles(id) on delete set null;

create index if not exists tournaments_created_by_idx
  on public.tournaments(created_by);

grant select, insert, update on public.tournaments to authenticated;

-- Empêche un administrateur d'attribuer un tournoi à un autre compte.
drop policy if exists tournaments_admin_insert on public.tournaments;
create policy tournaments_admin_insert
  on public.tournaments
  for insert
  to authenticated
  with check (
    public.is_tournament_admin()
    and created_by = auth.uid()
  );
