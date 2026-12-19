// ===== Ascent Arena — fair play on screen: surrender, honor and reports =====
// Loaded after account.js. The rules are in js/fairplay.js; the server side is server/fairplay.js.
//   - Surrender: a button on the scoreboard. Against AI you decide alone; online your team votes (a card with Yes and No).
//   - After an online match: honor a teammate, or report a player, from the result screen (signed-in players only).
{
const $ = id => document.getElementById(id), esc = s => uiEsc(s), F = window.FAIRPLAY;
const SERVER = (window.AA_SERVER || (location.protocol.startsWith('http') ? location.origin : '')).replace(/\/$/, '');
const S = F.ui = {vote: null, ask: false, surrendered: null, match: null, matchAt: 0, honored: null, done: {}, open: null, busy: false, err: ''};
const online = () => !!(G.net && typeof NET !== 'undefined');
const say = t => (window.toast ? toast(t) : UI.flash(t));

document.head.insertAdjacentHTML('beforeend', `<style>
#ffB{margin-left:auto}
#ffVote{position:fixed;z-index:6;left:50%;top:64px;transform:translateX(-50%);width:min(380px,92vw);padding:10px 14px 12px;border-radius:14px;
  background:rgba(14,10,8,.94);border:1px solid rgba(214,176,96,.55);box-shadow:0 8px 20px rgba(0,0,0,.5);color:#f6edd8;text-align:center;
  padding-top:max(10px,env(safe-area-inset-top))}
#ffVote b{font:700 17px Cinzel,serif;color:#f0d48a}
#ffVote p{margin:4px 0 8px;font-size:15px;color:#d9ccb3}
#ffVote .ffBar{display:flex;height:8px;border-radius:4px;overflow:hidden;background:rgba(255,255,255,.12);margin:0 0 8px}
#ffVote .ffBar i{background:#7fd27f}#ffVote .ffBar s{background:#ff6b78}
#ffVote .ffBtns{display:flex;gap:8px}#ffVote .ffBtns button{flex:1;min-height:44px}
.fpBox{width:100%;text-align:left;display:grid;gap:8px;border-top:1px solid rgba(214,176,96,.3);padding-top:12px}
.fpBox h3{margin:0;font:700 18px Cinzel,serif;color:#f0d48a}.fpBox h4{margin:4px 0 0;font-size:14px;color:#b9ab92;text-transform:uppercase;letter-spacing:.06em}
.fpBox small,.fpBox .fpNote{color:#b9ab92;font-size:14px}.fpBox .onErr{color:#ff9aa4;margin:0}
.fpRow{display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;padding:6px 8px;border-radius:10px;background:rgba(255,255,255,.04)}
.fpRow>span{flex:1 1 140px;min-width:0;overflow:hidden;text-overflow:ellipsis}.fpRow>span em{font-style:normal;color:#b9ab92;font-size:14px}
.fpRow .back{min-height:40px;padding:3px 12px}.fpRow .fpDone{color:#7fd27f;font-size:14px}
.fpForm{flex-basis:100%;display:grid;gap:6px}.fpForm label{display:flex;gap:8px;align-items:center;min-height:36px;font-size:15px}
.fpForm input[type=checkbox]{width:22px;height:22px}.fpForm textarea{font:16px inherit;min-height:60px;border-radius:8px;padding:6px;background:#120e0c;color:#f6edd8;border:1px solid rgba(214,176,96,.4)}
.fpForm .fpBtns{display:flex;gap:8px;flex-wrap:wrap}
</style>`);

// ---------- surrender ----------
const board = $('board'), bar = board && board.querySelector('.bar');
if (bar) bar.insertAdjacentHTML('beforeend', '<button class="back" id="ffB" type="button">Surrender</button>');
if (bar && $('boardClose')) bar.append($('boardClose'));   // Close stays the last button
$('hud').insertAdjacentHTML('beforeend', '<div id="ffVote" hidden role="dialog" aria-live="polite"></div>');
const MODES_OK = ['classic', 'duel', 'brawl', 'custom'];
function canHere() {
  if (!G.running || !G.me) return 'There is no match to surrender.';
  if (online()) return NET.spectate ? 'Only players in the match can vote to surrender.' : null;
  if (G.tut) return 'The tutorial can’t be surrendered.';
  if (!MODES_OK.includes(G.matchMode || 'classic')) return 'This mode has no surrender.';
  return null;
}
$('ffB') && ($('ffB').onclick = () => {
  const why = canHere(); if (why) return say(why);
  board.hidden = true;
  if (online()) { NET.send({t: 'ff', yes: true}); return }
  // against AI you are the whole team: no vote, just a check that you mean it
  if (G.T < F.SOLO_AT) return say('You can surrender from ' + F.clock(F.SOLO_AT) + ' on the match clock.');
  S.ask = true; render();
});
function surrender(team) { S.surrendered = team; S.vote = null; S.ask = false; render(); UI.endFor(1 - team) }
function render() {
  const el = $('ffVote'); if (!el) return;
  if (S.ask && G.running) {
    el.innerHTML = `<b>Surrender?</b><p>The match ends now and counts as a loss.</p><div class="ffBtns"><button class="cta" data-ff="sure">Surrender</button><button class="back" data-ff="cancel">Keep playing</button></div>`;
    el.hidden = false; return;
  }
  const v = S.vote;
  if (!v || !G.running) { el.hidden = true; el.innerHTML = ''; return }
  const left = Math.max(0, Math.ceil(v.endsIn - (performance.now() - v.at) / 1000));
  const all = Math.max(1, v.voters);
  el.innerHTML = `<b>Surrender vote</b><p>${esc(v.by)} wants to surrender. ${v.yes} yes, ${v.no} no. ${v.need} of ${v.voters} needed. <span id="ffLeft">${left}</span> s left.</p>
    <div class="ffBar" aria-hidden="true"><i style="width:${v.yes / all * 100}%"></i><span style="flex:1"></span><s style="width:${v.no / all * 100}%"></s></div>
    ${v.mine == null ? `<div class="ffBtns"><button class="cta" data-ff="yes">Surrender</button><button class="back" data-ff="no">Keep playing</button></div>` : `<small>${v.mine === 'yes' ? 'You voted to surrender.' : v.mine === 'no' ? 'You voted to keep playing.' : 'You joined after the vote started.'}</small>`}`;
  el.hidden = false;
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ff]'); if (!b) return;
  const k = b.dataset.ff;
  if (k === 'cancel') { S.ask = false; return render() }
  if (k === 'sure') { if (!G.running || online() || !G.me) { S.ask = false; return render() } return surrender(G.me.team) }
  if ((k === 'yes' || k === 'no') && online() && S.vote) { NET.send({t: 'ff', yes: k === 'yes'}); S.vote.mine = k; render() }
});
HOOK.frame.push(() => {
  if (!G.running) { if (S.vote || S.ask) { S.vote = null; S.ask = false; render() } return }
  const e = $('ffLeft'); if (e && S.vote) e.textContent = Math.max(0, Math.ceil(S.vote.endsIn - (performance.now() - S.vote.at) / 1000));
});

