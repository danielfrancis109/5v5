// ===== Ascent Arena — friends, parties and chat (client) =====
// Loaded right after account.js. Signed-in players get a Friends card on the Play online screen: add friends,
// see who is online and what they are doing, invite them to a party, join their lobby and message them.
// Every room gets a chat box, and an online match gets a line to type in from the Chat button (or Enter).
// The server side is server/social.js; the messages are listed in docs/SOCIAL.md.
{
const $ = id => document.getElementById(id), esc = s => uiEsc(s);
const SERVER = (window.AA_SERVER || (location.protocol.startsWith('http') ? location.origin : '')).replace(/\/$/, '');
const MAX = 200;   // characters in one chat line (the server cuts longer ones)

const SOC = window.SOCIAL = {
  state: null,          // {friends, inc, out, blocked, muted} from the server
  party: null,          // {id, leader, members, invited, max}
  invites: [],          // party invites waiting: [{party, from:{id,name}, size, at}]
  go: null,             // the party's lobby code, when we could not follow at once
  lines: [],            // chat lines this session: {ch, key, from, to, m, at, mine}
  tab: 'room',          // which chat the box shows: 'room', 'party' or 'dm:<id>'
  unread: {},           // tab -> unseen lines
  open: {},             // friend id -> their row's extra buttons are open
  showBlocked: false,
  note: '', err: '',
  mutedPids: new Set(), // players without an account, muted on this device for this session
};
const me = () => window.ACCOUNT && ACCOUNT.profile;
const signedIn = () => !!(window.ACCOUNT && ACCOUNT.token && ACCOUNT.profile);
const send = o => { if (window.NET && NET.ws && NET.ws.readyState === 1) { NET.send(o); return true } return false };
const STATUS = {offline: 'Offline', online: 'Online', game: 'Playing against AI', lobby: 'In a lobby', queue: 'Looking for a ranked match', match: 'In a match'};
const statusText = f => f.status === 'lobby' && f.ranked ? 'In a ranked lobby' : f.status === 'match' && f.ranked ? 'In a ranked match' : STATUS[f.status] || 'Offline';
const ORDER = {match: 0, queue: 1, lobby: 2, game: 3, online: 4, offline: 9};
const nameById = id => { const S = SOC.state; const f = S && [...S.friends, ...S.inc, ...S.out, ...S.blocked].find(x => x.id === id); return f ? f.name : (SOC.party && (SOC.party.members.find(x => x.id === id) || {}).name) || 'Player' };

// ---------- staying connected while signed in, so friends see you online ----------
let tries = 0, nextTry = 0;
function link() {
  if (!SERVER || !signedIn() || !window.NET || NET.ws) return;
  if (performance.now() < nextTry) return;
  tries++; nextTry = performance.now() + Math.min(60000, 2000 * 2 ** Math.min(5, tries));
  NET.connect(() => { tries = 0; sendBusy(true) });
}
setInterval(() => { if (document.visibilityState !== 'hidden') link() }, 3000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { nextTry = 0; link() } });
// the Back button on the online screen closes the connection: open a quiet one again
document.addEventListener('click', e => { if (e.target.closest('#onBack')) setTimeout(() => { nextTry = 0; link() }, 400) });
// friends see "Playing against AI" during a match against AI
let busySent = null;
function sendBusy(force) { const b = !!(G.running && !G.net); if (force || b !== busySent) { if (send({t: 'st', busy: b})) busySent = b } }
setInterval(() => sendBusy(false), 2000);

