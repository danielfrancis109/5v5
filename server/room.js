// ===== Ascent Arena — a game room: lobby, match and the players' connections =====
'use strict';
const vm = require('vm');
const crypto = require('crypto');
const { makeContext } = require('./sandbox');

const TICK = 1 / 20;              // the match advances 20 times a second, and every step is sent to the players
const MAX_PLAYERS = 10;
const END_HOLD_MS = 8000;         // after a win the room stays on the result before returning to the lobby
// an open (quick match) lobby starts by itself: QUICK_WAIT after the first player arrives, sooner when every seat is taken
const QUICK_WAIT = +process.env.QUICK_WAIT_MS || 45000;
// tests replace crypto.randomInt so a free hero is the same hero every run
let _testSeed = +process.env.TEST_SEED || 0;
function testIndex(n) {
  if (!_testSeed) return crypto.randomInt(n);
  _testSeed = Math.imul(_testSeed, 1664525) + 1013904223 | 0;
  return Math.min(n - 1, Math.floor(((_testSeed >>> 0) / 4294967296) * n));
}
const FULL_WAIT = Math.min(5000, QUICK_WAIT);
const LATE_JOIN_MS = Math.min(15000, QUICK_WAIT);   // someone who joins near the end still gets this long to pick
// a ranked lobby gives everyone this long to pick a hero (5 s once everyone has picked)
const RANKED_PICK = +process.env.RANKED_PICK_MS || 45000;

// heroes, spells, modes and skin lines come from the game files themselves
let CATALOG = null;
function catalog() {
  if (!CATALOG) CATALOG = vm.runInContext(
    '({heroes:Object.keys(HEROES),spells:Object.keys(SPELLS),lanes:LANE_KEYS,modes:Object.keys(MODES).filter(m=>m!=="brawl"),diffs:Object.keys(DIFF),skins:typeof HERO_SKINS==="object"?HERO_SKINS.order:[]})', makeContext());
  return CATALOG;
}

// A rune page from a client: null (recommended), or {k, s:[0-2, 0-2, 0-2]}. The match checks the keystone itself (RP.norm).
function cleanRunes(r) {
  if (!r || typeof r !== 'object' || typeof r.k !== 'string' || r.k.length > 16 || !Array.isArray(r.s) || r.s.length !== 3) return null;
  const s = r.s.map(v => (v === 0 || v === 1 || v === 2 ? v : 0));
  return { k: r.k, s };
}
const spellOk = (list, k) => typeof k === 'string' && list.includes(k);
const mateSpell = a => a === 'heal' ? 'flicker' : 'heal';
// Two distinct catalog spells. A lone spell (old clients) is slot 1; the other slot stays if it still differs.
function pairSpells(list, raw, fallback, keepSecond) {
  const ok = k => spellOk(list, k);
  let a, b;
  if (Array.isArray(raw)) {
    a = ok(raw[0]) ? raw[0] : (ok(fallback) ? fallback : 'flicker');
    b = ok(raw[1]) ? raw[1] : (ok(keepSecond) && keepSecond !== a ? keepSecond : mateSpell(a));
  } else if (ok(raw)) {
    a = raw;
    b = ok(keepSecond) && keepSecond !== a ? keepSecond : mateSpell(a);
  } else { a = 'flicker'; b = 'heal' }
  if (a === b) b = mateSpell(a);
  if (!ok(b) || a === b) b = list.find(k => k !== a) || 'heal';
  return [a, b];
}

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.randomBytes(5), b => CODE_CHARS[b % CODE_CHARS.length]).join('');
const newPid = () => crypto.randomBytes(12).toString('base64url');
const cleanName = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16) || 'Player';

class Room {
  constructor(code, o) {
    this.code = code;
    this.pub = !!(o && o.pub);    // open: quick match players can be placed here
    // ranked: {teams: [[accountId…], [accountId…]], onEnd(room, winner), onCancel(room, dodgerIds)}.
    // Only those accounts can join, their teams are fixed, and there is no AI: an empty seat cancels the match.
    this.ranked = o && o.ranked ? o.ranked : null;
    this.roster = new Map();      // accountId -> team, in a ranked room
    this.created = Date.now();
    this.startAt = 0; this.cd = null;
    this.players = new Map();     // pid -> {pid, name, team, hero, lane, spell, spells, ws, seat}
    this.host = null;
    this.state = 'lobby';
    this.opts = { mode: 'classic', size: 5, lanes: 4, fog: true, night: true, speed: 1, theme: 'summer', diff: 'normal' };
    this.ctx = null; this.SV = null; this.timer = null; this.emptySince = Date.now();
    if (this.ranked) {
      this.ranked.teams.forEach((ids, t) => ids.forEach(id => this.roster.set(id, t)));
      const size = this.ranked.teams[0].length;
      Object.assign(this.opts, size === 5 ? { mode: 'classic' } : size === 1 ? { mode: 'duel' } : { mode: 'custom', size, lanes: Math.min(4, size) });
      this.startAt = Date.now() + RANKED_PICK;
    }
  }

