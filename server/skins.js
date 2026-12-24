// ===== Ascent Arena — skin ownership on the server =====
// Offline, skins live in the browser. Online, the server is the owner: a signed-in account keeps
// its coins and owned skins in ext.skins, and a match only applies a skin (and its perk) the
// account actually owns. Unsigned players, and anyone asking for a skin they do not own, get Classic.
'use strict';
const { AccountError } = require('./accounts');

// room.js loads this file, so catalog is required only when a buy or grant needs it
function heroOk(h) {
  if (typeof h !== 'string' || !/^[a-z][a-z0-9_]*$/.test(h)) return false;
  try { return require('./room').catalog().heroes.includes(h) } catch (e) { return false }
}

const LINES = {
  classic: { cost: 0 },
  frost: { cost: 300 },
  ember: { cost: 300 },
  grove: { cost: 300 },
  night: { cost: 450 },
  gilded: { cost: 800 },
  veteran: { cost: null, mast: 150 },
};
const START_COINS = 200;
const ID_RE = /^[a-z0-9_]+\.[a-z]+$/;
// Story first-win coins, same amounts as js/story.js. Used only to cap a one-time claim.
const STORY_COINS = { gate: 100, ford: 120, pit: 150, pass: 180, raid: 200, tower: 250, blade: 300, keep: 350, court: 400, crown: 600 };
const MATCH_CAP = 280;          // a wild match: win, many kills and assists
const GAME_CAP = 300;           // games counted toward the claim budget
const ASCENT_CAP = 2500;        // room for Ascent, daily and achievement coins

function bag(accounts, id) {
  const s = accounts.ext(id, 'skins');
  if (!s) return null;
  if (!Array.isArray(s.own)) s.own = [];
  if (!s.eq || typeof s.eq !== 'object') s.eq = {};
  if (!s.mast || typeof s.mast !== 'object') s.mast = {};
  if (!s.story || typeof s.story !== 'object') s.story = {};
  if (typeof s.coins !== 'number' || !isFinite(s.coins) || s.coins < 0) s.coins = START_COINS;
  s.own = s.own.filter(x => typeof x === 'string' && ID_RE.test(x));
  return s;
}

function parseId(id) {
  if (typeof id !== 'string') return null;
  const i = id.lastIndexOf('.'); if (i < 1) return null;
  const hero = id.slice(0, i), line = id.slice(i + 1);
  return heroOk(hero) && LINES[line] && line !== 'classic' ? [hero, line] : null;
}

function budget(games, story) {
  const g = Math.max(0, Math.min(GAME_CAP, games | 0));
  let storyCoins = 0;
  for (const id of Array.isArray(story) ? story : []) if (STORY_COINS[id]) storyCoins += STORY_COINS[id];
  return START_COINS + g * MATCH_CAP + storyCoins + Math.min(ASCENT_CAP, g * 120);
}

function owns(accounts, id, hero, line) {
  if (!hero || !line || line === 'classic') return line === 'classic';
  if (!LINES[line] || line === 'classic') return false;
  const s = id && bag(accounts, id);
  return !!(s && s.own.includes(hero + '.' + line));
}

// The skin a player may wear in an online match. No account, or a skin they do not own, is Classic.
function allowed(accounts, accountId, hero, line) {
  if (!accounts || !accountId || !hero || typeof line !== 'string' || line === 'classic' || !LINES[line]) return 'classic';
  return owns(accounts, accountId, hero, line) ? line : 'classic';
}

function view(accounts, id) {
  const s = bag(accounts, id);
  if (!s) return { coins: 0, own: [], eq: {}, mast: {}, claimed: false };
  return { coins: s.coins, own: s.own.slice(), eq: Object.assign({}, s.eq), mast: Object.assign({}, s.mast), claimed: !!s.claimed };
}

function grant(accounts, id, hero, line) {
  if (!LINES[line] || line === 'classic') return false;
  const s = bag(accounts, id); if (!s) return false;
  const key = hero + '.' + line;
  if (s.own.includes(key)) return false;
  s.own.push(key); accounts.save();
  return true;
}

