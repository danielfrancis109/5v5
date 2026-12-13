// menu.js: the living parts of the rebuilt main menu.
// The lobby layout itself is plain HTML and CSS in index.html; this file adds
//  - the animated backdrop (embers rising, light shafts and the odd shooting star), drawn only while the menu is open
//  - the featured hero's ultimate card under their name, with a button into the hero page
//  - the halo colour that follows the featured hero
//  - swiping the hero stage on a phone to change hero
//  - the Quick match card button
{
const $ = id => document.getElementById(id);
const lobby = $('lobby');
const RM = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : {matches: false};

// ---------- the featured hero's ultimate ----------
// ui.js redraws #featInfo whenever the featured hero changes (arrows, swipe, the 7 second rotation),
// so the ultimate card follows that redraw instead of wrapping ui.js's own functions
const byName = {};
for (const k in HEROES) byName[HEROES[k].name] = k;
let featKey = null;
function syncFeat() {
  const h2 = $('featInfo').querySelector('h2'), k = h2 && byName[h2.textContent];
  if (!k || k === featKey) return;
  featKey = k;
  const h = HEROES[k], U = h.ult, col = (U && U.col) || ROLE[h.role].c;
  $('featStage').closest('.feat').style.setProperty('--fc', col);
  const box = $('featUlt');
  if (!U) { box.hidden = true; return }
  box.hidden = false;
  box.innerHTML = `<i class="ub" aria-hidden="true">10</i><div><small>Level 10 ultimate</small><b>${uiEsc(U.n)}</b><span>${uiEsc(U.d)}</span></div><button id="featView">View hero</button>`;
  $('featView').onclick = () => window.openDetail(k);
}
new MutationObserver(syncFeat).observe($('featInfo'), {childList: true, subtree: true});
syncFeat();

// ---------- swipe to change hero ----------
const stage = $('featStage');
let sw = null;
stage.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; sw = {x: e.clientX, y: e.clientY, t: performance.now()} });
stage.addEventListener('pointerup', e => {
  if (!sw) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y, dt = performance.now() - sw.t; sw = null;
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4 && dt < 700) $(dx < 0 ? 'featNext' : 'featPrev').click();
});
stage.addEventListener('pointercancel', () => sw = null);

// ---------- quick match ----------
$('quickB').onclick = () => window.quickMatch ? window.quickMatch() : window.showOnline();

// ---------- animated backdrop ----------
const cv = $('lobbyFx'), cx = cv.getContext && cv.getContext('2d');
let W = 0, H = 0, DPR = 1, raf = 0, last = 0;
const embers = [], stars = [];
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = cv.clientWidth || innerWidth; H = cv.clientHeight || innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
}
function ember(fresh) {
  return {x: Math.random() * W, y: fresh ? H + 10 : Math.random() * H, r: .8 + Math.random() * 2.4, v: 14 + Math.random() * 38,
    sway: Math.random() * 6.28, sw: .6 + Math.random() * 1.4, life: Math.random(), hue: Math.random() < .7 ? 'fc' : 'gold'};
}
function featCol() { return getComputedStyle(stage.closest('.feat')).getPropertyValue('--fc').trim() || '#ffcf5a' }
let fcCache = '#ffcf5a', fcAt = 0;
function frame(t) {
  raf = 0;
  if (lobby.hidden || document.hidden || !cx) return;
  const dt = Math.min(.05, (t - (last || t)) / 1000); last = t;
  if (t - fcAt > 500) { fcCache = featCol(); fcAt = t }
  if (cv.clientWidth !== W || cv.clientHeight !== H) resize();
  const n = Math.round(Math.min(90, W * H / 14000));
  while (embers.length < n) embers.push(ember(false));
  embers.length = Math.min(embers.length, n);
  cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  cx.clearRect(0, 0, W, H);
  // two slow light shafts from above, tinted by the featured hero
  const s = t / 1000;
  cx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 2; i++) {
    const x = W * (.32 + i * .3) + Math.sin(s * .21 + i * 2) * W * .06, w = W * (.12 + i * .04);
    const g = cx.createLinearGradient(0, 0, 0, H * .9);
    g.addColorStop(0, gRgba(fcCache, .10 + .04 * Math.sin(s * .5 + i)));
    g.addColorStop(1, gRgba(fcCache, 0));
    cx.fillStyle = g;
    cx.beginPath(); cx.moveTo(x - w * .3, 0); cx.lineTo(x + w * .3, 0); cx.lineTo(x + w * 1.4, H * .9); cx.lineTo(x - w * 1.4, H * .9); cx.closePath(); cx.fill();
  }
  // embers drifting up
  for (const e of embers) {
    e.y -= e.v * dt; e.sway += dt * e.sw; e.x += Math.sin(e.sway) * 12 * dt; e.life += dt * .25;
    if (e.y < -10) Object.assign(e, ember(true));
    const a = .35 + .45 * Math.abs(Math.sin(e.life * 3));
    const c = e.hue === 'fc' ? fcCache : '#ffcf5a';
    cx.fillStyle = gRgba(c, a * .25); cx.beginPath(); cx.arc(e.x, e.y, e.r * 3.2, 0, 6.29); cx.fill();
    cx.fillStyle = gRgba('#fff4d8', a); cx.beginPath(); cx.arc(e.x, e.y, e.r * .7, 0, 6.29); cx.fill();
  }
  // an occasional shooting star across the top of the sky
  if (Math.random() < dt * .18) stars.push({x: Math.random() * W * .8, y: Math.random() * H * .3, vx: 420 + Math.random() * 300, vy: 120 + Math.random() * 80, t: 0});
  for (let i = stars.length - 1; i >= 0; i--) {
    const p = stars[i]; p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
    if (p.t > .9) { stars.splice(i, 1); continue }
    const a = Math.sin(p.t / .9 * Math.PI), g = cx.createLinearGradient(p.x, p.y, p.x - p.vx * .18, p.y - p.vy * .18);
    g.addColorStop(0, `rgba(255,250,230,${a})`); g.addColorStop(1, 'rgba(255,250,230,0)');
    cx.strokeStyle = g; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(p.x, p.y); cx.lineTo(p.x - p.vx * .18, p.y - p.vy * .18); cx.stroke();
  }
  cx.globalCompositeOperation = 'source-over';
  kick();
}
function kick() {
  if (raf || lobby.hidden || RM.matches || !cx) { if (RM.matches && cx) cx.clearRect(0, 0, cv.width, cv.height); return }
  raf = requestAnimationFrame(frame);
}
new MutationObserver(() => { last = 0; kick() }).observe(lobby, {attributes: true, attributeFilter: ['hidden']});
document.addEventListener('visibilitychange', () => { last = 0; kick() });
if (RM.addEventListener) RM.addEventListener('change', kick);
addEventListener('resize', () => { if (!lobby.hidden) resize() });
resize(); kick();
}
