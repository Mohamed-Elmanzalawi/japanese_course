// Basics: sentence structure · particles · numbers · time & dates
import { t } from '../i18n.js';
import { esc, L, jp, ruby, getJSON, shuffle, sample, pick, sleep, smooth } from '../util.js';
import * as store from '../store.js';
import { speak, speakBtn, bindSpeak, SENTENCE_SPEED } from '../tts.js';
import { runQuiz } from '../components/quiz.js';
import { clockSVG, clockGame } from '../games/index.js';
import {
  numberKana, numberParts, kanjiNumber, timeKanaAny, minutesKana, HOUR_LIST,
  WEEKDAYS, monthKana, MONTH_SPECIAL, dateKana, isSpecialDate,
} from '../numbers.js';

const TOPICS = [
  { id: 'structure', icon: '🧱' },
  { id: 'particles', icon: '🔗' },
  { id: 'numbers', icon: '🔢' },
  { id: 'time', icon: '🕒' },
];
// Fixed number sets (kept in sync with scripts/build_audio.py so every one has a recorded clip).
export const NUM_QUIZ = [3, 7, 9, 14, 19, 24, 36, 47, 58, 61, 79, 85, 99, 100, 108, 230, 300, 345, 600, 680, 800, 999,
  1000, 1200, 3000, 3600, 4500, 8000, 8800, 10000, 12000, 25000, 30000, 47000, 100000];
export const CHART = {
  digits: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  tens: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
  hundreds: [100, 200, 300, 400, 500, 600, 700, 800, 900],
  thousands: [1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000, 9000],
  man: [10000, 20000, 50000, 100000],
};
const ALT = { 0: 'れい', 4: 'し', 7: 'しち', 9: 'く' };
const SPECIAL = new Set([300, 600, 800, 3000, 8000]);

export async function renderBasics(app, route) {
  const topic = TOPICS.find(x => x.id === route.parts[0]);
  if (!topic) return hub(app);
  app.innerHTML = `<a class="btn secondary small" href="#/basics" style="margin-bottom:1rem">← ${esc(t('basics.back'))}</a>
    <h1>${topic.icon} ${esc(t('basics.' + topic.id))}</h1><section data-body></section>`;
  const body = app.querySelector('[data-body]');
  store.markTab('basics', topic.id);
  return ({ structure, particles, numbers, time })[topic.id](body);
}

function hub(app) {
  app.innerHTML = `<h1>🧭 ${esc(t('basics.title'))}</h1><p class="muted" style="max-width:46rem">${esc(t('basics.intro'))}</p>
    <div class="game-grid" style="margin-top:1.5rem">${TOPICS.map((x, i) => `
      <a class="game-tile" href="#/basics/${x.id}" style="text-decoration:none;color:inherit;animation:popIn .5s ${i * 90}ms var(--bounce) both">
        <span class="gi" style="animation-delay:${-i * .6}s">${x.icon}</span><b>${esc(t('basics.' + x.id))}</b><small>${esc(t('basics.' + x.id + 'Sub'))}</small>
        ${store.lesson('basics').tabs[x.id] ? '<span class="badge done" style="margin-top:.5rem">✓</span>' : ''}</a>`).join('')}</div>`;
}

// ---------- shared bits ----------
const sentence = (parts, cls = '') => `<div class="sentence ${cls}">${parts.map((p, i) =>
  `<span class="part" data-k="${p.k}" style="--i:${i}" lang="ja">${ruby(p.t)}<small>${esc(t('kinds.' + p.k))}</small></span>`).join('')}</div>`;
const joinParts = parts => parts.map(p => p.t).join('');
const exampleBlock = ex => `<div class="card flat" style="margin:.6rem 0">${sentence(ex.parts)}
  <div class="ex-tr"><div class="romaji">${esc(ex.romaji || '')}</div><b>${esc(L(ex))}</b> ${speakBtn(joinParts(ex.parts), '🔊', '', SENTENCE_SPEED)}</div></div>`;

