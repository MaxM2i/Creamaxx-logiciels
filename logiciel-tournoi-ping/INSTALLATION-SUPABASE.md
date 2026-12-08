# Migration complète du tournoi Créamaxx vers Supabase

Le portail utilise désormais Supabase Auth, Database, Storage et une Edge Function. Il n'appelle plus `api.php`. GitHub Pages peut héberger les fichiers statiques.

## 1. Configurer la base

1. Ouvre le projet Supabase `ypzhlreiytyblbiwndoo`.
2. Va dans **SQL Editor > New query**.
3. Copie-colle l'intégralité de `supabase/schema.sql` puis clique sur **Run**.
4. Vérifie que les tables `profiles`, `tournaments`, `entries`, `matches` et la vue `player_directory` existent.

Le schéma active RLS, crée les politiques de lecture/écriture et les fonctions sécurisées de validation des scores. Ne désactive pas RLS.

## 2. Créer le Super Admin

Dans **Authentication > Users > Add user**, crée :
- E-mail : `maxime@danion.fr`
- Mot de passe : choisis un mot de passe personnel robuste (ne pas utiliser le mot de passe temporaire des admins).
- Coche la confirmation de l'adresse si Supabase le demande.

Puis exécute dans le SQL Editor :

```sql
update public.profiles
set role = 'super_admin', must_change_password = false
where lower(email) = 'maxime@danion.fr';

select email, role from public.profiles where lower(email) = 'maxime@danion.fr';
```

Le résultat doit afficher `super_admin`. Cette attribution est à faire une seule fois. Ne crée jamais de super-admin depuis le navigateur.

## 3. Déployer la création d'administrateurs

La fonction `supabase/functions/create-admin/index.ts` crée les comptes avec le rôle `admin` uniquement. Tout administrateur peut en créer d'autres ; aucun ne peut promouvoir un compte en `super_admin`.

Depuis un terminal avec la CLI Supabase :

```bash
supabase login
supabase link --project-ref ypzhlreiytyblbiwndoo
supabase functions deploy create-admin
```

La fonction limite les appels navigateur à `https://maxm2i.github.io`. Si le site est publié sous un autre domaine, adapte `Access-Control-Allow-Origin` dans `supabase/functions/create-admin/index.ts`, puis redéploie la fonction.

```bash
supabase functions deploy create-admin
```

La fonction utilise les secrets fournis par Supabase (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`). La clé `service_role` ne doit jamais être ajoutée au site ni au dépôt GitHub.

Chaque compte admin est créé avec le mot de passe provisoire `Ping1max` et `must_change_password=true`. À sa première connexion, l'interface impose un nouveau mot de passe d'au moins 10 caractères.

## 4. Authentification des joueurs

Le formulaire joueur crée un compte Supabase Auth. Le trigger SQL crée son profil et sa demande d'inscription au tournoi choisi. Les avatars (JPG, PNG, WEBP, 2 Mo maximum) sont envoyés dans le bucket `avatars` si Supabase retourne une session immédiatement.

Dans **Authentication > URL Configuration**, ajoute l'URL de ton site GitHub Pages aux Site URL / Redirect URLs, par exemple :

`https://maxm2i.github.io/Creamaxx-logiciels/logiciel-tournoi-ping/`

Pour une inscription immédiate sans confirmation e-mail, tu peux désactiver **Confirm email** dans Authentication > Providers > Email. Si tu conserves la confirmation, les joueurs doivent confirmer leur adresse avant de se connecter ; la demande d'inscription est créée dès l'inscription Auth.

## 5. Déployer sur GitHub Pages

Publie le contenu du dossier `Creamaxx-logiciels` comme auparavant. Le fichier `supabase-config.js` contient l'URL du projet et la clé publishable. Cette clé est destinée au navigateur ; la sécurité repose sur RLS et les fonctions SQL.

Le site ne doit plus utiliser `api.php`. Tu peux le laisser dans le dépôt pendant la période de vérification, mais il n'est plus appelé. Il pourra être supprimé après validation.

## 6. Vérifications à effectuer

- Connexion Super Admin avec `maxime@danion.fr`.
- Création d'un compte admin depuis le formulaire « Gestion des administrateurs ».
- Première connexion du nouvel admin avec `Ping1max`, puis changement obligatoire du mot de passe.
- Vérifier qu'un admin peut créer un autre admin mais ne peut pas attribuer `super_admin`.
- Créer un tournoi, inscrire un joueur, approuver sa demande, générer les poules.
- Saisir un score, le faire confirmer ou contester par l'adversaire, puis arbitrer côté admin.

## Notes de sécurité

- La clé publishable est publique par conception ; elle n'accorde pas les privilèges administrateur.
- Ne jamais publier `service_role` ou un secret Supabase dans le code client.
- Les rôles sont lus depuis `profiles` et protégés par RLS ; l'interface seule ne décide jamais des droits.
- Les opérations de score passent par des fonctions SQL qui vérifient l'utilisateur connecté et les participants au match.


## Mise à jour : administrateurs, tournois et arbitrage

Exécuter une fois `supabase/migration-admin-tournaments.sql` dans Supabase > SQL Editor.
Cette migration ajoute `tournaments.created_by`. Les nouveaux tournois enregistrent
automatiquement l'identifiant de leur créateur. Chaque administrateur voit ses propres
tournois dans sa console ; la liste des comptes administrateurs est commune aux admins
et super-admins. Les tournois antérieurs à cette migration ont un créateur inconnu et
ne seront donc pas listés dans la section « Mes tournois ».

La démonstration permet désormais l'arbitrage : après contestation, l'organisateur peut
valider le score signalé ou saisir un score corrigé. Lorsque toutes les rencontres de
démonstration sont confirmées, l'intitulé de l'étape 02 devient automatiquement
« 02 · Poules & scores ».


## Parcours tournoi en cinq étapes

L'interface sépare désormais les étapes 02 « Validation des scores » et 03
« Poules & scores ». L'étape 02 conserve les actions de saisie, confirmation,
contestation et arbitrage. L'étape 03 présente les rencontres sous forme de
tableaux récapitulatifs sans commandes de validation. Les étapes suivantes sont
04 « Tableau final » et 05 « Classements ». Cette organisation est commune à la
démonstration et à l'affichage des tournois réels.


## Parcours en six étapes et validation du tableau final

L'interface du tournoi comprend maintenant :
01 Préparation, 02 Validation des scores, 03 Poules & scores,
04 Validation du tableau final, 05 Tableau final et 06 Classements.

Dans la démonstration, une fois tous les scores des poules confirmés ou arbitrés,
l'encart `showcaseHelp` affiche « Validations effectuées » et le bouton
« Afficher les poules ». Dans l'étape Poules & scores, il affiche « Poules faites »
et le bouton « Voir le tableau final », qui ouvre l'étape de validation du tableau.
Les deux rencontres de démonstration du tableau final comportent une validation
à confirmer et un arbitrage à effectuer. Le tableau final et le classement sont
débloqués après ces deux opérations.

Les qualifiés de démonstration sont calculés à partir des résultats confirmés des
poules. Les données de démonstration restent locales et ne modifient pas Supabase.
