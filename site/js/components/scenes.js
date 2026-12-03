// Original animated SVG scenes for each lesson theme. Characters (Yui, Omar,
// Lina, Ken) are this site's own simple designs.

const skin1 = '#ffd9b8', skin2 = '#e0a77a', skin3 = '#c98b5e';

function person({ x, y, s = 1, skin = skin1, hair = '#2b2b3a', top = '#ff8fab', style = 'bob', wave = false, bow = false, flip = false }) {
  const hairShape = {
    bob: `<path d="M-26,-6 C-30,-44 30,-44 26,-6 L26,8 L18,8 L18,-12 L-18,-12 L-18,8 L-26,8 Z" fill="${hair}"/>`,
    short: `<path d="M-24,-12 C-24,-42 24,-42 24,-12 C14,-24 -10,-26 -24,-12 Z" fill="${hair}"/>`,
    curly: `<g fill="${hair}"><circle cx="-16" cy="-24" r="10"/><circle cx="0" cy="-30" r="11"/><circle cx="16" cy="-24" r="10"/><circle cx="-22" cy="-12" r="6"/><circle cx="22" cy="-12" r="6"/></g>`,
    hijab: `<path d="M-30,10 C-34,-46 34,-46 30,10 C30,30 -30,30 -30,10 Z" fill="${hair}"/>`,
    spiky: `<path d="M-24,-10 L-20,-34 L-10,-24 L-2,-40 L6,-26 L16,-38 L18,-22 L26,-28 L24,-10 Z" fill="${hair}"/>`,
  }[style];
  const arm = wave
    ? `<g class="anim-wave"><path d="M22,40 L44,8" stroke="${top}" stroke-width="12" stroke-linecap="round"/><circle cx="46" cy="4" r="8" fill="${skin}"/></g>`
    : `<path d="M22,40 L30,74" stroke="${top}" stroke-width="12" stroke-linecap="round"/>`;
  return `<g transform="translate(${x},${y}) scale(${flip ? -s : s},${s})">
    <g class="${bow ? 'anim-bow' : ''}">
      <rect x="-24" y="28" width="48" height="56" rx="20" fill="${top}"/>
      <path d="M-22,40 L-30,74" stroke="${top}" stroke-width="12" stroke-linecap="round"/>
      ${arm}
      ${style === 'hijab' ? hairShape : ''}
      <circle cx="0" cy="0" r="24" fill="${skin}"/>
      ${style !== 'hijab' ? hairShape : ''}
      <g class="anim-blink"><circle cx="-8" cy="2" r="2.8" fill="#2b2b3a"/><circle cx="8" cy="2" r="2.8" fill="#2b2b3a"/></g>
      <circle cx="-14" cy="10" r="4" fill="#ff8fab" opacity=".45"/><circle cx="14" cy="10" r="4" fill="#ff8fab" opacity=".45"/>
      <path d="M-6,12 Q0,18 6,12" stroke="#2b2b3a" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    </g>
    <rect x="-18" y="82" width="12" height="26" rx="5" fill="#3d4466"/><rect x="6" y="82" width="12" height="26" rx="5" fill="#3d4466"/>
  </g>`;
}

const bubble = (x, y, text, delay = 0) => `<g transform="translate(${x},${y})"><g style="animation: popIn .6s ${delay}s var(--bounce) both; transform-box: fill-box; transform-origin: 50% 100%">
  <g class="anim-bob"><rect x="-52" y="-24" width="104" height="40" rx="18" fill="#fff" stroke="#ece3d8" stroke-width="2"/>
  <path d="M-8,16 L0,28 L8,16 Z" fill="#fff"/><text x="0" y="3" text-anchor="middle" font-size="16" font-family="Noto Sans JP" font-weight="700" fill="#1f2a44">${text}</text></g></g></g>`;

const cloud = (x, y, s = 1) => `<g transform="translate(${x},${y}) scale(${s})"><g class="anim-drift" fill="#fff" opacity=".9"><circle cx="0" cy="0" r="16"/><circle cx="18" cy="-8" r="20"/><circle cx="40" cy="0" r="15"/><rect x="0" y="0" width="40" height="15"/></g></g>`;

const sakura = (x, y) => `<g transform="translate(${x},${y})">
  <rect x="-6" y="0" width="12" height="80" rx="5" fill="#8a5a44"/>
  <g class="anim-bob"><circle cx="0" cy="-10" r="40" fill="#ffc0cf"/><circle cx="-30" cy="6" r="26" fill="#ffd3de"/><circle cx="30" cy="4" r="28" fill="#ffb3c6"/></g></g>`;

