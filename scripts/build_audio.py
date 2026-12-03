"""Pre-record natural Japanese audio for everything the site can speak.

Collects every Japanese string the site plays (vocab, dialogues, grammar
examples, exercises, kana, game answers), voices the ones that don't have a
clip yet with a VOICEVOX engine, converts them to small mp3s and writes
site/audio/index.json, which the site uses to find clips. Anything without a
clip falls back to the browser's built-in voice.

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

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
AUDIO = SITE / "audio"
ENGINE = os.environ.get("VOICEVOX_URL", "http://127.0.0.1:50021").rstrip("/")
# Preferred VOICEVOX voices (calm, clear). The first one the engine offers is used.
VOICES = ["冥鳴ひまり", "四国めたん", "春日部つむぎ"]
JP = re.compile(r"[぀-ヿ一-鿿]")


def norm(text):
    """Same normalisation as speak() in site/js/tts.js."""
    return re.sub(r"[＿_]+", "、", str(text)).strip()


def clip_name(text):
    return hashlib.sha1(norm(text).encode("utf-8")).hexdigest()[:16] + ".mp3"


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
    return (_under10000(man) + "まん" if man else "") + _under10000(rest)


HOURS = ["", "いちじ", "にじ", "さんじ", "よじ", "ごじ", "ろくじ", "しちじ", "はちじ", "くじ", "じゅうじ", "じゅういちじ", "じゅうにじ"]
FUN = {0: "", 5: "ごふん", 10: "じゅっぷん", 15: "じゅうごふん", 20: "にじゅっぷん", 25: "にじゅうごふん", 30: "はん",
       35: "さんじゅうごふん", 40: "よんじゅっぷん", 45: "よんじゅうごふん", 50: "ごじゅっぷん", 55: "ごじゅうごふん"}
# Keep in sync with site/js/games/index.js
CLOCK_MINUTES = [0, 30, 15, 45, 10, 20, 40, 5]
PRICES = [100, 300, 600, 800, 150, 250, 380, 1000, 1500, 3000, 3800, 6000, 8000, 8500, 12000, 25000, 30000, 600, 860, 4300]
TEST_PHRASE = "こんにちは。にほんごを べんきょうしましょう。"


def collect():
    texts = set()

    def add(t):
        if t and JP.search(str(t)):
            texts.add(norm(t))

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
            add(ln.get("kana") or ln["jp"])
        verbs = []
        for v in d["vocab"]:
            add(v["kana"]); add(v["jp"])
            if v.get("verb"):
                verbs.append(v)
        for g in d["grammar"]:
            for ex in g.get("examples", []):
                add("".join(p["t"] for p in ex["parts"]))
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
    return sorted(texts)


def pick_voice():
    speakers = json.load(urllib.request.urlopen(f"{ENGINE}/speakers", timeout=30))
    for want in VOICES:
        for sp in speakers:
            if sp["name"] == want:
                style = next((s for s in sp["styles"] if s["name"] == "ノーマル"), sp["styles"][0])
                return style["id"], sp["name"]
    sp = speakers[0]
    return sp["styles"][0]["id"], sp["name"]


def synth(text, speaker):
    q = urllib.parse.urlencode({"text": text, "speaker": speaker})
    req = urllib.request.Request(f"{ENGINE}/audio_query?{q}", method="POST")
    query = json.load(urllib.request.urlopen(req, timeout=120))
    query["outputSamplingRate"] = 24000
    query["prePhonemeLength"] = 0.05
    query["postPhonemeLength"] = 0.15
    req = urllib.request.Request(f"{ENGINE}/synthesis?speaker={speaker}", data=json.dumps(query).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST")
    wav = urllib.request.urlopen(req, timeout=300).read()
    out = AUDIO / clip_name(text)
    tmp = out.with_suffix(".tmp.mp3")
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", "pipe:0", "-ac", "1", "-b:a", "48k", str(tmp)],
                   input=wav, check=True)
    tmp.replace(out)


def write_index(texts, credit=None):
    meta = AUDIO / "index.json"
    old = json.loads(meta.read_text(encoding="utf-8")) if meta.exists() else {}
    credit = credit or old.get("credit")
    needed = {clip_name(t) for t in texts}
    for f in AUDIO.glob("*.mp3"):  # drop clips nothing uses any more
        if f.name not in needed:
            f.unlink()
    clips = {t: clip_name(t) for t in texts if (AUDIO / clip_name(t)).exists()}
    meta.write_text(json.dumps({"credit": credit, "clips": clips}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"index: {len(clips)}/{len(texts)} texts have a clip" + (f" · {credit}" if credit else ""))


def main():
    AUDIO.mkdir(parents=True, exist_ok=True)
    texts = collect()
    missing = [t for t in texts if not (AUDIO / clip_name(t)).exists()]
    if "--check" in sys.argv:
        print(f"{len(texts)} texts, {len(missing)} missing clips")
        if os.environ.get("GITHUB_OUTPUT"):
            with open(os.environ["GITHUB_OUTPUT"], "a") as f:
                f.write(f"missing={len(missing)}\n")
        return
    if "--index-only" in sys.argv or not missing:
        return write_index(texts)
    if not shutil.which("ffmpeg"):
        sys.exit("ffmpeg is required to encode mp3 clips")
    speaker, name = pick_voice()
    credit = f"VOICEVOX:{name}"
    print(f"voicing {len(missing)} clips with {credit} (style id {speaker})")
    failed = 0
    with cf.ThreadPoolExecutor(max_workers=3) as pool:
        futures = {pool.submit(synth, t, speaker): t for t in missing}
        for i, fut in enumerate(cf.as_completed(futures), 1):
            try:
                fut.result()
            except Exception as e:  # keep going; the site falls back to the browser voice
                failed += 1
                print(f"  ! {futures[fut]!r}: {e}")
            if i % 50 == 0:
                print(f"  {i}/{len(missing)}")
    write_index(texts, credit)
    if failed:
        print(f"{failed} clip(s) failed")


if __name__ == "__main__":
    main()
