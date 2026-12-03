"""Check every lesson file before deploy. Exits non-zero on problems.

Checks: required fields, en+ar on every bilingual text, unique vocab ids,
answer indexes in range, one blank per fill item, romaji present, UI string
keys identical in en.json and ar.json, and a glossary meaning for every
Japanese word shown inside English/Arabic text (python3 scripts/validate_content.py --gloss
prints how each one is looked up).
"""
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent / "site"
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import glossary_lib  # noqa: E402
errors = []


def err(where, msg):
    errors.append(f"{where}: {msg}")


# Arabic on this site is Egyptian (مصري). These words only appear in فصحى.
MSA = re.compile(r"(?<![\w])(عندما|ماذا|لماذا|كيف|أين|متى|هذا|هذه|هؤلاء|ذلك|تلك|الذي|التي|الذين|سوف|ليس|ليست|لم|لن|يجب|يمكن|يمكنك|أيضًا|أيضا|فقط|الآن|غدًا|نعم|إذا|لكن|جدًا|جدا)(?![\w])")


def egyptian(text, where):
    m = MSA.findall(str(text))
    if m:
        err(where, f"فصحى word(s) {m} in Arabic, use Egyptian: {str(text)[:60]}")


def all_arabic(obj, where):
    """Run the Egyptian check on every "ar" value anywhere in a document."""
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k == "ar" and isinstance(v, str):
                egyptian(v, where)
            else:
                all_arabic(v, f"{where}.{k}")
    elif isinstance(obj, list):
        for i, x in enumerate(obj):
            all_arabic(x, f"{where}[{i}]")


def bi(obj, where):
    if not isinstance(obj, dict) or not str(obj.get("en", "")).strip() or not str(obj.get("ar", "")).strip():
        err(where, "needs non-empty 'en' and 'ar'")


def options(item, where):
    opts = item.get("options")
    if not isinstance(opts, list) or len(opts) < 2:
        return err(where, "needs 2+ options")
    for k, o in enumerate(opts):
        if isinstance(o, dict):
            bi(o, f"{where}.options[{k}]")
        elif not isinstance(o, str) or not o:
            err(where, f"bad option {k}")
    a = item.get("answer")
    if not isinstance(a, int) or not 0 <= a < len(opts):
        err(where, f"answer {a!r} out of range")
    # options must be distinguishable in every language
    for lang in ("en", "ar"):
        labels = [o.get(lang, "").strip() if isinstance(o, dict) else o for o in opts]
        if len(set(labels)) != len(labels):
            err(where, f"duplicate {lang} options: {labels}")


def check_item(item, where):
    typ = item.get("type")
    if typ == "mc":
        bi(item.get("prompt"), where + ".prompt"); options(item, where)
    elif typ == "fill":
        if str(item.get("jp", "")).count("＿＿") != 1:
            err(where, "fill needs exactly one ＿＿")
        bi(item, where); options(item, where)
    elif typ == "order":
        tiles = item.get("tiles")
        if not isinstance(tiles, list) or not 2 <= len(tiles) <= 8:
            err(where, "order needs 2–8 tiles")
        if "free" in item and (item["free"] is not True or not isinstance(tiles, list) or len(tiles) < 3):
            err(where, '"free" must be true and needs 3+ tiles (the last tile, the verb, stays last)')
        bi(item, where)
    elif typ == "type":
        bi(item.get("prompt"), where + ".prompt")
        if not item.get("answer"):
            err(where, "type needs answer")
    elif typ == "listen":
        if not item.get("say"):
            err(where, "listen needs say")
        options(item, where)
    else:
        err(where, f"unknown type {typ!r}")
    if "hint" in item:
        bi(item["hint"], where + ".hint")


CHAR_NAMES = {}
CATS = set()  # vocab categories with a translated label (i18n vocabCat)


