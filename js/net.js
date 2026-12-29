// ===== Ascent Arena — online play (client) =====
// Loaded last. In an online match the server runs the game; this file sends the player's input and button presses,
// and shows the world the server sends back. Matches against AI never touch this file's code paths.
//
// The server address defaults to the page's own host. A phone app that loads the game from local files sets
// window.AA_SERVER = 'https://your-domain' before this script.
{
const $ = id => document.getElementById(id), esc = s => uiEsc(s);
const SERVER = (window.AA_SERVER || (location.protocol.startsWith('http') ? location.origin : '')).replace(/\/$/, '');
const SNAP_MS = 50;   // the server sends 20 updates a second

const NET = window.NET = {ws: null, code: null, pid: null, room: null, cat: null, you: 0, spectate: false, err: '',
  U: new Map(), T: {}, serverT: 0, snapAt: 0, gap: SNAP_MS, started: false, wantFull: false, retry: 0, lockSent: null, inSent: '', inAt: 0, pingMs: 0, seen: {}};
for (const k of ['p', 'fd', 'tr', 'wl', 'ar', 'ul', 'cp', 'rn', 'sh']) NET.T[k] = new Map();
const store = {get: (k, d) => { try { const v = localStorage.getItem('aa_' + k); return v == null ? d : v } catch (e) { return d } }, set: (k, v) => { try { localStorage.setItem('aa_' + k, v) } catch (e) {} }};
// online, the server only keeps a skin the signed-in account owns; unsigned players send Classic
function onlineSkin(hero) {
  if (!(window.ACCOUNT && ACCOUNT.token && ACCOUNT.profile && ACCOUNT.profile.skins)) return 'classic';
  const S = ACCOUNT.profile.skins, own = Array.isArray(S.own) ? S.own : [];
  const local = typeof HERO_SKINS === 'object' ? HERO_SKINS.equipped(hero) : 'classic';
  if (local && local !== 'classic' && own.includes(hero + '.' + local)) return local;
  const eq = S.eq && S.eq[hero];
  return eq && own.includes(hero + '.' + eq) ? eq : 'classic';
}

// ---------- connection ----------
function send(o) { if (NET.ws && NET.ws.readyState === 1) NET.ws.send(JSON.stringify(o)) }
function connect(first) {
  if (!SERVER) { NET.err = 'Online play needs the game server. Open the game from its web address.'; return renderOnline() }
  if (NET.ws) { try { NET.ws.onclose = null; NET.ws.close() } catch (e) {} }
  const ws = new WebSocket(SERVER.replace(/^http/, 'ws') + '/ws'); NET.ws = ws;
  ws.onopen = () => { NET.retry = 0; NET.err = ''; if (window.ACCOUNT) ACCOUNT.onOpen(send); first(ws) };   // signed in: say so first (js/account.js)
  ws.onmessage = e => { let m; try { m = JSON.parse(e.data) } catch (x) { return } onMsg(m) };
  ws.onclose = ev => {
    if (NET.ws !== ws) return; NET.ws = null;
    if (ev.code === 4000) { NET.err = 'This room is open in another tab.'; NET.code = null; return renderOnline() }
    if (!NET.code) { if (window.ACCOUNT) ACCOUNT.queue = null; return renderOnline() }
    // try again, and take the hero back if a match is on
    NET.retry++; if (NET.retry > 8) { NET.err = 'Lost the connection to the server.'; if (G.net) UI.banner('Connection lost'); return renderOnline() }
    if (G.net && G.running) UI.flash('Reconnecting…'); NET.err = 'Reconnecting…'; renderOnline();
    setTimeout(() => { if (NET.code && !NET.ws) connect(w => send({t: 'join', code: NET.code, pid: NET.pid, name: myName()})) }, Math.min(5000, 500 * NET.retry));
  };
  ws.onerror = () => { if (!NET.code) { NET.err = 'Could not reach the game server.'; renderOnline() } };
}
const myName = () => store.get('name', '') || 'Player';
function onMsg(m) {
  switch (m.t) {
    case 'joined': NET.code = m.code; NET.pid = m.pid; NET.cat = m.catalog; store.set('pid_' + m.code, m.pid); setRoomUrl(m.code); stopLoad(); return;   // a rejoin loads again
    case 'room': NET.room = m; NET.roomAt = performance.now(); if (!G.net || !G.running) { phase(); renderOnline() } return;
    case 'err': if (m.code === 'noroom') { NET.code = null; NET.room = null; setRoomUrl(null) } NET.err = m.m; if (G.net && G.running) UI.flash(m.m); else renderOnline(); return;
    case 'start': return beginMatch(m);
    case 's': return onSnap(m);
    case 'pong': NET.pingMs = Math.round(performance.now() - m.c); return;
    case 'auth': case 'rq': case 'ranked': if (window.ACCOUNT) ACCOUNT.onMsg(m); return;   // accounts and ranked: js/account.js
    case 'fr': case 'pt': case 'chat': if (window.SOCIAL) SOCIAL.onMsg(m); return;   // friends, parties and chat: js/social.js
    case 'ff': case 'fp': if (window.FAIRPLAY && FAIRPLAY.onMsg) FAIRPLAY.onMsg(m); return;   // surrender votes, honor and reports: js/fairplayui.js
  }
}
setInterval(() => { if (NET.ws && NET.code) send({t: 'ping', c: performance.now()}) }, 3000);
NET.send = send; NET.connect = connect;   // also used by the tests
function setRoomUrl(code) { try { const u = new URL(location.href); if (code) u.searchParams.set('room', code); else u.searchParams.delete('room'); history.replaceState(null, '', u) } catch (e) {} }
// inside the iOS app the page lives at capacitor://localhost, so a shared link points at the server instead
const roomLink = () => { const u = new URL(/^https?:$/.test(location.protocol) ? location.href : SERVER + '/'); u.search = ''; u.hash = ''; u.searchParams.set('room', NET.code); return u.toString() };
function leaveRoom() { send({t: 'leave'}); NET.code = null; NET.room = null; NET.err = ''; if (NET.ws) { const w = NET.ws; NET.ws = null; w.onclose = null; w.close() } setRoomUrl(null); endNet() }
function endNet() { G.net = false; NET.started = false; NET.U.clear(); for (const k in NET.T) NET.T[k].clear(); clearWallRocks() }

// ---------- before the match: the loading screen (prematch.js draws it) ----------
// When heroes lock the room goes to 'loading'. This device loads the heroes' art, then tells the server it is
// ready; the server starts the match for everyone once all are ready, or after a time limit.
function stopLoad() { if (NET.loadStop) NET.loadStop(); NET.loadStop = null; NET.loading = false; NET.loadPct = 0 }
function phase() {
  const R = NET.room; if (!R) return;
  const mine = R.players.find(p => p.pid === NET.pid) || {}, seated = mine.team === 0 || mine.team === 1;
  if (R.state !== 'loading') {
    if (NET.loading) stopLoad();
    // the room went back to the lobby from the loading screen (everyone else left): show the room again
    if (window.PM && !$('loading').hidden && !NET.started && (R.state === 'lobby' || R.state === 'select')) uiShow('online');
    return;
  }
  if (!NET.loading) {
    NET.loading = true; NET.loadPct = 0;
    const done = () => { NET.loadPct = 1; NET.loadStop = null; if (seated && NET.room && NET.room.state === 'loading') send({t: 'ready'}); if (window.PM && NET.room && NET.room.state === 'loading') PM.renderOnline(NET.room, NET.pid, 1) };
    if (window.PM && PM.preload) NET.loadStop = PM.preload(R.players.map(p => p.hero).filter(Boolean), pct => { NET.loadPct = pct; if (NET.room && NET.room.state === 'loading' && !NET.started) PM.renderOnline(NET.room, NET.pid, pct) }, done);
    else done();
  }
  if (window.PM && !NET.started) PM.renderOnline(R, NET.pid, NET.loadPct);
}

// ---------- the online room screen ----------
const SCR = window.SCREENS; if (SCR && !SCR.includes('online')) SCR.push('online');
function showOnline() { uiShow('online'); renderOnline() }
window.showOnline = showOnline;
window.renderOnlineNow = () => renderOnline();
function spellPair(me) {
  const a = me && me.spells && me.spells[0] || me && me.spell || 'flicker';
  let b = me && me.spells && me.spells[1] || (a === 'heal' ? 'flicker' : 'heal');
  if (b === a) b = a === 'heal' ? 'flicker' : 'heal';
  return [a, b];
}
// two small spell slots; each opens the picker sheet (js/fields.js)
function spellRows(me, C) {
  const cur = spellPair(me);
  return [0, 1].map(slot => FLD.spellSlot(slot, slot ? 'C' : 'F', SPELLS[cur[slot]] ? SPELLS[cur[slot]].n : cur[slot], `data-on="spslot" data-slot="${slot}"`)).join('');
}
// put spell v in slot; the other slot takes the old one if v was there
function nextSpells(me, slot, v) {
  const cur = spellPair(me), other = slot ^ 1;
  if (cur[other] === v) cur[other] = cur[slot];
  cur[slot] = v;
  if (cur[0] === cur[1]) cur[other] = v === 'heal' ? 'flicker' : 'heal';
  return cur;
}
// the rune page goes with a team or hero pick, so the server always has the one picked on this device
const withRunes = m => (typeof RP !== 'undefined' ? Object.assign(m, {runes: RP.payload()}) : m);
function renderOnline() { drawOnline(); if (window.SOCIAL) SOCIAL.render() }   // the Friends card and chat: js/social.js
function drawOnline() {
  const el = $('onBody'); if (!el || $('online').hidden) return;
  const R = NET.room, err = NET.err ? `<p class="onErr">${esc(NET.err)}</p>` : '';
  if (!R || !NET.code) {
    el.innerHTML = `${err}${window.ACCOUNT ? ACCOUNT.card() : ''}<div class="onCard"><label>Your name<input id="onName" maxlength="16" value="${esc(store.get('name', ''))}" placeholder="Player"></label>
      <button class="cta" data-on="quick">Quick match</button><small>Puts you in an open lobby with other players, or starts one. The match starts on a short countdown, and AI heroes fill the empty seats.</small></div>
      <div class="onCard"><button class="back" data-on="create">Create a lobby</button><small>Your own lobby with a link to send to friends. You choose whether quick match players can join too.</small></div>
      <div class="onCard"><label>Room code<input id="onCode" maxlength="5" autocapitalize="characters" placeholder="ABCDE"></label><button class="back" data-on="join">Join</button></div>`;
    return;
  }
  const me = R.players.find(p => p.pid === NET.pid) || {}, host = R.host === NET.pid, C = NET.cat || {heroes: Object.keys(HEROES), spells: Object.keys(SPELLS)};
  const taken = new Set(R.players.filter(p => p.pid !== NET.pid && p.hero).map(p => p.hero)), O = R.opts;
  const team = t => { const ps = R.players.filter(p => p.team === t), ai = Math.max(0, R.size - ps.length);
    return `<div class="onTeam t${t}"><h3>${t ? 'Red team' : 'Blue team'} <small>${ps.length} of ${R.size}</small></h3>${ps.map(p => `<div class="onP${p.pid === NET.pid ? ' you' : ''}${p.online ? '' : ' off'}">${p.hero ? `<span class="onA">${portrait(HEROES[p.hero])}</span>` : '<span class="onA none">?</span>'}<b>${esc(p.name)}${p.pid === R.host && !R.ranked ? ' <small>host</small>' : ''}${p.rank ? ` <small class="acRank">${esc(p.rank)}</small>` : ''}</b><small>${p.hero ? esc(HEROES[p.hero].name) : 'Picking…'}${p.lane ? ' · ' + esc(LANE_N[p.lane] || '') : ''}${R.state === 'select' ? (p.locked ? ' · <span class="lk">Locked in</span>' : p.online ? '' : ' · Offline') : ''}</small></div>`).join('')}
      ${ai ? `<div class="onP ai"><span class="onA none">AI</span><small>${ai} AI hero${ai > 1 ? 'es' : ''}</small></div>` : ''}${me.team !== t && R.state === 'lobby' && !R.ranked ? `<button class="back" data-on="team" data-v="${t}">Join ${t ? 'red' : 'blue'}</button>` : ''}</div>` };
  const watchers = R.players.filter(p => p.team !== 0 && p.team !== 1);
  const pubSel = host && R.state === 'lobby' && !R.ranked ? FLD.sel('Quick match players can join', 'data-onsel="pub"', [[true, 'Yes'], [false, 'No, friends only']], !!R.pub, 'wide') : '';
  const osel = (lab, key, vals, fmt) => FLD.sel(lab, `data-onsel="opt" data-k="${key}"`, vals.map(v => [v, fmt ? fmt(v) : v]), O[key]);
  const opts = host && R.state === 'lobby' && !R.ranked ? `${C.modes ? FLD.seg('Game mode', C.modes.map(k => [k, MODES[k].n]), O.mode, k => `data-on="opt" data-k="mode" data-v="${k}"`, 'modeseg') : ''}
    <div class="fgrid">${osel('AI difficulty', 'diff', ['easy', 'normal', 'hard'], v => v[0].toUpperCase() + v.slice(1))}${osel('Map', 'theme', ['summer', 'snow'], v => v === 'snow' ? 'Winter' : 'Summer')}
    ${O.mode === 'custom' ? osel('Team size', 'size', [1, 2, 3, 4, 5], v => v + 'v' + v) + osel('Lanes', 'lanes', [1, 2, 3, 4], v => v + (v > 1 ? ' lanes' : ' lane')) + osel('Fog of war', 'fog', [true, false], v => v ? 'On' : 'Off') + osel('Day and night', 'night', [true, false], v => v ? 'On' : 'Off') + osel('Game speed', 'speed', [1, 1.5, 2], v => v + 'x') : ''}
    ${pubSel}</div>`
    : `<p class="onMode">${esc((MODES[O.mode] || MODES.classic).n)} · AI ${esc(O.diff)}${O.mode === 'custom' ? ` · ${O.size}v${O.size}, ${O.lanes} lane${O.lanes > 1 ? 's' : ''}` : ''}</p>`;
  const seated = me.team === 0 || me.team === 1;
  // read the countdown before the hero grid, so the text matches the moment the room arrived
  const cdNow = cdText();
  const picking = R.state === 'select', locked = picking && me.locked;
  const lockRow = picking ? `<p class="onMode onCdRow onLockRow"><b id="onLockCd"${R.lockIn <= 5000 ? ' class="hot"' : ''}>${lockText()}</b>${seated ? (locked ? 'Locked in. Waiting for the other players.' : 'Pick your hero and lock in. When the time runs out, your pick locks in, or you get a free hero.') : 'Players are locking in their heroes.'}</p>` : '';
  const pick = seated && (R.state === 'lobby' || picking) ? `<h2 class="onH">Your hero</h2><div class="fgrid">${FLD.sel('Position', 'data-onsel="lane"', R.lanes.map(l => [l, LANE_N[l] || l]), me.lane || R.lanes[0])}
    ${spellRows(me, C)}${window.rpLobbyHTML ? rpLobbyHTML(me.hero) : ''}</div>
    <div class="hgrid onGrid">${C.heroes.map(k => { const h = HEROES[k]; return `<button class="hc${me.hero === k ? ' sel' : ''}${taken.has(k) ? ' taken' : ''}${locked && me.hero !== k ? ' lockedpick' : ''}" data-on="hero" data-v="${k}" ${taken.has(k) || locked ? 'disabled' : ''} style="--rc:${ROLE[h.role].c}">${heroCardInner(h)}</button>` }).join('')}</div>` : '';
  const ready = R.players.filter(p => p.online && (p.team === 0 || p.team === 1));
  // starting opens the hero pick, where everyone gets time to pick and lock in
  const blocked = !ready.length ? 'Join a team to start' : '';
  const cd = R.state === 'lobby' && R.startIn ? `<p class="onMode onCdRow"><b id="onCd">${cdNow}</b> ${R.size * 2 - R.players.filter(p => p.team === 0 || p.team === 1).length > 0 ? 'Empty seats are played by AI.' : 'Every seat is taken.'}</p>` : '';
  const pubRow = R.state !== 'lobby' && !(R.ranked && R.state === 'select') ? '' : R.ranked ? `<p class="onMode"><b>Ranked match, ${R.size}v${R.size}.</b> ${R.state === 'lobby' ? 'The hero pick starts once everyone has arrived. ' : ''}Leaving before heroes lock in calls the match off for everyone and keeps you out of ranked for 5 minutes.</p>` : host ? ''
    : `<p class="onMode">${R.pub ? 'Open lobby: players looking for a quick match are placed here.' : 'Friends-only lobby: people join with the link.'}</p>`;
  const myHero = me.hero && HEROES[me.hero];
  const foot = R.state === 'match' ? (R.ranked ? '<button class="cta" data-on="watch">Back to the match</button>' : `<p class="onMode">A match is being played in this room. You can watch it, and you will be in the next one.</p><button class="cta" data-on="watch">Watch</button>`)
    : R.state === 'loading' ? `<p class="onMode">Heroes are locked in. Loading the match…</p>`
    : picking ? (seated && !locked ? `<button class="cta" data-on="lock" ${myHero ? '' : 'disabled'}>${myHero ? 'Lock in ' + esc(myHero.name) : 'Pick a hero to lock in'}</button>` : '')
    : R.ranked ? '<p class="onMode">The hero pick starts once everyone is here. You can pick a hero now if you like.</p>'
    : host ? `${R.startIn ? '<button class="back" data-on="wait">More time</button>' : ''}<button class="cta" data-on="start" ${blocked ? 'disabled' : ''}>${blocked || (R.startIn ? 'Start now' : 'Start match')}</button>`
    : `<p class="onMode">${R.startIn ? 'Pick a hero now if you like. Everyone gets time to lock in before the match.' : blocked || 'Waiting for the host to start'}</p>`;
  el.innerHTML = `${err}<div class="onShare"${R.ranked ? ' hidden' : ''}><div><small>Room</small><b>${esc(R.code)}</b></div><input readonly value="${esc(roomLink())}" aria-label="Room link"><button class="back" data-on="copy">Copy link</button>${navigator.share ? '<button class="back" data-on="share">Share</button>' : ''}${NET.pingMs ? `<small>${NET.pingMs} ms</small>` : ''}</div>
    ${pubRow}${cd}${lockRow}${opts}<div class="onTeams">${team(0)}${team(1)}</div>${watchers.length ? `<p class="onMode">Watching: ${watchers.map(p => esc(p.name)).join(', ')}</p>` : ''}${seated || R.state !== 'lobby' ? '' : '<p class="onMode">Pick a team to play.</p>'}
    ${pick}<div class="dfoot onFoot">${seated && R.state === 'lobby' && !R.ranked ? `<button class="back" data-on="team" data-v="-1">Watch instead</button>` : ''}${foot}</div>`;
}
// the countdown of an open lobby, from the server's last word on it
function cdText() { const R = NET.room; if (!R || !R.startIn) return ''; const s = Math.max(0, Math.ceil((R.startIn - (performance.now() - NET.roomAt)) / 1000)); return s ? 'Match starts in ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + '.' : 'Starting…' }
// the hero lock-in countdown
function lockText() { const R = NET.room; if (!R || R.state !== 'select') return ''; return 'Heroes lock in ' + PMmmss(R.lockIn - (performance.now() - NET.roomAt)) }
const PMmmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0') };
setInterval(() => {
  const e = $('onCd'); if (e && !$('online').hidden) e.textContent = cdText();
  const l = $('onLockCd'); if (l && !$('online').hidden) { l.textContent = lockText(); const R = NET.room; if (l.classList && R) l.classList.toggle('hot', R.lockIn - (performance.now() - NET.roomAt) <= 5000) }
  const f = $('ldFoot'), R = NET.room; if (f && window.PM && R && R.state === 'loading' && $('loading') && !$('loading').hidden) f.textContent = PM.loadFoot(R, performance.now() - NET.roomAt);
}, 250);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-on]'); if (!b || !b.closest('#online')) return;
  const k = b.dataset.on, v = b.dataset.v, R = NET.room;
  if (k === 'create' || k === 'join' || k === 'quick') {
    const n = ($('onName') && $('onName').value.trim()) || store.get('name', ''); store.set('name', n);
    const code = k === 'join' ? ($('onCode').value || '').trim().toUpperCase() : null;
    if (k === 'join' && code.length < 4) { NET.err = 'Type the room code from the link.'; return renderOnline() }
    NET.err = ''; connect(() => send(k !== 'join' ? {t: k, name: n} : {t: 'join', code, name: n, pid: store.get('pid_' + code, null)}));
  }
  else if (k === 'team') send(withRunes({t: 'pick', team: +v}));
  else if (k === 'hero') send(withRunes({t: 'pick', hero: v, skin: onlineSkin(v), lane: (R && R.players.find(p => p.pid === NET.pid) || {}).lane || R.lanes[0]}));
  else if (k === 'lane') send({t: 'pick', lane: v});
  else if (k === 'runes' && window.rpPick) send({t: 'pick', runes: rpPick(v)});
  else if (k === 'spell') { const cur = nextSpells(R.players.find(p => p.pid === NET.pid), b.dataset.slot === '1' ? 1 : 0, v); send({t: 'pick', spells: cur, spell: cur[0]}) }
  else if (k === 'spslot') {
    const slot = b.dataset.slot === '1' ? 1 : 0, keys = (NET.cat && NET.cat.spells) || Object.keys(SPELLS);
    let pair = spellPair(R.players.find(p => p.pid === NET.pid));
    FLD.spellSheet({title: `Spell ${slot + 1} · ${slot ? 'C' : 'F'} key`, spells: SPELLS, keys, cur: pair[slot], other: pair[slot ^ 1],
      onPick: kk => { pair = nextSpells({spells: pair}, slot, kk); send({t: 'pick', spells: pair, spell: pair[0]}); return [pair[slot], pair[slot ^ 1]] }});
  }
  else if (k === 'opt') send({t: 'opts', opts: {[b.dataset.k]: v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v}});
  else if (k === 'start') send({t: 'start'});
  else if (k === 'lock') send({t: 'lock'});
  else if (k === 'wait') send({t: 'wait'});
  else if (k === 'pub') send({t: 'opts', opts: {pub: v === 'true'}});
  else if (k === 'watch') { if (NET.started) enterMatch(); else send({t: 'join', code: NET.code, pid: NET.pid, name: myName()}) }
  else if (k === 'copy') { const i = b.parentNode.querySelector('input'); i.select(); (navigator.clipboard ? navigator.clipboard.writeText(roomLink()) : Promise.reject()).then(() => { b.textContent = 'Copied' }, () => { document.execCommand && document.execCommand('copy'); b.textContent = 'Copied' }) }
  else if (k === 'share') navigator.share({title: 'Ascent Arena', text: 'Join my Ascent Arena room', url: roomLink()}).catch(() => {});
});
// the room's dropdowns (js/fields.js): options for the host, and your lane and rune page
document.addEventListener('change', e => {
  const s = e.target && e.target.closest && e.target.closest('[data-onsel]'); if (!s || !s.closest('#online')) return;
  const k = s.dataset.onsel, v = s.value;
  if (k === 'opt') send({t: 'opts', opts: {[s.dataset.k]: FLD.parse(v)}});
  else if (k === 'pub') send({t: 'opts', opts: {pub: v === 'true'}});
  else if (k === 'lane') send({t: 'pick', lane: v});
  else if (k === 'runes' && window.rpPick) send({t: 'pick', runes: rpPick(v)});
});
$('onBack').addEventListener('click', () => { leaveRoom(); uiShow('lobby') });
$('onlineB').addEventListener('click', () => { NET.err = ''; showOnline() });
// after a match, the result screen leads back to the room instead of the lobby
document.addEventListener('click', e => { const b = e.target.closest('#again,#ovAgain,#quit'); if (!b || !(NET.code || NET.afterRanked)) return;
  e.stopImmediatePropagation(); e.preventDefault(); NET.afterRanked = false;
  if (b.id === 'quit') { leaveRoom(); G.running = false; uiShow('lobby'); return }
  endNet(); G.running = false; showOnline() }, true);

