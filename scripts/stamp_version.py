"""Stamp the build id into the site before deploying.

Replaces %BUILD% in site/index.html (cache-busting ?v= on CSS/JS), adds the
same ?v= to every relative import inside site/js (so a page never mixes old and
new modules, and the service worker can cache them for good), and writes
site/version.json, which open pages poll to auto-refresh after a deploy.
Usage: python3 scripts/stamp_version.py <build-id>
"""
import json
import pathlib
import re
import sys
import time

site = pathlib.Path(__file__).resolve().parent.parent / "site"
build = (sys.argv[1] if len(sys.argv) > 1 else str(int(time.time())))[:12]

index = site / "index.html"
index.write_text(index.read_text(encoding="utf-8").replace("%BUILD%", build), encoding="utf-8")
# './x.js' → './x.js?v=BUILD' in static imports, re-exports and import('./x.js')
IMPORT = re.compile(r"""((?:\bfrom|\bimport)\s*\(?\s*)(['"])(\.{1,2}/[^'"?]+\.js)\2""")
n = 0
for f in (site / "js").rglob("*.js"):
    src = f.read_text(encoding="utf-8")
    out, k = IMPORT.subn(lambda m: f"{m[1]}{m[2]}{m[3]}?v={build}{m[2]}", src)
    if k:
        f.write_text(out, encoding="utf-8"); n += k
(site / "version.json").write_text(json.dumps({"v": build, "t": int(time.time())}), encoding="utf-8")
sw = site / "sw.js"
sw.write_text(sw.read_text(encoding="utf-8").replace("nihongo-path-v1", f"nihongo-path-{build}"), encoding="utf-8")
print(f"stamped build {build} ({n} imports versioned)")
