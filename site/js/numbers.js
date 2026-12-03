// Japanese number, time and price readings (with sound changes) for generated drills.
const ONES = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'なな', 'はち', 'きゅう'];

function under10000(n) {
  let s = '';
  const sen = Math.floor(n / 1000), hyaku = Math.floor(n / 100) % 10, juu = Math.floor(n / 10) % 10, one = n % 10;
  if (sen) s += ({ 1: 'せん', 3: 'さんぜん', 8: 'はっせん' })[sen] || ONES[sen] + 'せん';
  if (hyaku) s += ({ 1: 'ひゃく', 3: 'さんびゃく', 6: 'ろっぴゃく', 8: 'はっぴゃく' })[hyaku] || ONES[hyaku] + 'ひゃく';
  if (juu) s += (juu === 1 ? '' : ONES[juu]) + 'じゅう';
  if (one) s += ONES[one];
  return s;
}

// Before まん, a leading 1000 is いっせん (10,000,000 = いっせんまん).
const manKana = m => (Math.floor(m / 1000) === 1 ? 'いっ' : '') + under10000(m) + 'まん';

// ---------- spoken pieces ----------
// Not every number or time has its own recording. Each reading made here remembers the pieces
// it is built from (each one recorded: see scripts/build_audio.py, "pieces"), so tts.js can
// play them one after another in the real voice instead of falling back to the browser voice.
const PIECES = new Map();
/** Ways to play text from recorded pieces, best first (each a list of clip texts), or undefined. */
export const piecesOf = text => PIECES.get(text);
const remember = (text, ...ways) => {
  ways = ways.filter(w => w.length > 1);
  if (ways.length) PIECES.set(text, ways);
  return text;
};
function blockPieces(v, beforeMan = false) {
  const sen = Math.floor(v / 1000), hyaku = Math.floor(v / 100) % 10, tail = v % 100;
  const out = [];
  if (sen) out.push(beforeMan && sen === 1 ? 'いっせん' : under10000(sen * 1000));
  if (hyaku) out.push(under10000(hyaku * 100));
  if (tail) out.push(under10000(tail));
  return out;
}
function numberPieces(n) {
  if (n === 0) return ['ゼロ'];
  const man = Math.floor(n / 10000), rest = n % 10000;
  return [...(man ? [...blockPieces(man, true), 'まん'] : []), ...blockPieces(rest)];
}

/** 0–99,999,999 in hiragana. */
export function numberKana(n) {
  if (n === 0) return 'ゼロ';
  const man = Math.floor(n / 10000), rest = n % 10000;
  return remember((man ? manKana(man) : '') + under10000(rest), numberPieces(n));
}

export const priceKana = n => remember(numberKana(n) + 'えん', [...numberPieces(n), 'えん']);

const HOURS = ['', 'いちじ', 'にじ', 'さんじ', 'よじ', 'ごじ', 'ろくじ', 'しちじ', 'はちじ', 'くじ', 'じゅうじ', 'じゅういちじ', 'じゅうにじ'];
const FUN = {
  0: '', 5: 'ごふん', 10: 'じゅっぷん', 15: 'じゅうごふん', 20: 'にじゅっぷん', 25: 'にじゅうごふん', 30: 'はん',
  35: 'さんじゅうごふん', 40: 'よんじゅっぷん', 45: 'よんじゅうごふん', 50: 'ごじゅっぷん', 55: 'ごじゅうごふん',
};
/** Hour 1–12, minute in steps of 5. */
export const timeKana = (h, m) => HOURS[h] + (FUN[m] ?? '');
export const timeDigits = (h, m) => `${h}:${String(m).padStart(2, '0')}`;

