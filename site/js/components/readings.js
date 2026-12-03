// Loads the kana reading of every kanji word in the course (lesson vocab + glossary) for util.ruby().
import { getJSON, setReadings } from '../util.js';

const KANJI = /[\u3400-\u9FFF々]/;
export async function loadReadings() {
  const [index, gloss] = await Promise.all([getJSON('content/lessons/index.json'), getJSON('content/glossary.json')]);
  const lessons = await Promise.all(index.lessons.map(l => getJSON(`content/lessons/${l.id}.json`)));
  const map = new Map();
  const put = (w, kana) => { w = w?.replace(/^[〜～]+|[〜～]+$/g, ''); kana = kana?.replace(/^[〜～]+|[〜～]+$/g, ''); if (w && kana && KANJI.test(w) && !map.has(w)) map.set(w, kana); };
  for (const d of lessons) {
    for (const v of d.vocab || []) {
      put(v.jp, v.kana);
      // verbs written with kanji in the polite form: 読む/よむ + よみます → 読み = よみ
      if (v.masu && KANJI.test(v.jp)) {
        let n = 0;
        while (n < v.kana.length - 1 && v.jp.at(-1 - n) === v.kana.at(-1 - n)) n++;
        const stemK = v.jp.slice(0, v.jp.length - n), stemR = v.kana.slice(0, v.kana.length - n), masuStem = v.masu.slice(0, -2);
        if (masuStem.startsWith(stemR)) put(stemK + masuStem.slice(stemR.length), masuStem);
      }
    }
  }
  for (const [w, e] of Object.entries(gloss)) if (!w.startsWith('_') && e.ruby !== false) put(w, e.kana); // ruby:false = reading changes (日 in 14日)
  setReadings(map);
}
