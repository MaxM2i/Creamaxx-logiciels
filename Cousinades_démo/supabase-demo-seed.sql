-- Démonstration Cousinades — famille Démo à Paris.
-- À exécuter APRÈS supabase.sql dans l'éditeur SQL Supabase.
-- Les données et codes ci-dessous sont fictifs et réservés à une base de démonstration.

insert into public."Couz_cousinades"
  (slug,name,family_names,date_mode,fixed_date,date_options)
values
  ('cousinade-demo-paris','Cousinade de la famille Démo — Paris 2027',
   array['Démo']::text[],'poll',null,
   '["2027-06-05","2027-06-12","2027-06-19","2027-06-26"]'::jsonb)
on conflict (slug) do update set
  name=excluded.name, family_names=excluded.family_names,
  date_mode=excluded.date_mode, fixed_date=excluded.fixed_date,
  date_options=excluded.date_options;

with c as (
  select id from public."Couz_cousinades" where slug='cousinade-demo-paris'
)
insert into public."Couz_contenus"(cousinade_id,payload,updated_at)
select c.id,'{"event":{"title":"Cousinade de la famille Démo — Paris 2027","date":"2027-06-19","hours":"11:30 → 22:30","place":"Bois de Vincennes, Paris 12e (lieu de démonstration)","host":"Camille Démo","password":"demo2027","deadline":"2027-05-20","restoNom":"Le Pavillon des Familles (lieu fictif)","restoAdresse":"Bois de Vincennes, Paris 12e — adresse fictive pour la démonstration","restoSite":"https://example.org","rib":"Coordonnées bancaires fictives — à remplacer avant tout usage réel","prixAdulte":32,"prixEnfant":16},"poll":{"dates":["2027-06-05","2027-06-12","2027-06-19","2027-06-26"],"votes":{"2027-06-05":[{"prenom":"Camille","nom":"Démo","membres":["Camille","Alex","Lina"],"email":"camille@example.test"},{"prenom":"Nora","nom":"Démo","membres":["Nora","Hugo"],"email":"nora@example.test"}],"2027-06-12":[{"prenom":"Alex","nom":"Démo","membres":["Alex","Mila"],"email":"alex@example.test"},{"prenom":"Samir","nom":"Démo","membres":["Samir","Inès","Noé"],"email":"samir@example.test"}],"2027-06-19":[{"prenom":"Camille","nom":"Démo","membres":["Camille","Alex","Lina"],"email":"camille@example.test"},{"prenom":"Nora","nom":"Démo","membres":["Nora","Hugo"],"email":"nora@example.test"},{"prenom":"Samir","nom":"Démo","membres":["Samir","Inès","Noé"],"email":"samir@example.test"}],"2027-06-26":[{"prenom":"Alex","nom":"Démo","membres":["Alex","Mila"],"email":"alex@example.test"}]}},"menu":{"entrees":["Salade parisienne aux légumes croquants","Tarte fine tomate, chèvre et basilic","Velouté de saison et croûtons"],"plats":["Suprême de volaille, pommes grenailles et jus réduit","Pavé de saumon, riz aux herbes","Risotto forestier végétarien"],"desserts":["Tarte aux fruits de saison","Mousse au chocolat maison","Salade de fruits frais"],"fromages":["Assiette de fromages (+4€)"],"enfants":["Poulet pané et pommes grenailles","Pâtes au beurre et parmesan","Poisson pané et riz"]},"options":[{"id":"vin","name":"Préférence pour le vin","desc":"Blanc · Rosé · Rouge · Sans alcool","type":"vin"},{"id":"animation-photo","name":"Photobooth familial","desc":"Forfait indicatif : 120 € à répartir selon les participants","type":"anim"},{"id":"animation-jeux","name":"Jeux en plein air","desc":"Jeux pour petits et grands — organisation à confirmer","type":"anim"},{"id":"animation-musique","name":"Playlist participative","desc":"Chacun peut proposer quelques titres","type":"anim"}],"families":[{"id":"demo-foyer-camille","supabase_id":"d0000000-0000-4000-8000-000000000001","prenom":"Camille","nom":"Démo","conjoint":"Alex","enfants":["Lina"],"email":"camille@example.test","choix":{"Camille":{"entree":"Salade parisienne aux légumes croquants","plat":"Suprême de volaille, pommes grenailles et jus réduit","dessert":"Tarte aux fruits de saison","fromage":"Assiette de fromages (+4€)"},"Alex":{"entree":"Tarte fine tomate, chèvre et basilic","plat":"Pavé de saumon, riz aux herbes","dessert":"Mousse au chocolat maison","fromage":"Non"},"Lina":{"entree":"Salade parisienne aux légumes croquants","plat":"Poulet pané et pommes grenailles","dessert":"Mousse au chocolat maison","fromage":"Non"}}},{"id":"demo-foyer-nora","supabase_id":"d0000000-0000-4000-8000-000000000002","prenom":"Nora","nom":"Démo","conjoint":"","enfants":["Hugo"],"email":"nora@example.test","choix":{"Nora":{"entree":"Velouté de saison et croûtons","plat":"Risotto forestier végétarien","dessert":"Salade de fruits frais","fromage":"Assiette de fromages (+4€)"},"Hugo":{"entree":"Salade parisienne aux légumes croquants","plat":"Poulet pané et pommes grenailles","dessert":"Tarte aux fruits de saison","fromage":"Non"}}},{"id":"demo-foyer-alex","supabase_id":"d0000000-0000-4000-8000-000000000003","prenom":"Alex","nom":"Démo","conjoint":"Mila","enfants":[],"email":"alex@example.test","choix":{"Alex":{"entree":"Tarte fine tomate, chèvre et basilic","plat":"Pavé de saumon, riz aux herbes","dessert":"Mousse au chocolat maison","fromage":"Non"},"Mila":{"entree":"Salade parisienne aux légumes croquants","plat":"Risotto forestier végétarien","dessert":"Tarte aux fruits de saison","fromage":"Assiette de fromages (+4€)"}}},{"id":"demo-foyer-samir","supabase_id":"d0000000-0000-4000-8000-000000000004","prenom":"Samir","nom":"Démo","conjoint":"Inès","enfants":["Noé"],"email":"samir@example.test","choix":{"Samir":{"entree":"Velouté de saison et croûtons","plat":"Suprême de volaille, pommes grenailles et jus réduit","dessert":"Tarte aux fruits de saison","fromage":"Non"},"Inès":{"entree":"Tarte fine tomate, chèvre et basilic","plat":"Risotto forestier végétarien","dessert":"Salade de fruits frais","fromage":"Assiette de fromages (+4€)"},"Noé":{"entree":"Salade parisienne aux légumes croquants","plat":"Poisson pané et riz","dessert":"Mousse au chocolat maison","fromage":"Non"}}}],"votes":{"vin":["Camille","Nora","Samir"],"animation-photo":["Camille","Alex"],"animation-jeux":["Nora","Samir"],"animation-musique":["Camille","Nora","Alex","Samir"]},"payments":{"demo-foyer-camille":{"declared":true,"confirmed":true},"demo-foyer-nora":{"declared":true,"confirmed":false},"demo-foyer-alex":{"declared":false,"confirmed":false},"demo-foyer-samir":{"declared":true,"confirmed":false}},"photos":[{"id":"demo-photo-1","url":"","who":"Camille — photo de groupe (exemple)"},{"id":"demo-photo-2","url":"","who":"Nora — souvenir familial (exemple)"},{"id":"demo-photo-3","url":"","who":"Samir — moment partagé (exemple)"}]}'::jsonb,now() from c
on conflict (cousinade_id) do update set payload=excluded.payload,updated_at=now();

