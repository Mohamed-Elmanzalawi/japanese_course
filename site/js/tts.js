// Japanese audio. Plays pre-recorded natural-voice clips (site/audio, made by
// scripts/build_audio.py with VOICEVOX). Anything without a clip falls back to
// the browser's built-in text-to-speech.
import { setting } from './store.js';
import { toast } from './components/ui.js';
import { t } from './i18n.js';

const synth = window.speechSynthesis;
let voice = null;
let warned = false;

// ---------- recorded clips ----------
// index.json: { voices: { narrator: "VOICEVOX:…", yui: "VOICEVOX:…" }, clips: { narrator: { text: file }, yui: {…} } }
let clips = {};
let credits = [];
const ready = fetch('audio/index.json', { cache: 'no-cache' })
  .then(r => (r.ok ? r.json() : {}))
  .then(d => {
    const c = d.clips || {};
    // older single-voice format: { text: file }
    clips = Object.values(c).some(v => typeof v === 'string') ? { narrator: c } : c;
    credits = [...new Set(Object.values(d.voices || {}).concat(d.credit ? [d.credit] : []))];
  })
  .catch(() => {});
/** List of voice credits, e.g. ["VOICEVOX:冥鳴ひまり", …] */
export const voiceCredits = async () => { await ready; return credits; };

const player = new Audio();
player.preload = 'auto';
const blobs = new Map(); // clip file → object URL (keeps clips in memory once fetched)

const norm = text => String(text).replace(/[＿_]+/g, '、').trim();

async function clipURL(file) {
  if (!blobs.has(file)) {
    blobs.set(file, fetch(`audio/${file}`).then(r => {
      if (!r.ok) throw new Error(r.status);
      return r.blob();
    }).then(b => URL.createObjectURL(b)).catch(e => { blobs.delete(file); throw e; }));
  }
  return blobs.get(file);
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
  setTimeout(done, 8000);
}

function warn() {
  if (warned) return;
  warned = true;
  setTimeout(() => { if (!pickVoice()) toast(t('tts.noVoice'), { ms: 9000 }); }, 600);
}

/**
 * Speak Japanese text. Resolves when finished.
 * rate: 0.55 = slow … 0.9 = normal (browser-voice scale).
 */
export function speak(text, { rate, btn, voice } = {}) {
  return new Promise(async resolve => {
    stopSpeech();
    const s = norm(text);
    const r = rate ?? (setting('slowVoice') ? 0.6 : 0.9);
    let finished = false;
    const done = () => { if (finished) return; finished = true; btn?.classList.remove('playing'); resolve(); };
    btn?.classList.add('playing');
    await ready;
    // the character's own voice first, then the narrator's recording of the same text
    const file = clips[voice || 'narrator']?.[s] || clips.narrator?.[s];
    if (file) {
      try {
        const url = await clipURL(file);
        if (finished) return;
        player.src = url;
        // Clips are recorded at natural speed; slow it down for "slow" playback.
        player.playbackRate = Math.min(1, Math.max(0.5, r / 0.9));
        player.preservesPitch = true;
        player.onended = done; player.onerror = done;
        stopCurrent = () => { player.pause(); done(); };
        await player.play();
        return;
      } catch {
        if (finished) return; // stopped meanwhile
      }
    }
    speakSynth(s, r, done);
  });
}

export const ttsAvailable = () => !!synth || Object.keys(clips).length > 0;

/** Wire every [data-say] button inside root to speak its text. */
export function bindSpeak(root) {
  root.querySelectorAll('[data-say]').forEach(b => {
    if (b._spk) return;
    b._spk = true;
    b.addEventListener('click', e => { e.stopPropagation(); speak(b.dataset.say, { btn: b, voice: b.dataset.voice }); });
  });
}
export const speakBtn = (text, label = '🔊', voice = '') =>
  `<button class="speak" type="button" data-say="${String(text).replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"${voice ? ` data-voice="${voice}"` : ''} aria-label="Play">${label}</button>`;