// ---------- the match ----------
function beginMatch(m) {
  NET.U.clear(); for (const k in NET.T) NET.T[k].clear(); clearWallRocks();
  NET.you = m.you || 0; NET.spectate = !NET.you; NET.started = false; NET.opts = m.opts; NET.wantFull = true;
  stopLoad();
  // a watcher goes from the loading screen back to the room, where Watch opens the match
  if (NET.spectate && window.PM && !$('loading').hidden) showOnline();
  if (typeof closeShop === 'function' && !$('shop').hidden) closeShop();
  Object.assign(G, {units: [], projs: [], fx: [], timers: [], fields: [], camps: [], runes: [], parts: [], pings: [], traps: [], walls: [], arenas: [], shards: [], eggBits: [0, 0], seal: [0, 0], colT: [0, 0], eggT: 0, eggStall: 0, eggOn: 0, T: 0, kills: [0, 0], net: true, running: false, paused: false, hitstop: 0, mode: 'classic'});
  if (ENV.theme !== m.opts.theme) ENV.theme = m.opts.theme;
}
function enterMatch() {
  if (!NET.started) return;
  if (!G.me) return;
  G.running = true; G.paused = false; G.shown = true;
  for (let i = 0; i < 3; i++) { const s = G.me.H.sk[i]; $('b' + i).querySelector('span').textContent = s.n }
  uiShow(null); uiHudNow(); UI.hudPts(); Snd.music && Snd.music('battle');
  UI.banner(NET.spectate ? 'Watching ' + G.me.H.name : 'Take ' + (LANE_N[G.me.lane] || 'your lane').toLowerCase() + '. Buy your first item.');
}

