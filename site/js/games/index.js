// Mini-games. Each game takes (root, opts) and returns a cleanup function.
import { t } from '../i18n.js';
import { esc, L, jp, ruby, shuffle, sample, pick, choices, reducedMotion } from '../util.js';
import * as store from '../store.js';
import { speak } from '../tts.js';
import { confetti, xpFloat } from '../components/ui.js';
import { timeKana, timeDigits, priceKana } from '../numbers.js';
import { renderItem } from '../components/quiz.js';

/** Game picker for a lesson. */
export function gameMenu(root, lesson, onPlayed) {
  const list = [
    { id: 'memory', icon: '🃏' },
    { id: 'speed', icon: '⚡' },
  ];
  if (lesson.num === 1) list.push({ id: 'clock', icon: '🕒' });
  if (lesson.num === 2) list.push({ id: 'price', icon: '💴' });
  if (lesson.vocab.some(v => v.verb)) list.push({ id: 'verbs', icon: '🥋' });
  let cleanup = null;
  const menu = () => {
    cleanup?.(); cleanup = null;
    document.body.dataset.busy = '';
    root.innerHTML = `<h2>🎮 ${esc(t('games.pick'))}</h2><div class="game-grid">${list.map((g, i) =>
      `<button class="game-tile" data-g="${g.id}" style="animation:popIn .5s ${i * 90}ms var(--bounce) both"><span class="gi" style="animation-delay:${-i * .5}s">${g.icon}</span>
        <b>${esc(t('games.' + g.id))}</b><small>${esc(t('games.' + g.id + 'Sub'))}</small></button>`).join('')}</div>`;
    root.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
      root.innerHTML = `<button class="btn secondary small" data-back style="margin-bottom:1rem">← ${esc(t('games.back'))}</button><div data-stage></div>`;
      root.querySelector('[data-back]').onclick = menu;
      const stage = root.querySelector('[data-stage]');
      const done = () => onPlayed?.();
      const vocabPairs = sample(lesson.vocab, 8).map(v => ({ a: v.jp, b: L(v), say: v.kana, id: v.id }));
      cleanup = ({
        memory: () => memoryGame(stage, { pairs: vocabPairs, onEnd: done }),
        speed: () => speedRound(stage, { vocab: lesson.vocab, onEnd: done }),
        clock: () => clockGame(stage, { onEnd: done }),
        price: () => priceGame(stage, { onEnd: done }),
        verbs: () => verbDojo(stage, { verbs: lesson.vocab.filter(v => v.verb), onEnd: done }),
      })[b.dataset.g]();
    });
  };
  menu();
  return () => cleanup?.();
}

/**
 * One running game per spot on the page. Starting a game (including "Play again")
 * stops the previous one there, and the returned cleanup always stops whichever
 * game is currently running, so nothing keeps ticking after you leave.
 */
function own(root, stop) {
  root._stopGame?.();
  root._stopGame = stop;
  return () => { const s = root._stopGame; root._stopGame = null; s?.(); };
}

const shake = (el, px, ms) => {
  if (!reducedMotion()) el.animate([{ transform: `translateX(-${px}px)` }, { transform: `translateX(${px}px)` }, { transform: 'none' }], ms);
};

function finishCard(root, { emoji, title, score, again, xp }) {
  if (!root.isConnected) return; // the learner already left this page
  document.body.dataset.busy = '';
  if (xp) { store.addXP(xp); }
  confetti(90);
  root.innerHTML = `<div class="card result"><div style="font-size:3.5rem">${emoji}</div><h2>${esc(title)}</h2>
    <div class="score">${esc(score)}</div>${xp ? `<p><b>+${xp} XP</b></p>` : ''}<button class="btn" data-again>↻ ${esc(t('games.again'))}</button></div>`;
  root.querySelector('[data-again]').onclick = again;
}