  // ---------- people ----------
  join(ws, msg) {
    const acct = ws.account || null;
    if (this.ranked && (!acct || !this.roster.has(acct.id))) return this.err(ws, 'This ranked match is only for the players in it.');
    let p = msg.pid && this.players.get(msg.pid);
    if (p && p.accountId && (!acct || acct.id !== p.accountId)) p = null;   // a signed-in seat is only taken back by the same account
    if (!p && acct) p = [...this.players.values()].find(o => o.accountId === acct.id) || null;
    if (p) { if (p.ws && p.ws !== ws) { try { p.ws.close(4000, 'Opened in another tab') } catch (e) {} } p.ws = ws; if (!p.accountId) p.name = cleanName(msg.name || p.name) }
    else {
      if (this.players.size >= MAX_PLAYERS) return this.err(ws, 'This room is full (10 players).');
      p = { pid: newPid(), name: cleanName(acct ? acct.name : msg.name), team: this.ranked ? this.roster.get(acct.id) : this.openTeam(), hero: null, lane: null, spell: 'flicker', spells: ['flicker', 'heal'], ws, seat: null, accountId: acct ? acct.id : null };
      this.players.set(p.pid, p);
      if (this.startAt && this.state === 'lobby' && p.team >= 0) this.startAt = Math.max(this.startAt, Date.now() + LATE_JOIN_MS);
    }
    ws.room = this; ws.pid = p.pid;
    if (!this.host || !this.players.get(this.host)) this.host = p.pid;
    this.emptySince = null;
    this.send(ws, { t: 'joined', code: this.code, pid: p.pid, catalog: catalog() });
    if (this.state === 'match') {
      // back in a match: take the hero over from the AI again. Someone new watches until the next match.
      if (p.seat) this.SV.setAI(p.pid, false);
      this.send(ws, { t: 'start', seats: this.seats, opts: this.opts, you: p.seat ? p.seat.n : 0 });
      p.needFull = true;
    }
    this.broadcastRoom();
  }
  leave(ws) {
    const p = this.players.get(ws.pid); if (!p || p.ws !== ws) return;
    p.ws = null;
    if (this.state === 'match' && p.seat) this.SV.setAI(p.pid, true);   // the hero plays on as AI
    if (this.ranked && this.state === 'lobby') return this.cancel([p.accountId]);   // leaving a ranked lobby calls the match off
    if (this.state === 'lobby' || !p.seat) this.players.delete(p.pid);
    if (this.host === p.pid) { const next = [...this.players.values()].find(o => o.ws); this.host = next ? next.pid : null }
    if (![...this.players.values()].some(o => o.ws)) { this.emptySince = Date.now() }
    this.broadcastRoom();
  }
  openTeam() { const n = t => [...this.players.values()].filter(p => p.team === t).length, s = this.teamSize(); if (n(0) >= s && n(1) >= s) return -1; return n(0) <= n(1) ? 0 : 1 }
  seated() { return [...this.players.values()].filter(p => p.ws && (p.team === 0 || p.team === 1)).length }
  seatsOpen() { return 2 * this.teamSize() - [...this.players.values()].filter(p => p.team === 0 || p.team === 1).length }
  // can quick match place someone here?
  canQuickJoin() { return this.pub && !this.ranked && this.state === 'lobby' && this.players.size < MAX_PLAYERS && this.seatsOpen() > 0 }
  teamSize() { return this.opts.mode === 'duel' ? 1 : this.opts.mode === 'custom' ? this.opts.size : 5 }
  laneList() { const C = catalog(); if (this.opts.mode === 'duel') return ['upm']; const l = this.opts.mode === 'custom' ? C.lanes.slice(0, this.opts.lanes) : C.lanes; return this.teamSize() >= 3 ? [...l, 'jungle'] : l }

