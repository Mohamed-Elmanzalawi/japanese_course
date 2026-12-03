// Generic exercise runner used by Practice, Quiz, Review and Kana drills.
// Item types: mc | fill | order | type | listen  (see docs/CONTENT_FORMAT.md)
import { esc, L, jp, ruby, optLabel, shuffle } from '../util.js';
import { t } from '../i18n.js';
import { speak, speakBtn, bindSpeak } from '../tts.js';
import { toHiragana, toHiraganaFinal, normalizeKana } from '../kana-convert.js';
import { addXP } from '../store.js';
import { xpFloat, confetti, petals } from './ui.js';

const PARTICLE_SAY = { は: 'わ', へ: 'え', を: 'お' };

/**
 * runQuiz(container, items, opts) → cleanup fn
 * opts: { title, xpEach=5, onAnswer(item, ok), onDone(result), retryMistakes=false, showResult=true }
 */
export function runQuiz(root, items, opts = {}) {
  const { xpEach = 5, onAnswer, onDone, retryMistakes = false, showResult = true, again } = opts;
  let queue = [...items];
  let i = 0, correct = 0, firstTryTotal = items.length;
  const mistakes = [];
  const retried = new Set();
  let keyHandler = null;
  document.body.dataset.busy = '1';

  root.innerHTML = `<div class="qwrap">
    <div class="qtop">
      <button class="iconbtn" data-quit aria-label="${esc(t('quiz.quit'))}">✕</button>
      <div class="qprogress"><i></i></div>
      <b class="qcount"></b>
    </div>
    <div class="qstage"></div>
  </div>`;
  const stage = root.querySelector('.qstage');
  const bar = root.querySelector('.qprogress i');
  const count = root.querySelector('.qcount');
  root.querySelector('[data-quit]').onclick = () => finish(true);

  function progress() {
    bar.style.width = `${(i / queue.length) * 100}%`;
    count.textContent = `${Math.min(i + 1, queue.length)}/${queue.length}`;
  }

  function next() {
    if (i >= queue.length) return finish();
    progress();
    const item = queue[i];
    stage.innerHTML = '';
    const card = document.createElement('div');
    card.className = 'card qcard';
    stage.append(card);
    renderItem(card, item, ok => answered(card, item, ok));
  }

  function answered(card, item, ok) {
    const isRetry = retried.has(item);
    if (ok && !isRetry) { correct++; addXP(xpEach); xpFloat(xpEach, card.querySelector('.correct') || card); }
    if (!ok && !isRetry) {
      mistakes.push(item);
      if (retryMistakes) { const copy = item; retried.add(copy); queue.push(copy); }
    }
    onAnswer?.(item, ok);
    const fb = document.createElement('div');
    fb.className = `feedback ${ok ? 'ok' : 'no'}`;
    fb.setAttribute('role', 'alert'); // read out by screen readers
    const praise = t(ok ? 'quiz.praise' : 'quiz.oops').split('|');
    const word = praise[Math.floor(Math.random() * praise.length)];
    fb.innerHTML = `<span style="font-size:1.6rem">${ok ? '🎉' : '💡'}</span>
      <div><div>${esc(word)}</div>${!ok ? `<div class="small" style="font-weight:600">${t('quiz.answerWas')} ${answerText(item)}</div>` : ''}</div>
      <span class="spacer"></span><button class="btn small ${ok ? 'teal' : ''}" data-next>${esc(t('quiz.continue'))} →</button>`;
    card.append(fb);
    const btn = fb.querySelector('[data-next]');
    btn.focus({ preventScroll: true });
    btn.onclick = () => { i++; next(); };
    if (item._sayAfter) speak(item._sayAfter);
  }

  function finish(quit = false) {
    document.removeEventListener('keydown', onKey);
    document.body.dataset.busy = '';
    const res = { correct, total: firstTryTotal, ratio: firstTryTotal ? correct / firstTryTotal : 0, mistakes, quit };
    if (quit) { onDone?.(res); return; }
    if (showResult) renderResult(res);
    onDone?.(res);
  }

  function renderResult(res) {
    const pct = Math.round(res.ratio * 100);
    if (pct >= 80) { confetti(); petals(); }
    root.innerHTML = `<div class="card result">
      <div style="font-size:3.5rem">${pct === 100 ? '🏆' : pct >= 80 ? '🌸' : pct >= 50 ? '💪' : '🌱'}</div>
      <div class="score">${pct}%</div>
      <p><b>${t('quiz.score', { c: res.correct, n: res.total })}</b></p>
      <p class="muted">${esc(t(pct >= 80 ? 'quiz.great' : pct >= 50 ? 'quiz.good' : 'quiz.keep'))}</p>
      <div class="row" style="justify-content:center">
        ${again ? `<button class="btn" data-again>↻ ${esc(t('quiz.again'))}</button>` : ''}
      </div>
      ${res.mistakes.length ? `<div class="mistakes"><h3>${esc(t('quiz.review'))}</h3><ul>${res.mistakes.map(m => `<li>${promptText(m)} → <b>${answerText(m)}</b></li>`).join('')}</ul></div>` : ''}
    </div>`;
    root.querySelector('[data-again]')?.addEventListener('click', again);
  }

  function onKey(e) {
    // only while this quiz is on screen, not while typing or behind a dialog
    if (!stage.isConnected || document.querySelector('.modal-back') || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const nextBtn = stage.querySelector('[data-next]');
    if (e.key === 'Enter' && nextBtn) { e.preventDefault(); nextBtn.click(); return; }
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= 9) stage.querySelectorAll('.opt:not([disabled])')[n - 1]?.click();
  }
  document.addEventListener('keydown', onKey);
  keyHandler = onKey;

  queue = queue.map(x => x); // keep caller's array untouched
  next();
  return () => { document.removeEventListener('keydown', keyHandler); document.body.dataset.busy = ''; };
}