// ---------- messages from the server (net.js hands 'ff' and 'fp' here) ----------
F.onMsg = m => {
  if (m.t === 'ff') {
    const mine = G.me && m.team === G.me.team && !NET.spectate;
    if (m.state === 'open') {
      const fresh = !S.vote;
      S.vote = Object.assign({}, m, {at: performance.now()});
      if (fresh && m.mine == null) Snd.play && Snd.play('ping');
    } else if (m.state === 'pass') {
      S.vote = null; S.surrendered = m.team;
      UI.banner(mine ? 'Your team surrendered' : NET.spectate ? 'A team surrendered' : 'The enemy team surrendered');
    } else if (m.state === 'fail') {
      S.vote = null; if (mine) UI.flash('The surrender vote failed. Keep fighting!');
    }
    return render();
  }
  if (m.t === 'fp') {
    S.match = m; S.matchAt = performance.now(); S.honored = null; S.done = {}; S.open = null; S.err = '';
    if ($('over') && !$('over').hidden) panel();
  }
};

// ---------- the result screen ----------
const _end = UI.end;
UI.end = win => {
  const was = G.running, gave = S.surrendered;
  _end(win);
  S.vote = null; S.ask = false; render();
  if (!was) return;
  if (gave != null && G.me) { const p = $('ovP'); if (p) p.textContent += gave === G.me.team ? ' Your team surrendered.' : ' The enemy team surrendered.' }
  S.surrendered = null;
  // the match's honor and report list comes from the server a moment after the last hit
  if (S.match && performance.now() - S.matchAt < 5000) panel();
};
const heroName = k => (HEROES[k] && HEROES[k].name) || '';
function panel() {
  const x = $('ovX'), M = S.match; if (!x || !M) return;
  let box = $('fpBox'); if (!box) { box = document.createElement('div'); box.id = 'fpBox'; box.className = 'fpBox'; const again = $('ovAgain'); again ? x.insertBefore(box, again) : x.append(box) }
  const me = M.players.find(p => p.pid === M.you), others = M.players.filter(p => p !== me);
  if (!me || !others.length) { box.hidden = true; return }
  box.hidden = false;
  const signed = !!(window.ACCOUNT && ACCOUNT.token && me.acct);
  const row = p => {
    const mate = p.team === me.team, d = S.done[p.pid] || {};
    let acts = '';
    if (signed) {
      if (mate && p.acct) acts += d.honor ? `<span class="fpDone">Honored: ${esc(F.HONOR.find(h => h[0] === d.honor)[1])}</span>`
        : S.honored ? '' : `<button class="back" data-fp="honor" data-pid="${esc(p.pid)}">Honor</button>`;
      acts += d.report ? '<span class="fpDone">Reported</span>' : `<button class="back" data-fp="report" data-pid="${esc(p.pid)}">Report</button>`;
    }
    let form = '';
    if (S.open && S.open.pid === p.pid && S.open.k === 'honor') form = `<div class="fpForm"><small>Honor ${esc(p.name)} for:</small><div class="fpBtns">${F.HONOR.map(([k, n]) => `<button class="back" data-fp="give" data-k="${k}" ${S.busy ? 'disabled' : ''}>${esc(n)}</button>`).join('')}<button class="back" data-fp="close">Cancel</button></div></div>`;
    if (S.open && S.open.pid === p.pid && S.open.k === 'report') form = `<form class="fpForm" id="fpRep"><small>Why are you reporting ${esc(p.name)}? A person reads every report.</small>
      ${F.REASONS.map(([k, n]) => `<label><input type="checkbox" name="r" value="${k}">${esc(n)}</label>`).join('')}
      <textarea id="fpNote" maxlength="${F.NOTE_MAX}" placeholder="What happened? (optional)"></textarea>
      <div class="fpBtns"><button class="cta" type="submit" ${S.busy ? 'disabled' : ''}>Send report</button><button class="back" type="button" data-fp="close">Cancel</button></div></form>`;
    return `<div class="fpRow"><span><b>${esc(p.name)}</b> <em>${esc(heroName(p.hero))}${p.acct ? '' : ' · guest'}</em></span>${acts}${form}</div>`;
  };
  const mates = others.filter(p => p.team === me.team), foes = others.filter(p => p.team !== me.team);
  box.innerHTML = `<h3>Fair play</h3>${signed ? '<small>Honor a teammate who played well, or report a player who spoiled the match.</small>' : '<small>Sign in on the Play online screen before a match to honor or report players.</small>'}
    ${S.err ? `<p class="onErr">${esc(S.err)}</p>` : ''}
    ${mates.length ? `<h4>Your team</h4>${mates.map(row).join('')}` : ''}${foes.length ? `<h4>Enemy team</h4>${foes.map(row).join('')}` : ''}`;
}
async function api(path, body) {
  if (!SERVER) throw new Error('This needs the game server.');
  let r;
  try { r = await fetch(SERVER + '/api' + path, {method: 'POST', headers: {'content-type': 'application/json', authorization: 'Bearer ' + (ACCOUNT.token || '')}, body: JSON.stringify(body)}) }
  catch (e) { throw new Error('Could not reach the game server.') }
  const data = await r.json().catch(() => null);
  if (!r.ok) throw new Error(data && data.message || 'Something went wrong.');
  return data;
}
async function sendIt(kind, body, pid) {
  S.busy = true; S.err = ''; panel();
  try {
    await api('/fairplay/' + kind, Object.assign({match: S.match.match, pid}, body));
    S.done[pid] = Object.assign(S.done[pid] || {}, kind === 'honor' ? {honor: body.kind} : {report: true});
    if (kind === 'honor') S.honored = pid;
    S.open = null; say(kind === 'honor' ? 'Honor sent. Thanks for lifting your team up!' : 'Report sent. Thanks for telling us.');
  } catch (e) { S.err = e.message; if (/already/i.test(e.message) && kind === 'honor') S.honored = pid }
  S.busy = false; panel();
}
document.addEventListener('click', e => {
  const b = e.target.closest('[data-fp]'); if (!b || !S.match) return;
  const k = b.dataset.fp;
  if (k === 'honor' || k === 'report') { S.open = {k, pid: b.dataset.pid}; S.err = ''; return panel() }
  if (k === 'close') { S.open = null; return panel() }
  if (k === 'give' && S.open && !S.busy) sendIt('honor', {kind: b.dataset.k}, S.open.pid);
});
document.addEventListener('submit', e => {
  if (e.target.id !== 'fpRep') return; e.preventDefault();
  if (!S.open || S.busy) return;
  const reasons = [...e.target.querySelectorAll('input[name=r]:checked')].map(i => i.value);
  if (!reasons.length) return say('Pick at least one reason.');
  sendIt('report', {reasons, note: ($('fpNote') && $('fpNote').value) || ''}, S.open.pid);
});
}
