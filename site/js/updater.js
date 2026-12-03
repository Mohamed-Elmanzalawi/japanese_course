// Keeps the site fresh: registers the service worker and watches version.json.
// When a new deploy lands, the page reloads by itself (or asks first if the
// learner is in the middle of a quiz/game).
import { toast } from './components/ui.js';
import { t } from './i18n.js';

const BUILD = window.APP_BUILD;
const isDev = !BUILD || BUILD.startsWith("%");
let shown = false;

async function latest() {
  try {
    const r = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return null;
    return (await r.json()).v;
  } catch { return null; }
}

async function check() {
  if (isDev) return;
  const v = await latest();
  if (!v || v === BUILD) return;
  const reg = await navigator.serviceWorker?.getRegistration();
  await reg?.update().catch(() => {});
  // Guard against a reload loop if a CDN edge still serves the old page for a moment.
  const tried = JSON.parse(sessionStorage.getItem('jc.reloadFor') || 'null');
  const recentlyTried = tried && tried.v === v && Date.now() - tried.t < 90_000;
  if (!document.body.dataset.busy && !recentlyTried) {
    sessionStorage.setItem('jc.reloadFor', JSON.stringify({ v, t: Date.now() }));
    location.reload();
    return;
  }
  if (recentlyTried && !document.body.dataset.busy) return;
  if (shown) return;
  shown = true;
  toast(t('update.ready'), { action: t('update.refresh'), onAction: () => location.reload(), ms: 0 });
}

export function initUpdater() {
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  check();
  setInterval(check, 60_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  addEventListener('focus', check);
}