function buy(accounts, id, hero, line) {
  if (!heroOk(hero) || typeof line !== 'string' || !LINES[line]) throw new AccountError('bad_skin', 'Unknown skin.');
  if (line === 'classic') throw new AccountError('bad_skin', 'Classic is already yours.');
  const L = LINES[line];
  if (L.cost == null) throw new AccountError('earned', 'That skin is earned, not sold.');
  const s = bag(accounts, id); if (!s) throw new AccountError('no_account', 'No such account.', 404);
  const key = hero + '.' + line;
  if (s.own.includes(key)) throw new AccountError('owned', 'Already owned.');
  if (s.coins < L.cost) throw new AccountError('broke', 'Not enough coins.');
  s.coins -= L.cost; s.own.push(key); s.eq[hero] = line;
  accounts.save();
  return view(accounts, id);
}

function equip(accounts, id, hero, line) {
  if (!heroOk(hero) || typeof line !== 'string' || !LINES[line]) throw new AccountError('bad_skin', 'Unknown skin.');
  if (line !== 'classic' && !owns(accounts, id, hero, line)) throw new AccountError('not_owned', 'You do not own that skin.');
  const s = bag(accounts, id); if (!s) throw new AccountError('no_account', 'No such account.', 404);
  if (line === 'classic') delete s.eq[hero]; else s.eq[hero] = line;
  accounts.save();
  return view(accounts, id);
}

function earnVeteran(accounts, id, hero) {
  if (!heroOk(hero)) throw new AccountError('bad_skin', 'Unknown skin.');
  const s = bag(accounts, id); if (!s) throw new AccountError('no_account', 'No such account.', 404);
  const pts = (s.mast[hero] && s.mast[hero].pts) || 0;
  if (pts < LINES.veteran.mast) throw new AccountError('locked', 'Veteran is earned at Expert mastery.');
  grant(accounts, id, hero, 'veteran');
  return view(accounts, id);
}

// Same coin and mastery payouts as the offline profile, for signed-in players in an online match.
function awardMatch(accounts, id, o) {
  const s = bag(accounts, id); if (!s) return null;
  const win = !!o.win, k = o.k | 0, a = o.a | 0;
  const coins = 40 + k * 8 + a * 3 + (win ? 80 : 25);
  const pts = (win ? 30 : 15) + k * 2;
  s.coins += coins;
  const m = s.mast[o.hero] = s.mast[o.hero] || { pts: 0, games: 0, wins: 0 };
  m.pts += pts; m.games++; if (win) m.wins++;
  if (m.pts >= LINES.veteran.mast) grant(accounts, id, o.hero, 'veteran');
  accounts.save();
  return { coins, pts, veteran: m.pts >= LINES.veteran.mast };
}

// One-time claim of skins and coins already earned in this browser. The server stays the owner:
// it only accepts real skins, Veteran only with Expert mastery, and a coin total that fits what
// those games could have paid. Later buys still spend the account wallet.
function claim(accounts, id, body) {
  const s = bag(accounts, id); if (!s) throw new AccountError('no_account', 'No such account.', 404);
  if (s.claimed) return view(accounts, id);
  body = body || {};
  const games = Math.max(0, Math.min(GAME_CAP, body.games | 0));
  const story = Array.isArray(body.story) ? body.story.filter(x => STORY_COINS[x]) : [];
  const cap = budget(games, story);
  const mast = body.mast && typeof body.mast === 'object' ? body.mast : {};
  const want = Array.isArray(body.own) ? body.own : [];
  let spent = 0;
  for (const raw of want) {
    const p = parseId(raw); if (!p) continue;
    const [hero, line] = p, key = hero + '.' + line;
    if (s.own.includes(key)) continue;
    if (line === 'veteran') {
      const pts = Math.max((s.mast[hero] && s.mast[hero].pts) || 0, mast[hero] && mast[hero].pts | 0, typeof mast[hero] === 'number' ? mast[hero] : 0);
      if (pts < LINES.veteran.mast) continue;
      s.mast[hero] = Object.assign({ pts: 0, games: 0, wins: 0 }, s.mast[hero], { pts });
      s.own.push(key);
      continue;
    }
    const cost = LINES[line].cost;
    if (spent + cost > cap) continue;
    spent += cost;
    s.own.push(key);
  }
  const reported = Math.max(0, Math.min(cap, body.coins | 0));
  // keep coins already earned on the account; add the claimed remainder, still under the cap
  s.coins = Math.max(s.coins, Math.min(cap, reported));
  if (body.eq && typeof body.eq === 'object') {
    for (const [hero, line] of Object.entries(body.eq)) {
      if (heroOk(hero) && (line === 'classic' || s.own.includes(hero + '.' + line))) {
        if (line === 'classic') delete s.eq[hero]; else s.eq[hero] = line;
      }
    }
  }
  for (const sid of story) s.story[sid] = true;
  s.claimed = true;
  accounts.save();
  return view(accounts, id);
}

