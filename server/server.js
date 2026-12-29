// ===== Ascent Arena — online server =====
// One Node process serves the game files and runs the online rooms. Start it with:  node server/server.js
// Settings come from environment variables: PORT (default 8080), HOST (default 0.0.0.0), MAX_ROOMS (default 30),
// DATA_DIR (where accounts and reports are kept, default server/data; containers should use /data), TRUST_PROXY=1 behind Caddy, and the ranked
// settings in docs/ACCOUNTS.md (SEASON_START, SEASON_DAYS, RANKED_PICK_MS, RANKED_DODGE_MS, RANKED_WAIT_SCALE),
// and ADMIN_NAMES: accounts that can read player reports (docs/FAIRPLAY.md).
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const { catalog } = require('./room');
const { Accounts } = require('./accounts');
const { Ranked } = require('./ranked');
const { Matchmaker } = require('./matchmaker');
const { makeApi } = require('./api');
const { makeLobby } = require('./lobby');
const { makeSocial } = require('./social');
const { FairPlay } = require('./fairplay');
const { makeSkins } = require('./skins');
const { probeDir } = require('./store');

const PORT = process.env.PORT != null && process.env.PORT !== '' ? +process.env.PORT : 8080;
const HOST = process.env.HOST || '0.0.0.0';
const MAX_ROOMS = +process.env.MAX_ROOMS || 30;
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
// only the game itself is public: never the server code, tools or git data
const PUBLIC = p => p === '/index.html' || p === '/sw.js' || p === '/admin.html' || /^\/(js|assets|img|icons|fonts)\//.test(p) || /^\/[\w-]+\.(png|ico|svg|webmanifest|json)$/.test(p) && !/package(-lock)?\.json$/.test(p);

const rooms = new Map();
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const MEMORY = process.env.ACCOUNTS_MEMORY === '1';
const dataProbe = MEMORY ? { ok: true, dir: null, memory: true } : probeDir(DATA_DIR);
const accounts = new Accounts({ file: MEMORY ? null : path.join(DATA_DIR, 'accounts.json') });
const ranked = new Ranked(accounts);
// surrender votes, honor and reports (docs/FAIRPLAY.md). ADMIN_NAMES lists the accounts that can read reports.
const fairplay = new FairPlay(accounts, { file: MEMORY ? null : path.join(DATA_DIR, 'reports.json') });
const skins = makeSkins(accounts);
const mm = new Matchmaker({ scale: +process.env.RANKED_WAIT_SCALE || 1 });
const api = makeApi({ accounts, ranked, routes: [ctx => fairplay.route(ctx), ctx => skins.route(ctx)] });
const social = makeSocial({ accounts, ranked, mm });   // friends, parties and chat (docs/SOCIAL.md)
const lobby = makeLobby({ rooms, accounts, ranked, mm, social, fairplay, skins, maxRooms: MAX_ROOMS });

// ---------- web files ----------
const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname) } catch (e) { res.writeHead(400); return res.end() }
  if (p === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok ' + rooms.size + ' rooms\n') }
  if (api(req, res)) return;   // /api/…: accounts and ranked
  if (p === '/') p = '/index.html';
  const file = path.join(ROOT, path.normalize(p));
  if (!file.startsWith(ROOT + path.sep) || !PUBLIC(p)) { res.writeHead(404); return res.end('Not found') }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found') }
    const ext = path.extname(file).toLowerCase();
    // Painted hero art under /assets/ is content-addressed by hero key and safe to cache for a week.
    const cache = p === '/index.html' || p === '/sw.js' || ext === '.html' ? 'no-cache' : p.startsWith('/assets/') ? 'public, max-age=604800' : 'public, max-age=300';
    res.writeHead(200, { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': cache });
    res.end(data);
  });
});

// ---------- online rooms ----------
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 16 * 1024, perMessageDeflate: { threshold: 256 } });
wss.on('connection', ws => {
  ws.alive = true; ws.on('pong', () => { ws.alive = true });
  let budget = 120, last = Date.now();   // at most about 60 messages a second from one player
  ws.on('message', raw => {
    if (process.env.TEST_CLOCK !== '1') {
      const now = Date.now(); budget = Math.min(120, budget + (now - last) * 0.06); last = now;
      if (--budget < 0) return;
    }
    let m; try { m = JSON.parse(raw) } catch (e) { return }
    lobby.onMessage(ws, m);
  });
  ws.on('close', () => lobby.onClose(ws));
  ws.on('error', () => {});
});

// drop dead connections, and rooms nobody has been in for two minutes
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue } ws.alive = false; try { ws.ping() } catch (e) {} }
  lobby.sweep();
}, 15000).unref();
// the ranked queue makes matches once a second; closed ranked rooms are cleared right after
setInterval(() => { lobby.tick(); for (const [code, room] of rooms) if (room.state === 'closed') rooms.delete(code) }, process.env.TEST_CLOCK === '1' ? 100 : 1000).unref();
function flushAll() {
  let ok = true;
  try { if (accounts.flush() === false) ok = false } catch (e) { ok = false; console.error(e) }
  try { if (fairplay.flush() === false) ok = false } catch (e) { ok = false; console.error(e) }
  return ok;
}
// keep accounts safe on a restart; a failed write is logged and must not crash the process
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { flushAll(); process.exit(0) });

catalog();   // load the game rules once now, so a broken file shows at startup
if (MEMORY) console.log('DATA_DIR is unused: ACCOUNTS_MEMORY=1 keeps accounts and reports in memory only');
else if (dataProbe.ok) console.log('DATA_DIR ' + DATA_DIR + ' is writable');
else console.error('DATA_DIR ' + DATA_DIR + ' is not writable (' + dataProbe.error + '). The server will keep running; saves will retry until the folder can be written.');
server.listen(PORT, HOST, () => {
  const addr = server.address();
  const port = addr && addr.port ? addr.port : PORT;
  console.log(`Ascent Arena server on http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${port}`);
});
module.exports = { server, rooms, accounts, ranked, fairplay, skins, DATA_DIR };
