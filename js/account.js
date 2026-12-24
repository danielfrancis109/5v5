// ===== Ascent Arena — player accounts and ranked play (client) =====
// Loaded right after net.js. Adds a card to the Play online screen to sign in or create an account,
// see your rank, look for a ranked match and see the top players. Playing against AI never needs an account.
// The server's API is described in docs/ACCOUNTS.md.
{
const $ = id => document.getElementById(id), esc = s => uiEsc(s);
const SERVER = (window.AA_SERVER || (location.protocol.startsWith('http') ? location.origin : '')).replace(/\/$/, '');
const store = {get: (k, d) => { try { const v = localStorage.getItem('aa_' + k); return v == null ? d : v } catch (e) { return d } },
  set: (k, v) => { try { if (v == null) localStorage.removeItem('aa_' + k); else localStorage.setItem('aa_' + k, v) } catch (e) {} }};

const ACC = window.ACCOUNT = {
  token: store.get('token', null), profile: null, mode: 'signin', busy: false, msg: '', err: '',
  queue: null,          // {since} while looking for a ranked match
  result: null,         // the last ranked result
  board: null,          // the leaderboard, when open
};
try { ACC.profile = JSON.parse(store.get('profile', 'null')) } catch (e) {}

async function api(method, path, body) {
  if (!SERVER) throw new Error('Accounts need the game server. Open the game from its web address.');
  let r;
  try { r = await fetch(SERVER + '/api' + path, {method, headers: Object.assign({'content-type': 'application/json'}, ACC.token ? {authorization: 'Bearer ' + ACC.token} : {}), body: body ? JSON.stringify(body) : undefined}) }
  catch (e) { throw new Error('Could not reach the game server.') }
  const data = r.status === 204 ? null : await r.json().catch(() => null);
  if (!r.ok) { const e = new Error(data && data.message || 'Something went wrong.'); e.code = data && data.error; e.status = r.status; throw e }
  return data;
}
ACC.api = api;
function setSession(token, profile) {
  ACC.token = token; ACC.profile = profile;
  store.set('token', token); store.set('profile', profile ? JSON.stringify(profile) : null);
  if (profile) store.set('name', profile.name);
}
// the server checks the token once on every game connection
ACC.onOpen = send => { if (ACC.token) send({t: 'auth', token: ACC.token}) };
async function refresh() {
  if (!ACC.token) return;
  try { const d = await api('GET', '/me'); ACC.profile = d.profile; store.set('profile', JSON.stringify(d.profile)) }
  catch (e) { if (e.status === 401) { setSession(null, null); ACC.msg = 'Your sign-in ran out. Sign in again.' } }
  rerender();
}
const rerender = () => { if (!NET.code && !$('online').hidden && window.renderOnlineNow) renderOnlineNow() };

// ---------- messages from the game server ----------
ACC.onMsg = m => {
  if (m.t === 'auth') {
    if (!m.ok && ACC.token) { setSession(null, null); ACC.queue = null; ACC.msg = m.m || 'Sign in again.' }
    else if (m.profile) { ACC.profile = m.profile; store.set('profile', JSON.stringify(m.profile)) }
    return rerender();
  }
  if (m.t === 'rq') {
    ACC.queue = m.state === 'queued' ? {since: performance.now() - Math.max(0, Date.now() - (m.since || Date.now()))} : null;
    if (m.m) ACC.err = m.m;
    if (m.state === 'found') { ACC.err = ''; ACC.msg = ''; try { navigator.vibrate && navigator.vibrate(200) } catch (e) {} }
    return rerender();
  }
  if (m.t === 'ranked') {
    if (m.state === 'result') {
      ACC.result = m.change; const c = m.change;
      const line = `Ranked ${c.win ? 'win' : 'loss'}: ${c.delta >= 0 ? '+' : ''}${c.delta} rating. ${c.rank.tier === 'unranked' ? `Placement match ${c.rank.placements} of ${c.rank.of}.` : 'You are ' + c.rank.label + '.'}`;
      const x = $('ovX'); if (x) x.insertAdjacentHTML('beforeend', `<p class="acRes">${esc(line)}</p>`);
      refresh();
      return;
    }
    if (m.state === 'over' || m.state === 'cancelled') {
      NET.code = null; NET.room = null; NET.afterRanked = m.state === 'over';
      try { const u = new URL(location.href); u.searchParams.delete('room'); history.replaceState(null, '', u) } catch (e) {}
      if (m.state === 'cancelled') ACC.msg = m.you ? 'You left the ranked lobby, so ranked opens again for you in 5 minutes.' : 'A player left the lobby, so the match was called off. You keep your place in the queue.';
      if (!G.running) rerender();
    }
  }
};

// ---------- the card on the Play online screen ----------
// honor from teammates (js/fairplayui.js, server/fairplay.js)
const honorLine = h => h && h.total ? `<small class="acHonor">Honored ${h.total} time${h.total === 1 ? '' : 's'}: ${h.team || 0} for teamwork, ${h.calls || 0} for good calls, ${h.gg || 0} for being a good sport.</small>` : '';
const rankBadge = r => r ? `<span class="acRank t-${esc(r.tier)}">${esc(r.label)}</span>` : '';
const clock = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') };
ACC.card = () => {
  const err = ACC.err ? `<p class="onErr">${esc(ACC.err)}</p>` : '', msg = ACC.msg ? `<p class="acMsg">${esc(ACC.msg)}</p>` : '';
  if (!ACC.token || !ACC.profile) {
    const up = ACC.mode === 'signup';
    return `<form class="onCard acCard" id="acForm" autocomplete="on"><h2 class="onH">${up ? 'Create an account' : 'Ranked play'}</h2>${err}${msg}
      <small>${up ? 'Pick a name other players will see (3 to 16 letters, numbers or _) and a password of at least 8 characters. No email needed.' : 'Sign in to play ranked matches, earn a rank and climb the season ladder. Quick match and lobbies work without an account.'}</small>
      <label>Name<input id="acName" name="username" autocomplete="username" autocapitalize="off" autocorrect="off" spellcheck="false" maxlength="16" value="${esc(store.get('name', ''))}"></label>
      <label>Password<input id="acPass" name="password" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" maxlength="128"></label>
      <button class="cta" type="submit" ${ACC.busy ? 'disabled' : ''}>${up ? 'Create account' : 'Sign in'}</button>
      <button class="back" type="button" data-acct="mode">${up ? 'I have an account' : 'Create an account'}</button>
      <button class="back" type="button" data-acct="board">Top players</button>${boardHTML()}</form>`;
  }
  const P = ACC.profile, R = P.ranked || {}, rank = R.rank || {};
  const place = rank.tier === 'unranked' ? `<small>${rank.placements || 0} of ${rank.of || 5} placement matches played. Your rank shows after the last one.</small>` : '';
  const last = ACC.result ? `<small>Last ranked match: ${ACC.result.win ? 'win' : 'loss'}, ${ACC.result.delta >= 0 ? '+' : ''}${ACC.result.delta} rating.</small>` : '';
  const q = ACC.queue ? `<p class="acQ"><b id="acQT">${clock(performance.now() - ACC.queue.since)}</b> Looking for a ranked match with players near your rank. Stay on this screen while you look.</p><button class="back" type="button" data-acct="stop">Stop looking</button>`
    : `<button class="cta" type="button" data-acct="queue">Find ranked match</button>`;
  return `<div class="onCard acCard"><h2 class="onH">${esc(P.name)} ${rankBadge(rank)}</h2>${err}${msg}
    <small>Season ${esc(R.season || 1)} · ${R.wins || 0} wins, ${R.losses || 0} losses</small>${place}${last}${honorLine(P.honor)}
    ${q}<small>Ranked matches are only against other players, in teams of the same size, never AI. A full 5v5 is made when ten players are near your rank. The longer you wait, the more a smaller match is allowed, down to 1v1.</small>
    <button class="back" type="button" data-acct="board">Top players</button><button class="back" type="button" data-acct="signout">Sign out</button><button class="back" type="button" data-acct="del">Delete account</button>${boardHTML()}${ACC.del ? `<form class="acDel" id="acDelForm"><small>Deleting your account removes your name, rank and match history for good. Type your password to confirm.</small>
      <input type="text" name="username" autocomplete="username" value="${esc(P.name)}" hidden><label>Password<input id="acDelPass" type="password" autocomplete="current-password" maxlength="128"></label>
      <button class="cta" type="submit" ${ACC.busy ? 'disabled' : ''}>Delete my account</button><button class="back" type="button" data-acct="del">Keep it</button></form>` : ''}</div>`;
};
function boardHTML() {
  if (!ACC.board) return '';
  if (ACC.board === 'loading') return '<p class="onMode">Loading…</p>';
  const B = ACC.board;
  return `<div class="acBoard"><h3>${esc(B.season.name)} top players</h3>${B.players.length ? `<ol>${B.players.map(p => `<li><b>${esc(p.name)}</b> ${rankBadge(p.rank)} <small>${p.wins}–${p.losses}</small></li>`).join('')}</ol>` : '<p class="onMode">Nobody has finished their placement matches this season yet.</p>'}</div>`;
}
setInterval(() => { const e = $('acQT'); if (e && ACC.queue) e.textContent = clock(performance.now() - ACC.queue.since) }, 500);

async function submit() {
  const name = ($('acName').value || '').trim(), password = $('acPass').value || '';
  ACC.busy = true; ACC.err = ''; ACC.msg = ''; rerender();
  try {
    const d = await api('POST', ACC.mode === 'signup' ? '/signup' : '/signin', {name, password});
    setSession(d.token, d.profile); ACC.mode = 'signin';
    if (NET.ws && NET.ws.readyState === 1) NET.send({t: 'auth', token: ACC.token});
  } catch (e) { ACC.err = e.message }
  ACC.busy = false; rerender();
}
function queue(on) {
  ACC.err = ''; ACC.msg = '';
  if (!on) { NET.send({t: 'rq', on: false}); ACC.queue = null; return rerender() }
  if (NET.ws && NET.ws.readyState === 1) NET.send({t: 'rq', on: true});
  else NET.connect(() => NET.send({t: 'rq', on: true}));
}
document.addEventListener('submit', e => {
  if (e.target.id === 'acForm') { e.preventDefault(); if (!ACC.busy) submit() }
  else if (e.target.id === 'acDelForm') { e.preventDefault(); if (!ACC.busy) removeAccount() }
});
async function removeAccount() {
  const password = ($('acDelPass') && $('acDelPass').value) || '';
  ACC.busy = true; ACC.err = ''; rerender();
  try {
    await api('DELETE', '/me', {password});
    if (ACC.queue) queue(false);
    setSession(null, null); ACC.del = false; ACC.result = null; ACC.msg = 'Your account was deleted.';
    if (NET.ws && NET.ws.readyState === 1) NET.send({t: 'auth'});
  } catch (e) { ACC.err = e.message }
  ACC.busy = false; rerender();
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-acct]'); if (!b) return;
  const k = b.dataset.acct;
  if (k === 'mode') { ACC.mode = ACC.mode === 'signup' ? 'signin' : 'signup'; ACC.err = ''; rerender() }
  else if (k === 'del') { ACC.del = !ACC.del; ACC.err = ''; rerender() }
  else if (k === 'queue') queue(true);
  else if (k === 'stop') queue(false);
  else if (k === 'signout') {
    if (ACC.queue) queue(false);
    try { await api('POST', '/signout') } catch (e) {}
    setSession(null, null); ACC.result = null; ACC.msg = 'Signed out.';
    if (NET.ws && NET.ws.readyState === 1) NET.send({t: 'auth'});
    rerender();
  }
  else if (k === 'board') {
    if (ACC.board) { ACC.board = null; return rerender() }
    ACC.board = 'loading'; rerender();
    try { ACC.board = await api('GET', '/ranked/leaderboard?limit=20') } catch (x) { ACC.board = null; ACC.err = x.message }
    rerender();
  }
});
// fresh rank whenever the online screen opens
$('onlineB').addEventListener('click', () => { refresh() });
}
