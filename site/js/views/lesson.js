// Lesson page: Intro · Vocabulary · Grammar · Practice · Quiz · Games
import { t } from '../i18n.js';
import { esc, L, jp, ruby, getJSON, shuffle, sample, choices, smooth } from '../util.js';
import * as store from '../store.js';
import { speak, speakBtn, bindSpeak, SENTENCE_SPEED } from '../tts.js';
import { scene } from '../components/scenes.js';
import { ring, animateRings, confetti, petals, xpFloat, toast } from '../components/ui.js';
import { bookBadge } from '../components/book-reminder.js';
import { runQuiz, renderItem } from '../components/quiz.js';
import { gameMenu } from '../games/index.js';
import { notFoundView, loadErrorView } from '../router.js';

const TABS = store.TABS;
// vocab category label in the current language (falls back to the raw name)
const catName = c => { const k = `vocabCat.${c}`, v = t(k); return v === k ? c : v; };
const verbKind = k => t('lesson.verbKinds.' + k);

export async function renderLesson(app, route) {
  const [id, tabRaw] = route.parts;
  const tab = TABS.includes(tabRaw) ? tabRaw : 'intro';
  let data;
  try {
    // only ids listed in the lesson index (never a path or markup from the URL)
    const known = (await getJSON('content/lessons/index.json')).lessons.map(l => l.id);
    if (!/^[a-z0-9_-]+$/.test(id || '') || !known.includes(id)) return notFoundView(app);
    data = await getJSON(`content/lessons/${id}.json`);
  } catch (e) { return loadErrorView(app, e); }

  const st = store.lesson(id);
  app.innerHTML = `
    <div class="lesson-head">
      <div>
        <div class="row">${bookBadge(data.book)}${store.lessonDone(id) ? `<span class="badge done">✓ ${esc(t('lesson.completed'))}</span>` : ''}</div>
        <h1>${esc(t('lesson.lesson', { n: data.num }))} · ${esc(L(data.title))}</h1>
        <div class="jp" lang="ja" style="font-size:1.2rem">${ruby(data.jp)}</div>
      </div>
      <div data-ring>${ring(store.lessonPct(id))}</div>
    </div>
    <nav class="tabs">${TABS.map(k => `<a href="#/lesson/${id}/${k}" class="${k === tab ? 'active' : ''} ${st.tabs[k] ? 'done' : ''}">${esc(t('lesson.' + k))}</a>`).join('')}</nav>
    <section data-body></section>`;
  animateRings(app);
  app.querySelector('.tabs a.active')?.scrollIntoView({ block: 'nearest', inline: 'center' });

  const body = app.querySelector('[data-body]');
  let left = false; // set when the learner leaves; late timers then do nothing
  const complete = (k, from) => {
    if (left) return;
    if (store.markTab(id, k)) {
      store.addXP(10); xpFloat(10, from);
      app.querySelector(`.tabs a[href$="/${k}"]`)?.classList.add('done');
      const r = app.querySelector('[data-ring]');
      if (r) r.innerHTML = ring(store.lessonPct(id));
      animateRings(app);
    }
  };
  const nextBtn = k => {
    const n = TABS[TABS.indexOf(k) + 1];
    return n ? `<div class="center" style="margin:2rem 0"><a class="btn" href="#/lesson/${id}/${n}">${esc(t('lesson.next', { tab: t('lesson.' + n) }))} →</a></div>` : '';
  };
  const ctx = { data, id, body, complete, nextBtn };
  const stop = await ({ intro, vocab, grammar, practice, quiz, games })[tab](ctx);
  return () => { left = true; if (typeof stop === 'function') stop(); };
}

