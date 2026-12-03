# Lesson content format

Each lesson lives in `site/content/lessons/lNN.json` (for example `l01.json`) and is listed in `site/content/lessons/index.json`.

## Copyright rule (important)
All text is **original**. The lessons follow the *topics and grammar order* of Genki I (3rd ed.), but nothing is copied from the book: no dialogues, exercises, example sentences or explanations. Write fresh vocabulary lists, examples and dialogues with your own characters. Use the `book` field to point learners back to the book.

## Bilingual text
Any human-language string is an object: `{"en": "...", "ar": "..."}`. Japanese strings are plain strings.

**Arabic is Egyptian Arabic (مصري)**, written in normal Arabic script (no Franco-Arabic), friendly and addressed to the learner as إنت:
- question words إيه، إزاي، فين، إمتى، ليه، مين، كام، بكام
- بـ for the habitual present (بشرب), هـ for the future (هروح), مش for negation, عايز/عايزة for "want"
- ده، دي، دول، كده، بتاع/بتاعة
- everyday words: يروح، يتفرج، يصحى، عربية، شنطة، شمسية، جزمة، عجلة، دلوقتي، النهارده، بكرة
- grammar terms (اسم، فعل، أداة) stay as they are
`explain`/`body` may contain simple HTML: `<b>`, `<i>`, `<br>`, `<span class="jp">日本語</span>`.

## Top level
```json
{
  "id": "l01",
  "num": 1,
  "title": {"en": "Introducing Yourself", "ar": "التعريف بالنفس"},
  "jp": "はじめまして",
  "book": "Genki I · Lesson 1",
  "scene": "campus",                 // greet | campus | shop | plans
  "goals": [{"en": "...", "ar": "..."}],              // 3–5 can-do goals
  "dialogue": { "title": {...}, "lines": [ DialogueLine ] },   // 6–10 lines, original characters
  "vocab": [ Vocab ],                // 30–45 items
  "grammar": [ Grammar ],            // 4–6 points
  "culture": {"emoji": "🙇", "title": {...}, "body": {...}},
  "practice": [ PracticeItem ]       // 40+ items, mixed types
}
```

### DialogueLine
```json
{"speaker": "a", "name": "Yui", "jp": "はじめまして。ユイです。", "kana": "はじめまして。ゆいです。",
 "romaji": "hajimemashite. yui desu.", "en": "Nice to meet you. I'm Yui.", "ar": "تشرفت بمعرفتك. أنا يوي."}
```
`speaker` is `"a"` or `"b"`. Use original characters: **Yui** (Japanese student, speaker a), **Omar** (international student from Egypt, speaker b), **Ken** (Japanese), **Ms. Tanaka / たなかせんせい** (teacher), **Lina** (from Jordan).

### Characters and voices (`site/content/characters.json`)
Every `name` used in a dialogue must be listed in `characters.json` (the validator checks this). Each character has an avatar emoji, a gender (`f`/`m`) and its **own** VOICEVOX voice, so a character sounds the same in every line of every lesson:
```json
"yui": {"names": ["Yui", "ユイ"], "gender": "f", "emoji": "👧", "voice": "雨晴はう"}
"narrator": {"voice": "No.7", "style": "アナウンス", "gender": "f"}
```
To add a character, give them a voice that **no other character (and not the narrator) uses**, matching their gender. Everything that isn't a dialogue line (vocab, examples, exercises, Basics) is read by the `narrator` voice. If you change a voice, its lines are re-recorded on the next deploy, and the About page credits every voice used. `style` (optional) picks one of the voice's styles; the default is ノーマル. Prefer calm, adult-sounding voices (No.7, WhiteCUL, 雨晴はう, 春歌ナナ, 青山龍星, 雀松朱司…).

The audio build fixes one VOICEVOX habit by itself: a word that starts with は or へ right at the start or after a comma (なな、はち) is misread as the particle ("wa", "e"). Such words are checked one by one and respelled for the engine (はち → 八, otherwise katakana); add a better spelling to `SPELL` in `scripts/build_audio.py` if the accent comes out wrong.

