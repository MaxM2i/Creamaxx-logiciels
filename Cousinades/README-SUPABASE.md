# Cousinade — Supabase Creamaxx / multi-administration

## Isolation de la base existante
Cette version utilise le projet Supabase Creamaxx déjà en production sans modifier les tables existantes. Tous les objets créés pour Cousinade portent le préfixe `Couz_` : `Couz_cousinades`, `Couz_foyers`, `Couz_admins_global`, `Couz_admins_famille` et les fonctions `Couz_*`.

## Rôles
- **Administrateur global** : `maxime@danion.fr`, accès à toutes les cousinades, création et attribution des administrateurs familiaux.
- **Administrateur familial** : accès aux seuls foyers des cousinades qui lui sont attribuées.
- Les droits sont contrôlés par PostgreSQL/RLS, pas seulement par l'interface.

## Installation
1. Créer/inviter `maxime@danion.fr` dans Supabase > Authentication > Users.
2. Exécuter `supabase.sql` dans le SQL Editor du projet Creamaxx.
3. Dans `index.html`, renseigner `SUPABASE_URL` et `SUPABASE_ANON_KEY` (clé publishable/anon) du projet Creamaxx.
4. Déployer le site.
5. Se connecter via ⚙ Admin avec le compte global.
6. Créer les cousinades avec « Nouvelle cousinade » puis ajouter les administrateurs familiaux avec « Administrateur familial ». L'adresse du nouvel administrateur doit déjà exister dans Supabase Auth.

Si le compte global a été créé après l'exécution SQL, rejouer :
```sql
insert into public."Couz_admins_global"(user_id)
select id from auth.users where lower(email)=lower('maxime@danion.fr')
on conflict(user_id) do nothing;
```

## URL multi-familles
La page accepte `?cousinade=slug-famille-2028`. Les administrateurs familiaux doivent être affectés à cette cousinade. Le compte global peut sélectionner les différentes cousinades depuis sa console.

## Sécurité
- Ne jamais utiliser la clé `service_role` dans `index.html`.
- Les foyers ne sont pas lisibles publiquement. Leur création/mise à jour passe par `Couz_upsert_foyer` et un jeton individuel.
- Les politiques RLS restent la barrière de sécurité même en cas d'appel direct à l'API.
- Le rôle global est déterminé par la table `Couz_admins_global`, jamais par la seule adresse e-mail côté navigateur.

## Limites actuelles
Le dépôt est une application statique `index.html`. Les foyers sont centralisés et administrables. Les autres modules historiques (menus, sondages, paiements, options, galerie) restent dans le stockage local du navigateur et nécessiteront une migration dédiée pour être partagés entre appareils.
