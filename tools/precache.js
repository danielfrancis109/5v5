// Writes precache.json: every file the installed app (Home Screen web app) needs offline.
// Run from the repo root after adding or renaming game files:  node tools/precache.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const walk = d => fs.readdirSync(path.join(ROOT, d), {withFileTypes: true}).flatMap(e =>
  e.isDirectory() ? walk(d + '/' + e.name) : [d + '/' + e.name]);
const files = ['index.html', 'manifest.webmanifest', ...walk('js'), ...walk('assets'), ...walk('icons')]
  .filter(f => !/(^|\/)\./.test(f) && !/icon-1024|splash/.test(f)).sort();
fs.writeFileSync(path.join(ROOT, 'precache.json'), JSON.stringify(files, null, 1) + '\n');
console.log('precache.json:', files.length, 'files');