Numbers, prices and clock times can be any value, so they aren't all recorded. Every time to the minute has its own clip; anything else (big numbers, seconds) is played from recorded pieces (`numberPieces` / `timeKanaAny` in `site/js/numbers.js`, the same list in `collect()`), which `site/js/tts.js` trims and joins back to back with Web Audio (with "Slow voice" on they play one after another instead, so the pitch stays right).

### Vocab
```json
{"id": "l01v001", "jp": "学生", "kana": "がくせい", "romaji": "gakusei",
 "en": "student", "ar": "طالب", "emoji": "🧑‍🎓", "cat": "people"}
```
- `id`: `lNNv` plus 3 digits, unique.
- `cat`: the heading the word is listed under. A new category also needs its label under `"vocabCat"` in `site/i18n/en.json` and `ar.json` (the validator checks this).
- `jp`: the usual written form (kanji if commonly used at this level, else kana). `kana`: full reading in hiragana (katakana for loanwords).
- `romaji`: wāpuro style, matching the kana spelling exactly (がっこう → `gakkou`, せんせい → `sensei`, ん before a vowel/y → `n'`). Learners type this.
- `emoji`: one emoji picture (required, as visual help).
- `cat`: free short tag (people, places, time, things, verbs, adjectives, expressions, numbers, countries, …).
- Verbs add `"verb": "u" | "ru" | "irr"` and `"masu": "おきます"`. Use the dictionary form for `jp`/`kana`.

### Grammar
```json
{
  "id": "l01g1",
  "title": {"en": "X は Y です: \"X is Y\"", "ar": "..."},
  "pattern": "X は Y です",
  "book": "Lesson 1 · Grammar 1",
  "explain": {"en": "2–4 short friendly sentences…", "ar": "..."},
  "tips": [{"en": "...", "ar": "..."}],
  "examples": [
    {"parts": [{"t": "わたし", "k": "noun"}, {"t": "は", "k": "particle"},
               {"t": "がくせい", "k": "noun"}, {"t": "です", "k": "copula"}],
     "romaji": "watashi wa gakusei desu", "en": "I am a student.", "ar": "أنا طالب."}
  ],
  "check": PracticeItem
}
```
Part kinds `k`: `noun | particle | verb | copula | adj | question | time | number | other`. Write examples in kana (with kanji only for words given in `vocab` as kanji). 3–5 examples each.

### PracticeItem (all may add `"hint": {"en","ar"}`)
| type | fields |
|---|---|
| `mc` | `prompt` {en,ar}, optional `jp` (big Japanese text), `options` (array of Japanese strings **or** {en,ar} objects), `answer` (index) |
| `fill` | `jp` with one blank written `＿＿`, `options` (Japanese strings), `answer` (index), `en`, `ar` (meaning of the full sentence) |
| `order` | `tiles` (Japanese chunks in the **correct** order; shuffled at runtime; 3–7 tiles), `en`, `ar`, optional `"free": true` when every chunk before the last one (the verb) can move, e.g. あした／がっこうに／いきます: then any order of those chunks is accepted as long as the verb stays last. Leave it out when a chunk must stay in place (modifiers like だれの, or split particles) |
| `type` | `prompt` {en,ar}, `answer` (hiragana/katakana string), optional `alts` (other accepted kana answers). The learner types romaji and it converts to kana |
| `listen` | `say` (Japanese spoken by TTS), `options` (Japanese strings or {en,ar}), `answer` (index) |

Aim for a mix of roughly 12 mc, 10 fill, 8 order, 6 type, 6 listen. Keep sentences short and only use vocabulary from this lesson or earlier lessons.

---

# Basics content (`site/content/basics/`)

Basics can be opened before the lessons, so every rule, build, comparison, pair and practice item has `"lesson": "lNN"`: the lesson that teaches what it uses. The page shows it as a "Taught in Lesson N" badge, and practice only asks questions from lessons the learner has started (the validator checks the field). Same rules: original writing, `{"en","ar"}` objects (Egyptian Arabic), Japanese as plain strings, `parts` use the same kinds as grammar examples, and practice items use the same PracticeItem types. Use only vocabulary from Lessons 0–3 (plus very common words).

