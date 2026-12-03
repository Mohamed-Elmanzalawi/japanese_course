"""Tap-a-word glossary: the same lookup the site does in site/js/components/gloss.js.

Japanese snippets inside English/Arabic text (explanations, tips, rules…) become tappable.
A snippet is looked up in this order:
  1. content/glossary.json (exact key, then with a leading/trailing 〜 removed)
  2. particles, then lesson vocab (jp, kana and the polite masu form)
  3. a single kana letter (from content/kana.json)
  4. otherwise it is split into the fewest known pieces (がくせいです → がくせい + です)
Keep this file and gloss.js in step.
"""
import json
import re
from pathlib import Path

SITE = Path(__file__).resolve().parent.parent / "site"
# Kana/kanji runs. ・ (U+30FB) is left out so これ・それ・あれ becomes three words.
JP_RUN = re.compile(r"[ぁ-ゟ゠-ヺー-ヿ㐀-鿿々〆〜～]+")
TILDE = "〜～"
PARTICLE_SAY = {"wa": "わ", "e": "え", "o": "お"}
MAX_PIECE = 12


def snippets(text):
    """Japanese runs in a piece of (possibly HTML) text, ignoring runs that are only 〜."""
    plain = re.sub(r"<[^>]+>", " ", text)
    return [m for m in JP_RUN.findall(plain) if m.strip(TILDE)]


def load():
    """Return (words, pieces, letters): key → entry dicts with w, kana, romaji, en, ar, say.

    words: whole-snippet lookup. pieces: what longer words are split into. They differ only for
    glossary entries marked "alone": true (さん alone is "Mr./Ms.", but inside さんじゅう it is "three")."""
    words, pieces, letters = {}, {}, {}

    def put(key, entry):
        key = key.strip(TILDE)
        if key and key not in words:
            words[key] = entry
        if key and key not in pieces:
            pieces[key] = entry

    gloss = json.loads((SITE / "content/glossary.json").read_text(encoding="utf-8"))
    for k, e in gloss.items():
        if k.startswith("_"):
            continue
        words[k] = {"w": k, **e}  # a key like 〜さん matches only that exact snippet
        if not e.get("alone"):
            pieces[k] = words[k]
    parts = json.loads((SITE / "content/basics/particles.json").read_text(encoding="utf-8"))
    for p in parts["particles"]:
        put(p["p"], {"w": p["p"], "kana": p["p"], "romaji": p["read"], "en": p["name"]["en"], "ar": p["name"]["ar"],
                     "say": PARTICLE_SAY.get(p["read"], p["p"]), "particle": True})
    index = json.loads((SITE / "content/lessons/index.json").read_text(encoding="utf-8"))
    for meta in index["lessons"]:
        d = json.loads((SITE / f"content/lessons/{meta['id']}.json").read_text(encoding="utf-8"))
        for v in d.get("vocab", []):
            base = {"kana": v["kana"], "romaji": v["romaji"], "en": v["en"], "ar": v["ar"]}
            put(v["jp"], {"w": v["jp"], **base})
            put(v["kana"], {"w": v["kana"], **base})
            if v.get("masu"):
                put(v["masu"], {"w": v["masu"], "kana": v["masu"], "romaji": None, "en": v["en"], "ar": v["ar"]})
    kana = json.loads((SITE / "content/kana.json").read_text(encoding="utf-8"))
    for group in ("basic", "dakuten", "yoon"):
        for row in kana[group]:
            for h, k, r in zip(row["h"], row["k"], row["r"]):
                letters[h] = {"w": h, "romaji": r, "letter": "h"}
                letters[k] = {"w": k, "romaji": r, "letter": "k"}
    return words, pieces, letters


def segment(s, words):
    """Fewest known pieces covering s (ties: longer first piece), or None."""
    n = len(s)
    best = [None] * (n + 1)
    best[n] = []
    for i in range(n - 1, -1, -1):
        for j in range(min(n, i + MAX_PIECE), i, -1):
            if s[i:j] in words and best[j] is not None:
                cand = [s[i:j]] + best[j]
                if best[i] is None or len(cand) < len(best[i]):
                    best[i] = cand
    return best[0]


def resolve(s, words, pieces, letters):
    """List of entries for snippet s (one entry, or the pieces it splits into), or None."""
    if s in words:
        return [words[s]]
    core = s.strip(TILDE)
    if core in words:
        return [words[core]]
    if core in letters:
        return [letters[core]]
    split = segment(core, pieces)
    return [pieces[p] for p in split] if split else None


def say_text(s, entries):
    """What the narrator reads for a snippet (None = nothing to read)."""
    if len(entries) == 1:
        e = entries[0]
        if e.get("say") is False:
            return None
        return e["say"] if isinstance(e.get("say"), str) else (e.get("kana") or e["w"])
    return s.strip(TILDE)


def prose_snippets():
    """{snippet: where} for Japanese inside en/ar text the site shows outside exercises."""
    found = {}

    def walk(v, where, skip):
        if isinstance(v, dict):
            if isinstance(v.get("en"), str) and isinstance(v.get("ar"), str) and not skip:
                for lang in ("en", "ar"):
                    for s in snippets(v[lang]):
                        found.setdefault(s, where)
            for k, x in v.items():
                walk(x, f"{where}.{k}", skip or k in ("practice", "check"))
        elif isinstance(v, list):
            for i, x in enumerate(v):
                walk(x, f"{where}[{i}]", skip)
        elif isinstance(v, str) and where.startswith("i18n"):
            for s in snippets(v):
                found.setdefault(s, where)

    files = [SITE / "content/lessons" / f"{l['id']}.json"
             for l in json.loads((SITE / "content/lessons/index.json").read_text(encoding="utf-8"))["lessons"]]
    files += sorted((SITE / "content/basics").glob("*.json"))
    for f in files:
        walk(json.loads(f.read_text(encoding="utf-8")), f.name, False)
    for lang in ("en", "ar"):
        walk(json.loads((SITE / f"i18n/{lang}.json").read_text(encoding="utf-8")), f"i18n/{lang}", False)
    return found
