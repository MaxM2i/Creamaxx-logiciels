# Configuration des comptes administrateurs Supabase

Cette configuration prépare la hiérarchie des comptes pour la migration Supabase du tournoi. Elle ne remplace pas encore `api.php` : l'application du ZIP continue à utiliser PHP tant que la migration complète des écrans et opérations n'a pas été réalisée.

## 1. Créer le super-administrateur

Dans Supabase > Authentication > Users, crée manuellement un utilisateur :

- E-mail : `maxime@danion.fr`
- Mot de passe initial : choisis un mot de passe personnel robuste (ne réutilise pas `Ping1max` pour le super-admin).
- Confirme l'adresse si le tableau de bord le demande.

## 2. Créer la table des rôles

Dans Supabase > SQL Editor, exécute le contenu de `supabase/schema-admins.sql`.

Puis exécute cette requête pour attribuer le rôle super-admin au compte créé :

```sql
update public.profiles
set role = 'super_admin', must_change_password = false
where lower(email) = 'maxime@danion.fr';
```

Vérifie qu'une ligne a été modifiée :

```sql
select email, role from public.profiles
where lower(email) = 'maxime@danion.fr';
```

Le résultat doit afficher `super_admin`.

## 3. Déployer la fonction de création des administrateurs

Depuis un terminal avec la CLI Supabase installée, à la racine du projet lié à Supabase :

```bash
supabase functions deploy create-admin
```

Les variables `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` sont fournies à l'environnement des Edge Functions par Supabase. Ne copie jamais la clé `service_role` dans les fichiers HTML/JS ou dans GitHub.

## 4. Règle de création des administrateurs

Depuis l'interface super-admin, l'appel à `create-admin` devra transmettre l'e-mail du nouvel administrateur avec la session Supabase du super-admin. La fonction vérifie le JWT, relit le rôle dans `profiles`, refuse tout appelant qui n'est pas `super_admin`, puis crée le compte avec le mot de passe temporaire `Ping1max` et le rôle `admin`.

Le nouvel administrateur devra obligatoirement changer ce mot de passe à sa première connexion. Cette obligation doit être appliquée dans l'interface après connexion (et pas seulement affichée).

## Important

- `Ping1max` est un mot de passe temporaire partagé : chaque nouvel administrateur doit le remplacer immédiatement.
- La fonction Edge ne doit jamais être appelée avec une clé `service_role` depuis le navigateur.
- Les règles RLS des futures tables `tournaments`, `entries`, `matches`, etc. devront également vérifier le rôle stocké dans `profiles`.
- Le code actuel du tournoi utilise encore `api.php` et son formulaire administrateur à mot de passe unique. Il faut encore migrer ces écrans vers Supabase Auth et ajouter l'écran de gestion des administrateurs au tableau de bord super-admin avant que cette fonctionnalité soit disponible sur le site en ligne.
