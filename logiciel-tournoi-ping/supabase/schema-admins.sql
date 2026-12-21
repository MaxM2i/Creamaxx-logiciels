-- À exécuter dans Supabase > SQL Editor.
-- Crée le profil lié à chaque compte Auth et les rôles sécurisés.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  display_name text,
  role text not null default 'player' check (role in ('player','admin','super_admin')),
  must_change_password boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Chaque utilisateur peut lire son propre profil. Aucun utilisateur ne peut
-- modifier son rôle ou son indicateur de changement de mot de passe via le client.
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select to authenticated using (auth.uid() = id);

-- Pas de policy INSERT/UPDATE/DELETE côté navigateur : les opérations sensibles
-- sont réservées au service role dans les Edge Functions / SQL Editor.

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name, role, must_change_password)
  values (
    new.id,
    coalesce(new.email, ''),
    nullif(new.raw_user_meta_data ->> 'display_name', ''),
    'player',
    coalesce((new.raw_user_meta_data ->> 'must_change_password')::boolean, false)
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
after insert on auth.users
for each row execute procedure public.handle_new_auth_user();

-- La première création du compte super-admin se fait dans Supabase Auth.
-- Ensuite, exécuter la commande UPDATE fournie dans INSTALLATION-SUPABASE.md.