// ---------- messages from the server ----------
SOC.onMsg = m => {
  if (m.t === 'fr') {
    if (m.friends) { SOC.state = {friends: m.friends, inc: m.inc, out: m.out, blocked: m.blocked, muted: m.muted} }
    if (m.ev === 'status' && SOC.state) { const f = SOC.state.friends.find(x => x.id === m.id); if (f) { f.status = m.status; f.code = m.code; f.ranked = m.ranked } if (SOC.party) { const p = SOC.party.members.find(x => x.id === m.id); if (p) p.status = m.status } }
    if (m.err) { SOC.err = m.err; SOC.note = '' }
    if (m.note) { SOC.note = m.note; SOC.err = ''; if (m.ask) socToast(m.note, [['Accept', {t: 'fr', a: 'accept', id: m.ask.id}], ['Not now', null]]) }
    return render();
  }
  if (m.t === 'pt') {
    if ('party' in m && !m.ev) { SOC.party = m.party; if (!m.party) { SOC.go = null; if (SOC.tab === 'party') SOC.tab = 'room' } }
    if (m.err) { SOC.err = m.err; SOC.note = '' }
    if (m.note) { SOC.note = m.note; SOC.err = ''; if (G.running) UI.flash(m.note) }
    if (m.ev === 'invite') {
      SOC.invites = SOC.invites.filter(x => x.party !== m.party).concat({party: m.party, from: m.from, size: m.size, at: performance.now()});
      socToast(m.from.name + ' invited you to a party.', [['Join', {t: 'pt', a: 'accept', party: m.party}], ['No thanks', {t: 'pt', a: 'decline', party: m.party}]]);
    }
    if (m.ev === 'go') follow(m.code);
    return render();
  }
  if (m.t === 'chat') {
    if (m.err) { chatErr(m.err); return }
    const mine = me() && m.from && m.from.id === me().id;
    const key = m.ch === 'party' ? 'party' : m.ch === 'dm' ? 'dm:' + (mine ? m.to.id : m.from.id) : 'room';
    if (!mine && m.from && !m.from.id && SOC.mutedPids.has(m.from.pid)) return;
    const line = {ch: m.ch, key, from: m.from, to: m.to, m: m.m, at: m.at, mine};
    SOC.lines.push(line); if (SOC.lines.length > 300) SOC.lines.splice(0, SOC.lines.length - 300);
    if (key !== SOC.tab || $('online').hidden) SOC.unread[key] = (SOC.unread[key] || 0) + (mine ? 0 : 1);
    if (G.net && G.running || (G.running && key !== 'room')) overlay(line);
    return render();
  }
};
// the party leader went somewhere: come along, unless a game is on
function follow(code) {
  if (!code) return;
  if (NET.code === code) { SOC.go = null; return }
  if (G.running) { SOC.go = code; UI.flash('Your party is in a lobby. Join from Play online after this game.'); return }
  SOC.go = null; NET.err = '';
  if (typeof showOnline === 'function') showOnline();
  const pid = (() => { try { return localStorage.getItem('aa_pid_' + code) } catch (e) { return null } })();
  send({t: 'join', code, name: (me() || {}).name || 'Player', pid});
}

// ---------- a small notice with buttons, on any screen ----------
let toastT = null;
function socToast(text, buttons) {
  let el = $('socToast');
  if (!el) { el = document.createElement('div'); el.id = 'socToast'; el.setAttribute('role', 'status'); document.body.append(el) }
  el.innerHTML = `<span>${esc(text)}</span>${buttons.map(([label, msg], i) => `<button class="${i ? 'back' : 'cta'}" data-soct="${i}">${esc(label)}</button>`).join('')}`;
  el.hidden = false; el._b = buttons;
  clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true }, 15000);
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-soct]'); if (!b) return;
  const el = $('socToast'), msg = el._b && el._b[+b.dataset.soct] && el._b[+b.dataset.soct][1];
  if (msg) { send(msg); if (msg.t === 'pt') SOC.invites = SOC.invites.filter(x => x.party !== msg.party) }
  el.hidden = true; render();
});

