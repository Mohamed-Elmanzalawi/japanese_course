// Romaji → kana converter for typing exercises (wāpuro style, like a phone keyboard).
const BASE = {
  a: 'あ', i: 'い', u: 'う', e: 'え', o: 'お',
  ka: 'か', ki: 'き', ku: 'く', ke: 'け', ko: 'こ',
  sa: 'さ', si: 'し', shi: 'し', su: 'す', se: 'せ', so: 'そ',
  ta: 'た', ti: 'ち', chi: 'ち', tu: 'つ', tsu: 'つ', te: 'て', to: 'と',
  na: 'な', ni: 'に', nu: 'ぬ', ne: 'ね', no: 'の',
  ha: 'は', hi: 'ひ', hu: 'ふ', fu: 'ふ', he: 'へ', ho: 'ほ',
  ma: 'ま', mi: 'み', mu: 'む', me: 'め', mo: 'も',
  ya: 'や', yu: 'ゆ', yo: 'よ',
  ra: 'ら', ri: 'り', ru: 'る', re: 'れ', ro: 'ろ',
  la: 'ら', li: 'り', lu: 'る', le: 'れ', lo: 'ろ',
  wa: 'わ', wo: 'を', nn: 'ん', "n'": 'ん',
  ga: 'が', gi: 'ぎ', gu: 'ぐ', ge: 'げ', go: 'ご',
  za: 'ざ', zi: 'じ', ji: 'じ', zu: 'ず', ze: 'ぜ', zo: 'ぞ',
  da: 'だ', di: 'ぢ', du: 'づ', de: 'で', do: 'ど',
  ba: 'ば', bi: 'び', bu: 'ぶ', be: 'べ', bo: 'ぼ',
  pa: 'ぱ', pi: 'ぴ', pu: 'ぷ', pe: 'ぺ', po: 'ぽ',
  kya: 'きゃ', kyu: 'きゅ', kyo: 'きょ', sha: 'しゃ', shu: 'しゅ', sho: 'しょ', she: 'しぇ',
  sya: 'しゃ', syu: 'しゅ', syo: 'しょ', cha: 'ちゃ', chu: 'ちゅ', cho: 'ちょ', che: 'ちぇ',
  tya: 'ちゃ', tyu: 'ちゅ', tyo: 'ちょ', nya: 'にゃ', nyu: 'にゅ', nyo: 'にょ',
  hya: 'ひゃ', hyu: 'ひゅ', hyo: 'ひょ', mya: 'みゃ', myu: 'みゅ', myo: 'みょ',
  rya: 'りゃ', ryu: 'りゅ', ryo: 'りょ', gya: 'ぎゃ', gyu: 'ぎゅ', gyo: 'ぎょ',
  ja: 'じゃ', ju: 'じゅ', jo: 'じょ', je: 'じぇ', jya: 'じゃ', jyu: 'じゅ', jyo: 'じょ',
  zya: 'じゃ', zyu: 'じゅ', zyo: 'じょ', bya: 'びゃ', byu: 'びゅ', byo: 'びょ',
  pya: 'ぴゃ', pyu: 'ぴゅ', pyo: 'ぴょ', fa: 'ふぁ', fi: 'ふぃ', fe: 'ふぇ', fo: 'ふぉ',
  ti_: 'てぃ', thi: 'てぃ', di_: 'でぃ', dhi: 'でぃ', wi: 'うぃ', we: 'うぇ', va: 'ゔぁ', vi: 'ゔぃ', vu: 'ゔ', ve: 'ゔぇ', vo: 'ゔぉ',
  xa: 'ぁ', xi: 'ぃ', xu: 'ぅ', xe: 'ぇ', xo: 'ぉ', xtu: 'っ', xtsu: 'っ', ltu: 'っ', xya: 'ゃ', xyu: 'ゅ', xyo: 'ょ',
  '-': 'ー', ',': '、', '.': '。', '?': '？', '!': '！', ' ': '',
};
const MAX = 4;
const VOWELS = 'aeiou';

