#!/usr/bin/env python3
"""Assemble index.html, style.css and app.js from src/ parts."""
import pathlib, sys

ROOT = pathlib.Path(__file__).parent
SRC = ROOT / "src"
OUT = ROOT


def join(folder, pattern, dest):
    files = sorted((SRC / folder).glob(pattern))
    if not files:
        sys.exit(f"no files for {folder}/{pattern}")
    body = "\n".join(f.read_text(encoding="utf-8").rstrip() + "\n" for f in files)
    (OUT / dest).write_text(body, encoding="utf-8")
    print(f"{dest}: {len(files)} parts, {len(body)/1024:.1f} KB")


join("parts", "*.html", "index.html")
join("css", "*.css", "assets/style.css")
join("js", "*.js", "assets/app.js")
