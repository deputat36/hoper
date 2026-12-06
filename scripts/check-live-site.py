#!/usr/bin/env python3
"""Smoke-test the real GitHub Pages custom domain after a successful deployment."""
from argparse import ArgumentParser
from html.parser import HTMLParser
from pathlib import Path
from time import sleep
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
import sys
from hashlib import sha256
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
HOST = (ROOT / "CNAME").read_text(encoding="utf-8").strip()
BASE = "https://" + HOST
TIMEOUT = 20

class Page(HTMLParser):
    def __init__(self, body):
        super().__init__(convert_charrefs=True)
        self.title = []
        self.h1 = 0
        self.canonical = []
        self.description = []
        self.robots = ""
        self.ids = set()
        self._title = False
        self.feed(body.decode("utf-8", errors="replace"))
        self.close()

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "title":
            self._title = True
        if tag == "h1":
            self.h1 += 1
        if a.get("id"):
            self.ids.add(a["id"])
        if tag == "link" and "canonical" in a.get("rel", "").lower().split():
            self.canonical.append(a.get("href", ""))
        if tag == "meta" and a.get("name", "").lower() == "description":
            self.description.append(a.get("content", ""))
        if tag == "meta" and a.get("name", "").lower() == "robots":
            self.robots = a.get("content", "").lower()

    def handle_endtag(self, tag):
        if tag == "title":
            self._title = False

    def handle_data(self, data):
        if self._title:
            self.title.append(data)

class LiveRequestError(RuntimeError):
    """HTTP, transport or redirect check failed; not proof of global outage."""


class ReleaseMismatch(RuntimeError):
    """A responding endpoint did not match the expected release."""


def same_origin(url):
    parts = urlsplit(url)
    return parts.scheme == "https" and parts.netloc == HOST


def fetch(path, expected=200, retries=3, fresh=False):
    url = BASE + path
    last = None
    for attempt in range(retries):
        try:
            headers = {"User-Agent": "Prikhoperye-Live-Smoke/1.0"}
            if fresh:
                headers.update({"Cache-Control": "no-cache", "Pragma": "no-cache"})
            request = Request(url, headers=headers)
            with urlopen(request, timeout=TIMEOUT) as response:
                status, body, final_url = response.status, response.read(), response.geturl()
                content_type = response.headers.get("Content-Type", "")
            if status != expected:
                last = RuntimeError(f"{path}: expected HTTP {expected}, got {status}")
            elif not same_origin(final_url):
                last = RuntimeError(f"{path}: unexpected redirect to {final_url}")
            else:
                return body, content_type
        except HTTPError as error:
            if error.code == expected and same_origin(error.geturl()):
                return error.read(), error.headers.get("Content-Type", "")
            last = error
        except (URLError, TimeoutError, OSError) as error:
            last = error
        if attempt + 1 < retries:
            sleep(min(5 * (attempt + 1), 20))
    raise LiveRequestError(f"Live request failed: {url}: {last}")

def sitemap_urls(body):
    root = ET.fromstring(body)
    urls = [node.text for node in root.findall(".//{*}loc")]
    if len(urls) < 100 or len(urls) != len(set(urls)):
        raise RuntimeError(f"Unexpected sitemap size or duplicates: {len(urls)}")
    if any(not url or not url.startswith(BASE + "/") for url in urls):
        raise RuntimeError("Sitemap contains an off-domain URL")
    return set(urls)


def fetch_matching(path, matcher, attempts=4):
    """Retry cache lag; a newer deployment may legitimately supersede this SHA."""
    last = None
    last_mismatch = None
    for attempt in range(attempts):
        try:
            body, content_type = fetch(path, retries=1, fresh=True)
            matcher(body)
            return body, content_type
        except LiveRequestError as error:
            last = error
        except (RuntimeError, ET.ParseError) as error:
            last_mismatch = last = error
        if attempt + 1 < attempts:
            sleep(3 * (attempt + 1))
    if last_mismatch is not None:
        raise ReleaseMismatch(f"Release not confirmed for {path}: {last_mismatch}. "
                              "CDN lag, a superseding deployment or differing content is possible; "
                              f"last attempt: {last}. This is not proof of outage.")
    raise LiveRequestError(f"Release check could not reach expected endpoint {path}: {last}. "
                           "This is not proof of global outage.")


def match_sitemap(body, expected):
    actual = sitemap_urls(body)
    if actual != expected:
        raise RuntimeError(f"Sitemap differs from checkout: "
                           f"{len(expected - actual)} missing, "
                           f"{len(actual - expected)} unexpected URLs")


def match_digest(body, expected):
    actual = sha256(body).hexdigest()
    if actual != expected:
        raise RuntimeError(f"SHA256 mismatch: expected {expected}, got {actual}")


