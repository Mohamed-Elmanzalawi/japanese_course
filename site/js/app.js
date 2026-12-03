// Entry point: wires the header, router, language switch and updater.
import { initI18n, setLang, onLang, t } from './i18n.js';
import { route, fallback, start, render } from './router.js';
import * as store from './store.js';
import { initUpdater } from './updater.js';
import { modal } from './components/ui.js';
import { showBookReminder } from './components/book-reminder.js';
import { speak } from './tts.js';
import { esc } from './util.js';
import { renderHome, renderLessons } from './views/home.js';
import { renderLesson } from './views/lesson.js';
import { renderKana } from './views/kana.js';
import { renderReview } from './views/review.js';
import { renderAbout } from './views/about.js';
import { renderBasics } from './views/basics.js';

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
    if (confirm(t('settings.resetConfirm'))) { store.resetAll(); localStorage.removeItem('jc.kanaRowsh'); localStorage.removeItem('jc.kanaRowsk'); m.close(); render(); }
  };
}

async function main() {
  await initI18n();
  route('home', renderHome);
  route('lessons', renderLessons);
  route('lesson', renderLesson);
  route('kana', renderKana);
  route('review', renderReview);
  route('about', renderAbout);
  route('basics', renderBasics);
  fallback(renderHome);

  document.querySelectorAll('.langswitch button').forEach(b => b.addEventListener('click', () => setLang(b.dataset.lang)));
  document.getElementById('settingsBtn').addEventListener('click', openSettings);
  onLang(() => render());
  store.onChange(updateHeader);
  updateHeader();
  start();
  showBookReminder();
  initUpdater();
}
main();
