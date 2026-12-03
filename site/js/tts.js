// Japanese audio. Plays pre-recorded natural-voice clips (site/audio, made by
// scripts/build_audio.py with VOICEVOX). Anything without a clip falls back to
// the browser's built-in text-to-speech.
import { setting } from './store.js';
import { toast } from './components/ui.js';
import { t } from './i18n.js';
import { piecesOf } from './numbers.js';

const synth = window.speechSynthesis;
let voice = null;
let warned = false;

// ---------- recorded clips ----------
// index.json: { voices: { narrator: "VOICEVOX:…", yui: "VOICEVOX:…" }, clips: { narrator: { text: file }, yui: {…} } }
let clips = {};
let credits = [];
let loaded = false;
const ready = fetch('audio/index.json', { cache: 'no-cache' })
  .then(r => (r.ok ? r.json() : {}))
  .then(d => {
    const c = d.clips || {};
    // older single-voice format: { text: file }
    clips = Object.values(c).some(v => typeof v === 'string') ? { narrator: c } : c;
    credits = [...new Set(Object.values(d.voices || {}).concat(d.credit ? [d.credit] : []))];
  })
  .catch(() => {})
  .finally(() => { loaded = true; });
/** List of voice credits, e.g. ["VOICEVOX:冥鳴ひまり", …] */
export const voiceCredits = async () => { await ready; return credits; };

// Clips are played straight from their URL (the service worker caches them), so
// play() runs inside the learner's tap, which iPhones require for audio.
const player = new Audio();
player.preload = 'auto';

const norm = text => String(text).replace(/[＿_]+/g, '、').trim();

// ---------- joined pieces (numbers, times) ----------
// A plain <audio> leaves a gap between clips, and each clip has a little silence at both ends.
// Pieces are decoded with Web Audio instead, trimmed to the voice, and scheduled back to back.
const JOIN_GAP = 0.03; // seconds between pieces
let ctx = null;
const decoded = new Map(); // file → Promise<{ buf, from, to }>
function audioCtx() {
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return null;
  try {
    // iPhone: let Web Audio play with the ring/silent switch on, like the <audio> clips do
    if (navigator.audioSession && navigator.audioSession.type !== 'playback') navigator.audioSession.type = 'playback';
    ctx ||= new C();
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  } catch { return null; }
  return ctx;
}
// where the voice starts and ends in a clip (the rest is silence or encoder padding)
function voiced(buf) {
  const d = buf.getChannelData(0), win = Math.max(1, Math.round(buf.sampleRate * 0.005)), loud = 0.008;
  let first = -1, last = -1;
  for (let i = 0; i + win <= d.length; i += win) {
    let peak = 0;
    for (let j = i; j < i + win; j++) { const v = d[j] < 0 ? -d[j] : d[j]; if (v > peak) peak = v; }
    if (peak > loud) { if (first < 0) first = i; last = i + win; }
  }
  if (first < 0) return { from: 0, to: buf.duration };
  return { from: Math.max(0, first - 2 * win) / buf.sampleRate, to: Math.min(d.length, last + 4 * win) / buf.sampleRate };
}
function loadPiece(c, file) {
  if (!decoded.has(file)) {
    const p = fetch(`audio/${file}`)
      .then(r => { if (!r.ok) throw new Error(`clip ${r.status}`); return r.arrayBuffer(); })
      .then(b => new Promise((ok, bad) => c.decodeAudioData(b, ok, bad))) // callback form: older Safari
      .then(buf => ({ buf, ...voiced(buf) }));
    p.catch(() => decoded.delete(file));
    decoded.set(file, p);
  }
  return decoded.get(file);
}
/** Play files back to back; returns a stop function, or null if Web Audio isn't available. */
function playJoined(files, done, fail) {
  const c = audioCtx();
  if (!c) return null;
  let stopped = false;
  const nodes = [];
  Promise.all(files.map(f => loadPiece(c, f))).then(parts => {
    if (stopped) return;
    let at = c.currentTime + 0.03;
    parts.forEach((p, i) => {
      const src = c.createBufferSource();
      src.buffer = p.buf;
      src.connect(c.destination);
      src.start(at, p.from, p.to - p.from);
      if (i === parts.length - 1) src.onended = () => { if (!stopped) done(); };
      nodes.push(src);
      at += p.to - p.from + JOIN_GAP;
    });
  }).catch(() => { if (!stopped) fail(); });
  return () => { stopped = true; nodes.forEach(n => { try { n.stop(); } catch { /* not started */ } }); };
}

let stopCurrent = null;
export function stopSpeech() {
  stopCurrent?.();
  stopCurrent = null;
  synth?.cancel();
}

