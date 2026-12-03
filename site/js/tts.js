// Japanese text-to-speech with the browser's built-in voices (Web Speech API).
import { setting } from './store.js';
import { toast } from './components/ui.js';
import { t } from './i18n.js';

let voice = null;
let warned = false;
const synth = window.speechSynthesis;

function pickVoice() {
  if (!synth) return null;
  const vs = synth.getVoices().filter(v => /^ja(-|_|$)/i.test(v.lang));
  // Prefer higher-quality voices when present.
  const rank = v => (/google|kyoko|otoya|natural|enhanced|premium|o-ren|nanami|haruka/i.test(v.name) ? 0 : 1) + (v.localService ? 0 : 0.5);
  vs.sort((a, b) => rank(a) - rank(b));
  return vs[0] || null;
}
if (synth) {
  voice = pickVoice();
  synth.addEventListener?.('voiceschanged', () => { voice = pickVoice(); });
}

export const ttsAvailable = () => !!synth;

/** Speak Japanese text. Returns a promise that resolves when finished. */
export function speak(text, { rate, btn } = {}) {
  return new Promise(resolve => {
    if (!synth) { warn(); return resolve(); }
    synth.cancel();
    const u = new SpeechSynthesisUtterance(String(text).replace(/[＿_]+/g, '、'));
    u.lang = 'ja-JP';
    if (!voice) voice = pickVoice();
    if (voice) u.voice = voice; else warn();
    u.rate = rate ?? (setting('slowVoice') ? 0.6 : 0.9);
    if (btn) btn.classList.add('playing');
    const done = () => { btn?.classList.remove('playing'); resolve(); };
    u.onend = done; u.onerror = done;
    synth.speak(u);
    setTimeout(done, 8000);
  });
}

function warn() {
  if (warned) return;
  warned = true;
  setTimeout(() => { if (!pickVoice()) toast(t('tts.noVoice'), { ms: 9000 }); }, 600);
}

/** Wire every [data-say] button inside root to speak its text. */
export function bindSpeak(root) {
  root.querySelectorAll('[data-say]').forEach(b => {
    if (b._spk) return;
    b._spk = true;
    b.addEventListener('click', e => { e.stopPropagation(); speak(b.dataset.say, { btn: b }); });
  });
}
export const speakBtn = (text, label = '🔊') =>
  `<button class="speak" type="button" data-say="${String(text).replace(/"/g, '&quot;')}" aria-label="Play">${label}</button>`;
