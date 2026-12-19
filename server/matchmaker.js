// ===== Ascent Arena — the ranked queue: matchmaking by skill =====
// Players wait in one queue. A match is made from players whose ratings are close; the allowed gap
// starts at 100 points and widens by 15 points every 10 seconds someone waits, up to 700. A full 5v5 is made whenever ten close
// players are waiting. The longest wait decides when a smaller match is acceptable: 4v4 after 45 s,
// 3v3 after 75 s, 2v2 after 105 s and 1v1 after 135 s (WAIT_SCALE stretches or shrinks these).
// Ranked matches never have AI heroes: both teams have the same number of players, split so the two
// teams' average ratings are as close as they can be. A party (two friends, see docs/SOCIAL.md) waits as one
// entry and is always put on the same team.
'use strict';

const SIZES = [[10, 0], [8, 45], [6, 75], [4, 105], [2, 135]];   // [players, seconds the oldest has waited]

class Matchmaker {
  constructor(o) {
    o = o || {};
    this.now = o.now || Date.now;
    this.scale = o.scale > 0 ? o.scale : 1;      // 0.01 makes every wait a hundred times shorter (tests)
    this.base = o.base || 100;                    // allowed rating gap at first
    this.grow = o.grow || 1.5;                    // more allowed gap per second waited
    this.max = o.max || 700;
    // id -> {id, rating, since, data, members}. A solo player's entry is under their own id; a party's is under its
    // leader's id, with members [{id, rating, data}], and its rating is the members' average.
    this.q = new Map();
    this.idx = new Map();                         // every waiting player's id -> the id of their entry
  }
  // since: when they started waiting (to keep someone's place after a call-off); defaults to now
  add(id, rating, data, since) { return this.addGroup([{ id, rating, data }], since) }
  // a party waits as one entry and always ends up on one team. Members: [{id, rating, data}], the leader first.
  addGroup(members, since) {
    if (!members.length || members.some(m => this.idx.has(m.id))) return this.find(members[0] && members[0].id);
    const e = { id: members[0].id, rating: members.reduce((s, m) => s + m.rating, 0) / members.length, since: since || this.now(), data: members[0].data, members: members.map(m => ({ id: m.id, rating: m.rating, data: m.data })) };
    this.q.set(e.id, e); for (const m of e.members) this.idx.set(m.id, e.id);
    return e;
  }
  // the entry a player waits in (their own, or their party's)
  find(id) { const k = this.idx.get(id); return k != null ? this.q.get(k) || null : null }
  // takes the player's whole entry out (a party leaves together)
  remove(id) { const e = this.find(id); if (!e) return false; this.q.delete(e.id); for (const m of e.members) this.idx.delete(m.id); return true }
  has(id) { return this.idx.has(id) }
  get size() { return this.idx.size }       // players waiting
  waited(e, t) { return (t - e.since) / 1000 / this.scale }
  gap(e, t) { return Math.min(this.max, this.base + this.grow * this.waited(e, t)) }
  // the smallest match the oldest of these players will accept now
  minSize(e, t) { const w = this.waited(e, t); let n = 10; for (const [s, after] of SIZES) if (w >= after) n = s; return n }

  // Make every match that can be made now. Returns [{teams: [[member…], [member…]]}] where a member is
  // {id, rating, data, since}, and takes those players out of the queue. A party is never split up.
  tick() {
    const t = this.now(), out = [], used = new Set();
    const waiting = [...this.q.values()].sort((a, b) => a.since - b.since);
    for (const anchor of waiting) {
      if (used.has(anchor.id)) continue;
      const ok = e => !used.has(e.id) && e !== anchor && Math.abs(e.rating - anchor.rating) <= Math.min(this.gap(anchor, t), this.gap(e, t));
      const near = waiting.filter(ok).sort((a, b) => Math.abs(a.rating - anchor.rating) - Math.abs(b.rating - anchor.rating) || a.since - b.since);
      // nearest first, as many players as fit in ten
      let units = [anchor], n = anchor.members.length;
      for (const e of near) if (n + e.members.length <= 10) { units.push(e); n += e.members.length }
      // drop the farthest until the players can be split into two equal teams with every party whole
      let teams = null;
      for (;;) {
        const total = units.reduce((s, e) => s + e.members.length, 0);
        if (total < 2 || total < this.minSize(anchor, t)) break;
        teams = total % 2 ? null : splitUnits(units);
        if (teams) break;
        if (units.length < 2) break;
        units = units.slice(0, -1);
      }
      if (!teams) continue;
      units.forEach(e => used.add(e.id));
      out.push({ teams: teams.map(tm => tm.flatMap(e => e.members.map(m => ({ id: m.id, rating: m.rating, data: m.data, since: e.since, party: e.members.length > 1 ? e.id : null })))) });
    }
    for (const id of used) { const e = this.q.get(id); this.q.delete(id); if (e) for (const m of e.members) this.idx.delete(m.id) }
    return out;
  }
}

// the even split of a group of players into two teams with the closest average ratings (at most 252 ways for ten)
function split(group) {
  const n = group.length, half = n / 2;
  let best = null, bestD = Infinity;
  const pick = (start, chosen) => {
    if (chosen.length === half) {
      const a = chosen.map(i => group[i]), b = group.filter((_, i) => !chosen.includes(i));
      const d = Math.abs(a.reduce((s, e) => s + e.rating, 0) - b.reduce((s, e) => s + e.rating, 0));
      if (d < bestD) { bestD = d; best = [a, b] }
      return;
    }
    for (let i = start; i < n; i++) { if (chosen.length === 0 && i > 0) break; pick(i + 1, chosen.concat(i)) }   // player 0 always on team A: no mirror splits
  };
  pick(0, []);
  return best;
}
// the same for queue entries that may hold parties: each entry stays on one team. null if no even split exists.
function splitUnits(units) {
  const sizes = units.map(e => e.members.length), total = sizes.reduce((s, x) => s + x, 0), half = total / 2;
  const sum = (list) => list.reduce((s, e) => s + e.members.reduce((x, m) => x + m.rating, 0), 0);
  let best = null, bestD = Infinity;
  const k = units.length;
  for (let mask = 1; mask < 1 << k; mask += 2) {   // the first entry is always on team A
    let n = 0; for (let i = 0; i < k; i++) if (mask & 1 << i) n += sizes[i];
    if (n !== half) continue;
    const a = units.filter((_, i) => mask & 1 << i), b = units.filter((_, i) => !(mask & 1 << i));
    const d = Math.abs(sum(a) - sum(b));
    if (d < bestD) { bestD = d; best = [a, b] }
  }
  return best;
}

module.exports = { Matchmaker, split, splitUnits, SIZES };
