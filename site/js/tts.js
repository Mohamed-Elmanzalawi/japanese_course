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
      const parts = piecesOf(s)?.map(clipFor);
      if (parts?.length && parts.every(Boolean)) return play(parts);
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