const SCENES = {
  greet: () => `
    <rect width="600" height="260" fill="url(#sky)"/>
    <circle cx="520" cy="60" r="30" fill="#ffd36b" class="anim-bob"/>
    ${cloud(60, 50)}${cloud(300, 40, .8)}
    <rect y="210" width="600" height="50" fill="#bfe8c9"/>
    <g transform="translate(300,120)"><rect x="-70" y="-10" width="140" height="12" rx="4" fill="#e8505b"/><rect x="-82" y="-26" width="164" height="14" rx="6" fill="#e8505b"/>
      <rect x="-58" y="-10" width="12" height="100" fill="#e8505b"/><rect x="46" y="-10" width="12" height="100" fill="#e8505b"/><rect x="-6" y="-12" width="12" height="16" fill="#c93a46"/></g>
    ${person({ x: 170, y: 120, top: '#ff8fab', style: 'bob', bow: true })}
    ${person({ x: 430, y: 120, skin: skin2, top: '#3a86ff', style: 'curly', wave: true, flip: true })}
    ${bubble(170, 50, 'こんにちは！', .3)}${bubble(430, 50, 'おはよう！', .9)}`,
  campus: () => `
    <rect width="600" height="260" fill="url(#sky)"/>
    ${cloud(420, 40)}${cloud(80, 60, .7)}
    <g transform="translate(300,60)"><rect x="-120" y="0" width="240" height="150" fill="#f6efe6" stroke="#e0d4c4" stroke-width="3"/>
      <polygon points="-135,0 0,-45 135,0" fill="#e8505b"/>
      ${[-90, -45, 0, 45, 90].map(x => `<rect x="${x - 14}" y="30" width="28" height="34" rx="4" fill="#bfe1ff"/>`).join('')}
      <rect x="-20" y="100" width="40" height="50" fill="#8a5a44"/>
      <circle cx="0" cy="-14" r="12" fill="#fff" stroke="#1f2a44" stroke-width="2"/><path d="M0,-14 L0,-22 M0,-14 L6,-12" stroke="#1f2a44" stroke-width="2" class="anim-drift"/></g>
    <rect y="210" width="600" height="50" fill="#bfe8c9"/>
    ${sakura(60, 130)}${sakura(545, 135)}
    ${person({ x: 175, y: 120, top: '#ff8fab', style: 'bob' })}
    ${person({ x: 425, y: 120, skin: skin2, top: '#3a86ff', style: 'curly', wave: true, flip: true })}
    ${bubble(175, 50, 'はじめまして', .3)}${bubble(425, 50, 'よろしく！', .9)}`,
  shop: () => `
    <rect width="600" height="260" fill="#fff2df"/>
    <rect x="40" y="30" width="520" height="40" fill="#e8505b"/>
    ${Array.from({ length: 13 }, (_, i) => `<path d="M${40 + i * 40},70 q20,22 40,0" fill="${i % 2 ? '#fff' : '#e8505b'}"/>`).join('')}
    <text x="300" y="58" text-anchor="middle" font-family="Noto Sans JP" font-weight="800" font-size="22" fill="#fff">ミニショップ</text>
    <rect x="60" y="150" width="480" height="70" rx="10" fill="#c8956d"/>
    <g class="anim-swing"><line x1="140" y1="70" x2="140" y2="96" stroke="#8a5a44" stroke-width="2"/><rect x="112" y="96" width="56" height="30" rx="6" fill="#fff" stroke="#e8505b" stroke-width="2"/><text x="140" y="117" text-anchor="middle" font-weight="900" font-size="14" fill="#e8505b">¥500</text></g>
    <g class="anim-swing" style="animation-delay:-1s"><line x1="460" y1="70" x2="460" y2="96" stroke="#8a5a44" stroke-width="2"/><rect x="426" y="96" width="68" height="30" rx="6" fill="#fff" stroke="#e8505b" stroke-width="2"/><text x="460" y="117" text-anchor="middle" font-weight="900" font-size="14" fill="#e8505b">¥3,000</text></g>
    <text x="230" y="146" font-size="34" class="anim-bob">🍙</text><text x="300" y="146" font-size="34" class="anim-bob" style="animation-delay:-.7s">☕</text><text x="370" y="146" font-size="34" class="anim-bob" style="animation-delay:-1.4s">⌚</text>
    <path d="M298,118 q-4,-10 0,-18 M306,118 q-4,-10 0,-18" stroke="#c8b8a6" stroke-width="2" fill="none" class="anim-steam"/>
    ${person({ x: 120, y: 140, s: .85, top: '#13b5a5', style: 'spiky' })}
    ${person({ x: 490, y: 140, s: .85, skin: skin2, top: '#3a86ff', style: 'curly', flip: true })}
    ${bubble(490, 82, 'いくらですか', .6)}`,
  plans: () => `
    <rect width="600" height="260" fill="#2a2f5a"/>
    ${Array.from({ length: 18 }, (_, i) => `<circle cx="${(i * 97) % 600}" cy="${(i * 53) % 120 + 10}" r="${1 + (i % 3)}" fill="#fff" class="anim-blink" style="animation-delay:${i * .3}s"/>`).join('')}
    <circle cx="520" cy="50" r="24" fill="#ffe9a8"/><circle cx="530" cy="44" r="22" fill="#2a2f5a"/>
    <g transform="translate(300,40)"><rect x="-110" y="0" width="220" height="120" rx="8" fill="#1f2340" stroke="#ffc94a" stroke-width="4"/>
      <text x="0" y="56" text-anchor="middle" font-family="Noto Sans JP" font-weight="800" font-size="26" fill="#ffc94a">えいがかん</text>
      <text x="0" y="90" text-anchor="middle" font-size="26">🎬 🍿</text>
      ${Array.from({ length: 10 }, (_, i) => `<circle cx="${-100 + i * 22}" cy="0" r="4" fill="#ffc94a" class="anim-blink" style="animation-delay:${i * .2}s"/>`).join('')}</g>
    <rect y="210" width="600" height="50" fill="#3b3f6e"/>
    ${person({ x: 140, y: 120, skin: skin3, top: '#13b5a5', hair: '#7c5cff', style: 'hijab', wave: true })}
    ${person({ x: 460, y: 120, skin: skin2, top: '#3a86ff', style: 'curly', flip: true })}
    ${bubble(140, 50, 'みませんか？', .3)}${bubble(460, 50, 'いいですね！', 1)}`,
};

