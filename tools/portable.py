"""Assemble the same Vite build as a private, standalone offline fallback."""

import base64
import hashlib
import html
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "release" / "MLS-Fieldbook-Portable.html"


def build():
    assets = ROOT / "dist" / "assets"
    (js,) = assets.glob("*.js")
    (css,) = assets.glob("*.css")
    script = js.read_text(encoding="utf8")
    styles = css.read_text(encoding="utf8")
    if (
        any(text in script.lower() for text in ("</script", "import.meta"))
        or "</style" in styles.lower()
    ):
        raise ValueError("Unexpected code in renderer output. Check portable bundling.")
    for font in assets.glob("*.woff2"):
        data = base64.b64encode(font.read_bytes()).decode("ascii")
        styles = styles.replace(
            "url(./" + font.name + ")", "url(data:font/woff2;base64," + data + ")"
        )
    if re.search(r"url\((?!data:)", styles):
        raise ValueError("Unbundled stylesheet resource")
    digest = base64.b64encode(hashlib.sha256(script.encode("utf8")).digest()).decode(
        "ascii"
    )
    licenses = html.escape(
        (ROOT / "THIRD_PARTY_NOTICES.txt").read_text(encoding="utf8")
    )
    # Vite normally inlines the small illustration. Refuse a build that loses it.
    if "data:image/svg" not in script:
        raise ValueError("Missing embedded artwork")
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-{digest}'; style-src 'unsafe-inline'; img-src data:; font-src data:; base-uri 'none'; form-action 'none'">
<title>MLS Fieldbook</title>
<style>{styles}</style>
</head>
<body>
<div id="root"></div>
<noscript>MLS Fieldbook requires JavaScript. Open this file in a desktop browser.</noscript>
<template id="third-party-notices"><pre>{licenses}</pre></template>
<script type="module">{script}</script>
</body>
</html>"""


if __name__ == "__main__":
    page = build()
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_bytes(page.encode("utf8"))
    print(f"Created {OUT.name} ({OUT.stat().st_size:,} bytes)")
