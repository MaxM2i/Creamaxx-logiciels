# Modifications — 29 décembre 2026

- L'onglet « Choix du lieu » est affiché uniquement lorsque le mode de décision est `poll`. Le mode `fixed` (lieu retenu) masque l'accès au sondage.
- Ajout du réglage admin `menu_enabled` pour masquer/afficher l'onglet Menu et les boutons « Choisir mon menu ». La navigation directe vers `menu` est également bloquée lorsque le réglage est désactivé.
- Les ajouts photo via sélection de fichiers et glisser-déposer sont optimisés puis téléversés dans le bucket Supabase Storage `couz-photos` par l'Edge Function `couz-photo-upload`.
- L'Edge Function vérifie le jeton du foyer ou le rôle administrateur avant le dépôt. Les liens publics sont ensuite enregistrés dans le payload Cousinades. Les albums Drive ne sont pas copiés dans Storage.
- Migration SQL requise : `migration-sondages-menus-photos-storage.sql`.
- Déploiement Edge requis : `supabase/functions/couz-photo-upload`.

Vérifications statiques : `node --check` sur `assets/cousinade-config.js`, intégrité ZIP et contrôle des IDs HTML. Aucun test de déploiement réel Supabase n'a été effectué.