// decode one value from the server: {$u:n} is a unit, {$s:[…]} a set
const U = n => NET.U.get(n) || null;
function dec(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(dec);
  if ('$u' in v) return U(v.$u);
  if ('$s' in v) return new Set(v.$s);
  const o = {}; for (const k in v) o[k] = dec(v[k]); return o;
}
const NOW = () => performance.now();
// positions glide from where they are shown to where the server says, over one update
function setPos(o, x, y, now, snap) {
  if (x == null) x = o._nx1 ?? o.x; if (y == null) y = o._ny1 ?? o.y;
  if (snap || o.x == null || Math.hypot(x - o.x, y - o.y) > 140) { o.x = o._nx0 = o._nx1 = x; o.y = o._ny0 = o._ny1 = y; o._nt = now; return }
  o._nx0 = o.x; o._ny0 = o.y; o._nx1 = x; o._ny1 = y; o._nt = now;
}
function applyRec(o, rec, now, fresh) {
  let x = null, y = null;
  for (const k in rec) { const v = rec[k];
    if (k === 'x') x = v; else if (k === 'y') y = v;
    else if (k === 'items') o.items = (v || []).map(([id, tier, spent]) => { const it = Object.create(IT[id] || {}); it.tier = tier; it.spent = spent; return it });
    else if (v === null) o[k] = null;
    else o[k] = dec(v);
  }
  if (o.key && !o.H) o.H = HEROES[o.key];
  if (o.MK && !o.M) o.M = MON[o.MK];
  if (x != null || y != null) setPos(o, x, y, now, fresh);
}
function applyUnits(t, now) {
  if (!t) return;
  for (const n in t.c) if (!NET.U.has(+n)) NET.U.set(+n, {_new: 1});
  for (const n in t.c) { const o = NET.U.get(+n); applyRec(o, t.c[n], now, o._new); if (o._new) { delete o._new; o.mv = o.mv || false } }
}
const TABLE_TO_G = {p: 'projs', fd: 'fields', tr: 'traps', wl: 'walls', ar: 'arenas', ul: 'ults', cp: 'camps', rn: 'runes', sh: 'shards'};
function applyTable(k, t, now) {
  const M = NET.T[k]; if (!t) return false;
  for (const n in t.c) { let o = M.get(+n); const fresh = !o; if (!o) { o = {}; M.set(+n, o) } applyRec(o, t.c[n], now, fresh) }
  for (const n of t.rm) M.delete(n);
  G[TABLE_TO_G[k]] = [...M.values()];
  return true;
}
// walls are temporary rocks: mirror them into ROCKS so they are drawn
let wallRocks = [];
function clearWallRocks() { for (const r of wallRocks) { const i = ROCKS.indexOf(r); if (i >= 0) ROCKS.splice(i, 1) } wallRocks = [] }
function syncWalls() { clearWallRocks(); for (const w of G.walls) for (const r of w.parts || []) { if (!r) continue; ROCKS.push(r); wallRocks.push(r) } }

