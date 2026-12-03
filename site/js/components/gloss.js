// Tap-a-word: Japanese inside English/Arabic text (explanations, tips, rules…) becomes a small
// button. Tapping it shows the reading, romaji and meaning in the current language, and says it.
// The lookup mirrors scripts/glossary_lib.py, which checks that every such word has a meaning.
import { getJSON, esc, L } from '../util.js';
import { t } from '../i18n.js';
import { speak, stopSpeech } from '../tts.js';
import { toRomaji } from '../kana-convert.js';

// Kana/kanji runs; ・ is left out so これ・それ・あれ becomes three words.
const JP_RUN = /[ぁ-ゟ゠-ヺー-ヿ㐀-鿿々〆〜～]+/g;
const TILDE = /^[〜～]+|[〜～]+$/g;
const KANJI = /[㐀-鿿々]/;
const PARTICLE_SAY = { wa: 'わ', e: 'え', o: 'お' };
const MAX_PIECE = 12;
// Places that already show Japanese on purpose, or where a tap would give an answer away.
const SKIP = '[lang="ja"], .jw-group, [aria-hidden="true"], .qwrap, .qcard, a, button, input, textarea, select, option, label, svg, ruby, script, style, [contenteditable], [data-nogloss]';

let dict = null;
function loadDict() {
  dict ??= (async () => {
    const [gloss, parts, index, kana] = await Promise.all(['content/glossary.json', 'content/basics/particles.json',
      'content/lessons/index.json', 'content/kana.json'].map(getJSON));
    const lessons = await Promise.all(index.lessons.map(l => getJSON(`content/lessons/${l.id}.json`)));
    const words = new Map(), pieces = new Map(), letters = new Map();
    const put = (key, e) => {
      key = key.replace(TILDE, '');
      if (!key) return;
      if (!words.has(key)) words.set(key, e);
      if (!pieces.has(key)) pieces.set(key, e);
    };
    for (const [k, e] of Object.entries(gloss)) {
      if (k.startsWith('_')) continue;
      const entry = { w: k, ...e };
      words.set(k, entry);
      if (!e.alone) pieces.set(k, entry);
    }
    for (const p of parts.particles) {
      put(p.p, { w: p.p, kana: p.p, romaji: p.read, en: p.name.en, ar: p.name.ar, say: PARTICLE_SAY[p.read] || p.p, particle: true });
    }
    for (const d of lessons) {
      for (const v of d.vocab || []) {
        const base = { kana: v.kana, romaji: v.romaji, en: v.en, ar: v.ar };
        put(v.jp, { w: v.jp, ...base });
        put(v.kana, { w: v.kana, ...base });
        if (v.masu) put(v.masu, { w: v.masu, kana: v.masu, en: v.en, ar: v.ar });
      }
    }
    for (const group of ['basic', 'dakuten', 'yoon']) {
      for (const row of kana[group]) {
        row.h.forEach((h, i) => {
          letters.set(h, { w: h, romaji: row.r[i], letter: 'h' });
          letters.set(row.k[i], { w: row.k[i], romaji: row.r[i], letter: 'k' });
        });
      }
    }
    return { words, pieces, letters };
  })().catch(e => { dict = null; throw e; });
  return dict;
}

/** Fewest known pieces covering s (ties: longer first piece), or null. */
function segment(s, pieces) {
  const n = s.length;
  const best = Array(n + 1).fill(null);
  best[n] = [];
  for (let i = n - 1; i >= 0; i--) {
    for (let j = Math.min(n, i + MAX_PIECE); j > i; j--) {
      const w = s.slice(i, j);
      if (pieces.has(w) && best[j] && (!best[i] || best[j].length + 1 < best[i].length)) best[i] = [w, ...best[j]];
    }
  }
  return best[0];
}

function resolve(s, { words, pieces, letters }, preferLetters = false) {
  if (preferLetters && letters.has(s)) return [letters.get(s)];
  if (words.has(s)) return [words.get(s)];
  const core = s.replace(TILDE, '');
  if (words.has(core)) return [words.get(core)];
  if (letters.has(core)) return [letters.get(core)];
  const split = segment(core, pieces);
  return split ? split.map(p => pieces.get(p)) : null;
}