// ---------- the Friends card and the chat box on the Play online screen ----------
function dock() {
  const on = $('online'), body = $('onBody'); if (!on || !body) return null;
  // the chat box sits above the room (near the teams), the Friends card below it
  if (!$('socTop')) {
    const top = document.createElement('div'); top.id = 'socTop'; on.insertBefore(top, body);
    top.innerHTML = `<div class="onCard socChat" id="socChat" hidden><div class="chips socTabs" id="socTabs"></div>
      <div class="socLog" id="socLog" aria-live="polite"></div><p class="onErr" id="socChatErr" hidden></p>
      <form class="socSay" id="socSay"><input id="socIn" maxlength="${MAX}" autocomplete="off" enterkeyhint="send" aria-label="Message"><button class="cta" type="submit">Send</button></form>
      <small id="socChatHint"></small></div>`;
  }
  if (!$('socDock')) {
    const d = document.createElement('div'); d.id = 'socDock'; on.append(d);
    d.innerHTML = `<div class="onCard socCard" id="socCard" hidden><h2 class="onH">Friends <small id="socCount"></small></h2><p class="acMsg" id="socNote" hidden></p><p class="onErr" id="socErr" hidden></p>
      <div class="socParty" id="socParty"></div><div id="socInv"></div>
      <form class="socAdd" id="socAdd"><label>Add a friend<input id="socName" maxlength="16" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Their player name"></label><button class="back" type="submit">Send request</button></form>
      <div id="socReq"></div><div class="socList" id="socList"></div><div id="socBlk"></div></div>`;
  }
  return on;
}
function render() {
  if (!dock()) return;
  const inRoom = !!(window.NET && NET.code && NET.room), signed = signedIn() && SOC.state;
  $('socCard').hidden = !signed;
  // chat: the room's, the party's, and friends you are talking to
  const tabs = [];
  if (inRoom) tabs.push(['room', NET.room.ranked ? 'Team' : 'Lobby']);
  if (SOC.party && SOC.party.members.length > 1) tabs.push(['party', 'Party']);
  const dms = [...new Set(SOC.lines.filter(l => l.key.startsWith('dm:')).map(l => l.key))];
  if (SOC.tab.startsWith('dm:') && !dms.includes(SOC.tab)) dms.push(SOC.tab);
  for (const k of dms) tabs.push([k, nameById(k.slice(3))]);
  if (!tabs.some(t => t[0] === SOC.tab)) SOC.tab = tabs.length ? tabs[0][0] : 'room';
  $('socChat').hidden = !tabs.length;
  if (tabs.length) {
    $('socTabs').innerHTML = tabs.map(([k, n]) => `<button type="button" aria-pressed="${k === SOC.tab}" data-soc="tab" data-v="${esc(k)}">${esc(n)}${SOC.unread[k] && k !== SOC.tab ? ` <b class="socDot">${SOC.unread[k]}</b>` : ''}</button>`).join('');
    SOC.unread[SOC.tab] = 0;
    renderLog();
    $('socChatHint').textContent = SOC.tab === 'room' ? (NET.room && NET.room.state === 'match' ? 'In a match, your team sees this.' : NET.room && NET.room.ranked ? 'Your team sees this.' : 'Everyone in this lobby sees this.') + ' Tap a name to mute them.'
      : SOC.tab === 'party' ? 'Your party sees this.' : 'Only you two see this. Messages are not kept after you close the game.';
  }
  if (!signed) return;
  const S = SOC.state, P = SOC.party, my = me().id;
  const note = $('socNote'), err = $('socErr');
  note.hidden = !SOC.note; note.textContent = SOC.note; err.hidden = !SOC.err; err.textContent = SOC.err;
  const on = S.friends.filter(f => f.status !== 'offline').length;
  $('socCount').textContent = S.friends.length ? `${on} of ${S.friends.length} online` : '';
  const lead = !P || P.leader === my, full = P && P.members.length + P.invited.length >= P.max;
  // the party
  $('socParty').innerHTML = P && (P.members.length > 1 || P.invited.length) ? `<h3>Your party <small>${P.members.length} of ${P.max}</small></h3>
    <ul class="socRows">${P.members.map(x => `<li><span class="socDotS s-${esc(x.status)}"></span><b>${esc(x.name)}</b>${x.id === P.leader ? ' <small class="acRank">Leader</small>' : ''}${x.id === my ? ' <small>you</small>' : ''}
      ${P.leader === my && x.id !== my ? `<span class="socBtns"><button class="back" data-soc="lead" data-v="${esc(x.id)}">Make leader</button><button class="back" data-soc="kick" data-v="${esc(x.id)}">Remove</button></span>` : ''}</li>`).join('')}
    ${P.invited.map(x => `<li class="off"><span class="socDotS"></span><b>${esc(x.name)}</b> <small>invited</small>${P.leader === my ? `<span class="socBtns"><button class="back" data-soc="kick" data-v="${esc(x.id)}">Cancel</button></span>` : ''}</li>`).join('')}</ul>
    <small>${P.leader === my ? 'You lead: Quick match, Create a lobby or a room code brings the party along, on one team. Ranked takes parties of up to 2.' : 'Your leader picks what to play, and you go along.'}</small>
    ${SOC.go ? `<button class="cta" data-soc="go">Join your party's lobby</button>` : ''}<button class="back" data-soc="leave">Leave party</button>` : '';
  // invites to someone else's party
  SOC.invites = SOC.invites.filter(x => performance.now() - x.at < 120000 && (!P || P.id !== x.party));
  $('socInv').innerHTML = SOC.invites.map(x => `<div class="socInvite"><span><b>${esc(x.from.name)}</b> invited you to their party.</span><button class="cta" data-soc="pjoin" data-v="${esc(x.party)}">Join</button><button class="back" data-soc="pno" data-v="${esc(x.party)}">No thanks</button></div>`).join('');
  // friend requests
  $('socReq').innerHTML = (S.inc.length ? `<h3>Friend requests</h3><ul class="socRows">${S.inc.map(x => `<li><b>${esc(x.name)}</b><span class="socBtns"><button class="cta" data-soc="accept" data-v="${esc(x.id)}">Accept</button><button class="back" data-soc="decline" data-v="${esc(x.id)}">Decline</button><button class="back" data-soc="block" data-v="${esc(x.id)}">Block</button></span></li>`).join('')}</ul>` : '')
    + (S.out.length ? `<h3>Sent</h3><ul class="socRows">${S.out.map(x => `<li class="off"><b>${esc(x.name)}</b> <small>waiting</small><span class="socBtns"><button class="back" data-soc="cancel" data-v="${esc(x.id)}">Cancel</button></span></li>`).join('')}</ul>` : '');
  // friends, online first
  const list = S.friends.slice().sort((a, b) => (ORDER[a.status] ?? 5) - (ORDER[b.status] ?? 5) || a.name.localeCompare(b.name));
  $('socList').innerHTML = list.length ? `<ul class="socRows">${list.map(f => {
    const inParty = P && P.members.some(x => x.id === f.id), invited = P && P.invited.some(x => x.id === f.id), online = f.status !== 'offline';
    const canInvite = online && lead && !inParty && !invited && !full, canJoin = f.code && f.code !== (window.NET && NET.code), muted = S.muted.includes(f.id);
    return `<li class="${online ? '' : 'off'}"><span class="socDotS s-${esc(f.status)}"></span><b>${esc(f.name)}</b>${f.rank ? ` <small class="acRank">${esc(f.rank)}</small>` : ''}<small class="socSt">${esc(statusText(f))}${muted ? ' · muted' : ''}</small>
      <span class="socBtns">${canInvite ? `<button class="back" data-soc="invite" data-v="${esc(f.id)}">Invite</button>` : invited ? '<small>Invited</small>' : ''}${canJoin ? `<button class="back" data-soc="join" data-v="${esc(f.code)}">Join</button>` : ''}${online ? `<button class="back" data-soc="dm" data-v="${esc(f.id)}">Message</button>` : ''}<button class="back socMore" data-soc="more" data-v="${esc(f.id)}" aria-expanded="${!!SOC.open[f.id]}" aria-label="More for ${esc(f.name)}">…</button></span>
      ${SOC.open[f.id] ? `<span class="socBtns socExtra"><button class="back" data-soc="${muted ? 'unmute' : 'mute'}" data-v="${esc(f.id)}">${muted ? 'Unmute' : 'Mute chat'}</button><button class="back" data-soc="remove" data-v="${esc(f.id)}">Remove friend</button><button class="back" data-soc="block" data-v="${esc(f.id)}">Block</button></span>` : ''}</li>` }).join('')}</ul>`
    : '<small>No friends yet. Add someone by their player name, and they get a request to accept.</small>';
  $('socBlk').innerHTML = S.blocked.length ? `<button class="back" data-soc="blk">${SOC.showBlocked ? 'Hide' : 'Show'} blocked players (${S.blocked.length})</button>${SOC.showBlocked ? `<ul class="socRows">${S.blocked.map(x => `<li class="off"><b>${esc(x.name)}</b><span class="socBtns"><button class="back" data-soc="unblock" data-v="${esc(x.id)}">Unblock</button></span></li>`).join('')}</ul>` : ''}` : '';
}
SOC.render = render;
const who = l => l.ch === 'dm' ? (l.mine ? 'You' : l.from.name) : l.from.name;
function renderLog() {
  const log = $('socLog'); if (!log) return;
  const lines = SOC.lines.filter(l => l.key === SOC.tab).slice(-80);
  const team = l => l.from && l.from.team === 0 ? ' t0' : l.from && l.from.team === 1 ? ' t1' : '';
  log.innerHTML = lines.length ? lines.map((l, i) => `<p class="socLine${l.mine ? ' mine' : ''}"><button type="button" class="socWho${team(l)}" data-soc="who" data-i="${SOC.lines.indexOf(l)}">${esc(who(l))}${l.ch === 'all' ? ' (all)' : ''}:</button> ${esc(l.m)}</p>`).join('') : '<p class="onMode">No messages yet.</p>';
  log.scrollTop = log.scrollHeight;
}
function chatErr(t) {
  const e = $('socChatErr'); if (e) { e.textContent = t; e.hidden = false; setTimeout(() => { e.hidden = true }, 4000) }
  if (G.net && G.running) UI.flash(t);
}

