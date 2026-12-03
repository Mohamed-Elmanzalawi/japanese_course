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

// ---------- readings above kanji (furigana) ----------
// The course doesn't teach kanji, so every kanji word it knows (lesson vocab + glossary) shows its
// kana reading on top. Filled by components/readings.js at start-up.
const KANJI = /[\u3400-\u9FFF々]/;
let READ = null, MAXW = 1;
export function setReadings(map) { READ = map; MAXW = Math.max(1, ...[...map.keys()].map(k => k.length)); }
function rubyWord(w, kana) {
  // keep kana that the word and its reading share (行く/いく, お茶/おちゃ) outside the ruby
  let a = 0, b = 0;
  while (a < w.length - 1 && w[a] === kana[a]) a++;
  while (b < w.length - a - 1 && w[w.length - 1 - b] === kana[kana.length - 1 - b]) b++;
  return esc(w.slice(0, a)) + `<ruby>${esc(w.slice(a, w.length - b))}<rt>${esc(kana.slice(a, kana.length - b))}</rt></ruby>` + esc(w.slice(w.length - b));
}
/** Escaped HTML of Japanese text, with readings over the kanji words the course knows. */
export function ruby(s) {
  s = String(s ?? '');
  if (!READ || !KANJI.test(s)) return esc(s);
  let out = '', i = 0;
  outer: while (i < s.length) {
    for (let len = Math.min(MAXW, s.length - i); len > 0; len--) {
      const w = s.slice(i, i + len);
      if (READ.has(w)) { out += rubyWord(w, READ.get(w)); i += len; continue outer; }
    }
    out += esc(s[i]); i++;
  }
  return out;
}

/** Japanese text that never flips in RTL (kanji get their reading on top). */
export const jp = (s, cls = '') => `<span lang="ja" dir="ltr" class="jp ${cls}">${ruby(s)}</span>`;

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
