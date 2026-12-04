# Tournoi TT — portail autonome de tennis de table

Ce dossier est une application indépendante du site vitrine Créamaxx. Il contient le portail public des joueurs, une démonstration et une administration protégée.

## Installation requise

- Hébergement web avec PHP 8.0 ou supérieur.
- Extensions PHP `PDO_SQLite`, `fileinfo` et `session`.
- Autoriser PHP à écrire dans `data/` et `uploads/`.
- Publier l'intégralité du dossier `logiciel-tournoi-ping/` sur un hébergement HTTPS.
- Ouvrir `index.html` via le serveur web (pas en double-cliquant sur le fichier).

Au premier appel à `api.php`, la base SQLite `data/tournoi.sqlite` est créée automatiquement.

## Accès administrateur

- Mot de passe initial : `Ping1max`
- Ouvrir le bouton **Administration** puis se connecter.
- Modifier le mot de passe depuis le panneau d'administration dès la première connexion.
- Choisir un mot de passe unique et robuste. Le mot de passe est stocké sous forme de hash.

## Fonctionnalités

### Côté joueurs
- Création d'un compte par email et mot de passe.
- Demande d'inscription à un tournoi dont les inscriptions sont ouvertes.
- Nom, club facultatif, classement et avatar facultatif.
- Sans club, le classement est automatiquement fixé à 500 points.
- L'organisateur approuve ou refuse chaque demande.
- Les joueurs inscrits aux poules peuvent déclarer le score de leur rencontre.
- L'adversaire direct peut confirmer ou contester le résultat avec un motif.
- Un score en attente ou contesté n'est pas considéré comme officiel.

### Côté administrateur
- Création et ouverture/clôture des inscriptions des tournois.
- Approbation ou refus des inscriptions.
- Génération des poules et des rencontres à partir des joueurs approuvés.
- Saisie, validation et contestation des résultats.
- Réouverture d'une rencontre contestée.
- Changement du mot de passe administrateur.

### Démonstration
Le bouton **Voir la démo** charge des données fictives dans l'interface pour parcourir le portail joueur et tester les interactions de score. La démo ne contacte pas la base de données et n'enregistre aucune donnée.

## Règles de score
Le résultat est saisi au meilleur des cinq manches : le vainqueur doit avoir gagné trois manches, et le perdant de zéro à deux manches. L'adversaire direct est seul habilité à confirmer ou contester un score saisi par un joueur. L'administrateur peut intervenir pour arbitrer et saisir/valider les résultats.

## Sécurité et limites à connaître
- Utiliser impérativement HTTPS en production.
- Les actions POST sont protégées par un jeton CSRF de session.
- Changer le mot de passe `Ping1max` dès la première connexion.
- Prévoir des sauvegardes régulières du dossier `data/`.
- Les avatars acceptés sont JPG, PNG ou WEBP, 2 Mo maximum.
- La base est centralisée sur le serveur : les joueurs peuvent donc utiliser des appareils différents.
- Cette version constitue une base fonctionnelle de gestion de tournoi. Avant une exploitation publique à grande échelle, faire auditer l'hébergement, la politique de conservation des données personnelles et la sécurité applicative (limitation de tentatives de connexion, récupération de compte, journal d'audit, protection anti-robot et procédures RGPD).
- Les classements des joueurs sont enregistrés à l'inscription. La gestion d'une base de classement fédérale ou la vérification d'une licence n'est pas intégrée : les informations sont déclaratives et l'administrateur les valide.


## Parcours de démonstration joueurs

Le portail public présente désormais un parcours en quatre étapes : **01 · Préparation**, **02 · Poules & scores**, **03 · Tableau final** et **04 · Classements**. L'onglet « Poules & scores » est sélectionné par défaut. Les visiteurs non connectés voient des données fictives interactives et une aide expliquant la saisie, la confirmation et la contestation des résultats. Après connexion, un joueur ayant une inscription approuvée voit en priorité son tournoi approuvé le plus récent ; à défaut, le parcours de démonstration reste affiché.
