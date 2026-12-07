#!/usr/bin/env python3
"""Build index.html (release: sprites inlined as WebP data URLs, test hook stripped) and index.test.html (same, with window.WD).
Sprites: art-wh/sprites (荒野猎手 art) plus the props and hares kept from art-v2/sprites."""
import base64, json, pathlib, re
here = pathlib.Path(__file__).parent
src = (here / "src/game.html").read_text(encoding="utf-8")
KEEP_V2 = re.compile(r"^(hare|jumpy)_|^(tree_|rock_|bush_|grass_)|^(burrow|den)$")
files = [p for p in sorted((here.parent / "art-v2/sprites").glob("*.webp")) if KEEP_V2.search(p.stem)]
files += sorted((here.parent / "art-wh/sprites").glob("*.webp"))
assets = {p.stem: "data:image/webp;base64," + base64.b64encode(p.read_bytes()).decode() for p in files}
assert src.count("__ASSETS__") == 1
full = src.replace("__ASSETS__", json.dumps(assets, separators=(",", ":")))
(here / "index.test.html").write_text(full, encoding="utf-8")
release = re.sub(r"/\*TEST_HOOK\*/.*?/\*END_TEST_HOOK\*/\n?", "", full, flags=re.S)
assert "window.WD" not in release
(here / "index.html").write_text(release, encoding="utf-8")
size = (here / "index.html").stat().st_size
assert size <= 3 * 1024 * 1024, size
print(f"{len(assets)} images, index.html {size // 1024} KB")