// ---------- buttons ----------
document.addEventListener('click', e => {
  const b = e.target.closest('[data-soc]'); if (!b) return;
  const k = b.dataset.soc, v = b.dataset.v;
  SOC.err = ''; if (k !== 'more' && k !== 'tab' && k !== 'blk') SOC.note = '';
  switch (k) {
    case 'tab': SOC.tab = v; break;
    case 'more': SOC.open[v] = !SOC.open[v]; break;
    case 'blk': SOC.showBlocked = !SOC.showBlocked; break;
    case 'accept': case 'decline': case 'cancel': case 'remove': case 'mute': case 'unmute': case 'unblock': send({t: 'fr', a: k, id: v}); break;
    case 'block': {
      const n = nameById(v);
      if (!confirm(`Block ${n}? You won't see their messages, friend requests or party invites, and they stop being your friend.`)) return;
      send({t: 'fr', a: 'block', id: v}); SOC.open[v] = false; break;
    }
    case 'invite': send({t: 'pt', a: 'invite', id: v}); break;
    case 'kick': case 'lead': send({t: 'pt', a: k, id: v}); break;
    case 'leave': send({t: 'pt', a: 'leave'}); break;
    case 'pjoin': send({t: 'pt', a: 'accept', party: v}); SOC.invites = SOC.invites.filter(x => x.party !== v); break;
    case 'pno': send({t: 'pt', a: 'decline', party: v}); SOC.invites = SOC.invites.filter(x => x.party !== v); break;
    case 'go': follow(SOC.go); break;
    case 'join': NET.err = ''; send({t: 'join', code: v, name: (me() || {}).name || 'Player'}); break;
    case 'dm': SOC.tab = 'dm:' + v; render(); { const i = $('socIn'); if (i) { i.focus(); i.scrollIntoView({block: 'nearest'}) } } return;
    case 'who': return whoMenu(b, SOC.lines[+b.dataset.i]);
    case 'wmute': {
      const l = SOC.lines[+b.dataset.i]; if (!l) return;
      if (l.from.id) send({t: 'fr', a: 'mute', id: l.from.id}); else { SOC.mutedPids.add(l.from.pid); SOC.note = 'Muted ' + l.from.name + ' for this session.' }
      SOC.lines = SOC.lines.filter(x => !(x.from && (l.from.id ? x.from.id === l.from.id : x.from.pid === l.from.pid) && !x.mine));
      break;
    }
    case 'wadd': { const l = SOC.lines[+b.dataset.i]; if (l && l.from.id) send({t: 'fr', a: 'add', id: l.from.id}); break }
    case 'wblock': {
      const l = SOC.lines[+b.dataset.i]; if (!l || !l.from.id) return;
      if (!confirm(`Block ${l.from.name}? You won't see their messages, friend requests or party invites.`)) return;
      send({t: 'fr', a: 'block', id: l.from.id}); SOC.lines = SOC.lines.filter(x => !(x.from && x.from.id === l.from.id)); break;
    }
  }
  render();
});
// tapping a name in the chat: mute, add as a friend, or block
function whoMenu(btn, l) {
  if (!l || l.mine) return;
  const old = document.querySelector('.socWhoMenu'); if (old) { const same = old.dataset.i === btn.dataset.i; old.remove(); if (same) return }
  const i = btn.dataset.i, friend = SOC.state && l.from.id && SOC.state.friends.some(f => f.id === l.from.id);
  const m = document.createElement('span'); m.className = 'socBtns socWhoMenu'; m.dataset.i = i;
  m.innerHTML = `<button class="back" data-soc="wmute" data-i="${i}">Mute ${esc(l.from.name)}</button>${l.from.id && signedIn() && !friend ? `<button class="back" data-soc="wadd" data-i="${i}">Add friend</button>` : ''}${l.from.id && signedIn() ? `<button class="back" data-soc="wblock" data-i="${i}">Block</button>` : ''}`;
  btn.parentNode.append(m);
}
document.addEventListener('submit', e => {
  if (e.target.id === 'socAdd') {
    e.preventDefault(); const i = $('socName'), n = (i.value || '').trim(); if (!n) return;
    if (!send({t: 'fr', a: 'add', name: n})) { SOC.err = 'Not connected to the game server yet. Try again in a moment.'; link() } else i.value = '';
    render();
  }
  else if (e.target.id === 'socSay') {
    e.preventDefault(); const i = $('socIn'), m = (i.value || '').trim(); if (!m) return;
    const t = SOC.tab, o = t === 'party' ? {t: 'say', to: 'party', m} : t.startsWith('dm:') ? {t: 'say', to: 'dm', id: t.slice(3), m} : {t: 'say', to: 'room', m};
    if (send(o)) i.value = ''; else chatErr('Not connected to the game server.');
  }
});

