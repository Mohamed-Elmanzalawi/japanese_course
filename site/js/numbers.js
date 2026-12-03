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

/** 0–99,999,999 in hiragana. */
export function numberKana(n) {
  if (n === 0) return 'ゼロ';
  const man = Math.floor(n / 10000), rest = n % 10000;
  return (man ? under10000(man) + 'まん' : '') + under10000(rest);
}

export const priceKana = n => numberKana(n) + 'えん';

const HOURS = ['', 'いちじ', 'にじ', 'さんじ', 'よじ', 'ごじ', 'ろくじ', 'しちじ', 'はちじ', 'くじ', 'じゅうじ', 'じゅういちじ', 'じゅうにじ'];
const FUN = {
  0: '', 5: 'ごふん', 10: 'じゅっぷん', 15: 'じゅうごふん', 20: 'にじゅっぷん', 25: 'にじゅうごふん', 30: 'はん',
  35: 'さんじゅうごふん', 40: 'よんじゅっぷん', 45: 'よんじゅうごふん', 50: 'ごじゅっぷん', 55: 'ごじゅうごふん',
};
/** Hour 1–12, minute in steps of 5. */
export const timeKana = (h, m) => HOURS[h] + (FUN[m] ?? '');
export const timeDigits = (h, m) => `${h}:${String(m).padStart(2, '0')}`;