/** Convert romaji to hiragana. Unfinished trailing letters are kept as-is. */
export function toHiragana(input) {
  const s = input.toLowerCase();
  let out = '';
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    // Hepburn "tch" → っち (kotchi, matcha)
    if (c === 't' && s[i + 1] === 'c' && s[i + 2] === 'h') { out += 'っ'; i++; continue; }
    // double consonant → っ
    if (i + 1 < s.length && c === s[i + 1] && /[bcdfghjklmpqrstvwxyz]/.test(c) && c !== 'n') {
      out += 'っ'; i++; continue;
    }
    // "nn": before a vowel/y only the first n is ん (konnichiwa → こんにちわ); otherwise both → ん
    if (c === 'n' && s[i + 1] === 'n') {
      out += 'ん';
      i += (i + 2 < s.length && (VOWELS.includes(s[i + 2]) || s[i + 2] === 'y')) ? 1 : 2;
      continue;
    }
    // n before a consonant (not y) or at the end → ん
    if (c === 'n' && i + 1 < s.length && !VOWELS.includes(s[i + 1]) && s[i + 1] !== 'y' && s[i + 1] !== 'n' && s[i + 1] !== "'") {
      out += 'ん'; i++; continue;
    }
    let matched = false;
    for (let len = MAX; len > 0; len--) {
      const chunk = s.slice(i, i + len);
      if (Object.prototype.hasOwnProperty.call(BASE, chunk)) {
        out += BASE[chunk]; i += len; matched = true; break;
      }
    }
    if (!matched) { out += c; i++; }
  }
  return out;
}

/** Final conversion: a trailing single n also becomes ん ("sumimasen" and "sumimasenn" both work). */
export function toHiraganaFinal(input) {
  return toHiragana(input.trim().replace(/(^|[^n])n$/i, '$1nn'));
}

/** Hiragana ↔ katakana helpers. */
export const toKatakana = s => s.replace(/[ぁ-ゖ]/g, ch => String.fromCharCode(ch.charCodeAt(0) + 0x60));
export const toHira = s => s.replace(/[ァ-ヶ]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60));

const VOWEL_OF = {};
[['あかさたなはまやらわがざだばぱぁゃ', 'あ'], ['いきしちにひみりぎじぢびぴぃ', 'い'], ['うくすつぬふむゆるぐずづぶぷぅゅゔ', 'う'],
 ['えけせてねへめれげぜでべぺぇ', 'え'], ['おこそとのほもよろをごぞどぼぽぉょ', 'お']].forEach(([ks, v]) => [...ks].forEach(k => { VOWEL_OF[k] = v; }));

/** Loose comparison for typed answers: ignores punctuation/spaces, script, ー vs. doubled vowel, and は/へ/を particle spelling. */
export function normalizeKana(s) {
  return toHira(String(s))
    .replace(/[\s、。，．,.!?！？～〜「」・]/g, '')
    .replace(/(.)ー/g, (_, k) => k + (VOWEL_OF[k] || ''))
    .replace(/は/g, 'わ').replace(/へ/g, 'え').replace(/を/g, 'お')
    .replace(/ぢ/g, 'じ').replace(/づ/g, 'ず'); // same sound
}

// Kana → romaji (wāpuro style like the lessons: がっこう → gakkou, を → o).
const ROMA = {};
for (const [r, k] of Object.entries(BASE)) if (/^[a-z]+$/.test(r) && !(k in ROMA)) ROMA[k] = r;
Object.assign(ROMA, { し: 'shi', ち: 'chi', つ: 'tsu', ふ: 'fu', じ: 'ji', ぢ: 'ji', づ: 'zu', を: 'o', ん: 'n',
  しゃ: 'sha', しゅ: 'shu', しょ: 'sho', ちゃ: 'cha', ちゅ: 'chu', ちょ: 'cho', じゃ: 'ja', じゅ: 'ju', じょ: 'jo' });

export function toRomaji(kana) {
  const s = toHira(String(kana));
  const parts = [];
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2);
    if (two.length === 2 && ROMA[two]) { parts.push(ROMA[two]); i++; continue; }
    parts.push(s[i] === 'ー' || s[i] === 'っ' ? s[i] : (ROMA[s[i]] ?? s[i]));
  }
  let out = '';
  parts.forEach((p, i) => {
    const next = parts[i + 1] || '';
    if (p === 'っ') out += next.startsWith('ch') ? 't' : (/^[a-z]/.test(next) ? next[0] : '');
    else if (p === 'ー') out += out.match(/[aeiou]$/)?.[0] || '';
    else if (p === 'n' && /^[aeiouy]/.test(next)) out += "n'";
    else out += p;
  });
  return out;
}
