"""Pre-record natural Japanese audio for everything the site can speak.

Collects every Japanese string the site plays (vocab, dialogues, grammar
examples, exercises, kana, Basics, game answers), voices the ones that don't
have a clip yet with a VOICEVOX engine, converts them to small mp3s and writes
site/audio/index.json, which the site uses to find clips. Anything without a
clip falls back to the browser's built-in voice.

Voices come from site/content/characters.json: each dialogue character has its
own voice (the same in every lesson); everything else uses the narrator.

Usage:
  python3 scripts/build_audio.py --check       # print how many clips are missing
  python3 scripts/build_audio.py               # generate missing clips (needs engine + ffmpeg)
  python3 scripts/build_audio.py --index-only  # just rewrite index.json from existing clips

Env: VOICEVOX_URL (default http://127.0.0.1:50021)
"""
import concurrent.futures as cf
import hashlib
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys
import urllib.parse
import urllib.request

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import glossary_lib  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
AUDIO = SITE / "audio"
ENGINE = os.environ.get("VOICEVOX_URL", "http://127.0.0.1:50021").rstrip("/")
CHARS = json.loads((SITE / "content/characters.json").read_text(encoding="utf-8"))
# Backup voices per gender, used only if the engine lacks a configured voice.
BACKUP = {"f": ["冥鳴ひまり", "春日部つむぎ", "四国めたん", "九州そら", "雨晴はう", "もち子さん", "WhiteCUL", "櫻歌ミコ", "春歌ナナ"],
          "m": ["玄野武宏", "白上虎太郎", "青山龍星", "剣崎雌雄", "雀松朱司", "麒ヶ島宗麟"]}
NAME_TO_KEY = {n: key for key, ch in CHARS["characters"].items() for n in ch["names"]}
JP = re.compile(r"[぀-ヿ一-鿿]")


def norm(text):
    """Same normalisation as speak() in site/js/tts.js."""
    return re.sub(r"[＿_]+", "、", str(text)).strip()


# voice key -> configured VOICEVOX name
VOICE_OF = {"narrator": CHARS["narrator"]["voice"], **{k: ch["voice"] for k, ch in CHARS["characters"].items()}}
LEGACY_VOICE = "冥鳴ひまり"  # the only voice before per-character voices; its clips keep their old names


def clip_name(voice, text):
    """File name from the voice *name* and text: changing a character's voice re-records its lines."""
    name = VOICE_OF[voice]
    key = norm(text) if name == LEGACY_VOICE else f"{name}|{norm(text)}"
    return hashlib.sha1(key.encode("utf-8")).hexdigest()[:16] + ".mp3"


# ---------- Japanese number readings (mirror of site/js/numbers.js) ----------
ONES = ["", "いち", "に", "さん", "よん", "ご", "ろく", "なな", "はち", "きゅう"]


def _under10000(n):
    s = ""
    sen, hyaku, juu, one = n // 1000, n // 100 % 10, n // 10 % 10, n % 10
    if sen:
        s += {1: "せん", 3: "さんぜん", 8: "はっせん"}.get(sen, ONES[sen] + "せん")
    if hyaku:
        s += {1: "ひゃく", 3: "さんびゃく", 6: "ろっぴゃく", 8: "はっぴゃく"}.get(hyaku, ONES[hyaku] + "ひゃく")
    if juu:
        s += ("" if juu == 1 else ONES[juu]) + "じゅう"
    if one:
        s += ONES[one]
    return s


def number_kana(n):
    if n == 0:
        return "ゼロ"
    man, rest = n // 10000, n % 10000
    lead = "いっ" if man // 1000 == 1 else ""  # 10,000,000 = いっせんまん
    return (lead + _under10000(man) + "まん" if man else "") + _under10000(rest)


HOURS = ["", "いちじ", "にじ", "さんじ", "よじ", "ごじ", "ろくじ", "しちじ", "はちじ", "くじ", "じゅうじ", "じゅういちじ", "じゅうにじ"]
FUN = {0: "", 5: "ごふん", 10: "じゅっぷん", 15: "じゅうごふん", 20: "にじゅっぷん", 25: "にじゅうごふん", 30: "はん",
       35: "さんじゅうごふん", 40: "よんじゅっぷん", 45: "よんじゅうごふん", 50: "ごじゅっぷん", 55: "ごじゅうごふん"}
