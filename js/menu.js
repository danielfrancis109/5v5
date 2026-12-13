// menu.js: the main menu's level 10 ultimate badge and phone swipe.
// The lobby itself (painted citadel art, embers, hero card, mode buttons) is plain HTML and CSS in index.html; this file adds
//  - a badge above the featured hero naming their level 10 ultimate, tinted in its colour, which opens the hero page
//  - swiping the featured hero on a phone to change hero
{
const $ = id => document.getElementById(id);

// ---------- the featured hero's ultimate ----------
// ui.js redraws #featInfo whenever the featured hero changes (arrows, swipe, the 7 second rotation),
// so the badge follows that redraw instead of wrapping ui.js's own functions
const byName = {};
for (const k in HEROES) byName[HEROES[k].name] = k;
let featKey = null;
const box = $('featUlt');
function syncFeat() {
  const h2 = $('featInfo').querySelector('h2'), k = h2 && byName[h2.textContent];
  if (!k || k === featKey) return;
  featKey = k;
  const h = HEROES[k], U = h.ult;
  if (!U) { box.hidden = true; return }
  box.style.setProperty('--uc', U.col || ROLE[h.role].c);
  box.setAttribute('aria-label', `${h.name}'s level 10 ultimate: ${U.n}. ${U.d} Open the hero page`);
  box.title = U.d;
  box.innerHTML = `<i class="ub" aria-hidden="true">10</i><span><small>Level 10 ultimate</small><b>${uiEsc(U.n)}</b></span>`;
  box.hidden = false;
}
box.onclick = () => featKey && window.openDetail(featKey);
new MutationObserver(syncFeat).observe($('featInfo'), {childList: true, subtree: true});
syncFeat();

// ---------- swipe to change hero ----------
const stage = box.closest('.feat');
let sw = null;
stage.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; sw = {x: e.clientX, y: e.clientY, t: performance.now()} });
stage.addEventListener('pointerup', e => {
  if (!sw) return; const dx = e.clientX - sw.x, dy = e.clientY - sw.y, dt = performance.now() - sw.t; sw = null;
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4 && dt < 700) $(dx < 0 ? 'featNext' : 'featPrev').click();
});
stage.addEventListener('pointercancel', () => sw = null);
}