// Offline and story matches pay the browser wallet. Signed-in players also get the same match
// coins on the account, so the skins page can spend them. Online matches are credited by the room.
function creditLocal(accounts, id, o) {
  const s = bag(accounts, id); if (!s) throw new AccountError('no_account', 'No such account.', 404);
  o = o || {};
  const now = accounts.now();
  if (s.localAt && now - s.localAt < 1200) throw new AccountError('slow_down', 'Wait a moment before crediting another match.', 429);
  s.localAt = now;
  const hero = typeof o.hero === 'string' ? o.hero : '';
  if (hero && !heroOk(hero)) throw new AccountError('bad_skin', 'Unknown hero.');
  const win = !!o.win, k = Math.max(0, Math.min(40, o.k | 0)), a = Math.max(0, Math.min(40, o.a | 0));
  const coins = 40 + k * 8 + a * 3 + (win ? 80 : 25);
  s.coins += coins;
  if (hero) {
    const pts = (win ? 30 : 15) + k * 2;
    const m = s.mast[hero] = s.mast[hero] || { pts: 0, games: 0, wins: 0 };
    m.pts += pts; m.games++; if (win) m.wins++;
    if (m.pts >= LINES.veteran.mast) grant(accounts, id, hero, 'veteran');
  }
  const story = typeof o.story === 'string' ? o.story : '';
  let storyCoins = 0;
  if (win && STORY_COINS[story] && !s.story[story]) { s.story[story] = true; storyCoins = STORY_COINS[story]; s.coins += storyCoins }
  accounts.save();
  return { skins: view(accounts, id), coins, storyCoins };
}

function makeSkins(accounts) {
  accounts.addProfile((a, own) => {
    if (!own) return {};
    return { skins: view(accounts, a.id) };
  });
  async function route(ctx) {
    const { p, M, me, readBody, send } = ctx;
    if (p === '/api/skins' && M === 'GET') { send(200, { skins: view(accounts, me().id) }); return true }
    if (p === '/api/skins/buy' && M === 'POST') {
      const b = await readBody(); send(200, { skins: buy(accounts, me().id, b.hero, b.line) }); return true;
    }
    if (p === '/api/skins/equip' && M === 'POST') {
      const b = await readBody(); send(200, { skins: equip(accounts, me().id, b.hero, b.line) }); return true;
    }
    if (p === '/api/skins/veteran' && M === 'POST') {
      const b = await readBody(); send(200, { skins: earnVeteran(accounts, me().id, b.hero) }); return true;
    }
    if (p === '/api/skins/claim' && M === 'POST') {
      const b = await readBody(); send(200, { skins: claim(accounts, me().id, b) }); return true;
    }
    if (p === '/api/skins/local' && M === 'POST') {
      const b = await readBody(); send(200, creditLocal(accounts, me().id, b)); return true;
    }
    return false;
  }
  return { route, owns: (id, hero, line) => owns(accounts, id, hero, line), allowed: (id, hero, line) => allowed(accounts, id, hero, line),
    grant: (id, hero, line) => grant(accounts, id, hero, line), buy: (id, hero, line) => buy(accounts, id, hero, line),
    claim: (id, body) => claim(accounts, id, body), creditLocal: (id, o) => creditLocal(accounts, id, o),
    view: id => view(accounts, id), awardMatch: (id, o) => awardMatch(accounts, id, o), bag: id => bag(accounts, id) };
}

module.exports = { makeSkins, allowed, owns, LINES, START_COINS };