// ---------------- Intro ----------------
async function intro({ data, body, complete, nextBtn }) {
  const d = data.dialogue;
  const who = await loadCharacters();
  body.innerHTML = `
    <div class="grid grid-2" style="align-items:start">
      ${scene(data.scene)}
      <div class="card">
        <h3>🎯 ${esc(t('lesson.goals'))}</h3>
        <ul>${data.goals.map((g, i) => `<li style="animation:fadeUp .5s ${i * 100}ms both">${esc(L(g))}</li>`).join('')}</ul>
      </div>
    </div>
    <div class="card section">
      <div class="row"><h3 style="margin:0">💬 ${esc(t('lesson.dialogue'))}: ${esc(L(d.title))}</h3><span class="spacer"></span>
        <label class="row small" style="gap:.4rem"><input type="checkbox" class="switch" data-tr ${store.setting('translation') ? 'checked' : ''}> ${esc(t('lesson.showTr'))}</label>
        <button class="btn small" data-playall>▶ ${esc(t('lesson.playAll'))}</button></div>
      <div class="dialogue" style="margin-top:1rem">
        ${d.lines.map((ln, i) => `<div class="bubble-row ${ln.speaker}" style="--i:${i}" data-line="${i}">
          <div class="avatar">${who(ln.name).emoji}</div>
          <div class="bubble"><div class="who">${esc(ln.name)}</div>
            <div class="row" style="gap:.5rem;flex-wrap:nowrap"><div style="flex:1"><div class="line-jp" lang="ja">${esc(ln.jp)}</div>
            ${ln.kana && ln.kana !== ln.jp ? `<div class="line-kana" lang="ja">${esc(ln.kana)}</div>` : ''}
            <div class="romaji">${esc(ln.romaji)}</div></div>${speakBtn(ln.kana || ln.jp, '🔊', who(ln.name).key)}</div>
            <div class="line-tr">${esc(L(ln))}</div></div></div>`).join('')}
      </div>
    </div>
    ${data.culture ? `<div class="card culture section"><span class="ce">${data.culture.emoji || '🎌'}</span><h3>⛩️ ${esc(t('lesson.culture'))}: ${esc(L(data.culture.title))}</h3><p>${L(data.culture.body)}</p></div>` : ''}
    ${nextBtn('intro')}`;
  bindSpeak(body);
  document.body.classList.toggle('hide-tr', !store.setting('translation'));
  body.querySelector('[data-tr]').onchange = e => { store.setting('translation', e.target.checked); document.body.classList.toggle('hide-tr', !e.target.checked); };
  let stop = false;
  body.querySelector('[data-playall]').onclick = async e => {
    stop = false;
    const rows = body.querySelectorAll('[data-line]');
    for (let i = 0; i < d.lines.length && !stop; i++) {
      rows[i].scrollIntoView({ block: 'center', behavior: smooth() });
      rows[i].querySelector('.bubble').style.boxShadow = '0 0 0 3px var(--yellow)';
      await speak(d.lines[i].kana || d.lines[i].jp, { btn: rows[i].querySelector('.speak'), voice: who(d.lines[i].name).key });
      rows[i].querySelector('.bubble').style.boxShadow = '';
    }
    complete('intro', e.target);
  };
  setTimeout(() => complete('intro', body.querySelector('h3')), 4000);
  return () => { stop = true; };
}

/** Dialogue characters (content/characters.json): one avatar and one voice each. */
async function loadCharacters() {
  const c = await getJSON('content/characters.json');
  const byName = {};
  for (const [key, ch] of Object.entries(c.characters)) for (const n of ch.names) byName[n] = { key, ...ch };
  return name => byName[name] || { key: 'narrator', emoji: '🙂' };
}