// Basics can be opened any time, so each rule says which lesson teaches it, and practice
// only asks about lessons the learner has started (Lesson 0 always counts).
const lessonNo = id => (id ? parseInt(id.slice(1), 10) : 0);
function reachedLesson() {
  let r = 0;
  for (const [id, l] of Object.entries(store.get().lessons || {})) {
    if (/^l\d\d$/.test(id) && Object.values(l?.tabs || {}).some(Boolean)) r = Math.max(r, lessonNo(id));
  }
  return r;
}
const lessonBadge = id => (id ? `<a class="badge book" href="#/lesson/${id}/grammar">📘 ${esc(t('basics.introducedIn', { n: lessonNo(id) }))}</a>` : '');

function practiceButton(body, all, label) {
  const reached = reachedLesson();
  const items = all.filter(it => lessonNo(it.lesson) <= reached);
  const locked = all.filter(it => lessonNo(it.lesson) > reached);
  const next = locked.length ? Math.min(...locked.map(it => lessonNo(it.lesson))) : 0;
  const wrap = document.createElement('div');
  wrap.className = 'section';
  wrap.innerHTML = `<div class="center">${items.length ? `<button class="btn purple" data-go>✏️ ${esc(label || t('basics.practiceN', { n: items.length }))}</button>` : ''}
    ${locked.length ? `<p class="small muted" style="margin-top:.6rem">🔒 ${esc(t(items.length ? 'basics.lockedSome' : 'basics.lockedAll', { n: locked.length, l: next }))}
      <a href="#/lesson/l0${next}">${esc(t('basics.openLesson', { n: next }))}</a></p>` : ''}</div><div data-q style="margin-top:1rem"></div>`;
  body.append(wrap);
  if (!items.length) return () => {};
  let cleanup = null;
  const start = () => {
    cleanup?.();
    cleanup = runQuiz(wrap.querySelector('[data-q]'), shuffle(items), { xpEach: 3, retryMistakes: true, again: start });
    wrap.querySelector('[data-q]').scrollIntoView({ behavior: smooth(), block: 'start' });
  };
  wrap.querySelector('[data-go]').onclick = start;
  return () => cleanup?.();
}

// ---------- Sentence structure ----------
async function structure(body) {
  const d = await getJSON('content/basics/structure.json');
  body.innerHTML = `<p class="muted" style="max-width:46rem">${L(d.intro)}</p>
    <h2 class="section-title">📌 ${esc(t('basics.rules'))}</h2>
    <div class="grid grid-3">${d.rules.map((r, i) => `<div class="card" style="animation:fadeUp .5s ${i * 80}ms both">
      <div class="row" style="align-items:center"><span style="font-size:2rem">${r.emoji}</span><span class="spacer"></span>${lessonBadge(r.lesson)}</div><h3>${esc(L(r.title))}</h3><p class="small" style="margin:0">${L(r.body)}</p></div>`).join('')}</div>
    <h2 class="section-title section">🎬 ${esc(t('basics.watch'))}</h2>
    ${d.builds.map((b, bi) => `<article class="card gcard" data-build="${bi}"><h3>${esc(L(b.title))} <span class="spacer"></span>${lessonBadge(b.lesson)}</h3><p>${L(b.explain)}</p>
      <div class="card flat"><div data-stage></div>
      <div class="ex-nav"><button class="btn small" data-play>▶ ${esc(t('basics.play'))}</button>
      <button class="btn secondary small" data-step>${esc(t('basics.next'))} ›</button><div class="dots" data-dots></div></div></div></article>`).join('')}
    <h2 class="section-title section">↔️ ${esc(t('basics.compare'))}</h2>
    ${d.compare.map(c => `<div class="card" style="margin-bottom:1rem">
      <div class="row"><span class="chip">${esc(t('basics.english'))}</span><b style="direction:ltr">${esc(c.en)}</b><span class="spacer"></span>${lessonBadge(c.lesson)}</div>
      ${document.documentElement.lang === 'ar' ? `<div class="row" style="margin-top:.3rem"><span class="chip">ع</span><b>${esc(c.ar)}</b></div>` : ''}
      <div class="row" style="margin-top:.6rem"><span class="chip">${esc(t('basics.japanese'))}</span>${speakBtn(joinParts(c.parts), '🔊', '', SENTENCE_SPEED)}</div>
      ${sentence(c.parts)}<div class="center romaji">${esc(c.romaji || '')}</div></div>`).join('')}`;
  bindSpeak(body);

  let stop = false;
  d.builds.forEach((b, bi) => {
    const art = body.querySelector(`[data-build="${bi}"]`);
    const stage = art.querySelector('[data-stage]');
    const dots = art.querySelector('[data-dots]');
    let k = 0;
    const show = (i, say) => {
      const f = b.frames[i];
      const prev = new Set(i ? b.frames[i - 1].parts.map(p => p.t) : []);
      stage.innerHTML = `<div class="sentence">${f.parts.map((p, j) => `<span class="part" data-k="${p.k}" lang="ja" style="${prev.has(p.t) ? 'animation:none' : `--i:0;box-shadow:0 0 0 3px var(--yellow)`}">${ruby(p.t)}<small>${esc(t('kinds.' + p.k))}</small></span>`).join('')}</div>
        <div class="ex-tr"><div class="romaji">${esc(f.romaji || '')}</div><b>${esc(L(f))}</b></div>`;
      dots.innerHTML = b.frames.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('');
      if (say) speak(joinParts(f.parts), { speed: SENTENCE_SPEED });
    };
    show(0);
    art.querySelector('[data-step]').onclick = () => { k = (k + 1) % b.frames.length; show(k, true); };
    art.querySelector('[data-play]').onclick = async () => {
      stop = false;
      for (k = 0; k < b.frames.length && !stop; k++) { show(k); await speak(joinParts(b.frames[k].parts), { speed: SENTENCE_SPEED }); await sleep(500); }
      k = b.frames.length - 1;
    };
  });
  const c = practiceButton(body, d.practice);
  return () => { stop = true; c(); };
}

