// ===== Ascent Arena — friends, parties and chat =====
// Signed-in players can add friends, see when they are online, invite them to a party, play together and chat.
// Friend lists live on the account (accounts.ext(id, 'social')), so deleting an account deletes them too.
// Parties, who is online and chat live only in memory: a server restart empties parties, and chat is never stored.
//
// Everything goes over the game connection (lobby.js hands these messages here). The messages are listed in
// docs/SOCIAL.md:
//   {t:'fr', a:'list'|'add'|'accept'|'decline'|'cancel'|'remove'|'block'|'unblock'|'mute'|'unmute', id|name}
//   {t:'pt', a:'invite'|'accept'|'decline'|'leave'|'kick'|'lead', id|party}
//   {t:'say', to:'room'|'party'|'dm', m, id, all}
//   {t:'st', busy}               the player is in a game against AI (friends see "In a game")
'use strict';

const MAX_FRIENDS = 200;
const MAX_PENDING = 100;        // friend requests waiting, each way
const MAX_BLOCKED = 500;
const MAX_PARTY = 5;
const INVITE_MS = 2 * 60e3;     // a party invite lasts this long
const OFFLINE_GRACE = 5000;     // a dropped connection shows "offline" to friends only after this long (a reconnect is quiet)
const PARTY_GRACE = +process.env.PARTY_GRACE_MS || 60e3;   // offline this long and you leave your party
const CHAT_MAX = 200;           // characters in one message
const STATUSES = ['offline', 'online', 'game', 'lobby', 'queue', 'match'];

// at most `max` events per key in `ms`
class Window {
  constructor(max, ms, now) { this.max = max; this.ms = ms; this.now = now; this.m = new Map() }
  hit(key) {
    const t = this.now(); let a = this.m.get(key) || [];
    a = a.filter(x => t - x < this.ms);
    if (a.length >= this.max) { this.m.set(key, a); return false }
    a.push(t); this.m.set(key, a);
    if (this.m.size > 20000) for (const [k, v] of this.m) if (!v.length || t - v[v.length - 1] > this.ms) this.m.delete(k);
    return true;
  }
}

// a chat line as it may be sent: no control characters or angle brackets, spaces collapsed, at most CHAT_MAX characters
function cleanChat(s) {
  if (typeof s !== 'string') return '';
  return Array.from(s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069<>]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, CHAT_MAX).join('');
}

