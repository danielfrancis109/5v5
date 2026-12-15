// Copies the game into www/, the folder the iOS app ships. Run from the repo root: npm run web
// Online play: the app loads the game from inside the phone, so it has to be told where the game
// server is. Put its https address in app/config.json ("server": "https://your-domain"), or set
// AA_SERVER when building. Left empty, everything works except Play online.
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'www');
const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'config.json'), 'utf8'));
const server = (process.env.AA_SERVER || cfg.server || '').trim().replace(/\/$/, '');
if (server && !/^https:\/\//.test(server)) { console.error('The server address must start with https://'); process.exit(1) }

fs.rmSync(OUT, {recursive: true, force: true});
fs.mkdirSync(OUT, {recursive: true});
for (const d of ['js', 'assets', 'icons']) fs.cpSync(path.join(ROOT, d), path.join(OUT, d), {recursive: true, filter: f => !path.basename(f).startsWith('.')});
fs.copyFileSync(path.join(ROOT, 'manifest.webmanifest'), path.join(OUT, 'manifest.webmanifest'));

let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const first = html.indexOf('<script src=');
if (first < 0) throw new Error('index.html has no <script src=> tags');
html = html.slice(0, first) + '<script>window.AA_APP = "ios"; window.AA_SERVER = ' + JSON.stringify(server) + ';</script>\n' + html.slice(first);
fs.writeFileSync(path.join(OUT, 'index.html'), html);

let n = 0; const count = d => fs.readdirSync(d, {withFileTypes: true}).forEach(e => e.isDirectory() ? count(path.join(d, e.name)) : n++);
count(OUT);
console.log('www/ ready:', n, 'files.', server ? 'Online play uses ' + server : 'No server set: Play online is off in the app (see docs/IOS.md).');
