// UI-string translation + language/direction switching.
const KEY = 'jc.lang';
let current = localStorage.getItem(KEY) || 'en';
let dict = {};
let fallback = {};
const listeners = new Set();

export const lang = () => current;
export const isRTL = () => current === 'ar';

async function load(code) {
  const r = await fetch(`i18n/${code}.json`, { cache: 'no-cache' });
  return r.json();
}

export async function initI18n() {
  fallback = await load('en');
  dict = current === 'en' ? fallback : await load(current).catch(() => fallback);
  apply();
}

export async function setLang(code) {
  if (code === current) return;
  current = code;
  localStorage.setItem(KEY, code);
  dict = code === 'en' ? fallback : await load(code);
  apply();
  listeners.forEach(fn => fn(code));
}

export const onLang = fn => listeners.add(fn);

/** t('quiz.correct', {n: 3}) → string with {n} replaced. */
export function t(key, vars) {
  let s = key.split('.').reduce((o, k) => o?.[k], dict);
  if (s == null) s = key.split('.').reduce((o, k) => o?.[k], fallback);
  if (s == null) return key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  return s;
}

function apply() {
  const html = document.documentElement;
  html.lang = current;
  html.dir = current === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach(n => { n.textContent = t(n.dataset.i18n); });
  document.querySelectorAll('.langswitch button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lang === current)));
}
