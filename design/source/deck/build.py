"""Generate the local-file compatible data page for boards 161–193."""
from pathlib import Path
import json

source = Path(__file__).resolve().parent
design = source.parents[1]

def read_data(name):
    return json.loads((source / name).read_text(encoding="utf-8"))

def js(value):
    return json.dumps(value, ensure_ascii=False, indent=2).replace("</", "<\\/")

assets = {f.stem: "art/" + f.name for f in sorted((design / "art").glob("*.svg"))}
assets["bg"] = "art/white-wharf.png"
page = f"""<!doctype html>
<html lang="ko">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>소금길 · 항해 수첩</title>
<link rel="stylesheet" href="source/deck/view.css">
<body>
<div id="view"><main id="desk"><div id="root"></div><div id="toast" role="status"></div></main></div>
<!-- Generated from source/deck by build.py. Inlined data supports opening this file offline. -->
<script>
const db={js(read_data('db.json'))}
const rel={js(read_data('relic.json'))}
const arts={js(assets)}
</script>
<script src="source/deck/deck.js"></script></body></html>
"""
(design / "deck.html").write_text(page, encoding="utf-8")
