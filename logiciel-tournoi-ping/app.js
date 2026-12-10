/* Application encapsulée : évite les collisions si app.js est chargé deux fois. */
(() => {
  if (window.__CREAMAXX_TOURNOI_APP_LOADED__) {
    console.warn('Créamaxx Tournoi : app.js est déjà initialisé ; seconde exécution ignorée.');
    return;
  }
  window.__CREAMAXX_TOURNOI_APP_LOADED__ = true;

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
// Chaque application renvoie l'utilisateur vers sa propre URL après OAuth ou confirmation e-mail.
const appAuthRedirectUrl = () => window.CreamaxxAuth.getRedirectUrl();
const supabase = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_PUBLISHABLE_KEY, {
  auth: { flowType: 'pkce', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true }
});
async function signInWithGoogle(intent) {
  demo = false;
  $('#demoBanner').hidden = true;
  sessionStorage.setItem('creamaxx_google_intent', intent);
  const { error } = await window.CreamaxxAuth.signInWithGoogle(supabase);
  if (error) {
    sessionStorage.removeItem('creamaxx_google_intent');
    fail(error);
  }
}
let data = { tournaments: [], me: null, admin: false, my_entries: [], my_matches: [], entries: [], all_matches: [] }, demo = false;
const currentUser = async () => (await supabase.auth.getUser()).data.user;
const fail = e => { throw new Error(e?.message || 'Une erreur est survenue.'); };
async function profileFor(id) { const {data,error}=await supabase.from('profiles').select('*').eq('id',id).maybeSingle(); if(error) fail(error); return data; }
async function bootstrapData() {
  const user=await currentUser();
  const [tRes,mRes,dirRes]=await Promise.all([
    supabase.from('tournaments').select('*').order('id',{ascending:false}),
    supabase.from('matches').select('*').order('id',{ascending:false}),
    supabase.from('player_directory').select('*')
  ]);
  if(tRes.error) fail(tRes.error); if(mRes.error) fail(mRes.error); if(dirRes.error) fail(dirRes.error);
  const directory=Object.fromEntries((dirRes.data||[]).map(x=>[x.id,x]));
  const tournaments=tRes.data||[], matches=mRes.data||[];
  const counts={};
  let myEntries=[],myMatches=[],entries=[],allMatches=[],adminProfiles=[],me=null,latest=null,latestMatches=[];
  if(user){
    me=await profileFor(user.id);
    if(!me) throw new Error('Profil utilisateur introuvable. Vérifiez le déclencheur SQL handle_new_auth_user.');
    const role=me.role||'player';
    const admin=['admin','super_admin'].includes(role);
    const entQ=supabase.from('entries').select('*').order('id',{ascending:false});
    const {data:mine,error:mineErr}=await supabase.from('entries').select('*, tournaments(name,date,status)').eq('player_id',user.id).order('id',{ascending:false});
    if(mineErr) fail(mineErr);
    myEntries=(mine||[]).map(e=>({...e,tournament_id:e.tournament_id,entry_status:e.status,tournament_name:e.tournaments?.name||''}));
    myMatches=matches.filter(m=>m.player_a===user.id||m.player_b===user.id).map(m=>mapMatch(m,directory,tournaments));
    const approved=myEntries.filter(e=>e.entry_status==='approved').sort((a,b)=>String(b.tournaments?.date||'').localeCompare(String(a.tournaments?.date||''))||b.tournament_id-a.tournament_id);
    if(approved.length){ latest=tournaments.find(t=>t.id===approved[0].tournament_id)||null; if(latest){latest.players_count=0; latestMatches=matches.filter(m=>m.tournament_id===latest.id).map(m=>mapMatch(m,directory,tournaments));} }
    if(admin){
      const visibleTournamentIds=tournaments.filter(t=>role==='super_admin'||t.created_by===user.id).map(t=>t.id);
      const {data:allEnt,error:entErr}=await supabase.from('entries').select('*').in('tournament_id',visibleTournamentIds.length?visibleTournamentIds:[-1]).order('id',{ascending:false}); if(entErr) fail(entErr);
      const {data:allProfiles,error:profErr}=await supabase.from('profiles').select('id,email,display_name,club,rank,avatar_url,role,created_at').in('role',['admin','super_admin']).order('created_at',{ascending:true}); if(profErr) fail(profErr); adminProfiles=allProfiles||[];
      const profMap=Object.fromEntries((allProfiles||[]).map(x=>[x.id,x]));
      entries=(allEnt||[]).map(e=>{const pl=profMap[e.player_id]||directory[e.player_id]||{};const t=tournaments.find(t=>t.id===e.tournament_id)||{};return {...e,entry_id:e.id,entry_status:e.status,name:pl.display_name||'Joueur',email:pl.email||'',club:pl.club||'',rank:pl.rank||500,avatar:pl.avatar_url||'',tournament_name:t.name||''};});
      const visibleMatches=matches.filter(m=>visibleTournamentIds.includes(m.tournament_id));
      allMatches=visibleMatches.map(m=>mapMatch(m,directory,tournaments));
    }
  }
  const {data:entryCounts,error:countErr}=await supabase.from('entries').select('tournament_id,status');
  if(!countErr) for(const e of entryCounts||[]) if(e.status==='approved') counts[e.tournament_id]=(counts[e.tournament_id]||0)+1;
  return {tournaments:tournaments.map(t=>({...t,players_count:counts[t.id]||0})),me:me?{...me,id:user.id,name:me.display_name||me.email}:null,adminProfiles,admin:!!(me&&['admin','super_admin'].includes(me.role)),role:me?.role||null,must_change_password:!!me?.must_change_password,my_entries:myEntries,my_matches:myMatches,entries,all_matches:allMatches,latest_tournament:latest?{...latest,players_count:counts[latest.id]||0}:null,latest_matches:latestMatches};
}
function mapMatch(m,directory,tournaments){return {...m,tournament_name:(tournaments.find(t=>t.id===m.tournament_id)||{}).name||'Tournoi',player_a_name:directory[m.player_a]?.display_name||'Joueur',player_b_name:directory[m.player_b]?.display_name||'Joueur',player_a_avatar:directory[m.player_a]?.avatar_url||'',player_b_avatar:directory[m.player_b]?.avatar_url||'',submitted_by_name:directory[m.submitted_by]?.display_name||''};}
async function api(action, opts={}) {
  const body=opts.body instanceof FormData?opts.body:(opts.body?JSON.parse(opts.body):{});
  let r,error;
  switch(action){
    case 'bootstrap': return await bootstrapData();
    case 'player_login': case 'admin_login': {
      const {data:auth,error:e}=await supabase.auth.signInWithPassword({email:String(body.email||'').trim().toLowerCase(),password:body.password}); if(e) fail(e);
      const prof=await profileFor(auth.user.id);
      if(action==='admin_login'&&!['admin','super_admin'].includes(prof?.role)){await supabase.auth.signOut();throw new Error('Ce compte ne possède pas de droits administrateur.');}
      if(action==='player_login'&&prof?.role!=='player'){await supabase.auth.signOut();throw new Error('Utilisez le formulaire Administration pour ce compte.');}
      return {ok:true};
    }
    case 'player_logout': case 'admin_logout': {const {error:e}=await supabase.auth.signOut();if(e)fail(e);return {ok:true};}
    case 'player_register': {
      const name=String(body.get('name')||'').trim(),email=String(body.get('email')||'').trim().toLowerCase(),password=String(body.get('password')||''),club=String(body.get('club')||'').trim(),rank=club?Math.max(500,Number(body.get('rank')||500)):500,tid=String(body.get('tournament_id')||'');
      const avatar=body.get('avatar'); if(name.length<2||password.length<8||!tid)throw new Error('Vérifiez votre nom, votre mot de passe et le tournoi choisi.');
      const {data:auth,error:e}=await supabase.auth.signUp({email,password,options:{emailRedirectTo:appAuthRedirectUrl(),data:{display_name:name,club,rank,tournament_id:tid}}});if(e)fail(e);
      if(avatar&&avatar.size){if(avatar.size>2*1024*1024)throw new Error('Image limitée à 2 Mo.');if(!['image/jpeg','image/png','image/webp'].includes(avatar.type))throw new Error('Avatar accepté : JPG, PNG ou WEBP.');
        if(auth.session){const path=`${auth.user.id}/${Date.now()}-${avatar.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`;const up=await supabase.storage.from('avatars').upload(path,avatar,{upsert:true,contentType:avatar.type});if(up.error)fail(up.error);const url=supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;const upd=await supabase.from('profiles').update({avatar_url:url}).eq('id',auth.user.id);if(upd.error)fail(upd.error);}
      }
      return {ok:true,message:auth.session?'Demande envoyée. Elle sera visible après validation par l’organisateur.':'Compte créé. Consultez votre e-mail pour confirmer votre adresse ; votre demande sera ensuite visible par l’organisateur. Vous pourrez ajouter votre avatar après connexion.'};
    }
    case 'player_join': {
      const user=await currentUser();if(!user)throw new Error('Connectez-vous avec votre compte joueur.');const {error:e}=await supabase.from('entries').insert({tournament_id:body.tournament_id,player_id:user.id,status:'pending'});if(e)fail(e);return {ok:true};
    }
    case 'admin_create_tournament': {const user=await currentUser();if(!user)throw new Error('Connexion requise.');const {error:e}=await supabase.from('tournaments').insert({name:String(body.name||'').trim(),date:body.date||null,group_size:Math.max(3,Math.min(6,Number(body.group_size||4))),status:'registration',created_by:user.id});if(e)fail(e);return {ok:true};}
    case 'admin_tournament_status': {const {error:e}=await supabase.from('tournaments').update({status:body.status}).eq('id',body.id);if(e)fail(e);return {ok:true};}
    case 'admin_entry': {const {error:e}=await supabase.from('entries').update({status:body.status}).eq('id',body.entry_id);if(e)fail(e);return {ok:true};}
    case 'admin_generate': {
      const tid=Number(body.id);const t=(await supabase.from('tournaments').select('*').eq('id',tid).single());if(t.error)fail(t.error);
      const existing=await supabase.from('matches').select('id').eq('tournament_id',tid).limit(1);if(existing.error)fail(existing.error);if(existing.data.length)throw new Error('Les poules sont déjà générées. La régénération est bloquée pour protéger les scores.');
      const {data:en,error:e}=await supabase.from('entries').select('player_id').eq('tournament_id',tid).eq('status','approved');if(e)fail(e);const ids=(en||[]).map(x=>x.player_id);if(ids.length<3)throw new Error('Il faut au moins trois inscriptions approuvées.');
      for(let i=ids.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]];}
      const groups=[];for(let i=0;i<ids.length;i+=t.data.group_size)groups.push(ids.slice(i,i+t.data.group_size));const rows=[];
      groups.forEach((g,gi)=>{let arr=[...g];if(arr.length%2)arr.push(null);const n=arr.length;for(let round=0;round<n-1;round++){for(let i=0;i<n/2;i++){if(arr[i]&&arr[n-1-i])rows.push({tournament_id:tid,group_name:'Poule '+String.fromCharCode(65+gi),player_a:arr[i],player_b:arr[n-1-i]});}arr=[arr[0],arr[n-1],...arr.slice(1,n-1)];}});
      const ins=await supabase.from('matches').insert(rows);if(ins.error)fail(ins.error);const st=await supabase.from('tournaments').update({status:'ongoing'}).eq('id',tid);if(st.error)fail(st.error);return {ok:true};
    }
    case 'admin_generate_final': {
      const tid=Number(body.id);
      const {data:poolMatches,error:poolErr}=await supabase.from('matches').select('*').eq('tournament_id',tid).ilike('group_name','Poule%');
      if(poolErr)fail(poolErr);
      if(!poolMatches?.length)throw new Error('Aucune rencontre de poule n’a été générée pour ce tournoi.');
      const notValidated=poolMatches.filter(m=>m.status!=='confirmed');
      if(notValidated.length)throw new Error(`${notValidated.length} rencontre(s) de poule restent à valider ou arbitrer. Le tableau final est bloqué.`);
      const {data:existing,error:existingErr}=await supabase.from('matches').select('id').eq('tournament_id',tid).not('group_name','ilike','Poule%').limit(1);
      if(existingErr)fail(existingErr);
      if(existing?.length)throw new Error('Le tableau final existe déjà. Aucune génération supplémentaire n’a été effectuée.');
      const {data:directory,error:dirErr}=await supabase.from('player_directory').select('id,display_name,rank');
      if(dirErr)fail(dirErr);
      const players=Object.fromEntries((directory||[]).map(p=>[p.id,p]));
      const groups=[...new Set(poolMatches.map(m=>m.group_name))].sort((a,b)=>a.localeCompare(b,'fr'));
      if(groups.length<2 || (groups.length & (groups.length-1))!==0) throw new Error(`Le nombre de poules doit être une puissance de 2 (2, 4 ou 8) pour former un tableau sans exemption. Nombre détecté : ${groups.length}.`);
      const standings=groups.map(group=>{
        const stats={};
        poolMatches.filter(m=>m.group_name===group).forEach(m=>{
          for(const id of [m.player_a,m.player_b]) if(!stats[id]) stats[id]={id,wins:0,setsFor:0,setsAgainst:0,rank:players[id]?.rank||500};
          const a=stats[m.player_a],b=stats[m.player_b];
          a.setsFor+=m.sets_a||0; a.setsAgainst+=m.sets_b||0;
          b.setsFor+=m.sets_b||0; b.setsAgainst+=m.sets_a||0;
          if(m.sets_a>m.sets_b)a.wins++; else if(m.sets_b>m.sets_a)b.wins++;
        });
        return Object.values(stats).sort((a,b)=>b.wins-a.wins||(b.setsFor-b.setsAgainst)-(a.setsFor-a.setsAgainst)||b.setsFor-a.setsFor||a.rank-b.rank);
      });
      if(standings.some(g=>g.length<2))throw new Error('Chaque poule doit contenir au moins deux joueurs classés.');
      const firstRound=[];
      for(let gi=0;gi<groups.length;gi+=2){
        const left=standings[gi],right=standings[gi+1];
        firstRound.push([left[0].id,right[1].id],[right[0].id,left[1].id]);
      }
      const roundLabel=firstRound.length>=8?'Huitième de finale':firstRound.length>=4?'Quart de finale':'Demi-finale';
      const rows=firstRound.map((pair,index)=>({tournament_id:tid,group_name:`${roundLabel} ${index+1}`,player_a:pair[0],player_b:pair[1]}));
      const {error:insertErr}=await supabase.from('matches').insert(rows);if(insertErr)fail(insertErr);
      return {ok:true,qualified:standings.flatMap(g=>g.slice(0,2).map(p=>p.id))};
    }
    case 'admin_advance_final': {
      const tid=Number(body.tournament_id); if(!tid) return {created:false};
      const {data:knockout,error:koErr}=await supabase.from('matches').select('*').eq('tournament_id',tid).not('group_name','ilike','Poule%').order('id');
      if(koErr)fail(koErr);
      if(!knockout?.length) return {created:false};
      const roundNames=['Huitième de finale','Quart de finale','Demi-finale','Finale'];
      const currentName=[...roundNames].reverse().find(name=>knockout.some(m=>(m.group_name||'').startsWith(name)));
      if(!currentName || currentName==='Finale') return {created:false};
      const current=knockout.filter(m=>(m.group_name||'').startsWith(currentName));
      if(current.length<2 || current.some(m=>m.status!=='confirmed')) return {created:false};
      const nextCount=Math.ceil(current.length/2);
      const nextName=nextCount>=8?'Huitième de finale':nextCount>=4?'Quart de finale':nextCount>=2?'Demi-finale':'Finale';
      if(knockout.some(m=>(m.group_name||'').startsWith(nextName))) return {created:false};
      const winners=current.map(m=>m.sets_a>m.sets_b?m.player_a:m.player_b);
      const rows=[];
      for(let i=0;i<winners.length;i+=2) rows.push({
        tournament_id:tid,
        group_name:`${nextName} ${rows.length+1}`,
        player_a:winners[i],
        player_b:winners[i+1]
      });
      if(!rows.length || rows.some(r=>!r.player_a||!r.player_b)) return {created:false};
      const {error:insertErr}=await supabase.from('matches').insert(rows);if(insertErr)fail(insertErr);
      return {created:true,round:nextName,count:rows.length};
    }
    case 'score_submit': {const {error:e}=await supabase.rpc('submit_match_score',{p_match_id:body.id,p_sets_a:body.sets_a,p_sets_b:body.sets_b});if(e)fail(e);return {ok:true};}
    case 'score_decision': {const {error:e}=await supabase.rpc('decide_match_score',{p_match_id:body.id,p_decision:body.decision,p_reason:body.reason||''});if(e)fail(e);return {ok:true};}
    case 'admin_score_submit': {const {error:e}=await supabase.rpc('admin_set_match_score',{p_match_id:body.id,p_sets_a:body.sets_a,p_sets_b:body.sets_b});if(e)fail(e);return {ok:true};}
    case 'admin_change_password': {const user=await currentUser();if(!user)throw new Error('Connexion requise.');if(body.old){const reauth=await supabase.auth.signInWithPassword({email:user.email,password:body.old});if(reauth.error)fail(new Error('Mot de passe actuel incorrect.'));}if(String(body.new||'').length<10)throw new Error('Le nouveau mot de passe doit contenir au moins 10 caractères.');const {error:e}=await supabase.auth.updateUser({password:body.new});if(e)fail(e);const done=await supabase.rpc('complete_password_setup');if(done.error)fail(done.error);return {ok:true};}
    case 'create_admin': {const {data:result,error:e}=await supabase.functions.invoke('create-admin',{body:{email:body.email,display_name:body.display_name,redirect_to:appAuthRedirectUrl()}});if(e)fail(e);if(result?.error)throw new Error(result.error);return result;}
    case 'manage_admin': {const {data:result,error:e}=await supabase.functions.invoke('create-admin',{body:{operation:body.operation,id:body.id,email:body.email,display_name:body.display_name,redirect_to:appAuthRedirectUrl()}});if(e)fail(e);if(result?.error)throw new Error(result.error);return result;}
    default: throw new Error('Action Supabase inconnue : '+action);
  }
}
const post=(action,obj={})=>api(action,{method:'POST',body:JSON.stringify(obj)});
function toast(s) { const t = $('#toast'); t.textContent = s; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2800) }
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])) }