function onSnap(m) {
  const d = m.s, now = NOW();
  if (d.full) { NET.U.clear(); for (const k in NET.T) NET.T[k].clear(); NET.wantFull = false }
  else if (NET.wantFull) return;   // wait for the full copy
  const me = G.me, before = me && NET.started ? {lv: me.lv, gold: me.gold, pts: me.pts, sp: me.sp, items: (me.items || []).map(i => i.id + i.tier).join(), dead: me.dead} : null;
  if (d.g) { for (const k in d.g) { if (k === 'T') continue; G[k] = dec(d.g[k]) } if ('T' in d.g) NET.serverT = d.g.T }
  if (now - NET.snapAt < 400) NET.gap = NET.gap * .9 + (now - NET.snapAt) * .1;
  NET.snapAt = now;
  applyUnits(d.u, now);
  for (const k in TABLE_TO_G) if (applyTable(k, d[k], now) && k === 'wl') syncWalls();
  if (d.fx) for (const f of d.fx) G.fx.push(dec(f));
  // a player's own view of the moments the server reports
  if (!NET.started && d.full) firstSnap();
  if (NET.started) for (const e of m.e) { NET.seen[Array.isArray(e) ? e[0] : e.e] = (NET.seen[Array.isArray(e) ? e[0] : e.e] || 0) + 1; try { onEvent(e) } catch (x) { console.error(x) } }
  if (d.u) { for (const n of d.u.rm) NET.U.delete(n); if (d.u.rm.length || Object.keys(d.u.c).some(n => !G.units.includes(NET.U.get(+n)))) G.units = [...NET.U.values()] }
  if (before && G.me) {
    const h = G.me;
    if (h.lv > before.lv) { UI.hudPts(); UI.flash('Level ' + h.lv); Snd.play('lvl') }
    else if (h.pts !== before.pts || h.sp !== before.sp) UI.hudPts();
    if (h.gold - before.gold >= 20) { G.fx.push({k: 'num', x: h.x, y: h.y - 46, t: 1, T: 1, txt: '+' + Math.round(h.gold - before.gold) + 'g', col: '#ffcf5a'}); Snd.play('gold', .08) }
    if (!$('shop').hidden && (h.gold !== before.gold || (h.items || []).map(i => i.id + i.tier).join() !== before.items)) renderShop();
    NET.lockSent = h.lock || null;
  }
}
function firstSnap() {
  G.units = [...NET.U.values()];
  const mine = NET.you && U(NET.you);
  G.me = mine || G.units.find(u => u.kind === 'hero' && u.team === 0) || G.units.find(u => u.kind === 'hero');
  if (!G.me) return;
  G.me.recv = G.me.recv || [];
  G.T = NET.serverT; paintGround(); NET.started = true;
  if (!NET.spectate) enterMatch();
}
const who = u => !u ? 'Fountain' : u.kind === 'hero' ? u.H.name : u.kind === 'tower' ? 'Tower' : u.kind === 'minion' ? 'Minions' : u.M ? u.M.n : 'Fountain';
const descObj = d => d ? (d.n && U(d.n)) || {kind: d.kind, team: d.team, core: d.core, M: d.MK ? MON[d.MK] : null, MK: d.MK, key: d.key, H: d.key ? HEROES[d.key] : null, col: d.key ? HEROES[d.key].c1 : '#ccc'} : {kind: 'tower', team: 2};
function onEvent(e) {
  const me = G.me;
  if (Array.isArray(e)) {
    switch (e[0]) {
      case 'h': { const s = U(e[1]), t = U(e[2]), a = e[3], f = e[4]; if (!t) return; const big = f & 4;
        t.hitT = G.T; GFX.onHurt(s, t, a);
        if (t === me || s === me || t.kind === 'hero') G.fx.push({k: 'num', x: t.x + (Math.random() * 16 - 8), y: t.y - t.r - 10, t: big ? 1.1 : .8, T: big ? 1.1 : .8, txt: a, sz: big ? 24 : s === me ? 17 : 15, col: f & 1 ? '#9fd8ff' : t === me ? '#ff9aa4' : big ? '#ffcf5a' : '#fff'});
        if (t === me && a > me.maxHp * .08) shake(4);
        if (near(t.x, t.y)) Snd.play(f & 2 ? 'hit' : 'boom', f & 2 ? .06 : .12);
        if (t === me) { me.recv = me.recv || []; me.recv.push({n: who(s), hero: s && s.kind === 'hero' ? s.key : null, amt: a, T: G.T}); if (me.recv.length > 40) me.recv.shift() }
        return }
      case 'd': { const t = U(e[1]), s = U(e[2]); if (!t) return; t.dead = true; GFX.onDie(t, s);
        if (t.kind === 'tower') { shake(8); Snd.play('tower') }
        if (t.kind === 'hero') { if (t === me) { UI.flash('Slain'); Snd.play('death') } else if (s === me) { UI.banner('You slew ' + t.H.name); Snd.play('kill') } }
        return }
      case 'a': { const u = U(e[1]); if (u) GFX.onAtk(u, U(e[2])); return }
      case 'b': return _burst(e[1], e[2], e[3], e[4], e[5], e[6] || undefined);
      case 'c': { const h = U(e[1]); if (h && near(h.x, h.y)) Snd.play('cast', .08); return }
      case 's': { const h = U(e[1]); if (h && near(h.x, h.y)) Snd.play('spell'); return }
    }
    return;
  }
  switch (e.e) {
    case 'fl': UI.flash(e.s); if (e.snd) Snd.play(e.snd); return;
    case 'bn': return UI.banner(e.s);
    case 'tb': return UI.banner(me && e.t === me.team ? e.a : e.b);
    case 'mb': return UI.banner(U(e.h) === me ? e.a : e.b);
    case 'fd': return UI.feed(descObj(e.k), descObj(e.v), e.shut);
    case 'ch': { const h = U(e.h); if (h) _chat(h, e.m); return }
    case 'pg': return _pingAt(e.x, e.y, e.tm);
    case 'end': if (NET.spectate) { G.me = G.units.find(u => u.kind === 'hero' && u.team === e.t) || G.me } UI.end(!!me && e.t === G.me.team); return;
  }
}

