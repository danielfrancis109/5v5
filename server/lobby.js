// ===== Ascent Arena — what a game connection can ask for, outside a match =====
// server.js hands every message from a WebSocket here. A socket (ws) only needs send(), close() and
// readyState, so the tests drive this with stand-ins.
//
//   {t:'quick', name} / {t:'create', name, pub} / {t:'join', code, pid, name} / {t:'leave'}   rooms, as before
//   {t:'auth', token}           sign this connection in (token from the HTTP API); {t:'auth'} signs it out
//                               -> {t:'auth', ok, profile}
//   {t:'rq', on: true|false}    join or leave the ranked queue (signed in only; a party leader queues the party)
//                               -> {t:'rq', state:'queued'|'off'|'found', ...}
//   {t:'fr'|'pt'|'say'|'st', …} friends, parties and chat: server/social.js, docs/SOCIAL.md
//   everything else goes to the player's room
'use strict';
const { Room, newCode } = require('./room');

const DODGE_MS = +process.env.RANKED_DODGE_MS || 5 * 60e3;   // leaving a ranked lobby keeps you out of the queue this long
const RANKED_PARTY = +process.env.RANKED_PARTY_MAX || 2;     // the biggest party that can queue for ranked together

function makeLobby(o) {
  const { rooms, accounts, ranked, mm } = o;
  const social = o.social || null;
  const fairplay = o.fairplay || null;   // server/fairplay.js: who played each match, for honor and reports
  const skins = o.skins || null;
  const maxRooms = o.maxRooms || 30;
  const now = o.now || Date.now;
  const locked = new Map();   // accountId -> time the ranked queue opens again for them
  const send = (ws, m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)) };
  const open = ws => ws && ws.readyState === 1;

  function newRoom(opts) {
    if (rooms.size >= maxRooms) return null;
    let code; do code = newCode(); while (rooms.has(code));
    const room = new Room(code, Object.assign({ fairplay, accounts, skins }, opts)); rooms.set(code, room); return room;
  }
  // the queue entry this connection waits in, and its own place in it
  function queued(ws) {
    const e = ws.account && mm.find(ws.account.id);
    const me = e && e.members.find(x => x.id === ws.account.id);
    return me && me.data.ws === ws ? e : null;
  }
  // leaving the queue takes the whole party out; the others are told why
  function leaveQueue(ws, why) {
    const e = queued(ws); if (!e) return;
    mm.remove(ws.account.id);
    for (const x of e.members) if (x.data.ws !== ws) send(x.data.ws, { t: 'rq', state: 'off', m: why || ws.account.name + ' stopped the search.' });
  }
  function queueState(ws) {
    const e = queued(ws);
    return e ? { t: 'rq', state: 'queued', since: e.since, waiting: mm.size, rating: e.rating, party: e.members.length > 1 ? e.members.map(x => (accounts.get(x.id) || {}).name) : undefined } : { t: 'rq', state: 'off' };
  }
  // put players back in the queue after a call-off, keeping parties together and everyone's place
  function requeue(list) {
    const groups = new Map();
    for (const e of list) { const k = e.party || e.id; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e) }
    for (const g of groups.values()) { mm.addGroup(g.map(e => ({ id: e.id, rating: e.rating, data: e.data })), Math.min(...g.map(e => e.since))); for (const e of g) send(e.data.ws, queueState(e.data.ws)) }
  }
  const follower = ws => social && social.follower(ws);
  const notLeader = { t: 'err', m: 'Your party leader picks what to play. Leave the party to play on your own.' };

  function onMessage(ws, m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'auth') {
      const a = m.token ? accounts.byToken(m.token) : null;
      if (ws.account && (!a || a.id !== ws.account.id)) { leaveQueue(ws); if (social) social.detach(ws) }
      ws.account = a;
      if (m.token && !a) return send(ws, { t: 'auth', ok: false, m: 'Your sign-in has run out. Sign in again.' });
      send(ws, { t: 'auth', ok: !!a, profile: a ? accounts.ownProfile(a) : null });
      if (a && social && ws.socialId !== a.id) social.attach(ws);
      // signing in after joining a room still attaches the account, so owned skins can be checked
      if (a && ws.room && ws.pid) {
        const seat = ws.room.players.get(ws.pid);
        if (seat && !seat.accountId) { seat.accountId = a.id; seat.name = a.name; ws.room.broadcastRoom() }
      }
      return;
    }
    if (m.t === 'fr' || m.t === 'pt' || m.t === 'say' || m.t === 'st') { if (social) social.onMessage(ws, m); return }
    if (m.t === 'rq') {
      if (!m.on) { leaveQueue(ws); return send(ws, { t: 'rq', state: 'off' }) }
      if (!ws.account || !accounts.get(ws.account.id)) return send(ws, { t: 'rq', state: 'off', m: 'Sign in to play ranked.' });
      if (follower(ws)) return send(ws, { t: 'rq', state: 'off', m: 'Your party leader starts the ranked search.' });
      const id = ws.account.id, until = locked.get(id) || 0;
      if (social && social.partySize(id) > 1) return queueParty(ws);
      if (until > now()) return send(ws, { t: 'rq', state: 'off', m: 'You left a ranked lobby, so the ranked queue opens again in ' + Math.ceil((until - now()) / 60000) + ' min.', until });
      if (ws.room) {
        const me = ws.room.players.get(ws.pid), st = ws.room.state;
        // a seat in a match, or on its loading screen, is kept for this player: they finish that first
        if (me && (me.seat || (st === 'loading' && (me.team === 0 || me.team === 1)))) return send(ws, { t: 'rq', state: 'off', m: 'Finish your match first.' });
        ws.room.leave(ws); ws.room = null;
      }
      const old = mm.find(id);
      if (old && old.members.length > 1) mm.remove(id);
      const mine = old && old.members.length === 1 ? old : null;
      if (mine && mine.data.ws !== ws) { send(mine.data.ws, { t: 'rq', state: 'off', m: 'You joined the ranked queue somewhere else.' }); mine.data.ws = mine.members[0].data.ws = ws }
      else if (!mine) mm.add(id, ranked.rating(id), { ws });
      return send(ws, queueState(ws));
    }
    if (m.t === 'create' || m.t === 'quick') {
      if (follower(ws)) return send(ws, notLeader);
      leaveQueue(ws);
      if (ws.room) { ws.room.leave(ws); ws.room = null }
      // quick match: the open lobby with the most players waiting (with room for the whole party), else a new open lobby
      if (m.t === 'quick') {
        const n = social && ws.account ? social.partySize(ws.account.id) : 1;
        const best = [...rooms.values()].filter(r => r.canQuickJoin() && (n < 2 || social.fits(r, n))).sort((a, b) => b.seated() - a.seated() || a.created - b.created)[0];
        if (best) { best.join(ws, { name: m.name }); return joined(ws) }
      }
      const room = newRoom({ pub: m.t === 'quick' || m.pub !== false });
      if (!room) return send(ws, { t: 'err', m: 'The server is busy. Try again in a few minutes.' });
      room.join(ws, { name: m.name }); return joined(ws);
    }
    if (m.t === 'join') {
      const room = rooms.get(String(m.code || '').toUpperCase());
      if (!room || room.state === 'closed') return send(ws, { t: 'err', m: 'No room with that code. Ask for a new link.', code: 'noroom' });
      leaveQueue(ws);
      if (ws.room && ws.room !== room) ws.room.leave(ws);
      room.join(ws, m); return joined(ws);
    }
    if (m.t === 'leave') { if (ws.room) { ws.room.leave(ws); ws.room = null } return }
    if (ws.room) ws.room.handle(ws, m);
  }
  function onClose(ws) { leaveQueue(ws, ws.account ? ws.account.name + ' went offline, so the search stopped.' : null); if (ws.room) ws.room.leave(ws); if (social) social.detach(ws) }
  // after a join: a party sits together, and a leader brings the party
  function joined(ws) { if (social && ws.room) social.afterJoin(ws) }

  // a party leader starts a ranked search for the whole party
  function queueParty(ws) {
    const id = ws.account.id, p = social.party(id);
    const off = m => send(ws, { t: 'rq', state: 'off', m });
    if (p.members.length > RANKED_PARTY) return off('Ranked takes parties of up to ' + RANKED_PARTY + '. Play quick match or a lobby together, or make a smaller party.');
    const members = [];
    for (const mid of p.members) {
      const a = accounts.get(mid), w = mid === id ? ws : social.mainSocket(mid);
      if (!a || !w) return off((a ? a.name : 'A party member') + ' is offline.');
      if ((locked.get(mid) || 0) > now()) return off(a.name + ' left a ranked lobby, so they can\u2019t queue for a few minutes.');
      { const q = w.room && w.room.players.get(w.pid); if (q && (q.seat || (w.room.state === 'loading' && (q.team === 0 || q.team === 1)))) return off(a.name + ' is still in a match.') }
      members.push({ id: mid, rating: ranked.rating(mid), data: { ws: w } });
    }
    for (const x of members) { const w = x.data.ws; if (mm.has(x.id)) mm.remove(x.id); if (w.room) { w.room.leave(w); w.room = null } }
    mm.addGroup(members);
    for (const x of members) send(x.data.ws, queueState(x.data.ws));
  }

  // ---------- ranked: make matches from the queue ----------
  function tick() {
    for (const [id, t] of locked) if (t <= now()) locked.delete(id);
    if (social) social.tick();
    for (const g of mm.tick()) {
      const all = g.teams[0].concat(g.teams[1]);
      const gone = all.filter(e => !open(e.data.ws) || !e.data.ws.account || e.data.ws.account.id !== e.id);
      // someone dropped while the match was being made: everyone else keeps their place in the queue
      if (gone.length || rooms.size >= maxRooms) {
        // a party with someone gone stops looking; everyone else keeps their place
        const broken = new Set(gone.map(e => e.party).filter(Boolean));
        for (const e of all) if (!gone.includes(e) && broken.has(e.party)) send(e.data.ws, { t: 'rq', state: 'off', m: 'Someone in your party went offline, so the search stopped.' });
        requeue(all.filter(e => !gone.includes(e) && !broken.has(e.party)));
        continue;
      }
      const byId = new Map(all.map(e => [e.id, e]));
      const room = newRoom({ ranked: {
        teams: g.teams.map(t => t.map(e => e.id)),
        rankOf: id => { const a = accounts.get(id); return a ? ranked.summary(a).rank.label : null },
        onEnd: (r, winner, teams) => {
          const changes = ranked.record(teams, winner, { mode: r.opts.mode, size: r.teamSize() });
          for (const c of changes) { const p = [...r.players.values()].find(q => q.accountId === c.id); if (p) send(p.ws, { t: 'ranked', state: 'result', change: c }) }
        },
        onCancel: (r, dodgers) => {
          for (const id of dodgers) { locked.set(id, now() + DODGE_MS); ranked.dodge(id) }
          // the players who stayed go back to the queue, keeping their place (a party whose partner left stops looking)
          const broken = new Set(dodgers.map(id => byId.get(id) && byId.get(id).party).filter(Boolean));
          const back = [];
          for (const p of r.players.values()) if (p.ws && open(p.ws) && p.ws.account && !dodgers.includes(p.accountId)) {
            const e = byId.get(p.accountId) || { id: p.accountId, since: now(), party: null };
            if (broken.has(e.party)) { send(p.ws, { t: 'rq', state: 'off', m: 'Your party partner left the lobby, so the search stopped.' }); continue }
            back.push({ id: p.accountId, rating: ranked.rating(p.accountId), data: { ws: p.ws }, since: e.since, party: e.party });
          }
          requeue(back);
        },
      } });
      for (const e of all) { send(e.data.ws, { t: 'rq', state: 'found', code: room.code }); room.join(e.data.ws, {}) }
    }
  }
  // closed rooms go at once; rooms nobody has been in for two minutes go too
  function sweep() {
    const t = Date.now();
    for (const [code, room] of rooms) if (room.state === 'closed' || (room.emptySince && t - room.emptySince > 120000)) { room.close(); rooms.delete(code) }
  }

  return { onMessage, onClose, tick, sweep, locked };
}

module.exports = { makeLobby };
