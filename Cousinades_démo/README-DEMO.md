# Cousinades — démonstration « Famille Démo » à Paris

Ce dossier est une copie de démonstration autonome de l'interface Cousinades, préremplie avec des données entièrement fictives.

## Accès à la démonstration

- Ouvrir `index.html?cousinade=cousinade-demo-paris`.
- Mot de passe d'entrée du site : `demo2027`.
- La cousinade est configurée en **mode sondage** avec quatre dates proposées en juin 2027.
- Quatre foyers d'exemple sont préchargés, avec adultes, enfants, choix de menus, options, votes, paiements et éléments de galerie.
- Les adresses `@example.test`, le lieu, les coordonnées bancaires et les données de la famille sont fictifs.

Sans configuration Supabase, les visiteurs peuvent parcourir la partie publique avec les exemples locaux. Les fonctions d'administration nécessitent une connexion Supabase réelle et les droits correspondants.

## Afficher aussi l'administration

Pour présenter les réglages administrateur, utiliser de préférence un projet Supabase de test :

1. Configurer `../assets/supabase-config.js` avec l'URL du projet de test et sa clé publique `publishable`/`anon`. Ne jamais utiliser la clé `service_role` dans le navigateur.
2. Exécuter `../Cousinades/supabase.sql` dans le SQL Editor Supabase (il crée uniquement les objets préfixés `Couz_`).
3. Exécuter ensuite `supabase-demo-seed.sql` de ce dossier.
4. Se connecter avec un compte administrateur global déjà inscrit dans `Couz_admins_global`, ou créer un utilisateur Auth puis lui attribuer le rôle d'administrateur familial pour `cousinade-demo-paris`.
5. Ouvrir la démonstration avec `?cousinade=cousinade-demo-paris`, entrer le mot de passe du site `demo2027`, puis ouvrir l'onglet Administration et se connecter avec le compte Supabase.

Le compte administrateur global initial `maxime@danion.fr` est ajouté par le SQL de base uniquement si cet utilisateur existe déjà dans Supabase Auth. Ne pas utiliser un compte de démonstration public sur un projet de production.

## Comptes foyers de démonstration

Après exécution du script `supabase-demo-seed.sql`, les foyers peuvent se connecter dans « Mon foyer » avec :

| Foyer | E-mail fictif | Code |
|---|---|---|
| Camille Démo | `camille@example.test` | `demo2027` |
| Nora Démo | `nora@example.test` | `demo2027` |
| Alex Démo | `alex@example.test` | `demo2027` |
| Samir Démo | `samir@example.test` | `demo2027` |

Ces identifiants sont publics et réservés à la démonstration. Ne pas les utiliser pour des données réelles.

## Réglages et modules présentés

- Identité de la cousinade, lieu parisien d'exemple, horaires et date limite.
- Sondage multi-dates ; le réglage administrateur permet également de basculer vers une date fixe.
- Familles, foyers, conjoint(e), enfants et coordonnées.
- Menus adultes et enfants, choix individuels et récapitulatif.
- Tarifs adultes/enfants, options et suppléments.
- Déclaration et validation des paiements ; coordonnées bancaires fictives.
- Options d'animation et préférences.
- Galerie de photos (vignettes textuelles d'exemple, sans photo personnelle).
- Gestion des foyers dans l'administration.
- Invitations de membres par lien à copier et attribution de droits administrateur à un compte Auth existant.
- Export/import JSON des données depuis l'administration.

## Fichiers

- `index.html` : interface de la démonstration.
- `assets/cousinade-config.js` : configuration et données d'exemple.
- `assets/favicon.png` : icône.
- `demo-data.json` : jeu de données importable depuis l'administration.
- `supabase-demo-seed.sql` : création de la cousinade et de ses données d'exemple dans les tables `Couz_`.

La démonstration n'est pas une cousinade réelle et n'envoie aucun e-mail automatiquement. Les invitations sont générées dans l'interface pour être copiées et transmises par l'administrateur.