let showcaseStep = 'groups', showcaseDemoMatches = [];
const sampleGroups = [
    {
        name: 'Poule A', players: ['Camille Martin', 'Alex Bernard', 'Léa Dubois', 'Hugo Petit'], matches: [
            { id: 'd1', a: 'Camille Martin', b: 'Alex Bernard', score: '3 – 1', status: 'review', detail: 'Score transmis par Alex · en attente de Camille' },
            { id: 'd2', a: 'Camille Martin', b: 'Léa Dubois', score: '—', status: 'todo' },
            { id: 'd3', a: 'Camille Martin', b: 'Hugo Petit', score: '3 – 2', status: 'confirmed' },
            { id: 'd4', a: 'Alex Bernard', b: 'Léa Dubois', score: '3 – 0', status: 'confirmed' },
            { id: 'd5', a: 'Alex Bernard', b: 'Hugo Petit', score: '3 – 2', status: 'review', detail: 'Score transmis par Alex · en attente de Hugo' },
            { id: 'd6', a: 'Léa Dubois', b: 'Hugo Petit', score: '2 – 3', status: 'disputed', detail: 'Écart signalé · arbitrage organisateur requis' }
        ]
    },
    {
        name: 'Poule B', players: ['Nina Leroy', 'Thomas Moreau', 'Inès Robert', 'Maxime Garcia'], matches: [
            { id: 'd7', a: 'Nina Leroy', b: 'Thomas Moreau', score: '3 – 0', status: 'confirmed' },
            { id: 'd8', a: 'Nina Leroy', b: 'Inès Robert', score: '3 – 0', status: 'confirmed' },
            { id: 'd9', a: 'Nina Leroy', b: 'Maxime Garcia', score: '3 – 2', status: 'confirmed' },
            { id: 'd10', a: 'Thomas Moreau', b: 'Inès Robert', score: '2 – 3', status: 'confirmed' },
            { id: 'd11', a: 'Thomas Moreau', b: 'Maxime Garcia', score: '1 – 3', status: 'confirmed' },
            { id: 'd12', a: 'Inès Robert', b: 'Maxime Garcia', score: '3 – 2', status: 'confirmed' }
        ]
    }
];
const demoFinalMatches = [
    { id: 'df1', round: 'DEMI-FINALE 1', a: 'Qualifié Poule A', b: 'Deuxième Poule B', score: '3 – 1', status: 'review', detail: 'Score transmis · en attente de confirmation' },
    { id: 'df2', round: 'DEMI-FINALE 2', a: 'Qualifié Poule B', b: 'Deuxième Poule A', score: '2 – 3', status: 'disputed', detail: 'Contestation signalée · arbitrage organisateur requis' }
];
const demoChampionshipFinal = {
    id: 'df-final',
    round: 'FINALE',
    a: 'Vainqueur demi-finale 1',
    b: 'Vainqueur demi-finale 2',
    score: '3 – 1',
    status: 'review',
    detail: 'Score transmis · validation finale requise'
};
const demoFinals = [
    { round: 'DEMI-FINALES', matches: [['Alex Bernard', 'Nina Leroy', '3 – 2'], ['Camille Martin', 'Maxime Garcia', '1 – 3']] },
    { round: 'FINALE', matches: [['Alex Bernard', 'Maxime Garcia', '3 – 1']] }
];
function showTab(step) {
    showcaseStep = step;
    document.querySelectorAll('[data-showcase]').forEach(b => {
        const selected = b.dataset.showcase === step;
        b.classList.toggle('active', selected);
        b.setAttribute('aria-selected', selected ? 'true' : 'false');
    });
    // Un seul panneau est visible à la fois : chaque onglet possède son propre contenu.
    document.querySelectorAll('.showcase-panel').forEach(p => {
        const selected = p.id === 'showcase-' + step;
        p.classList.toggle('active', selected);
        p.hidden = !selected;
        p.setAttribute('aria-hidden', selected ? 'false' : 'true');
    });
}
document.querySelectorAll('[data-showcase]').forEach(b => b.addEventListener('click', () => { showTab(b.dataset.showcase); renderShowcase(); }));
function statusLabel(s) { return ({ todo: 'À jouer', review: 'À valider', confirmed: 'Validé', disputed: 'Contesté' })[s] || s }
function demoMatchCard(m) {
    const status = m.status || 'todo';
    const firstValidationDone = sampleGroups.flatMap(g => g.matches).find(x => x.id === 'd1')?.status === 'confirmed';
    const initialArbitrationDone = sampleGroups.flatMap(g => g.matches).find(x => x.id === 'd6')?.status === 'confirmed';
    const remainingMatchesUnlocked = firstValidationDone && initialArbitrationDone;
    let controls = '';
    if (status === 'todo' && !remainingMatchesUnlocked) controls = `<p class="note">Étape suivante : confirmez d’abord la première rencontre, puis terminez l’arbitrage initial pour débloquer la saisie des autres matchs.</p><span class="tag pending">En attente des deux premières étapes</span>`;
    else if (status === 'todo') controls = `<form class="score-form demo-score-form" data-demo-score="${m.id}"><label>Score ${esc(m.a)}<input name="a" type="number" min="0" max="3" required></label><label>Score ${esc(m.b)}<input name="b" type="number" min="0" max="3" required></label><button class="btn primary">Transmettre le résultat</button></form><p class="note">Saisissez les manches gagnées par chaque joueur (format au meilleur des cinq manches).</p>`;
    if (status === 'review') controls = `<p class="note">Score proposé : <b>${esc(m.score)}</b> · ${esc(m.detail || 'En attente de validation de l’adversaire direct')}.</p><div class="actions"><button class="btn primary" data-demo-decision="confirm" data-id="${m.id}">✓ Confirmer</button><button class="btn secondary" data-demo-decision="contest" data-id="${m.id}">Contester</button></div>`;
    if (status === 'disputed' && !firstValidationDone) controls = `<p class="note">${esc(m.detail || 'Le résultat est contesté. L’organisateur doit arbitrer.')}</p><span class="tag pending">Arbitrage à venir</span><p class="note">Confirmez d’abord la rencontre précédente pour ouvrir l’arbitrage.</p>`;
    else if (status === 'disputed') controls = `<p class="note">${esc(m.detail || 'Le résultat est contesté. L’organisateur doit arbitrer.')}</p><span class="tag pending">Arbitrage requis</span><div class="actions demo-arbitration"><button class="btn primary" data-demo-arbitrate="confirm" data-id="${m.id}">Arbitrer : valider ce score</button><button class="btn secondary" data-demo-arbitrate="correct" data-id="${m.id}">Corriger le score</button></div>`;
    if (status === 'confirmed') controls = `<p class="note">Résultat officiel : <b>${esc(m.score)}</b>. Ce match est pris en compte dans le classement.</p>`;
    return `<article class="match-card"><div class="match-head"><small>RENCONTRE · ${esc(m.group_name || 'Phase de poules')}</small><span class="match-status ${status}">${statusLabel(status)}</span></div><div class="match-versus"><div class="player-name">${esc(m.a || m.player_a_name)}</div><div class="vs">VS</div><div class="player-name right">${esc(m.b || m.player_b_name)}</div></div>${controls}</article>`;
}
function getDemoQualifiedPlayers(groupName) {
    const stats = new Map();
    const matches = sampleGroups.find(g => g.name === groupName)?.matches || [];
    matches.filter(m => m.status === 'confirmed' && m.score && m.score !== '—').forEach(m => {
        const [sa, sb] = m.score.split('–').map(v => Number(v.trim()));
        if (!Number.isFinite(sa) || !Number.isFinite(sb)) return;
        [[m.a, sa, sb], [m.b, sb, sa]].forEach(([name, won, lost]) => {
            if (!stats.has(name)) stats.set(name, { name, wins: 0, diff: 0 });
            const row = stats.get(name);
            if (won > lost) row.wins++;
            row.diff += won - lost;
        });
    });
    return [...stats.values()].sort((a,b) => b.wins-a.wins || b.diff-a.diff).map(x => x.name);
}
function renderShowcase() {
    const real = !!(data.me && data.latest_tournament);
    const isDemo = !real;
    let semifinalsReady = false;
    const title = real ? data.latest_tournament.name : 'Open de démonstration — Tennis de table';
    const date = real ? (data.latest_tournament.date || 'Date à définir') : '20 décembre 2026';
    $('#showcaseEyebrow').textContent = real ? 'VOTRE DERNIER TOURNOI' : 'APERÇU DU LOGICIEL';
    $('#showcaseTitle').textContent = real ? title : 'Découvrez un tournoi en conditions réelles';
    $('#showcaseSubtitle').textContent = real ? `Votre dernière compétition validée · ${date} · ${data.latest_tournament.players_count || '—'} joueurs` : 'Explorez les six étapes du tournoi : des poules jusqu’à la validation de la finale et au classement.';
    $('#showcaseStatus').textContent = real ? 'Tournoi joueur' : 'Démonstration interactive';
    $('#showcaseHelp').innerHTML = real ? '<b>Vos résultats, simplement.</b><span>Dans vos rencontres, transmettez le score des deux joueurs après le match. Votre adversaire direct pourra le confirmer ou le contester. Un résultat contesté est transmis à l’organisateur et reste exclu du classement officiel tant qu’il n’est pas arbitré.</span>' : '<b>Comment remplir ou valider un résultat ?</b><span>Le joueur qui saisit le résultat renseigne les manches gagnées par chacun, puis transmet le score. L’adversaire direct voit alors les boutons « Confirmer » et « Contester ». En cas de contestation, un motif est demandé et l’organisateur intervient. Les scores confirmés alimentent le classement.</span>';
    const matches = real ? (data.latest_matches || []) : sampleGroups.flatMap(g => g.matches.map(m => ({ ...m, group_name: g.name })));
    const groups = real ? [...new Set(matches.map(m => m.group_name))].map(name => ({ name, matches: matches.filter(m => m.group_name === name) })) : sampleGroups;
    const allDemoResultsSettled = !real && sampleGroups.flatMap(g => g.matches).length > 0 && sampleGroups.flatMap(g => g.matches).every(m => m.status === 'confirmed');
    $('#showcaseFootnote').textContent = real ? 'Affichage de votre tournoi et des rencontres disponibles.' : (allDemoResultsSettled ? 'Toutes les rencontres sont validées ou arbitrées. Les tableaux de poules présentent les scores officiels.' : 'Démonstration fictive : validation, arbitrage, saisie des matchs restants puis confirmation des résultats.');
    $('#showcaseReload').hidden = real;
    if (!real) $('#showcaseReload').textContent = allDemoResultsSettled ? 'Recommencer la démonstration ↻' : 'Réinitialiser la démo ↻';

    $('#showcase-setup').innerHTML = `<div class="showcase-grid"><article class="admin-box"><div class="eyebrow">01 / PRÉPARATION</div><h3>${esc(title)}</h3><p class="muted">${real ? esc(date) : '20 décembre 2026'} · ${real ? 'Tournoi publié' : 'Format : poules de 4 puis tableau final'}</p><ul class="showcase-list"><li>Inscriptions des joueurs et validation par l’organisateur</li><li>Constitution des poules et génération des rencontres</li><li>Saisie des scores par les joueurs</li><li>Confirmation par l’adversaire direct ou contestation</li></ul></article><article class="admin-box"><div class="eyebrow">INSCRIPTIONS</div><h3>${real ? 'Votre participation' : 'Exemple de liste joueurs'}</h3><p>${real ? 'Vous êtes inscrit à cette compétition.' : '8 joueurs répartis dans 2 poules.'}</p><div class="player-chips">${(real ? [data.me.name] : sampleGroups.flatMap(g => g.players)).map(n => `<span>${esc(n)}</span>`).join('')}</div><p class="note">${real ? 'Les inscriptions et validations sont gérées par l’organisateur.' : 'Un compte joueur permet de retrouver ses matchs et ses demandes de validation.'}</p></article></div>`;
    const showcaseHelp = $('#showcaseHelp');
    if (showcaseHelp) {
        if (real) {
            showcaseHelp.hidden = false;
            showcaseHelp.innerHTML = '<b>Vos résultats, simplement.</b><span>Les scores sont confirmés par les adversaires puis arbitrés par l’organisateur si nécessaire.</span>';
        } else if (showcaseStep === 'validation' && allDemoResultsSettled) {
            showcaseHelp.hidden = false;
            showcaseHelp.innerHTML = '<b>Validations effectuées</b><span>Tous les scores des poules sont confirmés ou arbitrés. Vous pouvez maintenant consulter les poules.</span><button class="btn primary" type="button" data-help-go="groups">Afficher les poules</button>';
        } else if (showcaseStep === 'groups' && allDemoResultsSettled) {
            showcaseHelp.hidden = false;
            showcaseHelp.innerHTML = '<b>Poules faites</b><span>Les tableaux de poules sont prêts à partir des scores validés. Passez à la validation des rencontres du tableau final.</span><button class="btn primary" type="button" data-help-go="final-validation">Voir le tableau final</button>';
        } else if (showcaseStep === 'finals' && demoFinalMatches.every(m => m.status === 'confirmed') && demoChampionshipFinal.status !== 'confirmed') {
            showcaseHelp.hidden = false;
            showcaseHelp.innerHTML = '<b>Dernière rencontre : la finale</b><span>Vérifiez le score proposé. Confirmez-le s’il est exact, ou contestez-le pour demander un arbitrage à l’organisateur. Une fois le résultat confirmé, le bouton d’accès au classement final apparaîtra dans le tableau.</span>';
        } else if (showcaseStep === 'finals' && demoChampionshipFinal.status === 'confirmed') {
            showcaseHelp.hidden = false;
            showcaseHelp.innerHTML = '<b>Finale confirmée</b><span>Le score de la dernière rencontre est validé. Vous pouvez maintenant ouvrir le classement final depuis le tableau final.</span>'; 
        } else if (showcaseStep === 'final-validation' && demoFinalMatches.every(m => m.status === 'confirmed')) {
            showcaseHelp.hidden = false;
            showcaseHelp.innerHTML = '<b>Demi-finales validées</b><span>Les deux demi-finales sont confirmées. Ouvrez le tableau final pour vérifier les finalistes et valider le score de la grande finale.</span><button class="btn primary" type="button" data-help-go="finals">Afficher le tableau final</button>';
        } else {
            showcaseHelp.hidden = false;
            showcaseHelp.innerHTML = '<b>Parcours de validation des résultats</b><span>Confirmez les scores en attente, arbitrez les contestations, puis saisissez et faites valider les rencontres restantes. Une fois toutes les poules validées, vous pourrez consulter les poules puis passer à la validation du tableau final.</span>';
        }
        showcaseHelp.querySelectorAll('[data-help-go]').forEach(button => button.addEventListener('click', () => { showTab(button.dataset.helpGo); renderShowcase(); }));
    }
    // Étape 02 : traitement et validation des scores.
    $('#showcase-validation').innerHTML = groups.length ? groups.map(g => {
        const confirmedCount = g.matches.filter(m => m.status === 'confirmed').length;
        const heading = `<div class="panel-head"><div><div class="eyebrow">VALIDATION DES RÉSULTATS</div><h3>${esc(g.name)}</h3><p>${g.matches.length} rencontre(s) · ${confirmedCount} validée(s)</p></div><span class="status ${confirmedCount === g.matches.length ? 'good' : 'pending'}">${confirmedCount}/${g.matches.length}</span></div>`;
        return `<section class="showcase-group">${heading}<div class="matches-list">${g.matches.map(m => real ? matchCard(m, 'player') : demoMatchCard(m)).join('')}</div></section>`;
    }).join('') : '<div class="empty">Aucune rencontre à valider pour le moment.</div>';

    // Étape 03 : panneaux de poules au format feuille de tournoi (classement + rencontres).
    $('#showcase-groups').innerHTML = groups.length ? groups.map(g => {
        const confirmed = g.matches.filter(m => m.status === 'confirmed');
        const playerNames = [...new Set([...(g.players || []), ...g.matches.flatMap(m => [m.a || m.player_a_name, m.b || m.player_b_name])].filter(Boolean))];
        const stats = new Map(playerNames.map(name => [name, { name, played: 0, wins: 0, points: 0 }]));
        confirmed.forEach(m => {
            const a = m.a || m.player_a_name, b = m.b || m.player_b_name;
            const score = m.score && m.score !== '—' ? m.score.split('–').map(x => Number(x.trim())) : [Number(m.sets_a), Number(m.sets_b)];
            if (!a || !b || score.length !== 2 || score.some(n => !Number.isFinite(n))) return;
            const sa = stats.get(a), sb = stats.get(b);
            if (!sa || !sb) return;
            sa.played++; sb.played++;
            if (score[0] > score[1]) { sa.wins++; sa.points += 2; sb.points += 1; }
            else if (score[1] > score[0]) { sb.wins++; sb.points += 2; sa.points += 1; }
        });
        const ranked = [...stats.values()].sort((a,b) => b.points-a.points || b.wins-a.wins || a.name.localeCompare(b.name));
        const rankingRows = ranked.map((p,i) => `<tr><td>${i+1}</td><td>${esc(p.name)}</td><td>${p.played}</td><td>${p.wins}</td><td><b>${p.points}</b></td></tr>`).join('');
        const matchRows = g.matches.map((m,i) => {
            const a = m.a || m.player_a_name || 'Joueur 1', b = m.b || m.player_b_name || 'Joueur 2';
            const score = m.score && m.score !== '—' ? m.score : (m.sets_a != null && m.sets_b != null ? `${m.sets_a} – ${m.sets_b}` : '—');
            const state = m.status || 'todo';
            return `<div class="pool-fixture-row"><span class="pool-fixture-number">${i+1}</span><span class="pool-fixture-player">${esc(a)}</span><b class="pool-fixture-score">${esc(score)}</b><span class="pool-fixture-player">${esc(b)}</span><span class="match-status ${esc(state)}">${esc(statusLabel(state))}</span></div>`;
        }).join('');
        return `<section class="pool-panel"><header class="pool-panel-head"><h3>${esc(g.name)}</h3><span>${playerNames.length} joueurs <i>·</i> ${confirmed.length}/${g.matches.length} matchs validés</span></header><div class="pool-panel-body"><div class="pool-ranking"><div class="pool-section-label">CLASSEMENT DE LA POULE</div><div class="table-wrap"><table class="standings-table pool-ranking-table"><thead><tr><th>Joueur</th><th>MJ</th><th>V</th><th>PTS</th></tr></thead><tbody>${rankingRows}</tbody></table></div></div><div class="pool-fixtures"><div class="pool-section-label">RENCONTRES ET SCORES</div>${matchRows}</div></div></section>`;
    }).join('') : '<div class="empty">Les tableaux de poules apparaîtront lorsque les rencontres seront générées par l’organisateur.</div>';
    const rankedA = getDemoQualifiedPlayers('Poule A');
    const rankedB = getDemoQualifiedPlayers('Poule B');
    demoFinalMatches[0].a = rankedA[0] || '1er Poule A';
    demoFinalMatches[0].b = rankedB[1] || '2e Poule B';
    demoFinalMatches[1].a = rankedB[0] || '1er Poule B';
    demoFinalMatches[1].b = rankedA[1] || '2e Poule A';
    // Étape 04 : validation des rencontres du tableau final avant publication du tableau.

    const knockoutMatches = real ? matches.filter(m => !/^Poule/i.test(m.group_name || '')) : [];
    const roundOrder = ['Huitième de finale', 'Quart de finale', 'Demi-finale', 'Finale'];
    const roundRank = name => {
        const label = roundOrder.find((round) => String(name || '').startsWith(round));
        return label ? roundOrder.indexOf(label) : 99;
    };
    const sortedKnockout = [...knockoutMatches].sort((a,b) => roundRank(a.group_name)-roundRank(b.group_name) || String(a.group_name).localeCompare(String(b.group_name),'fr',{numeric:true}) || Number(a.id)-Number(b.id));
    if (real) {
        $('#showcase-final-validation').innerHTML = sortedKnockout.length
          ? `<div class="knockout-validation"><div class="panel-head"><div><div class="eyebrow">PHASE À ÉLIMINATION DIRECTE</div><h3>Validation des scores du tableau final</h3><p>Les rencontres sont présentées dans l’ordre : quarts de finale, demi-finales, puis finale. Saisissez les scores manquants, confirmez les résultats proposés ou contestez-les.</p></div></div>${roundOrder.map(round => {
              const roundMatches=sortedKnockout.filter(m=>String(m.group_name||'').startsWith(round));
              const roundTitle=round==='Quart de finale'?'Quarts de finale':round==='Demi-finale'?'Demi-finales':round==='Finale'?'Finale':'Huitièmes de finale';
              return roundMatches.length ? `<section class="knockout-validation-round"><h4>${roundTitle} <span>${roundMatches.filter(m=>m.status==='confirmed').length}/${roundMatches.length} validée(s)</span></h4><div class="matches-list">${roundMatches.map(m=>matchCard(m,data.admin?'admin':'player')).join('')}</div></section>` : '';
            }).join('')}${sortedKnockout.some(m=>roundRank(m.group_name)===99) ? `<section class="knockout-validation-round"><h4>Autres rencontres</h4><div class="matches-list">${sortedKnockout.filter(m=>roundRank(m.group_name)===99).map(m=>matchCard(m,data.admin?'admin':'player')).join('')}</div></section>` : ''}</div>`
          : '<div class="empty"><b>Validation du tableau final</b><br>Les quarts de finale, demi-finales et la finale apparaîtront ici dès que l’organisateur aura généré les rencontres correspondantes.</div>';
    } else {
        const finalValidationReady = allDemoResultsSettled;
        $('#showcase-final-validation').innerHTML = !finalValidationReady
          ? '<div class="empty">Terminez et validez toutes les rencontres des poules pour débloquer cette étape.</div>'
          : `<div class="showcase-group"><div class="panel-head"><div><div class="eyebrow">CONTRÔLE AVANT PUBLICATION</div><h3>Validation du tableau final</h3><p>Confirmez les scores des deux demi-finales ou faites arbitrer toute contestation. La finale sera ensuite accessible à l’étape 05.</p></div></div><div class="matches-list">${demoFinalMatches.map(m => `<article class="match-card"><div class="match-head"><small>${esc(m.round)}</small><span class="match-status ${m.status}">${statusLabel(m.status)}</span></div><div class="match-versus"><div class="player-name">${esc(m.a)}</div><div class="vs">VS</div><div class="player-name">${esc(m.b)}</div></div><p class="note">Score proposé : <b>${esc(m.score)}</b> · ${esc(m.detail)}</p>${m.status === 'review' ? `<div class="actions"><button class="btn primary" data-final-decision="confirm" data-id="${m.id}">✓ Confirmer</button><button class="btn secondary" data-final-decision="contest" data-id="${m.id}">Contester</button></div>` : m.status === 'disputed' ? `<div class="actions"><button class="btn primary" data-final-arbitrate="confirm" data-id="${m.id}">Arbitrer : valider</button><button class="btn secondary" data-final-arbitrate="correct" data-id="${m.id}">Corriger le score</button></div>` : '<span class="tag good">Résultat officiel</span>'}</article>`).join('')}</div></div>`;
    }
    document.querySelectorAll('[data-final-decision]').forEach(button => button.onclick = () => {
        const match = demoFinalMatches.find(m => m.id === button.dataset.id);
        if (!match) return;
        if (button.dataset.finalDecision === 'contest') { match.status = 'disputed'; match.detail = 'Contestation signalée · arbitrage requis'; }
        else { match.status = 'confirmed'; match.detail = 'Score confirmé par les joueurs'; }
        showTab('final-validation'); renderShowcase();
        toast(match.status === 'confirmed' ? 'Score du tableau final validé.' : 'Contestation enregistrée.');
    });
    document.querySelectorAll('[data-final-arbitrate]').forEach(button => button.onclick = () => {
        const match = demoFinalMatches.find(m => m.id === button.dataset.id);
        if (!match || match.status !== 'disputed') return;
        if (button.dataset.finalArbitrate === 'correct') {
            const raw = prompt('Score arbitré (ex. 3-1 ou 2-3) :', match.score.replace(/\s/g, '').replace('–','-'));
            if (!raw) return;
            const parts = raw.split('-').map(Number);
            if (parts.length !== 2 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 3) || Math.max(...parts) !== 3 || Math.min(...parts) > 2) { toast('Score invalide. Exemple : 3-1.'); return; }
            match.score = `${parts[0]} – ${parts[1]}`;
        }
        match.status = 'confirmed'; match.detail = 'Score arbitré et validé par l’organisateur';
        showTab('final-validation'); renderShowcase(); toast('Arbitrage du tableau final enregistré.');
    });
    if (real) bindMatchActions();
    if (real) {
        const pendingKnockout=sortedKnockout.filter(m=>m.status!=='confirmed');
        const validatedKnockout=sortedKnockout.filter(m=>m.status==='confirmed');
        const scoreTableRows=list=>list.map(m=>`<tr><td>${esc(m.group_name||'Phase finale')}</td><td>${esc(m.player_a_name||'À déterminer')}</td><td class="score-cell">${m.sets_a??'—'} – ${m.sets_b??'—'}</td><td>${esc(m.player_b_name||'À déterminer')}</td><td><span class="match-status ${esc(m.status||'todo')}">${statusLabel(m.status||'todo')}</span></td></tr>`).join('');
        $('#showcase-finals').innerHTML = sortedKnockout.length
          ? `<div class="finals-results"><div class="panel-head"><div><div class="eyebrow">SUIVI DES RÉSULTATS</div><h3>Tableau final · scores et validations</h3><p>Retrouvez ici tous les scores des rencontres à élimination directe, avec leur état de validation.</p></div></div><div class="finals-score-summary"><div><b>${sortedKnockout.length}</b><span>rencontre(s)</span></div><div><b>${pendingKnockout.length}</b><span>en attente / à valider</span></div><div><b>${validatedKnockout.length}</b><span>validée(s)</span></div></div><section class="finals-score-section"><h4>Scores en attente ou à valider <span>${pendingKnockout.length}</span></h4>${pendingKnockout.length?`<div class="table-wrap"><table class="standings-table finals-score-table"><thead><tr><th>Tour</th><th>Joueur 1</th><th>Score</th><th>Joueur 2</th><th>État</th></tr></thead><tbody>${scoreTableRows(pendingKnockout)}</tbody></table></div>`:'<p class="empty compact">Aucun score en attente.</p>'}</section><section class="finals-score-section"><h4>Scores validés <span>${validatedKnockout.length}</span></h4>${validatedKnockout.length?`<div class="table-wrap"><table class="standings-table finals-score-table"><thead><tr><th>Tour</th><th>Joueur 1</th><th>Score</th><th>Joueur 2</th><th>État</th></tr></thead><tbody>${scoreTableRows(validatedKnockout)}</tbody></table></div>`:'<p class="empty compact">Aucun score validé pour le moment.</p>'}</section></div>`
          : '<div class="empty"><b>Tableau final</b><br>Les scores des quarts, des demi-finales et de la finale apparaîtront ici au fur et à mesure de la génération du tableau.</div>';
    } else {
        semifinalsReady = demoFinalMatches.every(m => m.status === 'confirmed');
        const semiWinner = m => {
            const scores = m.score.split('–').map(x => Number(x.trim()));
            return scores[0] > scores[1] ? m.a : m.b;
        };
        demoChampionshipFinal.a = semifinalsReady ? semiWinner(demoFinalMatches[0]) : 'Vainqueur demi-finale 1';
        demoChampionshipFinal.b = semifinalsReady ? semiWinner(demoFinalMatches[1]) : 'Vainqueur demi-finale 2';
        $('#showcase-finals').innerHTML = !allDemoResultsSettled
          ? '<div class="empty">Le tableau final sera généré après validation de toutes les rencontres des poules.</div>'
          : (!semifinalsReady
            ? '<div class="empty">Validez ou arbitrez les deux demi-finales dans l’étape précédente pour afficher la finale.</div>'
            : `<div class="finals-board"><section class="final-round"><div class="eyebrow">DEMI-FINALES VALIDÉES</div>${demoFinalMatches.map(m => `<article class="final-match"><div>${esc(m.a)}<b>${m.score.split(' – ')[0]}</b></div><div>${esc(m.b)}<b>${m.score.split(' – ')[1]}</b></div></article>`).join('')}</section><section class="final-round"><div class="eyebrow">FINALE</div><article class="final-match"><div>${esc(demoChampionshipFinal.a)}<b>${demoChampionshipFinal.score.split(' – ')[0]}</b></div><div>${esc(demoChampionshipFinal.b)}<b>${demoChampionshipFinal.score.split(' – ')[1]}</b></div><p class="note">${esc(demoChampionshipFinal.detail)}</p>${demoChampionshipFinal.status === 'confirmed' ? '<span class="tag good">Finale confirmée</span><div class="actions"><button class="btn primary" data-access-final-standings>Accéder au classement final</button></div>' : demoChampionshipFinal.status === 'disputed' ? '<span class="tag pending">Score contesté · arbitrage requis</span><div class="actions"><button class="btn primary" data-championship-arbitrate="confirm">Arbitrer : confirmer le score</button><button class="btn secondary" data-championship-arbitrate="correct">Corriger le score</button></div>' : '<div class="actions"><button class="btn primary" data-championship-decision="confirm">✓ Confirmer</button><button class="btn secondary" data-championship-decision="contest">Contester</button></div>'}</article></section></div><p class="note">Après confirmation du score, le bouton d’accès au classement final apparaît ici.</p>`);

    }
    if (!real) {
        const demoKnockoutScores = [
            ...demoFinalMatches.map(m => ({round:m.round, a:m.a, b:m.b, score:m.score, status:m.status})),
            ...(semifinalsReady ? [{round:'Finale',a:demoChampionshipFinal.a,b:demoChampionshipFinal.b,score:demoChampionshipFinal.score,status:demoChampionshipFinal.status}] : [])
        ];
        const demoPendingScores=demoKnockoutScores.filter(m=>m.status!=='confirmed');
        const demoValidatedScores=demoKnockoutScores.filter(m=>m.status==='confirmed');
        const demoScoreRows=list=>list.map(m=>{const parts=String(m.score||'—').split('–');return `<tr><td>${esc(m.round)}</td><td>${esc(m.a)}</td><td class="score-cell">${esc(parts[0]?.trim()||'—')} – ${esc(parts[1]?.trim()||'—')}</td><td>${esc(m.b)}</td><td><span class="match-status ${esc(m.status)}">${statusLabel(m.status)}</span></td></tr>`;}).join('');
        const scoreTable=(list)=>list.length?`<div class="table-wrap"><table class="standings-table finals-score-table"><thead><tr><th>Tour</th><th>Joueur 1</th><th>Score</th><th>Joueur 2</th><th>État</th></tr></thead><tbody>${demoScoreRows(list)}</tbody></table></div>`:'<p class="empty compact">Aucun score dans cette catégorie.</p>';
        const scoreboard=`<div class="finals-results demo-finals-results"><div class="panel-head"><div><div class="eyebrow">SUIVI DES RÉSULTATS</div><h3>Scores du tableau final</h3><p>Consultez les scores en attente de validation et les résultats déjà confirmés.</p></div></div><div class="finals-score-summary"><div><b>${demoKnockoutScores.length}</b><span>rencontre(s)</span></div><div><b>${demoPendingScores.length}</b><span>en attente / à valider</span></div><div><b>${demoValidatedScores.length}</b><span>validée(s)</span></div></div><section class="finals-score-section"><h4>Scores en attente ou à valider <span>${demoPendingScores.length}</span></h4>${scoreTable(demoPendingScores)}</section><section class="finals-score-section"><h4>Scores validés <span>${demoValidatedScores.length}</span></h4>${scoreTable(demoValidatedScores)}</section></div>`;
        $('#showcase-finals').innerHTML += scoreboard;
    }
    const demoStandingMatches = sampleGroups.flatMap(g => g.matches.filter(m => m.status === 'confirmed' && m.score && m.score !== '—').map(m => { const s = m.score.split('–').map(x => +x.trim()); return { group_name: g.name, player_a: m.a, player_b: m.b, player_a_name: m.a, player_b_name: m.b, sets_a: s[0], sets_b: s[1], status: 'confirmed' } }));
    const standingRows = real ? computeStandings(matches) : computeStandings(demoStandingMatches);
    if (!real && (!allDemoResultsSettled || demoFinalMatches.some(m => m.status !== 'confirmed') || demoChampionshipFinal.status !== 'confirmed')) {
        $('#showcase-standings').innerHTML = '<div class="empty">Le classement final sera accessible après validation des poules, des deux demi-finales et du score de la finale.</div>';
    } else $('#showcase-standings').innerHTML = standingRows.length ? `<div class="standings-panels">${[...new Set(standingRows.map(r => r.group))].map(group => `<section class="standings-panel"><header class="pool-panel-head"><h3>${esc(group)} · Classement</h3></header><div class="table-wrap"><table class="standings-table pool-ranking-table"><thead><tr><th>#</th><th>Joueur</th><th>MJ</th><th>V</th><th>Diff. manches</th></tr></thead><tbody>${standingRows.filter(r => r.group === group).map((r,i) => `<tr><td>${i+1}</td><td><b>${esc(r.name)}</b></td><td>${r.played}</td><td>${r.wins}</td><td>${esc(r.sets)}</td></tr>`).join('')}</tbody></table></div></section>`).join('')}</div><p class="note">Les résultats contestés et les scores non confirmés sont exclus du classement officiel.</p>` : '<div class="empty">Le classement sera disponible après la validation des premières rencontres.</div>';
    document.querySelectorAll('[data-demo-score]').forEach(f => f.onsubmit = e => { e.preventDefault(); const m = sampleGroups.flatMap(g => g.matches).find(x => x.id === f.dataset.demoScore); if (!m) return; const a = +f.a.value, b = +f.b.value; if (a === b || Math.max(a, b) !== 3 || Math.min(a, b) > 2) { toast('Score invalide : le gagnant doit avoir 3 manches.'); return } m.score = `${a} – ${b}`; m.status = 'review'; m.detail = 'Score transmis · en attente de validation de l’adversaire'; showTab('validation'); renderShowcase(); toast('Score transmis dans la démo.'); });
    document.querySelectorAll('[data-demo-decision]').forEach(b => b.onclick = () => { const m = sampleGroups.flatMap(g => g.matches).find(x => x.id === b.dataset.id); if (!m) return; if (b.dataset.demoDecision === 'contest') { const reason = prompt('Motif de contestation :'); if (!reason || !reason.trim()) return; m.status = 'disputed'; m.detail = 'Contestation : ' + reason.trim() } else { m.status = 'confirmed'; m.detail = 'Résultat confirmé par l’adversaire direct' } showTab('validation'); renderShowcase(); toast(b.dataset.demoDecision === 'confirm' ? 'Résultat confirmé dans la démo.' : 'Résultat contesté dans la démo.'); });
    document.querySelectorAll('[data-demo-arbitrate]').forEach(b => b.onclick = () => {
        const m = sampleGroups.flatMap(g => g.matches).find(x => x.id === b.dataset.id);
        if (!m || m.status !== 'disputed') return;
        if (b.dataset.demoArbitrate === 'correct') {
            const raw = prompt('Score arbitré au format 3-0, 3-1, 3-2, 0-3, 1-3 ou 2-3 :', m.score.replace(/\s/g, '').replace('–','-'));
            if (!raw) return;
            const parts = raw.split('-').map(Number);
            if (parts.length !== 2 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 3) || Math.max(...parts) !== 3 || Math.min(...parts) > 2) { toast('Score invalide. Exemple : 3-1.'); return; }
            m.score = `${parts[0]} – ${parts[1]}`;
        }
        m.status = 'confirmed';
        m.detail = 'Score arbitré et validé par l’organisateur';
        showTab('validation'); renderShowcase();
        toast('Arbitrage enregistré dans la démonstration.');
    });
}
// Délégation d'événements : les commandes de l'étape 05 sont créées dynamiquement.
if (!document.documentElement.dataset.finalActionsBound) {
    document.documentElement.dataset.finalActionsBound = '1';
    document.addEventListener('click', event => {
        const decision = event.target.closest('[data-championship-decision]');
        const arbitration = event.target.closest('[data-championship-arbitrate]');
        const access = event.target.closest('[data-access-final-standings]');
        if (!decision && !arbitration && !access) return;
        if (access) {
            if (demoChampionshipFinal.status !== 'confirmed') return;
            showTab('standings'); renderShowcase();
            return;
        }
        if (!demoFinalMatches.every(m => m.status === 'confirmed')) {
            toast('Validez d’abord les deux demi-finales.'); return;
        }
        if (decision) {
            if (decision.dataset.championshipDecision === 'contest') {
                demoChampionshipFinal.status = 'disputed';
                demoChampionshipFinal.detail = 'Score contesté · arbitrage organisateur requis';
                toast('Score de la finale contesté. Un arbitrage est nécessaire.');
            } else {
                demoChampionshipFinal.status = 'confirmed';
                demoChampionshipFinal.detail = 'Score de la finale confirmé';
                toast('Score de la finale confirmé.');
            }
        } else if (arbitration && demoChampionshipFinal.status === 'disputed') {
            if (arbitration.dataset.championshipArbitrate === 'correct') {
                const raw = prompt('Score arbitré (ex. 3-1 ou 2-3) :', demoChampionshipFinal.score.replace(/\s/g, '').replace('–','-'));
                if (!raw) return;
                const parts = raw.split('-').map(Number);
                if (parts.length !== 2 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 3) || Math.max(...parts) !== 3 || Math.min(...parts) > 2) { toast('Score invalide. Exemple : 3-1.'); return; }
                demoChampionshipFinal.score = `${parts[0]} – ${parts[1]}`;
            }
            demoChampionshipFinal.status = 'confirmed';
            demoChampionshipFinal.detail = 'Score arbitré et confirmé par l’organisateur';
            toast('Arbitrage de la finale enregistré.');
        }
        renderShowcase(); showTab('finals');
    });
}

