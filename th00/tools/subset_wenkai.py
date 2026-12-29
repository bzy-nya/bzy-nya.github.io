"""Build the campaign's horizontal Chinese webfont. See assets/fonts/README.md."""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import re
import sys
import tarfile
from tempfile import TemporaryDirectory

from fontTools.merge import Merger
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
PACKAGE_SHA256 = "f7ceaaf60568ebae637e09fe061a6bc36cfee3f134c742362322db055f1f1e97"
CHINESE = re.compile(r"[\u3400-\u9fff\uf900-\ufaff\U00020000-\U000323af·—‘’“”…、。　「」『』・！，；：？（）＋＆～《》]")


def version_reference(source, asset):
    """Keep the stylesheet and font in sync on cached static sites."""
    digest = sha256(asset.read_bytes()).hexdigest()[:10]
    original = source.read_text(encoding="utf-8")
    updated, count = re.subn(
        rf"""/{re.escape(asset.name)}(?:\?v=[\w.-]+)?(?=['"])""",
        f"/{asset.name}?v={digest}", original,
    )
    if count != 1:
        raise ValueError(f"Expected one reference to {asset.name} in {source}")
    if updated != original:
        source.write_text(updated, encoding="utf-8")


def build(package):
    if sha256(package.read_bytes()).hexdigest() != PACKAGE_SHA256:
        raise ValueError("Expected lxgw-wenkai-screen-web 1.530.0")
    sources = [p for p in (ROOT / "js").rglob("*.js") if "vendor" not in p.parts]
    sources.extend([ROOT / "index.html", ROOT / "assets/music/astral/cues.json"])
    characters = {ord(c) for p in sources for c in CHINESE.findall(p.read_text(encoding="utf-8"))}
    remaining = characters.copy()
    options = Options()
    options.name_IDs = ["*"]
    options.name_languages = ["*"]
    options.drop_tables.extend(["GPOS", "GSUB", "GDEF", "vhea", "vmtx"])
    with TemporaryDirectory() as tmp, tarfile.open(package) as archive:
        parts = []
        for item in archive:
            if not re.fullmatch(r"package/lxgwwenkaiscreen/\d+\.woff2", item.name):
                continue
            font = TTFont(BytesIO(archive.extractfile(item).read()), recalcTimestamp=False)
            keep = remaining.intersection(font.getBestCmap())
            if not keep:
                continue
            remaining.difference_update(keep)
            subset = Subsetter(options)
            subset.populate(unicodes=keep)
            subset.subset(font)
            font.flavor = None
            if not parts:
                # FontTools' merger otherwise stamps each build with the current time.
                timestamps = font["head"].created, font["head"].modified
            parts.append(Path(tmp) / f"{len(parts)}.ttf")
            font.save(parts[-1])
            if not remaining:
                break
        if remaining:
            raise ValueError("Missing glyphs: " + "".join(map(chr, sorted(remaining))))
        combined = Merger().merge(parts)
    subset = Subsetter(options)
    subset.populate(unicodes=characters)
    subset.subset(combined)
    combined.recalcTimestamp = False
    combined["head"].created, combined["head"].modified = timestamps
    combined.flavor = "woff2"
    out = ROOT / "assets/fonts/wenkai-screen.woff2"
    out.parent.mkdir(exist_ok=True)
    combined.save(out)
    if TTFont(out).getBestCmap().keys() != characters:
        raise ValueError("Unexpected character map")
    stylesheet = ROOT / "css/styles.css"
    version_reference(stylesheet, out)
    version_reference(ROOT / "index.html", stylesheet)
    print(f"{len(characters)} characters, {out.stat().st_size} bytes")


if __name__ == "__main__":
    build(Path(sys.argv[1]))
