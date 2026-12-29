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


## Authentification des participants

La connexion Google n'est pas utilisée dans Cousinades. Les participants accèdent
à l'espace avec le mot de passe de la cousinade, puis déclarent leur foyer avec
leur prénom et une adresse e-mail valide. L'administration conserve sa méthode
de connexion habituelle.


## Authentification des participants

La connexion Google n'est pas utilisée dans Cousinades. Les participants saisissent
d'abord le mot de passe de la cousinade, puis déclarent leur foyer avec un prénom
et une adresse e-mail valide. L'administration conserve sa méthode de connexion
habituelle.


## Invitations de membres et d'administrateurs

Les administrateurs disposent de deux boutons dans leur espace :
- **Inviter un membre** : génère un message contenant le lien direct de la cousinade, à copier et transmettre. Le destinataire crée ensuite son foyer depuis le site.
- **Inviter un administrateur** : attribue les droits sur la cousinade à une adresse e-mail déjà inscrite dans Supabase Authentication, puis permet de copier le message d'invitation.

Les invitations de comptes administrateurs reposent sur Supabase Auth : le compte Auth doit exister avant l'attribution des droits, ou être créé via le flux d'invitation prévu. La fonction `Couz_attribuer_admin_famille` autorise un administrateur global ou un administrateur familial à ajouter un administrateur sur la cousinade qu'il est autorisé à gérer ; ce contrôle est fait côté Supabase. Les alertes et messages des participants utilisent séparément la fonction Edge `couz-notifications` décrite plus bas.

**À faire avant utilisation :** réexécuter `supabase.sql` pour mettre à jour cette fonction RPC.


### Invitations Supabase et ajout d’administrateur

Les invitations de membres utilisent `supabase.auth.signInWithOtp` : Supabase Auth envoie directement le lien de connexion à l’adresse indiquée. Les invitations d’administrateurs créent d’abord une invitation en attente dans `Couz_admin_invitations`, puis déclenchent l’e-mail Supabase Auth. Le rôle est attribué automatiquement lorsque le compte Auth correspondant est créé ; si le compte existe déjà, le rôle est attribué immédiatement.

Dans la liste des foyers inscrits, le bouton **Ajouter admin** est affiché à côté de **Modifier** et **Supprimer**. Il utilise l’adresse e-mail du foyer et envoie une invitation Supabase.

Après mise à jour, réexécuter le SQL fourni (`supabase.sql` pour l’application principale, ou `supabase-demo-seed.sql` pour la démonstration). Dans Supabase, vérifier également que l’URL du site est autorisée dans Authentication > URL Configuration et que l’envoi d’e-mails Auth est configuré.


## Dernières évolutions — menus et photos

- Le choix du vin se fait maintenant dans l'onglet **Menu**. L'administrateur peut modifier la liste des vins et autoriser 0, 1, 2 ou tous les choix par personne.
- L'entrée, le plat et le dessert sont à sélection unique par personne.
- Le bouton **Modifier mon foyer** est disponible directement depuis l'onglet Menu.
- La déconnexion est mise en évidence en rouge et demande une confirmation.
- Le champ du code de connexion du foyer dispose d'un bouton œil pour afficher/masquer la saisie.
- Les photos de la galerie et la photo du foyer peuvent être affichées depuis un lien Google Drive. Le fichier doit être partagé avec **Toute personne disposant du lien** (accès lecteur). Les liens Drive de type `https://drive.google.com/file/d/ID/view` sont convertis en URL d'aperçu.


## Notifications e-mail et contact organisateur

L'application propose désormais un panneau **Notifications et contact organisateur** dans l'administration :
- adresse e-mail de destination ;
- notification lors d'un virement déclaré ;
- notification lors d'une nouvelle inscription ;
- notification lors de l'enregistrement d'un menu.

Les participants disposent d'un bouton **Message à l'organisateur** dans les onglets Foyer et Menu. Le formulaire transmet le message à l'adresse configurée par l'administrateur.

L'envoi est réalisé côté serveur par la fonction Supabase Edge `couz-notifications` avec Resend. Aucune clé privée d'e-mail ni clé `service_role` n'est placée dans le navigateur.

### Mise en service obligatoire

1. Créer/configurer un compte Resend et vérifier le domaine d'envoi.
2. Depuis le dossier du projet Supabase, déployer la fonction :
   `supabase functions deploy couz-notifications`
3. Définir les secrets serveur :
   `supabase secrets set RESEND_API_KEY=re_xxxxxxxxx EMAIL_FROM="Cousinade <noreply@votre-domaine.fr>"`
4. Réexécuter le fichier `supabase.sql` pour créer la table technique `Couz_notifications_log` utilisée pour limiter le spam des messages participants.
5. Dans l'administration de la cousinade, saisir l'adresse de l'organisateur, cocher les notifications souhaitées, puis cliquer sur **Enregistrer**.