def verify_release_files():
    # .nojekyll publishes these files unchanged. Verify representative public
    # content and code rather than assuming that HTTP 200 proves the release.
    files = {
        "/": "index.html",
        "/app.js": "app.js",
        "/home-agenda.js": "home-agenda.js",
        "/style.css": "style.css",
        "/travel-backup/": "travel-backup/index.html",
        "/travel-backup.js": "travel-backup.js",
        "/travel-backup-page.js": "travel-backup-page.js",
        "/travel-backup.css": "travel-backup.css",
        "/mesta/bsk-museum/": "mesta/bsk-museum/index.html",
        "/afisha/": "afisha/index.html",
        "/poisk/": "poisk/index.html",
        "/data/catalog.js": "data/catalog.js",
        "/data/catalog-compact.js": "data/catalog-compact.js",
        "/data/place-video-counts.js": "data/place-video-counts.js",
        "/data/events.json": "data/events.json",
        "/data/search-index.js": "data/search-index.js",
        "/search-portal-core.js": "search-portal-core.js",
        "/search-portal-page.js": "search-portal-page.js",
        # BGO routes and editorial release: verify the actual changed public files.
        "/marshruty/borisoglebsk-center/": "marshruty/borisoglebsk-center/index.html",
        "/marshruty/borisoglebsk-narodnaya-family/": "marshruty/borisoglebsk-narodnaya-family/index.html",
        "/data/place-sources.js": "data/place-sources.js",
        "/data/place-visits.json": "data/place-visits.json",
        "/data/places.csv": "data/places.csv",
        "/data/visit-readiness.js": "data/visit-readiness.js",
        "/mesta/bsk-k2/": "mesta/bsk-k2/index.html",
        "/mesta/bsk-library/": "mesta/bsk-library/index.html",
        "/mesta/bsk-pobeda/": "mesta/bsk-pobeda/index.html",
        "/mesta/bsk-zvezdny/": "mesta/bsk-zvezdny/index.html",
        "/mesta/chigorak-dk/": "mesta/chigorak-dk/index.html",
        "/mesta/makhrovka-dk/": "mesta/makhrovka-dk/index.html",
        "/mesta/tretyaki-dk/": "mesta/tretyaki-dk/index.html",
        "/podborki/bath/": "podborki/bath/index.html",
        "/podborki/food/": "podborki/food/index.html",
        "/podborki/guided/": "podborki/guided/index.html",
        "/podborki/parking/": "podborki/parking/index.html",
        "/podborki/pool/": "podborki/pool/index.html",
    }
    for path, filename in files.items():
        expected = sha256((ROOT / filename).read_bytes()).hexdigest()
        fetch_matching(path, lambda body: match_digest(body, expected))
    return len(files)


def check_html(path):
    body, content_type = fetch(path)
    if "text/html" not in content_type.lower():
        raise RuntimeError(f"{path}: expected HTML, got {content_type}")
    page = Page(body)
    if not "".join(page.title).strip() or page.h1 != 1 or page.canonical != [BASE + path] or not any(x.strip() for x in page.description):
        raise RuntimeError(f"{path}: missing/duplicate title, H1, description or canonical")
    return page