// ---------------- Vocabulary ----------------
function vocab({ data, id, body, complete, nextBtn }) {
  let mode = 'cards', i = 0;
  const words = data.vocab;
  const cats = [...new Set(words.map(w => w.cat))];
  const render = () => {
    body.innerHTML = `<div class="row" style="justify-content:space-between;margin-bottom:1rem">
        <div class="seg"><button data-m="cards" class="${mode === 'cards' ? 'on' : ''}">🃏 ${esc(t('lesson.cards'))}</button><button data-m="list" class="${mode === 'list' ? 'on' : ''}">📋 ${esc(t('lesson.list'))}</button></div>
        <span class="muted small">${words.length} · ${cats.length} 🏷️</span></div><div data-v></div>`;
    body.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; render(); });
    const v = body.querySelector('[data-v]');
    if (mode === 'list') {
      v.innerHTML = cats.map(c => `<h3 style="margin-top:1.2rem">${esc(catName(c))}</h3><div class="vlist">${
        words.filter(w => w.cat === c).map((w, k) => `<div class="vitem" style="--i:${k}"><span class="e">${w.emoji || '•'}</span>
          <div><div class="w" lang="ja">${w.jp !== w.kana ? `<ruby>${esc(w.jp)}<rt>${esc(w.kana)}</rt></ruby>` : esc(w.jp)}</div>
          <div class="romaji">${esc(w.romaji)}</div><div class="m">${esc(L(w))}${w.verb ? ` · <span class="chip">${esc(verbKind(w.verb))} · ${jp(w.masu)}</span>` : ''}</div></div>
          ${speakBtn(w.kana)}</div>`).join('')}</div>`).join('');
      bindSpeak(v);
      words.forEach(w => store.srsSeen(w.id));
      setTimeout(() => complete('vocab', body), 1500);
      v.insertAdjacentHTML('beforeend', nextBtn('vocab'));
      return;
    }
    const w = words[i];
    v.innerHTML = `<div class="deck">
      <div class="flash" tabindex="0" role="button" aria-label="${esc(t('lesson.flip'))}"><div class="flash-inner">
        <div class="flash-face front"><div class="flash-emoji">${w.emoji || ''}</div><div class="flash-word" lang="ja">${esc(w.jp)}</div>
          ${w.jp !== w.kana ? `<div class="jp muted">${esc(w.kana)}</div>` : ''}<div class="romaji">${esc(w.romaji)}</div><span class="tap">↻ ${esc(t('lesson.flip'))}</span></div>
        <div class="flash-face back"><div class="flash-emoji">${w.emoji || ''}</div><div class="flash-meaning">${esc(L(w))}</div>
          ${w.verb ? `<div class="chip">${esc(verbKind(w.verb))} → ${jp(w.masu)}</div>` : ''}<div class="jp muted">${esc(w.jp)}</div></div>
      </div></div>
      <div class="deck-nav">
        <button class="btn secondary small" data-prev ${i === 0 ? 'disabled' : ''}>←</button>
        ${speakBtn(w.kana)}
        <span class="deck-count">${i + 1} / ${words.length}</span>
        <button class="btn small" data-next>${i === words.length - 1 ? '✓' : '→'}</button>
      </div>
      <div class="xpbar" style="width:min(420px,100%)"><i style="width:${((i + 1) / words.length) * 100}%"></i></div>
    </div>`;
    bindSpeak(v);
    store.srsSeen(w.id);
    const card = v.querySelector('.flash');
    const flip = () => card.classList.toggle('flipped');
    card.onclick = flip;
    card.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); } };
    v.querySelector('[data-prev]').onclick = () => { i--; render(); };
    v.querySelector('[data-next]').onclick = e => {
      if (i < words.length - 1) { i++; render(); speak(words[i].kana); return; }
      if (e.target.disabled) return;
      e.target.disabled = true; // finish the deck only once
      complete('vocab', e.target); confetti(80);
      toast(t('lesson.deckDone'));
      v.insertAdjacentHTML('beforeend', nextBtn('vocab'));
    };
  };
  const onKey = e => {
    if (mode !== 'cards' || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) || document.querySelector('.modal-back')) return;
    if (e.key === 'ArrowRight') body.querySelector(document.dir === 'rtl' ? '[data-prev]' : '[data-next]')?.click();
    if (e.key === 'ArrowLeft') body.querySelector(document.dir === 'rtl' ? '[data-next]' : '[data-prev]')?.click();
  };
  document.addEventListener('keydown', onKey);
  render();
  return () => document.removeEventListener('keydown', onKey);
}