La fonction utilise les variables Supabase `SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` côté serveur. Ne jamais copier la clé `service_role` dans `index.html` ni dans `cousinade-config.js`.

Par défaut, les alertes « virement déclaré » et « nouvelle inscription » sont activées ; « menu enregistré » est désactivée. Les messages des participants sont toujours transmis, indépendamment de ces trois cases. Le formulaire public est limité à cinq messages par adresse IP et par heure pour chaque cousinade.


## Connexion persistante des foyers et récupération des choix

Le formulaire du foyer et la fenêtre de connexion proposent **Se souvenir de moi**. Si la case est cochée, un jeton aléatoire du foyer est conservé sur cet appareil et permet de restaurer la session sans ressaisir l'adresse e-mail et le code. Si elle n'est pas cochée, le jeton reste limité à la session du navigateur. Le bouton **Déconnexion** supprime le jeton mémorisé.

Après reconnexion, les informations du foyer ainsi que les votes et les menus déjà enregistrés sont rechargés depuis Supabase. L'onglet **Mon foyer** affiche un message d'accueil et permet de rouvrir le formulaire avec les informations existantes grâce à **Modifier mon foyer**. Dans l'onglet **Menu**, un message indique si tous les membres ont un menu ou précise les personnes pour lesquelles il manque un choix.

Les votes restent modifiables tant que le sondage est ouvert. Les menus restent modifiables avant la date butoir configurée et tant que le paiement du foyer n'a pas été validé par l'organisateur. Un paiement simplement déclaré n'est pas considéré comme validé.

**Mise à jour Supabase requise :** réexécuter `supabase.sql` dans le SQL Editor. Cette version ajoute uniquement la fonction RPC `Couz_reconnecter_foyer`, qui vérifie le jeton du foyer et restitue ses informations et le contenu de la cousinade. Elle n'ajoute ni ne modifie de table Creamaxx.


## Messagerie interne et accès administrateurs

Le fichier `supabase.sql` ajoute la boîte de réception interne `Couz_messages_organisateur` et ses RPC. Les messages des participants ne déclenchent plus de notification e-mail : ils apparaissent dans le panneau « Messages des participants » de l’onglet Administration. Les administrateurs peuvent actualiser la liste et marquer un message comme lu.

Pour créer ou promouvoir un administrateur familial avec le mot de passe choisi par le super-administrateur, déployer également la fonction Edge :

```bash
npx supabase functions deploy couz-admin-password --project-ref VOTRE_PROJECT_REF
```

La fonction utilise les secrets Supabase `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` fournis automatiquement à l'environnement Edge. Ne jamais placer la clé `service_role` dans le navigateur. Le super-administrateur ou un administrateur familial de la cousinade sélectionnée peut appeler cette fonction. La fonction gère explicitement le preflight CORS OPTIONS, crée ou met à jour le compte Supabase Auth, puis attribue directement le rôle dans `Couz_admins_famille` avec la clé service_role côté serveur. Le formulaire demande le prénom, l'adresse e-mail et le mot de passe initial (par défaut `GloireAmax`, à changer idéalement pour un mot de passe unique). Le compte Auth est créé ou son mot de passe est mis à jour, puis les droits sont attribués à la cousinade sélectionnée. Aucun magic link ni e-mail d’invitation n’est utilisé pour ce parcours : les identifiants sont utilisables immédiatement.


### Où trouver les champs d'ajout/promotion d'un administrateur

Dans l'onglet Administration, connectez-vous avec un compte super-administrateur ou administrateur familial puis cliquez sur « Inviter un administrateur » / « Ajouter un administrateur » dans les actions de la cousinade. Le formulaire dédié affiche l'adresse e-mail, le prénom et le mot de passe initial (prérempli avec `GloireAmax`). Un administrateur familial ne peut ajouter un administrateur que pour sa propre cousinade.


### Ajout d'un administrateur depuis un foyer

Le bouton « Ajouter admin » d'un foyer ouvre le formulaire d'administration avec l'adresse e-mail et le prénom du foyer préremplis. L'administrateur autorisé choisit le mot de passe initial puis valide. La fonction Edge `couz-admin-password` crée ou met à jour le compte Supabase Auth et attribue le compte à `Couz_admins_famille` pour la cousinade active. Aucun magic link n'est utilisé pour ce parcours.

Le fichier `sql-admins-famille.sql` contient la migration SQL ciblée (table/index si nécessaire et politique de lecture des admins familiaux). Il est également possible de retrouver ces changements dans `supabase.sql`. Exécuter le SQL dans Supabase, puis déployer la fonction Edge :

```bash
npx supabase functions deploy couz-admin-password --project-ref VOTRE_PROJECT_REF
```