// ---------- Particles ----------
async function particles(body) {
  const d = await getJSON('content/basics/particles.json');
  const lessonNum = id => (id ? parseInt(id.slice(1), 10) : null);
  body.innerHTML = `<p class="muted" style="max-width:46rem">${L(d.intro)}</p>
    <div class="particle-grid">${d.particles.map((p, i) => `<button class="particle-tile" data-p="${i}" style="animation:popIn .45s ${i * 50}ms var(--bounce) both">
      <span class="pe">${p.emoji}</span><span class="pp" lang="ja">${esc(p.p)}</span><span class="pr">${esc(p.read)}</span>
      <b>${esc(L(p.name))}</b></button>`).join('')}</div>
    <div data-detail></div>
    <h2 class="section-title section">⚖️ ${esc(t('basics.pairs'))}</h2>
    <div class="grid grid-2">${d.pairs.map(pr => `<div class="card"><h3><span class="pattern" lang="ja" style="margin:0">${esc(pr.a)}</span> ⇄ <span class="pattern" lang="ja" style="margin:0">${esc(pr.b)}</span></h3>
      <p><b>${esc(L(pr.title))}</b> ${lessonBadge(pr.lesson)}</p><p class="small">${L(pr.explain)}</p>${pr.examples.map(exampleBlock).join('')}</div>`).join('')}</div>`;
  const detail = body.querySelector('[data-detail]');
  const open = i => {
    const p = d.particles[i];
    body.querySelectorAll('.particle-tile').forEach((b, j) => b.classList.toggle('on', j === i));
    const n = lessonNum(p.lesson);
    detail.innerHTML = `<article class="card gcard" style="margin-top:1rem">
      <h3><span class="gnum" style="width:3rem;height:3rem;font-size:1.6rem" lang="ja">${esc(p.p)}</span>${esc(L(p.name))} <span class="spacer"></span>
        ${n != null ? `<a class="badge book" href="#/lesson/${p.lesson}/grammar">📘 ${esc(t('basics.introducedIn', { n }))}</a>` : `<span class="badge">${esc(t('basics.later'))}</span>`}</h3>
      <p><b>${esc(L(p.job))}</b></p><p>${L(p.explain)}</p>
      ${p.mistake ? `<div class="tip">⚠️ <b>${esc(t('basics.mistake'))}:</b> ${L(p.mistake)}</div>` : ''}
      ${p.examples.map(exampleBlock).join('')}</article>`;
    bindSpeak(detail);
    speak({ wa: 'わ', e: 'え', o: 'お' }[p.read] || p.p); // said as a particle: は is "wa", not the letter "ha"
  };
  body.querySelectorAll('.particle-tile').forEach(b => b.onclick = () => { open(+b.dataset.p); detail.scrollIntoView({ behavior: smooth(), block: 'nearest' }); });
  open(0);
  bindSpeak(body);
  return practiceButton(body, d.practice);
}