// ---------- rendering of each type ----------
function promptText(item) {
  if (item.type === 'fill') return jp(item.jp);
  if (item.type === 'order') return esc(L(item));
  if (item.type === 'listen') return jp(item.say);
  return (item.jp ? jp(item.jp) + ' ' : '') + esc(L(item.prompt));
}
function answerText(item) {
  if (item.type === 'order') return jp(item.tiles.join(''));
  if (item.type === 'type') return jp(item.answer);
  return optLabel(item.options[item.answer]);
}

function optionsHTML(options) {
  return `<div class="options">${options.map((o, k) =>
    `<button class="opt ${typeof o === 'string' ? 'jp-opt' : ''}" data-k="${k}"><span class="key">${k + 1}</span><span>${optLabel(o)}</span></button>`).join('')}</div>`;
}

function wireOptions(card, item, done) {
  const opts = [...card.querySelectorAll('.opt')];
  opts.forEach(b => b.addEventListener('click', () => {
    const k = +b.dataset.k;
    const ok = k === item.answer;
    opts.forEach(o => { o.disabled = true; });
    b.classList.add(ok ? 'correct' : 'wrong');
    if (!ok) opts[item.answer].classList.add('correct');
    if (item.type === 'fill') {
      const blank = card.querySelector('.blank');
      if (blank) { blank.textContent = item.options[item.answer]; blank.style.borderColor = ok ? 'var(--green)' : 'var(--red)'; }
    }
    const o = item.options[k];
    // A lone は/へ/を in an exercise is the particle (wa/e/o); in kana drills (_ch) it's the letter (ha/he/o).
    if (typeof o === 'string' && item.speakOptions !== false && /[぀-ヿ一-龯]/.test(o) && item.type !== 'fill') speak(item._ch ? o : (PARTICLE_SAY[o] || o));
    done(ok);
  }));
}

