// Hiragana / Katakana: charts, stroke-order player, drills and games.
import { t } from '../i18n.js';
import { esc, getJSON, shuffle, sample, pick, choices, smooth } from '../util.js';
import * as store from '../store.js';
import { speak, speakBtn, bindSpeak } from '../tts.js';
import { modal, toast } from '../components/ui.js';
import { playStrokes } from '../components/stroke-player.js';
import { runQuiz } from '../components/quiz.js';
import { memoryGame, kanaRain } from '../games/index.js';
import { toKatakana } from '../kana-convert.js';

// Worked examples for the "what is this group?" box above the chart (hiragana; katakana is derived).
const DEMOS = {
  basic: [[['あ', 'a'], ['い', 'i'], ['う', 'u'], ['え', 'e'], ['お', 'o']], [['か', 'ka'], ['き', 'ki'], ['く', 'ku'], ['け', 'ke'], ['こ', 'ko']]],
  dakuten: [[['か', 'ka'], '→', ['が', 'ga']], [['さ', 'sa'], '→', ['ざ', 'za']], [['た', 'ta'], '→', ['だ', 'da']],
    [['は', 'ha'], '→', ['ば', 'ba']], [['は', 'ha'], '→', ['ぱ', 'pa']]],
  yoon: [[['き', 'ki'], '+', ['ゃ', 'ya'], '=', ['きゃ', 'kya']], [['し', 'shi'], '+', ['ゅ', 'yu'], '=', ['しゅ', 'shu']],
    [['ち', 'chi'], '+', ['ょ', 'yo'], '=', ['ちょ', 'cho']], [['きゃ', 'kya'], '≠', ['きや', 'ki-ya']]],
};
const BIG = { ゃ: 'や', ゅ: 'ゆ', ょ: 'よ', ャ: 'ヤ', ュ: 'ユ', ョ: 'ヨ' };

const ROW_KEY = 'jc.kanaRows';
const LEN_KEY = 'jc.kanaLen'; // 'quick' (15 questions) or 'all' (every kana in the chosen rows)