// ---------- Numbers ----------
function numbers(body) {
  const cell = (n, alt) => `<button class="kcell numcell ${SPECIAL.has(n) ? 'special' : ''}" data-n="${n}" title="${SPECIAL.has(n) ? esc(t('basics.numSpecial')) : ''}">
    <span class="k" style="font-size:1.1rem">${n.toLocaleString('en')}</span><span class="jp" lang="ja" style="font-size:.95rem">${numberKana(n)}</span>
    ${alt ? `<span class="r" lang="ja">/ ${alt}</span>` : ''}<span class="r" lang="ja">${kanjiNumber(n)}</span></button>`;
  body.innerHTML = `
    <div class="card numtool">
      <h3>⌨️ ${esc(t('basics.numTry'))}</h3><p class="small muted">${esc(t('basics.numTryHint'))}</p>
      <div class="typebox"><input type="number" min="0" max="99999999" value="3850" inputmode="numeric" data-num></div>
      <div data-out></div>
    </div>
    <div class="tip">💡 ${esc(t('basics.numAltTip'))}</div>
    <div class="tip">💡 ${esc(t('basics.numManTip'))}</div>
    ${['digits', 'tens', 'hundreds', 'thousands', 'man'].map(g => `<h3 style="margin-top:1.4rem">${esc(t('basics.' + g))}</h3>
      <div class="numgrid">${CHART[g].map(n => cell(n, g === 'digits' ? ALT[n] : '')).join('')}</div>`).join('')}
    <p class="small muted" style="margin-top:.6rem">⭐ = ${esc(t('basics.numSpecial'))}</p>`;
  const inp = body.querySelector('[data-num]');
  const out = body.querySelector('[data-out]');
  const value = () => Math.max(0, Math.min(99999999, Math.floor(+inp.value || 0)));
  const draw = () => {
    const n = value();
    const parts = numberParts(n);
    out.innerHTML = `<div class="center" style="margin:.8rem 0"><div class="qjp" style="margin:.2rem 0">${jp(numberKana(n))} ${speakBtn(numberKana(n))}</div>
      <div class="muted">${esc(t('basics.numKanji'))}: <b lang="ja">${kanjiNumber(n)}</b></div></div>
      <div class="sentence">${parts.map((p, i) => `<span class="part" data-k="${p.special ? 'particle' : 'number'}" style="--i:${i}" lang="ja">${p.kana}<small>${p.special ? '⭐' : ''}</small></span>`).join('')}</div>`;
    bindSpeak(out);
  };
  inp.addEventListener('input', draw);
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') speak(numberKana(value())); });
  draw();
  body.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { speak(numberKana(+b.dataset.n)); inp.value = b.dataset.n; draw(); });

  const items = NUM_QUIZ.map((n, i) => {
    const opts = new Set([n]);
    while (opts.size < 4) opts.add(pick(NUM_QUIZ.filter(x => Math.abs(Math.log10(x + 1) - Math.log10(n + 1)) < 1.2)) ?? pick(NUM_QUIZ));
    const list = shuffle([...opts]);
    if (i % 2) {
      const q = t('basics.numQuizRead');
      return { type: 'mc', prompt: { en: q, ar: q }, jp: n.toLocaleString('en'), sayPrompt: false, options: list.map(numberKana), answer: list.indexOf(n) };
    }
    return { type: 'listen', say: numberKana(n), options: list.map(x => ({ en: x.toLocaleString('en'), ar: x.toLocaleString('en') })), answer: list.indexOf(n) };
  });
  return practiceButton(body, sample(items, 15), t('basics.quizNum'));
}

