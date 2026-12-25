# Correctif – synchronisation du foyer et galerie photo

## Données du foyer
- La connexion conserve désormais le jeton de session renvoyé par `Couz_connecter_foyer`.
- Après connexion, les données distantes sont rechargées et fusionnées avec les données locales absentes : foyer, choix de menus, votes, paiements et albums.
- Les dates déjà votées sont rétablies dans l'interface et un foyer ayant déjà des choix de menus peut retrouver l'accès à ses menus même si son ancien vote n'est plus présent dans la session du navigateur.
- Les modifications sont synchronisées avec `Couz_sauver_donnees_foyer` pour les foyers non administrateurs, ou avec les tables `Couz_` pour les administrateurs.

## Galerie
- Les albums Drive sont synchronisés dans les données partagées Cousinades. Les fichiers originaux restent sur Google Drive.
- Les photos ajoutées depuis l'appareil sont optimisées (maximum 2 000 px de côté, JPEG qualité 82 %) puis enregistrées dans le contenu partagé de la cousinade afin que les autres foyers puissent les consulter après connexion.
- L'interface indique si l'album a été synchronisé ou s'il reste uniquement sur l'appareil.

## À vérifier au déploiement
- Le SQL déjà présent dans `supabase.sql` doit être déployé : `Couz_connecter_foyer` doit renvoyer `access_token` et `Couz_sauver_donnees_foyer` doit être disponible.
- Pour les albums Google Drive, le dossier et les fichiers doivent être partagés avec « Toute personne disposant du lien – Lecteur » et la clé API Drive doit être configurée.
- Aucun fichier Google Drive n'est copié dans Supabase Storage.

Aucun test réel sur le projet Supabase n'a été effectué depuis cette archive.
