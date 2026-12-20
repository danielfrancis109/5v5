// ===== Ascent Arena — ranked play: skill rating, rank tiers and seasons =====
// Every account has a hidden skill rating (starts at 1000). A ranked win raises it and a loss lowers it,
// by more when the other team was rated higher (an Elo rating on the two teams' averages). The rank a
// player sees comes from the rating: Iron, Bronze, Silver, Gold, Platinum, Diamond and Master, with
// divisions IV to I inside each tier below Master. The first 5 ranked matches of a season are placement
// matches: the player shows as Unranked, and the rating moves faster.
//
// Seasons run for SEASON_DAYS (default 91) from SEASON_START (default 2026-12-01). When a new season
// starts, each player's rank from the last season is kept in their history, and their rating moves
// halfway back to 1000.
'use strict';

const START = 1000;
const PLACEMENTS = 5;
const TIERS = [   // [key, name, lowest rating]
  ['iron', 'Iron', 0], ['bronze', 'Bronze', 800], ['silver', 'Silver', 950], ['gold', 'Gold', 1100],
  ['platinum', 'Platinum', 1250], ['diamond', 'Diamond', 1400], ['master', 'Master', 1550]];
const DIV = ['IV', 'III', 'II', 'I'];
const HISTORY = 20;    // recent ranked matches kept per player

function seasonConfig(env) {
  env = env || process.env;
  const start = Date.parse(env.SEASON_START || '2026-12-01T00:00:00Z');
  const days = +env.SEASON_DAYS > 0 ? +env.SEASON_DAYS : 91;
  return { start: isNaN(start) ? Date.UTC(2026, 11, 1) : start, len: days * 864e5 };
}
// the season at a moment: {id, name, startsAt, endsAt}. Before the first season starts, it is season 1.
function seasonAt(t, cfg) {
  cfg = cfg || seasonConfig();
  const n = Math.max(0, Math.floor((t - cfg.start) / cfg.len));
  return { id: n + 1, name: 'Season ' + (n + 1), startsAt: cfg.start + n * cfg.len, endsAt: cfg.start + (n + 1) * cfg.len };
}

// the rank shown for a rating: {tier, name, div, label, lp}. lp is the points into the division (0-49), or past Master's floor.
function rankOf(rating, games) {
  if (games != null && games < PLACEMENTS) return { tier: 'unranked', name: 'Unranked', div: null, label: 'Unranked', lp: 0, placements: games, of: PLACEMENTS };
  const r = Math.max(0, Math.round(rating));
  let i = TIERS.length - 1; while (i > 0 && r < TIERS[i][2]) i--;
  const [tier, name, lo] = TIERS[i];
  if (tier === 'master') return { tier, name, div: null, label: name, lp: r - lo };
  const width = i === 0 ? 0 : TIERS[i + 1][2] - lo, step = width / 4;
  if (i === 0) {   // Iron covers everything under 800: its divisions are the 200 points below Bronze
    const d = Math.max(0, Math.min(3, Math.floor((r - 600) / 50)));
    return { tier, name, div: DIV[d], label: name + ' ' + DIV[d], lp: Math.max(0, Math.min(49, r - 600 - d * 50)) };
  }
  const d = Math.min(3, Math.floor((r - lo) / step));
  return { tier, name, div: DIV[d], label: name + ' ' + DIV[d], lp: Math.round(r - lo - d * step) };
}

// Elo for teams: the chance team A wins against team B
const expect = (ra, rb) => 1 / (1 + Math.pow(10, (rb - ra) / 400));
const avg = a => a.reduce((s, x) => s + x, 0) / (a.length || 1);
function kFactor(r) { return r.total < 10 ? 40 : r.games < PLACEMENTS ? 32 : 24 }

