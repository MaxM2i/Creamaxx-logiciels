# Mise à jour des droits super-administrateur

Cette version ajoute :
- la visibilité et l'administration de tous les tournois pour `super_admin` ;
- le périmètre limité aux tournois créés par un compte `admin` standard ;
- la modification (nom/e-mail) et la suppression des comptes `admin` standards depuis la console super-admin.

## Étapes obligatoires après déploiement du ZIP

1. Dans Supabase > SQL Editor, exécuter `migration-super-admin-gestion-globale.sql`.
2. Déployer la fonction Edge `create-admin` mise à jour :
   `supabase functions deploy create-admin`
3. Vérifier que les secrets Edge `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` sont configurés.

La fonction Edge réserve la modification et la suppression des comptes administrateurs au rôle `super_admin`. Elle ne permet pas de modifier/supprimer le compte super-administrateur depuis cette interface.

La modification d'un compte admin porte sur son nom affiché et son adresse e-mail. La suppression supprime son utilisateur Auth et son profil associé (clé étrangère `profiles.id` avec `ON DELETE CASCADE`).
