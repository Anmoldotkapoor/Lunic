#!/usr/bin/env python3
"""Build the public Lunic site for GitHub Pages, including project subpaths."""
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit
import re
import shutil
import hashlib
import subprocess

ROOT = Path(__file__).resolve().parent.parent
DESTINATION = ROOT / "_site"
ASSET_TYPES = {".webp", ".svg", ".png", ".jpg", ".jpeg", ".gif", ".avif", ".ico", ".woff", ".woff2", ".ttf", ".otf"}

class References(HTMLParser):
    def __init__(self):
        super().__init__()
        self.files = set()
    def handle_starttag(self, tag, attributes):
        for name, value in attributes:
            if name not in {"src", "href"} or not value or value.startswith("#"):
                continue
            if urlsplit(value).scheme or value.startswith("//"):
                continue
            assert value.startswith("./"), f"Use a project-relative URL: {value}"
            self.files.add(urlsplit(value).path.removeprefix("./"))

def build():
    html = (ROOT / "index.html").read_text()
    assert "__lunic_events" not in html
    assert "noindex" not in html.lower() and "nofollow" not in html.lower(), "Production indexing is blocked"
    references = References()
    references.feed(html)
    names = {"index.html"}
    for name in references.files:
        if name.endswith(".html"):
            continue  # Direct links to the guides generated below.
        source = (ROOT / name).resolve()
        assert source.is_relative_to(ROOT) and source.is_file(), f"Missing reference: {name}"
        if source.suffix in {".js", ".css"}:
            names.add(name)
    for source in (ROOT / "assets").rglob("*"):
        if source.is_file() and source.suffix.lower() in ASSET_TYPES and not any(part.startswith(".") for part in source.relative_to(ROOT).parts):
            names.add(source.relative_to(ROOT).as_posix())
    if DESTINATION.exists():
        shutil.rmtree(DESTINATION)
    DESTINATION.mkdir()
    for name in sorted(names):
        source = ROOT / name
        target = DESTINATION / name
        target.parent.mkdir(parents=True, exist_ok=True)
        if name == "index.html":
            target.write_text(html)
        else:
            shutil.copyfile(source, target)
    # Preserve source order and global scope while reducing separate stylesheet/script
    # requests to two. Content hashes keep returning visitors on the new release.
    runtime_requests = 0
    for extension, pattern in [
        ("css", r'<link rel="stylesheet" href="\./([^"\s]+\.css)">'),
        ("js", r'<script src="\./([^"\s]+\.js)" defer></script>'),
    ]:
        sources = re.findall(pattern, html)
        assert sources, f"No {extension} sources to bundle"
        runtime_requests += len(sources)
        separator = "\n;\n" if extension == "js" else "\n"
        content = separator.join((DESTINATION / name).read_text() for name in sources)
        # CSS comments are non-runtime source notes; strings and rules stay intact.
        if extension == "css":
            content = re.sub(r"/\*.*?\*/", "", content, flags=re.S)
            content = re.sub(r"\n\s*\n", "\n", content)
        digest = hashlib.sha256(content.encode()).hexdigest()[:12]
        bundle = f"lunic.{digest}.{extension}"
        (DESTINATION / bundle).write_text(content)
        tag = f'<link rel="stylesheet" href="./{bundle}">' if extension == "css" else f'<script src="./{bundle}" defer></script>'
        html = re.sub(pattern, lambda match: tag if match.group(1) == sources[0] else "", html)
        for name in sources:
            (DESTINATION / name).unlink()
    (DESTINATION / 'index.html').write_text(html)
    (DESTINATION / ".nojekyll").touch()
    subprocess.run(["node", "scripts/guides.mjs"], cwd=ROOT, check=True)
    html = (DESTINATION / "index.html").read_text()
    references = References()
    references.feed(html)
    for name in references.files:
        assert (DESTINATION / name).is_file(), f"Asset was not included: {name}"
    for stylesheet in DESTINATION.glob("*.css"):
        for value in re.findall(r"url\(\s*['\"]?([^\s)'\"]+)", stylesheet.read_text()):
            if value.startswith(("data:", "https:", "#")):
                continue
            assert not value.startswith("/"), f"Root-only asset URL: {value}"
            assert (stylesheet.parent / value).is_file(), f"Missing CSS asset: {value}"
    for script in DESTINATION.glob("*.js"):
        assert 'src="/assets/' not in script.read_text(), f"Root-only dynamic image URL in {script.name}"
    print(f"Built {sum(p.is_file() for p in DESTINATION.rglob('*'))} public files in _site/ for GitHub Pages. CSS/JS requests: {runtime_requests} → 2.")
    return DESTINATION

if __name__ == "__main__":
    build()
