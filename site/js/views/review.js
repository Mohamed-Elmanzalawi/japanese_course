// Spaced-repetition review across all lessons' vocabulary.
import { t } from '../i18n.js';
import { esc, L, jp, ruby, getJSON, shuffle } from '../util.js';
import * as store from '../store.js';
import { speak, speakBtn, bindSpeak } from '../tts.js';
import { confetti, xpFloat } from '../components/ui.js';

async function allVocab() {
  const idx = await getJSON('content/lessons/index.json');
  const lessons = await Promise.all(idx.lessons.map(l => getJSON(`content/lessons/${l.id}.json`)));
  const map = new Map();
  lessons.forEach(l => l.vocab.forEach(v => map.set(v.id, v)));
  return map;
}

export async function renderReview(app) {
  const vocab = await allVocab();
  const due = shuffle(store.srsDue().filter(id => vocab.has(id))).slice(0, 30);
  const total = store.srsCount();
  if (!due.length) {
    app.innerHTML = `<h1>🔁 ${esc(t('review.title'))}</h1><div class="card empty-state"><span class="big">${total ? '🌸' : '🌱'}</span>
      <p><b>${esc(t(total ? 'review.none' : 'review.noWords'))}</b></p><p class="muted">${esc(t('review.intro'))}</p>
      <a class="btn" href="#/lessons">${esc(t('nav.lessons'))}</a></div>`;
    return;
  }
  app.innerHTML = `<h1>🔁 ${esc(t('review.title'))}</h1><p class="muted">${esc(t('review.intro'))}</p>
    <div class="card center" style="max-width:520px;margin:2rem auto"><div style="font-size:3rem">🧠</div>
    <button class="btn" data-go>${esc(t('review.start', { n: due.length }))}</button></div>`;
  app.querySelector('[data-go]').onclick = () => session(app, due.map(id => vocab.get(id)));
}

function session(app, words) {
  let i = 0;
  document.body.dataset.busy = '1';
  const show = () => {
    if (i >= words.length) {
      document.body.dataset.busy = '';
      confetti();
      app.innerHTML = `<div class="card result"><div style="font-size:3.5rem">🌸</div><h2>${esc(t('review.done'))}</h2>
        <a class="btn" href="#/">${esc(t('nav.home'))}</a></div>`;
      return;
    }
    const v = words[i];
    app.innerHTML = `<div class="qwrap"><div class="qtop"><div class="qprogress"><i style="width:${(i / words.length) * 100}%"></i></div><b>${i + 1}/${words.length}</b></div>
      <div class="card qcard center">
        <div class="flash-emoji">${v.emoji || ''}</div>
        <div class="flash-word" lang="ja">${ruby(v.jp)}</div>
        ${speakBtn(v.kana)}
        <div data-ans class="hidden" style="margin-top:1rem">
          ${v.jp !== v.kana ? `<div>${jp(v.kana)}</div>` : ''}<div class="romaji">${esc(v.romaji)}</div>
          <div class="flash-meaning">${esc(L(v))}</div>
        </div>
        <div class="row" style="justify-content:center;margin-top:1.2rem" data-btns>
          <button class="btn secondary" data-show>${esc(t('review.show'))}</button>
        </div></div></div>`;
    bindSpeak(app);
    speak(v.kana);
    app.querySelector('[data-show]').onclick = () => {
      app.querySelector('[data-ans]').classList.remove('hidden');
      app.querySelector('[data-btns]').innerHTML = `<button class="btn secondary" data-no>😅 ${esc(t('review.forgot'))}</button><button class="btn teal" data-yes>😊 ${esc(t('review.knew'))}</button>`;
      // grade once per card, even on a double click
      const lock = () => app.querySelectorAll('[data-btns] button').forEach(b => { b.disabled = true; });
      app.querySelector('[data-no]').onclick = () => { lock(); store.srsGrade(v.id, false); i++; show(); };
      app.querySelector('[data-yes]').onclick = e => { lock(); store.srsGrade(v.id, true); store.addXP(3); xpFloat(3, e.target); i++; setTimeout(show, 250); };
    };
  };
  show();
  return () => { document.body.dataset.busy = ''; };
}
