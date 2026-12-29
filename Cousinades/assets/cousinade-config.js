  /* ═════════ CONFIGURATION SUPABASE ═════════
       Renseigner l'URL et la clé publishable/anon du projet Supabase.
       Ne jamais placer la clé service_role dans le navigateur. */
    
    const COUSINADE_SLUG = new URLSearchParams(window.location.search).get('cousinade') || 'cousinade-2027';
    const supabaseReady = !!(window.supabase && typeof window.supabase.createClient === 'function'
      && typeof window.SUPABASE_URL === 'string' && window.SUPABASE_URL.startsWith('https://')
      && !window.SUPABASE_URL.includes('VOTRE-PROJET')
      && typeof window.SUPABASE_PUBLISHABLE_KEY === 'string'
      && window.SUPABASE_PUBLISHABLE_KEY.length > 0
      && !window.SUPABASE_PUBLISHABLE_KEY.includes('VOTRE_CLE'));
    const supabaseClient = supabaseReady
      ? window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_PUBLISHABLE_KEY)
      : null;
    
    let adminHouseholds = []; 

    /* ═════════ BASE DE DONNÉES (localStorage + synchronisation Supabase des foyers) ═════════ */
    const DEFAULT_DB = {
      event: {
        title: "Cousinade Grandclément", date: "2027-07-03", hours: "12:00 → 23:00",
        place: "Fontaines-sur-Saône", host: "Julien", password: "cousinade2027",
        deadline: "2027-05-15",
        restoNom: "Le Guinguet de la Saône", restoAdresse: "Quai de Saône, Fontaines-sur-Saône",
        restoSite: "https://www.exemple-resto.fr", rib: "FR76 1234 5678 9012 3456 7890 123 — BIC ABCDEFGG",
        prixAdulte: 35, prixEnfant: 18
      },
      poll: { dates: ["2027-06-05", "2027-06-12", "2027-06-19", "2027-06-26", "2027-07-03", "2027-07-10"], votes: {} },
      menu: {
        entrees: ["Friture d'éperlans sauce tartare",
          "Verticale de légumes confits et tomates, stracciatella crémeuse et chorizo grillé",
          "Charlotte de Piquillos et rillette de thon aux aromates, crumble au parmesan",
          "Plat végétarien"],
        plats: ["Grenouilles (+4€)",
          "Pastilla d'épaule de cochon braisé 5h, épices douces, pomme paillasson, jus brun, miel, citron",
          "Risotto de moules et crevettes, légumes, jus de coquillage crémeux au safran",
          "Plat végétarien"],
        desserts: ["Feuillantine au chocolat et coulis fruits rouges", "Coupe glacée façon vacherin"],
        fromages: ["Assiette de fromages secs (+6€)"],
        enfants: ["Steak haché / frites", "Nuggets de poulet / frites", "Filet de poisson pané / riz"],
        vins: ["Blanc", "Rosé", "Rouge", "Pétillant"],
        maxVins: 4
      },
      options: [
        { id: "vin", name: "Préférence pour le vin", desc: "Blanc · Rosé · Rouge", type: "vin" },
        { id: "baby", name: "Babyfoot + cible de fléchettes", desc: "90€ à répartir, en attente confirmation du restaurant", type: "anim" },
        { id: "biere", name: "Tireuse à bière", desc: "380€ à répartir", type: "anim" }
      ],
      families: [], votes: {}, placeVotes: {}, photos: [],
      notifications: { adminEmail: '', onPaymentDeclared: true, onNewRegistration: true, onMenuSaved: false }
    };
    let DB = load();
    function load() {
      let db;
      try { const s = localStorage.getItem('cousinade_db'); db = s ? JSON.parse(s) : null; } catch (e) { db = null; }
      return migrate(db);
    }
    /* complète les clés manquantes si la base a été créée par une version antérieure */
    function migrate(db) {
      const d = JSON.parse(JSON.stringify(DEFAULT_DB));
      db = db && typeof db === 'object' ? db : {};
      ['menu', 'event', 'poll'].forEach(k => { db[k] = db[k] && typeof db[k] === 'object' ? db[k] : {}; for (const kk in d[k]) if (db[k][kk] === undefined) db[k][kk] = d[k][kk]; });
      ['entrees', 'plats', 'desserts', 'fromages', 'enfants', 'vins'].forEach(k => { if (!Array.isArray(db.menu[k])) db.menu[k] = d.menu[k]; });
      if (!Array.isArray(db.poll.dates)) db.poll.dates = d.poll.dates;
      if (!Number.isInteger(db.menu.maxVins)) db.menu.maxVins = d.menu.maxVins;
      if (!db.poll.votes || typeof db.poll.votes !== 'object') db.poll.votes = {};
      /* normalise les anciens votes (chaînes) vers le format foyer */
      for (const k in db.poll.votes) {
        db.poll.votes[k] = (db.poll.votes[k] || []).map(v => typeof v === 'string' ? { prenom: v, nom: 'Grandclément', membres: [], email: '' } : v);
      }
      ['families', 'options', 'photos'].forEach(k => { if (!Array.isArray(db[k])) db[k] = d[k]; });
      db.options = db.options.filter(o => o.type !== 'vin'); // Les vins sont désormais configurés dans le menu.
      db.families.forEach(f => { f.enfants = Array.isArray(f.enfants) ? f.enfants : []; f.choix = f.choix || {}; f.nom = f.nom || 'Grandclément'; f.conjoint = f.conjoint || ''; f.email = f.email || ''; });
      if (!db.votes || typeof db.votes !== 'object') db.votes = {};
      if (!db.placeVotes || typeof db.placeVotes !== 'object') db.placeVotes = {};
      if (!db.payments || typeof db.payments !== 'object') db.payments = {};
      db.notifications = db.notifications && typeof db.notifications === 'object' ? db.notifications : {};
      db.notifications = {
        adminEmail: String(db.notifications.adminEmail || ''),
        onPaymentDeclared: db.notifications.onPaymentDeclared !== false,
        onNewRegistration: db.notifications.onNewRegistration !== false,
        onMenuSaved: db.notifications.onMenuSaved === true
      };
      return db;
    }
    function save() { localStorage.setItem('cousinade_db', JSON.stringify(DB)); }
    function uid() { return Math.random().toString(36).slice(2, 9); }
    function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2600); }
    const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const fmtDate = d => new Date(d + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    function isEventDateFixed() {
      return activeCousinadeSettings?.date_mode === 'fixed' && !!activeCousinadeSettings?.fixed_date;
    }
    function eventDateLabel() {
      return isEventDateFixed() ? fmtDate(activeCousinadeSettings.fixed_date) : 'à définir';
    }

    /* ═════════ SUPABASE : AUTH ADMIN & GESTION DES FOYERS ═════════ */
    function requireSupabase() {
      if (!supabaseReady || !supabaseClient) throw new Error('Supabase n’est pas configuré dans index.html (URL + clé publishable/anon).');
    }
    let currentAdminRole = null;
    let activeCousinadeId = null;
    let activeCousinadeSlug = COUSINADE_SLUG;
    let availableCousinades = [];
let activeCousinadeSettings = { family_names: ['Grandclément'], date_mode: 'poll', fixed_date: null, date_options: [], access_password_enabled: true, place_mode: 'poll', place_fixed_id: null, place_options: [], restaurant_finalized: true, menu_preview_enabled: false };
let cousinadeSettingsReady = false;
let cousinadeSettingsLoading = null;

function normalizeFamilyNames(value) {
  const values = Array.isArray(value) ? value : String(value || '').split(/[\n,;]+/);
  const clean = [...new Set(values.map(v => String(v || '').trim()).filter(Boolean))];
  return clean.length ? clean : ['Grandclément'];
}
function parseDateOptions(value) {
  return String(value || '').split(/[\n,;,]+/).map(v => v.trim()).filter(Boolean).map(v => {
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(v)) {
      const [d,m,y] = v.split('/'); return `${y}-${m}-${d}`;
    }
    return v;
  }).filter(v => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)));
}
function settingsRestaurantMenuVisible() { return activeCousinadeSettings.menu_enabled !== false && (activeCousinadeSettings.restaurant_finalized !== false || activeCousinadeSettings.menu_preview_enabled === true); }
function updateFeatureNavigationVisibility() {
  const menuVisible = settingsRestaurantMenuVisible();
  const menuNav = document.querySelector('.navlink[data-v="menu"]'); if (menuNav) menuNav.style.display = menuVisible ? '' : 'none';
  document.querySelectorAll('[data-menu-entry]').forEach(button => button.style.display = menuVisible ? '' : 'none');
  const placeNav = document.querySelector('.navlink[data-v="lieu"]'); if (placeNav) placeNav.style.display = activeCousinadeSettings.place_mode === 'poll' ? '' : 'none';
  const animationsNav = document.querySelector('.navlink[data-v="options"]'); if (animationsNav) animationsNav.style.display = activeCousinadeSettings.animations_enabled !== false ? '' : 'none';
}
function applyCousinadeSettings(settings) {
  activeCousinadeSettings = {
    family_names: normalizeFamilyNames(settings?.family_names),
    date_mode: settings?.date_mode === 'fixed' ? 'fixed' : 'poll',
    fixed_date: settings?.fixed_date || null,
    date_options: Array.isArray(settings?.date_options) ? settings.date_options : [],
    access_password_enabled: settings?.access_password_enabled !== false,
    place_mode: settings?.place_mode === 'fixed' ? 'fixed' : 'poll',
    place_fixed_id: settings?.place_fixed_id || null,
    place_options: Array.isArray(settings?.place_options) ? settings.place_options : [],
    restaurant_finalized: settings?.restaurant_finalized !== false,
    menu_preview_enabled: settings?.menu_preview_enabled === true,
    menu_enabled: settings?.menu_enabled !== false,
    animations_enabled: settings?.animations_enabled !== false
  };
  const names = activeCousinadeSettings.family_names;
  ['foNom','pollNom','inNom'].forEach(id => {
    const input = document.getElementById(id);
    if (!input) return;
    let listId = id + 'FamilyNames';
    let list = document.getElementById(listId);
    if (!list) { list = document.createElement('datalist'); list.id = listId; input.insertAdjacentElement('afterend', list); input.setAttribute('list', listId); }
    list.innerHTML = names.map(n => `<option value="${esc(n)}"></option>`).join('');
    if (!input.value || ['Grandclément','Grandclément'].includes(input.value)) input.value = names[0];
  });
  const fixed = activeCousinadeSettings.date_mode === 'fixed' && activeCousinadeSettings.fixed_date;
  const voting = document.getElementById('pollVotingArea');
  const notice = document.getElementById('fixedDateNotice');
  const text = document.getElementById('fixedDateText');
  const intro = document.getElementById('pollIntro');
  const results = document.getElementById('pollResultsCard');
  if (voting) voting.style.display = fixed ? 'none' : '';
  if (notice) notice.style.display = fixed ? 'block' : 'none';
  if (results) results.style.display = fixed ? 'none' : '';
  if (text && fixed) text.textContent = fmtDate(activeCousinadeSettings.fixed_date);
  if (intro) intro.textContent = fixed ? 'La date de cette cousinade a été fixée par les organisateurs.' : 'Sélectionnez toutes les dates qui conviennent à votre foyer, puis validez.';
  const chip = document.getElementById('dateModeChip');
  if (chip) chip.innerHTML = `<span class="dot"></span> ${fixed ? 'Date définitive' : 'Sondage en cours'}`;
  if (!fixed && activeCousinadeSettings.date_options.length) DB.poll.dates = activeCousinadeSettings.date_options.slice();
  if (fixed) DB.event.date = activeCousinadeSettings.fixed_date;
  updateAccessPasswordUI();
  updateFeatureNavigationVisibility();
  renderPlacePoll();
  renderWelcomeGuideIfOpen();
}
async function loadCousinadeSettings(slug = COUSINADE_SLUG) {
  if (!supabaseReady || !supabaseClient) return;
  const { data, error } = await supabaseClient.from('Couz_cousinades')
    .select('family_names,date_mode,fixed_date,date_options,access_password_enabled,place_mode,place_fixed_id,place_options,restaurant_finalized,menu_preview_enabled,menu_enabled,animations_enabled').eq('slug', slug).maybeSingle();
  if (error) { console.warn('Paramètres de cousinade indisponibles :', error.message); return; }
  if (data) { applyCousinadeSettings(data); renderAll(); updateAccessPasswordUI(); }
}

    async function ensureAdminAccess() {
      requireSupabase();
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!session) {
        const credentials = await showFormModal('Connexion administrateur', [
          { name: 'email', label: 'Adresse e-mail', type: 'email', required: true },
          { name: 'password', label: 'Code de connexion du foyer', type: 'password', required: true }
        ]);
        if (!credentials) throw new Error('Connexion annulée');
        // Les administrateurs familiaux utilisent les identifiants du foyer :
        // le code est synchronisé côté Edge avec Supabase Auth uniquement si le foyer est admin.
        const { data: householdAuth, error: householdAuthError } = await supabaseClient.functions.invoke('couz-household-auth', {
          body: { action: 'login', slug: COUSINADE_SLUG, email: credentials.email, access_code: credentials.password }
        });
        if (!householdAuthError && householdAuth?.is_admin) {
          const signed = await supabaseClient.auth.signInWithPassword({ email: householdAuth.auth_email, password: credentials.password });
          if (signed.error) throw signed.error;
        } else {
          const result = await supabaseClient.auth.signInWithPassword(credentials);
          if (result.error) throw result.error;
        }
      }
      const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
      if (userError || !user) throw new Error('Session Supabase invalide.');

      // Le rôle global est déterminé côté base, jamais par la seule adresse e-mail côté client.
      const { data: globalRole, error: globalError } = await supabaseClient
        .from('Couz_admins_global').select('user_id')
        .eq('user_id', user.id).maybeSingle();
      if (globalError) throw globalError;

      if (globalRole) {
        currentAdminRole = 'global';
        const { data: events, error } = await supabaseClient
          .from('Couz_cousinades').select('id,name,slug,family_names,date_mode,fixed_date,date_options,access_password_enabled,place_mode,place_fixed_id,place_options,restaurant_finalized,menu_preview_enabled,menu_enabled,animations_enabled').order('name');
        if (error) throw error;
        availableCousinades = events || [];
        if (!availableCousinades.length) throw new Error('Aucune cousinade créée. Créez-en une depuis la console globale.');
        const selected = availableCousinades.find(x => x.slug === COUSINADE_SLUG) || availableCousinades[0];
        activeCousinadeId = selected.id;
        activeCousinadeSlug = selected.slug;
        return;
      }

      const { data: event, error: eventError } = await supabaseClient
        .from('Couz_cousinades').select('id,name,slug,family_names,date_mode,fixed_date,date_options,access_password_enabled,place_mode,place_fixed_id,place_options,restaurant_finalized,menu_preview_enabled,menu_enabled,animations_enabled').eq('slug', COUSINADE_SLUG).single();
      if (eventError || !event) throw new Error('Cousinade introuvable dans Supabase.');
      const { data: membership, error } = await supabaseClient
        .from('Couz_admins_famille').select('id')
        .eq('user_id', user.id).eq('cousinade_id', event.id).maybeSingle();
      if (error || !membership) {
        await supabaseClient.auth.signOut();
        throw new Error('Ce compte n’est pas administrateur de cette cousinade.');
      }
      currentAdminRole = 'family';
      activeCousinadeId = event.id;
      activeCousinadeSlug = event.slug;
      availableCousinades = [event];
    }

    async function switchAdminCousinade(slug) {
      if (currentAdminRole !== 'global') return;
      const event = availableCousinades.find(x => x.slug === slug);
      if (!event) return;
      activeCousinadeId = event.id;
      activeCousinadeSlug = event.slug;
      const { data: savedEventData, error: savedEventError } = await supabaseClient
        .from('Couz_contenus').select('payload').eq('cousinade_id', event.id).maybeSingle();
      if (savedEventError) throw savedEventError;
      DB = savedEventData?.payload ? migrate(savedEventData.payload) : migrate(null);
      applyCousinadeSettings(event);
      localStorage.setItem('cousinade_db', JSON.stringify(DB));
      renderAll();
      await loadAdminHouseholds();
      const label = document.getElementById('adminCousinadeName');
      if (label) label.textContent = event.name;
    }

    function openAdminModal(id) {
      const modal = document.getElementById(id);
      if (!modal) return;
      modal.classList.add('open');
      const firstInput = modal.querySelector('input');
      if (firstInput) setTimeout(() => firstInput.focus(), 0);
    }
    function closeAdminModal(id) {
      const modal = document.getElementById(id);
      if (modal) modal.classList.remove('open');
    }
    function slugifyCousinade(value) {
      return String(value || '').toLowerCase().normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
    }
    function createCousinadeFromAdmin() {
      if (currentAdminRole !== 'global') return;
      const nameInput = document.getElementById('newCousinadeName');
      const slugInput = document.getElementById('newCousinadeSlug');
      const errorBox = document.getElementById('createCousinadeError');
      nameInput.value = '';
      slugInput.value = '';
      const familyInput = document.getElementById('newCousinadeFamilies'); if (familyInput) familyInput.value = 'Grandclément';
      const modeInput = document.getElementById('newCousinadeDateMode'); if (modeInput) modeInput.value = 'poll';
      const fixedInput = document.getElementById('newCousinadeFixedDate'); if (fixedInput) fixedInput.value = '';
      const datesInput = document.getElementById('newCousinadePollDates'); if (datesInput) datesInput.value = '';
      updateNewCousinadeDateFields();
      errorBox.textContent = '';
      openAdminModal('createCousinadeModal');
    }
    function updateNewCousinadeDateFields() {
  const mode = document.getElementById('newCousinadeDateMode')?.value || 'poll';
  const fixedBox = document.getElementById('newCousinadeFixedDateBox');
  const pollBox = document.getElementById('newCousinadePollDatesBox');
  if (fixedBox) fixedBox.style.display = mode === 'fixed' ? 'block' : 'none';
  if (pollBox) pollBox.style.display = mode === 'poll' ? 'block' : 'none';
}
async function submitCreateCousinade(event) {
      event.preventDefault();
      if (currentAdminRole !== 'global') return;
      const name = document.getElementById('newCousinadeName').value.trim();
      const slug = document.getElementById('newCousinadeSlug').value.trim();
      const errorBox = document.getElementById('createCousinadeError');
      const submit = document.querySelector('#createCousinadeForm button[type="submit"]');
      if (!name || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
        errorBox.textContent = 'Vérifiez le nom et le format de l’identifiant URL.';
        return;
      }
      const dateMode = document.getElementById('newCousinadeDateMode')?.value || 'poll';
      const fixedDate = document.getElementById('newCousinadeFixedDate')?.value || '';
      const dateOptions = parseDateOptions(document.getElementById('newCousinadePollDates')?.value || '');
      if (dateMode === 'fixed' && !fixedDate) { errorBox.textContent = 'Choisissez la date définitive de la cousinade.'; return; }
      if (dateMode === 'poll' && dateOptions.length < 2) { errorBox.textContent = 'Ajoutez au moins deux dates valides pour le sondage.'; return; }
      submit.disabled = true;
      submit.textContent = 'Création…';
      errorBox.textContent = '';
      try {
        const { data, error } = await supabaseClient.from('Couz_cousinades')
          .insert({
          name, slug,
          family_names: normalizeFamilyNames(document.getElementById('newCousinadeFamilies')?.value),
          date_mode: document.getElementById('newCousinadeDateMode')?.value || 'poll',
          fixed_date: document.getElementById('newCousinadeDateMode')?.value === 'fixed'
            ? (document.getElementById('newCousinadeFixedDate')?.value || null) : null,
          date_options: document.getElementById('newCousinadeDateMode')?.value === 'poll'
            ? parseDateOptions(document.getElementById('newCousinadePollDates')?.value) : []
        }).select('id,name,slug,family_names,date_mode,fixed_date,date_options,access_password_enabled,place_mode,place_fixed_id,place_options,restaurant_finalized,menu_preview_enabled,menu_enabled,animations_enabled').single();
        if (error) throw error;
        availableCousinades.push(data);
        activeCousinadeId = data.id;
        activeCousinadeSlug = data.slug;
        DB = migrate(null);
        DB.event.title = name;
        if (data.date_mode === 'fixed' && data.fixed_date) DB.event.date = data.fixed_date;
        if (data.date_mode === 'poll' && Array.isArray(data.date_options)) DB.poll.dates = data.date_options.slice();
        applyCousinadeSettings(data);
        localStorage.setItem('cousinade_db', JSON.stringify(DB));
        save();
        closeAdminModal('createCousinadeModal');
        renderAdminCousinadeControls();
        renderAll();
        await loadAdminHouseholds();
        toast('Cousinade créée.');
      } catch (error) {
        errorBox.textContent = 'Création impossible : ' + (error.message || error);
      } finally {
        submit.disabled = false;
        submit.textContent = 'Créer la cousinade';
      }
    }

    
function currentCousinadeInviteUrl() {
  const url = new URL(window.location.href);
  url.searchParams.set('cousinade', activeCousinadeSlug || COUSINADE_SLUG);
  url.hash = '';
  return url.toString();
}
function updateInvitationMessage() {
  const kind = document.getElementById('invitationKind')?.value || 'member';
  const email = document.getElementById('invitationEmail')?.value.trim() || '';
  const c = availableCousinades.find(x => x.id === activeCousinadeId) || availableCousinades[0] || {};
  const name = c.name || activeCousinadeSlug || 'notre cousinade';
  const link = currentCousinadeInviteUrl();
  const help = document.getElementById('invitationHelp');
  const copy = document.getElementById('copyInvitationButton');
  const adminSubmit = document.getElementById('sendAdminInvitationButton');
  const message = document.getElementById('invitationMessage');
  if (kind === 'admin') {
    if (help) help.textContent = 'Un e-mail Supabase Auth sera envoyé. Les droits administrateur seront activés à la création ou à la confirmation du compte.';
    if (copy) copy.style.display = 'none';
    if (adminSubmit) { adminSubmit.style.display = 'inline-flex'; adminSubmit.textContent = 'Attribuer les droits admin'; }
    if (message) message.value = `Bonjour,\\n\\nJe t’invite à devenir administrateur de « ${name} ». Ton compte doit être créé dans l’application. Une fois les droits attribués, connecte-toi avec ton adresse e-mail et ton mot de passe ici :\\n${link}\\n\\nÀ bientôt !`;
  } else {
    if (help) help.textContent = 'Supabase Auth enverra directement un e-mail d’invitation contenant le lien de connexion à cette cousinade.';
    if (copy) copy.style.display = 'none';
    if (adminSubmit) { adminSubmit.style.display = 'inline-flex'; adminSubmit.textContent = 'Envoyer l’invitation Supabase'; }
    if (message) message.value = `Bonjour${email ? '' : ' à tous'},\\n\\nNous t’invitons à participer à « ${name} ». Ouvre ce lien pour accéder à la cousinade :\\n${link}\\n\\nTu pourras enregistrer ton foyer, ajouter les membres de ta famille, répondre au sondage de dates et renseigner les menus.\\n\\nÀ bientôt !`;
  }
}
function openInvitationModal(kind = 'member', householdId = null) {
  if (kind === 'admin') return toast('Utilisez le bouton Ajouter admin dans la liste des foyers inscrits.');
  if (!currentAdminRole || !activeCousinadeId) return toast('Accès administrateur requis.');
  const modal = document.getElementById('invitationModal');
  const type = document.getElementById('invitationKind');
  const email = document.getElementById('invitationEmail');
  const error = document.getElementById('invitationError');
  if (type) type.value = kind;
  if (email) email.value = '';
  if (error) error.textContent = '';
  updateInvitationMessage();
  if (modal) modal.classList.add('open');
  setTimeout(() => email?.focus(), 0);
}
async function copyInvitationMessage() {
  const message = document.getElementById('invitationMessage')?.value || '';
  try {
    await navigator.clipboard.writeText(message);
    toast('Message d’invitation copié.');
  } catch (_) {
    const area = document.getElementById('invitationMessage');
    area.focus(); area.select();
    try { document.execCommand('copy'); toast('Message d’invitation copié.'); }
    catch (e) { toast('Sélectionnez le texte pour le copier.'); }
  }
}
async function submitInvitation(event) {
  event.preventDefault();
  const kind = document.getElementById('invitationKind').value;
  const email = document.getElementById('invitationEmail').value.trim();
  const errorBox = document.getElementById('invitationError');
  const submit = document.getElementById('sendAdminInvitationButton');
  errorBox.textContent = '';
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errorBox.textContent = 'Saisissez une adresse e-mail valide.'; return;
  }
  if (kind === 'member') {
    if (submit) { submit.disabled = true; submit.textContent = 'Envoi…'; }
    try {
      requireSupabase();
      const { error } = await supabaseClient.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: currentCousinadeInviteUrl() }
      });
      if (error) throw error;
      const help = document.getElementById('invitationHelp');
      if (help) help.textContent = 'Invitation envoyée par Supabase Auth. Le destinataire recevra un e-mail de connexion pour accéder à cette cousinade.';
      toast('Invitation Supabase envoyée à ' + email + '.');
    } catch (e) {
      errorBox.textContent = 'Envoi de l’invitation impossible : ' + (e.message || e);
    } finally {
      if (submit) { submit.disabled = false; submit.textContent = 'Envoyer l’invitation Supabase'; }
    }
    return;
  }
  if (!currentAdminRole || !activeCousinadeId) {
    errorBox.textContent = 'Accès administrateur requis.'; return;
  }
  if (submit) { submit.disabled = true; submit.textContent = 'Attribution…'; }
  try {
    requireSupabase();
    const { error: inviteError } = await supabaseClient.rpc('Couz_inviter_admin_famille', {
      p_email: email, p_cousinade_id: activeCousinadeId
    });
    if (inviteError) throw inviteError;
    const { error: authError } = await supabaseClient.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: currentCousinadeInviteUrl() }
    });
    if (authError) throw authError;
    const help = document.getElementById('invitationHelp');
    if (help) help.textContent = 'Invitation envoyée par Supabase Auth. Les droits administrateur de cette cousinade seront activés automatiquement lorsque le destinataire aura créé ou confirmé son compte.';
    if (submit) submit.style.display = 'none';
    toast('Invitation administrateur Supabase envoyée à ' + email + '.');
  } catch (e) {
    errorBox.textContent = 'Invitation administrateur impossible : ' + (e.message || e);
  } finally {
    if (submit) { submit.disabled = false; submit.textContent = 'Attribuer les droits admin'; }
  }
}

