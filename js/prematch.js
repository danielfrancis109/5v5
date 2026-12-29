// ===== Ascent Arena — before a match: the hero lock-in countdown and the loading screen =====
// Against AI: the draft screen counts down, and when it runs out the picked hero locks in, as if Lock in was
// pressed. Then a short loading screen shows all ten heroes; the bots are ready at once, and the match starts
// once this device has the heroes' art (or after cfg.maxMs at most).
// Online (net.js): the server runs the same two steps for every player together. net.js draws the loading
// screen with PM.renderOnline and loads the art with PM.preload, then tells the server it is ready.
{
const $ = id => document.getElementById(id), esc = s => uiEsc(s);
const PM = window.PM = {cfg: {lockMs: 30000, minMs: 1200, maxMs: 6000, holdMs: 600}};
if (window.SCREENS && !SCREENS.includes('loading')) SCREENS.push('loading');
const mmss = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return (s / 60 | 0) + ':' + String(s % 60).padStart(2, '0') };
PM.mmss = mmss;

// ---------- the draft countdown (matches against AI) ----------
let lockEnd = 0, lockTimer = null;
PM.lockLeft = () => lockEnd ? Math.max(0, lockEnd - Date.now()) : 0;
PM.lockText = () => 'Locks in ' + mmss(PM.lockLeft());
function paintLock() { const e = $('dLock'); if (!e) return; e.textContent = lockEnd ? PM.lockText() : ''; if (e.classList) e.classList.toggle('hot', !!lockEnd && PM.lockLeft() <= 5000) }
PM.draftOpen = () => { if (window.uiDraft && uiDraft().dMode === 'practice') return PM.draftClose();   // the practice tool has no countdown
  clearInterval(lockTimer); lockEnd = Date.now() + PM.cfg.lockMs; lockTimer = setInterval(lockTick, 200); paintLock() };
PM.draftClose = () => { clearInterval(lockTimer); lockTimer = null; lockEnd = 0; paintLock() };
function lockTick() { if (!lockEnd) return; paintLock(); if (PM.lockLeft() <= 0) { PM.draftClose(); autoLock() } }
// the time ran out: lock in whatever is picked. A ban or reveal step in progress is finished first.
function autoLock() {
  const x = $('draftx');
  if (x && !x.hidden && x.querySelector) {
    const start = x.querySelector('#bpStart'), ban = x.querySelector('#bpGo'), skip = x.querySelector('#bpSkip');
    if (start) { start.click(); return }
    if (ban && !ban.disabled) ban.click(); else if (skip) skip.click();
    setTimeout(() => { const s = x.querySelector('#bpStart'); if (s && !x.hidden) s.click() }, 1500);   // a moment to see the picks
    return;
  }
  // a hero still locked behind coins cannot start: fall back to the first one that is open
  if (window.isUnlocked && window.uiDraft && window.uiDraftSet && !isUnlocked(uiDraft().dHero)) { const k = Object.keys(HEROES).find(k => isUnlocked(k)); if (k) uiDraftSet(k) }
  const go = $('dGo'); if (go && typeof go.onclick === 'function') go.onclick(); else if (go && go.click) go.click();
}
// the countdown runs while the draft screen is open
{const d = $('draft');
  if (d && d.nodeType === 1 && typeof MutationObserver === 'function') {
    new MutationObserver(() => { if (d.hidden) PM.draftClose(); else if (!lockEnd) PM.draftOpen() }).observe(d, {attributes: true, attributeFilter: ['hidden']});
    if (!d.hidden) PM.draftOpen();
  }}

// ---------- the loading screen ----------
// teams: two lists of {name, hero, you, ready, off, pct}; a card with no hero is an AI hero the server picks
function card(p) {
  const h = p.hero && HEROES[p.hero];
  const st = p.off ? '<small class="ldOff">Offline · the AI plays until they are back</small>'
    : p.ready ? '<small class="ldOk">Ready</small>'
    : `<small class="ldWait">Loading${p.you && p.pct != null ? ' ' + Math.round(p.pct * 100) + '%' : '…'}</small>`;
  return `<div class="ldP${p.you ? ' you' : ''}${p.ready ? ' rdy' : ''}" style="--rc:${h ? ROLE[h.role].c : '#8a7f70'}"><span class="ldA">${h ? portrait(h) : '<i>AI</i>'}</span>`
    + `<span class="ldT"><b>${esc(h ? h.name : 'AI hero')}</b><span>${esc(p.name)}${p.you ? ' <em>you</em>' : ''}</span>${st}</span>`
    + (p.you && !p.ready && !p.off ? `<i class="ldBar"><i style="width:${Math.round((p.pct || 0) * 100)}%"></i></i>` : '') + '</div>';
}
function render(title, sub, teams, foot) {
  const b = $('ldBody'); if (!b) return;
  b.innerHTML = `<h1>${esc(title)}</h1><p class="ldSub">${esc(sub)}</p><div class="ldTeams">${teams.map((t, i) => `<div class="ldTeam t${i}"><h3>${i ? 'Red team' : 'Blue team'}</h3>${t.map(card).join('')}</div>`).join('')}</div><p class="ldFoot" id="ldFoot">${esc(foot || '')}</p>`;
}
PM.render = render;

