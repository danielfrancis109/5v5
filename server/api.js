// ===== Ascent Arena — the HTTP API for accounts and ranked play =====
// JSON in, JSON out, under /api/. Signed-in calls send  Authorization: Bearer <token>.
// The full list is in docs/ACCOUNTS.md. Any page may call it (CORS is open), since the token is not a cookie.
'use strict';
const { AccountError } = require('./accounts');
const { TIERS, PLACEMENTS } = require('./ranked');

// at most `max` tries per key in `ms`
class Limiter {
  constructor(max, ms, now) { this.max = max; this.ms = ms; this.now = now || Date.now; this.m = new Map() }
  hit(key) {
    const t = this.now(); let e = this.m.get(key);
    if (!e || t - e.t > this.ms) { e = { t, n: 0 }; this.m.set(key, e) }
    if (this.m.size > 20000) for (const [k, v] of this.m) if (t - v.t > this.ms) this.m.delete(k);
    return ++e.n <= this.max;
  }
  clear(key) { this.m.delete(key) }
}

function makeApi(o) {
  const { accounts, ranked } = o;
  const extra = (o.routes || []).filter(Boolean);   // more calls from other features: async fn(ctx) -> true when answered
  const now = o.now || Date.now;
  const trustProxy = o.trustProxy != null ? o.trustProxy : process.env.TRUST_PROXY === '1';
  const lim = {
    signup: new Limiter(5, 3600e3, now),          // new accounts per address per hour
    login: new Limiter(20, 900e3, now),           // sign-in tries per address per 15 minutes
    loginName: new Limiter(10, 900e3, now),       // failed sign-ins per account name per 15 minutes
    any: new Limiter(300, 60e3, now),             // calls per address per minute
  };
  const ipOf = req => {
    if (trustProxy) { const f = String(req.headers['x-forwarded-for'] || '').split(',').map(s => s.trim()).filter(Boolean); if (f.length) return f[f.length - 1] }
    return req.socket.remoteAddress || '?';
  };
  const send = (res, status, body) => {
    const h = { 'access-control-allow-origin': '*', 'cache-control': 'no-store' };
    if (body === undefined) { res.writeHead(status, h); return res.end() }
    h['content-type'] = 'application/json; charset=utf-8';
    res.writeHead(status, h); res.end(JSON.stringify(body));
  };
  const fail = (res, status, code, message) => send(res, status, { error: code, message });
  const readBody = req => new Promise((resolve, reject) => {
    let n = 0; const parts = [];
    req.on('data', c => { n += c.length; if (n > 4096) { reject(new AccountError('too_big', 'Request too big.', 413)); req.destroy() } else parts.push(c) });
    req.on('end', () => { if (!n) return resolve({}); try { const v = JSON.parse(Buffer.concat(parts).toString('utf8')); resolve(v && typeof v === 'object' && !Array.isArray(v) ? v : {}) } catch (e) { reject(new AccountError('bad_json', 'The request is not valid JSON.')) } });
    req.on('error', reject);
  });
  const tokenOf = req => { const m = /^Bearer\s+(\S+)$/i.exec(String(req.headers.authorization || '')); return m ? m[1] : null };

  // returns true when the request was an API call (handled here), false for anything else
  return function handle(req, res) {
    let url; try { url = new URL(req.url, 'http://x') } catch (e) { return false }
    const p = url.pathname;
    if (p !== '/api' && !p.startsWith('/api/')) return false;
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '600' });
      res.end(); return true;
    }
    const ip = ipOf(req);
    if (!lim.any.hit(ip)) { fail(res, 429, 'slow_down', 'Too many requests. Wait a minute.'); return true }
    route(req, res, url, ip).catch(e => {
      if (e instanceof AccountError) return fail(res, e.status, e.code, e.message);
      console.error('api', req.method, p, e); fail(res, 500, 'server_error', 'Something went wrong on the server.');
    });
    return true;
  };

  async function route(req, res, url, ip) {
    const p = url.pathname.replace(/\/+$/, ''), M = req.method;
    const me = () => { const a = accounts.byToken(tokenOf(req)); if (!a) throw new AccountError('signed_out', 'Sign in first.', 401); return a };

    if (p === '/api/signup' && M === 'POST') {
      const b = await readBody(req);
      if (!lim.signup.hit(ip)) return fail(res, 429, 'slow_down', 'Too many new accounts from here. Try again later.');
      const { account, token } = await accounts.create(b.name, b.password);
      return send(res, 201, { token, profile: accounts.ownProfile(account) });
    }
    if (p === '/api/signin' && M === 'POST') {
      const b = await readBody(req), key = String(b.name || '').toLowerCase();
      if (!lim.login.hit(ip) || !lim.loginName.hit(key)) return fail(res, 429, 'slow_down', 'Too many tries. Wait 15 minutes and try again.');
      const { account, token } = await accounts.signIn(b.name, b.password);
      lim.loginName.clear(key);
      return send(res, 200, { token, profile: accounts.ownProfile(account) });
    }
    if (p === '/api/signout' && M === 'POST') { accounts.signOut(tokenOf(req)); return send(res, 204) }
    if (p === '/api/me' && M === 'GET') return send(res, 200, { profile: accounts.ownProfile(me()) });
    if (p === '/api/me/password' && M === 'POST') {
      const a = me(), b = await readBody(req);
      if (!lim.loginName.hit(a.name.toLowerCase())) return fail(res, 429, 'slow_down', 'Too many tries. Wait 15 minutes and try again.');
      await accounts.changePassword(a.id, b.current, b.password, tokenOf(req));
      return send(res, 204);
    }
    if (p === '/api/me' && M === 'DELETE') {
      const a = me(), b = await readBody(req);
      if (!lim.loginName.hit(a.name.toLowerCase())) return fail(res, 429, 'slow_down', 'Too many tries. Wait 15 minutes and try again.');
      await accounts.remove(a.id, b.password);
      return send(res, 204);
    }
    let m;
    if ((m = /^\/api\/players\/([^/]+)$/.exec(p)) && M === 'GET') {
      let name; try { name = decodeURIComponent(m[1]) } catch (e) { name = '' }
      const a = accounts.byName(name);
      if (!a) return fail(res, 404, 'no_player', 'No player with that name.');
      return send(res, 200, { profile: accounts.publicProfile(a) });
    }
    if (p === '/api/ranked/season' && M === 'GET') {
      return send(res, 200, { season: ranked.season(), placements: PLACEMENTS, tiers: TIERS.map(([key, name, from]) => ({ key, name, from })) });
    }
    if (p === '/api/ranked/leaderboard' && M === 'GET') {
      return send(res, 200, { season: ranked.season(), players: ranked.leaderboard(+url.searchParams.get('limit') || 50) });
    }
    const ctx = { req, res, url, p, M, ip, me, readBody: () => readBody(req), send: (status, body) => send(res, status, body) };
    for (const r of extra) if (await r(ctx)) return;
    return fail(res, 404, 'not_found', 'No such API call.');
  }
}

module.exports = { makeApi, Limiter };
