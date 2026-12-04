# Tournoi TT — application autonome

Application web indépendante du site Créamaxx. Ouvrir `index.html` dans un navigateur moderne, ou publier le dossier complet `logiciel-tournoi-ping/` sur un hébergement statique.

## Fonctionnalités
- Paramétrage du tournoi et inscriptions.
- Répartition en poules et génération d'un calendrier toutes rondes.
- Déclaration du résultat par l'un des deux joueurs.
- Validation ou contestation obligatoire par l'adversaire direct.
- Classement calculé uniquement à partir des scores validés.
- Sauvegarde locale automatique et export/import JSON.

## Règles de score
Saisie du nombre de manches gagnées par chaque joueur au meilleur des cinq manches (3 manches gagnantes). Une valeur égale ou supérieure à 3 pour le gagnant est requise et le perdant ne peut pas dépasser 2.

## Limite importante — mode autonome
Cette édition est un prototype fonctionnel sur un navigateur : elle conserve les données avec `localStorage`. Les rôles « joueur déclarant » et « adversaire validant » sont donc simulés sur le même appareil. Elle ne permet pas encore à deux joueurs de se connecter depuis leurs téléphones et de partager le même tournoi en temps réel.

Pour la validation à distance réelle, il faut ajouter :
1. Une base de données partagée (par exemple Supabase ou Firebase).
2. Des comptes joueurs / liens d'accès individuels.
3. Des règles d'autorisation garantissant que seul le joueur adverse peut valider ou contester.
4. Un historique horodaté des déclarations et décisions.
5. Une interface organisateur pour arbitrer les contestations.

Aucune authentification ou synchronisation distante n'est prétendue dans cette version.