// ---------- browser voice fallback ----------
function pickVoice() {
  if (!synth) return null;
  const vs = synth.getVoices().filter(v => /^ja(-|_|$)/i.test(v.lang));
  const rank = v => (/natural|online|google|enhanced|premium|siri|kyoko|otoya|o-ren|nanami|haruka/i.test(v.name) ? 0 : 1);
  vs.sort((a, b) => rank(a) - rank(b));
  return vs[0] || null;
}
if (synth) {
  voice = pickVoice();
  synth.addEventListener?.('voiceschanged', () => { voice = pickVoice(); });
}

function speakSynth(text, rate, done) {
  if (!synth) { warn(); return done(); }
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'ja-JP';
  if (!voice) voice = pickVoice();
  if (voice) u.voice = voice; else warn();
  u.rate = rate;
  u.onend = done; u.onerror = done;
  synth.speak(u);
  setTimeout(done, Math.max(8000, (text.length * 350) / rate)); // safety net if onend never fires
}

function warn() {
  if (warned) return;
  warned = true;
  setTimeout(() => { if (!pickVoice()) toast(t('tts.noVoice'), { ms: 9000 }); }, 600);
}

/**
 * Speak Japanese text. Resolves when finished.
 * rate: 0.55 = slow … 0.9 = normal (browser-voice scale).
 * speed: extra multiplier, e.g. 0.85 for grammar example sentences.
 */
export const SENTENCE_SPEED = 0.85; // grammar examples: a little slower than natural
export function speak(text, { rate, btn, voice, speed = 1 } = {}) {
  return new Promise(resolve => {
    stopSpeech();
    const s = norm(text);
    const r = (rate ?? (setting('slowVoice') ? 0.6 : 0.9)) * speed;
    let finished = false, guard = 0;
    const done = () => {
      if (finished) return;
      finished = true; clearTimeout(guard);
      player.onended = player.onerror = player.onloadedmetadata = null;
      btn?.classList.remove('playing'); resolve();
    };
    const fallback = () => { if (!finished) { clearTimeout(guard); speakSynth(s, r, done); } };
    btn?.classList.add('playing');
    // the character's own voice first, then the narrator's recording of the same text
    const clipFor = x => clips[voice || 'narrator']?.[x] || clips.narrator?.[x];
    const play = (files, i = 0) => {
      if (finished) return;
      clearTimeout(guard);
      player.src = `audio/${files[i]}`;
      // Clips are recorded at natural speed; slow them down for "slow" playback.
      player.defaultPlaybackRate = player.playbackRate = Math.min(1, Math.max(0.5, r / 0.9));
      player.preservesPitch = true;
      player.onended = i + 1 < files.length ? () => play(files, i + 1) : done;
      player.onerror = fallback; // missing clip or offline: use the browser voice
      // never hang "Play all" on a stalled clip
      guard = setTimeout(done, 15000);
      player.onloadedmetadata = () => { clearTimeout(guard); guard = setTimeout(done, (player.duration / player.playbackRate) * 1000 + 3000); };
      stopCurrent = () => { player.pause(); done(); };
      player.play()?.catch?.(e => { if (e?.name !== 'AbortError') fallback(); });
    };
    const go = () => {
      if (finished) return;
      const file = clipFor(s);
      if (file) return play([file]);
      // a number or time without its own recording: play its recorded pieces in a row
      const parts = (piecesOf(s) || []).map(way => way.map(clipFor)).find(way => way.every(Boolean));
      if (parts) {
        const rate = Math.min(1, Math.max(0.5, r / 0.9));
        // at normal speed, join them seamlessly; slowed down, <audio> keeps the pitch right
        const stop = rate > 0.99 && playJoined(parts, done, () => play(parts));
        if (stop) {
          guard = setTimeout(done, 20000);
          stopCurrent = () => { stop(); done(); };
          return;
        }
        return play(parts);
      }
      speakSynth(s, r, done);
    };
    if (loaded) go(); else ready.then(go); // normally already loaded: play right inside the tap
  });
}

export const ttsAvailable = () => !!synth || Object.keys(clips).length > 0;

/** Wire every [data-say] button inside root to speak its text. */
export function bindSpeak(root) {
  root.querySelectorAll('[data-say]').forEach(b => {
    if (b._spk) return;
    b._spk = true;
    b.addEventListener('click', e => { e.stopPropagation(); speak(b.dataset.say, { btn: b, voice: b.dataset.voice, speed: +b.dataset.speed || 1 }); });
  });
}
export const speakBtn = (text, label = '🔊', voice = '', speed = 1) =>
  `<button class="speak" type="button" data-say="${String(text).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"${voice ? ` data-voice="${voice}"` : ''}${speed !== 1 ? ` data-speed="${speed}"` : ''} aria-label="${t('tts.play').replace(/"/g, '&quot;')}">${label}</button>`;
