# Nihongo Path 道: a Genki I companion

A free, animated practice site that follows the lesson order of **Genki I (3rd ed.)**: kana charts with stroke-order animation, flashcards, colour-coded grammar, quizzes and mini-games. Available in English and Arabic.

**🌐 View the website: https://mohamed-elmanzalawi.github.io/japanese_course/**

> 📖 This is an **unofficial companion for people who own the book**. Please buy Genki. All content here is original, and no book text or audio is included. Japanese audio is recorded automatically with the free [VOICEVOX](https://voicevox.hiroshiba.jp) engine during deploy.

## Run locally
No build step. Python is enough:
```bash
cd site
python3 -m http.server 8000
# open http://localhost:8000
```

## Credits
Kana stroke data: [KanjiVG](https://kanjivg.tagaini.net) © Ulrich Apel, CC BY-SA 3.0 (`site/assets/kana-strokes.json`).