// ---------------- Grammar ----------------
function grammar({ data, body, complete, nextBtn }) {
  const used = new Set(data.grammar.flatMap(g => (g.examples || []).flatMap(ex => (ex.parts || []).map(p => p.k))));
  const kinds = ['noun', 'particle', 'verb', 'copula', 'adj', 'question', 'time', 'number'].filter(k => used.has(k));
  const checked = new Set();
  body.innerHTML = `<div class="row small" style="margin-bottom:.8rem;gap:.4rem"><span class="muted">${esc(t('basics.seeAlso'))}</span>
      ${[['structure', '🧱'], ['particles', '🔗'], ['numbers', '🔢'], ['time', '🕒']].map(([k, i]) => `<a class="chip" href="#/basics/${k}" style="text-decoration:none">${i} ${esc(t('basics.' + k))}</a>`).join('')}</div>
    <div class="legend" data-nogloss>${kinds.map(k => `<span style="--c:var(--k-${k})">${esc(t('kinds.' + k))}</span>`).join('')}</div>
    ${data.grammar.map((g, gi) => `<article class="card gcard" style="animation-delay:${gi * 120}ms" data-g="${gi}">
      <h3><span class="gnum">${gi + 1}</span>${esc(L(g.title))}<span class="spacer"></span>${g.book ? `<span class="badge book">📖 ${esc(g.book)}</span>` : ''}</h3>
      ${g.pattern ? `<div class="pattern" lang="ja">${esc(g.pattern)}</div>` : ''}
      <p>${L(g.explain)}</p>
      ${(g.tips || []).map(tp => `<div class="tip">💡 ${L(tp)}</div>`).join('')}
      <div class="card flat" style="margin-top:1rem"><div data-ex></div></div>
      ${g.check ? `<details style="margin-top:1rem"><summary class="btn secondary small">✏️ ${esc(t('lesson.grammarCheck'))}</summary><div class="card flat qcard" style="margin-top:.8rem" data-check></div></details>` : ''}
    </article>`).join('')}
    ${nextBtn('grammar')}`;
  const timers = [];
  data.grammar.forEach((g, gi) => {
    const art = body.querySelector(`[data-g="${gi}"]`);
    const box = art.querySelector('[data-ex]');
    let k = 0;
    const show = () => {
      const ex = g.examples[k];
      box.innerHTML = `<div class="sentence">${ex.parts.map((p, pi) => `<span class="part" data-k="${p.k}" style="--i:${pi}" lang="ja">${ruby(p.t)}<small>${esc(t('kinds.' + p.k))}</small></span>`).join('')}</div>
        <div class="ex-tr"><div class="romaji">${esc(ex.romaji)}</div><b>${esc(L(ex))}</b></div>
        <div class="ex-nav"><button class="btn secondary small" data-p aria-label="${esc(t('a11y.prev'))}">‹</button>${speakBtn(ex.parts.map(p => p.t).join(''), '🔊', '', SENTENCE_SPEED)}
          <div class="dots">${g.examples.map((_, d) => `<i class="${d === k ? 'on' : ''}"></i>`).join('')}</div>
          <button class="btn secondary small" data-n aria-label="${esc(t('a11y.next'))}">›</button></div>`;
      bindSpeak(box);
      box.querySelector('[data-p]').onclick = () => { k = (k - 1 + g.examples.length) % g.examples.length; show(); };
      box.querySelector('[data-n]').onclick = () => { k = (k + 1) % g.examples.length; show(); };
    };
    show();
    const chk = art.querySelector('[data-check]');
    if (chk) {
      art.querySelector('details').addEventListener('toggle', function onT() {
        if (!this.open || chk.dataset.r) return;
        chk.dataset.r = 1;
        renderItem(chk, { ...g.check }, ok => {
          chk.insertAdjacentHTML('beforeend', `<div class="feedback ${ok ? 'ok' : 'no'}">${ok ? '🎉' : '💡'} ${esc(t(ok ? 'quiz.praise' : 'quiz.oops').split('|')[0])}</div>`);
          if (ok) { store.addXP(5); xpFloat(5, chk); }
          checked.add(gi);
          if (checked.size >= Math.min(data.grammar.filter(x => x.check).length, 3)) complete('grammar', chk);
        });
      });
    }
  });
  if (!data.grammar.some(g => g.check)) setTimeout(() => complete('grammar', body), 3000);
  return () => timers.forEach(clearInterval);
}

