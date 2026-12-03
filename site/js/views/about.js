import { t } from '../i18n.js';
import { esc } from '../util.js';
import { GENKI_URL, showBookReminder } from '../components/book-reminder.js';
import { BOOK_SVG } from '../components/scenes.js';
import { voiceCredits } from '../tts.js';

export async function renderAbout(app) {
  const credits = await voiceCredits();
  const credit = credits.join('، ');
  app.innerHTML = `<div class="card" style="max-width:760px;margin:0 auto">
    ${BOOK_SVG}
    <h1 class="center">${esc(t('about.title'))}</h1>
    <p>${esc(t('about.p1'))}</p>
    <p>${esc(t('about.p2'))}</p>
    <p><b>${esc(t('about.p3'))}</b></p>
    <div class="row" style="justify-content:center;margin:1.2rem 0">
      <a class="btn" href="${GENKI_URL}" target="_blank" rel="noopener">📖 ${esc(t('book.buy'))} ↗</a>
      <button class="btn secondary" data-show>${esc(t('book.title'))}</button>
    </div>
    <h3>${esc(t('about.credits'))}</h3>
    <ul><li>${esc(t('about.kvg'))} <a href="https://kanjivg.tagaini.net" target="_blank" rel="noopener">kanjivg.tagaini.net</a></li>
      ${credit ? `<li data-nogloss>${esc(t('about.voice', { credit }))} <a href="https://voicevox.hiroshiba.jp" target="_blank" rel="noopener">voicevox.hiroshiba.jp</a></li>` : ''}
      <li>${esc(t('about.fonts'))}</li><li>${esc(t('about.privacy'))}</li></ul>
  </div>`;
  app.querySelector('[data-show]').onclick = () => showBookReminder(true);
}
