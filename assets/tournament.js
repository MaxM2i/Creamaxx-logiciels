(() => {
    const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
    const KEY = 'creamaxx_tournament_v1';
    let state = { name: 'Mon tournoi', date: '', format: 'groups', groupSize: 4, qualifiers: 2, players: [], groups: [], finals: null };
    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const save = () => { localStorage.setItem(KEY, JSON.stringify(state)); render() };
    function load() { try { const x = JSON.parse(localStorage.getItem(KEY)); if (x) state = { ...state, ...x } } catch (e) { } }
    function setTab(tab) { $$('.tour-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === tab)); $$('.tour-panel').forEach(p => p.classList.toggle('active', p.id === 'panel-' + tab)) }
    $$('.tour-tab').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));
    function addPlayers(names) { let added = 0; names.map(n => n.trim()).filter(Boolean).forEach(n => { if (!state.players.some(p => p.toLowerCase() === n.toLowerCase())) { state.players.push(n); added++ } }); if (added) { state.groups = []; state.finals = null; save() } return added }
    function addOne() { const n = $('#playerName').value.trim(); if (!n) return; if (addPlayers([n])) $('#playerName').value = '' }
    $('#addPlayer').onclick = addOne; $('#playerName').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); addOne() } });
    $('#importPlayers').onclick = () => { const n = addPlayers($('#bulkPlayers').value.split(/\r?\n/)); $('#bulkPlayers').value = ''; if (!n) alert('Aucun nouveau joueur à importer.') };
    function settings() { state.name = $('#eventName').value.trim() || 'Mon tournoi'; state.date = $('#eventDate').value; state.format = $('#format').value; state.groupSize = Number($('#groupSize').value); state.qualifiers = Number($('#qualifiers').value); save() }
    $('#saveSettings').onclick = settings;
    function render() {
        $('#tournamentTitle').textContent = state.name; $('#tournamentMeta').textContent = [state.date ? new Date(state.date + 'T12:00:00').toLocaleDateString('fr-FR') : 'Date à définir', state.players.length + ' joueur(s)', state.format === 'groups' ? 'Poules + tableau final' : 'Élimination directe'].join(' · ');
        $('#eventName').value = state.name; $('#eventDate').value = state.date; $('#format').value = state.format; $('#groupSize').value = state.groupSize; $('#qualifiers').value = state.qualifiers; $('#playerCount').textContent = state.players.length; $('#generateGroups').textContent = state.format === 'knockout' ? 'Générer le tableau direct ↗' : 'Générer les poules ↗';
        $('#playersList').innerHTML = state.players.length ? state.players.map((p, i) => `<span class="player-chip">${esc(p)}<button aria-label="Retirer ${esc(p)}" data-remove="${i}">×</button></span>`).join('') : '<p class="empty-state">Aucun joueur inscrit pour le moment.</p>';
        $$('[data-remove]').forEach(b => b.onclick = () => { state.players.splice(+b.dataset.remove, 1); state.groups = []; state.finals = null; save() });
        renderGroups(); renderStandings(); renderFinals();
    }
    function matchesFor(players) { let a = []; for (let i = 0; i < players.length; i++)for (let j = i + 1; j < players.length; j++)a.push({ a: players[i], b: players[j], sa: null, sb: null }); return a }
    function genGroups() {
        if (state.players.length < 3) { alert('Inscrivez au moins 3 joueurs.'); return } if (state.format === 'knockout') { genKnockout(); return }
        let shuffled = [...state.players].sort(() => Math.random() - .5), size = Number(state.groupSize), groups = [];
        for (let i = 0; i < shuffled.length; i += size) { let players = shuffled.slice(i, i + size); groups.push({ name: 'Poule ' + String.fromCharCode(65 + groups.length), players, matches: matchesFor(players) }) }
        state.groups = groups; state.finals = null; save(); setTab('groups')
    }
    $('#generateGroups').onclick = genGroups;
    function stats(g) { return g.players.map(name => { let played = 0, wins = 0, setsFor = 0, setsAgainst = 0; g.matches.forEach(m => { if (m.sa === null || m.sb === null || ![m.a, m.b].includes(name)) return; played++; let mine = m.a === name ? m.sa : m.sb, opp = m.a === name ? m.sb : m.sa; setsFor += mine; setsAgainst += opp; if (mine > opp) wins++ }); return { name, played, wins, setsFor, setsAgainst, diff: setsFor - setsAgainst, points: wins * 2 + (played - wins) } }).sort((a, b) => b.points - a.points || b.diff - a.diff || b.setsFor - a.setsFor || a.name.localeCompare(b.name, 'fr')) }
    function saveGroupScore(gi, mi) { let a = Number($(`[data-gscore="${gi}-${mi}-a"]`).value), b = Number($(`[data-gscore="${gi}-${mi}-b"]`).value); if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a === b) { alert('Saisissez deux scores entiers différents (sets gagnés).'); return } state.groups[gi].matches[mi].sa = a; state.groups[gi].matches[mi].sb = b; state.finals = null; save() }
    function renderGroups() {
        const el = $('#groupsContainer'); if (!state.groups.length) { el.innerHTML = '<p class="empty-state">Ajoutez au moins 3 joueurs puis générez les poules.</p>'; return }
        el.innerHTML = '<div class="group-grid">' + state.groups.map((g, gi) => `<article class="group-card"><div class="group-title"><b>${esc(g.name)}</b><span>${g.players.length} joueurs · ${g.matches.filter(m => m.sa !== null).length}/${g.matches.length} matchs</span></div><table class="group-table"><thead><tr><th>JOUEUR</th><th>MJ</th><th>V</th><th>PTS</th></tr></thead><tbody>${stats(g).map(s => `<tr><td>${esc(s.name)}</td><td>${s.played}</td><td>${s.wins}</td><td><b>${s.points}</b></td></tr>`).join('')}</tbody></table><div class="match-list">${g.matches.map((m, mi) => `<div class="match-row"><span class="home">${esc(m.a)}</span><div class="score-edit"><input type="number" min="0" max="9" aria-label="Sets ${esc(m.a)}" data-gscore="${gi}-${mi}-a" value="${m.sa ?? ''}" placeholder="–"><b>:</b><input type="number" min="0" max="9" aria-label="Sets ${esc(m.b)}" data-gscore="${gi}-${mi}-b" value="${m.sb ?? ''}" placeholder="–"><button data-save-score="${gi}-${mi}">OK</button></div><span class="away">${esc(m.b)}</span></div>`).join('')}</div></article>`).join('') + '</div>';
        $$('[data-save-score]').forEach(b => b.onclick = () => { let [g, m] = b.dataset.saveScore.split('-').map(Number); saveGroupScore(g, m) })
    }
    function renderStandings() {
        let el = $('#standingsContainer'); if (!state.groups.length) { el.innerHTML = '<p class="empty-state">Les classements apparaîtront après la génération des poules.</p>'; return }
        el.innerHTML = '<div class="standing-wrap">' + state.groups.map(g => `<article class="standing-card"><h4>${esc(g.name)} · Classement</h4><table class="standing-table"><thead><tr><th>#</th><th>JOUEUR</th><th>MJ</th><th>V</th><th>SETS</th><th>PTS</th></tr></thead><tbody>${stats(g).map((s, i) => `<tr><td>${i + 1}</td><td>${esc(s.name)}</td><td>${s.played}</td><td>${s.wins}</td><td>${s.setsFor}:${s.setsAgainst}</td><td class="${i < state.qualifiers ? 'qualified' : ''}">${s.points}</td></tr>`).join('')}</tbody></table></article>`).join('') + '</div>'
    }
    function nextPow2(n) { let p = 1; while (p < n) p *= 2; return p }
    function genKnockout() {
        if (state.players.length < 2) { alert('Inscrivez au moins 2 joueurs.'); return } let entrants;
        if (state.format === 'groups') { if (!state.groups.length) { alert('Générez d’abord les poules.'); return } let unfinished = state.groups.some(g => g.matches.some(m => m.sa === null)); if (unfinished) { alert('Saisissez tous les scores des poules avant de créer le tableau final.'); return } entrants = state.groups.flatMap(g => stats(g).slice(0, state.qualifiers).map((s, i) => ({ ...s, group: g.name, rank: i + 1 }))) }
        else entrants = state.players.map(name => ({ name, group: '', rank: 0 }));
        if (entrants.length < 2) { alert('Pas assez de joueurs qualifiés.'); return }
        let size = nextPow2(entrants.length), seeds = [...entrants]; if (state.format === 'groups') { seeds.sort((a, b) => a.rank - b.rank || b.points - a.points || b.diff - a.diff) } else seeds.sort(() => Math.random() - .5);
        let slots = Array(size).fill(null); seeds.forEach((s, i) => slots[i] = s.name);
        let pairs = []; for (let i = 0; i < size / 2; i++) { let a = slots[i], b = slots[size - 1 - i]; pairs.push({ a, b, sa: null, sb: null, winner: a && !b ? a : null }) }
        state.finals = { rounds: [pairs] }; advanceByes(); save(); setTab('finals')
    }
    $('#generateFinals').onclick = genKnockout;
    function advanceByes() {
        if (!state.finals) return; let rounds = state.finals.rounds; for (let r = 0; r < rounds.length; r++) {
            let matches = rounds[r]; if (matches.length === 1) continue; let next = rounds[r + 1]; if (!next) { next = Array.from({ length: Math.ceil(matches.length / 2) }, () => ({ a: null, b: null, sa: null, sb: null, winner: null })); rounds.push(next) }
            for (let j = 0; j < next.length; j++) { let left = matches[j * 2], right = matches[j * 2 + 1]; let leftDone = !!left && (!!left.winner || (!left.a && !left.b)); let rightDone = !!right && (!!right.winner || (!right.a && !right.b)); if (leftDone && rightDone) { let a = left.winner || null, b = right.winner || null, match = next[j]; if (match.a !== a || match.b !== b) { match.a = a; match.b = b; match.sa = null; match.sb = null; match.winner = null } if (a && !b) match.winner = a; else if (b && !a) match.winner = b; else if (a && b) match.winner = null } }
        }
    }
    function scoreFinal(r, m) { let x = state.finals.rounds[r][m], a = Number($(`[data-fscore="${r}-${m}-a"]`).value), b = Number($(`[data-fscore="${r}-${m}-b"]`).value); if (!x.a || !x.b) { alert('Cette rencontre ne peut pas être jouée.'); return } if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a === b) { alert('Saisissez deux scores entiers différents.'); return } x.sa = a; x.sb = b; x.winner = a > b ? x.a : x.b; advanceByes(); save() }
    function renderFinals() {
        let el = $('#finalsContainer'); if (!state.finals) { el.innerHTML = '<p class="empty-state">Terminez les rencontres de poule puis créez le tableau final.</p>'; return }
        let names = ['Seizièmes de finale', 'Huitièmes de finale', 'Quarts de finale', 'Demi-finales', 'Finale']; let rounds = state.finals.rounds; el.innerHTML = '<div class="finals-grid">' + rounds.map((round, ri) => `<article class="round-card"><h4>${names[Math.max(0, Math.min(names.length - 1, names.length - rounds.length + ri))] || 'Tour ' + (ri + 1)}</h4>${round.map((m, mi) => `<div class="final-match"><small>RENCONTRE ${mi + 1}</small>${['a', 'b'].map(side => `<div class="final-player ${m.winner === m[side] ? 'winner' : ''}"><span>${esc(m[side] || 'À déterminer')}</span><input type="number" min="0" max="9" data-fscore="${ri}-${mi}-${side}" value="${m[side === 'a' ? 'sa' : 'sb'] ?? ''}" ${!m.a || !m.b || m.winner ? 'disabled' : ''}></div>`).join('')}<button data-final-save="${ri}-${mi}" ${!m.a || !m.b || m.winner ? 'disabled' : ''}>Valider le score</button></div>`).join('')}</article>`).join('') + '</div>';
        $$('[data-final-save]').forEach(b => b.onclick = () => { let [r, m] = b.dataset.finalSave.split('-').map(Number); scoreFinal(r, m) });
        let last = rounds[rounds.length - 1]?.[0]; if (last?.winner) el.innerHTML += '<div class="champion"><small>VAINQUEUR DU TOURNOI</small><strong>🏆 ' + esc(last.winner) + '</strong></div>'
    }
    function demo() { state = { name: 'Open Créamaxx — Démonstration', date: new Date().toISOString().slice(0, 10), format: 'groups', groupSize: 4, qualifiers: 2, players: ['Alex Martin', 'Camille Durand', 'Lucas Petit', 'Lina Bernard', 'Hugo Moreau', 'Sarah Leroy', 'Noah Garcia', 'Emma Robert', 'Tom Simon', 'Jade Michel', 'Ethan Laurent', 'Chloé David'], groups: [], finals: null }; let arr = [...state.players]; for (let i = 0; i < arr.length; i += 4) { let p = arr.slice(i, i + 4), g = { name: 'Poule ' + String.fromCharCode(65 + i / 4), players: p, matches: matchesFor(p) }; g.matches.forEach((m, j) => { m.sa = (j % 3) + 1; m.sb = j % 2 }); state.groups.push(g) } save(); setTab('groups') }
    $('#demoTournament').onclick = demo;
    $('#newTournament').onclick = () => { if (!confirm('Créer un nouveau tournoi ? Les données actuelles seront remplacées.')) return; state = { name: 'Nouveau tournoi', date: '', format: 'groups', groupSize: 4, qualifiers: 2, players: [], groups: [], finals: null }; save(); setTab('setup') };
    $('#exportCsv').onclick = () => { let rows = [['Poule', 'Rang', 'Joueur', 'Matchs joués', 'Victoires', 'Sets gagnés', 'Sets perdus', 'Points']]; state.groups.forEach(g => stats(g).forEach((s, i) => rows.push([g.name, i + 1, s.name, s.played, s.wins, s.setsFor, s.setsAgainst, s.points]))); if (state.finals) state.finals.rounds.forEach((r, i) => r.forEach(m => rows.push(['Tableau final', 'Tour ' + (i + 1), m.a + ' / ' + m.b, '', m.winner || '', m.sa ?? '', m.sb ?? '', '']))); let csv = '\ufeff' + rows.map(r => r.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(';')).join('\r\n'); let a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = 'resultats-tournoi.csv'; a.click(); URL.revokeObjectURL(a.href) };
    $('#printTournament').onclick = () => window.print();
    load(); render();
})();