// ---------------- Memory match ----------------
export function memoryGame(root, { pairs, onEnd, jpBoth = false }) {
  document.body.dataset.busy = '1';
  const cards = shuffle(pairs.flatMap((p, i) => [{ i, txt: p.a, jp: true, say: p.say }, { i, txt: p.b, jp: jpBoth, say: p.say }]));
  let open = [], matched = 0, moves = 0, lock = false;
  const start = Date.now();
  root.innerHTML = `<div class="row" style="justify-content:space-between;margin-bottom:.8rem"><b data-moves>${esc(t('games.moves', { n: 0 }))}</b><span class="timer" data-t>0s</span></div>
    <div class="memory">${cards.map((c, k) => `<button class="mcard" data-k="${k}" aria-label="${esc(t('games.card', { n: k + 1 }))}" style="animation:popIn .4s ${k * 30}ms var(--bounce) both"><div class="in">
      <div class="f">🌸</div><div class="b ${c.jp ? 'jp' : ''}" ${c.jp ? 'lang="ja"' : ''}>${c.jp ? ruby(c.txt) : esc(c.txt)}</div></div></button>`).join('')}</div>`;
  const timer = setInterval(() => { const n = root.querySelector('[data-t]'); if (n) n.textContent = `${Math.round((Date.now() - start) / 1000)}s`; }, 1000);
  root.querySelectorAll('.mcard').forEach(b => b.onclick = () => {
    if (lock || b.classList.contains('open') || b.classList.contains('matched')) return;
    const c = cards[+b.dataset.k];
    b.classList.add('open');
    b.setAttribute('aria-label', c.txt); // hidden from screen readers until turned over
    if (c.jp) speak(c.say);
    open.push(b);
    if (open.length < 2) return;
    moves++; root.querySelector('[data-moves]').textContent = t('games.moves', { n: moves });
    const [x, y] = open.map(o => cards[+o.dataset.k]);
    if (x.i === y.i) {
      open.forEach(o => { o.classList.add('matched'); o.classList.remove('open'); });
      open = []; matched++;
      xpFloat(2, b); store.addXP(2);
      if (matched === pairs.length) {
        clearInterval(timer);
        setTimeout(() => { finishCard(root, { emoji: '🏆', title: t('games.won'), score: t('games.moves', { n: moves }), xp: 15, again: () => memoryGame(root, { pairs, onEnd, jpBoth }) }); onEnd?.(); }, 700);
      }
    } else {
      lock = true;
      setTimeout(() => {
        open.forEach(o => { o.classList.remove('open'); o.setAttribute('aria-label', t('games.card', { n: +o.dataset.k + 1 })); });
        open = []; lock = false;
      }, 900);
    }
  });
  return own(root, () => { clearInterval(timer); document.body.dataset.busy = ''; });
}

// ---------------- Timed question loop (shared by speed / clock / price / verbs) ----------------
export function timedLoop(root, { seconds = 60, makeItem, title, onEnd, again }) {
  document.body.dataset.busy = '1';
  let score = 0, left = seconds, alive = true;
  root.innerHTML = `<div class="row" style="justify-content:space-between;margin-bottom:.8rem">
      <span class="pill">⭐ ${esc(t('games.score'))}: <b data-s>0</b></span><span class="pill timer">⏱️ <b data-l>${left}</b>s</span></div>
    <div class="qprogress" style="margin-bottom:1rem"><i data-bar style="width:100%;transition:width 1s linear"></i></div><div data-q></div>`;
  const q = root.querySelector('[data-q]');
  const bar = root.querySelector('[data-bar]');
  const timer = setInterval(() => {
    left--; root.querySelector('[data-l]').textContent = left; bar.style.width = `${(left / seconds) * 100}%`;
    if (left <= 0) end();
  }, 1000);
  const end = () => {
    if (!alive) return; alive = false; clearInterval(timer);
    finishCard(root, { emoji: score >= 10 ? '🏆' : '⏰', title, score: t('games.result', { s: score }), xp: score * 2, again });
    onEnd?.();
  };
  const next = () => {
    if (!alive) return;
    const item = makeItem();
    const card = document.createElement('div');
    card.className = 'card qcard';
    q.replaceChildren(card);
    renderItem(card, item, ok => {
      if (ok) { score++; root.querySelector('[data-s]').textContent = score; }
      setTimeout(next, ok ? 450 : 1200);
    });
  };
  next();
  return own(root, () => { alive = false; clearInterval(timer); document.body.dataset.busy = ''; });
}

// ---------------- Speed round ----------------
export function speedRound(root, { vocab, onEnd }) {
  const prompt = { en: t('quiz.meaningOf'), ar: t('quiz.meaningOf') };
  return timedLoop(root, {
    title: t('games.speed'), onEnd, again: () => speedRound(root, { vocab, onEnd }),
    makeItem: () => {
      const w = pick(vocab);
      const c = choices(w, vocab, 4, x => L(x));
      return { type: 'mc', prompt, jp: w.jp, say: w.kana, sayPrompt: false, options: c.options.map(o => ({ en: o.en, ar: o.ar })), answer: c.answer };
    },
  });
}

