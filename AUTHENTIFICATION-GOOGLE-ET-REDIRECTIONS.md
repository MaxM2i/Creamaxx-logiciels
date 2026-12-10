# Authentification Google et redirections multi-logiciels

## Ce qui est implémenté dans le portail Tournoi

- Bouton « Continuer avec Google » sur la connexion joueur et sur la connexion administrateur.
- Connexion OAuth en flux PKCE avec détection automatique du retour Supabase.
- L'URL de retour applicative est calculée depuis la page qui a lancé l'authentification. Après Google ou confirmation d'e-mail, l'utilisateur revient donc sur le logiciel courant, et non sur une page fixe.
- La création de compte joueur transmet cette URL via `emailRedirectTo`.
- Les appels à la fonction Edge `create-admin` transmettent également `redirect_to` pour que les invitations puissent reprendre la même destination.
- Un contrôle du rôle est fait après le retour Google : un compte joueur ne peut pas ouvrir l'administration et un compte sans rôle admin est refusé pour la connexion administrateur.

Le fichier partagé `assets/supabase-auth.js` expose `window.CreamaxxAuth.getRedirectUrl()` et `window.CreamaxxAuth.signInWithGoogle(client)`. Pour chaque futur logiciel, charger ce fichier après Supabase JS et utiliser la même URL dynamique pour `emailRedirectTo` et `redirectTo`.

## Configuration Supabase à vérifier

1. **Authentication > URL Configuration**
   - `Site URL` : définir une URL publique par défaut de ton portail.
   - `Redirect URLs` : ajouter les URL publiques exactes des logiciels. Exemple : `https://ton-domaine.fr/logiciel-tournoi-ping/index.html`.
   - À chaque nouveau logiciel, ajouter son URL de retour à cette liste. Le code calcule la destination, mais Supabase doit l'autoriser.

2. **Authentication > Providers > Google**
   - Activer Google et renseigner le Client ID et le Client Secret fournis par Google.
   - Dans Google Cloud Console, ajouter comme URI de redirection autorisée :
     `https://ypzhlreiytyblbiwndoo.supabase.co/auth/v1/callback`
   - Cette adresse est le callback Google -> Supabase. Ne pas l'utiliser comme `redirectTo` final de l'application.

3. **E-mails de confirmation**
   - Le lien du modèle peut rester `{{ .ConfirmationURL }}`.
   - Supabase redirigera vers l'URL applicative transmise par `emailRedirectTo`, après validation du jeton.
   - L'adresse de retour doit être présente dans la liste `Redirect URLs`.

## Invitation des administrateurs : action Edge Function requise

Le code client transmet maintenant `redirect_to` à `create-admin`. Le code source de cette fonction Edge n'est pas présent dans cette archive ; il faut donc appliquer le même paramètre dans la fonction déjà déployée.

Pour un appel `inviteUserByEmail` avec le client admin Supabase, utiliser :

```ts
const redirectTo = new URL(body.redirect_to);
if (redirectTo.protocol !== 'https:' && redirectTo.hostname !== 'localhost') {
  throw new Error('URL de redirection non autorisée');
}
// Vérifier aussi l'hôte contre une liste blanche des domaines Créamaxx.
const { data, error } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
  data: { display_name },
  redirectTo: redirectTo.toString()
});
```

Si la fonction utilise `generateLink`, renseigner `options.redirectTo` avec cette même URL. Il faut conserver une liste blanche côté Edge Function : ne jamais accepter une URL de redirection arbitraire fournie par le navigateur.

## À propos du callback

L'URL `/auth/v1/callback` est celle du fournisseur Google. La destination après authentification est l'URL de la page web du logiciel, fournie à Supabase au lancement du flux. Les deux adresses ont donc des rôles différents.