MIN_ONES = {1: "いっぷん", 2: "にふん", 3: "さんぷん", 4: "よんぷん", 5: "ごふん", 6: "ろっぷん", 7: "ななふん", 8: "はっぷん", 9: "きゅうふん"}
TENS = ["", "じゅう", "にじゅう", "さんじゅう", "よんじゅう", "ごじゅう"]


def minutes_kana(m):
    if m == 0:
        return ""
    if m == 30:
        return "はん"
    t, o = divmod(m, 10)
    return TENS[t][:-3] + "じゅっぷん" if not o else TENS[t] + MIN_ONES[o]


def time_any(h, m, ampm=""):
    return {"am": "ごぜん", "pm": "ごご"}.get(ampm, "") + HOURS[h] + minutes_kana(m)


WEEKDAYS = ["げつようび", "かようび", "すいようび", "もくようび", "きんようび", "どようび", "にちようび"]
MONTH_NUM = ["", "いち", "に", "さん", "し", "ご", "ろく", "しち", "はち", "く", "じゅう", "じゅういち", "じゅうに"]
DATE_SPECIAL = {1: "ついたち", 2: "ふつか", 3: "みっか", 4: "よっか", 5: "いつか", 6: "むいか", 7: "なのか", 8: "ようか",
                9: "ここのか", 10: "とおか", 14: "じゅうよっか", 20: "はつか", 24: "にじゅうよっか"}
DATE_ONES = ["", "いち", "に", "さん", "よん", "ご", "ろく", "しち", "はち", "く"]


def date_kana(d):
    if d in DATE_SPECIAL:
        return DATE_SPECIAL[d]
    t, o = divmod(d, 10)
    return ["", "じゅう", "にじゅう", "さんじゅう"][t] + (DATE_ONES[o] if o else "") + "にち"


# Keep in sync with NUM_QUIZ / CHART / ALT in site/js/views/basics.js
NUM_QUIZ = [3, 7, 9, 14, 19, 24, 36, 47, 58, 61, 79, 85, 99, 100, 108, 230, 300, 345, 600, 680, 800, 999,
            1000, 1200, 3000, 3600, 4500, 8000, 8800, 10000, 12000, 25000, 30000, 47000, 100000]
NUM_CHART = list(range(0, 11)) + list(range(10, 101, 10)) + list(range(100, 1000, 100)) + \
    list(range(1000, 10000, 1000)) + [10000, 20000, 50000, 100000]
NUM_ALT = ["れい", "し", "しち", "く"]
NUM_DEFAULT = 3850
# Keep in sync with site/js/games/index.js
CLOCK_MINUTES = [0, 30, 15, 45, 10, 20, 40, 5]
PRICES = [100, 300, 600, 800, 150, 250, 380, 1000, 1500, 3000, 3800, 6000, 8000, 8500, 12000, 25000, 30000, 600, 860, 4300]
TEST_PHRASE = "こんにちは。にほんごを べんきょうしましょう。"