Le mot de passe n'est jamais stocké dans une table `Couz_` : Supabase Auth le conserve sous forme de hash. La clé `service_role` reste côté Edge Function uniquement.


## Accès administrateur simplifié par foyer

La gestion des administrateurs familiaux est désormais rattachée à `Couz_foyers` : depuis la liste des membres inscrits, le bouton **Ajouter admin** attribue le rôle au foyer et devient **Retirer admin**. Le bouton d'invitation d'administrateur est masqué. Le code de connexion du foyer sert de mot de passe Auth technique uniquement pour les foyers auxquels le rôle admin a été attribué.

### Migration SQL

Exécuter le bloc ajouté à la fin de `supabase.sql` dans le SQL Editor Supabase. Il ajoute `foyer_id`, la table de liaison `Couz_foyer_auth`, la fonction `Couz_definir_admin_foyer` et la fonction de recherche Auth réservée à `service_role`.

### Déploiement Edge

Déployer la nouvelle fonction :

```bash
npx supabase functions deploy couz-household-auth --project-ref ypzhlreiytyblbiwndoo
```

Elle utilise les secrets Supabase Edge `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY`. La clé service_role ne doit jamais être exposée dans le navigateur. Une adresse Auth technique distincte est générée pour chaque foyer/cousinade : aucun compte Auth existant utilisé par une autre application Creamaxx n’est modifié. L’e-mail réel reste celui affiché dans l’application.

### Parcours

1. Un administrateur attribue le rôle au foyer depuis **Membres inscrits**.
2. Le responsable du foyer se connecte avec son e-mail et son code foyer.
3. La fonction Edge crée ou synchronise son identité Auth, puis lie cette identité au rôle familial.
4. Il peut ouvrir l'onglet Administration avec les mêmes identifiants.

Les utilisateurs ordinaires continuent à enregistrer leur foyer puis à répondre au sondage avant d'accéder aux autres rubriques.


## Correctif galerie photos — liens Google Drive et suppression par auteur

- Les liens Google Drive de partage (`/file/d/.../view`, `open?id=...`, `uc?id=...`) sont convertis en URL d'image `uc?export=view&id=...` pour l'affichage dans la galerie. Le fichier doit rester accessible à « Toute personne disposant du lien » en lecteur.
- Les nouvelles photos sont associées au foyer qui les a publiées. Un membre ne voit le bouton de suppression que sur ses propres photos ; un administrateur peut supprimer toutes les photos.
- La fonction RPC `Couz_sauver_donnees_foyer` vérifie également côté base qu'un foyer ne retire pas les photos d'un autre foyer. Les administrateurs conservent la suppression globale via leur accès admin.
- Pour une installation Supabase existante, exécuter `migration-photos-auteur-suppression.sql` dans le SQL Editor. Pour une nouvelle installation, `supabase.sql` contient déjà la fonction mise à jour.
- Les photos historiques sans identifiant de foyer restent supprimables par un administrateur ; leur auteur historique ne peut pas être déduit automatiquement.

## Galerie Google Drive (albums sans copie des images)

La galerie Google Drive utilise l'API Google Drive v3 en lecture seule. Les photos ne sont **jamais téléversées dans Supabase Storage** : Cousinades conserve uniquement les métadonnées (ID, nom et liens d'affichage) nécessaires à l'album. Les liens d'affichage sont lus depuis Google Drive au moment de la consultation.

### Configuration obligatoire

