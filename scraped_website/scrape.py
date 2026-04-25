"""
Scrape the Wayback Machine archive of christthekingeastbourne.org (2026-02-11 snapshot)
into a self-contained static site under scraped_website/site/.

Uses Wayback's `id_` suffix (e.g. 20260211000905id_) which serves the raw archived
bytes without toolbar/JS injection and with original URL rewriting preserved.
"""
from __future__ import annotations

import re
import sys
import time
import urllib.request
import urllib.parse
from pathlib import Path
from urllib.parse import urlparse, urljoin

SNAPSHOT = "20260211000905"
ORIGIN = "https://christthekingeastbourne.org"
WAYBACK = f"https://web.archive.org/web/{SNAPSHOT}id_/"

OUT = Path(__file__).parent / "site"
OUT.mkdir(exist_ok=True)

# Pages to fetch as HTML. Discovered from the landing-page link scan.
PAGES = [
    "/",
    "/about-us/",
    "/announcments/",  # sic - typo in original
    "/can-you-help/",
    "/child-protection/",
    "/club-200/",
    "/contact/",
    "/cookie-policy/",
    "/daily-reading/",
    "/groups/",
    "/men-of-st-joseph/",
    "/newsletter/",
    "/newsletter-2/",
    "/offering-your-mass-intentions/",
    "/parish-hall-bookings/",
    "/parish-hall-bookings-2/",
    "/parish-safeguarding-policy/",
    "/prayers-group/",
    "/privacy/",
    "/regular-mass-times/",
    "/sacraments/",
    "/terms-conditions/",
    "/young-adults-group/",
    "/2022/01/25/let-the-children-live/",
]

HDRS = {"User-Agent": "Mozilla/5.0 (site-archival; contact=arkadiusz.kulpa.91@gmail.com)"}


def fetch(url: str, retries: int = 3, delay: float = 1.5) -> bytes | None:
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=HDRS)
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read()
        except Exception as e:
            print(f"  ! attempt {attempt + 1}/{retries} failed for {url}: {e}", file=sys.stderr)
            time.sleep(delay * (attempt + 1))
    return None


def path_to_local(path: str, kind: str = "page") -> Path:
    """Map a URL path to a local file path under OUT."""
    if path == "/" or path == "":
        return OUT / "index.html"
    clean = path.strip("/")
    if kind == "page":
        # WordPress pretty URLs → index.html inside a folder
        return OUT / clean / "index.html"
    # Asset: use path as-is
    return OUT / clean


# Collect asset URLs we need to download while processing pages
asset_queue: set[str] = set()


def strip_wayback(html: str) -> str:
    """Rewrite any remaining wayback URLs back to origin-relative or same-origin."""
    # https://web.archive.org/web/<DATE>[id_|im_|...]/https://christthekingeastbourne.org/path
    html = re.sub(
        r'https?://web\.archive\.org/web/\d+[a-z_]*/https?://christthekingeastbourne\.org',
        '',
        html,
    )
    # Any other wayback-wrapped external URL → unwrap to the original
    html = re.sub(
        r'https?://web\.archive\.org/web/\d+[a-z_]*/(https?://)',
        r'\1',
        html,
    )
    # origin URLs → root-relative
    html = html.replace("https://christthekingeastbourne.org", "")
    html = html.replace("http://christthekingeastbourne.org", "")
    return html


ASSET_RE = re.compile(
    r'''(?:src|href|data-src|data-lazy-src)\s*=\s*["']([^"']+)["']''',
    re.IGNORECASE,
)
SRCSET_RE = re.compile(r'''srcset\s*=\s*["']([^"']+)["']''', re.IGNORECASE)
URL_IN_CSS_RE = re.compile(r'''url\(\s*["']?([^"')]+)["']?\s*\)''', re.IGNORECASE)


def collect_assets(html_or_css: str, base_url: str) -> None:
    for m in ASSET_RE.finditer(html_or_css):
        _queue_if_asset(m.group(1), base_url)
    for m in SRCSET_RE.finditer(html_or_css):
        for part in m.group(1).split(","):
            url = part.strip().split()[0] if part.strip() else ""
            if url:
                _queue_if_asset(url, base_url)
    for m in URL_IN_CSS_RE.finditer(html_or_css):
        _queue_if_asset(m.group(1), base_url)


def _queue_if_asset(url: str, base_url: str) -> None:
    if not url or url.startswith("#") or url.startswith("data:") or url.startswith("mailto:") or url.startswith("tel:") or url.startswith("javascript:"):
        return
    # Normalise: strip wayback wrapper for URL detection
    cleaned = re.sub(
        r'https?://web\.archive\.org/web/\d+[a-z_]*/',
        '',
        url,
    )
    abs_url = urljoin(base_url, cleaned) if not cleaned.startswith("http") else cleaned
    parsed = urlparse(abs_url)
    if parsed.netloc and "christthekingeastbourne.org" not in parsed.netloc:
        # external asset - leave alone (fonts, CDN, etc. may or may not resolve)
        return
    path = parsed.path
    if not path or path.endswith("/"):
        return
    # Skip HTML pages already in PAGES
    if any(path == p or path == p.rstrip("/") for p in PAGES):
        return
    # Skip WP internals we don't need
    if path.startswith("/wp-json") or path.startswith("/wp-admin") or path.startswith("/xmlrpc"):
        return
    asset_queue.add(path)


def save(local_path: Path, content: bytes) -> None:
    local_path.parent.mkdir(parents=True, exist_ok=True)
    local_path.write_bytes(content)


def main() -> None:
    pages_ok = pages_fail = 0

    # 1) Download pages
    for p in PAGES:
        url = f"{WAYBACK}{ORIGIN}{p}"
        print(f"PAGE  {p}")
        data = fetch(url)
        if data is None:
            pages_fail += 1
            continue
        try:
            html = data.decode("utf-8", errors="replace")
        except Exception:
            html = data.decode("latin-1", errors="replace")
        html = strip_wayback(html)
        collect_assets(html, f"{ORIGIN}{p}")
        save(path_to_local(p, "page"), html.encode("utf-8"))
        pages_ok += 1

    print(f"\n{len(asset_queue)} assets discovered. Downloading…\n")

    # 2) Download assets
    assets_ok = assets_fail = 0
    processed_css: set[str] = set()
    pending = list(asset_queue)
    while pending:
        path = pending.pop()
        url = f"{WAYBACK}{ORIGIN}{path}"
        local = path_to_local(path, "asset")
        if local.exists():
            continue
        data = fetch(url)
        if data is None:
            assets_fail += 1
            continue
        save(local, data)
        # If CSS, scan for further url() refs
        if path.endswith(".css") and path not in processed_css:
            processed_css.add(path)
            try:
                css = data.decode("utf-8", errors="replace")
                before = set(asset_queue)
                collect_assets(css, f"{ORIGIN}{path}")
                new = asset_queue - before
                pending.extend(new)
            except Exception:
                pass
        assets_ok += 1

    print(f"\n=== DONE ===")
    print(f"Pages:  {pages_ok} ok, {pages_fail} failed")
    print(f"Assets: {assets_ok} ok, {assets_fail} failed")


if __name__ == "__main__":
    main()
