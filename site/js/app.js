// Entry point: wires the header, router, language switch and updater.
import { initI18n, setLang, onLang, t, lang } from './i18n.js';
import { route, fallback, start, render, notFoundView } from './router.js';
import * as store from './store.js';
import { initUpdater } from './updater.js';
import { modal, toast } from './components/ui.js';
import { showBookReminder } from './components/book-reminder.js';
import { initGloss } from './components/gloss.js';
import { loadReadings } from './components/readings.js';
import { speak } from './tts.js';
import { initAccount, onAccount, user } from './account.js';
import { esc } from './util.js';
import { renderHome, renderLessons } from './views/home.js';

// Other pages load their code the first time they're opened.
const lazy = (load, name) => async (app, r) => (await load())[name](app, r);

function updateHeader() {
  document.querySelector('#xp b').textContent = store.get().xp;
  document.querySelector('#streak b').textContent = store.streak();
  document.body.classList.toggle('no-romaji', !store.setting('romaji'));
}

function openSettings() {
  const sw = (k, label) => `<label>${esc(label)}<input type="checkbox" class="switch" data-s="${k}" ${store.setting(k) ? 'checked' : ''}></label>`;
  const m = modal(`<h2>⚙️ ${esc(t('settings.title'))}</h2><div class="settings">
    ${sw('romaji', t('settings.romaji'))}${sw('translation', t('settings.translation'))}${sw('slowVoice', t('settings.slow'))}
    <label>${esc(t('settings.test'))}<button class="btn small secondary" data-test>🔊 こんにちは</button></label></div>
    <div class="row" style="margin-top:1.2rem"><button class="btn secondary small" data-reset>🗑️ ${esc(t('settings.reset'))}</button><span class="spacer"></span>
    <button class="btn small" data-close>${esc(t('settings.close'))}</button></div>`);
  m.el.querySelectorAll('[data-s]').forEach(i => i.onchange = () => {
    store.setting(i.dataset.s, i.checked);
    if (i.dataset.s === 'translation') document.body.classList.toggle('hide-tr', !i.checked);
  });
  m.el.querySelector('[data-test]').onclick = () => speak('こんにちは。にほんごを べんきょうしましょう。');
  m.el.querySelector('[data-reset]').onclick = () => {
    if (confirm(t('settings.resetConfirm'))) { store.resetAll(); try { localStorage.removeItem('jc.kanaRowsh'); localStorage.removeItem('jc.kanaRowsk'); } catch {} m.close(); render(); }
  };
}

// Switching language re-draws the page, which would restart a running exercise: ask first.
function confirmLeave() {
  return new Promise(resolve => {
    let ok = false;
    const m = modal(`<h2 id="dlg-title">🌐 ${esc(t('lang.switchTitle'))}</h2><p>${esc(t('lang.switchBody'))}</p>
      <div class="row" style="margin-top:1rem"><span class="spacer"></span><button class="btn secondary small" data-close>${esc(t('lang.stay'))}</button>
      <button class="btn small" data-go>${esc(t('lang.switch'))}</button></div>`, { onClose: () => resolve(ok) });
    m.el.querySelector('[data-go]').onclick = () => { ok = true; m.close(); };
  });
}

async function switchLang(code) {
  if (code === lang()) return;
  if (document.body.dataset.busy && !(await confirmLeave())) return;
  if (!(await setLang(code))) toast(t('error.offline'));
}

// Shown if even the interface text can't load (usually: offline on a first visit).
function startupError() {
  document.getElementById('app').innerHTML = `<div class="empty-state"><span class="big">📡</span>
    <h2>Couldn't load the site. Check your connection.</h2><h2 lang="ar" dir="rtl">مش قادرين نحمّل الموقع. اتأكد من النت.</h2>
    <p><button class="btn" data-retry>↻ Try again · جرّب تاني</button></p></div>`;
  document.querySelector('[data-retry]').onclick = () => location.reload();
}

async function main() {
  try { await initI18n(); } catch (e) { console.error(e); startupError(); return; }
  route('home', renderHome);
  route('lessons', renderLessons);
  route('lesson', lazy(() => import('./views/lesson.js'), 'renderLesson'));
  route('kana', lazy(() => import('./views/kana.js'), 'renderKana'));
  route('review', lazy(() => import('./views/review.js'), 'renderReview'));
  route('about', lazy(() => import('./views/about.js'), 'renderAbout'));
  route('basics', lazy(() => import('./views/basics.js'), 'renderBasics'));
  fallback(notFoundView);
  addEventListener('jc:storage-failed', () => toast(t('error.storage'), { ms: 9000 }));

  document.querySelectorAll('.langswitch button').forEach(b => b.addEventListener('click', () => switchLang(b.dataset.lang)));
  document.getElementById('settingsBtn').addEventListener('click', openSettings);
  const acctBtn = document.getElementById('accountBtn');
  acctBtn.addEventListener('click', async () => (await import('./components/account-ui.js')).openAccount());
  const showAccount = () => {
    const u = user();
    acctBtn.classList.toggle('signed-in', !!u);
    acctBtn.setAttribute('aria-label', u ? t('account.buttonIn', { name: u.name || u.email }) : t('a11y.account'));
    acctBtn.title = acctBtn.getAttribute('aria-label');
  };
  onAccount(showAccount); onLang(showAccount); showAccount();
  // progress arrived from another device (or was cleared on sign-out): redraw, unless mid-exercise
  addEventListener('jc:progress-replaced', () => { if (!document.body.dataset.busy) render({ keepModals: true }); });
  addEventListener('jc:signed-out', () => toast(t('account.expired'), { ms: 8000 }));
  initAccount();
  onLang(() => render());
  store.onChange(updateHeader);
  updateHeader();
  initGloss();
  // kanji readings: wait briefly so the first page already has them (the files are needed anyway)
  await Promise.race([loadReadings().catch(() => {}), new Promise(r => setTimeout(r, 2500))]);
  start();
  showBookReminder();
  initUpdater();
}
main();
