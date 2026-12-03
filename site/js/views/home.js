import { t } from '../i18n.js';
import { esc, L, getJSON, jp } from '../util.js';
import * as store from '../store.js';
import { heroArt } from '../components/scenes.js';
import { ring, animateRings } from '../components/ui.js';

export async function courseMap() {
  const idx = await getJSON('content/lessons/index.json');
  const firstOpen = idx.lessons.find(l => !store.lessonDone(l.id));
  const kanaStarted = Object.keys(store.get().kana).length > 20;
  let i = 0;
  const node = (href, cls, orb, title, sub) =>
    `<a class="map-node ${cls}" href="${href}" style="--i:${i++}"><span class="orb">${orb}</span><span class="label"><b>${title}</b><small>${sub}</small></span></a><div class="map-link"></div>`;
  let html = node('#/kana', kanaStarted ? 'done' : (!firstOpen || firstOpen.num === 0 ? 'current' : ''), `<span class="jp" style="font-weight:800">あ</span>`, esc(t('home.kanaTitle')), esc(t('home.kanaSub')));
  const basicsSeen = Object.keys(store.lesson('basics').tabs).length;
  html += node('#/basics', basicsSeen >= 4 ? 'done' : '', '🧭', esc(t('basics.title')), esc(t('basics.intro')).slice(0, 70) + '…');
  for (const l of idx.lessons) {
    const cls = store.lessonDone(l.id) ? 'done' : (l === firstOpen && kanaStarted ? 'current' : '');
    const pct = store.lessonPct(l.id);
    html += node(`#/lesson/${l.id}`, cls, l.emoji, `${esc(t('lesson.lesson', { n: l.num }))} · ${esc(L(l.title))}`,
      `${jp(l.jp)}${pct ? ` · ${Math.round(pct * 100)}%` : ''}`);
  }
  for (const s of idx.comingSoon) {
    html += node('#/', 'soon', s.emoji, `${esc(t('lesson.lesson', { n: s.num }))} · ${esc(L(s.title))}`, esc(t('home.soon')));
  }
  return { html: `<div class="map">${html.replace(/<div class="map-link"><\/div>$/, '')}</div>`, firstOpen };
}

export async function renderHome(app) {
  const s = store.get();
  const { html: map, firstOpen } = await courseMap();
  const due = store.srsDue().length;
  const floating = 'あいうえおかきくけこさしすアイウエオ日本語'.split('').slice(0, 14).map((c, i) =>
    `<span class="float-kana" aria-hidden="true" style="left:${(i * 37) % 95}%;top:${(i * 53) % 85}%;font-size:${1.4 + (i % 4) * .6}rem;animation-delay:${-i * .7}s">${c}</span>`).join('');
  app.innerHTML = `
    <section class="hero">
      ${floating}
      <div style="position:relative">
        <h1>${esc(t('home.hello'))} Nihongo Path <span class="jp" lang="ja">にほんごの みち</span></h1>
        <p>${esc(t('home.tagline'))}</p>
        <div class="row">
          ${firstOpen && Object.keys(s.kana).length > 20
            ? `<a class="btn" href="#/lesson/${firstOpen.id}">▶ ${esc(t('home.continue', { n: firstOpen.num }))}</a>`
            : `<a class="btn" href="#/kana">▶ ${esc(t('home.start'))}</a>`}
          ${due ? `<a class="btn secondary" href="#/review">🔁 ${esc(t('home.reviewBtn', { n: due }))}</a>` : ''}
        </div>
      </div>
      <div class="hero-art">${heroArt()}</div>
    </section>
    <div class="stats">
      <div class="stat"><span>${esc(t('home.level', { n: store.level() }))}</span><b>⭐ ${s.xp}</b><div class="xpbar"><i style="width:0" data-w="${store.levelProgress() * 100}%"></i></div></div>
      <div class="stat"><span>${esc(t('home.streak'))}</span><b>🔥 ${store.streak()}</b></div>
      <div class="stat"><span>${esc(t('home.words'))}</span><b>🧠 ${store.srsCount()}</b></div>
      <div class="stat"><span>${esc(t('home.due'))}</span><b>🔁 ${due}</b></div>
    </div>
    <h2 class="section-title">🗺️ ${esc(t('home.path'))}</h2>
    ${map}`;
  requestAnimationFrame(() => app.querySelectorAll('[data-w]').forEach(b => { b.style.width = b.dataset.w; }));
  animateRings(app);
}

export async function renderLessons(app) {
  const idx = await getJSON('content/lessons/index.json');
  app.innerHTML = `<h1>📚 ${esc(t('nav.lessons'))}</h1>
    <div class="grid grid-2">
      <a class="card card-link row" href="#/kana" style="animation:fadeUp .5s both">
        <span style="font-size:2.4rem" class="jp">あア</span>
        <div><b>${esc(t('home.kanaTitle'))}</b><br><small class="muted">${esc(t('home.kanaSub'))}</small></div></a>
      ${idx.lessons.map((l, i) => `
      <a class="card card-link row" href="#/lesson/${l.id}" style="animation:fadeUp .5s ${(i + 1) * 80}ms both">
        <span style="font-size:2.4rem">${l.emoji}</span>
        <div style="flex:1"><small class="muted">${esc(t('lesson.lesson', { n: l.num }))}</small><br><b>${esc(L(l.title))}</b><br>${jp(l.jp)}</div>
        ${ring(store.lessonPct(l.id), 58)}</a>`).join('')}
      ${idx.comingSoon.map(s => `<div class="card flat row" style="opacity:.55"><span style="font-size:2.4rem;filter:grayscale(1)">${s.emoji}</span>
        <div><small class="muted">${esc(t('lesson.lesson', { n: s.num }))} · ${esc(t('home.soon'))}</small><br><b>${esc(L(s.title))}</b></div></div>`).join('')}
    </div>`;
  animateRings(app);
}
