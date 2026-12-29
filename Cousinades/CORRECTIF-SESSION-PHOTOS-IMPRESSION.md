# Correctif session foyer, photos et impression

- La synchronisation `Couz_sauver_donnees_foyer` renouvelle maintenant automatiquement le jeton du foyer en cas de réponse « Session foyer invalide », puis retente une fois l'enregistrement.
- L'envoi photo renouvelle également le jeton en cas de refus de session.
- L'Edge Function `couz-photo-upload` valide le jeton par la RPC `Couz_reconnecter_foyer`, ce qui évite le filtre PostgREST fragile sur la colonne `bytea` `access_token_hash`.
- La case de sélection des photos se trouve en bas à droite de chaque vignette.
- Le bouton « Imprimer la synthèse des menus et paiements » est aussi visible en haut de la Vue d'ensemble de l'administration.

## Déploiement requis

Redéployer l'Edge Function `couz-photo-upload` après remplacement de son fichier `index.ts`. Aucun changement SQL n'est nécessaire pour ce correctif, à condition que la RPC `Couz_reconnecter_foyer` de `supabase.sql` soit déjà installée (elle fait partie du schéma fourni).
