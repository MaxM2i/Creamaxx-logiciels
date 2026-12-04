const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
let data={tournaments:[],me:null,admin:false,my_entries:[],my_matches:[],entries:[],all_matches:[]},demo=false;
const api=async(action,opts={})=>{opts.headers=opts.headers||{};if(opts.method==='POST'&&data.csrf)opts.headers['X-CSRF-Token']=data.csrf;const r=await fetch('api.php?action='+action,opts);const j=await r.json();if(!r.ok)throw Error(j.error||'Une erreur est survenue.');return j};
const post=(action,obj)=>api(action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(obj)});
function toast(s){const t=$('#toast');t.textContent=s;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2800)}
function esc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function tab(name){$$('.tab').forEach(b=>b.classList.toggle('active',b.dataset.tab===name));$$('.panel').forEach(p=>p.classList.toggle('active',p.id==='tab-'+name))}
$$('.tab').forEach(b=>b.onclick=()=>tab(b.dataset.tab));
$$('[data-goto]').forEach(b=>b.onclick=()=>tab(b.dataset.goto));
$('#adminOpen').onclick=()=>tab('admin');
function statusText(s){return ({registration:'Inscriptions ouvertes',ongoing:'En cours',closed:'Inscriptions clôturées',pending:'En attente',approved:'Validée',rejected:'Refusée',todo:'À jouer',review:'À valider',confirmed:'Validé',disputed:'Contesté'})[s]||s}
function statusTag(s){return `<span class="tag ${s==='pending'?'pending':s==='closed'?'closed':''}">${statusText(s)}</span>`}
function tournamentCard(t){return `<article class="tournament-card"><div><h3>${esc(t.name)}</h3><p>${t.date?new Date(t.date+'T12:00:00').toLocaleDateString('fr-FR')+' · ':''}${t.players_count??'—'} joueur(s) confirmé(s) · Poules de ${t.group_size}</p><div style="margin-top:8px">${statusTag(t.status)}</div></div>${t.status==='registration'?`<button class="btn primary" data-join="${t.id}">S'inscrire →</button>`:''}</article>`}
function renderTournaments(){const open=data.tournaments.filter(t=>t.status==='registration');$('#tournamentCount').textContent=open.length;$('#tournamentList').innerHTML=data.tournaments.length?data.tournaments.map(tournamentCard).join():'<div class="empty">Aucun tournoi publié pour le moment. Revenez bientôt !</div>';$('#signupTournament').innerHTML='<option value="">Choisir un tournoi ouvert</option>'+open.map(t=>`<option value="${t.id}">${esc(t.name)}${t.date?' — '+t.date:''}</option>`).join();$$('[data-join]').forEach(b=>{b.onclick=()=>{$('#signupTournament').value=b.dataset.join;tab('signup')}})}
function matchStatus(m){return `<span class="match-status ${m.status}">${statusText(m.status)}</span>`}
function matchCard(m,mode){const isAdmin=mode==='admin';const me=data.me?.id;const a=m.player_a_name||m.a,b=m.player_b_name||m.b;let controls='';
if(m.status==='todo'){
 if(isAdmin)controls=`<form class="score-form" data-admin-score="${m.id}"><label>Manches ${esc(a)}<input name="a" type="number" min="0" max="3" required></label><label>Manches ${esc(b)}<input name="b" type="number" min="0" max="3" required></label><button class="btn primary">Saisir le score</button></form>`;
 else if(me===m.player_a||me===m.player_b)controls=`<form class="score-form" data-score="${m.id}"><label>Votre score<input name="a" type="number" min="0" max="3" required></label><label>Score adverse<input name="b" type="number" min="0" max="3" required></label><button class="btn primary">Transmettre</button></form><p class="note">Vous êtes ${me===m.player_a?esc(a):esc(b)}. Score au meilleur des cinq manches.</p>`;
}else if(m.status==='review'){
 controls=`<p class="note">Score proposé : <b>${m.sets_a} – ${m.sets_b}</b>${m.submitted_by===0?' · saisi par l’organisateur':` · saisi par ${esc(m.submitted_by_name||'un joueur')}`}.</p>`;
 const canDecide=isAdmin||(me&&(me===m.player_a||me===m.player_b)&&me!==m.submitted_by);
 if(canDecide)controls+=`<div class="actions" style="margin-top:10px"><button class="btn primary" data-decision="confirm" data-id="${m.id}">✓ Confirmer</button><button class="btn secondary" data-decision="contest" data-id="${m.id}">Contester</button></div>`;
 else if(!isAdmin)controls+='<p class="note">En attente de la validation de votre adversaire direct.</p>';
}else if(m.status==='confirmed'){controls=`<p class="note">Résultat officiel : <b>${m.sets_a} – ${m.sets_b}</b>.${m.confirmed_by===0?' Validé par l’organisateur.':' Validation enregistrée.'}</p>`}
else if(m.status==='disputed'){controls=`<p class="note">Score contesté : <b>${m.sets_a} – ${m.sets_b}</b> · ${esc(m.dispute||'En attente d’arbitrage')}.</p>`;if(isAdmin)controls+=`<div class="actions" style="margin-top:10px"><button class="btn primary" data-decision="confirm" data-id="${m.id}">Valider le résultat</button><button class="btn secondary" data-decision="reopen" data-id="${m.id}">Réouvrir la saisie</button></div>`}
return `<article class="match-card"><div class="match-head"><small>${esc(m.tournament_name||'Tournoi')} · ${esc(m.group_name||'')}</small>${matchStatus(m)}</div><div class="match-versus"><div class="player-name">${esc(a)}</div><div class="vs">VS</div><div class="player-name right">${esc(b)}</div></div>${controls}</article>`}
async function refresh(){if(demo)return;try{data=await api('bootstrap');renderAll()}catch(e){toast(e.message)}}
function renderPlayer(){const logged=!!data.me;$('#playerAuth').hidden=logged;$('#playerDashboard').hidden=!logged;if(!logged)return;$('#playerWelcome').textContent='Bonjour '+data.me.name;const myEntries=data.my_entries||[];$('#myEntries').innerHTML=myEntries.map(e=>`<p>${esc(e.tournament_name)} — ${statusTag(e.entry_status)}</p>`).join('');const mine=myEntries.map(e=>+e.tournament_id);const joinable=(data.tournaments||[]).filter(t=>t.status==='registration'&&!mine.includes(+t.id));if(joinable.length)$('#myEntries').innerHTML+='<h3 class="subheading">Autres tournois ouverts</h3>'+joinable.map(t=>`<div class="tournament-card"><div><b>${esc(t.name)}</b><p>${t.date||'Date à définir'}</p></div><button class="btn primary" data-player-join="${t.id}">Demander l’inscription</button></div>`).join('');$('#myMatches').innerHTML=(data.my_matches||[]).length?data.my_matches.map(m=>matchCard(m,'player')).join(''):'<div class="empty">Aucune rencontre pour le moment. Vos matchs apparaîtront après validation de votre inscription et génération des poules.</div>';$$('[data-player-join]').forEach(b=>b.onclick=()=>act('player_join',{tournament_id:+b.dataset.playerJoin}));bindMatchActions()}
function renderAdmin(){const logged=data.admin;$('#adminLoginBox').hidden=logged;$('#adminDashboard').hidden=!logged;$('#adminTab').hidden=!logged;if(!logged)return;
$('#adminTournaments').innerHTML=data.tournaments.length?data.tournaments.map(t=>`<article class="match-card"><div class="entry-row"><div><b>${esc(t.name)}</b><p class="note">${t.players_count} joueur(s) validé(s) · ${t.date||'Date non définie'}</p>${statusTag(t.status)}</div><div class="actions"><button class="btn secondary" data-state="${t.id}" data-value="registration">Ouvrir inscriptions</button><button class="btn secondary" data-state="${t.id}" data-value="closed">Clôturer</button><button class="btn primary" data-generate="${t.id}">Générer poules</button></div></div></article>`).join(''):'<div class="empty">Créez votre premier tournoi.</div>';
$('#adminEntries').innerHTML=(data.entries||[]).length?data.entries.map(e=>`<article class="match-card entry-row"><div class="entry-person">${e.avatar?`<img class="avatar" src="${esc(e.avatar)}">`:`<div class="avatar">${esc(e.name.slice(0,1).toUpperCase())}</div>`}<div><b>${esc(e.name)}</b><small>${esc(e.email)} · ${esc(e.club||'Sans club')} · ${e.rank} pts · ${esc(e.tournament_name)}</small>${statusTag(e.entry_status)}</div></div><div class="actions">${e.entry_status==='pending'?`<button class="btn primary" data-entry="${e.entry_id}" data-value="approved">Approuver</button><button class="btn secondary" data-entry="${e.entry_id}" data-value="rejected">Refuser</button>`:''}</div></article>`).join(''):'<div class="empty">Aucune demande en attente.</div>';
$('#adminMatches').innerHTML=(data.all_matches||[]).length?data.all_matches.map(m=>matchCard(m,'admin')).join(''):'<div class="empty">Aucune rencontre générée.</div>';
$$('[data-state]').forEach(b=>b.onclick=async()=>act('admin_tournament_status',{id:+b.dataset.state,status:b.dataset.value}));
$$('[data-generate]').forEach(b=>b.onclick=async()=>act('admin_generate',{id:+b.dataset.generate}));
$$('[data-entry]').forEach(b=>b.onclick=async()=>act('admin_entry',{entry_id:+b.dataset.entry,status:b.dataset.value}));
bindMatchActions()}
function bindMatchActions(){
 $$('[data-score]').forEach(f=>f.onsubmit=async e=>{e.preventDefault();const a=+f.a.value,b=+f.b.value;await act('score_submit',{id:+f.dataset.score,sets_a:a,sets_b:b})});
 $$('[data-admin-score]').forEach(f=>f.onsubmit=async e=>{e.preventDefault();await act('admin_score_submit',{id:+f.dataset.adminScore,sets_a:+f.a.value,sets_b:+f.b.value})});
 $$('[data-decision]').forEach(b=>b.onclick=async()=>{let reason='';if(b.dataset.decision==='contest'){reason=prompt('Motif de contestation :')??'';if(!reason.trim())return}await act('score_decision',{id:+b.dataset.id,decision:b.dataset.decision,reason})});
}
async function act(action,obj){
 if(demo){
  const m=data.my_matches.find(x=>x.id===obj.id);
  if(action==='score_submit'&&m){m.sets_a=obj.sets_a;m.sets_b=obj.sets_b;m.status='review';m.submitted_by=data.me.id;m.submitted_by_name=data.me.name;}
  else if(action==='score_decision'&&m){if(obj.decision==='confirm'){m.status='confirmed';m.confirmed_by=data.me.id}else if(obj.decision==='contest'){m.status='disputed';m.dispute=obj.reason}else if(obj.decision==='reopen'){m.status='todo';m.sets_a=m.sets_b=null}}
  renderAll();toast('Action simulée dans la démo. Aucune donnée enregistrée.');return;
 }
 try{await post(action,obj);toast('Action enregistrée.');await refresh()}catch(e){toast(e.message)}
}
function renderAll(){renderTournaments();renderPlayer();renderAdmin()}
$('#loginForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);try{await post('player_login',Object.fromEntries(f));await refresh();toast('Connexion réussie.')}catch(err){toast(err.message)}};
$('#playerLogout').onclick=async()=>{try{await post('player_logout',{});await refresh()}catch(e){toast(e.message)}};
$('#signupForm').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.target);if(!f.get('club'))f.set('rank','500');try{const r=await api('player_register',{method:'POST',body:f});toast(r.message);e.target.reset();tab('player')}catch(err){toast(err.message)}};
$('#adminLoginForm').onsubmit=async e=>{e.preventDefault();try{await post('admin_login',{password:new FormData(e.target).get('password')});await refresh();tab('admin');toast('Accès administrateur autorisé.')}catch(err){toast(err.message)}};
$('#adminLogout').onclick=async()=>{await post('admin_logout',{});await refresh();tab('home')};
$('#createTournament').onsubmit=async e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));f.group_size=+f.group_size;await act('admin_create_tournament',f);e.target.reset()};
$('#changePassword').onsubmit=async e=>{e.preventDefault();try{await post('admin_change_password',Object.fromEntries(new FormData(e.target)));toast('Mot de passe modifié.');e.target.reset()}catch(err){toast(err.message)}};
function loadDemo(){demo=true;data={admin:false,me:{id:2,name:'Camille Martin',email:'camille@example.test'},tournaments:[{id:1,name:'Open de démonstration — Tennis de table',date:'2026-12-20',group_size:4,status:'registration',players_count:8}],my_entries:[{tournament_id:1,entry_status:'approved',tournament_name:'Open de démonstration — Tennis de table'}],my_matches:[
{id:1,tournament_name:'Open de démonstration',group_name:'Poule A',player_a:2,player_b:3,player_a_name:'Camille Martin',player_b_name:'Alex Bernard',status:'review',sets_a:3,sets_b:1,submitted_by:3,submitted_by_name:'Alex Bernard'},
{id:2,tournament_name:'Open de démonstration',group_name:'Poule A',player_a:2,player_b:4,player_a_name:'Camille Martin',player_b_name:'Léa Dubois',status:'todo'},
{id:3,tournament_name:'Open de démonstration',group_name:'Poule A',player_a:2,player_b:5,player_a_name:'Camille Martin',player_b_name:'Hugo Petit',status:'confirmed',sets_a:3,sets_b:2}
]};$('#demoBanner').hidden=false;$('#demoBtn').textContent='Démo chargée';renderAll();tab('player');toast('Démo chargée avec des données fictives.')}
$('#demoBtn').onclick=loadDemo;$('#exitDemo').onclick=()=>{demo=false;$('#demoBanner').hidden=true;$('#demoBtn').textContent='Voir la démo';refresh();tab('home')};
refresh();