  // ---------- messages from a player ----------
  handle(ws, m) {
    const p = this.players.get(ws.pid); if (!p || p.ws !== ws) return;
    const C = catalog();
    switch (m.t) {
      case 'pick': {
        if (this.state !== 'lobby') return;
        if (this.ranked) { if (m.team != null) delete m.team; if (typeof m.name === 'string') delete m.name }   // ranked teams and names are fixed
        if (m.team === 0 || m.team === 1) { const n = [...this.players.values()].filter(o => o !== p && o.team === m.team).length; if (n < this.teamSize()) p.team = m.team; else this.err(ws, 'That team is full.') }
        if (m.team === -1) p.team = -1;   // watch the lobby without a seat
        if (m.hero === null || (typeof m.hero === 'string' && C.heroes.includes(m.hero))) {
          if (m.hero && [...this.players.values()].some(o => o !== p && o.hero === m.hero)) this.err(ws, 'Another player already picked that hero.'); else p.hero = m.hero;
        }
        if (typeof m.lane === 'string' && (C.lanes.includes(m.lane) || m.lane === 'jungle')) p.lane = m.lane;
        if (Array.isArray(m.spells) || typeof m.spell === 'string') {
          const keep = p.spells && p.spells[1];
          p.spells = pairSpells(C.spells, Array.isArray(m.spells) ? m.spells : m.spell, typeof m.spell === 'string' ? m.spell : p.spell, keep);
          p.spell = p.spells[0];
        }
        if ('runes' in m) p.runes = cleanRunes(m.runes);
        if (typeof m.skin === 'string') p.skin = (C.skins || []).includes(m.skin) ? m.skin : 'classic';   // cosmetic only
        if (typeof m.name === 'string') p.name = cleanName(m.name);
        return this.broadcastRoom();
      }
      case 'opts': {
        if (this.state !== 'lobby' || p.pid !== this.host || !m.opts || this.ranked) return;
        const o = m.opts, O = this.opts;
        if (C.modes.includes(o.mode)) O.mode = o.mode;
        if ([1, 2, 3, 4, 5].includes(o.size)) O.size = o.size;
        if ([1, 2, 3, 4].includes(o.lanes)) O.lanes = o.lanes;
        for (const k of ['fog', 'night']) if (typeof o[k] === 'boolean') O[k] = o[k];
        if ([1, 1.5, 2].includes(o.speed)) O.speed = o.speed;
        if (['summer', 'snow'].includes(o.theme)) O.theme = o.theme;
        if (C.diffs.includes(o.diff)) O.diff = o.diff;
        if (typeof o.pub === 'boolean') this.pub = o.pub;
        // players over the new team size watch until a seat opens
        for (const t of [0, 1]) { const on = [...this.players.values()].filter(q => q.team === t); on.slice(this.teamSize()).forEach(q => { q.team = -1 }) }
        return this.broadcastRoom();
      }
      case 'start': {
        if (this.state !== 'lobby' || p.pid !== this.host || this.ranked) return;
        const seated = [...this.players.values()].filter(q => q.ws && (q.team === 0 || q.team === 1));
        if (!seated.length) return this.err(ws, 'Pick a team first.');
        if (this.startAt) { this.startAt = Date.now(); return this.autoStart() }   // open lobby: whoever has not picked gets a free hero
        if (seated.some(q => !q.hero)) return this.err(ws, 'Everyone on a team needs to pick a hero.');
        return this.startMatch(seated);
      }
      case 'wait': {   // the host gives an open lobby more time to fill
        if (this.state !== 'lobby' || p.pid !== this.host || !this.startAt || this.ranked) return;
        this.startAt = Math.min(Date.now() + 120000, this.startAt + 30000);
        return this.broadcastRoom();
      }
      case 'in': if (this.state === 'match') this.SV.input(p.pid, m); return;
      case 'act': if (this.state === 'match') { this.SV.act(p.pid, m); this.publish(); } return;
      case 'ping': return this.send(ws, { t: 'pong', c: m.c });
      case 'tick': {
        // Tests step the match themselves. A live room still ticks on its own; this only exists when TEST_CLOCK is set.
        if (process.env.TEST_CLOCK !== '1') return;
        if (this.state === 'lobby') { if (this.startAt) { this.startAt = Date.now(); return this.autoStart() } return }
        if (this.state !== 'match' || !this.SV) return;
        const n = Math.max(1, Math.min(40, m.n | 0 || 1));
        for (let i = 0; i < n; i++) this.step();
        return;
      }
    }
  }

