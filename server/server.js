// ===== Ascent Arena — online server =====
// One Node process serves the game files and runs the online rooms. Start it with:  node server/server.js
// Settings come from environment variables: PORT (default 8080), HOST (default 0.0.0.0), MAX_ROOMS (default 30).
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const { Room, newCode, catalog } = require('./room');

const PORT = process.env.PORT != null && process.env.PORT !== '' ? +process.env.PORT : 8080;
const HOST = process.env.HOST || '0.0.0.0';
const MAX_ROOMS = +process.env.MAX_ROOMS || 30;
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
// only the game itself is public: never the server code, tools or git data
const PUBLIC = p => p === '/index.html' || p === '/sw.js' || /^\/(js|assets|img|icons|fonts)\//.test(p) || /^\/[\w-]+\.(png|ico|svg|webmanifest|json)$/.test(p) && !/package(-lock)?\.json$/.test(p);

const rooms = new Map();

// ---------- web files ----------
const server = http.createServer((req, res) => {
  let p;
  try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname) } catch (e) { res.writeHead(400); return res.end() }
  if (p === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok ' + rooms.size + ' rooms\n') }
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
    if (!m || typeof m !== 'object') return;
    if (m.t === 'create' || m.t === 'quick') {
      if (ws.room) { ws.room.leave(ws); ws.room = null }
      // quick match: the open lobby with the most players waiting, else a new open lobby
      if (m.t === 'quick') {
        const best = [...rooms.values()].filter(r => r.canQuickJoin()).sort((a, b) => b.seated() - a.seated() || a.created - b.created)[0];
        if (best) return best.join(ws, { name: m.name });
      }
      if (rooms.size >= MAX_ROOMS) return ws.send(JSON.stringify({ t: 'err', m: 'The server is busy. Try again in a few minutes.' }));
      let code; do code = newCode(); while (rooms.has(code));
      const room = new Room(code, { pub: m.t === 'quick' || m.pub !== false }); rooms.set(code, room); room.join(ws, { name: m.name }); return;
    }
    if (m.t === 'join') {
      const room = rooms.get(String(m.code || '').toUpperCase());
      if (!room) return ws.send(JSON.stringify({ t: 'err', m: 'No room with that code. Ask for a new link.', code: 'noroom' }));
      if (ws.room && ws.room !== room) ws.room.leave(ws);
      room.join(ws, m); return;
    }
    if (m.t === 'leave') { if (ws.room) { ws.room.leave(ws); ws.room = null } return }
    if (ws.room) ws.room.handle(ws, m);
  });
  ws.on('close', () => { if (ws.room) ws.room.leave(ws) });
  ws.on('error', () => {});
});

// drop dead connections, and rooms nobody has been in for two minutes
setInterval(() => {
  for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue } ws.alive = false; try { ws.ping() } catch (e) {} }
  const now = Date.now();
  for (const [code, room] of rooms) if (room.emptySince && now - room.emptySince > 120000) { room.close(); rooms.delete(code) }
}, 15000).unref();

catalog();   // load the game rules once now, so a broken file shows at startup
server.listen(PORT, HOST, () => {
  const addr = server.address();
  const port = addr && addr.port ? addr.port : PORT;
  console.log(`Ascent Arena server on http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${port}`);
});
module.exports = { server, rooms };
