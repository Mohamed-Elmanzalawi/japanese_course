// Keeps the site fresh: registers the service worker and watches version.json.
// A new deploy is applied without interrupting the learner: on their next page
// change (the new page loads fresh), or while the tab is in the background.
// A small "Refresh" toast also offers it right away.
import { toast } from './components/ui.js';
import { t } from './i18n.js';

const BUILD = document.querySelector('meta[name="app-build"]')?.content || '';
const isDev = !BUILD || BUILD.startsWith('%');
const GUARD = 'jc.reloadFor';
const RETRY_MS = 10 * 60_000; // GitHub Pages' CDN may serve the old page for up to 10 minutes
let pending = null;
let shown = false;

async function latest() {
  try {
    const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return null;
    return (await r.json()).v;
  } catch { return null; }
}

// Reload at most once per version per 10 minutes (stops loops while the CDN catches up).
function tryReload() {
  if (!pending) return false;
  try {
    const tried = JSON.parse(sessionStorage.getItem(GUARD) || 'null');
    if (tried && tried.v === pending && Date.now() - tried.t < RETRY_MS) return false;
    sessionStorage.setItem(GUARD, JSON.stringify({ v: pending, t: Date.now() }));
  } catch { /* storage blocked: still fine to reload once */ }
  location.reload();
  return true;
}

const busy = () => !!document.body.dataset.busy;

async function check() {
  if (isDev || document.hidden) return; // no polling in background tabs
  const v = await latest();
  if (!v || v === BUILD) return;
  if (!pending) {
    pending = v;
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update().catch(() => {});
  }
  if (!shown) {
    shown = true;
    toast(t('update.ready'), { action: t('update.refresh'), onAction: () => { pending = v; tryReload(); }, ms: 0 });
  }
}

export function initUpdater() {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  check();
  setInterval(check, 60_000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (!busy()) tryReload(); } // apply while nobody is looking
    else check();
  });
  // Moving to another page: load it fresh from the new version instead.
  addEventListener('hashchange', () => { if (pending) tryReload(); });
}