const romajiOf = e => e.romaji || toRomaji(e.kana || e.w);
function sayText(s, entries) {
  if (entries.length > 1) return s.replace(TILDE, '');
  const e = entries[0];
  if (e.say === false) return '';
  return typeof e.say === 'string' ? e.say : (e.kana || e.w);
}
function meaning(e) {
  if (e.letter) return t(e.letter === 'h' ? 'gloss.letterH' : 'gloss.letterK');
  return L(e) + (e.particle ? ` (${t('gloss.particle')})` : '');
}

// ---- the bubble ----
let pop = null, opener = null, openY = 0, byHover = false, hoverT = 0;

export function closeGloss({ focus = false } = {}) {
  if (!pop) return;
  pop.remove(); pop = null;
  opener?.setAttribute('aria-expanded', 'false');
  if (focus) opener?.focus();
  opener = null; byHover = false;
}

function place(btn) {
  const r = btn.getBoundingClientRect();
  const w = pop.offsetWidth, h = pop.offsetHeight, gap = 8;
  const left = Math.max(gap, Math.min(innerWidth - w - gap, r.left + r.width / 2 - w / 2));
  const below = r.bottom + gap + h <= innerHeight || r.top - gap - h < 0;
  pop.style.left = `${scrollX + left}px`;
  pop.style.top = `${scrollY + (below ? r.bottom + gap : r.top - gap - h)}px`;
}

// play: say the word straight away (a tap or click). hover: a mouse preview, closed again when the mouse leaves.
async function open(btn, { play = true, hover = false } = {}) {
  const s = btn.textContent;
  closeGloss();
  opener = btn; openY = scrollY; byHover = hover;
  btn.setAttribute('aria-expanded', 'true');
  pop = document.createElement('div');
  pop.className = 'gloss-pop';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', t('gloss.title'));
  pop.innerHTML = `<div class="gp-head"><span lang="ja" dir="ltr" class="gp-w">${esc(s)}</span></div><p class="muted small">…</p>`;
  document.body.append(pop);
  place(btn);
  const mine = pop;
  let entries;
  try { entries = resolve(s, await loadDict(), !!btn.closest('[data-gloss-letters]')); } catch { entries = null; }
  if (pop !== mine) return; // closed or replaced while loading
  if (!entries) {
    pop.querySelector('p').textContent = t(dict ? 'gloss.unknown' : 'gloss.missing');
    return;
  }
  const kana = entries.map(e => e.kana || e.w).join('');
  const say = sayText(s, entries);
  const parts = entries.length > 1
    ? `<ul class="gp-parts">${entries.map(e => `<li><span lang="ja" dir="ltr">${esc(e.w.replace(TILDE, ''))}</span>
        <span class="gp-r" dir="ltr">${esc(romajiOf(e))}</span> <span>${esc(meaning(e))}</span></li>`).join('')}</ul>`
    : `<p class="gp-mean">${esc(meaning(entries[0]))}</p>`;
  pop.innerHTML = `<div class="gp-head"><span lang="ja" dir="ltr" class="gp-w">${esc(s)}</span>
      ${say ? `<button type="button" class="gp-say" aria-label="${esc(t('tts.play'))}">🔊</button>` : ''}
      <button type="button" class="gp-x" aria-label="${esc(t('gloss.close'))}">✕</button></div>
    ${KANJI.test(s) && kana !== s ? `<div class="gp-kana" lang="ja" dir="ltr">${esc(kana.replace(TILDE, ''))}</div>` : ''}
    <div class="gp-romaji" dir="ltr">${esc(entries.map(romajiOf).join(' '))}</div>${parts}`;
  place(btn);
  pop.querySelector('.gp-x').onclick = () => closeGloss({ focus: true });
  const sayBtn = pop.querySelector('.gp-say');
  if (sayBtn) {
    sayBtn.onclick = () => { byHover = false; speak(say, { btn: sayBtn }); };
    if (play) speak(say, { btn: sayBtn });
  }
}