with c as (select id from public."Couz_cousinades" where slug='cousinade-demo-paris')
insert into public."Couz_menus"(cousinade_id,payload,updated_at)
select c.id,'{"entrees":["Salade parisienne aux légumes croquants","Tarte fine tomate, chèvre et basilic","Velouté de saison et croûtons"],"plats":["Suprême de volaille, pommes grenailles et jus réduit","Pavé de saumon, riz aux herbes","Risotto forestier végétarien"],"desserts":["Tarte aux fruits de saison","Mousse au chocolat maison","Salade de fruits frais"],"fromages":["Assiette de fromages (+4€)"],"enfants":["Poulet pané et pommes grenailles","Pâtes au beurre et parmesan","Poisson pané et riz"]}'::jsonb,now() from c
on conflict (cousinade_id) do update set payload=excluded.payload,updated_at=now();

with c as (select id from public."Couz_cousinades" where slug='cousinade-demo-paris')
insert into public."Couz_votes"(cousinade_id,payload,updated_at)
select c.id,'{"poll":{"dates":["2027-06-05","2027-06-12","2027-06-19","2027-06-26"],"votes":{"2027-06-05":[{"prenom":"Camille","nom":"Démo","membres":["Camille","Alex","Lina"],"email":"camille@example.test"},{"prenom":"Nora","nom":"Démo","membres":["Nora","Hugo"],"email":"nora@example.test"}],"2027-06-12":[{"prenom":"Alex","nom":"Démo","membres":["Alex","Mila"],"email":"alex@example.test"},{"prenom":"Samir","nom":"Démo","membres":["Samir","Inès","Noé"],"email":"samir@example.test"}],"2027-06-19":[{"prenom":"Camille","nom":"Démo","membres":["Camille","Alex","Lina"],"email":"camille@example.test"},{"prenom":"Nora","nom":"Démo","membres":["Nora","Hugo"],"email":"nora@example.test"},{"prenom":"Samir","nom":"Démo","membres":["Samir","Inès","Noé"],"email":"samir@example.test"}],"2027-06-26":[{"prenom":"Alex","nom":"Démo","membres":["Alex","Mila"],"email":"alex@example.test"}]}},"votes":{"vin":["Camille","Nora","Samir"],"animation-photo":["Camille","Alex"],"animation-jeux":["Nora","Samir"],"animation-musique":["Camille","Nora","Alex","Samir"]}}'::jsonb,now() from c
on conflict (cousinade_id) do update set payload=excluded.payload,updated_at=now();

