// ===== Ascent Arena — the ranked queue: matchmaking by skill =====
// Players wait in one queue. A match is made from players whose ratings are close; the allowed gap
// starts at 100 points and widens by 15 points every 10 seconds someone waits, up to 700. A full 5v5 is made whenever ten close
// players are waiting. The longest wait decides when a smaller match is acceptable: 4v4 after 45 s,
// 3v3 after 75 s, 2v2 after 105 s and 1v1 after 135 s (WAIT_SCALE stretches or shrinks these).
// Ranked matches never have AI heroes: both teams have the same number of players, split so the two
// teams' average ratings are as close as they can be.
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
    this.q = new Map();                           // id -> {id, rating, since, data}
  }
  // since: when they started waiting (to keep someone's place after a call-off); defaults to now
  add(id, rating, data, since) { if (!this.q.has(id)) this.q.set(id, { id, rating, since: since || this.now(), data }); return this.q.get(id) }
  remove(id) { return this.q.delete(id) }
  has(id) { return this.q.has(id) }
  get size() { return this.q.size }
  waited(e, t) { return (t - e.since) / 1000 / this.scale }
  gap(e, t) { return Math.min(this.max, this.base + this.grow * this.waited(e, t)) }
  // the smallest match the oldest of these players will accept now
  minSize(e, t) { const w = this.waited(e, t); let n = 10; for (const [s, after] of SIZES) if (w >= after) n = s; return n }

  // Make every match that can be made now. Returns [{teams: [[entry…], [entry…]]}], and takes those players out of the queue.
  tick() {
    const t = this.now(), out = [], used = new Set();
    const waiting = [...this.q.values()].sort((a, b) => a.since - b.since);
    for (const anchor of waiting) {
      if (used.has(anchor.id)) continue;
      const ok = e => !used.has(e.id) && e !== anchor && Math.abs(e.rating - anchor.rating) <= Math.min(this.gap(anchor, t), this.gap(e, t));
      const near = waiting.filter(ok).sort((a, b) => Math.abs(a.rating - anchor.rating) - Math.abs(b.rating - anchor.rating) || a.since - b.since);
      let n = Math.min(10, near.length + 1); n -= n % 2;
      if (n < 2 || n < this.minSize(anchor, t)) continue;
      const group = [anchor, ...near.slice(0, n - 1)];
      group.forEach(e => used.add(e.id));
      out.push({ teams: split(group) });
    }
    for (const id of used) this.q.delete(id);
    return out;
  }
}

// the even split of a group into two teams with the closest average ratings (at most 252 ways for ten)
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

module.exports = { Matchmaker, split, SIZES };