def collect():
    """Sorted (voice, text) pairs for everything the site can speak."""
    texts = set()

    def add(t, voice="narrator"):
        if t and JP.search(str(t)):
            texts.add((voice, norm(t)))

    def add_parts(ex):
        add("".join(p["t"] for p in ex["parts"]))

    def add_item(it):
        typ = it.get("type")
        if typ == "mc":
            if it.get("jp"):
                add(it.get("say") or it["jp"])
            for o in it.get("options", []):
                if isinstance(o, str):
                    add(o)
        elif typ == "fill":
            add(it["jp"].replace("＿＿", it["options"][it["answer"]]))
        elif typ == "order":
            add("".join(it["tiles"]))
        elif typ == "type":
            add(it["answer"])
        elif typ == "listen":
            add(it["say"])

    idx = json.loads((SITE / "content/lessons/index.json").read_text(encoding="utf-8"))
    for l in idx["lessons"]:
        d = json.loads((SITE / f"content/lessons/{l['id']}.json").read_text(encoding="utf-8"))
        for ln in d["dialogue"]["lines"]:
            add(ln.get("kana") or ln["jp"], NAME_TO_KEY.get(ln["name"], "narrator"))
        verbs = []
        for v in d["vocab"]:
            add(v["kana"]); add(v["jp"])
            if v.get("verb"):
                verbs.append(v)
        for g in d["grammar"]:
            for ex in g.get("examples", []):
                add_parts(ex)
            if g.get("check"):
                add_item(g["check"])
        for it in d["practice"]:
            add_item(it)
        # verb dojo answers (right and wrong forms)
        for v in verbs:
            aff = v["masu"]; stem = aff[:-2]; kana = v["kana"]
            wrong = kana[:-1] + ("り" if kana.endswith("る") else "") if v["verb"] == "ru" else kana[:-1] + "え"
            for s in (aff, stem + "ません", wrong + "ます", wrong + "ません", kana + "ます", stem + "ました"):
                add(s)
    # kana chart + drills
    kana = json.loads((SITE / "content/kana.json").read_text(encoding="utf-8"))
    for g in ("basic", "dakuten", "yoon"):
        for row in kana[g]:
            for ch in row["h"] + row["k"]:
                add(ch)
    # clock game
    for h in range(1, 13):
        for m in CLOCK_MINUTES:
            add(HOURS[h] + FUN[m])
    # price game (answers + the distractors it can generate)
    for n in PRICES:
        for x in (n, n + 100, n * 2, max(100, n - 100), n + 1000, n * 10, round(n / 2 / 10) * 10 or 50):
            if x <= 99999:
                add(number_kana(x) + "えん")
    add(TEST_PHRASE)
    # tap-a-word glossary: Japanese inside English/Arabic explanations
    lookup = glossary_lib.load()
    for s in glossary_lib.prose_snippets():
        entries = glossary_lib.resolve(s, *lookup)
        said = entries and glossary_lib.say_text(s, entries)
        if said:
            add(said)

    # ---- Basics: sentence structure & particles ----
    st = json.loads((SITE / "content/basics/structure.json").read_text(encoding="utf-8"))
    for b in st["builds"]:
        for f in b["frames"]:
            add_parts(f)
    for c in st["compare"]:
        add_parts(c)
    for it in st["practice"]:
        add_item(it)
    pa = json.loads((SITE / "content/basics/particles.json").read_text(encoding="utf-8"))
    for pt in pa["particles"]:
        add(pt["p"])
        for ex in pt["examples"]:
            add_parts(ex)
    for pr in pa["pairs"]:
        for ex in pr["examples"]:
            add_parts(ex)
    for it in pa["practice"]:
        add_item(it)
    # ---- Basics: numbers ----
    for n in NUM_CHART + NUM_QUIZ + [NUM_DEFAULT]:
        add(number_kana(n))
    for a in NUM_ALT:
        add(a)
    # ---- Basics: time & dates ----
    for h in range(1, 13):
        add(HOURS[h])
        for m in range(0, 60, 5):
            for ap in ("", "am", "pm"):
                add(time_any(h, m, ap))
    for m in range(1, 60):
        add(minutes_kana(m))
    add("さんじゅっぷん")
    for w in WEEKDAYS:
        add(w)
    for m in range(1, 13):
        add(MONTH_NUM[m] + "がつ")
    for d in range(1, 32):
        add(date_kana(d))
    return sorted(texts)


def resolve_voices():
    """Map each voice key to (style id, VOICEVOX name). Two keys never share a voice."""
    speakers = json.load(urllib.request.urlopen(f"{ENGINE}/speakers", timeout=30))
    by_name = {sp["name"]: sp for sp in speakers}

    def style_id(name):
        sp = by_name[name]
        return next((st for st in sp["styles"] if st["name"] == "ノーマル"), sp["styles"][0])["id"]

    plan = {"narrator": (CHARS["narrator"]["voice"], CHARS["narrator"].get("gender", "f"))}
    plan.update({k: (ch["voice"], ch["gender"]) for k, ch in CHARS["characters"].items()})
    chosen, used = {}, set()
    for key, (want, _) in plan.items():  # 1st pass: the configured voices
        if want in by_name and want not in used:
            chosen[key] = want; used.add(want)
    for key, (want, gender) in plan.items():  # 2nd pass: an unused backup of the same gender
        if key in chosen:
            continue
        pick = next((n for n in BACKUP[gender] if n in by_name and n not in used), None) \
            or next((n for n in by_name if n not in used), None) or next(iter(by_name))
        print(f"  note: {want} is not available; {key} uses {pick}")
        chosen[key] = pick; used.add(pick)
    return {k: (style_id(n), n) for k, n in chosen.items()}


