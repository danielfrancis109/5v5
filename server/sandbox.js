// Loads the browser game scripts into a Node vm context with a do-nothing DOM,
// so the server can run the real game rules. Nothing is drawn on the server.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
const SCRIPTS = ['data', 'art', 'env', 'fields', 'engine', 'systems', 'combat', 'map', 'items_ai', 'kits', 'heroes2', 'ui', 'settingsmenu', 'hud', 'ascent', 'meta', 'ultra', 'egg', 'colossus', 'runes', 'gfx', 'ultrafx', 'heroes2', 'skins'];

// One cached compiled copy of every script, shared by all rooms.
let compiled = null;
function compile() {
  if (compiled) return compiled;
  compiled = SCRIPTS.map(n => {
    const file = path.join(ROOT, 'js', n + '.js');
    return new vm.Script(fs.readFileSync(file, 'utf8'), { filename: file });
  });
  compiled.push(new vm.Script(fs.readFileSync(path.join(__dirname, 'hooks.js'), 'utf8'), { filename: path.join(__dirname, 'hooks.js') }));
  return compiled;
}

// A stand-in for any DOM object: every property is another stand-in, calling it
// returns a stand-in, it counts as 0 or '' and iterates as empty.
function makeStub() {
  const store = new Map();
  const fn = function () {};
  let proxy;
  proxy = new Proxy(fn, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return h => (h === 'number' ? 0 : '');
      if (k === Symbol.iterator) return function* () {};
      if (k === 'then') return undefined;
      if (k === 'length') return 0;
      if (k === 'toString' || k === 'valueOf') return () => '';
      if (store.has(k)) return store.get(k);
      const s = makeStub();
      store.set(k, s);
      return s;
    },
    set(t, k, v) { store.set(k, v); return true; },
    has() { return true; },
    deleteProperty(t, k) { store.delete(k); return true; },
    apply() { return makeStub(); },
    construct() { return makeStub(); },
  });
  return proxy;
}

// A seeded stand-in for Math.random. Tests set TEST_SEED (or pass opts.seed) so a match
// plays out the same way every run. Production leaves Math.random alone.
function mulberry32(seed) {
  let a = seed >>> 0;
  if (!a) a = 1;
  return function random() {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// plain: true loads only the game, as a browser would, without the server's hooks (used by the tests)
function makeContext(opts) {
  const plain = !!(opts && opts.plain);
  const timers = []; // game-time timers: run from the room's own clock
  const memStore = {};
  const doc = makeStub();
  // DONT_CONTEXTIFY (Node 22.8+) gives the sandbox an ordinary global object, which keeps global lookups fast.
  const ctx = vm.constants && vm.constants.DONT_CONTEXTIFY ? vm.createContext(vm.constants.DONT_CONTEXTIFY) : vm.createContext({});
  const g = ctx;
  Object.assign(g, {
    console,
    document: doc,
    localStorage: {
      getItem: k => (k in memStore ? memStore[k] : null),
      setItem: (k, v) => { memStore[k] = String(v); },
      removeItem: k => { delete memStore[k]; },
    },
    navigator: { userAgent: 'server', maxTouchPoints: 0, vibrate() {} },
    location: { search: '', hash: '', href: 'http://server/', reload() {} },
    innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
    screen: makeStub(),
    performance: { now: () => Date.now() },
    requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    // game-time timers: the room runs them from its own clock (__clock), so a paused or finished room fires nothing
    setTimeout: (f, ms) => { if (typeof f === 'function') timers.push({ f, at: (g.__clock || 0) + (ms || 0) / 1000 }); return timers.length; },
    clearTimeout() {},
    setInterval: () => 0, clearInterval() {},
    addEventListener() {}, removeEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
    getComputedStyle: () => makeStub(),
    Image: function () { return makeStub(); },
    Path2D: function () { return makeStub(); },
    DOMMatrix: function () { return makeStub(); },
    CanvasRenderingContext2D: { prototype: {} },
    __timers: timers,
    __clock: 0,
    __server: !plain,
    __reseed() {},
  });
  const seedOpt = opts && Object.prototype.hasOwnProperty.call(opts, 'seed') ? +opts.seed : (process.env.TEST_SEED != null && process.env.TEST_SEED !== '' ? +process.env.TEST_SEED : null);
  if (seedOpt != null && !Number.isNaN(seedOpt)) {
    const math = Object.create(Math);
    let random = mulberry32(seedOpt);
    math.random = () => random();
    g.Math = math;
    g.__reseed = n => { random = mulberry32(+n || 1); };
  }
  if (opts && opts.globals) Object.assign(g, opts.globals);   // the tests add a browser's WebSocket, URL and so on
  g.window = g; g.self = g;
  const scripts = compile();
  for (const s of plain ? scripts.slice(0, -1) : scripts) s.runInContext(ctx);
  return ctx;
}

module.exports = { makeContext, makeStub, SCRIPTS };