// ---------- every frame in an online match: glide, animate, send input ----------
const _update = update;
update = function (dt) {
  if (!G.net) return _update(dt);
  if (!NET.started) return;
  const now = NOW(), win = Math.max(SNAP_MS, Math.min(150, NET.gap)) * 1.15;
  G.T += dt; const want = NET.serverT + Math.min(.15, (now - NET.snapAt) / 1000) * (G.speedMul || 1);
  if (Math.abs(want - G.T) > .5) G.T = want; else G.T += (want - G.T) * .1;
  const glide = o => { if (o._nt == null) return; const k = Math.min(1, (now - o._nt) / win); o.x = o._nx0 + (o._nx1 - o._nx0) * k; o.y = o._ny0 + (o._ny1 - o._ny0) * k };
  for (const u of G.units) glide(u);
  for (const p of G.projs) glide(p);
  for (const q of G.parts) { q.t -= dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vx *= .9; q.vy = q.vy * .9 + 60 * dt } G.parts = G.parts.filter(q => q.t > 0); G.shk = Math.max(0, G.shk - dt * 20);
  for (const f of G.fx) f.t -= dt; G.fx = G.fx.filter(f => f.t > 0);
  for (let i = GFX.hook0; i < HOOK.update.length; i++) HOOK.update[i](dt);
  sendInput(now);
};
function sendInput(now) {
  if (NET.spectate || !G.me) return;
  const k = input.keys, cl = v => Math.max(-1, Math.min(1, v));
  const i = {t: 'in', mx: +cl(input.joy.x + ((k.d || k.arrowright) ? 1 : 0) - ((k.a || k.arrowleft) ? 1 : 0)).toFixed(2), my: +cl(input.joy.y + ((k.s || k.arrowdown) ? 1 : 0) - ((k.w || k.arrowup) ? 1 : 0)).toFixed(2),
    atk: !!(input.atk || k[' ']), mode: input.mode || null, auto: !!SET.autoAtk};
  const s = JSON.stringify(i);
  if ((s !== NET.inSent && now - NET.inAt > 30) || now - NET.inAt > 500) { send(i); NET.inSent = s; NET.inAt = now }
  const L = G.me.lock && !G.me.lock.dead ? G.me.lock : null;
  if (L !== NET.lockSent) { NET.lockSent = L; if (L) send({t: 'act', a: 'lock', n: [...NET.U].find(([, u]) => u === L)[0]}) }
}

