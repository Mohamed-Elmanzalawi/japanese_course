// Animated stroke order for a kana, using KanjiVG path data.
import { getJSON, reducedMotion } from '../util.js';

let data = null;
const load = async () => (data ||= (await getJSON('assets/kana-strokes.json')).strokes);

/** Draw `ch` into `box` and animate its strokes. Returns stroke count. */
export async function playStrokes(box, ch) {
  const strokes = (await load())[ch];
  if (!strokes) {
    box.innerHTML = `<div style="display:grid;place-items:center;height:100%;font-family:var(--font-jp);font-size:7rem">${ch}</div>`;
    return 0;
  }
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 109 109');
  svg.setAttribute('width', '100%'); svg.setAttribute('height', '100%');
  const ghost = document.createElementNS(NS, 'g');
  const ink = document.createElementNS(NS, 'g');
  svg.append(ghost, ink);
  box.innerHTML = ''; box.append(svg);
  let delay = 0;
  strokes.forEach((d, i) => {
    const g = document.createElementNS(NS, 'path');
    g.setAttribute('d', d); g.setAttribute('class', 'ghost'); ghost.append(g);
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', d); ink.append(p);
    const len = p.getTotalLength();
    const dur = Math.max(350, len * 9);
    p.style.strokeDasharray = len; p.style.strokeDashoffset = len;
    if (reducedMotion()) { p.style.strokeDashoffset = 0; }
    else p.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: dur, delay, fill: 'forwards', easing: 'ease-in-out' });
    // stroke number at the start of each stroke
    const start = p.getPointAtLength(0);
    const n = document.createElementNS(NS, 'text');
    n.setAttribute('x', start.x - 6); n.setAttribute('y', start.y - 2); n.textContent = i + 1;
    n.style.opacity = 0;
    n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay, fill: 'forwards' });
    ink.append(n);
    delay += dur + 180;
  });
  return strokes.length;
}