def check_lesson(path, seen_ids):
    d = json.loads(path.read_text(encoding="utf-8"))
    w = path.name
    all_arabic(d, w)
    if d.get("culture"):
        bi(d["culture"].get("title"), w + ".culture.title"); bi(d["culture"].get("body"), w + ".culture.body")
    for key in ("id", "num", "title", "jp", "book", "scene", "goals", "dialogue", "vocab", "grammar", "practice"):
        if key not in d:
            err(w, f"missing {key}")
    bi(d.get("title"), w + ".title")
    for i, g in enumerate(d.get("goals", [])):
        bi(g, f"{w}.goals[{i}]")
    for i, ln in enumerate(d.get("dialogue", {}).get("lines", [])):
        bi(ln, f"{w}.dialogue[{i}]")
        if ln.get("speaker") not in ("a", "b"):
            err(f"{w}.dialogue[{i}]", "speaker must be a|b")
        if ln.get("name") not in CHAR_NAMES:
            err(f"{w}.dialogue[{i}]", f"name {ln.get('name')!r} is not in content/characters.json (needed for a consistent voice)")
    for i, v in enumerate(d.get("vocab", [])):
        where = f"{w}.vocab[{i}]"
        bi(v, where)
        for f in ("id", "jp", "kana", "romaji"):
            if not v.get(f):
                err(where, f"missing {f}")
        if v.get("id") in seen_ids:
            err(where, f"duplicate id {v.get('id')}")
        seen_ids.add(v.get("id"))
        if v.get("cat") and v["cat"] not in CATS:
            err(where, f"category {v['cat']!r} has no label: add it under \"vocabCat\" in i18n/en.json and ar.json")
        if v.get("verb") and not v.get("masu", "").endswith("ます"):
            err(where, "verb needs masu form")
    for i, g in enumerate(d.get("grammar", [])):
        where = f"{w}.grammar[{i}]"
        bi(g.get("title"), where + ".title"); bi(g.get("explain"), where + ".explain")
        for j, ex in enumerate(g.get("examples", [])):
            bi(ex, f"{where}.examples[{j}]")
            if not ex.get("parts"):
                err(f"{where}.examples[{j}]", "missing parts")
        if g.get("check"):
            check_item(g["check"], where + ".check")
    for i, it in enumerate(d.get("practice", [])):
        check_item(it, f"{w}.practice[{i}]")
    return d


def keys(d, p=""):
    for k, v in d.items():
        if isinstance(v, dict):
            yield from keys(v, p + k + ".")
        else:
            yield p + k


def check_examples(exs, where):
    for j, ex in enumerate(exs):
        bi(ex, f"{where}[{j}]")
        if not ex.get("parts"):
            err(f"{where}[{j}]", "missing parts")


def check_basics():
    b = ROOT / "content/basics"
    st = json.loads((b / "structure.json").read_text(encoding="utf-8"))
    all_arabic(st, "structure")
    for k in ("title", "intro"):
        bi(st.get(k), f"structure.{k}")
    for i, r in enumerate(st.get("rules", [])):
        bi(r.get("title"), f"structure.rules[{i}].title"); bi(r.get("body"), f"structure.rules[{i}].body")
    for i, bd in enumerate(st.get("builds", [])):
        bi(bd.get("title"), f"structure.builds[{i}].title"); bi(bd.get("explain"), f"structure.builds[{i}].explain")
        check_examples(bd.get("frames", []), f"structure.builds[{i}].frames")
    check_examples(st.get("compare", []), "structure.compare")
    for i, it in enumerate(st.get("practice", [])):
        check_item(it, f"structure.practice[{i}]")
    pa = json.loads((b / "particles.json").read_text(encoding="utf-8"))
    all_arabic(pa, "particles")
    for k in ("title", "intro"):
        bi(pa.get(k), f"particles.{k}")
    for i, p in enumerate(pa.get("particles", [])):
        for k in ("name", "job", "explain"):
            bi(p.get(k), f"particles[{i}].{k}")
        if p.get("mistake"):
            bi(p["mistake"], f"particles[{i}].mistake")
        check_examples(p.get("examples", []), f"particles[{i}].examples")
    for i, pr in enumerate(pa.get("pairs", [])):
        bi(pr.get("title"), f"pairs[{i}].title"); bi(pr.get("explain"), f"pairs[{i}].explain")
        check_examples(pr.get("examples", []), f"pairs[{i}].examples")
    for i, it in enumerate(pa.get("practice", [])):
        check_item(it, f"particles.practice[{i}]")
    # Basics can be opened before the lessons: every rule, demo and question says which lesson teaches it
    ids = {l["id"] for l in json.loads((ROOT / "content/lessons/index.json").read_text(encoding="utf-8"))["lessons"]}
    for name, d, keys in (("structure", st, ("rules", "builds", "compare", "practice")), ("particles", pa, ("pairs", "practice"))):
        for k in keys:
            for i, x in enumerate(d.get(k, [])):
                if x.get("lesson") not in ids:
                    err(f"{name}.{k}[{i}]", f'needs "lesson": the id of the lesson that teaches it (one of {sorted(ids)})')


