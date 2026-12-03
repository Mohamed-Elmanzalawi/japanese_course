import { stopSpeech } from './tts.js';
import { closeAllModals } from './components/ui.js';
import { t } from './i18n.js';
import { esc } from './util.js';

// Minimal hash router: #/lesson/l01/vocab → { name: 'lesson', parts: ['l01','vocab'] }
const routes = new Map();
let cleanup = null;
let notFound = null;

export const route = (name, fn) => routes.set(name, fn);
export const fallback = fn => { notFound = fn; };

export function parse() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [path, qs] = raw.split('?');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  return { name: parts[0] || 'home', parts: parts.slice(1), query: new URLSearchParams(qs || '') };
}

/** "Page not found" with a way home. */
export function notFoundView(app) {
  app.innerHTML = `<div class="empty-state"><span class="big">🤔</span><h2>${esc(t('error.notFound'))}</h2>
    <p><a class="btn" href="#/">${esc(t('error.home'))}</a></p></div>`;
}
/** Couldn't load (usually offline): explain and offer a retry. */
export function loadErrorView(app, e) {
  if (e) console.error(e);
  app.innerHTML = `<div class="empty-state"><span class="big">📡</span><h2>${esc(t(navigator.onLine === false ? 'error.offline' : 'error.load'))}</h2>
    <p class="muted small">${esc(t('error.hint'))}</p>
    <p><button class="btn" data-retry>↻ ${esc(t('error.retry'))}</button> <a class="btn secondary" href="#/">${esc(t('error.home'))}</a></p></div>`;
  app.querySelector('[data-retry]').onclick = () => render();
}

let renderId = 0;
/** Draw the current page. keepModals: redraw in place (e.g. new progress arrived) without closing an open pop-up. */
export async function render({ keepModals = false } = {}) {
  const id = ++renderId;
  let r;
  try { r = parse(); } catch { r = { name: '?', parts: [], query: new URLSearchParams() }; } // malformed %-escape
  const app = document.getElementById('app');
  if (typeof cleanup === 'function') { try { cleanup(); } catch {} }
  cleanup = null;
  document.body.dataset.busy = '';
  stopSpeech();
  if (!keepModals) closeAllModals(); // pop-ups belong to the page being left
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === r.name));
  const view = routes.get(r.name) || notFound;
  app.classList.remove('page-enter'); void app.offsetWidth; app.classList.add('page-enter');
  // Each render draws into its own box. If the learner moves on while this page is
  // still loading, the newer page replaces the box, and this late one is thrown away.
  const page = document.createElement('div');
  page.className = 'page';
  app.replaceChildren(page);
  let stop;
  try {
    stop = await view(page, r);
  } catch (e) {
    if (id === renderId) loadErrorView(page, e);
  }
  if (id !== renderId) { if (typeof stop === 'function') { try { stop(); } catch {} } return; }
  cleanup = stop;
}

// After moving to another page, put keyboard / screen-reader focus on its heading.
function focusPage() {
  const h = document.querySelector('#app h1, #app h2') || document.getElementById('app');
  if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1');
  h.focus({ preventScroll: true });
}

export function start() {
  addEventListener('hashchange', async () => { scrollTo({ top: 0 }); await render(); focusPage(); });
  render();
}
export const go = hash => { location.hash = hash; };
