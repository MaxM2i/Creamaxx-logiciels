/* Utilitaires d'authentification partagés par les logiciels Créamaxx. */
(() => {
  const getRedirectUrl = () => {
    const url = new URL(window.location.href);
    url.hash = '';
    ['code','state','error','error_description','access_token','refresh_token','token_hash','type'].forEach(k => url.searchParams.delete(k));
    return url.origin + url.pathname + url.search;
  };
  const signInWithGoogle = async (client, options = {}) => {
    if (!client?.auth) throw new Error('Client Supabase indisponible.');
    return client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: getRedirectUrl(),
        queryParams: { prompt: 'select_account' },
        ...options
      }
    });
  };
  window.CreamaxxAuth = Object.freeze({ getRedirectUrl, signInWithGoogle });
})();