  // ---------- the match ----------
  // ---------- the countdown of an open lobby ----------
  // Called whenever the room changes. An open lobby with someone seated counts down; at zero, players who
  // have not picked get a free hero and the match starts, with AI in every empty seat.
  armCountdown() {
    clearTimeout(this.cd); this.cd = null;
    if (this.ranked) {
      if (this.state !== 'lobby') return;
      const now = Date.now(), seated = [...this.players.values()].filter(q => q.team === 0 || q.team === 1);
      if (seated.length === this.roster.size && seated.every(q => q.hero)) this.startAt = Math.min(this.startAt, now + FULL_WAIT);
      this.cd = setTimeout(() => this.autoStart(), Math.max(0, this.startAt - now));
      return;
    }
    if (!this.pub || this.state !== 'lobby' || !this.seated()) { this.startAt = 0; return }
    const now = Date.now();
    if (!this.startAt) this.startAt = now + QUICK_WAIT;
    if (this.seatsOpen() <= 0) this.startAt = Math.min(this.startAt, now + FULL_WAIT);
    this.cd = setTimeout(() => this.autoStart(), Math.max(0, this.startAt - now));
  }
  autoStart() {
    this.cd = null;
    if ((!this.pub && !this.ranked) || this.state !== 'lobby') return;
    if (Date.now() < this.startAt - 20) return this.armCountdown();
    const seated = [...this.players.values()].filter(q => q.ws && (q.team === 0 || q.team === 1));
    if (this.ranked) {   // everyone has to be here: a missing player calls the match off
      const here = new Set(seated.map(q => q.accountId));
      const missing = [...this.roster.keys()].filter(id => !here.has(id));
      if (missing.length) return this.cancel(missing);
    }
    if (!seated.length) { this.startAt = 0; return this.broadcastRoom() }
    const C = catalog(), taken = new Set(seated.map(q => q.hero).filter(Boolean));
    for (const q of seated) if (!q.hero) {
      const free = C.heroes.filter(k => !taken.has(k));
      q.hero = free[testIndex(free.length)]; taken.add(q.hero);
    }
    this.startMatch(seated);
  }

