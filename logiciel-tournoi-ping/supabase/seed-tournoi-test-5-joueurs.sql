-- Créamaxx Tournoi TT — peuplement du tournoi de test
-- À exécuter dans Supabase > SQL Editor APRÈS avoir créé le tournoi "test"
-- et après vous y être inscrit avec votre compte joueur.
--
-- Ce script :
--   * cible le tournoi id=1 nommé "test" (visible sur la capture fournie) ;
--   * conserve le joueur déjà inscrit (votre compte) ;
--   * crée 5 comptes fictifs + leurs profils ;
--   * approuve les 6 inscriptions ;
--   * crée 2 poules de 3 joueurs et les 6 rencontres de poule ;
--   * laisse tous les scores vides (todo), que l'administrateur pourra saisir.
--
-- Comptes fictifs : identifiants de connexion non nécessaires pour le test admin.
-- Si vous souhaitez aussi tester une connexion joueur, mot de passe commun :
-- DemoPing2026!

do $$
declare
    v_tournament_id bigint;
    v_current_player uuid;
    v_ids uuid[] := array[
      'a1000000-0000-4000-8000-000000000001'::uuid,
      'a1000000-0000-4000-8000-000000000002'::uuid,
      'a1000000-0000-4000-8000-000000000003'::uuid,
      'a1000000-0000-4000-8000-000000000004'::uuid,
      'a1000000-0000-4000-8000-000000000005'::uuid
    ];
    v_names text[] := array[
      'Camille Durand',
      'Lucas Petit',
      'Sarah Leroy',
      'Hugo Moreau',
      'Emma Robert'
    ];
    v_emails text[] := array[
      'camille.durand.demo@creamaxx.test',
      'lucas.petit.demo@creamaxx.test',
      'sarah.leroy.demo@creamaxx.test',
      'hugo.moreau.demo@creamaxx.test',
      'emma.robert.demo@creamaxx.test'
    ];
    i integer;
    j integer;
    v_group text;
    v_group_ids uuid[];
begin
    select id into v_tournament_id
    from public.tournaments
    where id = 1 and lower(name) = 'test';

    if v_tournament_id is null then
      raise exception 'Le tournoi id=1 nommé "test" est introuvable. Vérifiez son identifiant dans public.tournaments.';
    end if;

    select player_id into v_current_player
    from public.entries
    where tournament_id = v_tournament_id
      and status <> 'rejected'
    order by created_at
    limit 1;

    if v_current_player is null then
      raise exception 'Aucun joueur inscrit au tournoi test. Inscrivez d’abord votre compte joueur.';
    end if;

    if (select count(*) from public.entries where tournament_id=v_tournament_id and status <> 'rejected') <> 1 then
      raise exception 'Le tournoi test doit contenir exactement votre inscription avant le peuplement. Il existe déjà plusieurs inscriptions.';
    end if;

    if exists (select 1 from public.matches where tournament_id=v_tournament_id) then
      raise exception 'Des rencontres existent déjà pour ce tournoi. Le script s’arrête pour ne pas écraser de résultats.';
    end if;

    -- Création des comptes Auth. Le trigger du schéma crée automatiquement les profils.
    for i in 1..5 loop
      insert into auth.users (
        instance_id, id, aud, role, email, encrypted_password,
        email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
        created_at, updated_at, is_sso_user, is_anonymous
      ) values (
        '00000000-0000-0000-0000-000000000000'::uuid,
        v_ids[i], 'authenticated', 'authenticated', v_emails[i],
        crypt('DemoPing2026!', gen_salt('bf')),
        now(), '{"provider":"email","providers":["email"]}'::jsonb,
        jsonb_build_object('display_name',v_names[i],'club','Club Démo','rank',500),
        now(), now(), false, false
      )
      on conflict (id) do nothing;

      insert into public.profiles(id,email,display_name,club,rank,role)
      values(v_ids[i],v_emails[i],v_names[i],'Club Démo',500,'player')
      on conflict(id) do update set
        email=excluded.email,
        display_name=excluded.display_name,
        club=excluded.club,
        rank=excluded.rank;
    end loop;

    update public.entries
      set status='approved'
      where tournament_id=v_tournament_id and player_id=v_current_player;

    insert into public.entries(tournament_id,player_id,status)
    select v_tournament_id, unnest(v_ids), 'approved'
    on conflict(tournament_id,player_id) do update set status='approved';

    -- Poule A : vous + Camille + Lucas. Poule B : Sarah + Hugo + Emma.
    -- Les scores restent vides : l'administrateur les saisira depuis son espace.
    for i in 1..3 loop
      for j in (i+1)..3 loop
        insert into public.matches(tournament_id,group_name,player_a,player_b,status)
        values(v_tournament_id,'Poule A',
          case when i=1 then v_current_player else v_ids[i-1] end,
          case when j=1 then v_current_player else v_ids[j-1] end,
          'todo');
      end loop;
    end loop;

    for i in 1..3 loop
      for j in (i+1)..3 loop
        insert into public.matches(tournament_id,group_name,player_a,player_b,status)
        values(v_tournament_id,'Poule B',v_ids[i+2],v_ids[j+2],'todo');
      end loop;
    end loop;

    update public.tournaments
      set status='ongoing'
      where id=v_tournament_id;

    raise notice 'Tournoi test rempli : 6 joueurs, 2 poules, 6 rencontres sans score.';
end $$;
