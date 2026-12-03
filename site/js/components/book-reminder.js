// First-visit "please own the book" modal + per-lesson badge.
import { t } from '../i18n.js';
import { get, setHasBook } from '../store.js';
import { modal } from './ui.js';
import { BOOK_SVG } from './scenes.js';
import { esc } from '../util.js';

export const GENKI_URL = 'https://genki3.japantimes.co.jp/en/';

export function showBookReminder(force = false) {
  if (get().hasBook && !force) return;
  const m = modal(`${BOOK_SVG}
    <h2>📖 ${esc(t('book.title'))}</h2>
    <p>${t('book.body')}</p>
    <p>${esc(t('book.body2'))}</p>
    <div class="row" style="justify-content:center;margin-top:1rem">
      <button class="btn" data-have>✓ ${esc(t('book.have'))}</button>
      <a class="btn secondary" href="${GENKI_URL}" target="_blank" rel="noopener">${esc(t('book.buy'))} ↗</a>
    </div>`, { dismissable: false });
  m.el.querySelector('[data-have]').onclick = () => { setHasBook(); m.close(); };
}

export const bookBadge = ref =>
  `<a class="badge book" href="${GENKI_URL}" target="_blank" rel="noopener" title="${esc(t('book.badge'))}">📖 ${esc(ref)}</a>`;
