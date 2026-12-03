"""Stamp the build id into the site before deploying.

Replaces %BUILD% in site/index.html (cache-busting ?v= on CSS/JS) and writes
site/version.json, which open pages poll to auto-refresh after a deploy.
Usage: python3 scripts/stamp_version.py <build-id>
"""
import json
import pathlib
import sys
import time

site = pathlib.Path(__file__).resolve().parent.parent / "site"
build = (sys.argv[1] if len(sys.argv) > 1 else str(int(time.time())))[:12]

index = site / "index.html"
index.write_text(index.read_text(encoding="utf-8").replace("%BUILD%", build), encoding="utf-8")
(site / "version.json").write_text(json.dumps({"v": build, "t": int(time.time())}), encoding="utf-8")
sw = site / "sw.js"
sw.write_text(sw.read_text(encoding="utf-8").replace("nihongo-path-v1", f"nihongo-path-{build}"), encoding="utf-8")
print(f"stamped build {build}")