// ---------- chat in an online match ----------
// lines show in the match's chat column; the Chat button (or Enter) gives a line to type in
function overlay(l) {
  const box = $('chat'); if (!box) return;
  const el = document.createElement('div'); el.className = 'cm';
  const col = l.ch === 'party' ? '#c9a2ff' : l.ch === 'dm' ? '#ffcf5a' : l.ch === 'all' ? '#ffd9a0' : l.from.team === 1 ? '#ff9aa4' : '#8fc1ff';
  const tag = l.ch === 'party' ? '[Party] ' : l.ch === 'dm' ? (l.mine ? '[To ' + l.to.name + '] ' : '[Friend] ') : l.ch === 'all' ? '[All] ' : '';
  el.innerHTML = `<b style="color:${col}">${esc(tag + (l.mine && l.ch !== 'dm' ? 'You' : l.from.name))}:</b> ${esc(l.m)}`;
  box.append(el);
  while (box.children.length > 6) box.firstChild.remove();
  setTimeout(() => el.classList.add('out'), 7000); setTimeout(() => el.remove(), 7600);
}
let toAll = false;
function addTyping(w) {
  if (!G.net || NET.spectate || w.querySelector('#socMatchSay')) return;
  const f = document.createElement('form'); f.id = 'socMatchSay'; f.className = 'socMatchSay';
  f.innerHTML = `<input id="socMatchIn" maxlength="${MAX}" autocomplete="off" enterkeyhint="send" placeholder="Type to your team" aria-label="Message"><button type="button" class="socAll" aria-pressed="${toAll}">${toAll ? 'All' : 'Team'}</button><button type="submit">Send</button>`;
  w.append(f);
  const i = f.querySelector('input');
  i.placeholder = toAll ? 'Type to everyone' : 'Type to your team';
  // the game's keys (move, spells) stay out of the box while typing
  for (const ev of ['keydown', 'keyup', 'keypress']) i.addEventListener(ev, e => { e.stopPropagation(); if (ev === 'keydown' && e.key === 'Escape') { w.hidden = true; i.blur() } });
  i.addEventListener('focus', () => { for (const k in input.keys) input.keys[k] = false });
  f.querySelector('.socAll').addEventListener('click', e => { toAll = !toAll; e.currentTarget.textContent = toAll ? 'All' : 'Team'; e.currentTarget.setAttribute('aria-pressed', toAll); i.placeholder = toAll ? 'Type to everyone' : 'Type to your team'; i.focus() });
  f.addEventListener('submit', e => { e.preventDefault(); const m = i.value.trim(); if (m) send({t: 'say', to: 'room', m, all: toAll}); i.value = ''; w.hidden = true; i.blur() });
}
// after the quick chat buttons are drawn (items_ai.js), add the line to type in
$('pingB').addEventListener('click', () => { const w = $('qwheel'); if (!w.hidden) addTyping(w) });
addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !G.net || !G.running || NET.spectate || (e.target && /INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName || ''))) return;
  const w = $('qwheel'); if (w.hidden) $('pingB').click();
  const i = $('socMatchIn'); if (i) { e.preventDefault(); i.focus() }
});

// ---------- keep the dock in step with the online screen ----------
// renderOnline (net.js) redraws the room and then calls SOCIAL.render; the chat and Friends card sit outside
// the part it redraws, so what you are typing is never lost
let lastRoom = null;
setInterval(() => {
  const k = window.NET && NET.code ? NET.code + (NET.room ? NET.room.state : '') : '';
  if (k !== lastRoom) {
    if (!NET.code) SOC.lines = SOC.lines.filter(l => l.key !== 'room');   // a new room starts a new chat
    else if (lastRoom && !lastRoom.startsWith(NET.code)) SOC.lines = SOC.lines.filter(l => l.key !== 'room');
    lastRoom = k; if (!$('online').hidden) render();
  }
}, 500);
$('onlineB').addEventListener('click', () => { nextTry = 0; link(); setTimeout(render, 0) });
if (signedIn()) setTimeout(link, 1500);
}
