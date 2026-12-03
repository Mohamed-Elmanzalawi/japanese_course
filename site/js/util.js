// Small DOM + data helpers shared by every view.
import { lang } from './i18n.js';

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Build an element from an HTML string (first element). */
export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

/** Pick the current-language text from {en, ar}; plain strings pass through. */
export function L(v) {
  if (v == null) return '';
  if (typeof v === 'string') return v;
  return v[lang()] ?? v.en ?? '';
}

/** Japanese text that never flips in RTL. */
export const jp = (s, cls = '') => `<span lang="ja" dir="ltr" class="jp ${cls}">${esc(s)}</span>`;

/** Render an option label: Japanese string or bilingual object. */
export function optLabel(o) {
  return typeof o === 'string' ? jp(o) : esc(L(o));
}

export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const sample = (arr, n) => shuffle(arr).slice(0, n);
export const pick = arr => arr[Math.floor(Math.random() * arr.length)];

/** Make a multiple-choice question from a pool: correct item + n-1 distractors. */
export function choices(correct, pool, n = 4, key = x => x) {
  const others = shuffle(pool.filter(x => key(x) !== key(correct)));
  const seen = new Set([key(correct)]);
  const opts = [correct];
  for (const o of others) {
    if (opts.length >= n) break;
    if (seen.has(key(o))) continue;
    seen.add(key(o)); opts.push(o);
  }
  const shuffled = shuffle(opts);
  return { options: shuffled, answer: shuffled.indexOf(correct) };
}

const cache = new Map();
export async function getJSON(path) {
  if (!cache.has(path)) {
    cache.set(path, fetch(path, { cache: 'no-cache' }).then(r => {
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      return r.json();
    }).catch(e => { cache.delete(path); throw e; }));
  }
  return cache.get(path);
}

export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** 'smooth', or 'auto' when the device asks for less motion. */
export const smooth = () => (reducedMotion() ? 'auto' : 'smooth');