with c as (select id from public."Couz_cousinades" where slug='cousinade-demo-paris')
insert into public."Couz_paiements"(cousinade_id,payload,updated_at)
select c.id,'{"demo-foyer-camille":{"declared":true,"confirmed":true},"demo-foyer-nora":{"declared":true,"confirmed":false},"demo-foyer-alex":{"declared":false,"confirmed":false},"demo-foyer-samir":{"declared":true,"confirmed":false}}'::jsonb,now() from c
on conflict (cousinade_id) do update set payload=excluded.payload,updated_at=now();

with c as (select id from public."Couz_cousinades" where slug='cousinade-demo-paris')
insert into public."Couz_photos"(cousinade_id,payload,updated_at)
select c.id,'[{"id":"demo-photo-1","url":"","who":"Camille — photo de groupe (exemple)"},{"id":"demo-photo-2","url":"","who":"Nora — souvenir familial (exemple)"},{"id":"demo-photo-3","url":"","who":"Samir — moment partagé (exemple)"}]'::jsonb,now() from c
on conflict (cousinade_id) do update set payload=excluded.payload,updated_at=now();

with c as (select id from public."Couz_cousinades" where slug='cousinade-demo-paris')
insert into public."Couz_parametres"(cousinade_id,payload,updated_at)
select c.id,'{"event":{"title":"Cousinade de la famille Démo — Paris 2027","date":"2027-06-19","hours":"11:30 → 22:30","place":"Bois de Vincennes, Paris 12e (lieu de démonstration)","host":"Camille Démo","password":"demo2027","deadline":"2027-05-20","restoNom":"Le Pavillon des Familles (lieu fictif)","restoAdresse":"Bois de Vincennes, Paris 12e — adresse fictive pour la démonstration","restoSite":"https://example.org","rib":"Coordonnées bancaires fictives — à remplacer avant tout usage réel","prixAdulte":32,"prixEnfant":16},"options":[{"id":"vin","name":"Préférence pour le vin","desc":"Blanc · Rosé · Rouge · Sans alcool","type":"vin"},{"id":"animation-photo","name":"Photobooth familial","desc":"Forfait indicatif : 120 € à répartir selon les participants","type":"anim"},{"id":"animation-jeux","name":"Jeux en plein air","desc":"Jeux pour petits et grands — organisation à confirmer","type":"anim"},{"id":"animation-musique","name":"Playlist participative","desc":"Chacun peut proposer quelques titres","type":"anim"}]}'::jsonb,now() from c
on conflict (cousinade_id) do update set payload=excluded.payload,updated_at=now();