// ---------------- Clock game (Lesson 1) ----------------
export function clockSVG(h, m, sec = null) {
  const ha = (h % 12) * 30 + m / 2, ma = m * 6;
  return `<svg class="clock" viewBox="0 0 200 200" aria-label="${timeDigits(h, m)}${sec ? ':' + String(sec).padStart(2, '0') : ''}">
    <circle cx="100" cy="100" r="92" fill="#fff" stroke="#1f2a44" stroke-width="6"/>
    ${Array.from({ length: 12 }, (_, i) => { const a = (i + 1) * 30 * Math.PI / 180; return `<text x="${100 + 72 * Math.sin(a)}" y="${106 - 72 * Math.cos(a)}" text-anchor="middle" font-weight="800" font-size="16" fill="#1f2a44">${i + 1}</text>`; }).join('')}
    <line class="hand" x1="100" y1="100" x2="100" y2="52" stroke="#1f2a44" stroke-width="8" stroke-linecap="round" style="transform:rotate(${ha}deg)"/>
    <line class="hand" x1="100" y1="100" x2="100" y2="28" stroke="#e8505b" stroke-width="5" stroke-linecap="round" style="transform:rotate(${ma}deg)"/>
    ${sec ? `<line class="hand" x1="100" y1="112" x2="100" y2="22" stroke="#13b5a5" stroke-width="2.5" stroke-linecap="round" style="transform:rotate(${sec * 6}deg)"/>` : ''}
    <circle cx="100" cy="100" r="7" fill="#e8505b"/></svg>`;
}
export function clockGame(root, { onEnd } = {}) {
  const prompt = { en: t('games.clockQ'), ar: t('games.clockQ') };
  return timedLoop(root, {
    title: t('games.clock'), onEnd, again: () => clockGame(root, { onEnd }),
    makeItem: () => {
      const h = 1 + Math.floor(Math.random() * 12), m = pick([0, 0, 30, 30, 15, 45, 10, 20, 40, 5]);
      const right = timeKana(h, m);
      const wrong = new Set();
      while (wrong.size < 3) {
        const alt = pick([[h % 12 + 1, m], [h, (m + 30) % 60], [(h + 10) % 12 + 1, m], [1 + Math.floor(Math.random() * 12), pick([0, 30, 15])]]);
        const s = timeKana(alt[0], alt[1]);
        if (s !== right) wrong.add(s);
      }
      const opts = shuffle([right, ...wrong]);
      return { type: 'mc', prompt, visual: clockSVG(h, m), options: opts, answer: opts.indexOf(right) };
    },
  });
}

// ---------------- Price game (Lesson 2) ----------------
const GOODS = ['☕', '🍙', '📕', '👟', '⌚', '☂️', '👜', '🎧', '🚲', '🧢', '🍰', '📱'];
function priceGame(root, { onEnd }) {
  const prompt = { en: t('games.priceQ'), ar: t('games.priceQ') };
  return timedLoop(root, {
    title: t('games.price'), onEnd, again: () => priceGame(root, { onEnd }),
    makeItem: () => {
      const n = pick([100, 300, 600, 800, 150, 250, 380, 1000, 1500, 3000, 3800, 6000, 8000, 8500, 12000, 25000, 30000, 600, 860, 4300]);
      const right = priceKana(n);
      const near = [n + 100, n * 2, Math.max(100, n - 100), n + 1000, n * 10, Math.round(n / 2 / 10) * 10 || 50];
      const opts = shuffle([right, ...sample([...new Set(near.filter(x => x !== n && x <= 99999).map(priceKana))].filter(s => s !== right), 3)]);
      return { type: 'mc', prompt, jp: `${pick(GOODS)} ¥${n.toLocaleString('en')}`, sayPrompt: false, options: opts, answer: opts.indexOf(right) };
    },
  });
}

