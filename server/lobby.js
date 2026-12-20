// ===== Ascent Arena — what a game connection can ask for, outside a match =====
// server.js hands every message from a WebSocket here. A socket (ws) only needs send(), close() and
// readyState, so the tests drive this with stand-ins.
//
//   {t:'quick', name} / {t:'create', name, pub} / {t:'join', code, pid, name} / {t:'leave'}   rooms, as before
//   {t:'auth', token}           sign this connection in (token from the HTTP API); {t:'auth'} signs it out
//                               -> {t:'auth', ok, profile}
//   {t:'rq', on: true|false}    join or leave the ranked queue (signed in only)
//                               -> {t:'rq', state:'queued'|'off'|'found', ...}
//   everything else goes to the player's room
'use strict';
const { Room, newCode } = require('./room');

const DODGE_MS = +process.env.RANKED_DODGE_MS || 5 * 60e3;   // leaving a ranked lobby keeps you out of the queue this long

function makeLobby(o) {
  const { rooms, accounts, ranked, mm } = o;
  const fairplay = o.fairplay || null;   // server/fairplay.js: who played each match, for honor and reports
  const maxRooms = o.maxRooms || 30;
  const now = o.now || Date.now;
  const locked = new Map();   // accountId -> time the ranked queue opens again for them
  const send = (ws, m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)) };
  const open = ws => ws && ws.readyState === 1;

  function newRoom(opts) {
    if (rooms.size >= maxRooms) return null;
    let code; do code = newCode(); while (rooms.has(code));
    const room = new Room(code, Object.assign({ fairplay }, opts)); rooms.set(code, room); return room;
  }
  function leaveQueue(ws) {
    if (!ws.account) return;
    const e = mm.q.get(ws.account.id);
    if (e && e.data.ws === ws) mm.remove(ws.account.id);
  }
  function queueState(ws) {
    const e = ws.account && mm.q.get(ws.account.id);
    return e && e.data.ws === ws ? { t: 'rq', state: 'queued', since: e.since, waiting: mm.size, rating: e.rating } : { t: 'rq', state: 'off' };
  }

  function onMessage(ws, m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'auth') {
      const a = m.token ? accounts.byToken(m.token) : null;
      if (ws.account && (!a || a.id !== ws.account.id)) leaveQueue(ws);
      ws.account = a;
      if (m.token && !a) return send(ws, { t: 'auth', ok: false, m: 'Your sign-in has run out. Sign in again.' });
      return send(ws, { t: 'auth', ok: !!a, profile: a ? accounts.ownProfile(a) : null });
    }
    if (m.t === 'rq') {
      if (!m.on) { leaveQueue(ws); return send(ws, { t: 'rq', state: 'off' }) }
      if (!ws.account || !accounts.get(ws.account.id)) return send(ws, { t: 'rq', state: 'off', m: 'Sign in to play ranked.' });
      const id = ws.account.id, until = locked.get(id) || 0;
      if (until > now()) return send(ws, { t: 'rq', state: 'off', m: 'You left a ranked lobby, so the ranked queue opens again in ' + Math.ceil((until - now()) / 60000) + ' min.', until });
      if (ws.room) {
        const me = ws.room.players.get(ws.pid), st = ws.room.state;
        // a seat in a match, or on its loading screen, is kept for this player: they finish that first
        if (me && (me.seat || (st === 'loading' && (me.team === 0 || me.team === 1)))) return send(ws, { t: 'rq', state: 'off', m: 'Finish your match first.' });
        ws.room.leave(ws); ws.room = null;
      }
      const old = mm.q.get(id);
      if (old && old.data.ws !== ws) { send(old.data.ws, { t: 'rq', state: 'off', m: 'You joined the ranked queue somewhere else.' }); old.data.ws = ws }
      else if (!old) mm.add(id, ranked.rating(id), { ws });
      return send(ws, queueState(ws));
    }
    if (m.t === 'create' || m.t === 'quick') {
      leaveQueue(ws);
      if (ws.room) { ws.room.leave(ws); ws.room = null }
      // quick match: the open lobby with the most players waiting, else a new open lobby
      if (m.t === 'quick') {
        const best = [...rooms.values()].filter(r => r.canQuickJoin()).sort((a, b) => b.seated() - a.seated() || a.created - b.created)[0];
        if (best) return best.join(ws, { name: m.name });
      }
      const room = newRoom({ pub: m.t === 'quick' || m.pub !== false });
      if (!room) return send(ws, { t: 'err', m: 'The server is busy. Try again in a few minutes.' });
      room.join(ws, { name: m.name }); return;
    }
    if (m.t === 'join') {
      const room = rooms.get(String(m.code || '').toUpperCase());
      if (!room || room.state === 'closed') return send(ws, { t: 'err', m: 'No room with that code. Ask for a new link.', code: 'noroom' });
      leaveQueue(ws);
      if (ws.room && ws.room !== room) ws.room.leave(ws);
      room.join(ws, m); return;
    }
    if (m.t === 'leave') { if (ws.room) { ws.room.leave(ws); ws.room = null } return }
    if (ws.room) ws.room.handle(ws, m);
  }
  function onClose(ws) { leaveQueue(ws); if (ws.room) ws.room.leave(ws) }

  // ---------- ranked: make matches from the queue ----------
  function tick() {
    for (const [id, t] of locked) if (t <= now()) locked.delete(id);
    for (const g of mm.tick()) {
      const all = g.teams[0].concat(g.teams[1]);
      const gone = all.filter(e => !open(e.data.ws) || !e.data.ws.account || e.data.ws.account.id !== e.id);
      // someone dropped while the match was being made: everyone else keeps their place in the queue
      if (gone.length || rooms.size >= maxRooms) { for (const e of all) if (!gone.includes(e)) mm.add(e.id, e.rating, e.data, e.since); continue }
      const since = new Map(all.map(e => [e.id, e.since]));
      const room = newRoom({ ranked: {
        teams: g.teams.map(t => t.map(e => e.id)),
        rankOf: id => { const a = accounts.get(id); return a ? ranked.summary(a).rank.label : null },
        onEnd: (r, winner, teams) => {
          const changes = ranked.record(teams, winner, { mode: r.opts.mode, size: r.teamSize() });
          for (const c of changes) { const p = [...r.players.values()].find(q => q.accountId === c.id); if (p) send(p.ws, { t: 'ranked', state: 'result', change: c }) }
        },
        onCancel: (r, dodgers) => {
          for (const id of dodgers) { locked.set(id, now() + DODGE_MS); ranked.dodge(id) }
          // the players who stayed go back to the queue, keeping their place
          for (const p of r.players.values()) if (p.ws && open(p.ws) && p.ws.account && !dodgers.includes(p.accountId)) {
            mm.add(p.accountId, ranked.rating(p.accountId), { ws: p.ws }, since.get(p.accountId));
            send(p.ws, queueState(p.ws));
          }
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
