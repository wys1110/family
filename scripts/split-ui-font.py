"""Optionally rebuild the two checked-in web fonts from the bundled OFL source.

Run with Python and fonttools[woff] (generated with 4.69.1 and Brotli 1.2.1).
When changing the binary assets, bump the revision here, the font URLs in
typography-system.css, and the stylesheet version in config.js together.
"""

from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
fonts = root / "assets" / "fonts"
source = fonts / "SUIT-Variable.woff2"
revision = "v1"

# Keep every character from the original except uncommon precomposed Hangul.
# UI strings may live in the HTML as well as script literals and CSS content.
sources = [root / "index.html", *root.glob("*.js"), *root.glob("*.css")]
characters = {character for path in sources for character in path.read_text()}
with TTFont(source) as font:
    supported = set(font.getBestCmap())
common = {c for c in supported if not 0xAC00 <= c <= 0xD7A3 or chr(c) in characters}

for label, codepoints in [("Common", common), ("Hangul", supported - common)]:
    with TTFont(source, recalcTimestamp=False) as font:
        options = subset.Options()
        options.name_IDs = ["*"]
        options.name_languages = ["*"]
        options.layout_features = ["*"]
        subsetter = subset.Subsetter(options=options)
        subsetter.populate(unicodes=codepoints)
        subsetter.subset(font)

        # The OFL reserves SUIT's primary name. Preserve the original notices.
        for rec in font["name"].names:
            if rec.nameID in {1, 2, 3, 4, 6, 16, 17, 25} or rec.nameID >= 256:
                updated = rec.toUnicode().replace("SUIT Variable", f"Family UI {label}")
                updated = updated.replace("SUITVariable", f"FamilyUI{label}")
                rec.string = updated.encode(rec.getEncoding())

        destination = fonts / f"family-ui-{label.lower()}-{revision}.woff2"
        font.save(destination)
        print(f"{destination.name}: {len(codepoints)} codepoints, {destination.stat().st_size} bytes")