function computeStandings(matches) {
    const map = {};
    matches.filter(m => m.status === 'confirmed').forEach(m => {
        for (const [id, name, won, setsFor, setsAgainst] of [[m.player_a, m.player_a_name, m.sets_a > m.sets_b, m.sets_a, m.sets_b], [m.player_b, m.player_b_name, m.sets_b > m.sets_a, m.sets_b, m.sets_a]]) {
            const key = m.group_name + '|' + id; if (!map[key]) map[key] = { group: m.group_name, name, wins: 0, played: 0, diff: 0 }; map[key].played++; if (won) map[key].wins++; map[key].diff += setsFor - setsAgainst;
        }
    });
    return Object.values(map).sort((a, b) => a.group.localeCompare(b.group) || b.wins - a.wins || b.diff - a.diff).map(x => ({ ...x, sets: (x.diff > 0 ? '+' : '') + x.diff }));
}

function tab(name) { $$('[data-tab]').forEach(b => b.classList.toggle('active', b.dataset.tab === name)); $$('.panel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + name)) }
$$('[data-tab]').forEach(b => b.onclick = async () => {
    if (demo && b.dataset.tab !== 'home') { demo = false; $('#demoBanner').hidden = true; await refresh(); }
    tab(b.dataset.tab);
});
$$('[data-goto]').forEach(b => b.onclick = () => tab(b.dataset.goto));
$('#adminOpen').onclick = async () => {
    if (demo) { demo = false; $('#demoBanner').hidden = true; $('#demoBtn').textContent = 'Voir la démo'; await refresh(); }
    tab('admin');
};
function statusText(s) { return ({ registration: 'Inscriptions ouvertes', ongoing: 'En cours', closed: 'Inscriptions clôturées', pending: 'En attente', approved: 'Validée', rejected: 'Refusée', todo: 'À jouer', review: 'À valider', confirmed: 'Validé', disputed: 'Contesté' })[s] || s }
function statusTag(s) { return `<span class="tag ${s === 'pending' ? 'pending' : s === 'closed' ? 'closed' : ''}">${statusText(s)}</span>` }
function tournamentCard(t) { return `<article class="tournament-card"><div><h3>${esc(t.name)}</h3><p>${t.date ? new Date(t.date + 'T12:00:00').toLocaleDateString('fr-FR') + ' · ' : ''}${t.players_count ?? '—'} joueur(s) confirmé(s) · Poules de ${t.group_size}</p><div style="margin-top:8px">${statusTag(t.status)}</div></div>${t.status === 'registration' ? `<button class="btn primary" data-join="${t.id}">S'inscrire →</button>` : ''}</article>` }
function renderTournaments() { const open = data.tournaments.filter(t => t.status === 'registration'); $('#tournamentCount').textContent = open.length; $('#tournamentList').innerHTML = data.tournaments.length ? data.tournaments.map(tournamentCard).join() : '<div class="empty">Aucun tournoi publié pour le moment. Revenez bientôt !</div>'; $('#signupTournament').innerHTML = '<option value="">Choisir un tournoi ouvert</option>' + open.map(t => `<option value="${t.id}">${esc(t.name)}${t.date ? ' — ' + t.date : ''}</option>`).join(); $$('[data-join]').forEach(b => { b.onclick = () => { $('#signupTournament').value = b.dataset.join; tab('signup') } }) }
function matchStatus(m) { return `<span class="match-status ${m.status}">${statusText(m.status)}</span>` }
function matchCard(m, mode) {
    const isAdmin = mode === 'admin'; const me = data.me?.id; const a = m.player_a_name || m.a, b = m.player_b_name || m.b; let controls = '';
    if (m.status === 'todo') {
        if (isAdmin) controls = `<form class="score-form" data-admin-score="${m.id}"><label>Manches ${esc(a)}<input name="a" type="number" min="0" max="3" required></label><label>Manches ${esc(b)}<input name="b" type="number" min="0" max="3" required></label><button class="btn primary">Saisir le score</button></form>`;
        else if (me === m.player_a || me === m.player_b) controls = `<form class="score-form" data-score="${m.id}"><label>Votre score<input name="a" type="number" min="0" max="3" required></label><label>Score adverse<input name="b" type="number" min="0" max="3" required></label><button class="btn primary">Transmettre</button></form><p class="note">Vous êtes ${me === m.player_a ? esc(a) : esc(b)}. Score au meilleur des cinq manches.</p>`;
    } else if (m.status === 'review') {
        controls = `<p class="note">Score proposé : <b>${m.sets_a} – ${m.sets_b}</b>${!m.submitted_by ? ' · saisi par l’organisateur' : ` · saisi par ${esc(m.submitted_by_name || 'un joueur')}`}.</p>`;
        const canDecide = me && (me === m.player_a || me === m.player_b) && me !== m.submitted_by;
        if (isAdmin) controls += `<div class="actions" style="margin-top:10px"><button class="btn primary" data-decision="confirm" data-id="${m.id}">Valider le résultat</button></div>`;
        else if (canDecide) controls += `<div class="actions" style="margin-top:10px"><button class="btn primary" data-decision="confirm" data-id="${m.id}">✓ Confirmer</button><button class="btn secondary" data-decision="contest" data-id="${m.id}">Contester</button></div>`;
        else controls += '<p class="note">En attente de la validation de votre adversaire direct.</p>';
    } else if (m.status === 'confirmed') { controls = `<p class="note">Résultat officiel : <b>${m.sets_a} – ${m.sets_b}</b>.${m.confirmed_by === 0 ? ' Validé par l’organisateur.' : ' Validation enregistrée.'}</p>` }
    else if (m.status === 'disputed') { controls = `<p class="note">Score contesté : <b>${m.sets_a} – ${m.sets_b}</b> · ${esc(m.dispute || 'En attente d’arbitrage')}.</p>`; if (isAdmin) controls += `<div class="actions" style="margin-top:10px"><button class="btn primary" data-decision="confirm" data-id="${m.id}">Valider le résultat</button><button class="btn secondary" data-decision="reopen" data-id="${m.id}">Réouvrir la saisie</button></div>` }
    return `<article class="match-card"><div class="match-head"><small>${esc(m.tournament_name || 'Tournoi')} · ${esc(m.group_name || '')}</small>${matchStatus(m)}</div><div class="match-versus"><div class="player-name player-identity">${m.player_a_avatar ? `<img class="match-avatar" src="${esc(m.player_a_avatar)}" alt="Photo de ${esc(a)}">` : '<span class="match-avatar-placeholder">👤</span>'}<span>${esc(a)}</span></div><div class="vs">VS</div><div class="player-name right player-identity">${m.player_b_avatar ? `<img class="match-avatar" src="${esc(m.player_b_avatar)}" alt="Photo de ${esc(b)}">` : '<span class="match-avatar-placeholder">👤</span>'}<span>${esc(b)}</span></div></div>${controls}</article>`
}
async function refresh() { if (demo) return; try { data = await api('bootstrap'); renderAll() } catch (e) { toast(e.message) } }
function renderPlayer() { const logged = !!data.me; $('#playerAuth').hidden = logged; $('#playerDashboard').hidden = !logged; if (!logged) return; $('#playerWelcome').textContent = 'Bonjour ' + data.me.name; const avatar = $('#playerAvatarPreview'); if (avatar) { avatar.innerHTML = data.me.avatar_url ? `<img src="${esc(data.me.avatar_url)}" alt="Photo de profil de ${esc(data.me.name)}">` : '<span aria-hidden="true">👤</span>'; avatar.classList.toggle('has-photo', !!data.me.avatar_url); } const myEntries = data.my_entries || []; $('#myEntries').innerHTML = myEntries.map(e => `<p>${esc(e.tournament_name)} — ${statusTag(e.entry_status)}</p>`).join(''); const mine = myEntries.map(e => +e.tournament_id); const joinable = (data.tournaments || []).filter(t => t.status === 'registration' && !mine.includes(+t.id)); if (joinable.length) $('#myEntries').innerHTML += '<h3 class="subheading">Autres tournois ouverts</h3>' + joinable.map(t => `<div class="tournament-card"><div><b>${esc(t.name)}</b><p>${t.date || 'Date à définir'}</p></div><button class="btn primary" data-player-join="${t.id}">Demander l’inscription</button></div>`).join(''); $('#myMatches').innerHTML = (data.my_matches || []).length ? data.my_matches.map(m => matchCard(m, 'player')).join('') : '<div class="empty">Aucune rencontre pour le moment. Vos matchs apparaîtront après validation de votre inscription et génération des poules.</div>'; $$('[data-player-join]').forEach(b => b.onclick = () => act('player_join', { tournament_id: +b.dataset.playerJoin })); bindMatchActions() }
function renderAdmin() {
    const logged = data.admin; $('#adminLoginBox').hidden = logged; $('#adminDashboard').hidden = !logged; $('#adminTab').hidden = !logged;
    if (!logged) { $('#adminUsersBox').hidden=true; $('#forcePasswordBox').hidden=true; return; }
    const displayName = data.me?.display_name || data.me?.name || data.me?.email || 'Administrateur';
    $('#adminWelcomeTitle').textContent = `Bienvenue, ${displayName}`;
    $('#adminWelcomeDetail').textContent = `${data.role === 'super_admin' ? 'Super-administrateur' : 'Administrateur'} · ${data.me?.email || ''}`;
    const mustChange=!!data.must_change_password; $('#forcePasswordBox').hidden=!mustChange; $('#adminUsersBox').hidden=mustChange; if(mustChange) return;
    const ownedTournaments = (data.tournaments || []).filter(t => data.role === 'super_admin' || t.created_by === data.me?.id);
    $('#adminUsersList').innerHTML = (data.adminProfiles || []).length ? data.adminProfiles.map(p => `<article class="admin-list-row"><div><b>${esc(p.display_name || p.email || 'Administrateur')}</b><small>${esc(p.email || '')}</small></div><span class="tag ${p.role === 'super_admin' ? 'good' : ''}">${p.role === 'super_admin' ? 'Super-admin' : 'Admin'}</span>${data.role==='super_admin' && p.role!=='super_admin' && p.id!==data.me?.id ? `<div class="actions"><button class="btn secondary" data-admin-edit="${p.id}">Modifier</button><button class="btn danger" data-admin-delete="${p.id}">Supprimer</button></div>`:''}</article>`).join('') : '<div class="empty">Aucun autre administrateur.</div>';
    const tournamentMatches=data.all_matches||[];
    $('#adminTournaments').innerHTML = ownedTournaments.length ? ownedTournaments.map(t => {
      const tm=tournamentMatches.filter(m=>+m.tournament_id===+t.id);
      const pools=tm.filter(m=>/^Poule/i.test(m.group_name||''));
      const knockout=tm.filter(m=>!/^Poule/i.test(m.group_name||''));
      const poolsReady=pools.length>0 && pools.every(m=>m.status==='confirmed');
      const finalConfirmed=knockout.some(m=>(m.group_name||'').startsWith('Finale') && m.status==='confirmed');
      const registrationOpen=t.status==='registration' && tm.length===0;
      const registrationClosed=t.status==='closed' && tm.length===0;
      let stateText='',actions='';
      if(registrationOpen){stateText='Inscriptions ouvertes';actions=`<button class="btn secondary" data-state="${t.id}" data-value="closed">Clôturer les inscriptions</button>`;}
      else if(registrationClosed){stateText='Inscriptions clôturées · prêt à générer les poules';actions=`<button class="btn secondary" data-state="${t.id}" data-value="registration">Réouvrir les inscriptions</button><button class="btn primary" data-generate="${t.id}">Générer les poules</button>`;}
      else if(!pools.length){stateText='Tournoi configuré · poules à générer';actions=`<button class="btn primary" data-generate="${t.id}">Générer les poules</button>`;}
      else if(poolsReady && !knockout.length){stateText='Toutes les rencontres de poule sont validées · tableau final disponible';actions=`<button class="btn primary" data-final-generate="${t.id}">Générer le tableau final</button><button class="btn secondary" data-scroll-target="adminMatchesHeading">Voir les rencontres</button>`;}
      else if(finalConfirmed){stateText='Tournoi terminé · classement final disponible';actions=`<button class="btn secondary" data-scroll-target="adminMatchesHeading">Consulter les résultats</button>`;}
      else if(knockout.length){stateText='Phase finale en cours';actions=`<button class="btn secondary" data-scroll-target="adminMatchesHeading">Voir le tableau final & arbitrage</button>`;}
      else{const pending=pools.filter(m=>m.status!=='confirmed').length;stateText=`Phase de poules · ${pending} rencontre(s) à terminer`;actions=`<button class="btn secondary" data-scroll-target="adminMatchesHeading">Voir les rencontres & arbitrage</button>`;}
      return `<article class="match-card tournament-lifecycle-card"><div class="tournament-card-main"><div class="tournament-card-info"><b>${esc(t.name)}</b><p class="note">${t.players_count} joueur(s) validé(s) · ${t.date||'Date non définie'}</p>${statusTag(t.status)}<span class="lifecycle-note ${poolsReady?'ready':knockout.length?'ongoing':''}">${esc(stateText)}</span></div><div class="actions tournament-card-actions">${actions}</div></div></article>`;
    }).join('') : '<div class="empty">Vous n’avez pas encore créé de tournoi.</div>';
    $('#adminEntries').innerHTML = (data.entries || []).length ? data.entries.map(e => `<article class="match-card entry-row"><div class="entry-person">${e.avatar ? `<img class="avatar" src="${esc(e.avatar)}">` : `<div class="avatar">${esc(e.name.slice(0, 1).toUpperCase())}</div>`}<div><b>${esc(e.name)}</b><small>${esc(e.email)} · ${esc(e.club || 'Sans club')} · ${e.rank} pts · ${esc(e.tournament_name)}</small>${statusTag(e.entry_status)}</div></div><div class="actions">${e.entry_status === 'pending' ? `<button class="btn primary" data-entry="${e.entry_id}" data-value="approved">Approuver</button><button class="btn secondary" data-entry="${e.entry_id}" data-value="rejected">Refuser</button>` : ''}</div></article>`).join('') : '<div class="empty">Aucune demande en attente.</div>';
    $('#adminMatches').innerHTML = (data.all_matches || []).length ? data.all_matches.map(m => matchCard(m, 'admin')).join('') : '<div class="empty">Aucune rencontre générée.</div>';
    const allMatches=data.all_matches||[], activeTournaments=(data.tournaments||[]).filter(t=>t.status==='ongoing');
    const pendingEntries=(data.entries||[]).filter(e=>e.entry_status==='pending').length;
    const disputed=allMatches.filter(m=>m.status==='disputed').length;
    const review=allMatches.filter(m=>m.status==='review').length;
    const todo=allMatches.filter(m=>m.status==='todo').length;
    const priorityParts=[];
    if(disputed) priorityParts.push(`<div class="priority-task urgent"><div><b>${disputed} score(s) contesté(s)</b><small>Arbitrage nécessaire avant de publier des résultats officiels.</small></div><button class="btn secondary" data-scroll-target="adminMatches">Traiter les contestations</button></div>`);
    if(review) priorityParts.push(`<div class="priority-task attention"><div><b>${review} score(s) à confirmer</b><small>Une validation des joueurs ou de l’organisateur est encore attendue.</small></div><button class="btn secondary" data-scroll-target="adminMatches">Voir les scores</button></div>`);
    if(todo) priorityParts.push(`<div class="priority-task"><div><b>${todo} rencontre(s) sans score</b><small>L’administrateur peut saisir les résultats à la place des joueurs.</small></div><button class="btn secondary" data-scroll-target="adminMatches">Saisir les scores</button></div>`);
    if(pendingEntries) priorityParts.push(`<div class="priority-task"><div><b>${pendingEntries} demande(s) d’inscription</b><small>Les joueurs doivent être approuvés avant la génération des poules.</small></div><button class="btn secondary" data-scroll-target="adminEntriesHeading">Valider les inscriptions</button></div>`);
    activeTournaments.forEach(t=>{
      const tm=allMatches.filter(m=>+m.tournament_id===+t.id), pools=tm.filter(m=>/^Poule/i.test(m.group_name||'')), knockout=tm.filter(m=>!/^Poule/i.test(m.group_name||''));
      if(pools.length && pools.every(m=>m.status==='confirmed') && !knockout.length)
        priorityParts.push(`<div class="priority-task ready"><div><b>${esc(t.name)} · Tableau final prêt</b><small>Toutes les rencontres de poule sont validées. Les deux premiers de chaque poule seront qualifiés.</small></div><button class="btn primary" data-final-generate="${t.id}">Générer le tableau final</button></div>`);
      else if(knockout.length)
        priorityParts.push(`<div class="priority-task"><div><b>${esc(t.name)} · Phase finale en cours</b><small>${knockout.filter(m=>m.status==='confirmed').length}/${knockout.length} rencontre(s) finale(s) validée(s).</small></div><button class="btn secondary" data-scroll-target="adminMatches">Suivre la phase finale</button></div>`);
    });
    if(!priorityParts.length) priorityParts.push('<div class="empty">Aucune décision urgente. Les actions importantes apparaîtront ici au fur et à mesure du tournoi.</div>');
    $('#adminPriorityContent').innerHTML=`<div class="priority-counters"><span><b>${disputed}</b> contestation(s)</span><span><b>${review}</b> score(s) à confirmer</span><span><b>${todo}</b> score(s) à saisir</span><span><b>${pendingEntries}</b> inscription(s) en attente</span></div><div class="priority-tasks">${priorityParts.join('')}</div>`;
    $$('[data-final-generate]').forEach(b=>b.onclick=async()=>{if(!confirm('Générer le tableau à élimination directe à partir des classements de poule ? Cette action est définitive.'))return;await act('admin_generate_final',{id:+b.dataset.finalGenerate});});
    $$('[data-scroll-target]').forEach(b=>b.onclick=()=>document.getElementById(b.dataset.scrollTarget)?.scrollIntoView({behavior:'smooth',block:'start'}));
    $$('[data-state]').forEach(b => b.onclick = async () => act('admin_tournament_status', { id: +b.dataset.state, status: b.dataset.value }));
    $$('[data-generate]').forEach(b => b.onclick = async () => act('admin_generate', { id: +b.dataset.generate }));
    $$('[data-entry]').forEach(b => b.onclick = async () => act('admin_entry', { entry_id: +b.dataset.entry, status: b.dataset.value }));
    bindMatchActions()
}
function bindMatchActions() {
    $$('[data-score]').forEach(f => f.onsubmit = async e => { e.preventDefault(); const a = +f.a.value, b = +f.b.value; await act('score_submit', { id: +f.dataset.score, sets_a: a, sets_b: b }) });
    $$('[data-admin-score]').forEach(f => f.onsubmit = async e => { e.preventDefault(); await act('admin_score_submit', { id: +f.dataset.adminScore, sets_a: +f.a.value, sets_b: +f.b.value }) });
    $$('[data-decision]').forEach(b => b.onclick = async () => { let reason = ''; if (b.dataset.decision === 'contest') { reason = prompt('Motif de contestation :') ?? ''; if (!reason.trim()) return } await act('score_decision', { id: +b.dataset.id, decision: b.dataset.decision, reason }) });
}
async function act(action, obj) {
    if (demo) {
        const m = data.my_matches.find(x => x.id === obj.id);
        if (action === 'score_submit' && m) { m.sets_a = obj.sets_a; m.sets_b = obj.sets_b; m.status = 'review'; m.submitted_by = data.me.id; m.submitted_by_name = data.me.name; }
        else if (action === 'score_decision' && m) { if (obj.decision === 'confirm') { m.status = 'confirmed'; m.confirmed_by = data.me.id } else if (obj.decision === 'contest') { m.status = 'disputed'; m.dispute = obj.reason } else if (obj.decision === 'reopen') { m.status = 'todo'; m.sets_a = m.sets_b = null } }
        renderAll(); toast('Action simulée dans la démo. Aucune donnée enregistrée.'); return;
    }
    try {
        await post(action, obj);
        if (action === 'score_decision' && obj.decision === 'confirm' && data.admin) {
            const match=(data.all_matches||[]).find(m=>+m.id===+obj.id);
            if(match && !/^Poule/i.test(match.group_name||'')) {
                const advanced=await post('admin_advance_final',{tournament_id:match.tournament_id});
                if(advanced?.created) toast(`${advanced.round} généré automatiquement après validation de la phase précédente.`);
                else toast('Action enregistrée.');
            } else toast('Action enregistrée.');
        } else toast('Action enregistrée.');
        await refresh()
    } catch (e) { toast(e.message) }
}

function enhancePasswordFields() {
    $$('input[type="password"]').forEach(input => {
        let wrapper = input.closest('.password-field');
        if (!wrapper) {
            wrapper = document.createElement('div');
            wrapper.className = 'password-field';
            input.parentNode.insertBefore(wrapper, input);
            wrapper.appendChild(input);
        }
        if (!wrapper.querySelector('.password-toggle')) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'password-toggle';
            button.setAttribute('aria-label', 'Afficher le mot de passe');
            button.innerHTML = '<i class="far fa-eye" aria-hidden="true"></i>';
            wrapper.appendChild(button);
        }
    });
}
document.addEventListener('click', event => {
    const button = event.target.closest('.password-toggle');
    if (!button) return;
    const wrapper = button.closest('.password-field');
    const input = wrapper?.querySelector('input');
    if (!input) return;
    const visible = input.type === 'password';
    input.type = visible ? 'text' : 'password';
    button.setAttribute('aria-label', visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
    const icon = button.querySelector('i');
    if (icon) icon.className = visible ? 'far fa-eye-slash' : 'far fa-eye';
});

function renderAll() { renderTournaments(); renderPlayer(); renderAdmin(); renderShowcase() }
$('#loginForm').onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target); try { demo = false; $('#demoBanner').hidden = true; await post('player_login', Object.fromEntries(f)); await refresh(); toast('Connexion réussie.') } catch (err) { toast(err.message) } };
$$('[data-google-auth]').forEach(button => {
  button.addEventListener('click', async () => {
    try { await signInWithGoogle(button.dataset.googleAuth); }
    catch (err) { toast(err.message || 'Connexion Google impossible.'); }
  });
});
$('#playerLogout').onclick = async () => { try { demo = false; $('#demoBanner').hidden = true; await post('player_logout', {}); await refresh() } catch (e) { toast(e.message) } };
$('#playerAvatarForm').onsubmit = async e => { e.preventDefault(); const file=new FormData(e.target).get('avatar'); try { const user=await currentUser(); if(!user) throw new Error('Connectez-vous pour ajouter une photo.'); if(!file||!file.size) throw new Error('Choisissez une image.'); if(file.size>2*1024*1024) throw new Error('Image limitée à 2 Mo.'); if(!['image/jpeg','image/png','image/webp'].includes(file.type)) throw new Error('Avatar accepté : JPG, PNG ou WEBP.'); const path=`${user.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`; const up=await supabase.storage.from('avatars').upload(path,file,{upsert:true,contentType:file.type}); if(up.error) fail(up.error); const url=supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl; const upd=await supabase.from('profiles').update({avatar_url:url}).eq('id',user.id); if(upd.error) fail(upd.error); toast('Photo mise à jour.'); e.target.reset(); await refresh(); } catch(err){toast(err.message)} };
$('#signupForm').onsubmit = async e => { e.preventDefault(); const f = new FormData(e.target); if (!f.get('club')) f.set('rank', '500'); try { demo = false; $('#demoBanner').hidden = true; const r = await api('player_register', { method: 'POST', body: f }); toast(r.message); e.target.reset(); await refresh(); tab('player') } catch (err) { toast(err.message) } };
$('#adminLoginForm').onsubmit = async e => { e.preventDefault(); try { demo = false; $('#demoBanner').hidden = true; await post('admin_login', Object.fromEntries(new FormData(e.target))); await refresh(); tab('admin'); toast('Accès administrateur autorisé.') } catch (err) { toast(err.message) } };
$('#adminLogout').onclick = async () => { try { await post('admin_logout', {}); await refresh(); tab('home') } catch (e) { toast(e.message) } };
$('#createTournament').onsubmit = async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.target)); f.group_size = +f.group_size; await act('admin_create_tournament', f); e.target.reset() };
$('#changePassword').onsubmit = async e => { e.preventDefault(); try { await post('admin_change_password', Object.fromEntries(new FormData(e.target))); toast('Mot de passe modifié.'); e.target.reset() } catch (err) { toast(err.message) } };
$('#forcePasswordForm').onsubmit = async e => { e.preventDefault(); try { await post('admin_change_password',{new:new FormData(e.target).get('password')}); toast('Mot de passe personnel enregistré.'); e.target.reset(); await refresh(); } catch(err){toast(err.message)} };
$('#createAdminForm').onsubmit = async e => { e.preventDefault(); const f=Object.fromEntries(new FormData(e.target)); try { const r=await post('create_admin',f); $('#adminCreateResult').textContent=`Compte créé : ${r.email}. Mot de passe temporaire : ${r.temporary_password}. À transmettre de façon sécurisée.`; e.target.reset(); } catch(err){$('#adminCreateResult').textContent=err.message;} };
$('#adminUsersList').addEventListener('click',async e=>{
 const edit=e.target.closest('[data-admin-edit]'),del=e.target.closest('[data-admin-delete]');
 if(edit){const p=(data.adminProfiles||[]).find(x=>x.id===edit.dataset.adminEdit);if(!p)return;
   const display_name=prompt('Nom affiché :',p.display_name||'');if(display_name===null)return;
   const email=prompt('Adresse e-mail :',p.email||'');if(email===null)return;
   try{await post('manage_admin',{operation:'update',id:p.id,display_name,email});toast('Compte administrateur modifié.');await refresh();}catch(err){toast(err.message);}
 }
 if(del){const p=(data.adminProfiles||[]).find(x=>x.id===del.dataset.adminDelete);if(!p)return;
   if(!confirm(`Supprimer définitivement le compte administrateur ${p.email} ?`))return;
   try{await post('manage_admin',{operation:'delete',id:p.id});toast('Compte administrateur supprimé.');await refresh();}catch(err){toast(err.message);}
 }
});