export async function renderKana(app, route) {
  const data = await getJSON('content/kana.json');
  let script = route.query.get('s') === 'k' ? 'k' : 'h';
  let group = ['basic', 'dakuten', 'yoon'].includes(route.query.get('g')) ? route.query.get('g') : 'basic';
  let cleanup = null;

  // Flat list of every character in the chosen script.
  const buildAll = () => ['basic', 'dakuten', 'yoon'].flatMap(g => data[g].flatMap(row =>
    row[script].map((ch, i) => ch && { ch, r: row.r[i], row: row.id, g }).filter(Boolean)));
  let all = buildAll();

  const link = (s, g) => `#/kana?s=${s}&g=${g}`;
  app.innerHTML = `
    <div class="row" style="align-items:flex-start">
      <div style="flex:1;min-width:260px"><h1>あ ${esc(t('kana.title'))}</h1><p class="muted">${esc(t('kana.intro'))}</p></div>
    </div>
    <div class="row" style="margin-bottom:1rem">
      <div class="seg"><button class="btn small" data-script="h">${esc(t('kana.hira'))} あ</button>
        <button class="btn small" data-script="k" style="margin-inline-start:.3rem">${esc(t('kana.kata'))} ア</button></div>
      <div class="seg">${['basic', 'dakuten', 'yoon'].map((g, i) => `<button data-grp="${g}">${i + 1}. ${esc(t('kana.' + g))}</button>`).join('')}</div>
    </div>
    <div class="grid" style="grid-template-columns:minmax(0,1.6fr) minmax(260px,1fr);align-items:start" data-cols>
      <div class="card">
        <div class="kana-explain" data-explain data-gloss-letters></div>
        <div class="kana-grid" data-grid></div>
        <p class="small muted" style="margin-top:.8rem">🟩 ${esc(t('kana.mastery'))}</p>
      </div>
      <div class="card" data-gloss-letters><h3>💡 ${esc(t('kana.tips'))}</h3>
        ${['tip3', 'tip4', 'tip5', 'tip6'].map(k => `<div class="tip">${esc(t('kana.' + k))}</div>`).join('')}</div>
    </div>
    <section class="section" data-drills>
      <h2 class="section-title">🎯 ${esc(t('kana.drills'))}</h2>
      <div class="card flat" style="margin-bottom:1rem"><b>${esc(t('kana.rows'))}</b>
        <span class="spacer"></span><button class="btn secondary small" data-all>${esc(t('kana.all'))}</button>
        <button class="btn secondary small" data-none>${esc(t('kana.none'))}</button>
        <div class="row kpresets" data-presets></div>
        <div class="rowpick" style="margin-top:.6rem" data-rows></div>
        <div class="row klen"><b>${esc(t('kana.howMany'))}</b>
          <div class="seg" role="group" data-len><button type="button" data-l="quick"></button><button type="button" data-l="all"></button></div></div></div>
      <div class="game-grid">
        ${[['read', '👀'], ['find', '🔎'], ['listen', '🎧'], ['twins', '👯']].map(([k, ic], i) => `<button class="game-tile" data-d="${k}" style="animation:popIn .5s ${i * 80}ms var(--bounce) both"><span class="gi">${ic}</span><b>${esc(t('kana.d_' + k))}</b><small>${esc(t('kana.d_' + k + 'Sub'))}</small></button>`).join('')}
        <button class="game-tile" data-d="memory"><span class="gi">🃏</span><b>${esc(t('games.memory'))}</b><small>${esc(t('games.memorySub'))}</small></button>
        <button class="game-tile" data-d="rain"><span class="gi">🌧️</span><b>${esc(t('games.rain'))}</b><small>${esc(t('games.rainSub'))}</small></button>
      </div>
      <div data-stage style="margin-top:1.5rem"></div>
    </section>`;
  if (innerWidth < 760) app.querySelector('[data-cols]').style.gridTemplateColumns = '1fr';

  // --- chart ---
  // Switching script or group redraws only the chart (a running drill keeps going),
  // and updates the address without a page change.
  const grid = app.querySelector('[data-grid]');
  const drawChart = () => {
    let n = 0;
    grid.classList.toggle('yoon', group === 'yoon');
    grid.innerHTML = data[group].map(row => `<div class="rowlabel">${esc(row.id)}</div>${row[script].map((ch, i) => ch
      ? `<button class="kcell" style="--i:${n++}" data-ch="${ch}" data-r="${row.r[i]}" data-m="${store.kanaMastery(ch) ?? ''}"><span class="k" lang="ja">${ch}</span><span class="r">${row.r[i]}</span><span class="m"></span></button>`
      : '<span class="kcell empty"></span>').join('')}`).join('');
    grid.querySelectorAll('.kcell[data-ch]').forEach(b => b.onclick = () => openChar(b.dataset.ch, b.dataset.r));
    app.querySelectorAll('[data-grp]').forEach(b => b.classList.toggle('on', b.dataset.grp === group));
    app.querySelectorAll('[data-script]').forEach(b => b.classList.toggle('secondary', b.dataset.script !== script));
    history.replaceState(null, '', link(script, group));
    drawExplain();
  };
  // Explain each group before its chart: what the marks / small kana do, with examples you can tap.
  const explain = app.querySelector('[data-explain]');
  const drawExplain = () => {
    const k = s => (script === 'k' ? toKatakana(s) : s);
    const chip = ([ch, r]) => `<button type="button" class="kx" data-say="${k(BIG[ch] || ch)}"><span class="k" lang="ja">${k(ch)}</span><span class="r">${r}</span></button>`;
    explain.innerHTML = `<h3>${esc(t(`kana.ex_${group}T`))}</h3><p>${esc(t(`kana.ex_${group}`))}</p>
      <div class="kx-demos" dir="ltr">${DEMOS[group].map(row => `<div class="kx-row">${row.map(x => (typeof x === 'string' ? `<span class="op">${x}</span>` : chip(x))).join('')}</div>`).join('')}</div>
      ${t(`kana.ex_${group}Note`) !== `kana.ex_${group}Note` ? `<p class="small muted">${esc(t(`kana.ex_${group}Note`))}</p>` : ''}`;
    explain.querySelectorAll('.kx').forEach(b => b.onclick = () => speak(b.dataset.say, { btn: b }));
  };
  drawChart();
  app.querySelectorAll('[data-grp]').forEach(b => b.onclick = () => { group = b.dataset.grp; drawChart(); });
  app.querySelectorAll('[data-script]').forEach(b => b.onclick = () => {
    if (b.dataset.script === script) return;
    script = b.dataset.script; all = buildAll(); loadRows(); drawPresets(); drawLen(); drawChart();
  });

  // --- row picker ---
  let rows, chosen;
  const rowBox = app.querySelector('[data-rows]');
  function loadRows() { // row labels and the saved choice depend on the script
    rows = ['basic', 'dakuten', 'yoon'].flatMap(g => data[g].map(r => ({ id: `${g}:${r.id}`, label: r[script].find(Boolean) })));
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(ROW_KEY + script) || 'null'); } catch { /* blocked or corrupt */ }
    chosen = new Set(Array.isArray(saved) ? saved : data.basic.slice(0, 5).map(r => `basic:${r.id}`));
    if (rowBox.isConnected && typeof drawRows === 'function') drawRows();
  }
  const drawRows = () => {
    rowBox.innerHTML = rows.map(r => `<label><input type="checkbox" value="${r.id}" ${chosen.has(r.id) ? 'checked' : ''}><span lang="ja">${r.label}</span></label>`).join('');
    rowBox.querySelectorAll('input').forEach(i => i.onchange = () => { i.checked ? chosen.add(i.value) : chosen.delete(i.value); save(); drawLen(); });
  };
  const save = () => { try { localStorage.setItem(ROW_KEY + script, JSON.stringify([...chosen])); } catch { /* not saved */ } };
  app.querySelector('[data-all]').onclick = () => { chosen = new Set(rows.map(r => r.id)); save(); drawRows(); drawLen(); };
  app.querySelector('[data-none]').onclick = () => { chosen = new Set(); save(); drawRows(); drawLen(); };
  // quick picks: the 46 basic kana, + the ゛ ゜ ones, + the combinations (きゃ…)
  const presetBox = app.querySelector('[data-presets]');
  const PRESETS = [['basic', ['basic']], ['marks', ['basic', 'dakuten']], ['every', ['basic', 'dakuten', 'yoon']]];
  const drawPresets = () => {
    const k = s => (script === 'k' ? toKatakana(s) : s);
    const n = gs => all.filter(x => gs.includes(x.g)).length;
    presetBox.innerHTML = PRESETS.map(([id, gs]) => `<button type="button" class="chip kpreset" data-preset="${id}">${esc(t('kana.preset_' + id, { a: k('あ'), n: k('ん'), g: k('が'), p: k('ぱ'), ky: k('きゃ'), c: n(gs) }))}</button>`).join('');
    presetBox.querySelectorAll('[data-preset]').forEach(b => b.onclick = () => {
      const gs = PRESETS.find(([id]) => id === b.dataset.preset)[1];
      chosen = new Set(rows.filter(r => gs.includes(r.id.split(':')[0])).map(r => r.id));
      save(); drawRows(); drawLen();
    });
  };
  // how many questions: 15, or every kana in the chosen rows once
  let len = 'quick';
  try { len = localStorage.getItem(LEN_KEY) === 'all' ? 'all' : 'quick'; } catch { /* default */ }
  const lenBox = app.querySelector('[data-len]');
  const chosenKana = () => all.filter(k => chosen.has(`${k.g}:${k.row}`));
  const drawLen = () => {
    lenBox.querySelector('[data-l=quick]').textContent = t('kana.lenQuick');
    lenBox.querySelector('[data-l=all]').textContent = t('kana.lenAll', { n: chosenKana().length });
    lenBox.querySelectorAll('[data-l]').forEach(b => { b.classList.toggle('on', b.dataset.l === len); b.setAttribute('aria-pressed', b.dataset.l === len); });
  };
  lenBox.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { len = b.dataset.l; try { localStorage.setItem(LEN_KEY, len); } catch { /* not saved */ } drawLen(); });
  loadRows(); drawRows(); drawPresets(); drawLen();
  // One kana per reading (じ/ぢ and ず/づ sound the same), from the chosen rows.
  const byReading = list => { const seen = new Set(); return list.filter(k => !seen.has(k.r) && seen.add(k.r)); };
  const pool = () => {
    const p = byReading(all.filter(k => chosen.has(`${k.g}:${k.row}`)));
    if (p.length >= 4) return p;
    toast(t('kana.pickMore'));
    app.querySelector('[data-rows]')?.scrollIntoView({ behavior: smooth(), block: 'center' });
    return null;
  };

  // --- drills ---
  const stage = app.querySelector('[data-stage]');
  const record = (item, ok) => { if (item._ch) store.recordKana(item._ch, ok); };
  const startDrill = kind => {
    const P = kind === 'twins' ? all : pool();
    if (!P) return;
    cleanup?.();
    const twins = [...new Set(data.confusable[script].flat())].map(ch => all.find(k => k.ch === ch)).filter(Boolean);
    // "every kana": each chosen kana once, in random order. Reading drills can ask ぢ/づ too
    // (the answer is a romaji, so it stays unambiguous); the others use one kana per sound.
    const targets = kind === 'twins' ? sample(twins, Math.min(12, twins.length))
      : len === 'all' ? shuffle(kind === 'read' ? chosenKana() : P)
        : sample(P, Math.min(15, P.length));
    const items = targets.map(k => {
      if (kind === 'read') {
        const c = choices(k, P, 4, x => x.r);
        const q = t('quiz.whichRomaji');
        return { type: 'mc', prompt: { en: q, ar: q }, jp: k.ch, say: k.ch, options: c.options.map(o => ({ en: o.r, ar: o.r })), answer: c.answer, _ch: k.ch };
      }
      if (kind === 'twins') {
        const set = data.confusable[script].find(s => s.includes(k.ch));
        const opts = shuffle(set.map(ch => all.find(x => x.ch === ch)).filter(Boolean));
        while (opts.length < 3) { const extra = pick(all); if (!opts.includes(extra)) opts.push(extra); }
        const q = t('quiz.whichKana', { r: k.r });
        return { type: 'mc', prompt: { en: q, ar: q }, options: opts.map(o => o.ch), answer: opts.indexOf(k), _ch: k.ch };
      }
      const c = choices(k, P, 4, x => x.r); // distinct readings, so only one answer fits
      if (kind === 'listen') return { type: 'listen', say: k.ch, options: c.options.map(o => o.ch), answer: c.answer, _ch: k.ch };
      const q = t('quiz.whichKana', { r: k.r });
      return { type: 'mc', prompt: { en: q, ar: q }, options: c.options.map(o => o.ch), answer: c.answer, _ch: k.ch };
    });
    cleanup = runQuiz(stage, items, { xpEach: 2, onAnswer: record, again: () => startDrill(kind), onDone: res => { if (res.quit) stage.innerHTML = ''; refreshMastery(); } });
    stage.scrollIntoView({ behavior: smooth(), block: 'start' });
  };
  const refreshMastery = () => grid.querySelectorAll('.kcell[data-ch]').forEach(c => { c.dataset.m = store.kanaMastery(c.dataset.ch) ?? ''; });
  app.querySelectorAll('[data-d]').forEach(b => b.onclick = () => {
    const d = b.dataset.d;
    if (d === 'memory') {
      const P = pool(); if (!P) return;
      cleanup?.();
      cleanup = memoryGame(stage, { pairs: sample(P, 8).map(k => ({ a: k.ch, b: k.r, say: k.ch })) });
      stage.scrollIntoView({ behavior: smooth() });
    } else if (d === 'rain') {
      const P = pool(); if (!P) return;
      cleanup?.();
      cleanup = kanaRain(stage, { pool: P, onEnd: refreshMastery });
      stage.scrollIntoView({ behavior: smooth() });
    } else startDrill(d);
  });

  return () => cleanup?.();
}

async function openChar(ch, r) {
  const m = modal(`<div class="center">
    <div class="row" style="justify-content:center"><span class="jp-big" lang="ja">${ch}</span><span class="romaji" style="font-size:1.4rem">${esc(r)}</span>${speakBtn(ch)}</div>
    <div class="stroke-box" data-sb style="margin:1rem auto"></div>
    <p class="muted" data-n></p>
    <div class="row" style="justify-content:center"><button class="btn secondary small" data-replay>↻ ${esc(t('kana.replay'))}</button>
    <button class="btn small" data-close>✓</button></div></div>`);
  bindSpeak(m.el);
  speak(ch);
  const box = m.el.querySelector('[data-sb]');
  const play = async () => { const n = await playStrokes(box, ch); m.el.querySelector('[data-n]').textContent = n ? t('kana.strokes', { n }) : ''; };
  m.el.querySelector('[data-replay]').onclick = play;
  play();
}
