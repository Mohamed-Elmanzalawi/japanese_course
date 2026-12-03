import { stopSpeech } from './tts.js';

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

export async function render() {
  const r = parse();
  const app = document.getElementById('app');
  if (typeof cleanup === 'function') { try { cleanup(); } catch {} }
  cleanup = null;
  document.body.dataset.busy = '';
  stopSpeech();
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === r.name));
  const view = routes.get(r.name) || notFound;
  app.classList.remove('page-enter'); void app.offsetWidth; app.classList.add('page-enter');
  try {
    cleanup = await view(app, r);
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="empty-state"><span class="big">😵</span><p>Something went wrong loading this page.</p><pre class="small muted">${String(e.message || e)}</pre></div>`;
  }
}

export function start() {
  addEventListener('hashchange', () => { render(); scrollTo({ top: 0 }); });
  render();
}
export const go = hash => { location.hash = hash; };
