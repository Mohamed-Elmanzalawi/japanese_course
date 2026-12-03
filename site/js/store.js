// Learner progress, saved in localStorage. With an optional account (js/account.js) it is also
// copied to the learner's own record online; this file knows nothing about that.
const KEY = 'jc.progress.v1';
const DAY = 86400000;
const BOXES = [0, 1, 2, 4, 8, 16, 32]; // Leitner intervals in days

const blank = () => ({
  xp: 0,
  streak: { count: 0, last: null },
  lessons: {},      // l01: { tabs: {intro: true, ...}, best: 0.9 }
  kana: {},         // あ: { c: correct, a: attempts }
  srs: {},          // vocabId: { box, due }
  settings: { romaji: true, translation: true, slowVoice: false },
  hasBook: false,
});

// repair anything missing or of the wrong type (old, hand-edited or downloaded data)
function repair(raw) {
  const st = Object.assign(blank(), raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {});
  const b = blank();
  for (const k of Object.keys(b)) {
    if (typeof st[k] !== typeof b[k] || (b[k] && typeof b[k] === 'object' && (!st[k] || Array.isArray(st[k])))) st[k] = b[k];
  }
  st.settings = Object.assign(b.settings, st.settings);
  st.streak = Object.assign(b.streak, st.streak);
  return st;
}
let state;
try { state = repair(JSON.parse(localStorage.getItem(KEY) || '{}')); }
catch { state = blank(); }

const listeners = new Set();
export const onChange = fn => listeners.add(fn);
let saveFailed = false;
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch {
    // storage blocked or full: keep going in memory, and say so once
    if (!saveFailed) { saveFailed = true; dispatchEvent(new Event('jc:storage-failed')); }
  }
  listeners.forEach(fn => { try { fn(state); } catch (e) { console.error(e); } });
}
export const get = () => state;

// Days follow the learner's own calendar (not UTC), so the streak changes at local midnight.
const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => dayKey(new Date());
const yesterday = () => { const d = new Date(); return dayKey(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1)); };

export function addXP(n) {
  state.xp += n;
  const t = today();
  if (state.streak.last !== t) {
    state.streak.count = state.streak.last === yesterday() ? state.streak.count + 1 : 1;
    state.streak.last = t;
  }
  save();
}
export function streak() {
  return [today(), yesterday()].includes(state.streak.last) ? state.streak.count : 0;
}
export const level = () => Math.floor(state.xp / 200) + 1;
export const levelProgress = () => (state.xp % 200) / 200;

export function lesson(id) {
  return state.lessons[id] ||= { tabs: {}, best: 0 };
}
export function markTab(id, tab) {
  const l = lesson(id);
  if (!l.tabs[tab]) { l.tabs[tab] = true; save(); return true; }
  return false;
}
export function recordQuiz(id, ratio) {
  const l = lesson(id);
  l.best = Math.max(l.best || 0, ratio);
  if (ratio >= 0.8) l.tabs.quiz = true;
  save();
}
export const lessonDone = id => (state.lessons[id]?.best || 0) >= 0.8;
export const TABS = ['intro', 'vocab', 'grammar', 'practice', 'quiz', 'games'];
export const lessonPct = id => TABS.filter(t => state.lessons[id]?.tabs?.[t]).length / TABS.length;

export function recordKana(ch, ok) {
  const k = state.kana[ch] ||= { c: 0, a: 0 };
  k.a++; if (ok) k.c++;
  save();
}
/** 0..3 mastery level for the kana heat-map, or null if never practised. */
export function kanaMastery(ch) {
  const k = state.kana[ch];
  if (!k || !k.a) return null;
  const r = k.c / k.a;
  if (k.c >= 5 && r >= .9) return 3;
  if (k.c >= 3 && r >= .75) return 2;
  if (r >= .5) return 1;
  return 0;
}

// ---- spaced repetition ----
export function srsSeen(id) {
  if (!state.srs[id]) { state.srs[id] = { box: 0, due: Date.now() }; save(); }
}
export function srsGrade(id, ok) {
  const s = state.srs[id] ||= { box: 0, due: Date.now() };
  s.box = ok ? Math.min(s.box + 1, BOXES.length - 1) : 0;
  s.due = Date.now() + BOXES[s.box] * DAY;
  save();
}
export const srsDue = () => Object.entries(state.srs).filter(([, s]) => s.due <= Date.now()).map(([id]) => id);
export const srsCount = () => Object.keys(state.srs).length;

export function setting(k, v) {
  if (v === undefined) return state.settings[k];
  state.settings[k] = v; save();
}
export function setHasBook() { state.hasBook = true; save(); }
export function resetAll() { state = blank(); save(); }
/** Replace all progress (used by account sync after merging with the saved copy). */
export function replaceAll(next) { state = repair(next); save(); }
/** Combine two copies of progress without losing anything either one has. */
export function merge(a, b) {
  a = repair(structuredClone(a)); b = repair(structuredClone(b));
  const out = a;
  out.xp = Math.max(a.xp, b.xp);
  if ((b.streak.last || '') > (a.streak.last || '') || (b.streak.last === a.streak.last && b.streak.count > a.streak.count)) out.streak = b.streak;
  for (const [id, l] of Object.entries(b.lessons)) {
    const m = out.lessons[id] ||= { tabs: {}, best: 0 };
    m.tabs = { ...(m.tabs || {}), ...(l?.tabs || {}) };
    m.best = Math.max(m.best || 0, l?.best || 0);
  }
  for (const [ch, k] of Object.entries(b.kana)) if (!out.kana[ch] || (k?.a || 0) > (out.kana[ch].a || 0)) out.kana[ch] = k;
  for (const [id, r] of Object.entries(b.srs)) if (!out.srs[id] || (r?.due || 0) > (out.srs[id].due || 0)) out.srs[id] = r;
  out.hasBook = a.hasBook || b.hasBook;
  return out; // settings stay as they are on this device
}