function resetDemoMatches() {
    demoFinalMatches[0].status = 'review'; demoFinalMatches[0].score = '3 – 1'; demoFinalMatches[0].detail = 'Score transmis · en attente de confirmation';
    demoFinalMatches[1].status = 'disputed'; demoFinalMatches[1].score = '2 – 3'; demoFinalMatches[1].detail = 'Contestation signalée · arbitrage organisateur requis';
    demoChampionshipFinal.status = 'review'; demoChampionshipFinal.score = '3 – 1'; demoChampionshipFinal.detail = 'Score transmis · validation finale requise';
    sampleGroups.forEach(g => g.matches.forEach(m => {
        m.score = '—';
        m.detail = '';
        m.status = 'todo';
    }));
    const first = sampleGroups.flatMap(g => g.matches).find(m => m.id === 'd1');
    const disputed = sampleGroups.flatMap(g => g.matches).find(m => m.id === 'd6');
    if (first) {
        first.score = '3 – 1';
        first.status = 'review';
        first.detail = 'Score transmis par Alex · en attente de Camille';
    }
    if (disputed) {
        disputed.score = '2 – 3';
        disputed.status = 'disputed';
        disputed.detail = 'Écart signalé · arbitrage organisateur requis';
    }
}
function loadDemo() {
    resetDemoMatches();
    const csrf = data.csrf; demo = true; data = {
        csrf, admin: false, me: { id: 2, name: 'Camille Martin', email: 'camille@example.test' }, tournaments: [{ id: 1, name: 'Open de démonstration — Tennis de table', date: '2026-12-20', group_size: 4, status: 'registration', players_count: 8 }], my_entries: [{ tournament_id: 1, entry_status: 'approved', tournament_name: 'Open de démonstration — Tennis de table' }], my_matches: [
            { id: 1, tournament_name: 'Open de démonstration', group_name: 'Poule A', player_a: 2, player_b: 3, player_a_name: 'Camille Martin', player_b_name: 'Alex Bernard', status: 'review', sets_a: 3, sets_b: 1, submitted_by: 3, submitted_by_name: 'Alex Bernard' },
            { id: 2, tournament_name: 'Open de démonstration', group_name: 'Poule A', player_a: 2, player_b: 4, player_a_name: 'Camille Martin', player_b_name: 'Léa Dubois', status: 'todo' },
            { id: 3, tournament_name: 'Open de démonstration', group_name: 'Poule A', player_a: 2, player_b: 5, player_a_name: 'Camille Martin', player_b_name: 'Hugo Petit', status: 'confirmed', sets_a: 3, sets_b: 2 }
        ]
    }; $('#demoBanner').hidden = false; $('#demoBtn').textContent = 'Démo chargée'; renderAll(); tab('home'); showTab('validation'); renderShowcase(); toast('Démo chargée avec des données fictives.')
}
$('#demoBtn').onclick = () => { loadDemo(); }; $('#showcaseReload').onclick = () => { resetDemoMatches(); showTab('validation'); renderShowcase(); toast('La démonstration a été réinitialisée.'); }; $('#exitDemo').onclick = async () => { demo = false; $('#demoBanner').hidden = true; $('#demoBtn').textContent = 'Voir la démo'; await refresh(); tab('home') };
enhancePasswordFields();
renderAll();
refresh();
supabase.auth.onAuthStateChange((event,session)=>{
  if(demo) return;
  setTimeout(async()=>{
    await refresh();
    if(event==='SIGNED_IN' && session){
      const intent=sessionStorage.getItem('creamaxx_google_intent');
      if(intent){
        sessionStorage.removeItem('creamaxx_google_intent');
        const isAdmin=['admin','super_admin'].includes(data.role);
        if(intent==='admin' && !isAdmin){
          await supabase.auth.signOut();
          await refresh();
          toast('Ce compte Google ne possède pas de droits administrateur.');
          tab('admin');
          return;
        }
        if(intent==='player' && data.role!=='player'){
          await supabase.auth.signOut();
          await refresh();
          toast('Ce compte est réservé à l’administration. Utilisez l’accès administrateur.');
          tab('player');
          return;
        }
        tab(intent==='admin'?'admin':'player');
        toast('Connexion Google réussie.');
      }
    }
  },0);
});

})();