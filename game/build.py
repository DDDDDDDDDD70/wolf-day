#!/usr/bin/env python3
"""Build index.html (release: sprites inlined as WebP data URLs, test hook stripped) and index.test.html (same, with window.WD)."""
import base64, json, pathlib, re
here = pathlib.Path(__file__).parent
src = (here / "src/game.html").read_text(encoding="utf-8")
sp = here.parent / "art-v2/sprites"
assets = {p.stem: "data:image/webp;base64," + base64.b64encode(p.read_bytes()).decode() for p in sorted(sp.glob("*.webp"))}
assert src.count("__ASSETS__") == 1
full = src.replace("__ASSETS__", json.dumps(assets, separators=(",", ":")))
(here / "index.test.html").write_text(full, encoding="utf-8")
release = re.sub(r"/\*TEST_HOOK\*/.*?/\*END_TEST_HOOK\*/\n?", "", full, flags=re.S)
assert "window.WD" not in release
(here / "index.html").write_text(release, encoding="utf-8")
size = (here / "index.html").stat().st_size
assert size <= 3 * 1024 * 1024, size
print(f"{len(assets)} images, index.html {size // 1024} KB")
