"""
Find all assets referenced from HTML/CSS in scraped_website/site/ that are
missing on disk, and fetch them from the Wayback Machine.

Run after scrape.py if it exited early. Idempotent.
"""
from __future__ import annotations

import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

SNAPSHOT = "20260211000905"
ORIGIN = "https://christthekingeastbourne.org"
WAYBACK = f"https://web.archive.org/web/{SNAPSHOT}id_/"

ROOT = Path(__file__).parent / "site"

ASSET_RE = re.compile(
    r'''(?:src|href|data-src|data-lazy-src|poster)\s*=\s*["']([^"']+)["']''',
    re.IGNORECASE,
)
SRCSET_RE = re.compile(r'''srcset\s*=\s*["']([^"']+)["']''', re.IGNORECASE)
URL_IN_CSS_RE = re.compile(r'''url\(\s*["']?([^"')]+)["']?\s*\)''', re.IGNORECASE)

HDRS = {"User-Agent": "Mozilla/5.0 (site-archival)"}


def candidate_paths(text: str) -> set[str]:
    paths: set[str] = set()
    for m in ASSET_RE.finditer(text):
        paths.add(m.group(1))
    for m in SRCSET_RE.finditer(text):
        for part in m.group(1).split(","):
            url = part.strip().split()[0] if part.strip() else ""
            if url:
                paths.add(url)
    for m in URL_IN_CSS_RE.finditer(text):
        paths.add(m.group(1))
    return paths


def normalise(url: str) -> str | None:
    if not url:
        return None
    if url.startswith(("#", "data:", "mailto:", "tel:", "javascript:", "//")):
        return None
    if url.startswith(("http://", "https://")):
        # only keep refs to our origin (allow with or without protocol)
        if "christthekingeastbourne.org" not in url:
            return None
        path = urllib.parse.urlparse(url).path
    else:
        # treat as origin-relative; strip query/fragment
        path = url
    path = path.split("?")[0].split("#")[0]
    if not path.startswith("/"):
        return None
    if path.endswith("/"):
        return None
    if path.startswith(("/wp-json", "/wp-admin", "/xmlrpc")):
        return None
    return path


def fetch(url: str, retries: int = 3) -> bytes | None:
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HDRS)
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read()
        except Exception as e:
            print(f"  ! retry {attempt + 1}/{retries}: {e}", file=sys.stderr)
            time.sleep(1.5 * (attempt + 1))
    return None


def main() -> None:
    # Collect every asset path referenced by any HTML or CSS file under ROOT
    referenced: set[str] = set()
    for p in ROOT.rglob("*"):
        if not p.is_file():
            continue
        if p.suffix.lower() not in {".html", ".htm", ".css"}:
            continue
        try:
            text = p.read_text(encoding="utf-8", errors="replace")
        except Exception:
            continue
        for raw in candidate_paths(text):
            norm = normalise(raw)
            if norm:
                referenced.add(norm)

    # Determine which are missing on disk
    missing = []
    for path in sorted(referenced):
        local = ROOT / path.lstrip("/")
        if not local.exists():
            missing.append(path)

    print(f"Referenced: {len(referenced)}; missing on disk: {len(missing)}")
    if not missing:
        print("Nothing to fetch.")
        return

    ok = fail = 0
    for i, path in enumerate(missing, 1):
        url = f"{WAYBACK}{ORIGIN}{path}"
        local = ROOT / path.lstrip("/")
        print(f"[{i}/{len(missing)}] {path}")
        data = fetch(url)
        if data is None:
            fail += 1
            print(f"  -> 404/failed (Wayback didn't have it)")
            continue
        local.parent.mkdir(parents=True, exist_ok=True)
        local.write_bytes(data)
        ok += 1

    print(f"\nDone. {ok} fetched, {fail} not available in archive.")


if __name__ == "__main__":
    main()
