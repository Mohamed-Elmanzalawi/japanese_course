"""Check every lesson file before deploy. Exits non-zero on problems.

Checks: required fields, en+ar on every bilingual text, unique vocab ids,
answer indexes in range, one blank per fill item, romaji present, UI string
keys identical in en.json and ar.json.
"""
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent / "site"
errors = []


def err(where, msg):
    errors.append(f"{where}: {msg}")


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


def check_lesson(path, seen_ids):
    d = json.loads(path.read_text(encoding="utf-8"))
    w = path.name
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
    for i, v in enumerate(d.get("vocab", [])):
        where = f"{w}.vocab[{i}]"
        bi(v, where)
        for f in ("id", "jp", "kana", "romaji"):
            if not v.get(f):
                err(where, f"missing {f}")
        if v.get("id") in seen_ids:
            err(where, f"duplicate id {v.get('id')}")
        seen_ids.add(v.get("id"))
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


def main():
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
    diff = set(keys(en)) ^ set(keys(ar))
    if diff:
        err("i18n", f"key mismatch: {sorted(diff)}")
    json.loads((ROOT / "content/kana.json").read_text(encoding="utf-8"))
    if errors:
        print("\n".join(errors))
        print(f"\n✗ {len(errors)} problem(s)")
        sys.exit(1)
    print(f"✓ content OK ({len(idx['lessons'])} lessons, {len(seen)} vocab)")


main()