  startMatch(seated) {
    clearTimeout(this.cd); this.cd = null; this.startAt = 0;
    this.ctx = makeContext();
    this.SV = vm.runInContext('SV', this.ctx);
    const lanes = this.laneList();
    const seats = this.SV.setup(Object.assign({}, this.opts), seated.map(q => ({ pid: q.pid, team: q.team, hero: q.hero, lane: lanes.includes(q.lane) ? q.lane : lanes[0], spell: q.spell, spells: q.spells, skin: q.skin, runes: q.runes || null })));
    this.seats = seats;
    for (const q of this.players.values()) q.seat = seats.find(s => s.pid === q.pid) || null;
    this.state = 'match';
    this.SV.delta();            // first change set: everything, kept for players who join
    for (const q of this.players.values()) if (q.ws) { this.send(q.ws, { t: 'start', seats, opts: this.opts, you: q.seat ? q.seat.n : 0 }); q.needFull = true }
    this.broadcastRoom();
    if (process.env.TEST_CLOCK === '1') { this.step(); return }   // one opening snapshot, then the tests step the match themselves
    let next = Date.now();
    const loop = () => {
      if (this.state !== 'match') return;
      // nobody is connected: the hero would only be playing for an empty room. Pausing keeps the
      // process free to answer the next lobby; a rejoin resumes from this moment.
      if (!this.live()) { this.timer = setTimeout(loop, 400); return }
      const now = Date.now();
      if (now - next > 1000) next = now;   // the server stalled: carry on rather than race to catch up
      let steps = 0;
      const t0 = Date.now();
      // one short slice, then yield, so a join or a spell is never stuck behind a catch-up burst.
      // Under TEST_CLOCK a slow host is allowed a longer slice so the sim does not fall behind the tests.
      const slice = process.env.TEST_CLOCK === '1' ? 40 : 12, cap = process.env.TEST_CLOCK === '1' ? 8 : 4;
      while (next <= now && steps < cap && (steps === 0 || Date.now() - t0 < slice)) { this.step(); next += TICK * 1000; steps++ }
      this.timer = setTimeout(loop, Math.max(1, next - Date.now()));
    };
    loop();
  }
  live() { for (const p of this.players.values()) if (p.ws && p.ws.readyState === 1) return true; return false }
  step() {
    try { this.SV.step(TICK) } catch (e) { console.error('room', this.code, 'step failed:', e); }
    this.publish();
  }
  // the latest change set, sent now. Spell casts publish here, so a cooldown is not waiting on the next tick.
  publish() {
    if (!this.SV) return;
    const { snap, ev } = this.SV.delta();
    // events go to everyone, to one team, or to one player
    const common = [], byTeam = [[], []], byHero = new Map();
    for (const e of ev) {
      const s = JSON.stringify(e);
      if (Array.isArray(e) || (e.to == null && e.tm == null)) common.push(s);
      else if (e.to != null) { if (!byHero.has(e.to)) byHero.set(e.to, []); byHero.get(e.to).push(s) }
      else if (e.tm === 0 || e.tm === 1) byTeam[e.tm].push(s);
      else common.push(s);
    }
    let full = null;
    for (const p of this.players.values()) {
      const ws = p.ws; if (!ws || ws.readyState !== 1) continue;
      if (ws.bufferedAmount > 512 * 1024) { p.needFull = true; continue }   // a slow connection catches up with one full copy later
      const team = p.seat ? p.seat.team : -1, mine = p.seat ? byHero.get(p.seat.n) : null;
      const parts = common.concat(team >= 0 ? byTeam[team] : [], mine || []);
      const s = p.needFull ? (full = full || this.SV.full()) : snap;
      p.needFull = false;
      ws.send('{"t":"s","s":' + s + ',"e":[' + parts.join(',') + ']}');
    }
    if (this.SV.over != null && !this.endAt) {
      this.endAt = Date.now() + END_HOLD_MS;
      if (this.ranked && !this.reported) {
        this.reported = true;
        const teams = [0, 1].map(t => (this.seats || []).filter(s => s.team === t).map(s => (this.players.get(s.pid) || {}).accountId).filter(Boolean));
        try { this.ranked.onEnd && this.ranked.onEnd(this, this.SV.over, teams) } catch (e) { console.error('room', this.code, 'ranked result failed:', e) }
      }
    }
    if (this.endAt && Date.now() > this.endAt) this.toLobby();
  }
  toLobby() {
    clearTimeout(this.timer); this.timer = null;
    if (this.ranked) {   // a ranked room is used for one match only
      for (const p of this.players.values()) { this.send(p.ws, { t: 'ranked', state: 'over', code: this.code }); if (p.ws && p.ws.room === this) p.ws.room = null }
      return this.close();
    }
    this.state = 'lobby'; this.ctx = null; this.SV = null; this.seats = null; this.endAt = 0; this.startAt = 0;
    for (const p of [...this.players.values()]) { p.seat = null; if (!p.ws) this.players.delete(p.pid) }
    if (this.host && !this.players.has(this.host)) { const n = [...this.players.values()][0]; this.host = n ? n.pid : null }
    this.broadcastRoom();
  }
  close() { clearTimeout(this.timer); clearTimeout(this.cd); this.state = 'closed'; this.ctx = null; this.SV = null; this.emptySince = this.emptySince || Date.now() }
  // a ranked lobby that cannot start: tell everyone, and let the server put the others back in the queue
  cancel(dodgers) {
    if (this.state !== 'lobby') return;
    const ids = (dodgers || []).filter(Boolean);
    for (const p of this.players.values()) { this.send(p.ws, { t: 'ranked', state: 'cancelled', you: ids.includes(p.accountId) }); if (p.ws && p.ws.room === this) p.ws.room = null }
    this.close();
    try { this.ranked.onCancel && this.ranked.onCancel(this, ids) } catch (e) { console.error('room', this.code, 'ranked cancel failed:', e) }
  }

  // ---------- sending ----------
  roomInfo() {
    return { t: 'room', code: this.code, host: this.host, state: this.state, opts: this.opts, size: this.teamSize(), lanes: this.laneList(),
      pub: this.pub, ranked: !!this.ranked, startIn: this.startAt ? Math.max(0, this.startAt - Date.now()) : 0,
      players: [...this.players.values()].map(p => ({ pid: p.pid, name: p.name, team: p.team, hero: p.hero, lane: p.lane, spell: p.spell, spells: p.spells || [p.spell || 'flicker', 'heal'], online: !!p.ws, n: p.seat ? p.seat.n : 0,
        acct: !!p.accountId, rank: this.ranked && this.ranked.rankOf ? this.ranked.rankOf(p.accountId) : undefined })) };
  }
  broadcastRoom() { this.armCountdown(); const s = JSON.stringify(this.roomInfo()); for (const p of this.players.values()) if (p.ws && p.ws.readyState === 1) p.ws.send(s) }
  send(ws, o) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(o)) }
  err(ws, m) { this.send(ws, { t: 'err', m }) }
}

module.exports = { Room, newCode, catalog, TICK };
