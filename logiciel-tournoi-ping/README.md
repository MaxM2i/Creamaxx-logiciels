# Portail de tournoi de tennis de table — Créamaxx

Application statique hébergeable sur GitHub Pages. L'authentification, les données et les avatars sont gérés par Supabase : aucune exécution PHP n'est nécessaire.

## Fichiers importants

- `index.html`, `style.css`, `app.js` : interface et logique du portail.
- `supabase-config.js` : URL Supabase et clé publishable (publique par conception).
- `supabase/schema.sql` : tables, politiques RLS, fonctions SQL de score et bucket avatars.
- `supabase/functions/create-admin/index.ts` : création sécurisée de comptes administrateurs.
- `INSTALLATION-SUPABASE.md` : procédure d'installation et de déploiement.

## Démarrage

1. Exécuter `supabase/schema.sql` dans le SQL Editor Supabase.
2. Créer le compte `maxime@danion.fr`, lui attribuer `super_admin` via la requête indiquée dans `INSTALLATION-SUPABASE.md`.
3. Déployer l'Edge Function `create-admin` avec la CLI Supabase.
4. Publier le dossier du site sur GitHub Pages.

Consulter `INSTALLATION-SUPABASE.md` avant la première mise en ligne.