export function renderItem(card, item, done) {
  const hint = item.hint ? `<div class="tip small">💡 ${esc(L(item.hint))}</div>` : '';
  switch (item.type) {
    case 'mc': {
      card.innerHTML = `<div class="qprompt">${esc(L(item.prompt))}</div>${item.visual || ''}
        ${item.jp ? `<div class="qjp">${jp(item.jp)} ${item.sayPrompt !== false ? speakBtn(item.say || item.jp) : ''}</div>` : ''}
        ${hint}${optionsHTML(item.options)}`;
      wireOptions(card, item, done);
      break;
    }
    case 'fill': {
      const [a, b] = item.jp.split('＿＿');
      card.innerHTML = `<div class="qprompt">${esc(t('quiz.fillPrompt'))}</div>
        <div class="qjp"><span lang="ja">${esc(a)}<span class="blank">　</span>${esc(b ?? '')}</span></div>
        <p class="center muted">${esc(L(item))}</p>${hint}${optionsHTML(item.options)}`;
      wireOptions(card, item, ok => { item._sayAfter = item.jp.replace('＿＿', item.options[item.answer]); done(ok); });
      break;
    }
    case 'listen': {
      card.innerHTML = `<div class="qprompt">${esc(t('quiz.listenPrompt'))}</div>
        <div class="center" style="margin:1rem 0">${speakBtn(item.say, '🔊').replace('class="speak"', 'class="speak" style="width:4.5rem;height:4.5rem;font-size:2rem"')}
        <button class="btn secondary small" data-slow style="margin-inline-start:.5rem">🐢 ${esc(t('quiz.slow'))}</button></div>
        ${hint}${optionsHTML(item.options)}`;
      card.querySelector('[data-slow]').onclick = () => speak(item.say, { rate: .55 });
      setTimeout(() => speak(item.say), 350);
      wireOptions(card, { ...item, speakOptions: false }, done);
      break;
    }
    case 'order': {
      const tiles = shuffle(item.tiles.map((t, k) => ({ t, k })));
      card.innerHTML = `<div class="qprompt">${esc(t('quiz.orderPrompt'))}</div>
        <p class="center" style="font-size:1.15rem;font-weight:700">${esc(L(item))}</p>${hint}
        <div class="answer-line" lang="ja"></div><div class="tiles" lang="ja"></div>
        <div class="row" style="justify-content:center"><button class="btn secondary small" data-clear>↺ ${esc(t('quiz.clear'))}</button><button class="btn" data-check disabled>${esc(t('quiz.check'))}</button></div>`;
      const line = card.querySelector('.answer-line');
      const pool = card.querySelector('.tiles');
      const check = card.querySelector('[data-check]');
      const chosen = [];
      tiles.forEach(({ t: txt }, idx) => {
        const b = document.createElement('button');
        b.className = 'tile'; b.innerHTML = ruby(txt); b.dataset.t = txt; b.style.animationDelay = `${idx * 50}ms`;
        b.onclick = () => {
          if (b.classList.contains('used')) return;
          b.classList.add('used');
          const c = document.createElement('button');
          c.className = 'tile'; c.innerHTML = ruby(txt); c.dataset.t = txt;
          c.onclick = () => { if (check.dataset.locked) return; c.remove(); b.classList.remove('used'); chosen.splice(chosen.indexOf(txt), 1); check.disabled = chosen.length !== item.tiles.length; };
          line.append(c); chosen.push(txt);
          check.disabled = chosen.length !== item.tiles.length;
        };
        pool.append(b);
      });
      card.querySelector('[data-clear]').onclick = () => {
        if (check.dataset.locked) return;
        line.innerHTML = ''; chosen.length = 0; pool.querySelectorAll('.tile').forEach(x => x.classList.remove('used')); check.disabled = true;
      };
      check.onclick = () => {
        const order = [...line.children].map(c => c.dataset.t);
        const got = order.join('');
        // "free" items: the verb (last tile) stays last; the pieces before it may come in any order
        const sorted = a => [...a].sort().join('|');
        const ok = got === item.tiles.join('') || (!!item.free && order.at(-1) === item.tiles.at(-1)
          && sorted(order.slice(0, -1)) === sorted(item.tiles.slice(0, -1)));
        check.dataset.locked = '1'; check.disabled = true;
        line.style.borderColor = ok ? 'var(--green)' : 'var(--red)';
        line.classList.add(ok ? 'pop' : 'shake'); line.style.animation = ok ? 'pop .4s' : 'shake .45s';
        item._sayAfter = item.tiles.join('');
        done(ok);
      };
      break;
    }
    case 'type': {
      card.innerHTML = `<div class="qprompt">${esc(L(item.prompt))}</div>${item.jp ? `<div class="qjp">${jp(item.jp)}</div>` : ''}${hint}
        <div class="typebox"><div class="preview" lang="ja"></div>
        <input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${esc(t('quiz.typeHere'))}">
        <button class="btn" data-check>${esc(t('quiz.check'))}</button><small class="muted">${esc(t('quiz.typeHint'))}</small></div>`;
      const inp = card.querySelector('input');
      const prev = card.querySelector('.preview');
      inp.addEventListener('input', () => { prev.textContent = /[a-z]/i.test(inp.value) ? toHiragana(inp.value) : inp.value; });
      const submit = () => {
        if (inp.disabled) return;
        const val = /[a-z]/i.test(inp.value) ? toHiraganaFinal(inp.value) : inp.value;
        if (!val.trim()) { inp.focus(); return; }
        prev.textContent = val;
        const accepted = [item.answer, ...(item.alts || [])].map(normalizeKana);
        const ok = accepted.includes(normalizeKana(val));
        inp.disabled = true; card.querySelector('[data-check]').disabled = true;
        inp.style.borderColor = ok ? 'var(--green)' : 'var(--red)';
        if (!ok) inp.style.animation = 'shake .45s';
        item._sayAfter = item.answer;
        done(ok);
      };
      inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); submit(); } });
      card.querySelector('[data-check]').onclick = submit;
      setTimeout(() => inp.focus({ preventScroll: true }), 100);
      break;
    }
    default:
      card.textContent = `Unknown item type: ${item.type}`;
      done(false);
  }
  bindSpeak(card);
}