## `structure.json`: how a Japanese sentence is built
```json
{
  "title": {"en","ar"}, "intro": {"en","ar"},
  "rules": [ {"emoji": "🏁", "title": {"en","ar"}, "body": {"en","ar"}} ],          // 5–7 key rules
  "builds": [                                                                        // 3–4 animated "growing sentence" demos
    {"title": {"en","ar"}, "explain": {"en","ar"},
     "frames": [ {"parts": [{"t": "たべます", "k": "verb"}], "romaji": "tabemasu", "en": "(I) eat.", "ar": "باكل."} ]}  // 3–5 frames, each adds a piece
  ],
  "compare": [ {"en": "I eat bread at home.", "ar": "...", "parts": [...], "romaji": "..."} ],  // English order vs Japanese order, 3–4
  "practice": [ PracticeItem ]                                                       // 15–20, mostly order + fill + mc
}
```

## `particles.json`: every particle on one page
```json
{
  "title": {"en","ar"}, "intro": {"en","ar"},
  "particles": [
    {"p": "は", "read": "wa", "emoji": "🏷️", "lesson": "l01",          // lesson id that introduces it, or null if later in Genki
     "name": {"en": "topic marker", "ar": "..."}, "job": {"en": "short one-line job", "ar": "..."},
     "explain": {"en","ar"}, "mistake": {"en","ar"},                     // mistake optional: a common learner error
     "examples": [ {"parts": [...], "romaji": "...", "en": "...", "ar": "..."} ]}   // 2–3 examples
  ],
  "pairs": [ {"a": "に", "b": "で", "title": {"en","ar"}, "explain": {"en","ar"}, "examples": [ ...2 examples... ]} ],
  "practice": [ PracticeItem ]                                           // 20+, mostly fill with particle options
}
```
Particles: は, が, を, に, へ, で, の, も, か, と, ね, よ. Pairs: は vs が, に vs で, に vs へ, の (possession) vs no particle.

---

# Glossary (`site/content/glossary.json`): tap-a-word

Japanese written inside English/Arabic text (explanations, tips, rules, culture notes, Basics text and UI strings) is shown with a dotted underline. Tapping it opens a bubble with the reading, romaji and the meaning in the reader's language, and says the word. Exercises are never glossed (that would give answers away), and nor is Japanese that the page already shows on purpose (`lang="ja"`).

The meaning is looked up in this order:
1. `glossary.json`: the exact text first (so `〜さん` can have its own entry), then without a leading/trailing 〜
2. particles (`basics/particles.json`), then every lesson's vocab (`jp`, `kana` and the `masu` form)
3. a single kana letter (from `kana.json`)
4. otherwise the word is split into the fewest known pieces, and the bubble lists each piece: がくせいです → がくせい + です

```json
"税込": {"kana": "ぜいこみ", "romaji": "zeikomi", "en": "tax included", "ar": "شامل الضريبة"},
"っ":   {"romaji": "(small tsu)", "en": "...", "ar": "...", "say": false},
"さん": {"romaji": "san", "en": "Mr. / Ms. ...", "ar": "...", "alone": true}
```
- `romaji`, `en`, `ar` are required (Egyptian Arabic, as everywhere). `kana` is required when the word has kanji.
- `say`: `false` for marks and fragments that can't be read aloud; or the kana to read, if different from the word.
- `alone: true`: use this meaning only when the word stands alone, not as a piece of a longer word (さん alone is "Mr./Ms.", inside さんじゅう it is "three").
- `ruby: false`: don't use this entry's kana as furigana. Use it for a kanji whose reading changes with the word (日 is にち in 15日 but よっか in 14日).

`python3 scripts/validate_content.py` fails if any Japanese in the text has no meaning; add `--gloss` to print how every word is looked up, and check that the splits make sense. New entries are recorded by the narrator voice on the next deploy. The site's copy of this lookup is `site/js/components/gloss.js`, and the build scripts use `scripts/glossary_lib.py`: change both together.
