// Toasts, modals, XP pop-ups and confetti.
import { reducedMotion } from '../util.js';

export function toast(msg, { action, onAction, ms = 4000 } = {}) {
  const box = document.getElementById('toasts');
  const n = document.createElement('div');
  n.className = 'toast';
  n.innerHTML = `<span></span>`;
  n.firstChild.textContent = msg;
  if (action) {
    const b = document.createElement('button');
    b.textContent = action;
    b.onclick = () => { onAction?.(); n.remove(); };
    n.append(b);
  }
  box.append(n);
  if (ms) setTimeout(() => n.remove(), ms);
  return n;
}

const openModals = new Set();
/** Close every open pop-up (used when the learner moves to another page). */
export function closeAllModals() { [...openModals].forEach(close => close({ keepFocus: true })); }

export function modal(html, { onClose, dismissable = true } = {}) {
  const root = document.getElementById('modal-root');
  const opener = document.activeElement; // focus goes back here on close
  const back = document.createElement('div');
  back.className = 'modal-back';
  back.innerHTML = `<div class="modal" role="dialog" aria-modal="true" tabindex="-1">${html}</div>`;
  const dlg = back.firstElementChild;
  const title = dlg.querySelector('h1, h2, h3');
  if (title) { title.id ||= `dlg-${Date.now()}`; dlg.setAttribute('aria-labelledby', title.id); }
  let closed = false;
  const close = ({ keepFocus = false } = {}) => {
    if (closed) return; closed = true;
    openModals.delete(close);
    back.remove(); document.removeEventListener('keydown', onKey); onClose?.();
    if (!keepFocus && opener?.isConnected) opener.focus?.({ preventScroll: true });
  };
  openModals.add(close);
  const onKey = e => {
    if (e.key === 'Escape' && dismissable) return close();
    if (e.key !== 'Tab') return;
    // keep keyboard focus inside the dialog
    const f = [...dlg.querySelectorAll('button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled);
    if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dlg)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  if (dismissable) back.addEventListener('click', e => { if (e.target === back) close(); });
  document.addEventListener('keydown', onKey);
  root.append(back);
  back.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => close()));
  back.querySelector('button, a')?.focus();
  return { el: dlg, close: () => close() };
}

export function xpFloat(n, from) {
  const r = from?.getBoundingClientRect?.() || { left: innerWidth / 2, top: innerHeight / 2, width: 0 };
  const f = document.createElement('div');
  f.className = 'xp-float';
  f.textContent = `+${n} XP`;
  f.setAttribute('aria-hidden', 'true');
  f.style.left = `${r.left + r.width / 2 - 30}px`;
  f.style.top = `${r.top - 10}px`;
  document.body.append(f);
  setTimeout(() => f.remove(), 1200);
  const pill = document.getElementById('xp');
  pill?.classList.remove('bump'); void pill?.offsetWidth; pill?.classList.add('bump');
}

// ---- confetti (tiny canvas particle system) ----
let raf = 0;
export function confetti(amount = 140) {
  if (reducedMotion()) return;
  const c = document.getElementById('confetti');
  const ctx = c.getContext('2d');
  c.width = innerWidth * devicePixelRatio; c.height = innerHeight * devicePixelRatio;
  ctx.scale(devicePixelRatio, devicePixelRatio);
  const colors = ['#e8505b', '#ffc94a', '#13b5a5', '#3a86ff', '#7c5cff', '#ff8fab', '#2bb673'];
  const parts = Array.from({ length: amount }, () => ({
    x: innerWidth / 2 + (Math.random() - .5) * 200, y: innerHeight * .35,
    vx: (Math.random() - .5) * 14, vy: -Math.random() * 14 - 4,
    w: 6 + Math.random() * 6, h: 8 + Math.random() * 8,
    r: Math.random() * Math.PI, vr: (Math.random() - .5) * .3,
    c: colors[(Math.random() * colors.length) | 0], life: 0,
  }));
  cancelAnimationFrame(raf);
  const tick = () => {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    let alive = 0;
    for (const p of parts) {
      p.life++; p.vy += .35; p.vx *= .99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      if (p.y < innerHeight + 20) alive++;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
      ctx.fillStyle = p.c; ctx.globalAlpha = Math.max(0, 1 - p.life / 160);
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.life / 6)));
      ctx.restore();
    }
    if (alive && parts[0].life < 180) raf = requestAnimationFrame(tick);
    else { c.width = 0; c.height = 0; } // free the (large) bitmap when done
  };
  tick();
}

/** Falling sakura petals for celebratory moments. */
export function petals(n = 14) {
  if (reducedMotion()) return;
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.className = 'petal';
    p.style.left = `${Math.random() * 100}vw`;
    p.style.animationDuration = `${5 + Math.random() * 5}s`;
    p.style.animationDelay = `${Math.random() * 2}s`;
    document.body.append(p);
    setTimeout(() => p.remove(), 12000);
  }
}

export function ring(pct, size = 74) {
  const r = 30, C = 2 * Math.PI * r;
  return `<svg class="ring" viewBox="0 0 74 74" width="${size}" height="${size}" aria-label="${Math.round(pct * 100)}%">
    <circle class="bg" cx="37" cy="37" r="${r}"/>
    <circle class="fg" cx="37" cy="37" r="${r}" stroke-dasharray="${C}" stroke-dashoffset="${C}" data-target="${C * (1 - pct)}"/>
    <text x="37" y="43" text-anchor="middle">${Math.round(pct * 100)}%</text></svg>`;
}
/** Animate rings after insertion. */
export function animateRings(root) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    root.querySelectorAll('.ring .fg').forEach(c => { c.style.strokeDashoffset = c.dataset.target; });
  }));
}