function makeSocial(o) {
  const { accounts } = o;
  const mm = o.mm || null, ranked = o.ranked || null;
  const now = o.now || Date.now;
  const send = (ws, m) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)) };
  const open = ws => ws && ws.readyState === 1;

  const socks = new Map();      // accountId -> Set of signed-in connections
  const goneAt = new Map();     // accountId -> when their last connection closed
  const shown = new Map();      // accountId -> the status friends were last told
  const busy = new WeakMap();   // ws -> true while that player is in a game against AI
  const parties = new Map();    // partyId -> {id, leader, members: [accountId], invites: Map(accountId -> expires)}
  const partyOf = new Map();    // accountId -> partyId
  let partySeq = 0;
  const lim = {
    add: new Window(20, 10 * 60e3, now),      // friend requests per account per 10 minutes
    invite: new Window(20, 60e3, now),        // party invites per account per minute
    chatShort: new Window(5, 5000, now),      // chat lines per sender per 5 seconds
    chatLong: new Window(30, 60e3, now),      // and per minute
  };
  const lastLine = new Map();   // sender -> {m, n}: the same line over and over is refused

  // ---------- the account's own lists ----------
  function data(id) {
    const d = accounts.ext(id, 'social'); if (!d) return null;
    for (const k of ['friends', 'inc', 'out', 'blocked', 'muted']) if (!Array.isArray(d[k])) d[k] = [];
    return d;
  }
  const has = (list, id) => list.includes(id);
  const drop = (list, id) => { const i = list.indexOf(id); if (i >= 0) list.splice(i, 1) };
  const nameOf = id => { const a = accounts.get(id); return a ? a.name : null };
  const isFriend = (a, b) => { const d = data(a); return !!d && has(d.friends, b) };
  // either one has blocked the other
  const blockedEither = (a, b) => { const x = data(a), y = data(b); return !!(x && has(x.blocked, b)) || !!(y && has(y.blocked, a)) };

  // ---------- who is online, and doing what ----------
  function attach(ws) {
    const id = ws.account && ws.account.id; if (!id) return;
    if (!socks.has(id)) socks.set(id, new Set());
    socks.get(id).add(ws); ws.socialId = id; goneAt.delete(id);
    sendState(id, ws); sendParty(id, ws);
    // party invites still waiting for this player
    for (const p of parties.values()) { const t = p.invites.get(id); if (t && t > now()) send(ws, inviteMsg(p)) }
    refresh(id);
  }
  function detach(ws) {
    const id = ws.socialId; if (!id) return;
    ws.socialId = null;
    const s = socks.get(id); if (!s) return;
    s.delete(ws);
    if (!s.size) { socks.delete(id); goneAt.set(id, now()) }
  }
  const socketsOf = id => [...(socks.get(id) || [])].filter(open);
  // the connection to use for a player who has several (the newest)
  const mainSocket = id => { const a = socketsOf(id); return a.length ? a[a.length - 1] : null };
  const toAll = (id, m) => { for (const ws of socketsOf(id)) send(ws, m) };
  const online = id => socketsOf(id).length > 0;
  function statusOf(id) {
    const list = socketsOf(id);
    if (!list.length) {
      const t = goneAt.get(id);
      return t && now() - t < OFFLINE_GRACE && shown.has(id) ? shown.get(id) : { s: 'offline' };
    }
    let best = { s: 'online' };
    const better = st => { if (STATUSES.indexOf(st.s) > STATUSES.indexOf(best.s)) best = st };
    if (mm && mm.has(id)) better({ s: 'queue' });
    for (const ws of list) {
      if (busy.get(ws)) better({ s: 'game' });
      const r = ws.room;
      if (r && r.state !== 'closed') {
        const p = r.players.get(ws.pid);
        // heroes locked (loading screen) counts as in the match: the seat is kept for them
        if (p && (r.state === 'match' ? p.seat : r.state === 'loading' && (p.team === 0 || p.team === 1))) better({ s: 'match', ranked: !!r.ranked });
        else better(r.ranked ? { s: 'lobby', ranked: true } : { s: 'lobby', code: r.code });
      }
    }
    return best;
  }
  const same = (a, b) => !!a && !!b && a.s === b.s && a.code === b.code && a.ranked === b.ranked;
  // tell friends and party when someone's status changed
  function refresh(id) {
    const st = statusOf(id), old = shown.get(id);
    if (same(st, old)) return;
    if (st.s === 'offline') shown.delete(id); else shown.set(id, st);
    const d = data(id); if (!d) return;
    const m = { t: 'fr', ev: 'status', id, status: st.s, code: st.code, ranked: st.ranked };
    for (const f of d.friends) toAll(f, m);
    const p = party(id); if (p) for (const mid of p.members) if (mid !== id && !has(d.friends, mid)) toAll(mid, m);
  }
  function tick() {
    const ids = new Set([...socks.keys(), ...shown.keys()]);
    for (const id of ids) refresh(id);
    for (const [id, t] of goneAt) {
      if (now() - t > PARTY_GRACE) { goneAt.delete(id); if (party(id)) leaveParty(id, ' left the party (offline).') }
    }
    for (const p of [...parties.values()]) {
      let gone = false;
      for (const [id, t] of p.invites) if (t <= now()) { p.invites.delete(id); gone = true }
      if (gone && !disband(p)) partyChanged(p);
    }
  }

  // ---------- friends ----------
  function friendRow(id) {
    const st = statusOf(id), row = { id, name: nameOf(id), status: st.s };
    if (st.code) row.code = st.code;
    if (st.ranked) row.ranked = true;
    if (ranked) { try { const a = accounts.get(id); const r = a && ranked.summary(a); if (r && r.rank && r.rank.tier !== 'unranked') row.rank = r.rank.label } catch (e) {} }
    return row;
  }
  function stateOf(id) {
    const d = data(id); if (!d) return null;
    const rows = list => list.map(x => ({ id: x, name: nameOf(x) })).filter(x => x.name);
    return { t: 'fr', friends: d.friends.map(friendRow).filter(x => x.name), inc: rows(d.inc), out: rows(d.out), blocked: rows(d.blocked), muted: d.muted.slice() };
  }
  function sendState(id, ws) { const s = stateOf(id); if (!s) return; if (ws) send(ws, s); else toAll(id, s) }
  const frErr = (ws, m) => send(ws, { t: 'fr', err: m });
  const frNote = (ws, m) => send(ws, { t: 'fr', note: m });
  // look a player up by id or by name
  function target(m) {
    if (typeof m.id === 'string') return accounts.get(m.id);
    if (typeof m.name === 'string') return accounts.byName(m.name.trim());
    return null;
  }

  function onFriend(ws, me, m) {
    const d = data(me.id);
    switch (m.a) {
      case 'list': return sendState(me.id, ws);
      case 'add': {
        const b = target(m);
        if (!b) return frErr(ws, 'No player with that name.');
        if (b.id === me.id) return frErr(ws, 'That is you.');
        if (has(d.friends, b.id)) return frErr(ws, b.name + ' is already your friend.');
        if (has(d.blocked, b.id)) return frErr(ws, 'You blocked ' + b.name + '. Unblock them first.');
        const e = data(b.id);
        if (has(d.out, b.id)) {
          // a request that a block held back reaches them once they unblock and you ask again
          if (!has(e.inc, me.id) && !has(e.blocked, me.id) && e.inc.length < MAX_PENDING && lim.add.hit(me.id)) { e.inc.push(me.id); accounts.save(); toAll(b.id, { t: 'fr', note: me.name + ' sent you a friend request.', ask: { id: me.id, name: me.name } }); sendState(b.id) }
          return frNote(ws, 'You already sent ' + b.name + ' a request.');
        }
        if (!lim.add.hit(me.id)) return frErr(ws, 'You sent a lot of friend requests. Try again in a few minutes.');
        // they asked first: this is a yes
        if (has(d.inc, b.id)) return befriend(me.id, b.id, ws);
        if (d.friends.length >= MAX_FRIENDS) return frErr(ws, 'Your friend list is full (' + MAX_FRIENDS + ').');
        if (d.out.length >= MAX_PENDING) return frErr(ws, 'You have too many requests waiting. Cancel some first.');
        d.out.push(b.id);
        // someone who blocked you never sees the request, and you are not told (it just stays waiting)
        if (!has(e.blocked, me.id) && e.inc.length < MAX_PENDING) {
          e.inc.push(me.id);
          toAll(b.id, { t: 'fr', note: me.name + ' sent you a friend request.', ask: { id: me.id, name: me.name } });
          sendState(b.id);
        }
        accounts.save(); sendState(me.id);
        return frNote(ws, 'Friend request sent to ' + b.name + '.');
      }
      case 'accept': {
        const b = target(m);
        if (!b || !has(d.inc, b.id)) return frErr(ws, 'That request is gone.');
        return befriend(me.id, b.id, ws);
      }
      case 'decline': case 'cancel': {
        const b = target(m); if (!b) return sendState(me.id, ws);
        const e = data(b.id);
        if (m.a === 'decline') { drop(d.inc, b.id); drop(e.out, me.id) } else { drop(d.out, b.id); drop(e.inc, me.id) }
        accounts.save(); sendState(me.id); sendState(b.id); return;
      }
      case 'remove': {
        const b = target(m); if (!b) return sendState(me.id, ws);
        unfriend(me.id, b.id); accounts.save(); sendState(me.id); sendState(b.id);
        return frNote(ws, b.name + ' is no longer your friend.');
      }
      case 'block': {
        const b = target(m);
        if (!b) return frErr(ws, 'No player with that name.');
        if (b.id === me.id) return frErr(ws, 'That is you.');
        if (!has(d.blocked, b.id)) { if (d.blocked.length >= MAX_BLOCKED) d.blocked.shift(); d.blocked.push(b.id) }
        unfriend(me.id, b.id);
        const e = data(b.id); drop(d.inc, b.id); drop(d.out, b.id); drop(e.inc, me.id); drop(e.out, me.id);
        // no party together, and no invites between the two
        const p = party(me.id);
        if (p && has(p.members, b.id)) leaveParty(me.id, ' left the party.');
        for (const q of parties.values()) { if (q.leader === me.id) q.invites.delete(b.id); if (q.leader === b.id) q.invites.delete(me.id) }
        accounts.save(); sendState(me.id); sendState(b.id);
        return frNote(ws, 'You blocked ' + b.name + '. You won\u2019t see their messages, requests or invites.');
      }
      case 'unblock': {
        const b = target(m); if (!b) return sendState(me.id, ws);
        drop(d.blocked, b.id); accounts.save(); sendState(me.id);
        return frNote(ws, 'You unblocked ' + b.name + '.');
      }
      case 'mute': case 'unmute': {
        const b = target(m); if (!b || b.id === me.id) return sendState(me.id, ws);
        if (m.a === 'mute') { if (!has(d.muted, b.id)) { if (d.muted.length >= MAX_BLOCKED) d.muted.shift(); d.muted.push(b.id) } }
        else drop(d.muted, b.id);
        accounts.save(); sendState(me.id);
        return frNote(ws, m.a === 'mute' ? 'Muted ' + b.name + '. Their chat is hidden for you.' : 'Unmuted ' + b.name + '.');
      }
    }
  }
  function befriend(a, b, ws) {
    const x = data(a), y = data(b);
    if (x.friends.length >= MAX_FRIENDS || y.friends.length >= MAX_FRIENDS) return frErr(ws, 'A friend list is full (' + MAX_FRIENDS + ').');
    drop(x.inc, b); drop(x.out, b); drop(y.inc, a); drop(y.out, a);
    if (!has(x.friends, b)) x.friends.push(b);
    if (!has(y.friends, a)) y.friends.push(a);
    accounts.save(); sendState(a); sendState(b);
    toAll(b, { t: 'fr', note: nameOf(a) + ' is now your friend.' });
    frNote(ws, nameOf(b) + ' is now your friend.');
  }
  function unfriend(a, b) { const x = data(a), y = data(b); if (x) drop(x.friends, b); if (y) drop(y.friends, a) }

  // an account is gone: take it off everyone's lists and out of its party
  accounts.on('deleted', a => {
    if (party(a.id)) leaveParty(a.id, ' left the party.');
    for (const p of parties.values()) p.invites.delete(a.id);
    for (const o of accounts.all()) {
      const d = o.ext && o.ext.social; if (!d) continue;
      let changed = false;
      for (const k of ['friends', 'inc', 'out', 'blocked', 'muted']) if (Array.isArray(d[k]) && d[k].includes(a.id)) { drop(d[k], a.id); changed = true }
      if (changed) sendState(o.id);
    }
    for (const ws of socketsOf(a.id)) ws.socialId = null;
    socks.delete(a.id); shown.delete(a.id); goneAt.delete(a.id);
    accounts.save();
  });

  // ---------- parties ----------
  const party = id => { const k = partyOf.get(id); return k ? parties.get(k) || null : null };
  function partyMsg(p) {
    if (!p) return { t: 'pt', party: null };
    return { t: 'pt', party: { id: p.id, leader: p.leader, max: MAX_PARTY,
      members: p.members.map(id => { const st = statusOf(id); return { id, name: nameOf(id), status: st.s } }),
      invited: [...p.invites.keys()].map(id => ({ id, name: nameOf(id) })) } };
  }
  function sendParty(id, ws) { const m = partyMsg(party(id)); if (ws) send(ws, m); else toAll(id, m) }
  function partyChanged(p) { for (const id of p.members) sendParty(id) }
  const inviteMsg = p => ({ t: 'pt', ev: 'invite', party: p.id, from: { id: p.leader, name: nameOf(p.leader) }, size: p.members.length });
  const ptErr = (ws, m) => send(ws, { t: 'pt', err: m });
  function leaveParty(id, why) {
    const p = party(id); if (!p) return;
    p.members = p.members.filter(x => x !== id); partyOf.delete(id);
    sendParty(id);
    // a party queueing for ranked stops when someone leaves
    if (mm && mm.has(id)) { const e = mm.find(id); if (e && e.members.length > 1) { mm.remove(id); for (const x of e.members) toAll(x.id, { t: 'rq', state: 'off', m: (nameOf(id) || 'A player') + ' left the party, so the search stopped.' }) } }
    for (const x of p.members) toAll(x, { t: 'pt', note: (nameOf(id) || 'A player') + (why || ' left the party.') });
    if (!p.members.length) { parties.delete(p.id); return }
    if (p.leader === id) p.leader = p.members[0];
    if (!disband(p)) partyChanged(p);
  }
  // a party of one with nobody invited is no party
  function disband(p) {
    if (p.members.length > 1 || p.invites.size) return false;
    for (const x of p.members) { partyOf.delete(x); sendParty(x) }
    parties.delete(p.id); return true;
  }
  function onParty(ws, me, m) {
    switch (m.a) {
      case 'invite': {
        const b = target(m);
        let p = party(me.id);
        if (p && p.leader !== me.id) return ptErr(ws, 'Only the party leader can invite.');
        if (!b || !isFriend(me.id, b.id)) return ptErr(ws, 'You can invite friends to your party.');
        if (blockedEither(me.id, b.id)) return ptErr(ws, 'You can\u2019t invite that player.');
        if (!online(b.id)) return ptErr(ws, b.name + ' is offline.');
        if (p && p.members.includes(b.id)) return ptErr(ws, b.name + ' is already in your party.');
        if (p && p.members.length + p.invites.size >= MAX_PARTY) return ptErr(ws, 'A party has at most ' + MAX_PARTY + ' players.');
        if (!lim.invite.hit(me.id)) return ptErr(ws, 'Too many invites. Wait a minute.');
        if (!p) { p = { id: 'P' + (++partySeq) + '_' + now().toString(36), leader: me.id, members: [me.id], invites: new Map() }; parties.set(p.id, p); partyOf.set(me.id, p.id) }
        p.invites.set(b.id, now() + INVITE_MS);
        toAll(b.id, inviteMsg(p));
        partyChanged(p);
        return send(ws, { t: 'pt', note: 'Invited ' + b.name + '.' });
      }
      case 'accept': {
        const p = parties.get(m.party);
        const t = p && p.invites.get(me.id);
        if (!p || !t || t <= now()) { if (p) p.invites.delete(me.id); return ptErr(ws, 'That invite has run out.') }
        if (blockedEither(me.id, p.leader)) { p.invites.delete(me.id); return ptErr(ws, 'You can\u2019t join that party.') }
        if (p.members.length >= MAX_PARTY) return ptErr(ws, 'That party is full.');
        if (party(me.id)) leaveParty(me.id, ' left the party.');
        if (mm && mm.has(me.id)) { mm.remove(me.id); send(ws, { t: 'rq', state: 'off', m: 'You joined a party, so your ranked search stopped.' }) }
        p.invites.delete(me.id); p.members.push(me.id); partyOf.set(me.id, p.id);
        for (const x of p.members) if (x !== me.id) toAll(x, { t: 'pt', note: me.name + ' joined the party.' });
        partyChanged(p);
        // the leader is already in a lobby: come along
        const lw = mainSocket(p.leader);
        if (lw && lw.room && lw.room.state === 'lobby' && !lw.room.ranked) send(ws, { t: 'pt', ev: 'go', code: lw.room.code });
        return;
      }
      case 'decline': {
        const p = parties.get(m.party); if (!p) return;
        p.invites.delete(me.id);
        toAll(p.leader, { t: 'pt', note: me.name + ' said no to the party invite.' });
        if (!disband(p)) partyChanged(p);
        return;
      }
      case 'leave': return leaveParty(me.id, ' left the party.');
      case 'kick': case 'lead': {
        const p = party(me.id), b = target(m);
        if (!p || p.leader !== me.id) return ptErr(ws, 'Only the party leader can do that.');
        if (!b) return;
        if (!p.members.includes(b.id)) { if (m.a === 'kick' && p.invites.delete(b.id)) partyChanged(p); return }
        if (b.id === me.id) return;
        if (m.a === 'lead') { p.leader = b.id; for (const x of p.members) toAll(x, { t: 'pt', note: b.name + ' leads the party now.' }); return partyChanged(p) }
        toAll(b.id, { t: 'pt', note: 'You were removed from the party.' });
        return leaveParty(b.id, ' was removed from the party.');
      }
    }
  }

  // ---------- chat ----------
  // may `to` see a line from `from`? (account ids; null for players without an account)
  function hears(to, from) {
    if (!to || !from || to === from) return true;
    const d = data(to); if (d && (has(d.muted, from) || has(d.blocked, from))) return false;
    const e = data(from); if (e && has(e.blocked, to)) return false;
    return true;
  }
  function say(ws, m) {
    const me = ws.account && accounts.get(ws.account.id) ? ws.account : null;
    const line = cleanChat(m.m);
    if (!line) return;
    const key = me ? me.id : ws;
    if (!lim.chatShort.hit(key) || !lim.chatLong.hit(key)) return send(ws, { t: 'chat', err: 'You are sending messages too fast. Wait a few seconds.' });
    const last = lastLine.get(key);
    if (last && last.m.toLowerCase() === line.toLowerCase() && now() - last.at < 30e3) { if (++last.n > 2) return send(ws, { t: 'chat', err: 'You already said that.' }) }
    else lastLine.set(key, { m: line, n: 1, at: now() });
    if (lastLine.size > 20000) lastLine.clear();
    const at = now();
    if (m.to === 'party') {
      if (!me) return send(ws, { t: 'chat', err: 'Sign in to chat with a party.' });
      const p = party(me.id); if (!p || p.members.length < 2) return send(ws, { t: 'chat', err: 'You are not in a party.' });
      const out = { t: 'chat', ch: 'party', from: { id: me.id, name: me.name }, m: line, at };
      for (const id of p.members) if (hears(id, me.id)) toAll(id, out);
      return;
    }
    if (m.to === 'dm') {
      if (!me) return send(ws, { t: 'chat', err: 'Sign in to message friends.' });
      const b = target(m);
      if (!b || !isFriend(me.id, b.id)) return send(ws, { t: 'chat', err: 'You can message your friends.' });
      if (!online(b.id)) return send(ws, { t: 'chat', err: b.name + ' is offline. Messages are not kept, so try when they are online.' });
      const out = { t: 'chat', ch: 'dm', from: { id: me.id, name: me.name }, to: { id: b.id, name: b.name }, m: line, at };
      if (hears(b.id, me.id)) toAll(b.id, out);
      toAll(me.id, out);
      return;
    }
    // the room: everyone in a lobby (your team in a ranked lobby); in a match your team, or everyone with all
    const r = ws.room; if (!r || r.state === 'closed') return send(ws, { t: 'chat', err: 'Join a room to chat with the players in it.' });
    const p = r.players.get(ws.pid); if (!p || p.ws !== ws) return;
    const team = p.seat ? p.seat.team : p.team;
    const inMatch = r.state === 'match', seated = team === 0 || team === 1;
    const all = inMatch ? !!m.all && seated : !r.ranked;
    const out = { t: 'chat', ch: inMatch ? (all ? 'all' : seated ? 'team' : 'watch') : 'room', from: { pid: p.pid, name: p.name, id: p.accountId || undefined, team: seated ? team : -1 }, m: line, at };
    for (const q of r.players.values()) {
      if (!q.ws || !open(q.ws)) continue;
      const qt = q.seat ? q.seat.team : q.team, qSeated = qt === 0 || qt === 1;
      if (inMatch && !all) { if (seated ? qt !== team : qSeated) continue }   // team chat; watchers only talk to watchers
      if (inMatch && all && !qSeated) continue;
      if (!inMatch && r.ranked && qt !== team) continue;
      if (!hears(q.accountId, p.accountId)) continue;
      send(q.ws, out);
    }
  }

  // ---------- the connection's messages ----------
  function onMessage(ws, m) {
    if (m.t === 'say') return say(ws, m);
    if (m.t === 'st') { if (m.busy) busy.set(ws, true); else busy.delete(ws); if (ws.socialId) refresh(ws.socialId); return }
    const me = ws.account && accounts.get(ws.account.id);
    if (!me) return send(ws, { t: m.t, err: 'Sign in to add friends and make a party.' });
    if (m.t === 'fr') return onFriend(ws, me, m);
    if (m.t === 'pt') return onParty(ws, me, m);
  }

  // ---------- playing together ----------
  // free seats on a team of a room
  const free = (r, t) => r.teamSize() - [...r.players.values()].filter(q => q.team === t).length;
  // can a party of n join this open lobby on one team?
  const fits = (r, n) => r.players.size + n - 1 <= 10 && [0, 1].some(t => free(r, t) >= n);
  // after someone joins a room: party members join the leader's team, and a leader brings the party along
  function afterJoin(ws) {
    const r = ws.room, me = ws.account; if (!r || !me || r.ranked || r.state !== 'lobby') return;
    const p = party(me.id); if (!p || p.members.length < 2) return;
    const mine = r.players.get(ws.pid); if (!mine) return;
    const here = id => [...r.players.values()].find(q => q.accountId === id);
    if (p.leader === me.id) {
      // the leader takes the team with room for the whole party, if theirs has none
      const coming = p.members.filter(id => id !== me.id && !here(id)).length + p.members.filter(id => id !== me.id && here(id) && here(id).team !== mine.team).length;
      if ((mine.team === 0 || mine.team === 1) && free(r, mine.team) < coming && free(r, mine.team ^ 1) >= coming + 1) { mine.team ^= 1; r.broadcastRoom() }
      for (const id of p.members) {
        if (id === me.id) continue;
        const q = here(id);
        if (q) { if (q.team !== mine.team && (mine.team === 0 || mine.team === 1) && free(r, mine.team) > 0) { q.team = mine.team; r.broadcastRoom() } continue }
        const w = mainSocket(id); if (!w) continue;
        const wp = w.room && w.room.players.get(w.pid), inMatch = wp && (w.room.state === 'match' ? wp.seat : w.room.state === 'loading' && (wp.team === 0 || wp.team === 1));
        send(w, { t: 'pt', ev: 'go', code: r.code, busy: !!inMatch });
      }
      return;
    }
    const lead = here(p.leader);
    if (lead && (lead.team === 0 || lead.team === 1) && mine.team !== lead.team && free(r, lead.team) > 0) { mine.team = lead.team; r.broadcastRoom() }
  }
  // may this player start a match search on their own? (party members follow their leader)
  function follower(ws) {
    const me = ws.account; if (!me) return false;
    const p = party(me.id); return !!p && p.members.length > 1 && p.leader !== me.id;
  }
  const partySize = id => { const p = party(id); return p ? p.members.length : 1 };

  return { attach, detach, onMessage, tick, afterJoin, follower, fits, partySize, party, mainSocket, statusOf, refresh, cleanChat, data, MAX_PARTY,
    _parties: parties };
}

module.exports = { makeSocial, cleanChat, CHAT_MAX, MAX_PARTY };