def load_characters():
    c = json.loads((ROOT / "content/characters.json").read_text(encoding="utf-8"))
    voices = [c["narrator"]["voice"]]
    for key, ch in c["characters"].items():
        for n in ch["names"]:
            CHAR_NAMES[n] = key
        voices.append(ch["voice"])
        if ch.get("gender") not in ("f", "m"):
            err(f"characters.{key}", "gender must be f|m")
    if len(set(voices)) != len(voices):
        err("characters.json", f"each character (and the narrator) needs a different voice: {voices}")


def leaves(d, p=""):
    for k, v in d.items():
        if isinstance(v, dict):
            yield from leaves(v, p + k + ".")
        else:
            yield p + k, v


KANJI_CH = re.compile(r"[\u3400-\u9FFF々]")


def check_readings():
    """Every kanji shown in Japanese text must get a reading on top (util.ruby() in the site)."""
    t = "〜～"
    read = {}
    idx = json.loads((ROOT / "content/lessons/index.json").read_text(encoding="utf-8"))
    lessons = {l["id"]: json.loads((ROOT / "content/lessons" / f"{l['id']}.json").read_text(encoding="utf-8")) for l in idx["lessons"]}
    for d in lessons.values():
        for v in d.get("vocab", []):
            if KANJI_CH.search(v["jp"]):
                read.setdefault(v["jp"].strip(t), v["kana"])
                if v.get("masu"):  # same rule as site/js/components/readings.js: 読む/よむ + よみます → 読み = よみ
                    n = 0
                    while n < len(v["kana"]) - 1 and v["jp"][-1 - n] == v["kana"][-1 - n]:
                        n += 1
                    stem_k, stem_r, masu_stem = v["jp"][:len(v["jp"]) - n], v["kana"][:len(v["kana"]) - n], v["masu"][:-2]
                    if masu_stem.startswith(stem_r):
                        read.setdefault(stem_k + masu_stem[len(stem_r):], masu_stem)
    for k, e in json.loads((ROOT / "content/glossary.json").read_text(encoding="utf-8")).items():
        if not k.startswith("_") and KANJI_CH.search(k) and isinstance(e, dict) and e.get("kana") and e.get("ruby") is not False:
            read.setdefault(k.strip(t), e["kana"])
    maxw = max(map(len, read))

    def uncovered(text):
        i, out = 0, []
        while i < len(text):
            for n in range(min(maxw, len(text) - i), 0, -1):
                if text[i:i + n] in read:
                    i += n
                    break
            else:
                if KANJI_CH.match(text[i]):
                    out.append(text[i])
                i += 1
        return out

    def jp_strings(v, where):
        if isinstance(v, dict):
            for k, x in v.items():
                if k in ("en", "ar", "romaji", "title", "explain", "tips", "body", "goals", "hint", "prompt", "name", "job",
                         "mistake", "intro", "culture", "book", "vocab", "kana"):
                    continue
                yield from jp_strings(x, f"{where}.{k}")
        elif isinstance(v, list):
            for i, x in enumerate(v):
                yield from jp_strings(x, f"{where}[{i}]")
        elif isinstance(v, str) and KANJI_CH.search(v):
            yield where, v

    files = dict(lessons)
    for f in ("structure", "particles"):
        files[f] = json.loads((ROOT / f"content/basics/{f}.json").read_text(encoding="utf-8"))
    for name, d in files.items():
        for where, text in jp_strings(d, name):
            miss = uncovered(text)
            if miss:
                err(where, f"kanji {''.join(miss)!r} in {text!r} has no reading: add the word to a lesson's vocab or to content/glossary.json (with kana)")