function assignFamilyAdmin(householdId = null) {
      if (!currentAdminRole || !activeCousinadeId) return;
      const selected = availableCousinades.find(c => c.id === activeCousinadeId);
      const household = householdId ? adminHouseholds.find(h => h.id === householdId) : null;
      if (householdId && !household) return toast('Foyer introuvable.');
      if (household && !String(household.email || '').trim()) return toast('Ce foyer ne possède pas d’adresse e-mail.');
      document.getElementById('assignFamilyAdminCousinade').textContent = selected?.name || activeCousinadeSlug;
      document.getElementById('familyAdminEmail').value = household?.email || '';
      document.getElementById('familyAdminFirstName').value = household?.first_name || '';
      document.getElementById('familyAdminPassword').value = '';
      document.getElementById('assignFamilyAdminError').textContent = '';
      const title = document.getElementById('assignFamilyAdminTitle');
      if (title) title.textContent = household ? 'Ajouter ce foyer comme administrateur' : 'Ajouter un administrateur familial';
      openAdminModal('assignFamilyAdminModal');
      document.getElementById('familyAdminPassword')?.focus();
    }
    async function submitAssignFamilyAdmin(event) {
      event.preventDefault();
      if (!currentAdminRole || !activeCousinadeId) return;
      const email = document.getElementById('familyAdminEmail').value.trim();
      const errorBox = document.getElementById('assignFamilyAdminError');
      const submit = document.querySelector('#assignFamilyAdminForm button[type="submit"]');
      if (!email) return;
      if (!document.getElementById('familyAdminFirstName')?.value.trim()) { errorBox.textContent = 'Indiquez le prénom de l’administrateur.'; return; }
      submit.disabled = true; submit.textContent = 'Création…'; errorBox.textContent = '';
      try {
        requireSupabase();
        const password = document.getElementById('familyAdminPassword')?.value || '';
        if (password.length < 8) throw new Error('Le mot de passe doit contenir au moins 8 caractères.');
        const { data: { session } } = await supabaseClient.auth.getSession();
        const { error: authError } = await supabaseClient.functions.invoke('couz-admin-password', {
          body: { email, password, first_name: document.getElementById('familyAdminFirstName')?.value.trim(), cousinade_id: activeCousinadeId },
          headers: session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}
        });
        if (authError) {
          let detail = authError.message || 'Erreur inconnue lors de la création du compte.';
          const context = authError.context;
          try {
            if (context && typeof context.json === 'function') {
              const payload = await context.json();
              if (payload?.error) detail = typeof payload.error === 'string' ? payload.error : JSON.stringify(payload.error);
              else if (payload?.message) detail = payload.message;
              else if (payload) detail = JSON.stringify(payload);
            } else if (context && typeof context === 'object') {
              detail = context.message || context.error_description || context.error || JSON.stringify(context);
            }
          } catch (_) {
            if (context && typeof context === 'object' && context.message) detail = context.message;
          }
          throw new Error(String(detail));
        }
        closeAdminModal('assignFamilyAdminModal');
        await loadAdminAccounts();
        toast('Compte administrateur créé ou mis à jour avec le mot de passe défini.');
      } catch (error) {
        const detail = error?.message && typeof error.message === 'string'
          ? error.message
          : (typeof error === 'string' ? error : JSON.stringify(error));
        errorBox.textContent = 'Ajout administrateur impossible : ' + (detail || 'Erreur inconnue.');
        console.error('Erreur ajout administrateur familial', error);
      } finally { submit.disabled = false; submit.textContent = 'Ajouter l’administrateur'; }
    }

    function renderAdminCousinadeControls() {
      const host = document.getElementById('adminCousinadeControls');
      if (!host) return;
      if (currentAdminRole === 'global') {
        host.innerHTML = `<div class="admin-actions">
          <div style="display:flex;flex-direction:column;gap:7px;min-width:min(100%,260px);flex:1">
            <label for="adminCousinadeSelect" style="margin:0">Cousinade active</label>
            <select id="adminCousinadeSelect" onchange="switchAdminCousinade(this.value)">
              ${availableCousinades.map(c => `<option value="${esc(c.slug)}" ${c.slug===activeCousinadeSlug?'selected':''}>${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <button class="admin-action" type="button" onclick="createCousinadeFromAdmin()">
            <span class="admin-action-icon">＋</span>
            <span class="admin-action-copy"><strong>Créer une cousinade</strong><small>Ajouter un nouvel événement familial</small></span>
          </button>
          <button class="admin-action" type="button" onclick="openInvitationModal('member')">
            <span class="admin-action-icon">✉</span>
            <span class="admin-action-copy"><strong>Inviter un membre</strong><small>Partager le lien de la cousinade</small></span>
          </button>
        </div>`;
      } else {
        const c = availableCousinades[0];
        host.innerHTML = `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:12px 0">
          <p class="lead" style="font-size:13px;margin:0">Administration familiale : ${esc(c?.name || activeCousinadeSlug)}</p>
          <button class="btn ghost small" type="button" onclick="openInvitationModal('member')">✉ Inviter un membre</button>
          <button class="btn ghost small" type="button" onclick="openAdminDateSettings()">📅 Modifier le choix de la date</button>
        </div>`;
      }
    }
    async function syncHouseholdToSupabase(f) {
      if (!supabaseReady) return;
      const tokenKey = 'cousinade_household_token_' + COUSINADE_SLUG + '_' + f.id;
      let accessToken = localStorage.getItem(tokenKey);
      if (!accessToken) {
        accessToken = crypto.randomUUID() + crypto.randomUUID();
        localStorage.setItem(tokenKey, accessToken);
      }
      const { data, error } = await supabaseClient.rpc('Couz_upsert_foyer', {
        p_slug: COUSINADE_SLUG,
        p_access_token: accessToken,
        p_first_name: f.prenom,
        p_last_name: f.nom,
        p_spouse: f.conjoint || '',
        p_email: f.email || '',
        p_children: f.enfants || [],
        p_photo_url: (typeof f.photo === 'string' && f.photo.startsWith('http')) ? f.photo : null
      });
      if (error) throw error;
      f.supabase_id = data;
      save();
    }
    async function migrateLocalHouseholdsToSupabase() {
      if (!await showConfirmModal('Importer les foyers', `Importer ${DB.families.length} foyer(s) actuellement présents dans le navigateur vers Supabase ?`)) return;
      let count = 0;
      try {
        for (const family of DB.families) {
          await syncHouseholdToSupabase(family);
          count++;
        }
        toast(`✓ ${count} foyer(s) importé(s) dans Supabase`);
        await loadAdminHouseholds();
      } catch (err) {
        toast(`Import interrompu après ${count} foyer(s) : ${err.message || err}`);
      }
    }
    async function loadAdminAccounts() {
      const host = document.getElementById('adminAccountsList');
      if (!host || !activeCousinadeId || !currentAdminRole) return;
      try {
        const { data, error } = await supabaseClient.rpc('Couz_lister_admins_famille', { p_cousinade_id: activeCousinadeId });
        if (error) throw error;
        const admins = data || [];
        host.innerHTML = admins.length ? admins.map(a => `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid var(--line)"><span><b>${esc(a.email || 'Compte sans e-mail')}</b></span><span style="display:flex;align-items:center;gap:8px"><small style="color:var(--muted)">${a.role === 'global' ? 'Super-administrateur' : 'Administrateur familial'}</small>${currentAdminRole === 'global' && a.role !== 'global' ? `<button class="btn danger small" onclick="removeFamilyAdmin('${esc(a.email || '')}')">Supprimer admin</button>` : ''}</span></div>`).join('') : '<p class="lead" style="font-size:13px">Aucun administrateur attribué à cette cousinade.</p>';
      } catch (e) {
        host.innerHTML = `<p style="color:var(--bad);font-size:13px">Liste des administrateurs indisponible : ${esc(e.message || e)}. Vérifiez que le SQL de mise à jour a été exécuté.</p>`;
      }
    }

    async function removeFamilyAdmin(email) {
      if (currentAdminRole !== 'global') return toast('Seul le super-administrateur peut supprimer un administrateur familial.');
      if (!email) return toast('Adresse e-mail de l’administrateur introuvable.');
      if (!await showConfirmModal('Supprimer cet administrateur', `Retirer les droits administrateur de ${email} pour cette cousinade ? Son compte Supabase et son accès éventuel aux autres cousinades ne seront pas supprimés.`)) return;
      try {
        const { error } = await supabaseClient.rpc('Couz_supprimer_admin_famille', {
          p_email: email, p_cousinade_id: activeCousinadeId
        });
        if (error) throw error;
        await loadAdminAccounts();
        toast(`Les droits administrateur de ${email} ont été retirés pour cette cousinade.`);
      } catch (e) {
        toast('Suppression impossible : ' + (e.message || e));
      }
    }

    async function loadAdminHouseholds() {
      const box = document.getElementById('adminHouseholds');
      if (!box) return;
      try {
        requireSupabase();
        if (!activeCousinadeId) throw new Error('Aucune cousinade sélectionnée.');
        const { data, error } = await supabaseClient.from('Couz_foyers')
          .select('*').eq('cousinade_id', activeCousinadeId).order('created_at', { ascending: false });
        if (error) throw error;
        adminHouseholds = data || [];
        const { data: adminRows, error: adminRowsError } = await supabaseClient.from('Couz_admins_famille')
          .select('foyer_id').eq('cousinade_id', activeCousinadeId);
        if (adminRowsError) throw adminRowsError;
        const adminFoyerIds = new Set((adminRows || []).map(row => row.foyer_id).filter(Boolean));
        adminHouseholds.forEach(h => { h.is_admin = adminFoyerIds.has(h.id); });
        await loadAdminAccounts();
        if (!adminHouseholds.length) {
          box.innerHTML = '<p class="lead" style="font-size:13px">Aucun foyer inscrit dans Supabase pour cette cousinade.</p>';
          return;
        }
        box.innerHTML = adminHouseholds.map(h => {
          const members = [h.first_name, h.spouse, ...(Array.isArray(h.children) ? h.children : [])].filter(Boolean);
          return `<div class="card" style="padding:14px;margin:10px 0">
            <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-start">
              <div style="min-width:220px;flex:1">
                <b>${esc(h.first_name)} ${esc(h.last_name)}</b>
                <div style="color:var(--muted);font-size:13px;margin-top:5px">${esc(h.email || 'Sans e-mail')} · ${members.length} membre(s)</div>
                <div style="font-size:13px;margin-top:5px">${members.map(esc).join(' · ')}</div>
                <div style="font-size:11px;color:var(--muted);margin-top:5px">Inscrit le ${new Date(h.created_at).toLocaleString('fr-FR')}</div>
              </div>
              <div style="display:flex;gap:7px;flex-wrap:wrap">
                <button class="btn ghost small" onclick="editAdminHousehold('${h.id}')">✎ Modifier</button>
                <button class="btn ${h.is_admin ? 'danger' : 'ghost'} small" onclick="toggleHouseholdAdmin('${h.id}', ${h.is_admin ? 'false' : 'true'})" ${h.email ? '' : 'disabled title="Aucune adresse e-mail enregistrée"'}>${h.is_admin ? '♙ Retirer admin' : '♙ Ajouter admin'}</button>
                <button class="btn danger small" onclick="deleteAdminHousehold('${h.id}')">Supprimer</button>
              </div>
            </div></div>`;
        }).join('');
      } catch (err) {
        box.innerHTML = `<p style="color:var(--bad);font-size:13px">${esc(err.message || err)}</p>`;
      }
    }
    async function toggleHouseholdAdmin(householdId, enabled) {
      if (!currentAdminRole || !activeCousinadeId) return toast('Accès administrateur requis.');
      const household = adminHouseholds.find(item => item.id === householdId);
      if (!household) return toast('Foyer introuvable.');
      const action = enabled ? 'attribuer' : 'retirer';
      if (!await showConfirmModal(enabled ? 'Ajouter cet administrateur' : 'Retirer cet administrateur',
        `Voulez-vous ${action} les droits administrateur à ${household.first_name} ${household.last_name} ?`)) return;
      try {
        const { error } = await supabaseClient.rpc('Couz_definir_admin_foyer', {
          p_foyer_id: householdId, p_enabled: !!enabled
        });
        if (error) throw error;
        await loadAdminHouseholds();
        toast(enabled ? 'Droits administrateur attribués au foyer.' : 'Droits administrateur retirés.');
      } catch (error) {
        toast('Modification des droits impossible : ' + (error.message || error));
        console.error('Couz_definir_admin_foyer', error);
      }
    }

    async function editAdminHousehold(id) {
      const h = adminHouseholds.find(x => x.id === id); if (!h) return;
      const values = await showFormModal('Modifier le foyer', [
        { name: 'first', label: 'Prénom du responsable', value: h.first_name, required: true },
        { name: 'last', label: 'Nom de famille', value: h.last_name, required: true },
        { name: 'spouse', label: 'Conjoint(e)', value: h.spouse || '' },
        { name: 'email', label: 'Adresse e-mail', type: 'email', value: h.email || '' },
        { name: 'children', label: 'Enfants (un prénom par ligne)', type: 'textarea', value: (h.children || []).join('\n') },
        { name: 'photo', label: 'URL de la photo du foyer', type: 'url', value: h.photo_url || '' }
      ]);
      if (!values) return;
      const children = values.children.split('\n').map(x => x.trim()).filter(Boolean);
      const { error } = await supabaseClient.from('Couz_foyers').update({
        first_name: values.first.trim(), last_name: values.last.trim(), spouse: values.spouse.trim(),
        email: values.email.trim(), children, photo_url: values.photo.trim() || null, updated_at: new Date().toISOString()
      }).eq('id', id);
      if (error) return toast('Erreur de modification : ' + error.message);
      const local = DB.families.find(f => f.supabase_id === id);
      if (local) Object.assign(local, { prenom:values.first.trim(), nom:values.last.trim(), conjoint:values.spouse.trim(), email:values.email.trim(), enfants:children });
      save(); await loadAdminHouseholds(); renderAdminPayments(); toast('✓ Foyer modifié');
    }
    async function deleteAdminHousehold(id) {
      const h = adminHouseholds.find(x => x.id === id); if (!h) return;
      if (!await showConfirmModal('Supprimer le foyer', `Supprimer définitivement le foyer ${h.first_name} ${h.last_name} ?`)) return;
      const { error } = await supabaseClient.from('Couz_foyers').delete().eq('id', id);
      if (error) return toast('Erreur de suppression : ' + error.message);
      const localFamily = DB.families.find(f =>
        String(f.supabase_id) === String(id) ||
        (f.prenom === h.first_name && (f.nom || '') === (h.last_name || ''))
      );
      const removedHead = localFamily?.prenom || h.first_name;
      const removedLast = localFamily?.nom || h.last_name || '';
      const removedNames = [removedHead, localFamily?.conjoint || h.spouse, ...(localFamily?.enfants || h.children || [])].filter(Boolean);
      const removedLocalId = localFamily?.id;
      DB.families = DB.families.filter(f =>
        String(f.supabase_id) !== String(id) &&
        !(f.prenom === h.first_name && (f.nom || '') === (h.last_name || ''))
      );
      if (removedLocalId != null) delete DB.payments[removedLocalId];
      delete DB.payments[id];
      Object.keys(DB.votes || {}).forEach(key => {
        DB.votes[key] = (DB.votes[key] || []).filter(v => !removedNames.includes(v));
      });
      Object.keys(DB.poll?.votes || {}).forEach(date => {
        DB.poll.votes[date] = (DB.poll.votes[date] || []).filter(v =>
          !(v.prenom === removedHead && (v.nom || '') === removedLast)
        );
      });
      if (removedLocalId != null) selectedPaymentHouseholds.delete(String(removedLocalId));
      save();
      renderHome(); renderRecap(); renderAdminPayments();
      await loadAdminHouseholds();
      toast('✓ Foyer supprimé des familles, participants, menus et paiements');
    }

    /* ═════════ LOGIN ═════════ */
    function syncLoginPasswordVisibility(visible) {
      const input = document.getElementById('pwd');
      const checkbox = document.getElementById('showPwd');
      if (!input || !checkbox) return;

      input.type = visible ? 'text' : 'password';
      checkbox.checked = visible;

      const button = input.closest('.password-field')?.querySelector('.password-toggle');
      if (button) {
        button.setAttribute('aria-label', visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
        const icon = button.querySelector('i');
        if (icon) icon.className = visible ? 'far fa-eye-slash' : 'far fa-eye';
      }
    }

    const showPwdCheckbox = document.getElementById('showPwd');
    if (showPwdCheckbox) {
      showPwdCheckbox.addEventListener('change', () => {
        syncLoginPasswordVisibility(showPwdCheckbox.checked);
      });
    }

    document.addEventListener('click', event => {
      const button = event.target.closest?.('.password-toggle');
      if (!button) return;

      const input = button.closest('.password-field')?.querySelector('input');
      if (!input) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (input.id === 'pwd') syncLoginPasswordVisibility(input.type === 'password');
      else {
        const visible = input.type === 'password';
        input.type = visible ? 'text' : 'password';
        button.setAttribute('aria-label', visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
        const icon = button.querySelector('i'); if (icon) icon.className = visible ? 'far fa-eye-slash' : 'far fa-eye';
      }
    });

    requestAnimationFrame(() => syncLoginPasswordVisibility(false));

    async function doLogin() {
      await initializeHouseholdSync();
      const v = document.getElementById('pwd').value;
      let accepted = activeCousinadeSettings.access_password_enabled === false;
      if (!accepted && supabaseReady && supabaseClient) {
        try {
          const { data, error } = await supabaseClient.rpc('Couz_verifier_acces_cousinade', { p_slug: COUSINADE_SLUG, p_password: v });
          if (error) throw error;
          accepted = data === true;
        } catch (error) {
          console.warn('Vérification du mot de passe de la cousinade impossible :', error.message || error);
          const message = document.getElementById('loginErr');
          if (message) { message.textContent = 'Vérification indisponible. Réessayez ou contactez l’organisateur.'; message.style.display = 'block'; }
          return;
        }
      } else if (!accepted) accepted = v === DB.event.password;
      if (accepted) {
        if (activeCousinadeSettings.access_password_enabled !== false && document.getElementById('rememberPwd').checked) localStorage.setItem('cousinade_pwd', v);
        else localStorage.removeItem('cousinade_pwd');
        sessionStorage.setItem('cousinade_ok', '1'); openApp();
      } else { document.getElementById('loginErr').style.display = 'block'; }
    }
    document.getElementById('pwd').addEventListener('keydown', e => { if (e.key === 'Enter') doLogin(); });
    async function logout() {
      if (!await showConfirmModal('Déconnexion', 'Voulez-vous vraiment vous déconnecter de la cousinade ?')) return;
      if (supabaseClient) await supabaseClient.auth.signOut();
      clearHouseholdRememberedSession();
      sessionStorage.clear(); location.reload();
    }
    async function openApp() {
      await initializeHouseholdSync();
      document.getElementById('login').style.display = 'none';
      document.getElementById('app').style.display = 'block';
      const logoutButton = document.getElementById('navLogout');
      if (logoutButton) { logoutButton.classList.add('danger'); logoutButton.style.color = 'var(--danger, #c0392b)'; logoutButton.style.background = 'rgba(192,57,43,.10)'; logoutButton.style.borderColor = 'rgba(192,57,43,.35)'; }
      renderAll();
    }

    /* ═════════ NAVIGATION ═════════ */
    async function go(v) {
      if (v === 'admin' && !currentAdminRole) {
        try {
          await ensureAdminAccess();
          sessionStorage.setItem('cousinade_admin', '1');
          renderAdminCousinadeControls();
          toast('✓ Accès administrateur Supabase accordé');
        } catch (err) {
          toast('Accès administrateur refusé : ' + (err.message || err));
          v = 'sondage';
        }
      }
      if (v === 'menu' && !settingsRestaurantMenuVisible()) { toast('Les menus seront accessibles lorsque le restaurant sera définitivement choisi.'); v = 'accueil'; }
      if (v === 'options' && activeCousinadeSettings.animations_enabled === false) { toast('Les animations ne sont pas affichées pour cette cousinade.'); v = 'accueil'; }
      const hasRegisteredHousehold = !!(sessionStorage.getItem('cousinade_family_id') || localStorage.getItem('cousinade_household_id_' + COUSINADE_SLUG));
      if (!isCousinadeAdmin() && v !== 'foyer' && v !== 'admin' && !hasRegisteredHousehold) {
        toast('Enregistrez d’abord votre foyer pour continuer.');
        v = 'foyer';
      } else if (!isCousinadeAdmin() && v !== 'foyer' && v !== 'sondage' && v !== 'admin' && !sessionStorage.getItem('cousinade_voted')) {
        toast('🗳 Répondez d’abord au sondage pour accéder au reste du site !');
        v = 'sondage';
      }
      document.querySelectorAll('.view').forEach(x => x.classList.remove('active'));
      document.getElementById('v-' + v).classList.add('active');
      document.querySelectorAll('.navlink').forEach(b => b.classList.toggle('active', b.dataset.v === v));
      window.scrollTo({ top: 0 });
      if (v === 'menu') renderMenu(); if (v === 'photos') renderPhotos();
      if (v === 'options') renderOptions(); if (v === 'admin') { renderAdmin(); await loadAdminHouseholds(); } if (v === 'accueil') renderHome();
      if (v === 'sondage') renderPoll(); if (v === 'foyer') renderFoyer(); if (v === 'lieu') renderPlacePoll();
    }

    /* ═════════ RENDU GLOBAL ═════════ */
    function renderAll() { renderFoyer(); renderPoll(); renderHome(); renderMenu(); renderPhotos(); renderOptions(); renderAdmin(); }

    /* ═════════ MON FOYER ═════════ */
    let foyerEditing = false;
    function renderFoyer() {
      const f = myFamily();
      foPrenom.value = f?.prenom || ''; foNom.value = f?.nom || 'Grandclément';
      foConjoint.value = f?.conjoint || ''; foEmail.value = f?.email || '';
      const foyerPhotoUrlInput = document.getElementById('foPhotoUrl'); if (foyerPhotoUrlInput) foyerPhotoUrlInput.value = f?.photo?.startsWith('http') ? f.photo : '';
      const googlePrefillRaw = sessionStorage.getItem('cousinade_google_prefill');
      if (googlePrefillRaw) {
        try {
          const profile = JSON.parse(googlePrefillRaw);
          if (!foPrenom.value && profile.firstName) foPrenom.value = profile.firstName;
          if (!foEmail.value && profile.email) foEmail.value = profile.email;
          const info = document.getElementById('householdGoogleInfo');
          if (info) info.textContent = '✓ Informations Google préremplies. Vous pouvez les modifier avant d’enregistrer votre foyer.';
          sessionStorage.removeItem('cousinade_google_prefill');
        } catch (_) { sessionStorage.removeItem('cousinade_google_prefill'); }
      }
      foKids.innerHTML = (f?.enfants || []).map((k, i) => `
    <div class="admin-row"><input data-fokid="${i}" value="${esc(k)}" placeholder="Prénom de l'enfant"/>
    <button class="btn danger small" onclick="delFoKid(${i})">✕</button></div>`).join('');
      renderFoyerPhoto(f);
      const welcome = document.getElementById('foyerWelcomePanel');
      const edit = document.getElementById('foyerEditPanel');
      if (welcome) {
        welcome.style.display = f ? 'block' : 'none';
        welcome.innerHTML = f ? `<div class=\"banner ok\" style=\"margin-bottom:16px\"><b>👋 Ravi de te revoir ${esc(f.prenom)} ${esc(f.nom)} !</b><div style=\"margin-top:5px;font-size:13px\">Tes informations, votes et choix enregistrés sont conservés.</div></div><button class=\"btn ghost small\" type=\"button\" onclick=\"editMyHousehold()\">✎ Modifier mon foyer</button>` : '';
      }
      if (edit) edit.style.display = (!f || foyerEditing) ? 'block' : 'none';
      checkDup();
    }
    function editMyHousehold() { foyerEditing = true; renderFoyer(); document.getElementById('foPrenom')?.focus(); }
    function renderFoyerPhoto(f) {
      document.getElementById('foyerPhotoBox').innerHTML = f?.photo
        ? `<img src="${esc(photoDisplayUrl(f.photo))}" alt="photo du foyer" style="width:100%; max-height:180px; object-fit:cover; border-radius:12px; border:1px solid var(--line)"/>`
        : `<div style="height:140px; border:1px dashed var(--line); border-radius:12px; display:flex; align-items:center; justify-content:center; color:var(--muted); font-size:13px">Aucune photo — collez une URL ci-dessous</div>
       <input id="foPhotoUrl" placeholder="https://…" style="margin-top:10px"/>`;
    }
    function importFoyerPhoto(ev) {
      const file = ev.target.files[0]; if (!file) return;
      const rd = new FileReader();
      rd.onload = () => {
        const f = myFamily();
        if (!f) return toast('Indiquez d\'abord votre prénom et enregistrez votre foyer.');
        f.photo = rd.result; save(); renderFoyer(); toast('✓ Photo enregistrée');
      };
      rd.readAsDataURL(file);
    }
    function removeFoyerPhoto() { const f = myFamily(); if (f) { delete f.photo; save(); renderFoyer(); } }
    function addFoKid() {
      const div = document.createElement('div'); div.className = 'admin-row';
      div.innerHTML = `<input placeholder="Prénom de l'enfant"/><button class="btn danger small" onclick="this.parentElement.remove()">✕</button>`;
      document.getElementById('foKids').appendChild(div);
    }
    function delFoKid(i) { const f = myFamily(); if (f) { f.enfants.splice(i, 1); save(); renderFoyer(); } }
    /* avertit si un autre foyer porte déjà le même prénom + nom */
    function checkDup() {
      const w = document.getElementById('dupWarn');
      const prenom = foPrenom.value.trim().toLowerCase(), nom = (foNom.value.trim() || 'granclement').toLowerCase();
      const me = sessionStorage.getItem('cousinade_prenom') || '';
      const dup = DB.families.find(f => f.prenom.toLowerCase() === prenom && f.nom.toLowerCase() === nom && f.prenom !== me);
      w.innerHTML = dup
        ? `<div class="banner">⚠ Un foyer « ${esc(dup.prenom)} ${esc(dup.nom)} » existe déjà. Si c'est une autre personne, différenciez-vous (ex : ajoutez un surnom ou un deuxième prénom).</div>`
        : '';
    }
    document.addEventListener('input', e => { if (e.target.id === 'foPrenom' || e.target.id === 'foNom') checkDup(); });
    async function saveFoyer() {
      const prenom = foPrenom.value.trim(), nom = foNom.value.trim() || 'Grandclément';
      if (!prenom) { foPrenom.focus(); toast('Indiquez votre prénom pour continuer.'); return false; }
      const email = foEmail.value.trim();
      if (!email || !foEmail.checkValidity()) { foEmail.focus(); toast('Indiquez une adresse e-mail valide pour continuer.'); return false; }
      const dup = DB.families.find(f => f.prenom.toLowerCase() === prenom.toLowerCase() && f.nom.toLowerCase() === nom.toLowerCase() && f.prenom !== sessionStorage.getItem('cousinade_prenom'));
      if (dup && !await showConfirmModal('Foyer déjà existant', `Un foyer « ${dup.prenom} ${dup.nom} » existe déjà. Enregistrer quand même ?`)) return;
      let f = myFamily();
      if (!f) { f = { id: uid(), prenom, nom, conjoint: '', enfants: [], email: '', choix: {} }; DB.families.push(f); }
      Object.assign(f, {
        prenom, nom, conjoint: foConjoint.value.trim(), email,
        enfants: [...document.querySelectorAll('#foKids input')].map(i => i.value.trim()).filter(Boolean)
      });
      const url = document.getElementById('foPhotoUrl');
      if (url) { if (url.value.trim()) f.photo = url.value.trim(); else if (typeof f.photo === 'string' && f.photo.startsWith('http')) delete f.photo; }
      sessionStorage.setItem('cousinade_prenom', prenom);
      save(); renderAll();
      syncHouseholdToSupabase(f).then(() => toast('✓ Foyer enregistré' + (supabaseReady ? ' et synchronisé' : '') + ' — renseignez ensuite le sondage de date !'))
        .catch(err => { console.error(err); toast('Foyer enregistré localement, synchronisation Supabase impossible : ' + (err.message || err)); });
      return true;
    }
    async function continueAfterSavingFoyer() {
      const saved = await saveFoyer();
      if (saved) go('sondage');
    }

    /* ═════════ SONDAGE DATE ═════════ */
    function renderPoll() {
      const list = document.getElementById('pollList'); if (!list) return;
      const my = myFamily();
      const title = document.getElementById('pollWelcomeTitle');
      const message = document.getElementById('pollWelcomeMessage');
      if (title) title.textContent = my?.prenom ? `Bienvenue dans la cousinade ${my.prenom} !` : 'Bienvenue dans la cousinade !';
      if (message) message.textContent = my?.prenom
        ? `Ton foyer est associé à ce sondage. Vote pour les dates qui te conviennent avant de poursuivre.`
        : 'Connectez-vous à votre foyer pour enregistrer vos disponibilités.';
      const raw = sessionStorage.getItem('cousinade_poll');
      let sel = [];
      try { sel = raw ? JSON.parse(raw) : []; } catch (_) { sel = []; }
      list.innerHTML = (DB.poll.dates || []).map(d => `
        <button class="opt ${sel.includes(d) ? 'sel' : ''}" data-date="${d}" aria-pressed="${sel.includes(d)}" onclick="this.classList.toggle('sel');this.setAttribute('aria-pressed',this.classList.contains('sel'))">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px">
            <span>📅 ${fmtDate(d)}</span><span class="tag">${(DB.poll.votes[d] || []).length} foyer(s)</span>
          </div></button>`).join('');
      const total = Math.max(1, ...(DB.poll.dates || []).map(d => (DB.poll.votes[d] || []).length));
      const sorted = [...(DB.poll.dates || [])].sort((a,b) => (DB.poll.votes[b] || []).length - (DB.poll.votes[a] || []).length);
      const results = document.getElementById('pollResults');
      if (results) results.innerHTML = sorted.map(d => {
        const n = (DB.poll.votes[d] || []).length;
        const voters = (DB.poll.votes[d] || []).map(v => esc(v.prenom + ' ' + v.nom)).join(', ');
        return `<div style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;font-size:13px"><span>${fmtDate(d)}</span><b style="color:var(--acc)">${n}</b></div><div class="bar"><i style="width:${Math.round(n/total*100)}%"></i></div>${voters ? `<small style="color:var(--muted)">${voters}</small>` : ''}</div>`;
      }).join('');
    }

    function addKid() {
      const div = document.createElement('div'); div.className = 'admin-row';
      div.innerHTML = `<input placeholder="Prénom de l'enfant"/><button class="btn danger small" onclick="this.parentElement.remove()">✕</button>`;
      document.getElementById('kidsList').appendChild(div);
    }
    function delKid(i) {
      const my = DB.families.find(f => f.prenom === sessionStorage.getItem('cousinade_prenom'));
      if (my) { my.enfants.splice(i, 1); save(); }
      renderPoll();
    }
    function confirmPoll() {
      const family = myFamily();
      const admin = isCousinadeAdmin();
      if (!family && !admin) { toast('Enregistrez ou connectez votre foyer avant de voter.'); go('foyer'); return; }
      const selDates = [...document.querySelectorAll('#pollList .opt.sel')].map(b => b.dataset.date);
      if (!selDates.length) { toast('Sélectionnez au moins un week-end 📅'); return; }
      const prenom = family?.prenom || 'Administrateur';
      const nom = family?.nom || '';
      const conjoint = family?.conjoint || '';
      const email = family?.email || '';
      const enfants = family?.enfants || [];
      for (const k in DB.poll.votes) DB.poll.votes[k] = (DB.poll.votes[k] || []).filter(v => v.prenom !== prenom || v.nom !== nom);
      selDates.forEach(d => { (DB.poll.votes[d] = DB.poll.votes[d] || []).push({ prenom, nom, membres:[conjoint,...enfants].filter(Boolean), email }); });
      sessionStorage.setItem('cousinade_voted','1');
      sessionStorage.setItem('cousinade_poll',JSON.stringify(selDates));
      save(); renderPoll(); renderMenu(); renderHome();
      toast('✓ Vote enregistré' + (email ? ' — vous serez notifié(e) des changements importants !' : ''));
      go('accueil');
    }

    /* ═════════ ACCUEIL ═════════ */
    function renderHome() {
      const e = DB.event;
      document.getElementById('titleHome').textContent = e.title;
      document.getElementById('leadHome').textContent =
        `Rendez-vous ${eventDateLabel()==='à définir'?'cet été':'le ' + eventDateLabel()} à ${e.place}. Indiquez vos menus, votez pour les animations et partagez vos photos — le tout au même endroit, accessible à toute la famille.`;
      document.getElementById('chipDate').textContent =
        (isEventDateFixed()
          ? new Date(activeCousinadeSettings.fixed_date + 'T12:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).toUpperCase()
          : 'DATE À DÉFINIR') + ' · ' + e.hours;
      const nbPers = DB.families.reduce((a, f) => a + 1 + (f.conjoint ? 1 : 0) + f.enfants.length, 0);
      document.getElementById('statsHome').innerHTML = `
    <div class="stat"><b>${DB.families.length}</b><span>familles inscrites</span></div>
    <div class="stat"><b>${nbPers}</b><span>participants déclarés</span></div>
    <div class="stat"><b>${DB.options.length}</b><span>options & animations</span></div>
    <div class="stat"><b>${DB.photos.length}</b><span>photos partagées</span></div>`;
      document.getElementById('tblInfos').innerHTML = `
    <tr><th>Date</th><td>${eventDateLabel()} · ${esc(e.hours)}</td></tr>
    <tr><th>Lieu</th><td>📍 ${esc(e.place)}</td></tr>
    ${e.restoNom ? `<tr><th>Restaurant</th><td>🍽 ${esc(e.restoNom)}${e.restoAdresse ? ' — ' + esc(e.restoAdresse) : ''}${e.restoSite ? ` — <a href="${esc(e.restoSite)}" target="_blank" style="color:var(--acc2)">site web</a>` : ''}</td></tr>` : ''}
    <tr><th>Organisateur</th><td>${esc(e.host)}</td></tr>
    <tr><th>Date butoir menus</th><td>⏰ ${fmtDate(e.deadline)}</td></tr>`;
    /* '<tr><th>Accès</th><td>Sur invitation — mot de passe communiqué par les organisateurs</td></tr>`; */
    }

    /* ═════════ MENU ═════════ */
    let currentMember = null;
    function myFamily() {
      const familyId = sessionStorage.getItem('cousinade_family_id');
      if (familyId) { const byId = DB.families.find(f => String(f.id) === String(familyId) || String(f.supabase_id) === String(familyId)); if (byId) return byId; }
      const prenom = sessionStorage.getItem('cousinade_prenom');
      const nom = sessionStorage.getItem('cousinade_nom');
      return DB.families.find(f => f.prenom === prenom && (!nom || f.nom === nom));
    }
    function membersOf(f) {
      if (!f) return [];
      const m = [{ name: f.prenom, kid: false }];
      if (f.conjoint) m.push({ name: f.conjoint, kid: false });
      f.enfants.forEach(k => m.push({ name: k, kid: true }));
      return m;
    }
    function getMembersMissingMenu(f) {
      if (!f) return [];
      const needsStarter = (DB.menu.entrees || []).length > 0;
      const needsMain = ((DB.menu.plats || []).length + (DB.menu.enfants || []).length) > 0;
      const needsDessert = (DB.menu.desserts || []).length > 0;
      return membersOf(f).filter(member => {
        const choice = f.choix?.[member.name] || {};
        return (needsStarter && !choice.entree) || (needsMain && !choice.plat && !choice.platEnfant) || (needsDessert && !choice.dessert);
      });
    }
    function renderMenu() {
      const f = myFamily();
      const previewBanner = document.getElementById('menuPreviewNotice'); if (previewBanner) previewBanner.style.display = activeCousinadeSettings.restaurant_finalized === false && activeCousinadeSettings.menu_preview_enabled ? 'block' : 'none';
      document.getElementById('inPrenom').value = f?.prenom || '';
      document.getElementById('inNom').value = f?.nom || 'Grandclément';
      const identity = document.getElementById('menuIdentityInputs');
      const householdStatus = document.getElementById('menuHouseholdStatus');
      if (identity) identity.style.display = f ? 'none' : 'grid';
      if (householdStatus) {
        householdStatus.style.display = f ? 'block' : 'none';
        if (f) {
          const missing = getMembersMissingMenu(f);
          if (f.menus_validated_at) {
            householdStatus.innerHTML = `<div class=\"banner ok\">🔒 Les menus de ton foyer ont été validés définitivement le ${new Date(f.menus_validated_at).toLocaleDateString('fr-FR')}. Pour toute correction, contacte l’organisateur.</div>`;
          } else if (missing.length) {
            householdStatus.innerHTML = `<div class=\"banner\">👋 Bonjour ${esc(f.prenom)} ! Il reste à choisir le menu pour : <b>${missing.map(m => esc(m.name)).join(', ')}</b>. Les sélections déjà faites sont enregistrées automatiquement.</div>`;
          } else {
            householdStatus.innerHTML = `<div class=\"banner ok\">🎉 Tous les menus de ton foyer sont renseignés. Vérifie le récapitulatif puis confirme définitivement les choix.</div><button class=\"btn\" style=\"margin-top:10px\" type=\"button\" onclick=\"validateHouseholdMenus()\">✓ Valider définitivement les menus du foyer</button>`;
          }
        }
      }
      const members = membersOf(f);
      if (!currentMember && members.length) currentMember = members[0].name;
      if (currentMember && !members.some(m => m.name === currentMember)) currentMember = members[0]?.name || null;
      const sel = document.getElementById('memberSel');
      sel.innerHTML = members.length ? members.map(m => `
    <button class="${m.name === currentMember ? 'sel' : ''}" onclick="pickMember('${esc(m.name)}')">
      ${esc(m.name)} ${m.kid ? '🧒' : ''}</button>`).join('')
        : '<small style="color:var(--muted)">Votez d\'abord au sondage de date pour déclarer votre foyer.</small>';
      renderMenuSections();
      renderRecap();
      renderDeadline();
    }
    function pickMember(name) { currentMember = name; renderMenu(); }
    function renderMenuSections() {
      const m = DB.menu, f = myFamily();
      const kid = f && f.enfants.includes(currentMember);
      const my = f?.choix?.[currentMember] || {};
      if (!Array.isArray(my.vins) && my.vin) my.vins = [my.vin];
      const secs = kid
        ? [["entree", "Menu enfant — entrée", m.entrees], ["platEnfant", "Menu enfant 🧒 (recommandé)", m.enfants],
        ["plat", "Menu adulte — plat principal (optionnel)", m.plats],
        ["dessert", "Choix du dessert", m.desserts], ["fromage", "Supplément fromages", m.fromages]]
        : [["entree", "Choix de l'entrée", m.entrees], ["plat", "Choix du plat principal", m.plats],
        ["dessert", "Choix du dessert", m.desserts], ["fromage", "Supplément fromages", m.fromages]];
      const wineChoices = Array.isArray(m.vins) ? m.vins : [];
      const menuLocked = deadlinePassed() || !!DB.payments?.[f?.id]?.confirmed || !!f?.menus_validated_at;
      const maxWines = Math.max(0, Math.min(wineChoices.length, Number(m.maxVins ?? wineChoices.length)));
      document.getElementById('menuSections').innerHTML = secs.map(([k, label, items]) => `
    <div class="section"><div class="head"><h3>${label}</h3>
      ${k === 'platEnfant' ? '<span class="tag kid">mis en avant pour les enfants</span>' : ''}
      <span class="tag">${items.length} choix · 1 maximum</span></div>
      <div class="optgrid">${items.map(it => `
        <button class="opt ${(my[k] || (k === 'platEnfant' ? my.plat : '')) === it ? 'sel' : ''}" data-k="${k}" data-v="${esc(it)}" onclick="pick(this)" ${menuLocked ? 'disabled' : ''}>${esc(it)}</button>`).join('')}
      </div></div>`).join('') + (wineChoices.length ? `
      <div class="section"><div class="head"><h3>🍷 Choix du vin</h3><span class="tag">0 à ${maxWines} choix</span></div>
        <p class="lead" style="font-size:13px">Vous pouvez ne choisir aucun vin, ou en sélectionner jusqu'à ${maxWines}.</p>
        <div class="optgrid">${wineChoices.map(it => `<button class="opt ${(Array.isArray(my.vins) ? my.vins : []).includes(it) ? 'sel' : ''}" data-k="vins" data-v="${esc(it)}" onclick="pick(this)" ${menuLocked ? 'disabled' : ''}>${esc(it)}</button>`).join('')}</div>
      </div>` : '');
    }
    function pick(btn) {
      const f = myFamily();
      if (deadlinePassed() || DB.payments?.[f?.id]?.confirmed || f?.menus_validated_at) return toast('Les choix de menu sont verrouillés. Contactez l’organisateur pour toute correction.');
      const k = btn.dataset.k;
      if (['entree', 'plat', 'dessert', 'platEnfant'].includes(k)) {
        document.querySelectorAll(`.opt[data-k="${k}"]`).forEach(b => { if (b !== btn) b.classList.remove('sel'); });
        btn.classList.toggle('sel');
      } else if (k === 'vins') {
        const selected = [...document.querySelectorAll('.opt[data-k="vins"].sel')];
        const max = Math.max(0, Math.min(DB.menu.vins?.length || 0, Number(DB.menu.maxVins ?? DB.menu.vins?.length ?? 0)));
        if (!btn.classList.contains('sel') && selected.length >= max) return toast(`Vous pouvez sélectionner au maximum ${max} vin(s).`);
        btn.classList.toggle('sel');
      } else {
        btn.classList.toggle('sel');
      }
      if (f) saveCurrentMemberMenu(true);
    }
    function saveCurrentMemberMenu(silent = false) {
      const f = myFamily();
      if (!f || !currentMember) return false;
      if (deadlinePassed() || DB.payments?.[f.id]?.confirmed || f.menus_validated_at) return false;
      f.choix = f.choix || {};
      const choix = f.choix[currentMember] = f.choix[currentMember] || {};
      ['entree', 'plat', 'dessert', 'fromage', 'platEnfant', 'vins'].forEach(k => delete choix[k]);
      choix.vins = [...document.querySelectorAll('#menuSections .opt[data-k="vins"].sel')].map(b => b.dataset.v);
      document.querySelectorAll('#menuSections .opt.sel:not([data-k="vins"])').forEach(b => { choix[b.dataset.k] = b.dataset.v; });
      if (!choix.vins.length) delete choix.vins;
      if (choix.platEnfant) { choix.plat = choix.platEnfant; delete choix.platEnfant; }
      delete f.menus_validated_at;
      sessionStorage.setItem('cousinade_prenom', f.prenom);
      sessionStorage.setItem('cousinade_nom', f.nom);
      sessionStorage.setItem('cousinade_voted', '1');
      save();
      const missing = getMembersMissingMenu(f);
      const status = document.getElementById('menuHouseholdStatus');
      if (status) {
        status.innerHTML = missing.length
          ? `<div class="banner">✓ Choix de ${esc(currentMember)} enregistrés automatiquement. Il reste à choisir le menu pour : <b>${missing.map(m => esc(m.name)).join(', ')}</b>.</div>`
          : `<div class="banner ok">🎉 Tous les menus sont renseignés. Vérifie le récapitulatif puis confirme définitivement les choix.</div><button class="btn" style="margin-top:10px" type="button" onclick="validateHouseholdMenus()">✓ Valider définitivement les menus du foyer</button>`;
      }
      renderRecap();
      if (!silent) toast(`✓ Choix de ${currentMember} enregistrés.`);
      return true;
    }
    async function validateHouseholdMenus() {
      const f = myFamily();
      if (!f) return toast('Connecte-toi à ton foyer pour valider les menus.');
      if (f.menus_validated_at) return toast('Les menus de ce foyer sont déjà validés.');
      const missing = getMembersMissingMenu(f);
      if (missing.length) return toast('Il manque encore les menus de : ' + missing.map(m => m.name).join(', '));
      const accepted = await showConfirmModal('Validation définitive des menus', 'Tous les menus des membres de votre foyer sont renseignés. Confirmer définitivement ces choix ? Après validation, contactez l’organisateur pour demander une correction.');
      if (!accepted) return;
      f.menus_validated_at = new Date().toISOString();
      save(); renderMenu(); renderHome();
      notifyCousinadeAdmin('menu_saved', { household: `${f.prenom} ${f.nom}`, finalized: true });
      toast('✓ Les menus de votre foyer sont définitivement validés.');
    }
    function deadlinePassed() {
      if (!DB.event.deadline) return false;
      return new Date().toISOString().slice(0, 10) > DB.event.deadline;
    }
    function renderDeadline() {
      const b = document.getElementById('deadlineBanner');
      if (!DB.event.deadline) { b.innerHTML = ''; return; }
      b.innerHTML = deadlinePassed()
        ? `<div class="banner">⏰ La date butoir du ${fmtDate(DB.event.deadline)} est dépassée. Contactez les organisateurs pour modifier un menu.</div>`
        : `<div class="banner ok">⏰ Date butoir pour valider les menus : <b>${fmtDate(DB.event.deadline)}</b></div>`;
    }
    function confirmMenu() {
      const f = myFamily();
      if (f) return saveCurrentMemberMenu(false);
      const prenom = document.getElementById('inPrenom').value.trim();
      const nom = document.getElementById('inNom').value.trim() || 'Grandclément';
      if (!prenom) return toast("Indiquez d'abord votre prénom 🙂");
      let family = DB.families.find(x => x.prenom === prenom && x.nom === nom);
      if (!family) { family = { id: uid(), prenom, nom, conjoint: '', enfants: [], email: '', choix: {} }; DB.families.push(family); }
      currentMember = currentMember || prenom;
      saveCurrentMemberMenu(false);
      renderMenu();
    }
    function resetMenu() { renderMenu(); toast('Formulaire réinitialisé'); }
    let showOtherHouseholdsChoices = false;
    let selectedPaymentHouseholds = new Set();
    function toggleOtherHouseholdsChoices(forceOpen) {
      showOtherHouseholdsChoices = typeof forceOpen === 'boolean' ? forceOpen : !showOtherHouseholdsChoices;
      renderRecap();
      if (showOtherHouseholdsChoices) setTimeout(() => document.getElementById('otherHouseholdsChoices')?.scrollIntoView({behavior:'smooth',block:'nearest'}), 30);
    }
    function getPaymentHouseholdIds() {
      const myName = sessionStorage.getItem('cousinade_prenom');
      const ownIds = (DB.families || [])
        .filter(f => f.prenom === myName && Object.keys(f.choix || {}).length)
        .map(f => String(f.id));
      const selectedIds = [...selectedPaymentHouseholds]
        .filter(id => DB.families.some(f => String(f.id) === String(id) && Object.keys(f.choix || {}).length));
      return [...new Set([...ownIds, ...selectedIds])];
    }
    async function declarePaySelectedHouseholds() {
      const ids = getPaymentHouseholdIds();
      if (!ids.length) return toast('Aucun foyer avec des choix de menu à déclarer.');
      const mutableIds = ids.filter(id => !DB.payments[id]?.confirmed);
      if (!mutableIds.length) return toast('Tous ces paiements sont déjà validés par l’organisateur.');
      const allDeclared = mutableIds.every(id => DB.payments[id]?.declared === true);
      const countLabel = ids.length === 1 ? 'ce foyer' : `ces ${ids.length} foyers`;
      if (allDeclared) {
        if (!await showConfirmModal('Annuler la déclaration', `Annuler la déclaration de paiement pour ${countLabel} ?`)) return;
        mutableIds.forEach(id => {
          DB.payments[id] = DB.payments[id] || { declared: false, confirmed: false };
          DB.payments[id].declared = false;
        });
        save(); renderRecap();
        toast(`Déclaration annulée pour ${mutableIds.length} foyer(s).`);
      } else {
        mutableIds.forEach(id => {
          DB.payments[id] = DB.payments[id] || { declared: false, confirmed: false };
          DB.payments[id].declared = true;
        });
        save(); renderRecap();
        notifyCousinadeAdmin('payment_declared', { households: mutableIds.map(id => {
          const f = DB.families.find(x => String(x.id) === String(id));
          return f ? `${f.prenom} ${f.nom}` : id;
        }) });
        toast(`Paiement déclaré pour ${mutableIds.length} foyer(s).`);
      }
    }
    function togglePaymentHousehold(id, checked) {
      if (checked) selectedPaymentHouseholds.add(String(id));
      else selectedPaymentHouseholds.delete(String(id));
      renderRecap();
    }

function renderRecap() {
      const r = document.getElementById('recapMenu');
      const families = DB.families || [];
      if (!families.length) { r.innerHTML = '<p class="lead">Aucune réponse pour le moment — soyez les premiers !</p>'; return; }
      const eur = n => n.toFixed(2).replace('.', ',') + ' €';
      const myName = sessionStorage.getItem('cousinade_prenom');
      const own = families.filter(f => f.prenom === myName);
      const others = families.filter(f => f.prenom !== myName);
      const selectedOthers = others.filter(f => selectedPaymentHouseholds.has(String(f.id)) && Object.keys(f.choix || {}).length);
      const makeFamilyBlock = (f, isOther, isIncluded = false, showDeclare = true) => {
        const pay = DB.payments[f.id] || {};
        const price = foyerPrice(f);
        const statut = pay.confirmed
          ? '<span style="color:var(--ok)">✓ Payé (validé)</span>'
          : pay.declared ? '<span style="color:var(--warn)">⏳ Virement déclaré</span>'
            : '<span style="display:inline-flex;align-items:center;gap:5px;padding:3px 8px;border-radius:20px;background:#fff1cc;color:#8a5a00;font-weight:700">● En attente</span>';
        const people = Object.entries(f.choix || {});
        if (!people.length) return '';
        const lines = people.map(([p, c]) => `
          <tr><td><b>${esc(p)}</b>${(f.enfants || []).includes(p) ? ' <span class="tag kid">enfant</span>' : ''}</td>
          <td>${esc(c.entree || '—')}</td><td>${esc(c.plat || '—')}</td>
          <td>${esc(c.dessert || '—')}</td><td>${esc(c.vins?.join(', ') || '—')}</td><td>${esc(c.fromage || '—')}</td>
          <td>${eur(memberPrice(f, p, c))}</td></tr>`).join('');
        const selection = isOther ? `<label style="display:flex;align-items:center;justify-content:left;gap:7px;margin:0 0 8px;font-size:13px">
          Inclure ce foyer dans mon paiement
          <input type="checkbox" style="width:auto" ${selectedPaymentHouseholds.has(String(f.id)) ? 'checked' : ''} ${pay.confirmed ? 'disabled' : ''} onchange="togglePaymentHousehold('${esc(String(f.id))}',this.checked)"/>
        </label>` : '';
        const includedTag = isIncluded ? '<span class="tag" style="background:var(--acc);color:white">Ajouté à votre paiement</span>' : '';
        return `<div class="card" style="padding:12px;margin:10px 0;${isIncluded ? 'border:2px solid var(--acc);box-shadow:0 0 0 2px color-mix(in srgb,var(--acc) 18%,transparent)' : ''}">
          ${selection}
          <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:8px">
            <div><b>Foyer ${esc(f.prenom)} ${esc(f.nom)} — total : ${eur(price)}</b> ${includedTag}</div><span>${statut}</span>
          </div>
          <div style="overflow-x:auto"><table><tr><th>Personne</th><th>Entrée</th><th>Plat</th><th>Dessert</th><th>Vin(s)</th><th>Fromages</th><th>Prix</th></tr>${lines}</table></div>
          ${showDeclare && !pay.confirmed ? `<button class="btn ghost small" style="margin-top:8px" onclick="declarePay('${esc(String(f.id))}')">${pay.declared ? '↩ Annuler la déclaration de ce foyer' : '💳 Déclarer le paiement de ce foyer'}</button>` : ''}
        </div>`;
      };
      const ownHtml = own.map(f => makeFamilyBlock(f, false, false, false)).join('');
      const selectedHtml = selectedOthers.map(f => makeFamilyBlock(f, false, true, false)).join('');
      // Dans le sélecteur d'ajout au paiement, afficher uniquement le foyer et son montant.
      // Les détails individuels des menus ne sont pas nécessaires pour choisir les foyers à regrouper.
      const eligibleOtherHouseholds = others.filter(f => Object.values(f.choix || {}).some(choice => choice && Object.keys(choice).length > 0));
      const otherHtml = eligibleOtherHouseholds.map(f => {
        const pay = DB.payments[f.id] || {};
        return `<div class="card" style="padding:10px 12px;margin:8px 0;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
          <label style="display:flex;align-items:center;gap:9px;margin:0;flex:1;min-width:220px">
            <input type="checkbox" style="width:auto" ${selectedPaymentHouseholds.has(String(f.id)) ? 'checked' : ''} ${pay.confirmed ? 'disabled' : ''} onchange="togglePaymentHousehold('${esc(String(f.id))}',this.checked)"/>
            <span><b>Foyer ${esc(f.prenom)} ${esc(f.nom)}</b></span>
          </label>
          <b>${eur(foyerPrice(f))}</b>
        </div>`;
      }).join('');
      const paymentFamilies = [...own.filter(f => Object.keys(f.choix || {}).length), ...selectedOthers];
      const paymentTotal = paymentFamilies.reduce((a, f) => a + foyerPrice(f), 0);
      const paymentIds = getPaymentHouseholdIds();
      const mutablePaymentIds = paymentIds.filter(id => !DB.payments[id]?.confirmed);
      const allDeclared = mutablePaymentIds.length > 0 && mutablePaymentIds.every(id => DB.payments[id]?.declared === true);
      const paymentCount = paymentIds.length;
      const paymentButtonLabel = allDeclared
        ? `↩ Annuler la déclaration de paiement de ${paymentCount === 1 ? 'ce foyer' : `ces ${paymentCount} foyers`}`
        : `💳 Déclarer le paiement de ${paymentCount === 1 ? 'ce foyer' : `ces ${paymentCount} foyers`}`;
      const total = families.reduce((a, f) => a + foyerPrice(f), 0);
      r.innerHTML = `${ownHtml || '<p class="lead">Aucun choix enregistré pour votre foyer.</p>'}
        ${selectedHtml ? `<div style="margin-top:12px"><p class="lead" style="font-size:13px;margin-bottom:6px">Foyers ajoutés à votre paiement :</p>${selectedHtml}</div>` : ''}
        <div style="margin-top:14px;padding:12px;border:1px solid var(--line);border-radius:12px">
          <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;font-weight:700"><span>Total à payer pour votre sélection (${paymentCount} foyer${paymentCount > 1 ? 's' : ''})</span><span>${eur(paymentTotal)}</span></div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
            <button class="btn" id="paySelectedHouseholds" type="button" onclick="declarePaySelectedHouseholds()" ${paymentCount && mutablePaymentIds.length ? '' : 'disabled'}>${paymentButtonLabel}</button>
            <button class="btn ghost" type="button" onclick="toggleOtherHouseholdsChoices(true)">＋ Ajouter un foyer à ce paiement</button>
          </div>
        </div>
        <div id="otherHouseholdsChoices" style="display:${showOtherHouseholdsChoices ? 'block' : 'none'}">
          <p class="lead" style="font-size:13px">Sélectionnez un ou plusieurs foyers ayant enregistré leurs menus. Seuls le nom du foyer et le montant sont affichés.</p>
          ${otherHtml || '<p class="lead">Aucun autre foyer n’a encore enregistré de choix.</p>'}
        </div>
        <div style="margin-top:14px;padding-top:10px;border-top:1px solid var(--line);font-weight:700">Total des choix enregistrés pour tous les foyers : ${eur(total)}</div>
        ${DB.event.rib ? `<div class="banner ok" style="margin-top:14px">💳 Paiement par virement — RIB : <b>${esc(DB.event.rib)}</b></div>` : ''}`;
      const toggle = document.getElementById('toggleOtherChoices');
      if (toggle) toggle.textContent = showOtherHouseholdsChoices ? 'Masquer les choix des autres foyers' : 'Afficher les choix des autres foyers';
    }
    function prixPlat(s) { const m = /\+(\d+(?:[.,]\d+)?)\s*€/.exec(s || ''); return m ? parseFloat(m[1].replace(',', '.')) : 0; }
    function memberPrice(f, p, c) {
      const base = f.enfants.includes(p) ? (+DB.event.prixEnfant || 0) : (+DB.event.prixAdulte || 0);
      return base + prixPlat(c.plat) + prixPlat(c.fromage);
    }
    function foyerPrice(f) { return Object.entries(f.choix || {}).reduce((a, [p, c]) => a + memberPrice(f, p, c), 0); }
    async function declarePay(id) {
      DB.payments[id] = DB.payments[id] || { declared: false, confirmed: false };
      if (DB.payments[id].confirmed) return toast('Ce paiement est déjà validé par l’organisateur.');
      if (DB.payments[id].declared) {
        if (!await showConfirmModal('Annuler la déclaration', 'Voulez-vous annuler cette déclaration de virement ?')) return;
        DB.payments[id].declared = false;
        save(); renderRecap(); toast('Déclaration de virement annulée.');
      } else {
        DB.payments[id].declared = true;
        save(); renderRecap();
        const f = DB.families.find(x => String(x.id) === String(id));
        notifyCousinadeAdmin('payment_declared', { households: [f ? `${f.prenom} ${f.nom}` : id] });
        toast('💳 Virement déclaré — l’organisateur va le valider.');
      }
    }

    /* ═════════ ALBUMS PHOTOS / GOOGLE DRIVE ═════════ */
    // Clé API Google Drive publique, restreinte par HTTP referrer dans Google Cloud.
    // Aucun fichier n'est copié : les images restent hébergées dans Google Drive.
    const GOOGLE_DRIVE_API_KEY = window.GOOGLE_DRIVE_API_KEY || '';
    function photoDisplayUrl(url, fileId = '', resourceKey = '') {
      const raw = String(url || '').trim();
      if (!raw && !fileId) return '';
      const idFromUrl = raw.match(/drive\.google\.com\/(?:thumbnail\?[^#]*?id=|file\/d\/|open\?id=|uc\?[^#]*id=)([a-zA-Z0-9_-]+)/i);
      const id = fileId || (idFromUrl ? idFromUrl[1] : '');
      const keyFromUrl = raw.match(/[?&](?:resourcekey|resourceKey)=([^&#]+)/i);
      const key = resourceKey || (keyFromUrl ? decodeURIComponent(keyFromUrl[1]) : '');
      if (id) return `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w1600${key ? `&resourcekey=${encodeURIComponent(key)}` : ''}`;
      if (/googleusercontent\.com/i.test(raw)) {
        return raw.replace(/=(?:s|w)\d+(?:-[a-z0-9-]+)?(?=($|[?#]))/i, '=w1600');
      }
      return raw;
    }
    let photoLightbox = { albumId: null, index: 0 };
    function extractDriveFolderId(value) {
      const raw = String(value || '').trim();
      const patterns = [ /drive\.google\.com\/drive\/(?:u\/\d+\/)?folders\/([a-zA-Z0-9_-]+)/, /[?&]id=([a-zA-Z0-9_-]+)/ ];
      for (const re of patterns) { const m = raw.match(re); if (m) return m[1]; }
      return null;
    }
    function driveImageUrl(file) {
      return photoDisplayUrl('', file.id, file.resourceKey || '');
    }
    function photoImageFallback(img) {
      if (!img) return;
      const id = img.dataset.driveId || '';
      const key = img.dataset.resourceKey || '';
      const step = Number(img.dataset.fallbackStep || 0);
      if (!id || step >= 2) { img.onerror = null; img.style.opacity = '.25'; img.alt = 'Photo Google Drive indisponible'; return; }
      img.dataset.fallbackStep = String(step + 1);
      img.onerror = () => photoImageFallback(img);
      img.src = step === 0
        ? `https://lh3.googleusercontent.com/d/${encodeURIComponent(id)}=w1600`
        : `https://drive.google.com/uc?export=view&id=${encodeURIComponent(id)}${key ? `&resourcekey=${encodeURIComponent(key)}` : ''}`;
    }
    function photoCanDelete(photo) {
      if (isCousinadeAdmin()) return true;
      const family = myFamily();
      return !!(family?.supabase_id && photo?.household_id && String(family.supabase_id) === String(photo.household_id));
    }
    function currentPhotoAuthor() {
      const family = myFamily();
      return { household_id: family?.supabase_id || null, who: document.getElementById('phWho')?.value.trim() || family?.prenom || sessionStorage.getItem('cousinade_prenom') || 'Anonyme' };
    }
    async function fetchDriveFolder(folderId) {
      if (!GOOGLE_DRIVE_API_KEY) throw new Error('La clé API Google Drive n’est pas configurée. Consultez le README.');
      const files = []; let pageToken = '';
      do {
        const params = new URLSearchParams({
          key: GOOGLE_DRIVE_API_KEY,
          q: `'${folderId}' in parents and trashed = false and mimeType contains 'image/'`,
          pageSize: '1000', orderBy: 'name',
          fields: 'nextPageToken,files(id,name,mimeType,thumbnailLink,webViewLink,resourceKey,imageMediaMetadata)',
          supportsAllDrives: 'true', includeItemsFromAllDrives: 'true'
        });
        if (pageToken) params.set('pageToken', pageToken);
        const response = await fetch(`https://www.googleapis.com/drive/v3/files?${params}`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error?.message || `Google Drive a répondu ${response.status}`);
        files.push(...(data.files || [])); pageToken = data.nextPageToken || '';
      } while (pageToken);
      const folderParams = new URLSearchParams({ key: GOOGLE_DRIVE_API_KEY, fields: 'id,name,mimeType' });
      const folderResponse = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folderId)}?${folderParams}`);
      const folderData = await folderResponse.json();
      if (!folderResponse.ok) throw new Error(folderData.error?.message || 'Impossible de lire le nom du dossier Google Drive.');
      return { files, folderName: folderData.name || 'Album photo' };
    }
    async function persistPhotoAlbum(album) {
      DB.photos.unshift(album);
      save(); renderPhotos();
      try {
        const synced = await syncCousinadePayloadNow();
        if (synced) { couzSyncErrorShown = false; toast(`✓ Album « ${album.title} » enregistré et synchronisé en ligne.`); }
        else toast('Album enregistré sur cet appareil, mais pas encore en ligne : reconnectez-vous à votre foyer.');
      } catch (error) {
        console.warn('Synchronisation de l’album photo impossible :', error.message || error);
        toast('Album enregistré sur cet appareil ; synchronisation en ligne impossible : ' + (error.message || error));
      }
    }
    async function addDriveAlbum() {
      if (!isCousinadeAdmin()) return toast('Seuls les administrateurs peuvent ajouter un dossier Google Drive.');
      const url = document.getElementById('phUrl')?.value.trim();
      const folderId = extractDriveFolderId(url);
      if (!folderId) return toast('Collez un lien vers un dossier Google Drive (drive.google.com/drive/folders/…).');
      const button = document.getElementById('phDriveAdd');
      if (button) { button.disabled = true; button.textContent = 'Lecture du dossier…'; }
      try {
        const result = await fetchDriveFolder(folderId);
        const files = result.files;
        if (!files.length) throw new Error('Aucune photo trouvée. Vérifiez que le dossier et ses photos sont partagés avec « Toute personne disposant du lien – Lecteur ».');
        const author = currentPhotoAuthor();
        const album = {
          id: uid(), type: 'drive_album', title: document.getElementById('phTitle')?.value.trim() || '',
          year: String(document.getElementById('phYear')?.value || new Date().getFullYear()),
          folder_id: folderId, source_url: url, who: author.who, household_id: author.household_id,
          photos: files.map(f => ({ id: f.id, source: 'drive', name: f.name, mime_type: f.mimeType, resource_key: f.resourceKey || null, thumbnail: null, url: driveImageUrl(f), web_url: f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`, year: String(document.getElementById('phYear')?.value || new Date().getFullYear()) })),
          created_at: new Date().toISOString()
        };
        if (!album.title) album.title = result.folderName || 'Album photo';
        await persistPhotoAlbum(album);
        document.getElementById('phUrl').value = ''; document.getElementById('phTitle').value = ''; document.getElementById('phYear').value = String(new Date().getFullYear());
      } catch (e) { toast(e.message || 'Impossible de lire ce dossier Google Drive.'); }
      finally { if (button) { button.disabled = false; button.textContent = '+ Créer l’album Drive'; } }
    }
    let activePhotoYear = null;
    let activePhotoAuthor = 'all';
    let selectedYearPhotos = new Set();
    function allPhotoEntries() {
      const out = [];
      (DB.photos || []).forEach(album => {
        const sourcePhotos = Array.isArray(album.photos) ? album.photos : (album.url ? [{id:album.id,name:album.who || 'Photo',url:album.url}] : []);
        sourcePhotos.forEach((photo, index) => {
          const created = photo.created_at || album.created_at || new Date().toISOString();
          const titleYear = String(album.title || '').match(/(?:19|20|21)\d{2}/)?.[0];
          const year = String(photo.year || album.year || titleYear || new Date(created).getFullYear() || new Date().getFullYear());
          const isDrive = photo.source === 'drive' || (album.type === 'drive_album' && !photo.url);
          const url = isDrive ? driveImageUrl({id:photo.id,resourceKey:photo.resource_key}) : photoDisplayUrl(photo.url || photo.thumbnail || '', photo.id);
          out.push({ ...photo, _albumId:album.id, _albumTitle:album.title || 'Album photo', _index:index, _year:year, _author:photo.added_by || album.who || 'Anonyme', _url:url, _drive:isDrive, _resourceKey:photo.resource_key || '', _key:`${album.id}:${photo.id || index}` });
        });
      });
      return out;
    }
    function photosForYear(year) { return allPhotoEntries().filter(p => p._year === String(year)); }
    function renderPhotos() {
      const grid = document.getElementById('phGrid'); if (!grid) return;
      const entries = allPhotoEntries();
      const grouped = new Map();
      entries.forEach(photo => { if (!grouped.has(photo._year)) grouped.set(photo._year, []); grouped.get(photo._year).push(photo); });
      const currentYear = String(new Date().getFullYear());
      const driveYearInput = document.getElementById('phYear');
      if (driveYearInput && !driveYearInput.value) driveYearInput.value = currentYear;
      if (!grouped.has(currentYear)) grouped.set(currentYear, []);
      grid.innerHTML = [...grouped.entries()].sort((a,b)=>Number(b[0])-Number(a[0])).map(([year, photos]) => {
        const cover = photos[0];
        return `<article class="photo-album">
          <button type="button" class="photo-album-cover" onclick="openYearAlbum('${year}')" aria-label="Ouvrir l’album ${year}">
            ${cover ? `<img src="${esc(cover._url)}" alt="Souvenir ${year}" loading="lazy" referrerpolicy="no-referrer" data-drive-id="${esc(cover._drive?cover.id:'')}" data-resource-key="${esc(cover._resourceKey)}" onerror="photoImageFallback(this)">` : '<span>📷</span>'}
            <span class="photo-album-count">${photos.length} photo${photos.length>1?'s':''}</span>
          </button>
          <div class="photo-album-meta"><strong>📅 ${year}</strong><small>${photos.length ? `${new Set(photos.map(p=>p._author)).size} contributeur(s)` : 'Album annuel prêt à recevoir vos photos'}</small>
            <button type="button" class="btn ghost small" onclick="openYearAlbum('${year}')">Ouvrir l’album ${year}</button>
            <input type="file" accept="image/*" multiple hidden id="yearAdd-${year}" onchange="addPhotosToYear('${year}',event)">
            <button type="button" class="btn small" onclick="document.getElementById('yearAdd-${year}').click()">＋ Ajouter des photos</button>
          </div>
          <div class="year-photo-drop" ondragover="photoYearDragOver(event)" ondragleave="photoYearDragLeave(event)" ondrop="dropPhotosToYear('${year}',event)">Déposez vos photos ici</div>
        </article>`;
      }).join('');
      const drivePanel = document.getElementById('photoDriveAdminPanel');
      if (drivePanel) drivePanel.style.display = isCousinadeAdmin() ? 'block' : 'none';
      if (activePhotoYear !== null) renderYearGallery();
    }
    function openYearAlbum(year) {
      activePhotoYear = String(year); activePhotoAuthor = 'all'; selectedYearPhotos.clear();
      renderYearGallery();
      document.getElementById('yearPhotoGallery')?.scrollIntoView({behavior:'smooth',block:'start'});
    }
    function closeYearAlbum() { activePhotoYear = null; const panel=document.getElementById('yearPhotoGallery'); if(panel) panel.style.display='none'; }
    function renderYearGallery() {
      const panel = document.getElementById('yearPhotoGallery'); if (!panel || activePhotoYear === null) return;
      const all = photosForYear(activePhotoYear);
      const authors = [...new Set(all.map(p=>p._author))].sort((a,b)=>a.localeCompare(b,'fr'));
      const visible = activePhotoAuthor === 'all' ? all : all.filter(p=>p._author === activePhotoAuthor);
      panel.style.display = 'block';
      panel.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><h3 style="margin:0">📅 Album ${esc(activePhotoYear)}</h3><p class="lead" style="font-size:13px;margin:4px 0">${visible.length} photo(s) affichée(s) sur ${all.length}</p></div><button class="btn ghost small" type="button" onclick="closeYearAlbum()">Fermer l’album ×</button></div>
        <div class="year-photo-toolbar"><label style="margin:0">Afficher les photos de</label><select id="yearPhotoAuthorFilter" onchange="filterYearPhotoAuthor(this.value)" style="max-width:260px"><option value="all">Tout le monde</option>${authors.map(a=>`<option value="${esc(a)}" ${activePhotoAuthor===a?'selected':''}>${esc(a)}</option>`).join('')}</select>
        <button class="btn ghost small" type="button" onclick="selectAllYearPhotos()">Tout sélectionner</button><button class="btn ghost small" type="button" onclick="clearYearPhotoSelection()">Tout désélectionner</button>
        <button class="btn small" type="button" onclick="downloadYearPhotos(false)">↓ Télécharger la sélection (${selectedYearPhotos.size})</button><button class="btn ghost small" type="button" onclick="downloadYearPhotos(true)">↓ Télécharger tout l’album</button>
        <input type="file" id="yearGalleryAddFiles" accept="image/*" multiple hidden onchange="addPhotosToYear('${esc(activePhotoYear)}',event)"><button class="btn small" type="button" onclick="document.getElementById('yearGalleryAddFiles').click()">＋ Parcourir</button></div>
        <div class="year-photo-drop" ondragover="photoYearDragOver(event)" ondragleave="photoYearDragLeave(event)" ondrop="dropPhotosToYear('${esc(activePhotoYear)}',event)">Glissez-déposez ici une ou plusieurs photos pour les ajouter à ${esc(activePhotoYear)}</div>
        <div class="year-photo-grid">${visible.map((photo,index)=>`<div class="year-photo-thumb"><label class="year-photo-select"><input type="checkbox" style="width:auto" ${selectedYearPhotos.has(photo._key)?'checked':''} onchange="toggleYearPhotoSelection('${esc(photo._key)}',this.checked)"></label>${photoCanDelete(DB.photos.find(a=>String(a.id)===String(photo._albumId)))?`<button type="button" title="Retirer cette photo" aria-label="Retirer cette photo" style="position:absolute;right:6px;top:6px;z-index:3;border:0;border-radius:6px;background:#991b1b;color:white;padding:4px 7px;cursor:pointer" onclick="deleteYearPhoto('${esc(photo._key)}')">×</button>`:''}<button type="button" style="border:0;background:transparent;padding:0;width:100%;cursor:pointer" onclick="openYearPhoto('${esc(activePhotoYear)}','${esc(photo._key)}')"><img src="${esc(photo._url)}" alt="${esc(photo.name || 'Photo')}" loading="lazy" referrerpolicy="no-referrer" data-drive-id="${esc(photo._drive?photo.id:'')}" data-resource-key="${esc(photo._resourceKey)}" onerror="photoImageFallback(this)"><small>${esc(photo.name || photo._albumTitle)} · ${esc(photo._author)}</small></button></div>`).join('') || '<p class="lead">Aucune photo pour cette année pour le moment.</p>'}</div>`;
    }
    function filterYearPhotoAuthor(value) { activePhotoAuthor=value; renderYearGallery(); }
    function toggleYearPhotoSelection(key,checked) { if(checked)selectedYearPhotos.add(key);else selectedYearPhotos.delete(key); renderYearGallery(); }
    function selectAllYearPhotos() { photosForYear(activePhotoYear).filter(p=>activePhotoAuthor==='all'||p._author===activePhotoAuthor).forEach(p=>selectedYearPhotos.add(p._key)); renderYearGallery(); }
    function clearYearPhotoSelection() { selectedYearPhotos.clear(); renderYearGallery(); }
    // Empêche le navigateur de naviguer vers un fichier déposé hors de la zone photo.
    if (!window.__couzPhotoDropGuard) {
      window.__couzPhotoDropGuard = true;
      document.addEventListener('dragover', ev => { if (ev.dataTransfer?.types?.includes('Files')) ev.preventDefault(); });
      document.addEventListener('drop', ev => { if (ev.dataTransfer?.types?.includes('Files') && !ev.target?.closest?.('.year-photo-drop')) ev.preventDefault(); });
    }
    function photoYearDragOver(ev) { ev.preventDefault(); if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy'; ev.currentTarget.classList.add('dragover'); }
    function photoYearDragLeave(ev) { if (!ev.currentTarget.contains(ev.relatedTarget)) ev.currentTarget.classList.remove('dragover'); }
    async function dropPhotosToYear(year,ev) {
      ev.preventDefault(); ev.stopPropagation(); ev.currentTarget.classList.remove('dragover');
      const transfer = ev.dataTransfer;
      const files = transfer ? Array.from(transfer.files || []) : [];
      await addPhotoFilesToYear(year, files);
    }
    async function addPhotosToYear(year,ev) { const files=Array.from(ev?.target?.files||[]); await addPhotoFilesToYear(year,files); if(ev?.target)ev.target.value=''; }
    async function uploadPhotoFileToSupabase(file, year, author) {
      requireSupabase();
      const family = myFamily();
      const householdToken = family ? getHouseholdToken(family) : '';
      const { data: { session } } = await supabaseClient.auth.getSession();
      if (!householdToken && !session?.access_token) throw new Error('Connectez-vous à votre foyer avant d’ajouter des photos.');
      const compressedDataUrl = await compressPhotoFile(file);
      const responseBlob = await fetch(compressedDataUrl);
      const blob = await responseBlob.blob();
      const form = new FormData();
      form.append('file', blob, (file.name || 'photo').replace(/\.[^.]+$/, '') + '.jpg');
      form.append('slug', COUSINADE_SLUG);
      form.append('year', String(year));
      form.append('author', author?.who || 'Anonyme');
      if (householdToken) form.append('household_token', householdToken);
      const headers = { apikey: window.SUPABASE_PUBLISHABLE_KEY };
      if (session?.access_token) headers.Authorization = `Bearer ${session.access_token}`;
      let uploadResponse = await fetch(`${window.SUPABASE_URL}/functions/v1/couz-photo-upload`, { method: 'POST', headers, body: form });
      let result = await uploadResponse.json().catch(() => ({}));
      if (!uploadResponse.ok && /Connectez-vous à votre foyer/i.test(result.error || '') && family) {
        const renewedToken = await refreshHouseholdAccessToken(family);
        form.set('household_token', renewedToken);
        uploadResponse = await fetch(`${window.SUPABASE_URL}/functions/v1/couz-photo-upload`, { method: 'POST', headers, body: form });
        result = await uploadResponse.json().catch(() => ({}));
      }
      if (!uploadResponse.ok || !result.public_url) throw new Error(result.error || `Échec de l’envoi vers Supabase (${uploadResponse.status}).`);
      return result.public_url;
    }
    async function addPhotoFilesToYear(year,files) {
      const images=files.filter(f=>f && (f.type.startsWith('image/') || /\.(jpe?g|png|gif|webp|bmp|heic|heif)$/i.test(f.name || '')));
      if(!images.length)return toast(files.length ? 'Aucun fichier image reconnu. Choisissez des JPG, PNG, GIF ou WebP.' : 'Aucun fichier reçu. Déposez les photos directement dans la zone en pointillés.');
      if(images.some(f=>f.size>25*1024*1024))return toast('Chaque photo doit faire 25 Mo maximum avant compression.');
      const author=currentPhotoAuthor(); let album=DB.photos.find(a=>a.type==='year_album'&&String(a.year)===String(year));
      if(!album){album={id:uid(),type:'year_album',year:String(year),title:`Album ${year}`,who:author.who,household_id:author.household_id,photos:[],created_at:new Date(`${year}-01-01T12:00:00`).toISOString()};DB.photos.unshift(album);}
      if(!Array.isArray(album.photos))album.photos=[];
      toast(`Préparation de ${images.length} photo(s)…`);
      try {
        const additions=await Promise.all(images.map(async file=>({id:uid(),name:file.name,url:await uploadPhotoFileToSupabase(file,year,author),source:'supabase',added_by:author.who,household_id:author.household_id,year:String(year),created_at:new Date().toISOString()})));
        album.photos.push(...additions); save(); renderPhotos();
        const synced=await syncCousinadePayloadNow();
        toast(synced?`${additions.length} photo(s) ajoutée(s) à l’album ${year} et synchronisée(s).`:'Photos ajoutées sur cet appareil, mais synchronisation en ligne non confirmée.');
      } catch(error){toast('Impossible d’ajouter les photos : '+(error.message||error));}
    }
    async function deleteYearPhoto(key) {
      const entry=photosForYear(activePhotoYear).find(p=>p._key===key); if(!entry)return;
      const album=DB.photos.find(a=>String(a.id)===String(entry._albumId)); if(!album||!photoCanDelete(album))return toast('Vous ne pouvez retirer que vos propres photos.');
      if(!await showConfirmModal('Retirer cette photo','La photo sera retirée de Cousinades. Si elle provient de Google Drive, l’original restera sur Drive. Continuer ?'))return;
      if(!Array.isArray(album.photos))return;
      album.photos.splice(entry._index,1); selectedYearPhotos.delete(key);
      save(); renderPhotos(); toast('Photo retirée de la galerie.');
    }
    async function downloadYearPhotos(all) {
      if(!window.JSZip)return toast('Le module de téléchargement ZIP est indisponible. Rechargez la page avec une connexion internet.');
      const photos=photosForYear(activePhotoYear).filter(p=>all||selectedYearPhotos.has(p._key));
      if(!photos.length)return toast(all?'Cet album ne contient aucune photo.':'Sélectionnez au moins une photo.');
      const zip=new JSZip(); let done=0;
      toast('Préparation de l’archive…');
      for(const photo of photos){
        try {
          let blob;
          if(photo._url.startsWith('data:')) { const res=await fetch(photo._url); blob=await res.blob(); }
          else if(photo._drive && photo.id && GOOGLE_DRIVE_API_KEY) {
            const headers = photo._resourceKey ? {'X-Goog-Drive-Resource-Keys': `${photo.id}/${photo._resourceKey}`} : {};
            const apiUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(photo.id)}?alt=media&key=${encodeURIComponent(GOOGLE_DRIVE_API_KEY)}`;
            let res = await fetch(apiUrl,{headers});
            if(!res.ok) res = await fetch(photo._url,{mode:'cors'});
            if(!res.ok) throw new Error('Téléchargement Drive refusé'); blob=await res.blob();
          } else { const res=await fetch(photo._url,{mode:'cors'}); if(!res.ok)throw new Error('Téléchargement refusé'); blob=await res.blob(); }
          const safe=(photo.name||`photo-${done+1}.jpg`).replace(/[\\/:*?"<>|]/g,'_');
          zip.file(`${String(++done).padStart(3,'0')}-${safe}`,blob);
        } catch(e) { console.warn('Photo ignorée dans le ZIP (source non téléchargeable/CORS):',photo.name,e); }
      }
      if(!done)return toast('Aucune photo n’a pu être récupérée. Les photos Google Drive doivent autoriser le téléchargement public.');
      const blob=await zip.generateAsync({type:'blob'}); const url=URL.createObjectURL(blob); const a=document.createElement('a');a.href=url;a.download=`Cousinade-${activePhotoYear}-${all?'album-complet':'selection'}.zip`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
      toast(`${done} photo(s) ajoutée(s) à l’archive ZIP${done<photos.length?` (${photos.length-done} indisponible(s))`:''}.`);
    }
    function openYearPhoto(year,key) {
      const entries=photosForYear(year); const index=entries.findIndex(p=>p._key===key); if(index<0)return;
      photoLightbox={albumId:entries[index]._albumId,index,photoList:entries.map(p=>({...p,url:p._url,source:p._drive?'drive':p.source,resource_key:p._resourceKey})) ,albumTitle:`Album ${year}`};
      renderPhotoLightbox(); const box=document.getElementById('photoLightbox');if(box){box.hidden=false;document.body.style.overflow='hidden';}
    }
    function openPhotoAlbum(albumId, index = 0) {
      const album = DB.photos.find(p => String(p.id) === String(albumId)); if (!album) return;
      const photos = (Array.isArray(album.photos) ? album.photos : (album.url ? [{ id: album.id, name: album.who || 'Photo', url: album.url }] : [])).map(photo => ({ ...photo, url: (photo.source === 'drive' || (album.type === 'drive_album' && !photo.url)) && photo.id ? driveImageUrl({id:photo.id,resourceKey:photo.resource_key}) : photoDisplayUrl(photo.url || photo.thumbnail || '', photo.id) }));
      if (!photos.length) return toast('Cet album ne contient aucune photo disponible.');
      photoLightbox = { albumId: album.id, index: Math.max(0, Math.min(index, photos.length - 1)) };
      renderPhotoLightbox();
      const box = document.getElementById('photoLightbox'); if (box) { box.hidden = false; document.body.style.overflow = 'hidden'; }
    }
    function renderPhotoLightbox() {
      const box = document.getElementById('photoLightbox'); if (!box) return;
      const album = DB.photos.find(p => String(p.id) === String(photoLightbox.albumId)); if (!album && !photoLightbox.photoList) return closePhotoLightbox();
      const photos = photoLightbox.photoList || (Array.isArray(album.photos) ? album.photos : [{ id: album.id, name: 'Photo', url: album.url }]).map(photo => ({ ...photo, url: (photo.source === 'drive' || (album.type === 'drive_album' && !photo.url)) && photo.id ? driveImageUrl({id:photo.id,resourceKey:photo.resource_key}) : photoDisplayUrl(photo.url || photo.thumbnail || '', photo.id) }));
      const photo = photos[photoLightbox.index];
      const comments = Array.isArray(photo.comments) ? photo.comments : [];
      const driveId = photo.id && /^[a-zA-Z0-9_-]+$/.test(String(photo.id)) ? String(photo.id) : '';
      const isDrivePhoto = photo.source === 'drive' || (album?.type === 'drive_album' && !photo.url);
      const downloadUrl = isDrivePhoto && driveId ? `https://drive.google.com/uc?export=download&id=${encodeURIComponent(driveId)}${photo.resource_key ? `&resourcekey=${encodeURIComponent(photo.resource_key)}` : ''}` : photo.url;
      box.innerHTML = `<div class="photo-lightbox-backdrop" onclick="closePhotoLightbox()"></div><div class="photo-lightbox-panel" id="photoLightboxPanel" role="dialog" aria-modal="true" aria-label="${esc(photoLightbox.albumTitle || album?.title || 'Album photo')}">
        <button class="photo-lightbox-close" onclick="closePhotoLightbox()" aria-label="Fermer">×</button>
        <div class="photo-lightbox-tools">
          <button type="button" class="btn small" onclick="togglePhotoFullscreen()" title="Plein écran">⛶ Plein écran</button>
          <a class="btn small" href="${esc(downloadUrl || '#')}" target="_blank" rel="noopener" download="${esc(photo.name || 'photo')}" onclick="return photoDownloadFallback(event)">↓ Télécharger</a>
        </div>
        <button class="photo-lightbox-arrow prev" onclick="stepPhoto(-1)" aria-label="Photo précédente" ${photos.length<2?'disabled':''}>‹</button>
        <img class="photo-lightbox-image" src="${esc(photo.url)}" alt="${esc(photo.name || '')}" data-drive-id="${esc(isDrivePhoto ? photo.id || '' : '')}" data-resource-key="${esc(photo.resource_key || '')}" referrerpolicy="no-referrer" onerror="photoImageFallback(this)" />
        <button class="photo-lightbox-arrow next" onclick="stepPhoto(1)" aria-label="Photo suivante" ${photos.length<2?'disabled':''}>›</button>
        <div class="photo-lightbox-caption"><strong>${esc(photoLightbox.albumTitle || album?.title || 'Album photo')}</strong><span>${photoLightbox.index + 1} / ${photos.length} · ${esc(photo.name || '')}</span></div>

        </div>`;
    }
    function togglePhotoFullscreen() {
      // Le conteneur externe reste présent lorsque renderPhotoLightbox() remplace
      // le contenu intérieur : le plein écran ne saute donc pas au changement de photo.
      const box = document.getElementById('photoLightbox');
      if (!box) return;
      if (document.fullscreenElement === box) {
        document.exitFullscreen?.().catch?.(() => {});
        return;
      }
      if (document.fullscreenElement) document.exitFullscreen?.();
      if (box.requestFullscreen) {
        box.requestFullscreen().catch(() => toast('Le plein écran n’est pas disponible sur cet appareil.'));
      } else {
        box.classList.toggle('photo-force-fullscreen');
      }
    }
    function photoDownloadFallback(event) {
      // Les navigateurs ignorent parfois l’attribut download sur un domaine tiers.
      // L’ouverture de l’URL Drive permet alors de lancer le téléchargement Google.
      const url = event.currentTarget?.getAttribute('href') || '';
      if (!url || url === '#') { event.preventDefault(); toast('Lien de téléchargement indisponible.'); return false; }
      return true;
    }
    function addPhotoComment() {
      const album = DB.photos.find(p => String(p.id) === String(photoLightbox.albumId));
      if (!album) return;
      if (!Array.isArray(album.photos)) album.photos = album.url ? [{ id: album.id, name: album.who || 'Photo', url: album.url }] : [];
      const photo = album.photos[photoLightbox.index]; if (!photo) return;
      const input = document.getElementById('photoCommentInput');
      const value = String(input?.value || '').trim(); if (!value) return toast('Écrivez un commentaire avant de l’envoyer.');
      const family = myFamily();
      const author = family ? `${family.prenom || ''} ${family.nom || ''}`.trim() : (sessionStorage.getItem('cousinade_prenom') || 'Membre');
      if (!Array.isArray(photo.comments)) photo.comments = [];
      photo.comments.push({ id: uid(), author, household_id: family?.supabase_id || null, text: value.slice(0,500), created_at: new Date().toISOString() });
      save(); renderPhotoLightbox();
      const nextInput = document.getElementById('photoCommentInput'); if (nextInput) nextInput.focus();
    }
    function stepPhoto(delta) {
      const album = DB.photos.find(p => String(p.id) === String(photoLightbox.albumId));
      const photos = photoLightbox.photoList || (album ? (Array.isArray(album.photos) ? album.photos : [album]) : []);
      if (!photos.length) return; photoLightbox.index = (photoLightbox.index + delta + photos.length) % photos.length; renderPhotoLightbox();
    }
    function closePhotoLightbox() { const box = document.getElementById('photoLightbox'); if (document.fullscreenElement === box) document.exitFullscreen?.().catch?.(()=>{}); if (box) { box.classList.remove('photo-force-fullscreen'); box.hidden = true; box.innerHTML = ''; } document.body.style.overflow = ''; }
    document.addEventListener('keydown', e => {
      const box = document.getElementById('photoLightbox'); if (!box || box.hidden) return;
      if (e.key === 'Escape') { if (document.fullscreenElement === box) return; closePhotoLightbox(); }
      if (e.key === 'ArrowLeft') stepPhoto(-1);
      if (e.key === 'ArrowRight') stepPhoto(1);
    });
    async function deletePhoto(id) {
      const photo = DB.photos.find(p => String(p.id) === String(id)); if (!photo) return;
      if (!photoCanDelete(photo)) return toast('Vous ne pouvez supprimer que vos propres albums.');
      if (!await showConfirmModal('Supprimer cet album', 'L’album sera retiré de Cousinades. Les photos originales resteront dans Google Drive. Continuer ?')) return;
      DB.photos = DB.photos.filter(p => String(p.id) !== String(id));
      if (String(photoLightbox.albumId) === String(id)) closePhotoLightbox();
      save(); renderPhotos(); toast('Album supprimé de Cousinades. Les fichiers Drive sont inchangés.');
    }
    function compressPhotoFile(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error(`Impossible de lire ${file.name}.`));
        reader.onload = () => {
          const image = new Image();
          image.onerror = () => reject(new Error(`Le fichier ${file.name} n’est pas une image lisible.`));
          image.onload = () => {
            const maxSide = 2000;
            const ratio = Math.min(1, maxSide / Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round((image.naturalWidth || image.width) * ratio));
            canvas.height = Math.max(1, Math.round((image.naturalHeight || image.height) * ratio));
            const context = canvas.getContext('2d');
            if (!context) return resolve(reader.result);
            context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            try { resolve(canvas.toDataURL('image/jpeg', 0.82)); }
            catch (_) { resolve(reader.result); }
          };
          image.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
    }
    async function addPhotosToAlbum(albumId, ev) {
      const files = Array.from(ev?.target?.files || []).filter(file => file.type.startsWith('image/'));
      if (!files.length) { if (ev?.target) ev.target.value = ''; return; }
      if (files.some(file => file.size > 8 * 1024 * 1024)) { ev.target.value = ''; return toast('Chaque image doit faire 8 Mo maximum.'); }
      const album = DB.photos.find(item => String(item.id) === String(albumId));
      if (!album) { ev.target.value = ''; return toast('Album introuvable.'); }
      if (!Array.isArray(album.photos)) album.photos = album.url ? [{ id: album.id, name: album.who || 'Photo', url: album.url }] : [];
      const button = ev.target.closest('.photo-album-meta')?.querySelector('button');
      if (button) { button.disabled = true; button.textContent = 'Ajout en cours…'; }
      toast('Préparation des nouvelles photos…');
      try {
        const author = currentPhotoAuthor();
        const additions = await Promise.all(files.map(async file => ({ id: uid(), name: file.name, url: await uploadPhotoFileToSupabase(file, album.year || new Date().getFullYear(), author), source: 'supabase', added_by: author.who, household_id: author.household_id, year: String(album.year || new Date().getFullYear()), created_at: new Date().toISOString() })));
        album.photos.push(...additions);
        save(); renderPhotos();
        const synced = await syncCousinadePayloadNow();
        if (synced) toast(`${additions.length} photo(s) ajoutée(s) et synchronisée(s) en ligne.`);
        else toast('Photos ajoutées sur cet appareil, mais synchronisation en ligne non confirmée.');
      } catch (error) { toast('Impossible d’ajouter les photos : ' + (error.message || error)); }
      finally { if (ev?.target) ev.target.value = ''; }
    }
    function importPhoto(ev) {
      const year = String(new Date().getFullYear());
      addPhotosToYear(year,ev).finally(()=>{ if(ev?.target)ev.target.value=''; });
    }
    /* ═════════ OPTIONS ═════════ */
    function renderOptions() {
      document.getElementById('optsList').innerHTML = DB.options.filter(o => o.type !== 'vin').map(o => {
        const voters = DB.votes[o.id] || [], me = sessionStorage.getItem('cousinade_prenom');
        const mine = voters.includes(me);
        return `<div class="card"><div style="display:flex; justify-content:space-between; gap:14px; flex-wrap:wrap; align-items:center">
      <div><h3>${esc(o.name)} <span class="tag">${o.type === 'vin' ? 'vin' : 'animation'}</span></h3>
        <p class="lead" style="font-size:13px">${esc(o.desc)}</p></div>
      ${o.type === 'anim' ? `<button class="btn ${mine ? 'ghost' : ''}" onclick="vote('${o.id}')">${mine ? '✓ Intéressé' : 'Je suis intéressé'}</button>` : ''}
    </div>
    ${o.type === 'anim' ? `<div style="margin-top:10px"><div class="bar"><i style="width:${Math.min(100, voters.length * 12)}%"></i></div>
      <small style="color:var(--muted)">${voters.length} foyer(s) intéressé(s)${voters.length ? ' — ' + voters.map(esc).join(', ') : ''}</small></div>` : ''}
    </div>`;
      }).join('');
    }
    function vote(id) {
      const me = sessionStorage.getItem('cousinade_prenom');
      if (!me) return toast("Indiquez d'abord votre prénom dans le sondage");
      DB.votes[id] = DB.votes[id] || [];
      const i = DB.votes[id].indexOf(me);
      i >= 0 ? DB.votes[id].splice(i, 1) : DB.votes[id].push(me);
      save(); renderOptions();
    }

    /* ═════════ ADMIN ═════════ */
    function renderAdmin() {
      const e = DB.event;
      if (currentAdminRole) renderAdminCousinadeControls();
      adTitle.value = e.title; adDate.value = e.date; adHours.value = e.hours; adPlace.value = e.place;
      adHost.value = e.host; adPwd.value = e.password;
      const accessToggle = document.getElementById('adAccessPasswordEnabled'); if (accessToggle) accessToggle.checked = activeCousinadeSettings.access_password_enabled !== false;
      updateAccessPasswordUI();
      const placeMode = document.getElementById('adPlaceMode'); if (placeMode) placeMode.value = activeCousinadeSettings.place_mode || 'poll';
      const placeFixed = document.getElementById('adPlaceFixed'); if (placeFixed) placeFixed.value = activeCousinadeSettings.place_fixed_id || '';
      renderAdminPlaceOptions();
      renderAdminPlaceVoteResults();
      const restaurantFinal = document.getElementById('adRestaurantFinalized'); if (restaurantFinal) restaurantFinal.checked = activeCousinadeSettings.restaurant_finalized !== false;
      const menuPreview = document.getElementById('adMenuPreviewEnabled'); if (menuPreview) menuPreview.checked = activeCousinadeSettings.menu_preview_enabled === true;
      const menuEnabled = document.getElementById('adMenuEnabled'); if (menuEnabled) menuEnabled.checked = activeCousinadeSettings.menu_enabled !== false;
      const animationsEnabled = document.getElementById('adAnimationsEnabled'); if (animationsEnabled) animationsEnabled.checked = activeCousinadeSettings.animations_enabled !== false;
      updateAdminPlaceFields();
      adDeadline.value = e.deadline || ''; adPollDates.value = DB.poll.dates.join('\n');
      adPrixAdulte.value = e.prixAdulte ?? 0; adPrixEnfant.value = e.prixEnfant ?? 0;
      const wineMax = document.getElementById('adMaxWines'); if (wineMax) wineMax.value = (DB.menu.vins || []).length > 0 && Number(DB.menu.maxVins) >= (DB.menu.vins || []).length ? '999' : String(DB.menu.maxVins ?? 0);
      adRestoNom.value = e.restoNom || ''; adRestoAdresse.value = e.restoAdresse || ''; adRestoSite.value = e.restoSite || ''; adRib.value = e.rib || '';
      const notif = DB.notifications || {};
      const notifEmail = document.getElementById('adNotifyEmail');
      if (notifEmail) notifEmail.value = notif.adminEmail || '';
      [['adNotifyPayment','onPaymentDeclared',true],['adNotifyRegistration','onNewRegistration',true],['adNotifyMenu','onMenuSaved',false]].forEach(([id,key,defaultValue]) => {
        const input = document.getElementById(id); if (input) input.checked = notif[key] ?? defaultValue;
      });
      renderAdminPayments();
      const lists = [["entrees", "Entrées"], ["plats", "Plats principaux"], ["desserts", "Desserts"], ["fromages", "Supplément fromages"], ["enfants", "Menus enfant"]];
      document.getElementById('adMenuLists').innerHTML = lists.map(([k, l]) => `
        <div class="admin-menu-list" style="margin:12px 0 18px">
          <h4 style="margin:0 0 8px">${l}</h4>
          <div id="adminMenuItems-${k}">${(DB.menu[k] || []).map((item, i) => adminMenuItemRow(k, item, i)).join('')}</div>
          <button class="btn ghost small" type="button" onclick="addAdminMenuItem('${k}')">＋ Ajouter un élément</button>
        </div>`).join('');
      renderAdminWineList();
      renderAdminOpts();
    }
    function adminMenuItemRow(key, value, index) {
      return `<div class="admin-row" style="gap:8px;margin:6px 0">
        <input data-menu-item="${key}" data-menu-index="${index}" value="${esc(value)}" placeholder="Nouvel élément" style="flex:1;min-width:120px" />
        <button class="btn danger small" type="button" onclick="removeAdminMenuItem('${key}',${index})" aria-label="Retirer cet élément">✕</button>
      </div>`;
    }
    function collectAdminMenuList(key) {
      return [...document.querySelectorAll(`[data-menu-item="${key}"]`)].map(x => x.value.trim()).filter(Boolean);
    }
    function addAdminMenuItem(key) {
      const current = key === 'vins' ? [...document.querySelectorAll('[data-menu-item="vins"]')].map(x => x.value) : collectAdminMenuList(key);
      current.push('');
      DB.menu[key] = current;
      if (key === 'vins') renderAdminWineList();
      else {
        const labels = {entrees:'Entrées',plats:'Plats principaux',desserts:'Desserts',fromages:'Supplément fromages',enfants:'Menus enfant'};
        const host = document.getElementById(`adminMenuItems-${key}`);
        if (host) host.innerHTML = current.map((v,i) => adminMenuItemRow(key,v,i)).join('');
      }
      const inputs = document.querySelectorAll(`[data-menu-item="${key}"]`); inputs[inputs.length-1]?.focus();
    }
    function removeAdminMenuItem(key, index) {
      const current = [...document.querySelectorAll(`[data-menu-item="${key}"]`)].map(x => x.value.trim());
      current.splice(index,1); DB.menu[key] = current;
      if (key === 'vins') renderAdminWineList();
      else { const host=document.getElementById(`adminMenuItems-${key}`); if(host) host.innerHTML=current.map((v,i)=>adminMenuItemRow(key,v,i)).join(''); }
    }
    function renderAdminWineList() {
      const host = document.getElementById('adWineList'); if (!host) return;
      host.innerHTML = (DB.menu.vins || []).map((v,i) => adminMenuItemRow('vins',v,i)).join('');
    }

    function printMenuPaymentSynthesis() {
      if (!isCousinadeAdmin()) return toast('Réservé aux administrateurs.');
      const families = (DB.families || []);
      const eur = n => Number(n || 0).toFixed(2).replace('.', ',') + ' €';
      const rows = families.map(f => {
        const pay = DB.payments?.[f.id] || {};
        const people = Object.entries(f.choix || {}).map(([name,c]) => `<tr><td>${esc(name)}</td><td>${esc(c.entree || '—')}</td><td>${esc(c.plat || '—')}</td><td>${esc(c.dessert || '—')}</td><td>${esc((c.vins || []).join(', ') || '—')}</td><td>${esc(c.fromage || '—')}</td><td>${eur(memberPrice(f,name,c))}</td></tr>`).join('') || '<tr><td colspan="7">Aucun menu enregistré</td></tr>';
        const status = pay.confirmed ? 'Payé / validé' : pay.declared ? 'Virement déclaré' : 'En attente';
        return `<section class="family"><h2>Foyer ${esc(f.prenom)} ${esc(f.nom)} — ${eur(foyerPrice(f))}</h2><p>Statut du paiement : <b>${status}</b></p><table><thead><tr><th>Personne</th><th>Entrée</th><th>Plat</th><th>Dessert</th><th>Vin(s)</th><th>Fromage</th><th>Prix</th></tr></thead><tbody>${people}</tbody></table></section>`;
      }).join('');
      const total = families.reduce((sum,f)=>sum+foyerPrice(f),0);
      const declared = families.filter(f=>DB.payments?.[f.id]?.declared).reduce((sum,f)=>sum+foyerPrice(f),0);
      const confirmed = families.filter(f=>DB.payments?.[f.id]?.confirmed).reduce((sum,f)=>sum+foyerPrice(f),0);
      const win = window.open('', '_blank');
      if (!win) return toast('Autorisez les fenêtres pop-up pour imprimer la synthèse.');
      win.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Synthèse menus et paiements</title><style>body{font:13px Arial,sans-serif;color:#17212d;margin:22px}h1{font-size:22px}h2{font-size:16px;margin:0 0 6px}.summary{display:flex;gap:20px;flex-wrap:wrap;margin:15px 0;padding:12px;background:#f1f4f7}.family{page-break-inside:avoid;border-top:1px solid #bbb;padding:14px 0}table{width:100%;border-collapse:collapse;margin-top:8px}th,td{border:1px solid #bbb;padding:6px;text-align:left}th{background:#edf1f5}@media print{button{display:none}}</style></head><body><h1>Synthèse des menus et des paiements</h1><p>${esc(DB.event?.title || 'Cousinade')} · Édité le ${new Date().toLocaleString('fr-FR')}</p><div class="summary"><b>Total attendu : ${eur(total)}</b><b>Déclaré : ${eur(declared)}</b><b>Validé : ${eur(confirmed)}</b><b>En attente : ${eur(Math.max(0,total-confirmed))}</b></div>${rows || '<p>Aucun menu enregistré.</p>'}<script>window.onload=()=>window.print()<\/script></body></html>`);
      win.document.close();
    }

    function renderAdminPayments() {
      const box = document.getElementById('adPayments'); if (!box) return;
      const eur = n => n.toFixed(2).replace('.', ',') + ' €';
      box.innerHTML = DB.families.length ? DB.families.map(f => {
        const pay = DB.payments[f.id] || {};
        return `<div class="admin-row">
      <span style="flex:1"><b>${esc(f.prenom)} ${esc(f.nom)}</b> — ${eur(foyerPrice(f))}
        ${pay.confirmed ? '<span style="color:var(--ok)"> ✓ validé</span>' : pay.declared ? '<span style="color:var(--warn)"> ⏳ déclaré</span>' : '<span style="display:inline-block;background:#fff1cc;color:#8a5a00;padding:2px 7px;border-radius:20px;font-weight:700">● En attente</span>'}</span>
      <button class="btn ${pay.confirmed ? 'danger' : 'ghost'} small" onclick="togglePay('${f.id}')">${pay.confirmed ? 'Invalider' : 'Valider le virement'}</button>
    </div>`;
      }).join('') : '<p class="lead" style="font-size:13px">Aucun foyer inscrit pour le moment.</p>';
    }
    function togglePay(id) {
      DB.payments[id] = DB.payments[id] || { declared: false, confirmed: false };
      DB.payments[id].confirmed = !DB.payments[id].confirmed;
      if (DB.payments[id].confirmed) DB.payments[id].declared = true;
      save(); renderAdminPayments(); renderRecap();
    }
    function renderAdminOpts() {
      document.getElementById('adOpts').innerHTML = DB.options.filter(o => o.type !== 'vin').map((o, i) => `
    <div class="admin-row">
      <input data-o="${i}" data-f="name" value="${esc(o.name)}" placeholder="Nom"/>
      <input data-o="${i}" data-f="desc" value="${esc(o.desc)}" placeholder="Description / coût" style="flex:1.4"/>
      <select data-o="${i}" data-f="type" style="width:130px">
        <option value="anim" selected>Animation / activité</option>
      </select>
      <button class="btn danger small" onclick="delOpt(${i})">✕</button>
    </div>`).join('');
    }
    function collectAdminOpts() {
      DB.options.filter(o => o.type !== 'vin').forEach((o, i) => {
        document.querySelectorAll(`[data-o="${i}"]`).forEach(inp => o[inp.dataset.f] = inp.value);
      });
    }
    function addAdminOpt() { collectAdminOpts(); DB.options.push({ id: uid(), name: '', desc: '', type: 'anim' }); renderAdminOpts(); }
    function delOpt(i) { collectAdminOpts(); const visible = DB.options.filter(o => o.type !== 'vin'); const target = visible[i]; if (!target) return; DB.options = DB.options.filter(o => o.id !== target.id); delete DB.votes[target.id]; renderAdminOpts(); }
    async function saveAdmin() {
      DB.event = {
        title: adTitle.value, date: adDate.value, hours: adHours.value, place: adPlace.value, host: adHost.value,
        password: adPwd.value || DB.event.password,
        deadline: adDeadline.value, prixAdulte: +adPrixAdulte.value || 0, prixEnfant: +adPrixEnfant.value || 0,
        restoNom: adRestoNom.value, restoAdresse: adRestoAdresse.value, restoSite: adRestoSite.value, rib: adRib.value
      };
      DB.notifications = {
        adminEmail: document.getElementById('adNotifyEmail')?.value.trim() || '',
        onPaymentDeclared: !!document.getElementById('adNotifyPayment')?.checked,
        onNewRegistration: !!document.getElementById('adNotifyRegistration')?.checked,
        onMenuSaved: !!document.getElementById('adNotifyMenu')?.checked
      };
      DB.poll.dates = adPollDates.value.split('\n').map(x => x.trim()).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x));
      ['entrees','plats','desserts','fromages','enfants','vins'].forEach(k => {
        DB.menu[k] = [...document.querySelectorAll(`[data-menu-item="${k}"]`)].map(x => x.value.trim()).filter(Boolean);
      });
      const wineMax = document.getElementById('adMaxWines');
      if (wineMax) DB.menu.maxVins = wineMax.value === '999' ? DB.menu.vins.length : Math.max(0, Math.min(DB.menu.vins.length, Number(wineMax.value) || 0));
      collectAdminOpts();
      const accessToggle = document.getElementById('adAccessPasswordEnabled');
      const placeMode = document.getElementById('adPlaceMode');
      const placeFixed = document.getElementById('adPlaceFixed');
      const placeOptions = collectAdminPlaceOptions();
      if (placeOptions.some(o => !o.title || !o.description)) { toast('Chaque proposition doit comporter un titre et une description.'); return; }
      if (placeOptions.some(o => o.photos.some(url => !/^https?:\/\//i.test(url) && !/^data:image\//i.test(url)))) { toast('Une photo sélectionnée est invalide.'); return; }
      activeCousinadeSettings = { ...activeCousinadeSettings, access_password_enabled: accessToggle ? accessToggle.checked : true, place_mode: placeMode?.value === 'fixed' ? 'fixed' : 'poll', place_fixed_id: placeFixed?.value || null, place_options: placeOptions, restaurant_finalized: !!document.getElementById('adRestaurantFinalized')?.checked, menu_preview_enabled: !!document.getElementById('adMenuPreviewEnabled')?.checked, menu_enabled: !!document.getElementById('adMenuEnabled')?.checked, animations_enabled: !!document.getElementById('adAnimationsEnabled')?.checked };
      save(); updateFeatureNavigationVisibility(); renderAll();
      try { await saveCousinadeFeatureSettings(); toast('✓ Modifications enregistrées et synchronisées'); }
      catch (error) { toast('Paramètres locaux enregistrés, synchronisation Supabase impossible : ' + (error.message || error)); }
    }
    async function saveCousinadeFeatureSettings() {
      if (!supabaseReady || !activeCousinadeId) throw new Error('Supabase ou cousinade non initialisé.');
      const payload = activeCousinadeSettings;
      const { error } = await supabaseClient.rpc('Couz_modifier_options_evenement', {
        p_cousinade_id: activeCousinadeId,
        p_access_password_enabled: payload.access_password_enabled,
        p_access_password: document.getElementById('adPwd')?.value || DB.event.password || null,
        p_place_mode: payload.place_mode,
        p_place_fixed_id: payload.place_fixed_id,
        p_place_options: payload.place_options,
        p_restaurant_finalized: payload.restaurant_finalized,
        p_menu_preview_enabled: payload.menu_preview_enabled,
        p_menu_enabled: payload.menu_enabled,
        p_animations_enabled: payload.animations_enabled
      });
      if (error) throw error;
      updateAccessPasswordUI(); renderPlacePoll();
    }
    function updateAccessPasswordUI() {
      const enabled = activeCousinadeSettings.access_password_enabled !== false;
      const input = document.getElementById('pwd');
      const label = document.querySelector('label[for="pwd"]');
      const remember = document.getElementById('rememberPwd')?.closest('label');
      if (input) { input.disabled = !enabled; input.required = enabled; input.style.display = enabled ? '' : 'none'; }
      if (label) label.style.display = enabled ? '' : 'none';
      if (remember) remember.style.display = enabled ? '' : 'none';
      const sub = document.getElementById('loginSub');
      if (sub) sub.textContent = enabled ? 'Bienvenue sur la plateforme familiale. Entrez le mot de passe fourni par les organisateurs.' : 'Bienvenue ! L’accès à cette cousinade est libre. Cliquez sur Entrer pour continuer.';
      const show = document.getElementById('showPwd')?.closest('label'); if (show) show.style.display = enabled ? '' : 'none';
      const adminButton = document.getElementById('adAccessPasswordButton'); if (adminButton) { adminButton.textContent = enabled ? '🔒 Accès protégé par mot de passe' : '🔓 Accès libre sans mot de passe'; adminButton.classList.toggle('ghost', !enabled); adminButton.classList.toggle('danger', enabled); adminButton.setAttribute('aria-pressed', String(enabled)); }
    }
    function toggleAdminAccessPassword() { const input = document.getElementById('adAccessPasswordEnabled'); if (!input) return; input.checked = !input.checked; activeCousinadeSettings.access_password_enabled = input.checked; updateAccessPasswordUI(); }
    function renderAdminPlaceOptions() {
      const host = document.getElementById('adminPlaceOptionsList'); if (!host) return;
      const options = activeCousinadeSettings.place_options || [];
      host.innerHTML = options.map((option, index) => adminPlaceOptionMarkup(option, index)).join('');
      updateAdminPlaceFields();
    }
    function adminPlaceOptionMarkup(option = {}, index = 0) {
      const photos = Array.isArray(option.photos) ? option.photos : [option.photo].filter(Boolean);
      return `<article class="admin-place-option" data-place-option data-place-id="${esc(option.id || uid())}">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px"><b>Proposition ${index + 1}</b><button class="btn danger small" type="button" onclick="removeAdminPlaceOption(this)">Supprimer</button></div>
        <label>Nom du lieu</label><input data-place-field="title" value="${esc(option.title || '')}" placeholder="Ex. Parc, restaurant, salle…" />
        <div class="place-fields-grid">
          <div><label>Photos (facultatif)</label><input type="file" accept="image/*" multiple hidden onchange="addAdminPlacePhotos(event)"/><button type="button" class="btn ghost small" onclick="this.previousElementSibling.click()">📁 Parcourir les photos</button><div class="place-photo-preview" data-place-photo-preview>${photos.map((_,i)=>`<span class="place-photo-chip">Photo ${i+1} <button type="button" aria-label="Retirer la photo" onclick="removeAdminPlacePhoto(this,${i})">×</button></span>`).join('')}</div><textarea data-place-field="photos" hidden>${esc(photos.join('\n'))}</textarea></div>
          <div><label>Description</label><textarea data-place-field="description" placeholder="Présentez ce lieu aux familles…">${esc(option.description || '')}</textarea></div>
          <div><label>Avantages</label><textarea data-place-field="advantages" placeholder="Ce qui rend ce lieu intéressant…">${esc(option.advantages || '')}</textarea></div>
          <div><label>Inconvénients</label><textarea data-place-field="disadvantages" placeholder="Points à prendre en compte…">${esc(option.disadvantages || '')}</textarea></div>
        </div></article>`;
    }
    function renderAdminPlaceVoteResults() {
      const host = document.getElementById('adminPlaceVoteResults'); if (!host) return;
      const options = activeCousinadeSettings?.place_options || [];
      const votes = DB.placeVotes && typeof DB.placeVotes === 'object' ? DB.placeVotes : {};
      const validVotes = Object.entries(votes).filter(([, placeId]) => options.some(option => option.id === placeId));
      const total = validVotes.length;
      if (!options.length) {
        host.innerHTML = '<h4 style="margin:0 0 6px">📊 Résultats du sondage</h4><p class="lead" style="font-size:13px;margin:0">Ajoutez des propositions pour afficher les résultats des votes.</p>';
        return;
      }
      const rows = options.map(option => {
        const voters = validVotes.filter(([, placeId]) => placeId === option.id).map(([familyId]) => {
          const family = (DB.families || []).find(item => String(item.id) === String(familyId) || String(item.supabase_id) === String(familyId));
          return family ? `${family.prenom || ''} ${family.nom || ''}`.trim() : 'Foyer inscrit';
        });
        const count = voters.length;
        const percent = total ? Math.round(count / total * 100) : 0;
        return `<div style="padding:10px 0;border-top:1px solid var(--line)"><div style="display:flex;justify-content:space-between;gap:12px;align-items:baseline"><b>${esc(option.title || 'Lieu sans titre')}</b><strong>${count} vote${count>1?'s':''} · ${percent}%</strong></div><div style="height:8px;background:var(--line);border-radius:99px;overflow:hidden;margin:7px 0"><div style="height:100%;width:${percent}%;background:var(--acc);border-radius:99px"></div></div><small style="color:var(--muted)">${voters.length ? `Foyers : ${esc(voters.join(', '))}` : 'Aucun vote pour le moment'}</small></div>`;
      }).join('');
      host.innerHTML = `<h4 style="margin:0 0 4px">📊 Résultats du sondage</h4><p class="lead" style="font-size:12px;margin:0 0 4px">${total} vote${total>1?'s':''} enregistré${total>1?'s':''} · ${validVotes.length} foyer(s) ayant voté.</p>${rows}`;
    }

    function addAdminPlaceOption() {
      const host = document.getElementById('adminPlaceOptionsList'); if (!host) return;
      const current = collectAdminPlaceOptions(); current.push({ id: uid(), title: '', photos: [], description: '', advantages: '', disadvantages: '' });
      host.innerHTML = current.map((option, index) => adminPlaceOptionMarkup(option, index)).join('');
      host.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      host.lastElementChild?.querySelector('[data-place-field="title"]')?.focus();
      updateAdminPlaceFields();
    }
    function removeAdminPlaceOption(button) {
      const row = button?.closest('[data-place-option]'); if (!row) return;
      row.remove();
      document.querySelectorAll('#adminPlaceOptionsList [data-place-option]').forEach((el, i) => { const heading = el.querySelector('b'); if (heading) heading.textContent = `Proposition ${i + 1}`; });
      updateAdminPlaceFields();
    }
    async function addAdminPlacePhotos(ev) {
      const row = ev.target.closest('[data-place-option]'); if (!row) return;
      const files = Array.from(ev.target.files || []).filter(file => file.type.startsWith('image/'));
      if (!files.length) { ev.target.value = ''; return; }
      if (files.some(file => file.size > 8 * 1024 * 1024)) { ev.target.value = ''; return toast('Chaque photo doit faire 8 Mo maximum.'); }
      const field = row.querySelector('[data-place-field="photos"]');
      const existing = (field?.value || '').split('\n').map(value => value.trim()).filter(Boolean);
      try {
        toast('Préparation des photos de la proposition…');
        const added = await Promise.all(files.map(file => compressPhotoFile(file)));
        field.value = [...existing, ...added].join('\n');
        const preview = row.querySelector('[data-place-photo-preview]');
        if (preview) preview.innerHTML = field.value.split('\n').filter(Boolean).map((_,i)=>`<span class="place-photo-chip">Photo ${i+1} <button type="button" aria-label="Retirer la photo" onclick="removeAdminPlacePhoto(this,${i})">×</button></span>`).join('');
        toast(`${added.length} photo(s) ajoutée(s) à la proposition. Pensez à enregistrer les paramètres.`);
      } catch (error) { toast('Impossible de lire les photos : ' + (error.message || error)); }
      finally { ev.target.value = ''; }
    }
    function removeAdminPlacePhoto(button, index) {
      const row = button.closest('[data-place-option]'); const field = row?.querySelector('[data-place-field="photos"]'); if (!field) return;
      const photos = field.value.split('\n').filter(Boolean); photos.splice(index,1); field.value = photos.join('\n');
      const preview = row.querySelector('[data-place-photo-preview]');
      if (preview) preview.innerHTML = photos.map((_,i)=>`<span class="place-photo-chip">Photo ${i+1} <button type="button" aria-label="Retirer la photo" onclick="removeAdminPlacePhoto(this,${i})">×</button></span>`).join('');
    }
    function collectAdminPlaceOptions() {
      return [...document.querySelectorAll('#adminPlaceOptionsList [data-place-option]')].map(row => ({
        id: row.dataset.placeId || uid(),
        title: row.querySelector('[data-place-field="title"]')?.value.trim() || '',
        photos: (row.querySelector('[data-place-field="photos"]')?.value || '').split('\n').map(url => url.trim()).filter(Boolean),
        description: row.querySelector('[data-place-field="description"]')?.value.trim() || '',
        advantages: row.querySelector('[data-place-field="advantages"]')?.value.trim() || '',
        disadvantages: row.querySelector('[data-place-field="disadvantages"]')?.value.trim() || ''
      }));
    }
    function updateAdminPlaceFields() {
      const mode = document.getElementById('adPlaceMode')?.value || 'poll';
      const fixed = document.getElementById('adPlaceFixedBox'); if (fixed) fixed.style.display = mode === 'fixed' ? '' : 'none';
      const poll = document.getElementById('adPlaceOptionsBox'); if (poll) poll.style.display = mode === 'poll' ? '' : 'none';
      const select = document.getElementById('adPlaceFixed');
      if (select) {
        const options = collectAdminPlaceOptions();
        select.innerHTML = '<option value="">Choisir un lieu</option>' + options.map(o => `<option value="${esc(o.id)}">${esc(o.title)}</option>`).join('');
        select.value = activeCousinadeSettings.place_fixed_id || '';
      }
    }
    function placeImagesMarkup(option, height = 180) {
      const urls = Array.isArray(option.photos) ? option.photos : [option.photo].filter(Boolean);
      return `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:7px;margin-bottom:12px">${urls.map((url,i) => `<img src="${esc(url)}" alt="${esc(option.title)} – photo ${i+1}" loading="lazy" style="width:100%;height:${height}px;object-fit:cover;border-radius:9px"/>`).join('')}</div>`;
    }
    function renderPlacePoll() {
      const host = document.getElementById('placePollContent'); if (!host) return;
      const settings = activeCousinadeSettings || {}; const options = settings.place_options || [];
      const fixed = settings.place_mode === 'fixed';
      if (fixed) {
        const selected = options.find(o => o.id === settings.place_fixed_id);
        host.innerHTML = selected ? `<article class="card">${placeImagesMarkup(selected,260)}<h3>${esc(selected.title)}</h3><p>${esc(selected.description)}</p><p><b>Avantages :</b> ${esc(selected.advantages || 'Non précisés')}</p><p><b>Inconvénients :</b> ${esc(selected.disadvantages || 'Non précisés')}</p><span class="chip">Lieu retenu</span></article>` : '<p class="lead">Le lieu définitif sera communiqué prochainement.</p>';
        return;
      }
      if (!options.length) { host.innerHTML = '<p class="lead">Les organisateurs n’ont pas encore ajouté de lieux au sondage.</p>'; return; }
      const family = myFamily(); const current = family ? DB.placeVotes?.[family.id] : null; const totalVotes = Object.values(DB.placeVotes || {}).filter(id => options.some(o => o.id === id)).length;
      host.innerHTML = `<p class="lead">Comparez les propositions, puis appuyez sur « Je préfère ce lieu » sous votre choix. Vous pourrez modifier votre préférence avant de l’enregistrer.</p><div class="place-poll-grid">${options.map(o => `<article class="place-poll-card ${current===o.id?'is-current':''}">${placeImagesMarkup(o,190).replace('style="display:grid;','class="place-gallery" style="display:grid;')}<h3>${esc(o.title)}</h3><p class="place-description">${esc(o.description)}</p><div class="place-procon"><b>Avantages</b>${esc(o.advantages || 'Non précisés')}</div><div class="place-procon"><b>Inconvénients</b>${esc(o.disadvantages || 'Non précisés')}</div><input class="place-vote-radio" type="radio" name="placeVote" id="place-vote-${esc(o.id)}" value="${esc(o.id)}" ${current===o.id?'checked':''} ${!family?'disabled':''}/><button class="btn place-vote-action ${current===o.id?'is-selected':''}" type="button" onclick="selectPlaceVote('${String(o.id).replace(/\'/g, '&#39;')}')" ${!family?'disabled':''} aria-pressed="${current===o.id}">${current===o.id?'✓ Je préfère ce lieu':'Je préfère ce lieu'}</button><p class="place-vote-count">${Object.values(DB.placeVotes || {}).filter(id => id === o.id).length} vote(s)</p></article>`).join('')}</div><p class="lead" style="font-size:13px;margin-top:16px">${totalVotes} vote(s) enregistré(s) au total.</p><button class="btn" type="button" onclick="savePlaceVote()" ${!family?'disabled':''}>Enregistrer mon vote</button>${!family?'<p class="lead">Connectez-vous à votre foyer pour voter.</p>':''}`;
    }
    function selectPlaceVote(placeId) {
      const radio = Array.from(document.querySelectorAll('input[name="placeVote"]')).find(input => input.value === placeId);
      if (!radio || radio.disabled) return;
      radio.checked = true;
      document.querySelectorAll('#placePollContent .place-vote-action').forEach(button => {
        const selected = button.previousElementSibling?.value === placeId;
        button.classList.toggle('is-selected', selected);
        button.setAttribute('aria-pressed', selected ? 'true' : 'false');
        button.textContent = selected ? '✓ JE PRÉFÈRE CE LIEU' : 'JE PRÉFÈRE CE LIEU';
      });
    }
    function savePlaceVote() {
      const family = myFamily(); if (!family) return toast('Connectez-vous à votre foyer pour voter.');
      const choice = document.querySelector('input[name="placeVote"]:checked')?.value; if (!choice) return toast('Sélectionnez un lieu.');
      DB.placeVotes = DB.placeVotes || {}; DB.placeVotes[family.id] = choice; save(); toast('Votre vote pour le lieu est enregistré.'); renderPlacePoll();
    }
    function guideSlides() {
      const s = activeCousinadeSettings || {};
      const slides = [];
      if (s.access_password_enabled !== false) slides.push({
        title: 'Accéder à la cousinade',
        body: 'Saisissez le mot de passe général communiqué par les organisateurs, puis validez pour entrer. Ce mot de passe donne accès au site ; il ne remplace pas la connexion à votre foyer.'
      });
      slides.push({
        title: '1. Inscrire et compléter votre foyer',
        body: 'Ouvrez « Mon foyer ». Si votre foyer n’a pas encore de compte, choisissez « S’inscrire » et renseignez votre adresse e-mail, votre mot de passe, les adultes et les enfants qui participeront. Si votre foyer est déjà inscrit, connectez-vous avec son e-mail et son mot de passe. Exemple : ajoutez chaque enfant séparément afin que ses choix de menu puissent être renseignés ensuite. Enregistrez vos modifications : elles seront associées à votre foyer.'
      });
      if (s.date_mode !== 'fixed') slides.push({
        title: '2. Répondre au sondage des dates',
        body: 'Ouvrez « Sondage date ». Cochez toutes les dates auxquelles votre foyer peut participer, et pas seulement votre préférée. Par exemple, si vous êtes disponibles les 12 et 19 juillet, sélectionnez les deux dates puis validez votre vote. Vous pourrez revenir modifier vos disponibilités si votre planning change.'
      });
      if (s.place_mode === 'poll') slides.push({
        title: '3. Donner votre avis sur le lieu',
        body: 'Ouvrez « Choix du lieu ». Pour chaque proposition, regardez les photos, lisez la description ainsi que les avantages et les inconvénients. Comparez les possibilités, puis sélectionnez le lieu que vous préférez et validez votre vote. Prenez en compte les besoins de tout votre foyer avant de voter.'
      });
      else if (s.place_mode === 'fixed') slides.push({
        title: '3. Consulter le lieu retenu',
        body: 'Ouvrez « Choix du lieu » pour découvrir l’endroit choisi par les organisateurs. Consultez sa présentation et ses photos afin de repérer le lieu de rendez-vous et de prendre connaissance des informations pratiques communiquées.'
      });
      if (s.restaurant_finalized !== false) slides.push({
        title: '4. Choisir les menus de votre foyer',
        body: 'Ouvrez « Menu » et renseignez les choix de chaque personne inscrite dans votre foyer. Sélectionnez les plats et options proposés pour chaque adulte et chaque enfant, puis enregistrez. Vérifiez bien le nom associé à chaque choix : cela permet aux organisateurs de préparer le récapitulatif du repas.'
      });
      else if (s.menu_preview_enabled) slides.push({
        title: '4. Découvrir le fonctionnement des menus',
        body: 'Ouvrez « Menu » pour vous familiariser avec le choix des plats à partir d’un exemple fictif. Parcourez les propositions et essayez de sélectionner un menu pour les membres de votre foyer. Ces choix servent uniquement à découvrir le fonctionnement : ils ne constituent pas une commande ni une réservation de repas.'
      });
      slides.push({
        title: '5. Partager et consulter les photos',
        body: 'Ouvrez « Photos » pour parcourir les albums de la cousinade. Sélectionnez un album, puis une photo pour l’agrandir. Dans la visionneuse, utilisez les flèches pour passer à la photo précédente ou suivante ; vous pouvez aussi afficher l’image en plein écran lorsque cette commande est proposée.'
      });
      slides.push({
        title: '6. Découvrir les animations',
        body: 'Ouvrez « Animations » pour consulter les activités proposées pendant la cousinade. Parcourez les informations de chaque activité afin de savoir ce qui est prévu et de préparer votre participation.'
      });
      slides.push({
        title: '7. Garder vos informations à jour',
        body: 'Vous pouvez revenir dans « Mon foyer » pour corriger les informations des participants. Pensez à vérifier vos disponibilités et les choix enregistrés après toute modification. Pour une question ou une difficulté, utilisez le moyen de contact avec les organisateurs disponible sur le site.'
      });
      return slides;
    }
    let guideIndex = 0;
    function renderWelcomeGuideIfOpen() { const modal = document.getElementById('welcomeGuide'); if (modal?.classList.contains('open')) renderWelcomeGuideSlide(); }
    function renderWelcomeGuideSlide() {
      const slides = guideSlides(); guideIndex = Math.max(0, Math.min(guideIndex, slides.length-1)); const slide = slides[guideIndex];
      const title = document.getElementById('welcomeGuideTitle'); const body = document.getElementById('welcomeGuideBody'); const count = document.getElementById('welcomeGuideCount');
      if (title) title.textContent = slide.title; if (body) body.textContent = slide.body; if (count) count.textContent = `${guideIndex+1} / ${slides.length}`;
      const prev = document.getElementById('welcomeGuidePrev'); const next = document.getElementById('welcomeGuideNext');
      const progress = document.getElementById('welcomeGuideProgress');
      if (prev) prev.disabled = guideIndex === 0;
      if (next) next.textContent = guideIndex === slides.length-1 ? 'Fermer' : 'Suivant →';
      if (progress) progress.style.width = `${((guideIndex + 1) / slides.length) * 100}%`;
    }
    function showWelcomeGuideIfNeeded() {
      const key = 'couz_welcome_dismissed_' + COUSINADE_SLUG;
      if (localStorage.getItem(key) === '1') return;
      guideIndex = 0; renderWelcomeGuideSlide(); document.getElementById('welcomeGuide')?.classList.add('open');
    }
    function closeWelcomeGuide() { document.getElementById('welcomeGuide')?.classList.remove('open'); }
    function skipWelcomeGuide() { localStorage.setItem('couz_welcome_dismissed_' + COUSINADE_SLUG, '1'); closeWelcomeGuide(); }
    function showWelcomeGuide() { guideIndex = 0; renderWelcomeGuideSlide(); document.getElementById('welcomeGuide')?.classList.add('open'); }
    function moveWelcomeGuide(delta) {
      const slides = guideSlides();
      if (guideIndex >= slides.length-1 && delta > 0) { closeWelcomeGuide(); return; }
      guideIndex = Math.max(0, Math.min(slides.length - 1, guideIndex + delta)); renderWelcomeGuideSlide();
    }

    function exportDB() {
      const blob = new Blob([JSON.stringify(DB, null, 2)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'cousinade-bdd.json'; a.click();
    }
    function importDB(ev) {
      const f = ev.target.files[0]; if (!f) return;
      const rd = new FileReader();
      rd.onload = () => { try { DB = JSON.parse(rd.result); save(); renderAll(); toast('✓ Base importée'); } catch (e) { toast('Fichier JSON invalide'); } };
      rd.readAsText(f);
    }
    async function resetDB() { if (await showConfirmModal('Réinitialiser les données', 'Réinitialiser toutes les données enregistrées sur cet appareil ?')) { localStorage.removeItem('cousinade_db'); DB = load(); renderAll(); toast('Base réinitialisée'); } }

    /* Notifications e-mail : l'envoi réel est assuré par la fonction Supabase Edge côté serveur. */
async function notifyCousinadeAdmin(type, details = {}) {
  if (!supabaseReady || !supabaseClient) return;
  try {
    await new Promise(resolve => setTimeout(resolve, 900));
    const { error } = await supabaseClient.functions.invoke('couz-notifications', {
      body: { slug: COUSINADE_SLUG, type, details }
    });
    if (error) console.warn('Notification e-mail non envoyée :', error.message || error);
  } catch (error) { console.warn('Service de notification indisponible :', error.message || error); }
}
function openOrganizerMessageModal() {
  const f = myFamily();
  const name = document.getElementById('organizerMessageName');
  const email = document.getElementById('organizerMessageEmail');
  if (name && f) name.value = [f.prenom, f.nom].filter(Boolean).join(' ');
  if (email && f) email.value = f.email || '';
  const error = document.getElementById('organizerMessageError'); if (error) error.textContent = '';
  openAdminModal('organizerMessageModal');
}
async function sendOrganizerMessage(event) {
  event.preventDefault();
  const name = document.getElementById('organizerMessageName').value.trim();
  const email = document.getElementById('organizerMessageEmail').value.trim();
  const message = document.getElementById('organizerMessageBody').value.trim();
  const errorBox = document.getElementById('organizerMessageError');
  if (!name || !email || !message) { errorBox.textContent = 'Merci de compléter votre nom, votre e-mail et votre message.'; return; }
  if (!document.getElementById('organizerMessageEmail').checkValidity()) { errorBox.textContent = 'Adresse e-mail invalide.'; return; }
  const submit = document.querySelector('#organizerMessageForm button[type="submit"]');
  if (submit) { submit.disabled = true; submit.textContent = 'Envoi…'; }
  errorBox.textContent = '';
  try {
    if (!supabaseReady || !supabaseClient) throw new Error('La messagerie interne n’est pas configurée.');
    const { error } = await supabaseClient.rpc('Couz_envoyer_message_organisateur', {
      p_slug: COUSINADE_SLUG, p_name: name, p_email: email, p_message: message
    });
    if (error) throw error;
    closeAdminModal('organizerMessageModal');
    document.getElementById('organizerMessageBody').value = '';
    toast('Message transmis aux administrateurs dans leur boîte de réception.');
  } catch (e) { errorBox.textContent = 'Envoi impossible : ' + (e.message || e); }
  finally { if (submit) { submit.disabled = false; submit.textContent = 'Envoyer le message'; } }
}

/* ═════════ INIT ═════════ */
    const savedPwd = localStorage.getItem('cousinade_pwd');
    if (savedPwd) { document.getElementById('pwd').value = savedPwd; document.getElementById('rememberPwd').checked = true; }
    if (sessionStorage.getItem('cousinade_ok')) openApp();

/* ═══════ AUTH CONVENTIONNELLE, FOYERS ET SYNCHRONISATION COUZ ═══════ */
let adminLoginResolver = null;
let adminPreviewMode = false;
let couzSyncTimer = null;
let couzSyncErrorShown = false;

function cancelAdminLogin() {
  const modal = document.getElementById('adminAuthModal');
  if (modal) modal.style.display = 'none';
  if (adminLoginResolver) { adminLoginResolver(false); adminLoginResolver = null; }
}
function openAdminLogin() {
  const modal = document.getElementById('adminAuthModal');
  modal.style.display = 'flex';
  document.getElementById('adminLoginError').textContent = '';
  setTimeout(() => document.getElementById('adminLoginEmail').focus(), 30);
  return new Promise(resolve => { adminLoginResolver = resolve; });
}
async function authenticateHouseholdAdmin(email, accessCode) {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const code = String(accessCode || '');
  if (!normalizedEmail || !code) return { isAdmin: false, reason: 'Identifiants du foyer indisponibles.' };
  const { data, error } = await supabaseClient.functions.invoke('couz-household-auth', {
    body: { action: 'login', slug: COUSINADE_SLUG, email: normalizedEmail, access_code: code }
  });
  if (error) throw new Error(error.message || 'Vérification du foyer impossible.');
  if (!data?.is_admin) return { isAdmin: false, reason: data?.error || 'Ce foyer ne possède pas de droits administrateur.' };
  if (!data.auth_email) throw new Error('Identité administrateur technique absente de la réponse Supabase.');
  const { error: signInError } = await supabaseClient.auth.signInWithPassword({ email: data.auth_email, password: code });
  if (signInError) throw signInError;
  sessionStorage.setItem('cousinade_admin', '1');
  sessionStorage.setItem('cousinade_admin_household_email', normalizedEmail);
  return { isAdmin: true };
}
async function submitAdminLogin() {
  const email = document.getElementById('adminLoginEmail').value.trim();
  const password = document.getElementById('adminLoginPassword').value;
  const errBox = document.getElementById('adminLoginError');
  if (!email || !password) { errBox.textContent = 'Saisissez votre adresse e-mail et votre code de connexion.'; return; }
  try {
    requireSupabase();
    // Priorité au parcours foyer : l'adresse réelle est validée par la fonction Edge,
    // qui renvoie l'adresse technique Auth réservée à cette cousinade.
    let householdResult;
    try { householdResult = await authenticateHouseholdAdmin(email, password); }
    catch (householdError) { householdResult = { isAdmin: false, reason: householdError.message }; }
    if (!householdResult.isAdmin) {
      // Le super-administrateur conserve ses identifiants Supabase Auth classiques.
      const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
      if (error) throw new Error(householdResult.reason && !/non administrateur|ne possède pas de droits/i.test(householdResult.reason)
        ? `${householdResult.reason} (et connexion super-administrateur impossible : ${error.message})`
        : error.message);
    }
    document.getElementById('adminAuthModal').style.display = 'none';
    if (adminLoginResolver) { adminLoginResolver(true); adminLoginResolver = null; }
  } catch (e) { errBox.textContent = e.message || 'Connexion impossible.'; }
}
async function ensureAdminAccess() {
  requireSupabase();
  let { data: { session } } = await supabaseClient.auth.getSession();
  if (!session) {
    // Si le foyer est déjà connecté dans l'application, vérifier ses droits en silence.
    // En cas de promotion récente, cette étape synchronise aussi l'identité technique.
    const familyId = sessionStorage.getItem('cousinade_family_id') || localStorage.getItem('cousinade_household_id_' + COUSINADE_SLUG);
    const family = (typeof myFamily === 'function' ? myFamily() : null) || {};
    const cachedEmail = family.email || document.getElementById('foEmail')?.value || '';
    const cachedCode = family.access_code || localStorage.getItem('cousinade_foyer_code_' + COUSINADE_SLUG) || document.getElementById('foCode')?.value || '';
    if (familyId && cachedEmail && cachedCode) {
      try {
        const householdResult = await authenticateHouseholdAdmin(cachedEmail, cachedCode);
        if (!householdResult.isAdmin) throw new Error('Ce foyer n’a pas les droits administrateur.');
        ({ data: { session } } = await supabaseClient.auth.getSession());
      } catch (householdError) {
        // Un foyer connecté mais non administrateur ne doit pas recevoir un formulaire
        // d'identifiants administrateur : il reste sur l'espace participant.
        if (!/non administrateur|n’a pas les droits administrateur|ne possède pas de droits/i.test(householdError.message || '')) throw householdError;
        throw new Error('L’accès à l’administration est réservé aux administrateurs de cette cousinade.');
      }
    } else {
      const ok = await openAdminLogin();
      if (!ok) throw new Error('Connexion annulée.');
      ({ data: { session } } = await supabaseClient.auth.getSession());
    }
  }
  if (!session) throw new Error('Aucune session administrateur.');
  const { data: { user }, error: userError } = await supabaseClient.auth.getUser();
  if (userError || !user) throw new Error('Session Supabase invalide.');
  const { data: globalRole, error: globalError } = await supabaseClient
    .from('Couz_admins_global').select('user_id').eq('user_id', user.id).maybeSingle();
  if (globalError) throw globalError;
  if (globalRole) {
    currentAdminRole = 'global';
    const { data: events, error } = await supabaseClient.from('Couz_cousinades').select('id,name,slug,family_names,date_mode,fixed_date,date_options,access_password_enabled,place_mode,place_fixed_id,place_options,restaurant_finalized,menu_preview_enabled,menu_enabled,animations_enabled').order('name');
    if (error) throw error;
    availableCousinades = events || [];
    if (!availableCousinades.length) throw new Error('Aucune cousinade créée.');
    const selected = availableCousinades.find(x => x.slug === COUSINADE_SLUG) || availableCousinades[0];
    activeCousinadeId = selected.id; activeCousinadeSlug = selected.slug; applyCousinadeSettings(selected);
  } else {
    const { data: event, error: eventError } = await supabaseClient.from('Couz_cousinades')
      .select('id,name,slug,family_names,date_mode,fixed_date,date_options,access_password_enabled,place_mode,place_fixed_id,place_options,restaurant_finalized,menu_preview_enabled,menu_enabled,animations_enabled').eq('slug', COUSINADE_SLUG).single();
    if (eventError || !event) throw new Error('Cousinade introuvable.');
    const { data: membership, error } = await supabaseClient.from('Couz_admins_famille')
      .select('id').eq('user_id', user.id).eq('cousinade_id', event.id).maybeSingle();
    if (error || !membership) { await supabaseClient.auth.signOut(); throw new Error('Ce compte n’est pas administrateur de cette cousinade.'); }
    currentAdminRole = 'family'; activeCousinadeId = event.id; activeCousinadeSlug = event.slug; availableCousinades = [event]; applyCousinadeSettings(event);
  }
  const { data: saved } = await supabaseClient.from('Couz_contenus').select('payload')
    .eq('cousinade_id', activeCousinadeId).maybeSingle();
  if (saved?.payload) { DB = migrate(saved.payload); localStorage.setItem('cousinade_db', JSON.stringify(DB)); }
  applyCousinadeSettings(availableCousinades.find(x => x.id === activeCousinadeId) || {});
  const bar = document.getElementById('adminSessionBar');
  if (bar) {
    bar.style.display = 'block';
    const adminFirstName = user.user_metadata?.first_name || user.user_metadata?.prenom || (user.email || 'administrateur').split('@')[0];
    bar.innerHTML = `👋 Bienvenue, <b>${esc(adminFirstName)}</b>${currentAdminRole === 'global' ? ` · <button class="btn ghost small" onclick="toggleAdminPreview()">${adminPreviewMode ? 'Quitter la vue administrateur familial' : 'Voir comme un administrateur familial'}</button>` : ''} · <button class="btn danger small" onclick="logoutAdmin()">Déconnexion</button>`;
  }
  restoreAdminMembersPanel();
  await loadAdminInbox();
  if (!saved?.payload) save(); // Première migration automatique des données locales vers les tables Couz_.
}
async function toggleAdminMembers() {
  const content = document.getElementById('adminHouseholdsContent');
  const button = document.getElementById('adminMembersToggle');
  if (!content || !button) return;
  const collapsed = !content.hidden;
  content.hidden = collapsed;
  button.textContent = collapsed ? '＋ Afficher' : '− Masquer';
  button.setAttribute('aria-expanded', String(!collapsed));
  try { localStorage.setItem('couz-admin-members-collapsed', collapsed ? '1' : '0'); } catch (_) {}
}
function restoreAdminMembersPanel() {
  const collapsed = localStorage.getItem('couz-admin-members-collapsed') === '1';
  const content = document.getElementById('adminHouseholdsContent');
  const button = document.getElementById('adminMembersToggle');
  if (content && button) {
    content.hidden = collapsed;
    button.textContent = collapsed ? '＋ Afficher' : '− Masquer';
    button.setAttribute('aria-expanded', String(!collapsed));
  }
}

async function loadAdminInbox() {
  const host = document.getElementById('adminInboxList');
  if (!host || !currentAdminRole || !activeCousinadeId) return;
  try {
    const { data, error } = await supabaseClient.rpc('Couz_lister_messages_organisateur', { p_cousinade_id: activeCousinadeId });
    if (error) throw error;
    const rows = data || [];
    const count = document.getElementById('adminInboxCount'); if (count) count.textContent = String(rows.filter(x => !x.read_at).length);
    host.innerHTML = rows.length ? rows.map(m => `<article style="padding:10px 0;border-bottom:1px solid var(--line)"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>${esc(m.sender_name)}</b><small>${new Date(m.created_at).toLocaleString('fr-FR')}</small></div><div>${esc(m.sender_email)}</div><p style="white-space:pre-wrap;margin:8px 0">${esc(m.message)}</p><button class="btn ghost small" onclick="markOrganizerMessageRead('${m.id}')">${m.read_at ? 'Lu' : 'Marquer comme lu'}</button></article>`).join('') : 'Aucun message pour le moment.';
  } catch (e) { host.textContent = 'Messagerie indisponible : ' + (e.message || e); }
}
async function markOrganizerMessageRead(id) {
  const { error } = await supabaseClient.rpc('Couz_marquer_message_lu', { p_message_id: id });
  if (error) toast('Impossible de mettre à jour le message : ' + error.message);
  else loadAdminInbox();
}

function updateAdminDateFields() {
  const mode = document.getElementById('adminDateMode')?.value || 'poll';
  const fixedBox = document.getElementById('adminFixedDateBox');
  const pollBox = document.getElementById('adminPollDatesBox');
  if (fixedBox) fixedBox.style.display = mode === 'fixed' ? 'block' : 'none';
  if (pollBox) pollBox.style.display = mode === 'poll' ? 'block' : 'none';
}
function openAdminDateSettings() {
  if (!activeCousinadeId || !currentAdminRole) return;
  const settings = activeCousinadeSettings || {};
  const mode = document.getElementById('adminDateMode');
  const fixed = document.getElementById('adminFixedDate');
  const dates = document.getElementById('adminPollDates');
  const error = document.getElementById('adminDateSettingsError');
  if (mode) mode.value = settings.date_mode || 'poll';
  if (fixed) fixed.value = settings.fixed_date || '';
  if (dates) dates.value = (settings.date_options || []).join('\n');
  if (error) error.textContent = '';
  updateAdminDateFields();
  openAdminModal('adminDateSettingsModal');
}
async function submitAdminDateSettings(event) {
  event.preventDefault();
  const errorBox = document.getElementById('adminDateSettingsError');
  const submit = document.querySelector('#adminDateSettingsForm button[type="submit"]');
  const mode = document.getElementById('adminDateMode')?.value || 'poll';
  const fixedDate = document.getElementById('adminFixedDate')?.value || null;
  const dates = parseDateOptions(document.getElementById('adminPollDates')?.value || '');
  if (mode === 'fixed' && !fixedDate) { errorBox.textContent = 'Choisissez une date définitive.'; return; }
  if (mode === 'poll' && dates.length < 2) { errorBox.textContent = 'Ajoutez au moins deux dates valides au sondage.'; return; }
  if (submit) { submit.disabled = true; submit.textContent = 'Enregistrement…'; }
  errorBox.textContent = '';
  try {
    requireSupabase();
    const { error } = await supabaseClient.rpc('Couz_modifier_choix_date', {
      p_cousinade_id: activeCousinadeId,
      p_date_mode: mode,
      p_fixed_date: mode === 'fixed' ? fixedDate : null,
      p_date_options: mode === 'poll' ? dates : []
    });
    if (error) throw error;
    activeCousinadeSettings = {
      ...activeCousinadeSettings,
      date_mode: mode,
      fixed_date: mode === 'fixed' ? fixedDate : null,
      date_options: mode === 'poll' ? dates : []
    };
    applyCousinadeSettings(activeCousinadeSettings);
    if (mode === 'fixed') DB.event.date = fixedDate;
    else DB.poll.dates = dates.slice();
    save();
    renderAll();
    closeAdminModal('adminDateSettingsModal');
    toast(mode === 'fixed' ? 'Date définitive enregistrée.' : 'Sondage de dates enregistré.');
  } catch (e) {
    errorBox.textContent = 'Enregistrement impossible : ' + (e.message || e);
  } finally {
    if (submit) { submit.disabled = false; submit.textContent = 'Enregistrer les paramètres'; }
  }
}

async function logoutAdmin() {
  if (!await showConfirmModal('Déconnexion administrateur', 'Voulez-vous vraiment fermer votre session administrateur ?')) return;
  if (supabaseClient) await supabaseClient.auth.signOut();
  sessionStorage.removeItem('cousinade_admin');
  sessionStorage.removeItem('cousinade_admin_household_email');
  currentAdminRole = null; activeCousinadeId = null; adminPreviewMode = false;
  const bar = document.getElementById('adminSessionBar'); if (bar) bar.style.display = 'none';
  toast('Vous êtes déconnecté de votre compte administrateur.');
  go('accueil');
}
function toggleAdminPreview() {
  if (currentAdminRole !== 'global') return;
  adminPreviewMode = !adminPreviewMode;
  renderAdminCousinadeControls();
  const bar = document.getElementById('adminSessionBar');
  if (bar) {
    const firstName = bar.querySelector('b')?.textContent || 'administrateur';
    bar.innerHTML = `👋 Bienvenue, <b>${esc(firstName)}</b>${currentAdminRole === 'global' ? ` · <button class="btn ghost small" onclick="toggleAdminPreview()">${adminPreviewMode ? 'Quitter la vue administrateur familial' : 'Voir comme un administrateur familial'}</button>` : ''} · <button class="btn danger small" onclick="logoutAdmin()">Déconnexion</button>`;
  }
  toast(adminPreviewMode ? 'Aperçu : interface d’un administrateur familial.' : 'Vue administrateur global rétablie.');
}
function renderAdminCousinadeControls() {
  const host = document.getElementById('adminCousinadeControls'); if (!host) return;
  if (currentAdminRole === 'global' && !adminPreviewMode) {
    host.innerHTML = `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:12px 0">
      <label style="margin:0">Cousinade</label>
      <select id="adminCousinadeSelect" onchange="switchAdminCousinade(this.value)" style="max-width:320px">
        ${availableCousinades.map(c => `<option value="${esc(c.slug)}" ${c.slug===activeCousinadeSlug?'selected':''}>${esc(c.name)}</option>`).join('')}
      </select>
      <button class="btn ghost small" onclick="createCousinadeFromAdmin()">＋ Nouvelle cousinade</button>
      <button class="btn ghost small" onclick="openInvitationModal('member')">✉ Inviter un membre</button>
    </div>`;
  } else {
    const c = availableCousinades[0] || { name: activeCousinadeSlug };
    host.innerHTML = `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:12px 0">
      <p class="lead" style="font-size:13px;margin:0">Administration familiale : ${esc(c.name || activeCousinadeSlug)}</p>
      <button class="btn ghost small" type="button" onclick="openInvitationModal('member')">✉ Inviter un membre</button>
      <button class="btn ghost small" type="button" onclick="openAdminDateSettings()">📅 Modifier le choix de la date</button>
    </div>`;
  }
}
function householdRememberKey() { return 'cousinade_household_remember_' + COUSINADE_SLUG; }
function householdRememberTokenKey() { return 'cousinade_household_remembered_token_' + COUSINADE_SLUG; }
function householdTokenKey(f) { return 'cousinade_household_token_' + COUSINADE_SLUG + '_' + f.id; }
function getHouseholdToken(f) {
  return (f ? sessionStorage.getItem(householdTokenKey(f)) || localStorage.getItem(householdTokenKey(f)) : '')
    || (localStorage.getItem(householdRememberKey()) === '1' ? localStorage.getItem(householdRememberTokenKey()) : '') || '';
}
// Renouvelle le jeton foyer si une ancienne session locale a été remplacée côté Supabase.
async function refreshHouseholdAccessToken(f) {
  if (!f?.email) throw new Error('Adresse e-mail du foyer manquante : reconnectez-vous au foyer.');
  const code = f.access_code || localStorage.getItem('cousinade_foyer_code_' + COUSINADE_SLUG) || '';
  if (!code) throw new Error('Code du foyer indisponible : reconnectez-vous au foyer.');
  const { data, error } = await supabaseClient.rpc('Couz_connecter_foyer', {
    p_slug: COUSINADE_SLUG, p_email: f.email, p_access_code: code
  });
  if (error) throw error;
  if (!data?.access_token || !data?.foyer?.id) throw new Error('Supabase n’a pas pu renouveler la session du foyer.');
  if (f.supabase_id && String(f.supabase_id) !== String(data.foyer.id)) throw new Error('Le foyer connecté ne correspond plus à cette session. Reconnectez-vous.');
  storeHouseholdToken(f, data.access_token, localStorage.getItem(householdRememberKey()) === '1');
  f.supabase_id = data.foyer.id;
  return data.access_token;
}
function storeHouseholdToken(f, token, remember) {
  const key = householdTokenKey(f);
  if (remember) {
    localStorage.setItem(householdRememberKey(), '1');
    localStorage.setItem(householdRememberTokenKey(), token);
    localStorage.setItem(key, token);
    sessionStorage.removeItem(key);
  } else {
    localStorage.removeItem(householdRememberKey());
    localStorage.removeItem(householdRememberTokenKey());
    localStorage.removeItem(key);
    sessionStorage.setItem(key, token);
  }
}
function clearHouseholdRememberedSession() {
  localStorage.removeItem(householdRememberKey());
  localStorage.removeItem(householdRememberTokenKey());
  localStorage.removeItem('cousinade_foyer_code_' + COUSINADE_SLUG);
  const prefix = 'cousinade_household_token_' + COUSINADE_SLUG + '_';
  for (let i = localStorage.length - 1; i >= 0; i--) { const key = localStorage.key(i); if (key?.startsWith(prefix)) localStorage.removeItem(key); }
  for (let i = sessionStorage.length - 1; i >= 0; i--) { const key = sessionStorage.key(i); if (key?.startsWith(prefix)) sessionStorage.removeItem(key); }
}

function cleanCousinadePayload() {
  const payload = JSON.parse(JSON.stringify(DB));
  (payload.families || []).forEach(f => { delete f.access_code; });
  return payload;
}
async function syncCousinadePayloadNow() {
  if (!supabaseReady || !activeCousinadeId) return false;
  const cleanPayload = cleanCousinadePayload();
  if (currentAdminRole) {
    const stamp = new Date().toISOString();
    const writes = [
      ['Couz_contenus', cleanPayload],
      ['Couz_menus', cleanPayload.menu || {}],
      ['Couz_votes', { poll: cleanPayload.poll || {}, votes: cleanPayload.votes || {} }],
      ['Couz_paiements', cleanPayload.payments || {}],
      ['Couz_photos', cleanPayload.photos || []],
      ['Couz_parametres', { event: cleanPayload.event || {}, options: cleanPayload.options || [] }]
    ];
    for (const [table, payload] of writes) {
      const { error } = await supabaseClient.from(table).upsert({
        cousinade_id: activeCousinadeId, payload, updated_at: stamp
      }, { onConflict: 'cousinade_id' });
      if (error) throw error;
    }
    return true;
  }
  const family = myFamily();
  const token = family && getHouseholdToken(family);
  if (!token) return false;
  let { error } = await supabaseClient.rpc('Couz_sauver_donnees_foyer', {
    p_slug: COUSINADE_SLUG, p_access_token: token, p_payload: cleanPayload
  });
  if (error && /Session foyer invalide/i.test(error.message || '')) {
    const renewedToken = await refreshHouseholdAccessToken(family);
    ({ error } = await supabaseClient.rpc('Couz_sauver_donnees_foyer', {
      p_slug: COUSINADE_SLUG, p_access_token: renewedToken, p_payload: cleanPayload
    }));
  }
  if (error) throw error;
  return true;
}
function save() {
  localStorage.setItem('cousinade_db', JSON.stringify(DB));
  clearTimeout(couzSyncTimer);
  couzSyncTimer = setTimeout(async () => {
    try {
      const synced = await syncCousinadePayloadNow();
      if (synced) couzSyncErrorShown = false;
    } catch (e) {
      console.warn('Synchronisation Couz_ différée :', e.message || e);
      if (!couzSyncErrorShown) { toast('Les données restent enregistrées sur cet appareil, mais la synchronisation en ligne a échoué. Vérifiez la connexion puis réessayez.'); couzSyncErrorShown = true; }
    }
  }, 650);
}

// Le serveur reste prioritaire pour les données déjà partagées. On réintègre
// uniquement les données locales absentes afin de ne pas perdre les albums,
// votes et choix créés sur cet appareil avant la première synchronisation.
function mergeLocalAndRemotePayload(localPayload, remotePayload) {
  const local = migrate(localPayload || null);
  const remoteRaw = remotePayload && typeof remotePayload === 'object' ? remotePayload : {};
  if (!Object.keys(remoteRaw).length) return local;
  const remote = migrate(remoteRaw);
  const merged = { ...local, ...remote };
  merged.event = { ...local.event, ...(remoteRaw.event || {}) };
  merged.menu = { ...local.menu, ...(remoteRaw.menu || {}) };
  merged.options = Array.isArray(remoteRaw.options) && remoteRaw.options.length ? remoteRaw.options : local.options;
  merged.payments = { ...(local.payments || {}), ...(remoteRaw.payments || {}) };
  merged.votes = { ...(local.votes || {}), ...(remoteRaw.votes || {}) };
  merged.placeVotes = { ...(local.placeVotes || {}), ...(remoteRaw.placeVotes || {}) };
  merged.poll = { ...local.poll, ...(remoteRaw.poll || {}) };
  const remotePollVotes = remoteRaw.poll?.votes || {};
  const localPollVotes = local.poll?.votes || {};
  merged.poll.votes = { ...localPollVotes, ...remotePollVotes };
  for (const date of Object.keys(localPollVotes)) {
    if (!Array.isArray(remotePollVotes[date]) || !remotePollVotes[date].length) merged.poll.votes[date] = localPollVotes[date];
  }
  const familyKey = f => `${String(f.prenom || '').toLocaleLowerCase()}|${String(f.nom || '').toLocaleLowerCase()}`;
  const families = new Map();
  (local.families || []).forEach(f => families.set(familyKey(f), { ...f, choix: { ...(f.choix || {}) } }));
  (Array.isArray(remoteRaw.families) ? remoteRaw.families : []).forEach(f => {
    const key = familyKey(f); const previous = families.get(key) || {};
    families.set(key, { ...previous, ...f, choix: { ...(previous.choix || {}), ...(f.choix || {}) } });
  });
  merged.families = [...families.values()];
  const albums = new Map();
  (local.photos || []).forEach(album => albums.set(String(album.id), album));
  (Array.isArray(remoteRaw.photos) ? remoteRaw.photos : []).forEach(album => albums.set(String(album.id), album));
  merged.photos = [...albums.values()].sort((a,b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
  return migrate(merged);
}

async function syncHouseholdToSupabase(f) {
  if (!supabaseReady) return;
  let accessToken = getHouseholdToken(f);
  if (!accessToken) accessToken = crypto.randomUUID() + crypto.randomUUID();
  const remember = document.getElementById('rememberHousehold')?.checked === true || localStorage.getItem(householdRememberKey()) === '1';
  storeHouseholdToken(f, accessToken, remember);
  const code = f.access_code || document.getElementById('foCode')?.value || '';
  if (!activeCousinadeId) {
    const { data: ev, error: evErr } = await supabaseClient.from('Couz_cousinades').select('id').eq('slug', COUSINADE_SLUG).single();
    if (evErr) throw evErr; activeCousinadeId = ev.id;
  }
  if (!code || code.length < 8) throw new Error('Choisissez un code de connexion d’au moins 8 caractères.');
  const { data, error } = await supabaseClient.rpc('Couz_upsert_foyer_v2', {
    p_slug: COUSINADE_SLUG, p_access_token: accessToken, p_first_name: f.prenom, p_last_name: f.nom,
    p_spouse: f.conjoint || '', p_email: f.email || '', p_children: f.enfants || [],
    p_photo_url: (typeof f.photo === 'string' && f.photo.startsWith('http')) ? f.photo : null,
    p_access_code: code
  });
  if (error) throw error;
  f.supabase_id = data; f.access_code = code; save();
}
function saveFoyer() {
  const prenom = foPrenom.value.trim(), nom = foNom.value.trim() || 'Grandclément';
  const code = document.getElementById('foCode').value || localStorage.getItem('cousinade_foyer_code_' + COUSINADE_SLUG);
  if (!prenom) return toast('Indiquez votre prénom 🙂');
  if (!code || code.length < 8) return toast('Choisissez un code de connexion d’au moins 8 caractères.');
  let f = myFamily();
  if (!f) { f = { id: uid(), prenom, nom, conjoint: '', enfants: [], email: '', choix: {} }; DB.families.push(f); }
  Object.assign(f, { prenom, nom, conjoint: foConjoint.value.trim(), email: foEmail.value.trim(),
    enfants: [...document.querySelectorAll('#foKids input')].map(i => i.value.trim()).filter(Boolean), access_code: code });
  localStorage.setItem('cousinade_foyer_code_' + COUSINADE_SLUG, code);
  sessionStorage.setItem('cousinade_prenom', prenom);
  save(); renderAll();
  syncHouseholdToSupabase(f).then(() => { sessionStorage.setItem('cousinade_family_id', String(f.supabase_id)); toast('✓ Foyer enregistré et synchronisé dans Supabase.'); })
    .catch(err => toast('Foyer enregistré localement ; synchronisation impossible : ' + (err.message || err)));
}
// Boîtes de dialogue cohérentes : aucun prompt/confirm natif du navigateur.
function showFormModal(title, fields) {
  return new Promise(resolve => {
    const modal = document.getElementById('appDialogModal');
    const form = document.getElementById('appDialogForm');
    document.getElementById('appDialogTitle').textContent = title;
    document.getElementById('appDialogFields').innerHTML = fields.map(field => {
      const id = 'appDialog_' + field.name;
      const common = `id="${id}" name="${field.name}" ${field.required ? 'required' : ''} ${field.autocomplete ? `autocomplete="${field.autocomplete}"` : ''}`;
      const value = String(field.value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
      if (field.type === 'checkbox') return `<label for="${id}" style="display:flex;align-items:center;gap:9px;margin:14px 0;font-size:13px"><input ${common} type="checkbox" ${field.checked ? 'checked' : ''} style="width:auto"/>${field.label}</label>`;
      return `<label for="${id}" class="admin-modal-help" style="display:block;margin:12px 0 5px">${field.label}</label>` +
        (field.type === 'textarea' ? `<textarea ${common} rows="4" style="width:100%">${value}</textarea>` :
          field.type === 'password'
            ? `<div class="password-field" style="position:relative;display:flex;align-items:center"><input ${common} type="password" value="${value}" style="width:100%;padding-right:46px"/><button class="password-toggle" type="button" aria-label="Afficher le mot de passe" style="position:absolute;right:8px;background:transparent;border:0;cursor:pointer;padding:8px"><i class="far fa-eye"></i></button></div>`
            : `<input ${common} type="${field.type || 'text'}" value="${value}" style="width:100%"/>`);
    }).join('');
    modal.style.display = 'flex';
    const finish = result => { modal.style.display = 'none'; form.onsubmit = null; document.getElementById('appDialogCancel').onclick = null; resolve(result); };
    form.onsubmit = event => { event.preventDefault(); const result = {}; fields.forEach(f => result[f.name] = f.type === 'checkbox' ? !!form.elements[f.name].checked : form.elements[f.name].value); finish(result); };
    document.getElementById('appDialogCancel').onclick = () => finish(null);
    setTimeout(() => form.querySelector('input,textarea')?.focus(), 30);
  });
}
function showConfirmModal(title, message) {
  return new Promise(resolve => {
    const modal = document.getElementById('appConfirmModal');
    document.getElementById('appConfirmTitle').textContent = title;
    document.getElementById('appConfirmMessage').textContent = message;
    modal.style.display = 'flex';
    const finish = value => { modal.style.display = 'none'; document.getElementById('appConfirmYes').onclick = null; document.getElementById('appConfirmNo').onclick = null; resolve(value); };
    document.getElementById('appConfirmYes').onclick = () => finish(true);
    document.getElementById('appConfirmNo').onclick = () => finish(false);
  });
}

function showHouseholdRegistration() {
  const login = document.getElementById('foyerLoginPanel');
  const registration = document.getElementById('foyerEditPanel');
  if (login) login.style.display = 'none';
  if (registration) registration.style.display = 'block';
  document.getElementById('foPrenom')?.focus();
}
function showHouseholdLogin() {
  const login = document.getElementById('foyerLoginPanel');
  const registration = document.getElementById('foyerEditPanel');
  if (registration) registration.style.display = 'none';
  if (login) login.style.display = 'block';
  document.getElementById('foyerLoginEmail')?.focus();
}

async function connectHousehold() {
  if (!supabaseReady) return toast('La connexion Supabase n’est pas configurée.');
  const emailEl = document.getElementById('foyerLoginEmail');
  const codeEl = document.getElementById('foyerLoginPassword');
  const emailError = document.getElementById('foyerLoginEmailError');
  const codeError = document.getElementById('foyerLoginPasswordError');
  if (emailError) emailError.textContent = '';
  if (codeError) codeError.textContent = '';
  const email = (emailEl?.value || '').trim();
  const code = codeEl?.value || '';
  let valid = true;
  if (!email) { if (emailError) emailError.textContent = 'Veuillez renseigner votre adresse e-mail.'; valid = false; }
  else if (!emailEl.checkValidity()) { if (emailError) emailError.textContent = 'Cette adresse e-mail ne semble pas valide.'; valid = false; }
  if (!code) { if (codeError) codeError.textContent = 'Veuillez renseigner votre code de connexion.'; valid = false; }
  if (!valid) { (emailError?.textContent ? emailEl : codeEl)?.focus(); return; }
  const remember = !!document.getElementById('foyerLoginRemember')?.checked;
  try {
    const { data, error } = await supabaseClient.rpc('Couz_connecter_foyer', {
      p_slug: COUSINADE_SLUG, p_email: email, p_access_code: code
    });
    if (error) throw error;
    const localPayloadBeforeLogin = JSON.parse(JSON.stringify(DB));
    const h = data.foyer; activeCousinadeId = data.cousinade_id;
    sessionStorage.setItem('cousinade_family_id', String(h.id));
    // Si ce foyer a reçu les droits admin, la fonction Edge synchronise son code
    // comme mot de passe Auth et lie son compte à Couz_admins_famille.
    try {
      const { data: householdAuth, error: householdAuthError } = await supabaseClient.functions.invoke('couz-household-auth', {
        body: { action: 'login', slug: COUSINADE_SLUG, email, access_code: code }
      });
      if (!householdAuthError && householdAuth?.is_admin) {
        const { error: signInError } = await supabaseClient.auth.signInWithPassword({ email: householdAuth.auth_email, password: code });
        if (signInError) throw signInError;
        currentAdminRole = 'family';
        activeCousinadeId = data.cousinade_id;
        activeCousinadeSlug = COUSINADE_SLUG;
        availableCousinades = [{ id: data.cousinade_id, slug: COUSINADE_SLUG, name: DB.event?.title || COUSINADE_SLUG }];
        sessionStorage.setItem('cousinade_admin', '1');
      }
    } catch (adminAuthError) {
      console.warn('Synchronisation Auth administrateur familial différée :', adminAuthError.message || adminAuthError);
    }
    DB = mergeLocalAndRemotePayload(localPayloadBeforeLogin, data.payload || {});
    let f = DB.families.find(x => x.supabase_id === h.id || (x.prenom === h.first_name && x.nom === h.last_name));
    if (!f) { f = { id: uid(), choix: {} }; DB.families.push(f); }
    Object.assign(f, { supabase_id: h.id, prenom: h.first_name, nom: h.last_name, conjoint: h.spouse || '',
      email: h.email || email, enfants: h.children || [], photo: h.photo_url || f.photo || '', access_code: code });
    localStorage.setItem('cousinade_household_id_' + COUSINADE_SLUG, h.id);
    if (!data.access_token) throw new Error('Supabase n’a pas renvoyé le jeton sécurisé du foyer. Vérifiez la fonction Couz_connecter_foyer dans Supabase.');
    storeHouseholdToken(f, data.access_token, remember);
    sessionStorage.setItem('cousinade_prenom', h.first_name || '');
    sessionStorage.setItem('cousinade_nom', h.last_name || '');
    const votedDates = Object.entries(DB.poll?.votes || {}).filter(([date, voters]) =>
      (voters || []).some(v =>
        (String(v.prenom || '').toLocaleLowerCase() === String(f.prenom || '').toLocaleLowerCase()
          && String(v.nom || '').toLocaleLowerCase() === String(f.nom || '').toLocaleLowerCase())
        || (!!f.email && String(v.email || '').toLocaleLowerCase() === String(f.email).toLocaleLowerCase())
      )
    ).map(([date]) => date);
    const hasSavedMenuChoices = Object.values(f.choix || {}).some(choice => choice && Object.keys(choice).length > 0);
    if (votedDates.length || hasSavedMenuChoices) {
      sessionStorage.setItem('cousinade_voted', '1');
      sessionStorage.setItem('cousinade_poll', JSON.stringify(votedDates));
    } else {
      sessionStorage.removeItem('cousinade_voted');
      sessionStorage.removeItem('cousinade_poll');
    }
    currentMember = f.prenom;
    save();
    try { await syncCousinadePayloadNow(); couzSyncErrorShown = false; }
    catch (syncError) { console.warn('Connexion réussie, synchronisation des données en attente :', syncError.message || syncError); }
    renderAll();
    const loginPanel = document.getElementById('foyerLoginPanel'); if (loginPanel) loginPanel.style.display = 'none';
    const registrationPanel = document.getElementById('foyerEditPanel'); if (registrationPanel) registrationPanel.style.display = 'none';
    renderRecap?.();
    toast(currentAdminRole === 'family' ? `Bienvenue ${h.first_name}, accès administrateur activé.` : `Ravi de vous revoir, foyer ${h.first_name} ${h.last_name} !`);
  } catch (e) {
    if (codeError) codeError.textContent = 'Connexion impossible : vérifiez votre adresse e-mail et votre code.';
    console.warn('Connexion foyer:', e);
  }
}



async function restoreRememberedHousehold() {
  if (!supabaseReady || !supabaseClient || localStorage.getItem(householdRememberKey()) !== '1') return;
  const token = localStorage.getItem(householdRememberTokenKey());
  if (!token) return;
  try {
    await initializeHouseholdSync();
    const { data, error } = await supabaseClient.rpc('Couz_reconnecter_foyer', { p_slug: COUSINADE_SLUG, p_access_token: token });
    if (error) throw error;
    const localPayloadBeforeRestore = JSON.parse(JSON.stringify(DB));
    DB = mergeLocalAndRemotePayload(localPayloadBeforeRestore, data?.payload || {});
    const h = data.foyer;
    let f = DB.families.find(x => x.supabase_id === h.id || (x.prenom === h.first_name && x.nom === h.last_name));
    if (!f) { f = { id: uid(), choix: {} }; DB.families.push(f); }
    Object.assign(f, { supabase_id:h.id, prenom:h.first_name, nom:h.last_name, conjoint:h.spouse || '', email:h.email || '', enfants:h.children || [], photo:h.photo_url || f.photo || '' });
    sessionStorage.setItem('cousinade_prenom',f.prenom);
    sessionStorage.setItem('cousinade_nom',f.nom);
    sessionStorage.setItem('cousinade_family_id',String(h.id));
    const votedDates = Object.entries(DB.poll?.votes || {}).filter(([date, voters]) => (voters || []).some(v => v.prenom === f.prenom && v.nom === f.nom)).map(([date]) => date);
    if (votedDates.length) { sessionStorage.setItem('cousinade_voted','1'); sessionStorage.setItem('cousinade_poll',JSON.stringify(votedDates)); }
    save();
    if (sessionStorage.getItem('cousinade_ok') === '1') { renderAll(); const loginPanel=document.getElementById('foyerLoginPanel'); if(loginPanel) loginPanel.style.display='none'; }
  } catch (error) {
    console.warn('Restauration du foyer mémorisé impossible :', error.message || error);
    localStorage.removeItem(householdRememberKey());
    localStorage.removeItem(householdRememberTokenKey());
  }
}
setTimeout(() => restoreRememberedHousehold(), 0);

const _renderFoyerOriginal = renderFoyer; renderFoyer = function(){
  _renderFoyerOriginal();
  const c=document.getElementById('foCode'); if(c) c.value=myFamily()?.access_code || localStorage.getItem('cousinade_foyer_code_'+COUSINADE_SLUG) || '';
  const remember=document.getElementById('rememberHousehold'); if(remember) remember.checked=localStorage.getItem(householdRememberKey())==='1';
  const loginRemember=document.getElementById('foyerLoginRemember'); if(loginRemember) loginRemember.checked=localStorage.getItem(householdRememberKey())==='1';
  const connectedFamily = !!myFamily();
  const loginPanel = document.getElementById('foyerLoginPanel');
  const registrationPanel = document.getElementById('foyerEditPanel');
  const welcomePanel = document.getElementById('foyerWelcomePanel');
  if (connectedFamily) {
    if (loginPanel) loginPanel.style.display = 'none';
    if (registrationPanel) registrationPanel.style.display = foyerEditing ? 'block' : 'none';
    if (welcomePanel) welcomePanel.style.display = foyerEditing ? 'none' : 'block';
  } else {
    if (welcomePanel) welcomePanel.style.display = 'none';
    if (loginPanel) loginPanel.style.display = 'none';
    if (registrationPanel) registrationPanel.style.display = 'block';
  }
};

async function initializeHouseholdSync() {
  if (!supabaseReady) { cousinadeSettingsReady = true; return; }
  if (cousinadeSettingsReady) return;
  if (cousinadeSettingsLoading) return cousinadeSettingsLoading;
  cousinadeSettingsLoading = (async () => {
    try {
      const { data, error } = await supabaseClient.from('Couz_cousinades')
        .select('id').eq('slug', COUSINADE_SLUG).single();
      if (error) throw error;
      if (data) activeCousinadeId = data.id;
      await loadCousinadeSettings(COUSINADE_SLUG);
    } catch (e) { console.warn('Initialisation Supabase foyer différée :', e.message || e); }
    cousinadeSettingsReady = true;
  })();
  return cousinadeSettingsLoading;
}
initializeHouseholdSync();


// Formulaires d’administration : interactions et génération automatique du slug.
(function initAdminManagementForms() {
  const name = document.getElementById('newCousinadeName');
  const slug = document.getElementById('newCousinadeSlug');
  const createForm = document.getElementById('createCousinadeForm');
  const assignForm = document.getElementById('assignFamilyAdminForm');
  const invitationForm = document.getElementById('invitationForm');
  const invitationKind = document.getElementById('invitationKind');
  const invitationEmail = document.getElementById('invitationEmail');
  const dateSettingsForm = document.getElementById('adminDateSettingsForm');
  const adminDateMode = document.getElementById('adminDateMode');
  if (dateSettingsForm) dateSettingsForm.addEventListener('submit', submitAdminDateSettings);
  if (adminDateMode) adminDateMode.addEventListener('change', updateAdminDateFields);
  updateAdminDateFields();
  if (name && slug) {
    name.addEventListener('input', () => {
      if (!slug.dataset.manual) slug.value = slugifyCousinade(name.value);
    });
    slug.addEventListener('input', () => { slug.dataset.manual = '1'; });
  }
  if (createForm) createForm.addEventListener('submit', submitCreateCousinade);
  const dateModeSelect = document.getElementById('newCousinadeDateMode');
  if (dateModeSelect) dateModeSelect.addEventListener('change', updateNewCousinadeDateFields);
  updateNewCousinadeDateFields();
  if (assignForm) assignForm.addEventListener('submit', submitAssignFamilyAdmin);
  if (invitationForm) invitationForm.addEventListener('submit', submitInvitation);
  if (invitationKind) invitationKind.addEventListener('change', updateInvitationMessage);
  if (invitationEmail) invitationEmail.addEventListener('input', updateInvitationMessage);
  ['createCousinadeModal', 'assignFamilyAdminModal', 'invitationModal'].forEach(id => {
    const modal = document.getElementById(id);
    if (modal) modal.addEventListener('click', event => {
      if (event.target === modal) closeAdminModal(id);
    });
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      closeAdminModal('createCousinadeModal');
      closeAdminModal('assignFamilyAdminModal');
      closeAdminModal('invitationModal');
    }
  });
})();


/* ═════════ AUTH GOOGLE / RETOUR SUPABASE ═════════ */
async function signInCousinadeWithGoogle(context = 'household') {
  try {
    if (context !== 'household') throw new Error('La connexion Google est réservée à la déclaration du foyer.');
    if (sessionStorage.getItem('cousinade_ok') !== '1') {
      throw new Error('Saisissez d’abord le mot de passe de la cousinade.');
    }
    requireSupabase();
    if (!window.CreamaxxAuth || typeof window.CreamaxxAuth.signInWithGoogle !== 'function') {
      throw new Error('Le module d’authentification partagé est indisponible.');
    }
    sessionStorage.setItem('cousinade_google_household_pending', '1');
    const { error } = await window.CreamaxxAuth.signInWithGoogle(supabaseClient, {
      redirectTo: window.CreamaxxAuth.getRedirectUrl()
    });
    if (error) throw error;
  } catch (error) {
    sessionStorage.removeItem('cousinade_google_household_pending');
    const info = document.getElementById('householdGoogleInfo');
    if (info) info.textContent = error?.message || 'Connexion Google impossible.';
    else toast(error?.message || 'Connexion Google impossible.');
  }
}

async function restoreCousinadeAuthSession() {
  if (!supabaseReady || !supabaseClient) return;
  try {
    const { data, error } = await supabaseClient.auth.getSession();
    if (error) throw error;
    if (data?.session && sessionStorage.getItem('cousinade_ok') === '1') {
      if (sessionStorage.getItem('cousinade_google_household_pending') === '1') {
        const user = data.session.user || {};
        const metadata = user.user_metadata || {};
        const fullName = metadata.full_name || metadata.name || metadata.display_name || '';
        const firstName = metadata.given_name || metadata.first_name || String(fullName).trim().split(/\\s+/)[0] || '';
        sessionStorage.setItem('cousinade_google_prefill', JSON.stringify({
          firstName,
          email: user.email || ''
        }));
        sessionStorage.removeItem('cousinade_google_household_pending');
      }
      openApp();
      // Afficher directement la déclaration du foyer après le retour Google.
      setTimeout(() => {
        if (document.getElementById('v-foyer')) go('foyer');
      }, 0);
    }
  } catch (error) {
    console.warn('Restauration de session Cousinades impossible :', error.message || error);
  }
}
restoreCousinadeAuthSession();


// Contrôles des champs obligatoires et privilèges administrateur.
function isCousinadeAdmin() {
  return !!currentAdminRole || sessionStorage.getItem('cousinade_admin') === '1';
}
function showRequiredBubble(inputId, message) {
  const input = document.getElementById(inputId);
  const bubble = document.getElementById(inputId + 'Error');
  if (bubble) { bubble.textContent = message; bubble.classList.add('show'); }
  if (input) { input.classList.add('invalid'); input.setAttribute('aria-invalid','true'); input.focus(); }
  return false;
}
function clearRequiredBubble(inputId) {
  const input = document.getElementById(inputId);
  const bubble = document.getElementById(inputId + 'Error');
  if (bubble) { bubble.textContent = ''; bubble.classList.remove('show'); }
  if (input) { input.classList.remove('invalid'); input.removeAttribute('aria-invalid'); }
}
['foPrenom','foEmail','foCode'].forEach(id => {
  document.addEventListener('input', ev => { if (ev.target && ev.target.id === id) clearRequiredBubble(id); });
});
async function saveFoyer() {
  const admin = isCousinadeAdmin();
  const prenom = foPrenom.value.trim();
  const nom = foNom.value.trim() || 'Grandclément';
  const email = foEmail.value.trim();
  const codeInput = document.getElementById('foCode');
  const code = codeInput.value || localStorage.getItem('cousinade_foyer_code_' + COUSINADE_SLUG) || '';
  if (!admin) {
    if (!prenom) return showRequiredBubble('foPrenom','Champ obligatoire : indiquez votre prénom pour continuer.');
    if (!email) return showRequiredBubble('foEmail','Champ obligatoire : indiquez votre adresse e-mail.');
    if (!foEmail.checkValidity()) return showRequiredBubble('foEmail','Adresse e-mail invalide. Vérifiez le format (ex. nom@domaine.fr).');
    if (!code || code.length < 8) return showRequiredBubble('foCode','Choisissez un code de connexion de 8 caractères minimum. Ce code servira aussi de mot de passe administrateur si nécessaire.');
  }
  ['foPrenom','foEmail','foCode'].forEach(clearRequiredBubble);
  const effectiveFirstName = prenom || '';
  let f = myFamily();
  const isNewRegistration = !f && !!effectiveFirstName;
  if (isNewRegistration) { f = { id:uid(), prenom:effectiveFirstName, nom, conjoint:'', enfants:[], email:'', choix:{} }; DB.families.push(f); }
  if (f) {
    Object.assign(f, {
      prenom:effectiveFirstName || f.prenom, nom, conjoint:foConjoint.value.trim(), email,
      enfants:[...document.querySelectorAll('#foKids input')].map(i=>i.value.trim()).filter(Boolean),
      ...(code ? {access_code:code} : {})
    });
    if (code) localStorage.setItem('cousinade_foyer_code_' + COUSINADE_SLUG,code);
    sessionStorage.setItem('cousinade_prenom',f.prenom);
    sessionStorage.setItem('cousinade_nom',f.nom);
    sessionStorage.setItem('cousinade_family_id',String(f.id));
  }
  const remember = document.getElementById('rememberHousehold')?.checked === true;
  if (remember) localStorage.setItem(householdRememberKey(),'1');
  else { localStorage.removeItem(householdRememberKey()); localStorage.removeItem(householdRememberTokenKey()); }
  foyerEditing = false;
  save(); renderAll();
  if (!admin) {
    try {
      await syncHouseholdToSupabase(f);
      if (isNewRegistration) notifyCousinadeAdmin('new_registration', { household: `${f.prenom} ${f.nom}`, email: f.email || '' });
      toast('✓ Foyer enregistré et synchronisé dans Supabase.');
    }
    catch(err) { console.error(err); toast('Foyer enregistré localement ; synchronisation impossible : ' + (err.message || err)); }
  } else toast('✓ Modifications enregistrées.');
  return true;
}
async function continueAfterSavingFoyer() {
  const saved = await saveFoyer();
  if (saved) go('sondage');
}