// ---- wrapping Japanese text in #app ----
// Words next to each other (これ・それ・あれ, パンを たべます) are kept in one left-to-right group,
// so an Arabic (right-to-left) sentence doesn't reverse their order.
const SEP = /^[\s・、。]+$/;
function wordButton(text) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'jw';
  b.lang = 'ja';
  b.dir = 'ltr';
  b.setAttribute('aria-haspopup', 'dialog');
  b.setAttribute('aria-expanded', 'false');
  b.textContent = text;
  return b;
}
function wrapText(node) {
  const text = node.nodeValue;
  const runs = [...text.matchAll(JP_RUN)].filter(m => m[0].replace(/[〜～]/g, ''));
  if (!runs.length) return;
  const groups = [];
  for (const m of runs) {
    const g = groups.at(-1);
    if (g && SEP.test(text.slice(g.end, m.index))) { g.runs.push(m); g.end = m.index + m[0].length; }
    else groups.push({ start: m.index, end: m.index + m[0].length, runs: [m] });
  }
  const frag = document.createDocumentFragment();
  let last = 0;
  for (const g of groups) {
    frag.append(text.slice(last, g.start));
    let host = frag;
    if (g.runs.length > 1) {
      host = document.createElement('span');
      host.className = 'jw-group';
      host.dir = 'ltr';
      frag.append(host);
    }
    let at = g.start;
    for (const m of g.runs) {
      host.append(text.slice(at, m.index), wordButton(m[0]));
      at = m.index + m[0].length;
    }
    last = g.end;
  }
  frag.append(text.slice(last));
  node.replaceWith(frag);
}

function scan(root) {
  if (root.nodeType === Node.TEXT_NODE) {
    if (root.parentElement && !root.parentElement.closest(SKIP)) wrapText(root);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE || root.closest(SKIP)) return;
  const found = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: n => (n.parentElement.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    JP_RUN.lastIndex = 0;
    if (JP_RUN.test(n.nodeValue)) found.push(n);
  }
  found.forEach(wrapText);
}

export function initGloss(app = document.getElementById('app')) {
  scan(app);
  new MutationObserver(list => {
    for (const m of list) for (const n of m.addedNodes) if (n.isConnected) scan(n);
  }).observe(app, { childList: true, subtree: true });

  document.addEventListener('click', e => {
    const b = e.target.closest?.('.jw');
    if (!b) return;
    clearTimeout(hoverT);
    if (opener === b && byHover) { byHover = false; pop?.querySelector('.gp-say')?.click(); return; } // click pins the preview and says it
    if (opener === b) { closeGloss(); return; }
    stopSpeech();
    open(b);
  });
  // With a mouse, resting on a word shows it (no sound until you click the word or 🔊).
  document.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse') return;
    const b = e.target.closest?.('.jw');
    if (b && b === opener) { clearTimeout(hoverT); return; }
    if (pop?.contains(e.target)) { clearTimeout(hoverT); return; }
    if (b && (!pop || byHover)) { clearTimeout(hoverT); hoverT = setTimeout(() => open(b, { play: false, hover: true }), 350); }
  });
  document.addEventListener('pointerout', e => {
    if (e.pointerType !== 'mouse') return;
    const from = e.target.closest?.('.jw') || (pop?.contains(e.target) ? pop : null);
    if (!from) return;
    const to = e.relatedTarget;
    if (to && (pop?.contains(to) || to.closest?.('.jw') === opener)) return;
    clearTimeout(hoverT);
    if (byHover) hoverT = setTimeout(() => { if (byHover) closeGloss(); }, 300);
  });
  document.addEventListener('pointerdown', e => {
    if (pop && !pop.contains(e.target) && !e.target.closest?.('.jw')) closeGloss();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && pop) closeGloss({ focus: true }); });
  addEventListener('hashchange', () => closeGloss());
  addEventListener('resize', () => { if (pop) (opener?.isConnected ? place(opener) : closeGloss()); }); // phones resize when the address bar hides
  addEventListener('scroll', () => { if (pop && Math.abs(scrollY - openY) > 120) closeGloss(); }, { passive: true });
  // Load the word list once the page is quiet, so the first tap can speak straight away (iOS needs that).
  (window.requestIdleCallback || (f => setTimeout(f, 2000)))(() => loadDict().catch(() => {}));
}