def synth(voice, text, speaker):
    q = urllib.parse.urlencode({"text": text, "speaker": speaker})
    req = urllib.request.Request(f"{ENGINE}/audio_query?{q}", method="POST")
    query = json.load(urllib.request.urlopen(req, timeout=120))
    query["outputSamplingRate"] = 24000
    query["prePhonemeLength"] = 0.05
    query["postPhonemeLength"] = 0.15
    req = urllib.request.Request(f"{ENGINE}/synthesis?speaker={speaker}", data=json.dumps(query).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    wav = urllib.request.urlopen(req, timeout=300).read()
    out = AUDIO / clip_name(voice, text)
    tmp = out.with_suffix(".tmp.mp3")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", "pipe:0", "-ac", "1", "-b:a", "48k", str(tmp)],
                   input=wav, check=True)
    tmp.replace(out)


def write_index(pairs, names=None):
    """names: voice key -> VOICEVOX name (kept from the previous index when not given)."""
    meta = AUDIO / "index.json"
    old = json.loads(meta.read_text(encoding="utf-8")) if meta.exists() else {}
    voices = dict(old.get("voices") or {})
    if not voices and old.get("credit"):  # index from before per-character voices
        voices["narrator"] = old["credit"]
    voices.update({k: f"VOICEVOX:{n}" for k, n in (names or {}).items()})
    needed = {clip_name(v, t) for v, t in pairs}
    for f in AUDIO.glob("*.mp3"):  # drop clips nothing uses any more
        if f.name not in needed:
            f.unlink()
    clips, n = {}, 0
    for v, t in pairs:
        if (AUDIO / clip_name(v, t)).exists():
            clips.setdefault(v, {})[t] = clip_name(v, t); n += 1
    voices = {k: c for k, c in voices.items() if k in clips}
    meta.write_text(json.dumps({"voices": voices, "clips": clips}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"index: {n}/{len(pairs)} clips · " + ", ".join(f"{k}={c}" for k, c in voices.items()))


def main():
    AUDIO.mkdir(parents=True, exist_ok=True)
    pairs = collect()
    missing = [(v, t) for v, t in pairs if not (AUDIO / clip_name(v, t)).exists()]
    if "--check" in sys.argv:
        print(f"{len(pairs)} clips needed, {len(missing)} missing")
        if os.environ.get("GITHUB_OUTPUT"):
            with open(os.environ["GITHUB_OUTPUT"], "a") as f:
                f.write(f"missing={len(missing)}\n")
        return
    if "--index-only" in sys.argv or not missing:
        return write_index(pairs)
    if not shutil.which("ffmpeg"):
        sys.exit("ffmpeg is required to encode mp3 clips")
    voices = resolve_voices()
    print("voices: " + ", ".join(f"{k}={n} (id {i})" for k, (i, n) in voices.items()))
    print(f"voicing {len(missing)} clips")
    failed = 0
    with cf.ThreadPoolExecutor(max_workers=3) as pool:
        futures = {pool.submit(synth, v, t, voices[v][0]): (v, t) for v, t in missing}
        for i, fut in enumerate(cf.as_completed(futures), 1):
            try:
                fut.result()
            except Exception as e:  # keep going; the site falls back to the browser voice
                failed += 1
                print(f"  ! {futures[fut]!r}: {e}")
            if i % 50 == 0:
                print(f"  {i}/{len(missing)}")
    write_index(pairs, {k: n for k, (_, n) in voices.items()})
    if failed:
        print(f"{failed} clip(s) failed")


if __name__ == "__main__":
    main()