// ---------- minutes (any 0–59): ふん / ぷん sound changes ----------
const MIN_ONES = { 1: 'いっぷん', 2: 'にふん', 3: 'さんぷん', 4: 'よんぷん', 5: 'ごふん', 6: 'ろっぷん', 7: 'ななふん', 8: 'はっぷん', 9: 'きゅうふん' };
const TENS = ['', 'じゅう', 'にじゅう', 'さんじゅう', 'よんじゅう', 'ごじゅう'];
export function minutesKana(m) {
  if (m === 0) return '';
  if (m === 30) return 'はん';
  const t = Math.floor(m / 10), o = m % 10;
  if (!o) return TENS[t].replace(/じゅう$/, 'じゅっぷん');
  return TENS[t] + MIN_ONES[o];
}
/** Seconds 1–59: number + びょう (no sound changes). */
export const secondsKana = s => (s ? under10000(s) + 'びょう' : '');
/** Any time: hour 1–12, minute 0–59, optional seconds 0–59. ampm: '', 'am', 'pm'. */
export function timeKanaAny(h, m, ampm = '', sec = 0) {
  const parts = [ampm === 'am' ? 'ごぜん' : ampm === 'pm' ? 'ごご' : '', HOURS[h], minutesKana(m)].filter(Boolean);
  const toMinute = parts.join(''), secs = secondsKana(sec);
  // every time to the minute has its own recording: add the seconds to it; or build it all from pieces
  return remember(toMinute + secs, secs ? [toMinute, secs] : [], [...parts, ...(secs ? [secs] : [])]);
}
export const HOUR_LIST = HOURS.slice(1);

// ---------- kanji numerals ----------
const KD = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
function kanjiUnder10000(n) {
  let s = '';
  [[1000, '千'], [100, '百'], [10, '十']].forEach(([v, k]) => {
    const d = Math.floor(n / v) % 10;
    if (d) s += (d === 1 ? '' : KD[d]) + k;
  });
  return s + KD[n % 10];
}
export function kanjiNumber(n) {
  if (n === 0) return '〇';
  const man = Math.floor(n / 10000), rest = n % 10000;
  // 一千万 rather than 千万 for 10,000,000+
  return (man ? (Math.floor(man / 1000) === 1 ? '一' : '') + kanjiUnder10000(man) + '万' : '') + kanjiUnder10000(rest);
}

/** Break a number into spoken chunks for the number builder: [{kana, place, special}] */
export function numberParts(n) {
  if (n === 0) return [{ kana: 'ゼロ', place: 'one', special: false }];
  const out = [];
  const man = Math.floor(n / 10000), rest = n % 10000;
  if (man) out.push({ kana: manKana(man), place: 'man', special: false });
  const sen = Math.floor(rest / 1000), hyaku = Math.floor(rest / 100) % 10, juu = Math.floor(rest / 10) % 10, one = rest % 10;
  if (sen) out.push({ kana: under10000(sen * 1000), place: 'sen', special: [1, 3, 8].includes(sen) });
  if (hyaku) out.push({ kana: under10000(hyaku * 100), place: 'hyaku', special: [1, 3, 6, 8].includes(hyaku) });
  if (juu) out.push({ kana: under10000(juu * 10), place: 'juu', special: false });
  if (one) out.push({ kana: ONES[one], place: 'one', special: false });
  return out;
}

// ---------- calendar ----------
export const WEEKDAYS = [
  { jp: '月曜日', kana: 'げつようび', emoji: '🌙' }, { jp: '火曜日', kana: 'かようび', emoji: '🔥' },
  { jp: '水曜日', kana: 'すいようび', emoji: '💧' }, { jp: '木曜日', kana: 'もくようび', emoji: '🌳' },
  { jp: '金曜日', kana: 'きんようび', emoji: '💰' }, { jp: '土曜日', kana: 'どようび', emoji: '⛰️' },
  { jp: '日曜日', kana: 'にちようび', emoji: '☀️' },
];
const MONTH_NUM = ['', 'いち', 'に', 'さん', 'し', 'ご', 'ろく', 'しち', 'はち', 'く', 'じゅう', 'じゅういち', 'じゅうに'];
export const monthKana = m => MONTH_NUM[m] + 'がつ';
export const MONTH_SPECIAL = [4, 7, 9];
const DATE_SPECIAL = {
  1: 'ついたち', 2: 'ふつか', 3: 'みっか', 4: 'よっか', 5: 'いつか', 6: 'むいか', 7: 'なのか', 8: 'ようか', 9: 'ここのか', 10: 'とおか',
  14: 'じゅうよっか', 20: 'はつか', 24: 'にじゅうよっか',
};
const DATE_ONES = ['', 'いち', 'に', 'さん', 'よん', 'ご', 'ろく', 'しち', 'はち', 'く'];
export function dateKana(d) {
  if (DATE_SPECIAL[d]) return DATE_SPECIAL[d];
  const t = Math.floor(d / 10), o = d % 10;
  return (t === 1 ? 'じゅう' : t === 2 ? 'にじゅう' : 'さんじゅう') + (o ? DATE_ONES[o] : '') + 'にち';
}
export const isSpecialDate = d => d <= 10 || [14, 20, 24].includes(d);