export function scene(name) {
  const body = (SCENES[name] || SCENES.greet)();
  return `<div class="scene"><svg viewBox="0 0 600 260" role="img" aria-hidden="true" direction="ltr" style="direction:ltr">
    <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfeaff"/><stop offset="1" stop-color="#fff4e3"/></linearGradient></defs>
    ${body}</svg></div>`;
}

/** Hero illustration for the home page. */
export function heroArt() {
  return `<svg viewBox="0 0 320 260" style="width:100%;height:100%" aria-hidden="true">
    <circle cx="160" cy="130" r="110" fill="#fff" opacity=".6"/>
    <circle cx="160" cy="130" r="80" fill="#e8505b" opacity=".9" class="anim-bob"/>
    <g transform="translate(160,170)">
      <rect x="-90" y="-62" width="180" height="12" rx="4" fill="#1f2a44"/><rect x="-100" y="-78" width="200" height="14" rx="6" fill="#1f2a44"/>
      <rect x="-70" y="-62" width="12" height="90" fill="#1f2a44"/><rect x="58" y="-62" width="12" height="90" fill="#1f2a44"/></g>
    ${person({ x: 110, y: 160, s: .7, top: '#ffc94a', style: 'bob', wave: true })}
    ${person({ x: 210, y: 160, s: .7, skin: skin2, top: '#3a86ff', style: 'curly', bow: true, flip: true })}
    <text x="40" y="60" font-family="Noto Sans JP" font-weight="800" font-size="34" fill="#7c5cff" class="anim-bob">あ</text>
    <text x="260" y="70" font-family="Noto Sans JP" font-weight="800" font-size="30" fill="#13b5a5" class="anim-bob" style="animation-delay:-1s">カ</text>
    <text x="270" y="220" font-family="Noto Sans JP" font-weight="800" font-size="28" fill="#ff8a3d" class="anim-bob" style="animation-delay:-2s">日</text>
  </svg>`;
}

export const BOOK_SVG = `<svg class="book-art" viewBox="0 0 120 120" aria-hidden="true">
  <rect x="20" y="16" width="80" height="96" rx="8" fill="#e8505b"/><rect x="20" y="16" width="14" height="96" rx="6" fill="#c93a46"/>
  <rect x="42" y="34" width="46" height="26" rx="4" fill="#fff"/><text x="65" y="53" text-anchor="middle" font-family="Noto Sans JP" font-weight="800" font-size="16" fill="#e8505b">日本語</text>
  <circle cx="65" cy="86" r="10" fill="#ffc94a"/><path d="M98,24 l10,-10 M102,34 l14,-4 M96,14 l2,-12" stroke="#ffc94a" stroke-width="4" stroke-linecap="round"/></svg>`;