// Loads the painted art for these heroes. onPct(0..1) as it goes; done() once all of it has arrived or failed
// (and at least cfg.minMs has passed, so the screen can be read), or after cfg.maxMs whatever happened.
PM.preload = (keys, onPct, done) => {
  const t0 = Date.now(); let settled = 0, total = 0, fin = false, iv = null;
  if (typeof Image === 'function' && typeof HERO_ART !== 'undefined') for (const k of new Set(keys)) for (const kind of ['sprites', 'portraits']) {
    let img; try { img = new Image() } catch (e) { continue }
    if (!img) continue;
    total++;
    img.onload = () => { settled++; if (img.naturalWidth && HERO_ART[kind] && !HERO_ART[kind][k]) HERO_ART[kind][k] = img };
    img.onerror = () => { settled++ };
    try { img.src = HERO_ART.url(k, kind === 'sprites' ? 'sprite' : 'portrait') } catch (e) { settled++ }
  }
  const step = () => {
    if (fin) return;
    const el = Date.now() - t0, art = total ? Math.min(1, settled / total) : 1;
    if ((art >= 1 && el >= PM.cfg.minMs) || el >= PM.cfg.maxMs) { fin = true; clearInterval(iv); if (onPct) onPct(1); done(); return }
    if (onPct) onPct(Math.min(.98, Math.max(el / PM.cfg.maxMs, Math.min(art, el / PM.cfg.minMs))));
  };
  iv = setInterval(step, 100); step();
  return () => { fin = true; clearInterval(iv) };   // cancel
};

// ---------- against AI ----------
const SOLO = {rush: 'Jungle Rush', egghunt: 'Egg Hunt 4v4', raid: 'Guardian Raid'};
// The match is already set up (ui.js startGame); go() starts it. Every bot is ready at once.
PM.offline = (go, mode) => {
  const hs = G.units.filter(u => u.kind === 'hero'), me = G.me;
  const mine = {name: 'You', hero: me.key, you: true, ready: false, pct: 0};
  const teams = [0, 1].map(t => [...hs.filter(h => h.team === t && h === me).map(() => mine), ...hs.filter(h => h.team === t && h !== me).map(h => ({name: 'AI', hero: h.key, ready: true}))]);
  const M = typeof MODES !== 'undefined' && typeof matchOpts !== 'undefined' ? MODES[matchOpts.mode] : null;
  const label = SOLO[mode] || (M ? M.n : 'Classic 5v5');
  const draw = foot => render('Loading match', label + ' · ' + hs.length + ' heroes', teams, foot);
  G.running = false;
  uiShow('loading'); draw('Getting the battlefield ready');
  PM.preload(hs.map(h => h.key), pct => { mine.pct = pct; draw('Getting the battlefield ready') }, () => {
    mine.ready = true; draw('Everyone is ready. The match is starting.');
    setTimeout(go, PM.cfg.holdMs);
  });
};

// ---------- online ----------
// R: the room as the server sent it, pid: this player, pct: this device's loading so far
PM.renderOnline = (R, pid, pct) => {
  const size = R.size || 5, teams = [0, 1].map(t => {
    const ps = R.players.filter(p => p.team === t).map(p => ({name: p.name, hero: p.hero, you: p.pid === pid, ready: p.ready, off: !p.online, pct: p.pid === pid ? pct : null}));
    for (let i = ps.length; i < size; i++) ps.push({name: 'AI', hero: null, ready: true});
    return ps;
  });
  const on = R.players.filter(p => (p.team === 0 || p.team === 1) && p.online), waiting = on.filter(p => !p.ready).length;
  const M = typeof MODES !== 'undefined' && R.opts ? MODES[R.opts.mode] : null;
  const sub = (M ? M.n : 'Online match') + ' · ' + (waiting ? `Waiting for ${waiting} player${waiting > 1 ? 's' : ''}` : 'Everyone is ready');
  if ($('loading') && $('loading').hidden) uiShow('loading');
  render('Loading match', sub, teams, PM.loadFoot(R, 0));
};
// the most the server still waits: a slow player is played by the AI rather than holding everyone back
PM.loadFoot = (R, since) => { const left = (R.loadIn || 0) - (since || 0); return left > 0 ? 'The match starts when everyone is ready, or in ' + mmss(left) + ' at the latest.' : 'Starting…' };
}