// ---------------- Practice ----------------
function practice({ data, id, body, complete }) {
  const items = data.practice;
  const start = () => runQuiz(body, shuffle(items), {
    retryMistakes: true, xpEach: 3,
    onDone: res => { if (!res.quit) { complete('practice', body); } else intro(); },
    again: () => { cleanup?.(); cleanup = start(); }, // keep the new run's cleanup (keyboard listener)
  });
  const intro = () => {
    body.innerHTML = `<div class="card center" style="max-width:560px;margin:1rem auto">
      <div style="font-size:3.2rem" class="flash-emoji">✍️</div><h2>${esc(t('lesson.practice'))}</h2>
      <p class="muted">${esc(t('lesson.practiceIntro', { n: items.length }))}</p>
      <div class="row" style="justify-content:center;margin-bottom:1rem">${['mc', 'fill', 'order', 'type', 'listen'].map(k => `<span class="chip">${typeIcon(k)} ${items.filter(x => x.type === k).length}</span>`).join('')}</div>
      <button class="btn" data-go>▶ ${esc(t('lesson.startPractice'))}</button></div>`;
    body.querySelector('[data-go]').onclick = () => { cleanup = start(); };
  };
  let cleanup = null;
  intro();
  return () => cleanup?.();
}
const typeIcon = k => ({ mc: '🔘', fill: '🧩', order: '🔀', type: '⌨️', listen: '🎧' })[k];

/** Auto-generated vocab questions mixed into quizzes. */
export function vocabItems(vocab, n) {
  return sample(vocab, n).map((w, k) => {
    const kind = k % 3;
    if (kind === 0) {
      const c = choices(w, vocab, 4, x => L(x));
      return { type: 'mc', prompt: { en: t('quiz.meaningOf'), ar: t('quiz.meaningOf') }, jp: w.jp, say: w.kana, options: c.options.map(o => ({ en: o.en, ar: o.ar })), answer: c.answer, _vid: w.id };
    }
    if (kind === 1) {
      const c = choices(w, vocab, 4, x => x.jp);
      const q = t('quiz.whichJp', { w: L(w) });
      return { type: 'mc', prompt: { en: q, ar: q }, options: c.options.map(o => o.jp), answer: c.answer, _vid: w.id };
    }
    const c = choices(w, vocab, 4, x => L(x));
    return { type: 'listen', say: w.kana, options: c.options.map(o => ({ en: o.en, ar: o.ar })), answer: c.answer, _vid: w.id };
  });
}

// ---------------- Quiz ----------------
function quiz({ data, id, body, complete }) {
  const N = 15;
  const make = () => shuffle([...sample(data.practice, 9), ...vocabItems(data.vocab, 6)]);
  let cleanup = null;
  const start = () => {
    cleanup = runQuiz(body, make(), {
      xpEach: 5,
      onAnswer: (item, ok) => { if (item._vid) store.srsGrade(item._vid, ok); },
      onDone: res => {
        if (res.quit) return intro();
        const wasDone = store.lessonDone(id);
        if (res.ratio >= 0.8) complete('quiz', body); // ring + ✓ + tab XP right away (before recordQuiz marks it)
        store.recordQuiz(id, res.ratio);
        if (res.ratio >= 0.8 && !wasDone) { store.addXP(50); petals(24); toast(`🏅 ${t('lesson.completed')} +50 XP`); }
      },
      again: start,
    });
  };
  const intro = () => {
    const best = store.lesson(id).best || 0;
    body.innerHTML = `<div class="card center" style="max-width:560px;margin:1rem auto">
      <div style="font-size:3.2rem" class="flash-emoji">🏆</div><h2>${esc(t('lesson.quiz'))}</h2>
      <p class="muted">${esc(t('lesson.quizIntro', { n: N }))}</p>
      ${best ? `<p><b>${esc(t('lesson.best', { p: Math.round(best * 100) }))}</b></p>` : ''}
      <button class="btn purple" data-go>▶ ${esc(t('lesson.startQuiz'))}</button></div>`;
    body.querySelector('[data-go]').onclick = start;
  };
  intro();
  return () => cleanup?.();
}

// ---------------- Games ----------------
function games({ data, id, body, complete }) {
  return gameMenu(body, data, () => complete('games', body));
}