// ---------------- Verb dojo (Lesson 3+) ----------------
function verbDojo(root, { verbs, onEnd }) {
  const all = verbs.map(v => ({ v, aff: v.masu, neg: v.masu.replace(/ます$/, 'ません') }));
  return timedLoop(root, {
    title: t('games.verbs'), onEnd, again: () => verbDojo(root, { verbs, onEnd }),
    makeItem: () => {
      const x = pick(all);
      const form = Math.random() < .5 ? 'aff' : 'neg';
      const right = x[form];
      const stem = x.aff.replace(/ます$/, '');
      const wrongStem = x.v.verb === 'ru' ? x.v.kana.slice(0, -1) + (x.v.kana.endsWith('る') ? 'り' : '') : x.v.kana.slice(0, -1) + 'え';
      const pool = [x.aff, x.neg, wrongStem + 'ます', wrongStem + 'ません', x.v.kana + 'ます', stem + 'ました'].filter((s, i, a) => a.indexOf(s) === i && s !== right);
      const opts = shuffle([right, ...sample(pool, 3)]);
      const q = t('games.verbQ', { form: t('games.' + form) });
      return { type: 'mc', prompt: { en: q, ar: q }, jp: x.v.jp !== x.v.kana ? `${x.v.jp}（${x.v.kana}）` : x.v.kana, say: x.v.kana, options: opts, answer: opts.indexOf(right) };
    },
  });
}

// ---------------- Kana rain (used on the kana page) ----------------
export function kanaRain(root, { pool, onEnd }) {
  // pool: [{ ch, r }]
  document.body.dataset.busy = '1';
  root.innerHTML = `<p class="muted center">${esc(t('games.howToRain'))}</p>
    <div class="rain"><div class="rain-hud"><span>⭐ <b data-s>0</b></span><span data-lv>❤️❤️❤️</span></div><div class="ground"></div></div>
    <div class="typebox" style="margin-top:1rem"><input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(t('games.romajiPh'))}"></div>`;
  const field = root.querySelector('.rain');
  const inp = root.querySelector('input');
  const drops = [];
  let score = 0, lives = 3, alive = true, last = 0, spawnEvery = 2200, speed = 40;
  const H = () => field.clientHeight;
  const spawn = () => {
    const k = pick(pool);
    const d = document.createElement('div');
    d.className = 'drop'; d.textContent = k.ch;
    d.style.left = `${5 + Math.random() * 85}%`;
    field.append(d);
    drops.push({ el: d, y: -50, k });
  };
  const loop = ts => {
    if (!alive) return;
    if (!last) last = ts;
    const dt = Math.min(0.1, (ts - last) / 1000); last = ts; // a background tab pauses frames: don't jump ahead
    spawnTimer += dt * 1000;
    if (spawnTimer > spawnEvery) { spawnTimer = 0; spawn(); }
    for (const d of [...drops]) {
      d.y += speed * dt;
      d.el.style.transform = `translateY(${d.y + 50}px)`;
      if (d.y > H() - 50) {
        drops.splice(drops.indexOf(d), 1); d.el.remove();
        store.recordKana(d.k.ch, false); // a missed kana counts against its mastery
        lives--; root.querySelector('[data-lv]').textContent = '❤️'.repeat(Math.max(0, lives)) || '💔';
        shake(field, 6, 250);
        if (lives <= 0) return gameOver();
      }
    }
    raf = requestAnimationFrame(loop);
  };
  let spawnTimer = 1800, raf = requestAnimationFrame(loop);
  const tryHit = () => {
    const v = inp.value.trim().toLowerCase();
    if (!v) return;
    const target = drops.filter(d => d.k.r === v).sort((a, b) => b.y - a.y)[0];
    if (target) {
      drops.splice(drops.indexOf(target), 1);
      target.el.classList.add('hit'); setTimeout(() => target.el.remove(), 400);
      score++; root.querySelector('[data-s]').textContent = score;
      store.recordKana(target.k.ch, true);
      speed = Math.min(140, speed + 3); spawnEvery = Math.max(700, spawnEvery - 60);
      inp.value = '';
    } else {
      shake(inp, 5, 200);
    }
  };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tryHit(); } });
  inp.addEventListener('input', () => { const v = inp.value.trim().toLowerCase(); if (drops.some(d => d.k.r === v) && !pool.some(p => p.r !== v && p.r.startsWith(v))) tryHit(); });
  inp.focus();
  const gameOver = () => {
    alive = false; cancelAnimationFrame(raf);
    finishCard(root, { emoji: '🌧️', title: t('games.over'), score: t('games.result', { s: score }), xp: score, again: () => kanaRain(root, { pool, onEnd }) });
    onEnd?.();
  };
  return own(root, () => { alive = false; cancelAnimationFrame(raf); document.body.dataset.busy = ''; });
}
