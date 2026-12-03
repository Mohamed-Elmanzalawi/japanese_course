# Nihongo Path 道: a Genki I companion

A free, animated practice site that follows the lesson order of **Genki I (3rd ed.)**: kana charts with stroke-order animation, flashcards, colour-coded grammar, quizzes and mini-games. Available in English and Arabic.

> 📖 This is an **unofficial companion for people who own the book**. Please buy Genki. All content here is original, and no book text or audio is included. Audio uses the browser's built-in Japanese text-to-speech.

## Run locally
No build step. Python is enough:
```bash
cd site
python3 -m http.server 8000
# open http://localhost:8000
```

## Deploy
Every push to `main` runs [.github/workflows/deploy.yml](.github/workflows/deploy.yml). It:
1. validates lesson content (`scripts/validate_content.py`)
2. stamps the commit id into `index.html` and `version.json` (`scripts/stamp_version.py`)
3. publishes `site/` to GitHub Pages

One-time setup: in the repo go to **Settings → Pages → Source: GitHub Actions**.

### Instant updates
Open tabs poll `version.json` every 60 s and on focus. When a new deploy lands, the page reloads by itself, or shows a "Refresh" toast if the learner is mid-quiz. A network-first service worker makes sure the reload gets fresh files. Nobody has to hard-refresh.

## Add a lesson
1. Write `site/content/lessons/lNN.json` following [docs/CONTENT_FORMAT.md](docs/CONTENT_FORMAT.md).
2. Add it to `site/content/lessons/index.json` (and remove it from `comingSoon`).
3. Run `python3 scripts/validate_content.py`.

## Layout
```
site/index.html, sw.js           page shell + service worker
site/js/app.js                   entry; router.js, i18n.js, store.js, tts.js, updater.js
site/js/views/                   home, kana, lesson (6 tabs), review, about
site/js/components/              quiz engine, scenes (SVG), stroke player, ui (toast/modal/confetti)
site/js/games/                   memory, speed round, clock, price, verb dojo, kana rain
site/content/                    kana.json + lessons/*.json
site/i18n/                       en.json, ar.json (UI strings)
```

## Credits
Kana stroke data: [KanjiVG](https://kanjivg.tagaini.net) © Ulrich Apel, CC BY-SA 3.0 (`site/assets/kana-strokes.json`).