-- Comptes foyers fictifs : adresse .test et code de démonstration demo2027.
with c as (select id from public."Couz_cousinades" where slug='cousinade-demo-paris')
insert into public."Couz_foyers"
  (id,cousinade_id,first_name,last_name,spouse,email,children,photo_url,access_token_hash,access_code_hash,created_at)
select v.* from c cross join lateral (values
  ('d0000000-0000-4000-8000-000000000001'::uuid,c.id,'Camille','Démo','Alex','camille@example.test','["Lina"]'::jsonb,null,
   digest('demo-paris-token-1','sha256'),digest('demo2027','sha256'),now() - interval '1 days'),
  ('d0000000-0000-4000-8000-000000000002'::uuid,c.id,'Nora','Démo','','nora@example.test','["Hugo"]'::jsonb,null,
   digest('demo-paris-token-2','sha256'),digest('demo2027','sha256'),now() - interval '2 days'),
  ('d0000000-0000-4000-8000-000000000003'::uuid,c.id,'Alex','Démo','Mila','alex@example.test','[]'::jsonb,null,
   digest('demo-paris-token-3','sha256'),digest('demo2027','sha256'),now() - interval '3 days'),
  ('d0000000-0000-4000-8000-000000000004'::uuid,c.id,'Samir','Démo','Inès','samir@example.test','["Noé"]'::jsonb,null,
   digest('demo-paris-token-4','sha256'),digest('demo2027','sha256'),now() - interval '4 days'),
  ('d0000000-0000-4000-8000-000000000005'::uuid,c.id,'Sam','hoh','Younès','sam@example.test','["Nora"]'::jsonb,null,
   digest('demo-paris-token-5','sha256'),digest('demo2027','sha256'),now() - interval '5 days'),
  ('d0000000-0000-4000-8000-000000000006'::uuid,c.id,'Paul','Démo','Léa','paul@example.test','["Noémie", "Léo"]'::jsonb,null,
   digest('demo-paris-token-6','sha256'),digest('demo2027','sha256'),now() - interval '6 days')
) as v(id,cousinade_id,first_name,last_name,spouse,email,children,photo_url,access_token_hash,access_code_hash,created_at)
on conflict (id) do update set
  cousinade_id=excluded.cousinade_id, first_name=excluded.first_name,
  last_name=excluded.last_name, spouse=excluded.spouse, email=excluded.email,
  children=excluded.children, photo_url=excluded.photo_url,
  access_token_hash=excluded.access_token_hash, access_code_hash=excluded.access_code_hash,
  updated_at=now();

-- Les foyers de démonstration peuvent se connecter avec leur e-mail .test
-- et le code demo2027. Ne réutilisez jamais ces codes en production.
