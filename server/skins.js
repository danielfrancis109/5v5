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

function bag(accounts, id) {
  const s = accounts.ext(id, 'skins');
  if (!s) return null;
  if (!Array.isArray(s.own)) s.own = [];
  if (!s.eq || typeof s.eq !== 'object') s.eq = {};
  if (!s.mast || typeof s.mast !== 'object') s.mast = {};
  if (typeof s.coins !== 'number' || !isFinite(s.coins) || s.coins < 0) s.coins = START_COINS;
  s.own = s.own.filter(x => typeof x === 'string' && ID_RE.test(x));
  return s;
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
  if (!s) return { coins: 0, own: [], eq: {}, mast: {} };
  return { coins: s.coins, own: s.own.slice(), eq: Object.assign({}, s.eq), mast: Object.assign({}, s.mast) };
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

// Account coins and mastery come only from online matches this server runs.
// Offline and story matches stay on the browser wallet; the server cannot verify them.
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
    return false;
  }
  return { route, owns: (id, hero, line) => owns(accounts, id, hero, line), allowed: (id, hero, line) => allowed(accounts, id, hero, line),
    grant: (id, hero, line) => grant(accounts, id, hero, line), buy: (id, hero, line) => buy(accounts, id, hero, line),
    view: id => view(accounts, id), awardMatch: (id, o) => awardMatch(accounts, id, o), bag: id => bag(accounts, id) };
}

module.exports = { makeSkins, allowed, owns, LINES, START_COINS };
