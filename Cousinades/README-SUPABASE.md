# Cousinades — version Supabase multi-familles

## Installation

1. Décompresser le dossier `Cousinades` et publier son contenu sur l'hébergement web.
2. Ouvrir `assets/supabase-config.js` et renseigner `SUPABASE_URL` et `SUPABASE_PUBLISHABLE_KEY` depuis Supabase > Project Settings > API. Utiliser la clé publishable (ou l'ancienne anon key), jamais `service_role` ou une clé `secret`.
3. Créer d'abord le compte Auth de l'administrateur global `maxime@danion.fr`.
4. Exécuter `supabase.sql` dans Supabase > SQL Editor.
5. Créer les comptes Auth des administrateurs familiaux, puis les attribuer depuis l'interface administrateur global.

## Administration

Le bouton Administration ouvre un formulaire e-mail / mot de passe Supabase. Une fois connecté, l'interface affiche un message de bienvenue et un bouton Déconnexion. Cliquer sur l'adresse e-mail affichée permet de basculer vers l'aperçu de l'interface d'un administrateur familial. Cet aperçu ne remplace pas un vrai compte de test ; les droits réels restent appliqués par les politiques RLS.

## Connexion foyer

Lors de l'enregistrement du foyer, choisir un code personnel d'au moins 4 caractères et le conserver. Le bouton « Connexion au foyer », placé à côté de « Enregistrer mon foyer », permet de retrouver son foyer avec l'adresse e-mail et ce code.

## Données

Les foyers restent dans `Couz_foyers`. Les paramètres, menus, votes, paiements, options et photos sont stockés dans `Couz_contenus.payload` en JSONB, une ligne par cousinade. Les modifications d'un foyer sont synchronisées par une fonction RPC qui vérifie son jeton. Les administrateurs ont un accès RLS limité à leur(s) cousinade(s).

Toutes les nouvelles tables et fonctions portent le préfixe `Couz_`. Aucune table existante de Creamaxx n'est modifiée.

## Points de vigilance

- Le script SQL doit être exécuté avant utilisation.
- La première version des données est enregistrée depuis le navigateur lors de l'inscription/connexion du foyer ou après une modification administrateur.
- Les photos importées en base64 sont enregistrées dans le JSONB. Pour une galerie volumineuse, un bucket Supabase Storage dédié sera préférable.
- Tester les comptes global/familial et le parcours foyer sur un projet de préproduction avant la mise en production.

## Gestion des cousinades et des administrateurs

L’administration globale dispose de formulaires intégrés à l’interface pour créer une cousinade (nom + identifiant URL) et attribuer un administrateur familial (e-mail du compte Supabase existant). Les formulaires affichent les erreurs de validation et de Supabase sans utiliser de fenêtres `prompt()`.


## Paramètres de création d'une cousinade

La version actuelle ajoute sur `Couz_cousinades` les colonnes suivantes :
- `family_names` : noms de famille proposés par défaut dans les formulaires (un ou plusieurs).
- `date_mode` : `fixed` pour une date définitive ou `poll` pour un sondage.
- `fixed_date` : date définitive lorsque le mode `fixed` est choisi.
- `date_options` : liste des dates proposées lorsque le mode `poll` est choisi.

**Important :** exécutez à nouveau le fichier `supabase.sql` dans le SQL Editor de Supabase avant d'utiliser la création de cousinade. Les instructions `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` ajoutent uniquement les nouvelles colonnes `Couz_` et ne modifient aucune table Creamaxx existante.

Sur mobile, le formulaire du foyer passe en premier et le panneau « Photo du foyer » s'affiche en dessous.


## Modification du choix de la date par un administrateur familial

Un administrateur familial peut désormais ouvrir « Modifier le choix de la date » depuis son espace d'administration. Il peut basculer entre :
- une date fixe (date définitive) ;
- un sondage proposant au moins deux dates.

La modification passe par la fonction sécurisée `Couz_modifier_choix_date`, qui vérifie dans Supabase que l'utilisateur est administrateur global ou administrateur de la cousinade concernée. Après mise à jour, les colonnes `date_mode`, `fixed_date` et `date_options` de `Couz_cousinades` sont utilisées par le site.

**À faire avant utilisation :** exécuter à nouveau `supabase.sql` dans le SQL Editor de Supabase pour créer la fonction RPC. Cette fonction ne modifie aucune table existante de Creamaxx.


## Connexion Google et redirection après authentification

La page Cousinades charge désormais le module commun `../assets/supabase-auth.js`.
Les boutons « Continuer avec Google » sont disponibles sur l'écran d'accès familial
et dans la fenêtre de connexion administrateur.

- La connexion Google redirige vers la page Cousinades qui a lancé l'authentification.
- Au retour depuis Google, la session Supabase est restaurée et l'application se rouvre.
- L'accès à l'administration reste soumis aux contrôles de rôles existants
  (`Couz_admins_global` et droits administrateur de la cousinade).
- La connexion Google ne remplace pas le code d'accès du foyer : celui-ci reste
  utilisé pour identifier et synchroniser le foyer familial.

Dans Supabase > Authentication > URL Configuration, ajoute l'URL publique exacte
de `Cousinades/index.html` à la liste des Redirect URLs autorisées. Le callback OAuth
du fournisseur Google reste l'URL Supabase :
`https://ypzhlreiytyblbiwndoo.supabase.co/auth/v1/callback`.

Dans Google Cloud Console, conserve cette même URL Supabase comme URI de redirection
autorisée pour le client OAuth Google. Ne mets pas l'URL de la page Cousinades dans
le champ callback Google : c'est Supabase qui reçoit le retour Google puis redirige
vers la page du logiciel.


## Parcours Google des participants (après mot de passe cousinade)

Le bouton Google n'est plus proposé sur l'écran initial : le participant doit d'abord
valider le mot de passe de la cousinade. Google est ensuite proposé uniquement dans
l'étape « Mon foyer », pour préremplir le prénom et l'adresse e-mail depuis son compte
Google. Ces deux champs restent modifiables avant l'enregistrement.

Sans Google, le participant doit saisir lui-même un prénom et une adresse e-mail valide
pour enregistrer son foyer et continuer vers le sondage. La connexion Google a été
retirée de l'interface d'administration ; les administrateurs conservent leur méthode
de connexion habituelle.