def check_glossary(show=False):
    where = "content/glossary.json"
    gloss = json.loads((ROOT / where).read_text(encoding="utf-8"))
    for k, e in gloss.items():
        if k.startswith("_"):
            continue
        if not isinstance(e, dict) or not e.get("romaji") or not isinstance(e.get("en"), str) or not isinstance(e.get("ar"), str):
            err(f"{where}:{k}", "needs romaji, en and ar")
            continue
        egyptian(e["ar"], f"{where}:{k}")
        if re.search(r"[\u3400-\u9FFF々]", k) and not e.get("kana"):
            err(f"{where}:{k}", "has kanji: add its reading as kana")
        if "ruby" in e and e["ruby"] is not False:
            err(f"{where}:{k}", '"ruby" can only be false (no reading shown above the kanji)')
        if "alone" in e and e["alone"] is not True:
            err(f"{where}:{k}", '"alone" must be true')
        if "say" in e and not (e["say"] is False or isinstance(e["say"], str)):
            err(f"{where}:{k}", '"say" must be false or the kana to read')
    lookup = glossary_lib.load()
    for s, at in sorted(glossary_lib.prose_snippets().items(), key=lambda x: (len(x[0]), x[0])):
        r = glossary_lib.resolve(s, *lookup)
        if r is None:
            err(at, f"Japanese {s!r} has no meaning: add it to content/glossary.json")
        elif show:
            print(f"{s:<14} = " + " + ".join(e["w"] for e in r) + "   · " + " / ".join(e["en"] if "en" in e else "letter" for e in r))


def main():
    load_characters()
    CATS.update(json.loads((ROOT / "i18n/en.json").read_text(encoding="utf-8")).get("vocabCat", {}))
    check_basics()
    idx = json.loads((ROOT / "content/lessons/index.json").read_text(encoding="utf-8"))
    seen = set()
    for l in idx["lessons"]:
        p = ROOT / "content/lessons" / f"{l['id']}.json"
        if not p.exists():
            err("index.json", f"{p.name} missing")
            continue
        check_lesson(p, seen)
    en = json.loads((ROOT / "i18n/en.json").read_text(encoding="utf-8"))
    ar = json.loads((ROOT / "i18n/ar.json").read_text(encoding="utf-8"))
    for k, v in leaves(ar):
        egyptian(v, f"i18n/ar.json:{k}")
    all_arabic(idx, "index.json")
    diff = set(keys(en)) ^ set(keys(ar))
    if diff:
        err("i18n", f"key mismatch: {sorted(diff)}")
    json.loads((ROOT / "content/kana.json").read_text(encoding="utf-8"))
    check_glossary(show="--gloss" in sys.argv)
    check_readings()
    if errors:
        print("\n".join(errors))
        print(f"\n✗ {len(errors)} problem(s)")
        sys.exit(1)
    print(f"✓ content OK ({len(idx['lessons'])} lessons, {len(seen)} vocab)")


main()
