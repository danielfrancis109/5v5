// The Settings menu (js/settingsmenu.js): every setting sits on one tab, and each row reads and writes SET as before.
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

let failed = 0;
function test(name, fn) {
  const t0 = Date.now();
  try { fn(); console.log(`ok   ${name} (${Date.now() - t0} ms)`) }
  catch (e) { failed++; console.log(`FAIL ${name}\n     ${e && e.stack || e}`) }
}
const ROOT = path.join(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const c = vm.createContext({ window: {} });
vm.runInContext(read('js/settingsmenu.js') + ';globalThis.M=SettingsMenu', c);
const M = c.M;
// the saved defaults, straight from js/systems.js
const SET_DEF = vm.runInNewContext(read('js/systems.js').match(/const SET_DEF=(\{[^;]*\});/)[1].replace(/^/, '(') + ')');
const J = x => JSON.parse(JSON.stringify(x));
const fresh = () => Object.assign(J(SET_DEF), { hide: {}, hudMode: 'full', shake: true });

test('every setting the game saves has exactly one row, on one tab', () => {
  const keys = [];
  for (const t of M.TABS) for (const r of t.rows) if (r.key) keys.push(r.key);
  assert.strictEqual(new Set(keys).size, keys.length, 'a setting appears twice');
  for (const k of Object.keys(SET_DEF)) assert.ok(keys.includes(k), 'no row for ' + k);
  // the ones that were in the old flat list and are not in SET_DEF
  for (const k of ['shake', 'fps', 'layout', 'hudMode', ...M.HUDPARTS.map(p => p[0])]) assert.ok(keys.includes(k), 'no row for ' + k);
});

test('five short tabs, so they fit side by side on a 390-wide phone', () => {
  assert.deepStrictEqual(J(M.TABS.map(t => t.id)), ['game', 'controls', 'sound', 'display', 'hud']);
  for (const t of M.TABS) { assert.ok(t.label.length <= 8, t.label); assert.ok(t.rows.length > 0) }
  assert.strictEqual(M.tab('nope').id, 'game');
});

test('sliders write numbers and stay inside their range', () => {
  const S = fresh(), r = M.row('zoom');
  M.set(S, r, '1.2'); assert.strictEqual(S.zoom, 1.2);
  M.set(S, r, 9); assert.strictEqual(S.zoom, r.max);
  M.set(S, r, -3); assert.strictEqual(S.zoom, r.min);
  M.set(S, r, 'x'); assert.strictEqual(S.zoom, r.min);
  M.set(S, M.row('sfx'), '0'); assert.strictEqual(S.sfx, 0);
  assert.strictEqual(M.pct(.35), '35%');
});

test('choices keep the same saved values as the old checkboxes', () => {
  const S = fresh();
  // joystick: the old "Floating joystick" box was joyFixed turned around
  assert.strictEqual(M.get(S, M.row('joyFixed')), false);
  M.set(S, M.row('joyFixed'), 1); assert.strictEqual(S.joyFixed, true);
  M.set(S, M.row('joyFixed'), 0); assert.strictEqual(S.joyFixed, false);
  // effects: 'high' / 'med' / 'low'
  M.set(S, M.row('fx'), 1); assert.strictEqual(S.fx, 'med');
  M.set(S, M.row('fx'), 2); assert.strictEqual(S.fx, 'low');
  assert.strictEqual(M.optIndex(S, M.row('fx')), 2);
  // AI difficulty, the same value the mode screen's chips use
  const out = M.set(S, M.row('diff'), 2); assert.strictEqual(S.diff, 'hard'); assert.ok(out.modes);
  // an unknown saved value shows the first option and writes nothing
  S.fx = 'medium'; assert.strictEqual(M.get(S, M.row('fx')), 'high'); assert.strictEqual(S.fx, 'medium');
});

test('switches write true or false; free play asks the lobby to redraw', () => {
  const S = fresh();
  assert.strictEqual(M.set(S, M.row('free'), false).lobby, true); assert.strictEqual(S.free, false);
  M.set(S, M.row('cb'), true); assert.strictEqual(S.cb, true);
  assert.strictEqual(M.get(S, M.row('fps')), false);
  M.set(S, M.row('fps'), true); assert.strictEqual(M.get(S, M.row('fps')), true);
  assert.strictEqual(M.get(S, M.row('shake')), true);
});

test('HUD presets set the hidden parts, and picking parts by hand finds the matching preset', () => {
  const S = fresh(), hud = M.row('hudMode');
  M.set(S, hud, 1);
  assert.strictEqual(S.hudMode, 'min');
  assert.deepStrictEqual(J(Object.keys(S.hide).sort()), J(M.HUDPRESET.min.slice().sort()));
  assert.strictEqual(M.get(S, M.row('stats')), false);
  // show the stats bar again: no preset hides exactly that set, so it is Custom
  M.set(S, M.row('stats'), true);
  assert.strictEqual(S.hudMode, 'custom'); assert.strictEqual(M.optIndex(S, hud), -1);
  // hide it again: back to Minimal
  M.set(S, M.row('stats'), false); assert.strictEqual(S.hudMode, 'min');
  // show everything one by one: Full
  for (const [k] of M.HUDPARTS) M.set(S, M.row(k), true);
  assert.strictEqual(S.hudMode, 'full'); assert.deepStrictEqual(J(S.hide), {});
  M.set(S, hud, 2); assert.strictEqual(S.hudMode, 'clean'); assert.strictEqual(Object.keys(S.hide).length, M.HUDPARTS.length);
});

test('Reset puts everything back, the battle-screen parts too', () => {
  const S = fresh();
  M.set(S, M.row('hudMode'), 2); S.zoom = 1.3; S.fps = true; S.shake = false; S.diff = 'hard';
  M.reset(S, SET_DEF);
  for (const k of Object.keys(SET_DEF)) assert.deepStrictEqual(S[k], SET_DEF[k], k);
  assert.strictEqual(S.hudMode, 'full'); assert.deepStrictEqual(J(S.hide), {});
  assert.strictEqual(S.shake, true); assert.strictEqual(S.fps, false);
});

test('the page loads the menu before the HUD and has a place for the tabs', () => {
  const html = read('index.html');
  const a = html.indexOf('js/settingsmenu.js'), b = html.indexOf('js/hud.js');
  assert.ok(a > 0 && a < b);
  assert.ok(html.includes('id="setTabs"'));
  assert.ok(read('server/sandbox.js').includes("'settingsmenu', 'hud'"));
  assert.ok(JSON.parse(read('precache.json')).includes('js/settingsmenu.js'));
});

if (failed) { console.log(`\n${failed} failed`); process.exit(1) }