class Ranked {
  // accounts: an Accounts. o.now: a clock. o.season: the season settings (see seasonConfig).
  constructor(accounts, o) {
    o = o || {};
    this.accounts = accounts;
    this.now = o.now || accounts.now || Date.now;
    this.cfg = o.season || seasonConfig();
    accounts.addProfile((a, own) => ({ ranked: this.summary(a, own) }));
  }
  season(t) { return seasonAt(t == null ? this.now() : t, this.cfg) }
  // the account's ranked record for the current season, rolling a new season over first
  rec(a) {
    const s = this.season();
    let r = a.ext && a.ext.ranked;
    if (!r || typeof r !== 'object' || typeof r.rating !== 'number') {
      r = { rating: START, season: s.id, games: 0, wins: 0, losses: 0, peak: START, total: 0, past: [], recent: [] };
      (a.ext || (a.ext = {})).ranked = r; this.accounts.save();
    }
    if (r.season !== s.id) {
      if (r.games > 0) r.past.unshift({ season: r.season, rating: r.rating, rank: rankOf(r.rating, r.games).label, peak: rankOf(r.peak, PLACEMENTS).label, wins: r.wins, losses: r.losses });
      r.past = r.past.slice(0, 20);
      r.rating = Math.round(START + (r.rating - START) / 2);
      Object.assign(r, { season: s.id, games: 0, wins: 0, losses: 0, peak: r.rating, recent: [] });
      this.accounts.save();
    }
    return r;
  }
  rating(id) { const a = this.accounts.get(id); return a ? this.rec(a).rating : START }
  summary(a, own) {
    const r = this.rec(a), s = this.season(), rank = rankOf(r.rating, r.games);
    const out = { season: s.id, rank, wins: r.wins, losses: r.losses, games: r.games, past: r.past.slice(0, 5) };
    if (own) { out.rating = r.rating; out.peak = rankOf(r.peak, PLACEMENTS); out.recent = r.recent.slice(0, 10) }
    return out;
  }

  // A finished ranked match: teams are two lists of account ids, winner 0 or 1.
  // Returns one change per player: {id, before, after, delta, rank, before_rank, win}.
  record(teams, winner, info) {
    if (!Array.isArray(teams) || teams.length !== 2 || (winner !== 0 && winner !== 1)) throw new Error('ranked.record: bad result');
    const recs = teams.map(ids => ids.map(id => { const a = this.accounts.get(id); return a ? { id, r: this.rec(a) } : null }).filter(Boolean));
    const ra = recs.map(t => avg(t.map(x => x.r.rating)));
    const t = this.now(), out = [];
    for (const side of [0, 1]) {
      const e = expect(ra[side], ra[side ^ 1]), won = side === winner;
      for (const { id, r } of recs[side]) {
        const before = r.rating, beforeRank = rankOf(before, r.games);
        let delta = Math.round(kFactor(r) * ((won ? 1 : 0) - e));
        if (won && delta < 1) delta = 1; if (!won && delta > -1) delta = -1;
        r.rating = Math.max(0, before + delta);
        r.games++; r.total++; if (won) r.wins++; else r.losses++;
        if (r.games >= PLACEMENTS) r.peak = Math.max(r.peak, r.rating);
        r.recent.unshift(Object.assign({ at: t, win: won, delta, rating: r.rating }, info || {}));
        r.recent = r.recent.slice(0, HISTORY);
        out.push({ id, win: won, before, after: r.rating, delta: r.rating - before, before_rank: beforeRank, rank: rankOf(r.rating, r.games) });
      }
    }
    this.accounts.save();
    return out;
  }
  // a small rating loss for leaving a ranked lobby before the match starts
  dodge(id) { const a = this.accounts.get(id); if (!a) return 0; const r = this.rec(a), d = r.games < PLACEMENTS ? 0 : Math.min(5, r.rating); r.rating -= d; this.accounts.save(); return d }

  // the current season's best players who finished their placements
  leaderboard(limit) {
    limit = Math.max(1, Math.min(100, limit | 0 || 50));
    return this.accounts.all().map(a => ({ a, r: this.rec(a) })).filter(x => x.r.games >= PLACEMENTS)
      .sort((x, y) => y.r.rating - x.r.rating || x.a.name.localeCompare(y.a.name)).slice(0, limit)
      .map((x, i) => ({ place: i + 1, id: x.a.id, name: x.a.name, rank: rankOf(x.r.rating, x.r.games), wins: x.r.wins, losses: x.r.losses }));
  }
}

module.exports = { Ranked, rankOf, seasonAt, seasonConfig, expect, START, PLACEMENTS, TIERS };