// ---------- Time & dates ----------
function time(body) {
  const mins = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 20, 30, 40, 50];
  body.innerHTML = `
    <div class="grid grid-2" style="align-items:start">
      <div class="card center"><h3>🕒 ${esc(t('basics.setClock'))}</h3><div data-clock></div>
        <div class="row" dir="ltr" style="justify-content:center">
          <select data-h>${HOUR_LIST.map((_, i) => `<option value="${i + 1}" ${i === 2 ? 'selected' : ''}>${i + 1}</option>`).join('')}</select> :
          <select data-m>${Array.from({ length: 60 }, (_, m) => `<option value="${m}" ${m === 15 ? 'selected' : ''}>${String(m).padStart(2, '0')}</option>`).join('')}</select> :
          <select data-s aria-label="${esc(t('basics.seconds'))}">${Array.from({ length: 60 }, (_, x) => `<option value="${x}">${String(x).padStart(2, '0')}</option>`).join('')}</select>
          <select data-ap><option value="">${esc(t('basics.none'))}</option><option value="am">${esc(t('basics.am'))}</option><option value="pm">${esc(t('basics.pm'))}</option></select>
        </div><div data-read style="margin-top:.6rem"></div></div>
      <div class="card"><h3>${esc(t('basics.hours'))}</h3><div class="tip">⚠️ ${esc(t('basics.hoursTip'))}</div>
        <div class="numgrid">${HOUR_LIST.map((hk, i) => `<button class="kcell numcell ${[4, 7, 9].includes(i + 1) ? 'special' : ''}" data-say="${hk}"><span class="k" style="font-size:1rem">${i + 1}:00</span><span class="jp" lang="ja" style="font-size:.9rem">${hk}</span></button>`).join('')}</div>
        <div class="tip" style="margin-top:1rem">🌗 ${esc(t('basics.ampm'))}</div></div>
    </div>
    <div class="card section"><h3>${esc(t('basics.minutes'))}</h3><div class="tip">💡 ${esc(t('basics.minutesTip'))}</div>
      <div class="numgrid">${mins.map(m => { const k = m === 30 ? 'さんじゅっぷん' : minutesKana(m); return `<button class="kcell numcell ${/ぷん/.test(k) ? 'special' : ''}" data-say="${k}"><span class="k" style="font-size:1rem">${esc(t('basics.min', { n: m }))}</span><span class="jp" lang="ja" style="font-size:.9rem">${k}</span>${m === 30 ? '<span class="r" lang="ja">= はん</span>' : ''}</button>`; }).join('')}</div>
      <div class="tip" style="margin-top:1rem">⏱️ ${esc(t('basics.secondsTip'))}</div></div>
    <div class="card section"><h3>📅 ${esc(t('basics.weekdays'))}</h3><div class="tip">💡 ${esc(t('basics.weekTip'))}</div>
      <div class="numgrid week">${WEEKDAYS.map((w, i) => `<button class="kcell numcell" data-say="${w.kana}" style="--i:${i}"><span style="font-size:1.8rem">${w.emoji}</span><span class="k" lang="ja" style="font-size:1.2rem">${w.jp}</span><span class="jp" lang="ja" style="font-size:.85rem">${w.kana}</span><span class="tr">${esc(t('basics.dayNames').split('|')[i])}</span></button>`).join('')}</div></div>
    <div class="card section"><h3>🗓️ ${esc(t('basics.months'))}</h3><div class="tip">💡 ${esc(t('basics.monthsTip'))}</div>
      <div class="numgrid">${Array.from({ length: 12 }, (_, i) => `<button class="kcell numcell ${MONTH_SPECIAL.includes(i + 1) ? 'special' : ''}" data-say="${monthKana(i + 1)}"><span class="k" lang="ja" style="font-size:1.1rem">${i + 1}月</span><span class="jp" lang="ja" style="font-size:.85rem">${monthKana(i + 1)}</span><span class="tr">${esc(t('basics.monthNames').split('|')[i])}</span></button>`).join('')}</div></div>
    <div class="card section"><h3>📆 ${esc(t('basics.dates'))}</h3><div class="tip">💡 ${esc(t('basics.datesTip'))}</div>
      <div class="numgrid cal">${Array.from({ length: 31 }, (_, i) => `<button class="kcell numcell ${isSpecialDate(i + 1) ? 'special' : ''}" data-say="${dateKana(i + 1)}"><span class="k" style="font-size:1.1rem">${i + 1}</span><span class="jp" lang="ja" style="font-size:.75rem">${dateKana(i + 1)}</span></button>`).join('')}</div></div>
    <div class="row section" style="justify-content:center"><button class="btn purple" data-qt>✏️ ${esc(t('basics.quizTime'))}</button>
      <button class="btn teal" data-qc>✏️ ${esc(t('basics.quizCal'))}</button><button class="btn" data-game>⏱️ ${esc(t('games.clock'))}</button></div>
    <div data-q></div>`;
  bindSpeak(body);

  const [hS, mS, sS, apS] = ['[data-h]', '[data-m]', '[data-s]', '[data-ap]'].map(s => body.querySelector(s));
  const drawClock = () => {
    const h = +hS.value, m = +mS.value, sec = +sS.value, ap = apS.value;
    const k = timeKanaAny(h, m, ap, sec);
    body.querySelector('[data-clock]').innerHTML = clockSVG(h, m, sec);
    body.querySelector('[data-read]').innerHTML = `<div class="qjp" style="margin:.2rem 0;font-size:1.6rem">${jp(k)} ${speakBtn(k)}</div>`;
    bindSpeak(body.querySelector('[data-read]'));
  };
  [hS, mS, sS, apS].forEach(s => s.addEventListener('change', () => { drawClock(); speak(timeKanaAny(+hS.value, +mS.value, apS.value, +sS.value)); }));
  drawClock();

  const q = body.querySelector('[data-q]');
  let cleanup = null;
  const timeItems = () => Array.from({ length: 12 }, () => {
    const h = 1 + Math.floor(Math.random() * 12), m = pick([0, 5, 10, 15, 20, 30, 40, 45, 50]);
    const right = timeKanaAny(h, m);
    const opts = new Set([right]);
    while (opts.size < 4) opts.add(timeKanaAny(pick([h, h % 12 + 1, 1 + Math.floor(Math.random() * 12)]), pick([0, 5, 10, 15, 20, 30, 40, 45, 50])));
    const list = shuffle([...opts]);
    const p = t('basics.timeQuiz');
    return { type: 'mc', prompt: { en: p, ar: p }, visual: clockSVG(h, m), options: list, answer: list.indexOf(right) };
  });
  const calItems = () => shuffle([
    ...sample(WEEKDAYS, 5).map(w => { const list = shuffle(sample(WEEKDAYS.filter(x => x !== w), 3).concat(w)); const p = t('basics.dayQuiz'); return { type: 'mc', prompt: { en: p, ar: p }, jp: `${w.emoji} ${w.jp}`, say: w.kana, sayPrompt: false, options: list.map(x => x.kana), answer: list.indexOf(w) }; }),
    ...sample([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], 5).map(m => { const list = shuffle([m, ...sample([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].filter(x => x !== m), 3)]); const p = t('basics.monthQuiz'); return { type: 'mc', prompt: { en: p, ar: p }, jp: `${m}月`, sayPrompt: false, options: list.map(monthKana), answer: list.indexOf(m) }; }),
    ...sample(Array.from({ length: 31 }, (_, i) => i + 1), 6).map(d => { const near = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 14, 20, 24].filter(x => x !== d)).slice(0, 3); const list = shuffle([d, ...near]); const p = t('basics.dateQuiz'); return { type: 'mc', prompt: { en: p, ar: p }, jp: `${d}日`, sayPrompt: false, options: list.map(dateKana), answer: list.indexOf(d) }; }),
  ]);
  const start = make => () => { cleanup?.(); cleanup = runQuiz(q, make(), { xpEach: 3, again: start(make) }); q.scrollIntoView({ behavior: smooth() }); };
  body.querySelector('[data-qt]').onclick = start(timeItems);
  body.querySelector('[data-qc]').onclick = start(calItems);
  body.querySelector('[data-game]').onclick = () => { cleanup?.(); cleanup = clockGame(q); q.scrollIntoView({ behavior: smooth() }); };
  return () => cleanup?.();
}
