// The 👤 account window: sign in, create an account, reset a password, sign out, delete the account.
// Opened only from the header button: the site never asks learners to make an account.
import { t } from '../i18n.js';
import { esc } from '../util.js';
import { modal, toast } from './ui.js';
import * as account from '../account.js';

const errText = e => {
  const c = e?.code || 'UNKNOWN';
  const key = {
    EMAIL_EXISTS: 'exists', INVALID_LOGIN_CREDENTIALS: 'login', INVALID_PASSWORD: 'login', EMAIL_NOT_FOUND: 'login',
    INVALID_EMAIL: 'email', MISSING_EMAIL: 'email', WEAK_PASSWORD: 'weak', MISSING_PASSWORD: 'weak',
    TOO_MANY_ATTEMPTS_TRY_LATER: 'tooMany', USER_DISABLED: 'disabled', NETWORK: 'network', NAME: 'name',
    OPERATION_NOT_ALLOWED: 'off', CONFIGURATION_NOT_FOUND: 'off',
  }[c] || 'generic';
  return t('account.err.' + key);
};

function syncLine() {
  const s = account.syncState().state;
  return s === 'idle' ? '' : t('account.sync.' + s);
}

export function openAccount() {
  let view = account.user() ? 'me' : 'in'; // in | up | forgot | me | delete
  const m = modal(`<div class="acct" data-body></div>`);
  const body = m.el.querySelector('[data-body]');
  const off = account.onAccount(() => {
    if (!m.el.isConnected) return off();
    const line = body.querySelector('[data-sync]');
    if (line) line.textContent = syncLine();
  });

  const field = (name, type, label, auto, extra = '') =>
    `<label class="acct-field"><span>${esc(label)}</span><input name="${name}" type="${type}" autocomplete="${auto}" required ${extra} dir="ltr"></label>`;

  function draw() {
    const u = account.user();
    if (u && !['me', 'delete'].includes(view)) view = 'me';
    if (!u && ['me', 'delete'].includes(view)) view = 'in';
    let h = `<h2 id="acct-title">👤 ${esc(t('account.title'))}</h2>`;
    if (view === 'me') {
      h += `<p class="acct-who">${esc(t('account.signedInAs'))} <b>${esc(u.name || u.email)}</b><br><span class="muted small" dir="ltr">${esc(u.email)}</span></p>
        <p class="acct-sync small" data-sync aria-live="polite">${esc(syncLine())}</p>
        <p class="muted small">${esc(t('account.signOutNote'))}</p>
        <div class="row acct-actions"><button class="btn secondary small" data-del>🗑️ ${esc(t('account.delete'))}</button><span class="spacer"></span>
          <button class="btn secondary small" data-out>${esc(t('account.signOut'))}</button><button class="btn small" data-close>${esc(t('settings.close'))}</button></div>`;
    } else if (view === 'delete') {
      h += `<p>${esc(t('account.deleteBody'))}</p>
        <form class="acct-form" data-form novalidate>${field('password', 'password', t('account.password'), 'current-password')}
        <p class="acct-err" role="alert" data-err></p>
        <div class="row"><button type="button" class="btn secondary small" data-back>${esc(t('account.back'))}</button><span class="spacer"></span>
        <button type="submit" class="btn small">${esc(t('account.deleteConfirm'))}</button></div></form>`;
    } else if (view === 'forgot') {
      h += `<p class="muted small">${esc(t('account.forgotBody'))}</p>
        <form class="acct-form" data-form novalidate>${field('email', 'email', t('account.email'), 'email')}
        <p class="acct-err" role="alert" data-err></p>
        <div class="row"><button type="button" class="btn secondary small" data-back>${esc(t('account.back'))}</button><span class="spacer"></span>
        <button type="submit" class="btn small">${esc(t('account.sendReset'))}</button></div></form>`;
    } else {
      const up = view === 'up';
      h += `<p class="muted small">${esc(t('account.why'))}</p>
        <div class="seg acct-seg" role="group"><button type="button" data-view="in" class="${up ? '' : 'on'}" aria-pressed="${!up}">${esc(t('account.signIn'))}</button>
          <button type="button" data-view="up" class="${up ? 'on' : ''}" aria-pressed="${up}">${esc(t('account.create'))}</button></div>
        <form class="acct-form" data-form novalidate>
          ${up ? field('name', 'text', t('account.username'), 'nickname', 'maxlength="24"') : ''}
          ${field('email', 'email', t('account.email'), up ? 'email' : 'username')}
          ${field('password', 'password', t('account.password'), up ? 'new-password' : 'current-password', up ? 'minlength="8"' : '')}
          ${up ? `<p class="muted small">${esc(t('account.passwordHint'))}</p>` : ''}
          <p class="acct-err" role="alert" data-err></p>
          <div class="row">${up ? '' : `<button type="button" class="linkbtn small" data-forgot>${esc(t('account.forgot'))}</button>`}<span class="spacer"></span>
            <button type="submit" class="btn small">${esc(up ? t('account.createBtn') : t('account.signIn'))}</button></div>
        </form>
        <p class="muted small acct-privacy">${esc(t('account.privacy'))}</p>`;
    }
    body.innerHTML = h;
    wire();
    (body.querySelector('input') || body.querySelector('button'))?.focus();
  }

  function wire() {
    body.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { view = b.dataset.view; draw(); });
    body.querySelector('[data-forgot]')?.addEventListener('click', () => { view = 'forgot'; draw(); });
    body.querySelector('[data-back]')?.addEventListener('click', () => { view = account.user() ? 'me' : 'in'; draw(); });
    body.querySelector('[data-close]')?.addEventListener('click', () => m.close());
    body.querySelector('[data-del]')?.addEventListener('click', () => { view = 'delete'; draw(); });
    body.querySelector('[data-out]')?.addEventListener('click', async e => {
      const b = e.currentTarget; b.disabled = true;
      let ok = await account.signOut();
      if (!ok && confirm(t('account.signOutUnsaved'))) ok = await account.signOut({ force: true });
      b.disabled = false;
      if (ok) { toast(t('account.signedOut')); m.close(); }
    });
    const form = body.querySelector('[data-form]');
    if (!form) return;
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(form));
      const err = form.querySelector('[data-err]');
      const btn = form.querySelector('[type=submit]');
      err.textContent = ''; btn.disabled = true; form.setAttribute('aria-busy', 'true');
      try {
        if (view === 'in') { await account.signIn(f.email, f.password); toast(t('account.welcome', { name: account.user()?.name || '' })); view = 'me'; draw(); }
        else if (view === 'up') { await account.signUp(f.name, f.email, f.password); toast(t('account.created')); view = 'me'; draw(); }
        else if (view === 'forgot') { await account.resetPassword(f.email); err.textContent = ''; form.innerHTML = `<p class="acct-ok" role="status">✉️ ${esc(t('account.resetSent'))}</p>`; }
        else if (view === 'delete') { await account.deleteAccount(f.password); toast(t('account.deleted')); m.close(); }
      } catch (x) {
        err.textContent = errText(x);
        if (x?.code !== 'NETWORK') console.warn('account:', x?.code || x);
      } finally {
        if (btn.isConnected) { btn.disabled = false; form.removeAttribute('aria-busy'); }
      }
    });
  }

  draw();
  m.el.setAttribute('aria-labelledby', 'acct-title');
}
