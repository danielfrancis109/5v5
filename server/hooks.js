// ===== Ascent Arena — server side of an online match =====
// Runs inside the room's sandbox after all the game scripts. The game rules are the same files the browser loads;
// this file only routes human players through playerUpdate, records the moments each player's screen needs
// (hits, deaths, banners, chat) and writes compact snapshots of the world.
// Nothing here draws. The host (server/room.js) talks to this file through the SV object.
const SV = {ev: [], byHero: new Map(), byPid: new Map(), over: null, tick: 0};
{
  const IDS = new WeakMap(); let nextId = 1;
  const id = o => { if (!o || typeof o !== 'object') return 0; let n = IDS.get(o); if (!n) { n = nextId++; IDS.set(o, n) } return n };
  const known = o => !!o && typeof o === 'object' && IDS.has(o);
  SV.id = id;
  const ev = e => { SV.ev.push(e) };
  const R1 = v => Math.round(v * 10) / 10;

  // ---------- a spectator stands in for G.me: no screen, on no team, so every rule treats all players alike ----------
  const SPECTATOR = {kind: 'spectator', team: 2, x: -1e5, y: -1e5, r: 1, dead: true, lv: 1, hp: 0, maxHp: 1, sh: 0, items: [], tp: {}, st: {}, pas: new Set(), cds: [0, 0, 0], ultCd: 0};

  // ---------- nothing on the server shows or plays anything: messages become events for the right players ----------
  const isHuman = h => !!h && h.kind === 'hero' && !h.ai;
  function desc(u) { if (!u) return null; return {n: known(u) ? id(u) : 0, kind: u.kind, team: u.team, core: !!u.core, MK: u.MK || null, key: u.key || null} }
  Object.assign(UI, {
    flash() {}, end() {}, hudPts() {}, rushDone() {},
    flashFor(h, s, snd) { if (isHuman(h)) ev({e: 'fl', to: id(h), s, snd: snd || 0}) },
    bannerFor(h, s) { if (isHuman(h)) ev({e: 'bn', to: id(h), s}) },
    banner(s) { ev({e: 'bn', s}) },
    teamBanner(t, a, b) { ev({e: 'tb', t, a, b}) },
    meBanner(h, a, b) { ev({e: 'mb', h: id(h), a, b}) },
    endFor(t) { if (SV.over == null) { SV.over = t; ev({e: 'end', t}) } },
    feed(k, v, shut) { ev({e: 'fd', k: desc(k), v: desc(v), shut: shut || 0}) },
  });
  Snd.play = () => {}; Snd.init = () => {}; Snd.music = () => {};
  shake = () => {};
  burst = (x, y, col, n, sp, up) => { ev(['b', R1(x), R1(y), col, n, sp, up || 0]) };
  chat = (h, msg) => { if (h) ev({e: 'ch', tm: h.team, h: id(h), m: String(msg)}) };
  pingAt = (x, y, team) => { ev({e: 'pg', tm: team, x: R1(x), y: R1(y)}) };

  // ---------- moments the screens animate ----------
  {const _h = hurt; hurt = function (src, t, a, atk) {
    const ok = !!t && !t.dead && t.kind !== 'ward' && t.kind !== 'crate', hp0 = ok ? t.hp : 0, sh0 = ok ? (t.sh || 0) : 0, big = !!G.bigHit;
    const r = _h(src, t, a, atk);
    if (ok) { const lh = hp0 - t.hp, ls = Math.max(0, sh0 - Math.max(0, t.sh || 0)); if (lh > 0 || ls > 0) ev(['h', known(src) ? id(src) : 0, id(t), Math.round(lh + ls), (lh <= 0 ? 1 : 0) | (atk ? 2 : 0) | (big ? 4 : 0)]) }
    return r }}
  {const _d = die; die = function (t, src) { const was = t.dead; _d(t, src); if (!was && t.dead) ev(['d', id(t), known(src) ? id(src) : 0]) }}
  {const _ta = tryAttack; tryAttack = function (u, t) { const b = u.atkCd; const r = _ta(u, t); if (r && b <= 0 && u.atkCd > 0) ev(['a', id(u), id(t)]); return r }}
  {const _c = cast; cast = function (h, i, aim) { const r = _c(h, i, aim); if (r) ev(['c', id(h), i]); return r }}
  {const _cs = castSpell; castSpell = function (h, dir, slot) { const r = _cs(h, dir, slot); if (r) ev(['s', id(h)]); return r }}

  // ---------- human heroes move from their player's input; every other hero keeps its AI ----------
  {const _au = aiUpdate; aiUpdate = function (h, dt) {
    if (h.ai) return _au(h, dt);
    const P = SV.byHero.get(h), I = P ? P.inp : null;
    input.keys = {}; input.joy.x = I ? I.mx : 0; input.joy.y = I ? I.my : 0; input.atk = !!(I && I.atk); input.mode = I && I.mode ? I.mode : null;
    SET.autoAtk = !I || I.auto !== false;
    return playerUpdate(h, dt) }}

  // ---------- match setup ----------
  // o.ranked: true in a ranked match (skin perks follow HERO_SKINS.PERKS.ranked there).
  // players: [{pid, team, hero, lane, spell, spells, skin, runes}]. spells is [slot1, slot2]. An old client sends only spell, which is slot 1.
  // runes is a rune page {k, s} or null for the hero's recommended page; RP.norm turns anything else into the recommended page.
  // Empty seats get AI heroes, as in a match against AI.
  SV.setup = function (o, players) {
    SET.diff = DIFF[o.diff] ? o.diff : 'normal';
    const humans = players.filter(p => HEROES[p.hero] && (p.team === 0 || p.team === 1));
    const first = humans.find(p => p.team === 0) || {hero: Object.keys(HEROES)[0], lane: 'top'};
    const mo = Object.assign({}, matchOpts, o, {hero: first.hero, lane: first.lane});
    if (!MODES[mo.mode] || mo.mode === 'brawl') mo.mode = 'classic';
    setupMatch(mo);
    G.me.ai = true;   // the hero setupMatch made for "you" is AI until a player takes that seat
    const taken = new Set();
    for (const p of humans) {
      const team = heroes().filter(h => h.team === p.team && h.ai && !taken.has(h));
      const seat = team.find(h => h.lane === p.lane) || team[0];
      if (!seat) continue;
      let key = p.hero; if ([...taken].some(h => h.key === key)) key = Object.keys(HEROES).find(k => ![...taken].some(h => h.key === k));
      const h = mkHero(key, p.team, false, seat.lane); h.lane = seat.lane;
      const ok = k => typeof k === 'string' && SPELLS[k], mate = a => a === 'heal' ? 'flicker' : 'heal';
      let a = p.spells && ok(p.spells[0]) ? p.spells[0] : (ok(p.spell) ? p.spell : 'flicker');
      let b = p.spells && ok(p.spells[1]) ? p.spells[1] : mate(a);
      if (a === b) b = mate(a);
      h.spells = [a, b]; h.spell = a; h.spellCds = [0, 0]; h.spellCd = 0;
      if (typeof RP !== 'undefined') RP.set(h, p.runes || null);
      if (typeof HERO_SKINS === 'object' && p.skin !== 'classic' && HERO_SKINS.valid(p.skin)) {
        h.skin = p.skin;   // sent to every player with the unit
        HERO_SKINS.applyPerk(h, {ranked: !!o.ranked});   // the skin's small perk; HERO_SKINS.PERKS.ranked decides ranked matches
      }
      G.units[G.units.indexOf(seat)] = h; taken.add(h);
      const P = {pid: p.pid, h, inp: {mx: 0, my: 0, atk: false, mode: null, auto: true}};
      SV.byHero.set(h, P); SV.byPid.set(p.pid, P);
    }
    // an AI hero may not share a hero with a player or another AI
    const used = new Set([...taken].map(h => h.key));
    for (const h of heroes()) { if (!h.ai) continue; if (used.has(h.key)) { const k = Object.keys(HEROES).find(x => !used.has(x)); const n = mkHero(k, h.team, true, h.lane); n.lane = h.lane; G.units[G.units.indexOf(h)] = n; used.add(k) } else used.add(h.key) }
    G.me = SPECTATOR; G.running = true; G.net = true; G.paused = false; SV.over = null;
    for (const u of G.units) id(u);
    return [...SV.byPid.values()].map(P => ({pid: P.pid, n: id(P.h), team: P.h.team, key: P.h.key, lane: P.h.lane}));
  };

  SV.step = function (dt) {
    if (SV.over != null) return;
    update(dt * (G.speedMul || 1));
    __clock = G.T;
    if (__timers.length) { const due = __timers.filter(t => t.at <= __clock); for (const t of due) { __timers.splice(__timers.indexOf(t), 1); try { t.f() } catch (e) { console.error(e) } } }
    SV.tick++;
  };

  // ---------- what a player can do: the same calls the buttons make in a match against AI ----------
  const num = v => typeof v === 'number' && isFinite(v);
  const QUICK_OK = new Set(QUICK.map(q => q[1])), CHAT_OK = new Set([...QUICK.map(q => q[0]), 'Look here!']);
  SV.input = function (pid, i) { const P = SV.byPid.get(pid); if (!P || !i) return;
    const mx = num(i.mx) ? Math.max(-1, Math.min(1, i.mx)) : 0, my = num(i.my) ? Math.max(-1, Math.min(1, i.my)) : 0;
    P.inp = {mx, my, atk: !!i.atk, mode: i.mode === 'minion' || i.mode === 'tower' ? i.mode : null, auto: i.auto !== false} };
  SV.act = function (pid, a) { const P = SV.byPid.get(pid); if (!P || !a || SV.over != null) return; const h = P.h;
    switch (a.a) {
      case 'cast': if ([0, 1, 2].includes(a.i)) cast(h, a.i, a.aim && num(a.aim.dx) && num(a.aim.dy) ? {dx: a.aim.dx, dy: a.aim.dy, f: num(a.aim.f) ? a.aim.f : 1} : null); break;
      case 'learn': if ([0, 1, 2].includes(a.i)) learn(h, a.i); break;
      case 'ultra': ultra(h, a.aim && num(a.aim.dx) && num(a.aim.dy) ? {dx: a.aim.dx, dy: a.aim.dy, f: num(a.aim.f) ? Math.max(0, Math.min(1, a.aim.f)) : 1} : null); break;
      case 'spell': castSpell(h, Array.isArray(a.dir) && num(a.dir[0]) && num(a.dir[1]) ? [a.dir[0], a.dir[1]] : undefined, a.slot === 1 ? 1 : 0); break;
      case 'ord': { if ((a.k !== 'arrows' && a.k !== 'bomb') || !num(a.n)) break; const tw = G.units.find(u => u.kind === 'tower' && id(u) === a.n); if (tw) towerOrd(h, tw, a.k); break }
      case 'ward': { let x = num(a.x) ? a.x : h.x, y = num(a.y) ? a.y : h.y; if (Math.hypot(x - h.x, y - h.y) > 120) { x = h.x; y = h.y } if (!h.dead) placeWard(h, x, y); break }
      case 'active': useActive(h); break;
      case 'buy': if (typeof a.id === 'string' && Object.hasOwn(IT, a.id)) buy(h, a.id); break;
      case 'up': if (Number.isInteger(a.i)) upgrade(h, a.i); break;
      case 'sell': if (Number.isInteger(a.i)) sell(h, a.i); break;
      case 'recall': recall(h); break;
      case 'train': if (typeof a.k === 'string' && Object.hasOwn(TP, a.k)) train(h, a.k); break;
      case 'quick': if (QUICK_OK.has(a.k)) quick(a.k, h); break;
      case 'ping': if (num(a.x) && num(a.y)) pingAt(Math.max(0, Math.min(W, a.x)), Math.max(0, Math.min(H, a.y)), h.team); break;
      case 'chat': if (CHAT_OK.has(a.m)) chat(h, a.m); break;
      case 'lock': { const t = G.units.find(u => u.kind === 'hero' && id(u) === a.n && u.team !== h.team && !u.dead); h.lock = t || null; h.lockT = G.T + 6; break }
    } };
  // the match clock, and a team giving up after a surrender vote (server/fairplay.js): the other team wins
  SV.time = () => G.T;
  SV.surrender = function (team) { if (SV.over != null || (team !== 0 && team !== 1)) return; ev({e: 'ff', t: team}); UI.endFor(1 - team) };
  // a player who leaves keeps their hero in the match as AI; coming back hands it over again
  SV.setAI = function (pid, on) { const P = SV.byPid.get(pid); if (!P) return; const h = P.h; h.ai = !!on; if (on) { if (h.sp) aiLearn(h); if (h.pts) aiSpend(h) } };

  // ---------- snapshots ----------
  // Each broadcast sends only what changed since the last one. A player who joins gets everything once.
  const SKIP = new Set(['H', 'M', 'camp', 'path', 'contrib', 'hit', 'goal', 'mons', 'atkCd', 'life', 'px', 'py', 'tick', 'onHit', 'boom', 'done', 'recv']);   // recv (death recap) is rebuilt by each player from hit events
  const KEEP_ = new Set();   // client-side timers (attack swing etc.) come from events instead
  const POS = new Set(['x', 'y', 'hx', 'hy', 'vx', 'vy', 'dvx', 'dvy', 'hp', 'maxHp', 'sh', 'gold', 'xp', 'dmgDealt', 'earned']);
  function rnd(k, v) { if (Number.isInteger(v)) return v; if (POS.has(k)) { const a = Math.abs(v); return a >= 100 ? Math.round(v) : a >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100 } return Math.abs(v) < 1 ? Math.round(v * 100) / 100 : Math.round(v * 10) / 10 }   // timers to a tenth of a second
  function val(k, v, d) {
    if (v == null) return null; const t = typeof v;
    if (t === 'number') return isFinite(v) ? rnd(k, v) : null;
    if (t === 'string' || t === 'boolean') return v;
    if (t !== 'object') return undefined;
    if (known(v)) return {$u: id(v)};
    if (v instanceof Set) return k === 'pas' ? {$s: [...v]} : undefined;
    if (v instanceof Map || v instanceof WeakMap) return undefined;
    if (k === 'items') return v.map(o => [o.id, o.tier, Math.round(o.spent || 0)]);
    if (d > 2) return undefined;
    if (Array.isArray(v)) return v.map(x => { const s = val('', x, d + 1); return s === undefined ? null : s });
    const proto = Object.getPrototypeOf(v); if (proto !== Object.prototype && proto !== null) return undefined;
    const o = {}; for (const kk in v) { const s = val(kk, v[kk], d + 1); if (s !== undefined) o[kk] = s } return o;
  }
  function ser(o) { const r = {}; for (const k of Object.keys(o)) { if ((k[0] === '_' && !KEEP_.has(k)) || SKIP.has(k)) continue; const s = val(k, o[k], 0); if (s !== undefined) r[k] = s } return r }
  // camps hold their monsters as units; send only what the map shows
  const serCamp = c => ({k: c.k, x: c.x, y: c.y, alive: !!c.alive, timer: rnd('', c.timer || 0)});
  const TABLES = {u: () => G.units, p: () => G.projs, fd: () => G.fields, tr: () => G.traps || [], wl: () => G.walls || [], ar: () => G.arenas || [], ul: () => G.ults || [], cp: () => G.camps, rn: () => G.runes, sh: () => G.shards || []};
  const SERS = {cp: serCamp};
  const GKEYS = ['T', 'kills', 'drakeT', 'titanT', 'waveT', 'crateT', 'night', 'fog', 'nightOn', 'speedMul', 'lanesOn', 'matchMode', 'mode', 'eggOn', 'eggBits', 'eggT', 'eggStall', 'seal', 'colT'];
  const prev = {}; for (const k in TABLES) prev[k] = new Map(); const prevG = {};
  const sentFx = new WeakSet();
  function diffTable(k) {
    const cur = new Map(), out = {}, f = SERS[k] || ser; let any = false;
    for (const o of TABLES[k]()) {
      const n = id(o), rec = f(o), keys = {}, p = prev[k].get(n), ch = {}; let c = 0;
      for (const kk in rec) { const v = rec[kk], s = v !== null && typeof v === 'object' ? JSON.stringify(v) : v; keys[kk] = s; if (!p || p.keys[kk] !== s) { ch[kk] = v; c++ } }
      if (p) for (const kk in p.keys) if (!(kk in rec)) { ch[kk] = null; c++ }
      cur.set(n, {rec, keys}); if (c) { out[n] = ch; any = true }
    }
    const rm = []; for (const n of prev[k].keys()) if (!cur.has(n)) rm.push(n);
    prev[k] = cur; return any || rm.length ? {c: out, rm} : null;
  }
  function globals() { const g = {}; for (const k of GKEYS) { const v = val(k, G[k], 0); if (v !== undefined) g[k] = v } return g }
  function newFx() { const out = []; for (const f of G.fx) { if (sentFx.has(f)) continue; sentFx.add(f); if (f.k === 'num' && typeof f.txt === 'number') continue; out.push(ser(f)) } return out }
  // the next change set, and the events since the last one
  SV.delta = function () {
    const d = {t: SV.tick}; for (const k in TABLES) { const r = diffTable(k); if (r) d[k] = r }
    const g = globals(), gc = {}; let gn = 0; for (const k in g) { const s = JSON.stringify(g[k]); if (prevG[k] !== s) { gc[k] = g[k]; prevG[k] = s; gn++ } } if (gn) d.g = gc;
    const fx = newFx(); if (fx.length) d.fx = fx;
    const e = SV.ev; SV.ev = [];
    return {snap: JSON.stringify(d), ev: e};
  };
  // everything as of the last change set
  SV.full = function () {
    const d = {t: SV.tick, full: 1, g: globals()};
    for (const k in TABLES) { const c = {}; for (const [n, v] of prev[k]) c[n] = v.rec; d[k] = {c, rm: []} }
    return JSON.stringify(d);
  };
}