def main(receipt=False):
    if receipt:
        verify_release_receipt()
    body, content_type = fetch("/", retries=8)
    if "text/html" not in content_type.lower():
        raise RuntimeError(f"Homepage is not HTML: {content_type}")
    home = Page(body)
    if not "".join(home.title).strip() or home.h1 != 1 or home.canonical != [BASE + "/"]:
        raise RuntimeError("Homepage metadata or canonical mismatch")

    expected_urls = sitemap_urls((ROOT / "sitemap.xml").read_bytes())
    sitemap_body, _ = fetch_matching("/sitemap.xml",
                                     lambda body: match_sitemap(body, expected_urls))
    urls = sitemap_urls(sitemap_body)

    sample_paths = [
        "/pomoch/",
        "/afisha/",
        "/temy/nochleg/",
        "/goroda/borisoglebsk/",
        "/mesta/bsk-museum/",
        "/mesta/kalinino-solnechny/",
        "/mesta/hoper-reserve/",
        "/mesta/hoper-kayak-route/",
        "/mesta/tour-de-hoper/",
        "/mesta/povorino-ilmen-lake/",
        "/mesta/povorino-peskovsky-reserve/",
        "/mesta/bsk-istoki-museum/",
        "/mesta/bsk-nature-privoronye-museum/",
        "/marshruty/",
        "/marshruty/borisoglebsk-center/",
        "/marshruty/borisoglebsk-narodnaya-family/",
        "/podborki/parking/",
        "/lyudi/",
        "/lyudi/gorky/",
        "/istoriya/",
        "/stati/",
        "/stati/literary-borisoglebsk/",
        "/mesta/tambov-vyazovoe-park/",
        "/mesta/tambov-vyazovoe-predtechensky-well/",
        "/mesta/tambov-rzhaksa-skazka/",
        "/mesta/tambov-rzhaksa-bolshaya-nikolsky-church/",
        "/marshruty/vyazovoe-savala/",
    ]
    if any(BASE + path not in urls for path in sample_paths):
        raise RuntimeError("A representative page is missing from sitemap")
    pages = {path: check_html(path) for path in sample_paths}
    if "insights-h" not in pages["/mesta/kalinino-solnechny/"].ids:
        raise RuntimeError("Static place insights missing on representative accommodation page")
    if "region-1" not in pages["/marshruty/"].ids or "collection-results" not in pages["/podborki/parking/"].ids:
        raise RuntimeError("Static guide or collection is missing")
    if not {"afisha-calendar", "afisha-upcoming", "afisha-archive"}.issubset(pages["/afisha/"].ids):
        raise RuntimeError("Static event calendar or archive is missing")
    if "locality-events-h" not in pages["/goroda/borisoglebsk/"].ids:
        raise RuntimeError("City event section is missing")
    search = check_html("/poisk/")
    search_robots = {token.strip() for token in search.robots.split(",")}
    if not {"portal-search-form", "portal-results"}.issubset(search.ids) or not {"noindex", "follow"}.issubset(search_robots) or BASE + "/poisk/" in urls:
        raise RuntimeError("Search utility or its crawl settings are missing")

    comparison = check_html("/sravnenie/")
    if "comparison-places" not in comparison.ids or "noindex" not in comparison.robots or BASE + "/sravnenie/" in urls:
        raise RuntimeError("Comparison utility or its crawl settings are missing")

    assets = ("/style.css", "/guide.css", "/app.js", "/data/catalog.js", "/data/public-place-context.js",
              "/compare-lodging.js", "/events.js", "/search-portal-page.js",
              "/media/hero-1120.webp", "/robots.txt")
    for path in assets:
        asset, _ = fetch(path)
        if not asset:
            raise RuntimeError(f"Empty asset: {path}")
    robots, _ = fetch("/robots.txt")
    if b"Sitemap: " + (BASE + "/sitemap.xml").encode() not in robots or b"feature" not in robots:
        raise RuntimeError("robots.txt sitemap or feature Clean-param missing")

    missing = "/__live-smoke-this-path-must-not-exist-92841/"
    error_body, _ = fetch(missing, expected=404, retries=2)
    if "Здесь пока нет тропы".encode() not in error_body:
        raise RuntimeError("Custom 404 content was not served")

    fingerprint_count = verify_release_files()
    if receipt:
        verify_release_isolation()
        verify_release_receipt()
    print(f"Live site: homepage + {len(sample_paths)} representative pages + comparison + search + {len(assets)} assets; "
          f"{len(urls)} unique sitemap URLs; custom HTTP 404; canonical/SEO metadata passed. "
          f"Exact sitemap URL set and SHA256 of {fingerprint_count} representative files matched checkout.")

def verify_release_receipt():
    expected = sha256((ROOT / "release-revision.json").read_bytes()).hexdigest()
    fetch_matching("/release-revision.json", lambda body: match_digest(body, expected))


def verify_release_isolation():
    # Probe known paths so legacy root publication cannot pass the staged release check.
    paths = (
        "/editor-server/public/index.php",
        "/editor-preview/index.html",
        "/tools/editor/index.html",
        "/scripts/stage-public-pages.py",
        "/docs/public-release-runbook.md",
        "/.github/workflows/controlled-public-release.yml",
    )
    for path in paths:
        fetch(path, expected=404, retries=2, fresh=True)
    print(f"Controlled release isolation: {len(paths)} private or operational paths returned HTTP 404.")


if __name__ == "__main__":
    parser = ArgumentParser()
    parser.add_argument("--controlled-stage", type=Path,
                        help="Verify an approved staged artifact including its release receipt")
    args = parser.parse_args()
    try:
        if args.controlled_stage:
            ROOT = args.controlled_stage.resolve()
            HOST = (ROOT / "CNAME").read_text(encoding="utf-8").strip()
            BASE = "https://" + HOST
        main(receipt=args.controlled_stage is not None)
    except ReleaseMismatch as error:
        print(f"RELEASE NOT CONFIRMED: {error}", file=sys.stderr)
        sys.exit(2)
    except LiveRequestError as error:
        print(f"LIVE REQUEST FAILED: {error}", file=sys.stderr)
        sys.exit(1)
    except Exception as error:
        print(f"LIVE CHECK ERROR: {error}", file=sys.stderr)
        sys.exit(1)