// ---------- buttons in an online match ask the server instead of changing the game here ----------
// Each returns what the button expects to know right away; the server's next update shows the result.
const act = o => { send(Object.assign({t: 'act'}, o)) };
const mine = h => G.net && h === G.me && !NET.spectate;
const wrap = (name, fn) => { const orig = window[name]; window[name] = function (...a) { return G.net ? fn(orig, ...a) : orig.apply(this, a) }; return orig };
wrap('cast', (o, h, i, aim) => { if (!mine(h)) return false; act({a: 'cast', i, aim: aim ? {dx: aim.dx, dy: aim.dy, f: aim.f} : null}); return !h.dead && skReady(h, i) && h.cds[i] <= 0 });
wrap('ultra', (o, h, aim) => { if (!mine(h)) return false; const ok = ultReady(h) && !(h.stunT > 0) && !(h.silT > 0); act({a: 'ultra', aim: aim ? {dx: aim.dx, dy: aim.dy, f: aim.f} : null}); return ok });
wrap('learn', (o, h, i) => { if (!mine(h)) return false; const ok = canLearn(h, i); act({a: 'learn', i}); return ok });
wrap('castSpell', (o, h, dir, slot) => { if (!mine(h)) return false; const s = slot === 1 ? 1 : 0; act({a: 'spell', slot: s, dir: dir || null}); const cds = h.spellCds || [h.spellCd || 0, 0]; return !(cds[s] > 0) && !h.dead });
wrap('towerOrd', (o, by, tw, kind) => { if (!mine(by) || !tw) return false; let n = 0; for (const [id, u] of NET.U) if (u === tw) n = +id; if (!n) return false; act({a: 'ord', n, k: kind}); return towerHot(tw) && ((kind === 'arrows' ? tw.arrows : tw.bombs) > 0) });
wrap('placeWard', (o, h, x, y) => { if (!mine(h)) return false; act({a: 'ward', x, y}); return h.wardCh > 0 });
wrap('useActive', (o, h) => { if (!mine(h)) return false; const a = activeOf(h), ok = !!a && !(((h.actCd || {})[a.id] || 0) > G.T); act({a: 'active'}); return ok });
wrap('buy', (o, h, id) => { if (!mine(h)) return false; const ok = !canBuy(h, IT[id]); act({a: 'buy', id}); return ok });
wrap('upgrade', (o, h, i) => { if (!mine(h)) return false; const ok = !canUp(h, i); act({a: 'up', i}); return ok });
wrap('sell', (o, h, i) => { if (mine(h)) act({a: 'sell', i}) });
wrap('recall', (o, h) => { if (mine(h)) act({a: 'recall'}) });
wrap('train', (o, h, k) => { if (!mine(h)) return false; act({a: 'train', k}); return true });
wrap('quick', (o, k) => { if (NET.spectate) return; act({a: 'quick', k}); $('qwheel').hidden = true });
const _pingAt = wrap('pingAt', (o, x, y) => { if (!NET.spectate) act({a: 'ping', x, y}) });
const _chat = wrap('chat', (o, h, m) => { if (mine(h)) act({a: 'chat', m}) });
const _burst = burst;

// ---------- a room link opens the room ----------
{const code = new URLSearchParams(location.search).get('room');
  if (code && /^[A-Za-z0-9]{4,6}$/.test(code)) { NET.err = ''; showOnline(); const c = code.toUpperCase();
    connect(() => send({t: 'join', code: c, name: myName(), pid: store.get('pid_' + c, null)})) }}
}
