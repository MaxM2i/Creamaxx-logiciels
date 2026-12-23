-- Migration Cousinade : attribution et lecture des administrateurs familiaux.
-- À exécuter dans Supabase > SQL Editor.
-- La création / mise à jour du compte Auth et du mot de passe reste effectuée
-- par la fonction Edge couz-admin-password (service_role côté serveur uniquement).

create table if not exists public."Couz_admins_famille" (
  id uuid primary key default gen_random_uuid(),
  cousinade_id uuid not null references public."Couz_cousinades"(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create unique index if not exists "Couz_admins_famille_user_cousinade_uidx"
  on public."Couz_admins_famille" (user_id, cousinade_id);
create index if not exists "Couz_admins_famille_cousinade_idx"
  on public."Couz_admins_famille" (cousinade_id);

alter table public."Couz_admins_famille" enable row level security;
grant select on public."Couz_admins_famille" to authenticated;

-- Chaque administrateur familial peut consulter les administrateurs de sa cousinade.
-- L'écriture des rôles est réservée au serveur Edge avec service_role ;
-- le super-admin conserve la gestion SQL/RPC prévue par le projet.
drop policy if exists "Couz_family_admin_read" on public."Couz_admins_famille";
create policy "Couz_family_admin_read" on public."Couz_admins_famille"
for select to authenticated
using (
  user_id = auth.uid()
  or public."Couz_est_admin_global"()
  or public."Couz_est_admin_famille"(cousinade_id)
);

-- Le super-admin garde les droits de gestion directe via les politiques existantes.
drop policy if exists "Couz_family_admin_global_manage" on public."Couz_admins_famille";
create policy "Couz_family_admin_global_manage" on public."Couz_admins_famille"
for all to authenticated
using (public."Couz_est_admin_global"())
with check (public."Couz_est_admin_global"());

-- Vérification : cette requête doit afficher les colonnes attendues.
select column_name, data_type
from information_schema.columns
where table_schema = 'public' and table_name = 'Couz_admins_famille'
order by ordinal_position;