1. Dans [Google Cloud Console](https://console.cloud.google.com/), créez/sélectionnez un projet et activez **Google Drive API**.
2. Créez une **clé API** (aucun secret OAuth n'est requis pour les dossiers publics).
3. Restreignez cette clé à l'API Google Drive et aux URL HTTP de votre site (HTTP referrers), par exemple `https://votre-domaine.fr/*` et votre domaine de préproduction.
4. Dans `Cousinades/index.html`, ajoutez avant `assets/cousinade-config.js` le bloc suivant, en remplaçant la valeur :

```html
<script>window.GOOGLE_DRIVE_API_KEY = 'VOTRE_CLE_API_GOOGLE_RESTREINTE';</script>
```

5. Dans Drive, le dossier et les photos qu'il contient doivent être partagés avec **Toute personne disposant du lien – Lecteur**.
6. Collez le lien du dossier (format `https://drive.google.com/drive/folders/ID`) dans l'onglet Photos.

### Limites connues

- Cette première version lit les images placées directement dans le dossier, pas les sous-dossiers.
- Les dossiers partagés depuis des espaces Google Workspace dont l'administrateur interdit l'accès public ne seront pas lisibles.
- L'affichage dépend des URL de miniatures/contenu délivrées par Google et de ses quotas/disponibilités ; le site ne télécharge ni ne copie les images dans Supabase.
- La clé API est visible dans le navigateur : elle doit impérativement être restreinte par API et par domaines HTTP autorisés. Ce n'est pas une clé secrète OAuth.
- Supprimer un album dans Cousinades retire uniquement sa référence de l'application ; aucun fichier Drive n'est supprimé.


## Options d’accès, choix du lieu et menus provisoires

Pour une base Supabase déjà installée, exécuter une seule fois `migration-options-parcours-lieu.sql` dans SQL Editor. Cette migration ajoute les options à `Couz_cousinades` et les RPC sécurisées pour enregistrer les réglages et vérifier le mot de passe général. Aucun objet Creamaxx existant n’est modifié.

Dans l’administration :
- Le bouton au-dessus du mot de passe active ou désactive la protection générale. Quand elle est activée, le mot de passe est stocké sous forme de hash côté Supabase et vérifié par RPC ; il n’est pas exposé dans les colonnes publiques.
- Le choix du lieu peut être définitif ou soumis à un sondage. Les propositions sont saisies au format JSON dans le champ dédié ; chaque objet comporte `id`, `title`, `photos` (tableau d’URL publiques ; plusieurs images par lieu, ou `photo` pour une seule), `description`, `advantages` et `disadvantages`.
- Le restaurant peut être marqué comme définitif. Tant qu’il ne l’est pas, les menus restent masqués sauf si le mode découverte est autorisé ; un bandeau rappelle alors que les choix sont provisoires.
- Le guide d’accueil se compose selon ces réglages. Il réapparaît automatiquement si la configuration du parcours change.

Les votes du lieu sont enregistrés dans le contenu de la cousinade (`Couz_contenus`) sous `placeVotes`, par foyer.


## Albums photos annuels et synthèse des paiements

- Les photos sont regroupées dans la galerie par année ; chaque année présente une grille de miniatures.
- Les participants peuvent ajouter plusieurs images à l'année souhaitée par sélection de fichiers ou glisser-déposer.
- Les administrateurs seuls peuvent ajouter un dossier Google Drive. Les originaux Drive restent sur Google Drive.
- Le filtre de galerie permet d'afficher toutes les photos ou celles ajoutées par un participant.
- Le téléchargement d'une sélection ou d'un album annuel crée une archive ZIP dans le navigateur (bibliothèque JSZip chargée depuis CDN). Les fichiers Drive qui ne permettent pas le téléchargement direct/CORS peuvent être omis de l'archive ; l'interface indique le nombre d'images indisponibles.
- Les administrateurs disposent d'une impression de synthèse des menus et des paiements depuis le panneau Restaurant / Guinguette.
- Aucun changement de schéma SQL n'est requis pour ces fonctions : les métadonnées des photos (année et auteur) sont enregistrées dans le champ photos existant.

## Mise à jour du 29/12/2026 — sondage du lieu, affichage des menus et photos

1. Exécuter `migration-sondages-menus-photos-storage.sql` dans le SQL Editor Supabase.
2. Déployer la nouvelle Edge Function `couz-photo-upload` (dossier `supabase/functions/couz-photo-upload`) avec les secrets habituels `SUPABASE_URL`, `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY`.
3. Le bucket public `couz-photos` est créé par la migration. La lecture des photos est publique, mais les dépôts passent par l'Edge Function qui vérifie le jeton du foyer ou le rôle administrateur avant l'envoi.
4. Les photos ajoutées via Parcourir ou glisser-déposer sont optimisées puis envoyées dans Supabase Storage. Les albums Google Drive continuent de référencer les originaux Drive sans les copier.
5. Dans Admin > Choix du lieu, le mode « sondage » affiche l'onglet « Choix du lieu ». Le mode « lieu définitivement choisi » masque l'onglet de vote.
6. Dans Admin > Affichage des menus, la case permet de masquer l'onglet Menu et les boutons « Choisir mon menu ». Le réglage est synchronisé dans `Couz_cousinades.menu_enabled`.

La migration est nécessaire avant le déploiement du nouveau JavaScript : la fonction RPC de paramètres reçoit désormais `p_menu_enabled`.


## Correctif authentification photos et affichage des animations

- Le fichier `supabase/config.toml` désactive la vérification JWT du gateway pour `couz-household-auth` et `couz-photo-upload`. Ces fonctions valident elles-mêmes le code/jeton foyer ou la session administrateur. Déployer les fonctions avec cette configuration.
- Exécuter à nouveau `migration-sondages-menus-photos-storage.sql` : elle ajoute `animations_enabled` et met à jour la RPC `Couz_modifier_options_evenement`.
- Dans Administration, la case « Afficher l’onglet Animations » contrôle l’onglet correspondant. Les anciens enregistrements conservent l’affichage par défaut.
