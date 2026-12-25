#!/usr/bin/env python3
"""FactBadge live E2E: SSR/HTTP checks + Playwright desktop (1440x900) & mobile (390x844) flows.

Env:
  E2E_BASE  default https://factbadge.helpaboutflux.workers.dev
  E2E_OUT   default /workspace/work/factbadge/qa-shots
"""
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from playwright.sync_api import sync_playwright

BASE = os.environ.get("E2E_BASE", "https://factbadge.helpaboutflux.workers.dev").rstrip("/")
OUT = os.environ.get("E2E_OUT", "/workspace/work/factbadge/qa-shots")
os.makedirs(OUT, exist_ok=True)

CHROME = "/workspace/.cache/chrome/chrome-linux64/chrome"
ENV = dict(os.environ)
ENV["LD_LIBRARY_PATH"] = "/workspace/.cache/libdeps/usr/lib/x86_64-linux-gnu:/workspace/.cache/chromedeps/usr/lib/x86_64-linux-gnu:/workspace/work/.libs/usr/lib/x86_64-linux-gnu"
ENV["FONTCONFIG_FILE"] = "/workspace/.fonts/fonts.conf"
ARGS = ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"]

results = []


def check(name, ok, detail=""):
    ok = bool(ok)
    results.append({"name": name, "ok": ok, "detail": str(detail)[:300]})
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:200]) if detail else ""), flush=True)
    return ok


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def http_get(path, headers=None, timeout=40, redirect=True):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "FactBadge-E2E/1.0", **(headers or {})})
    opener = urllib.request.build_opener() if redirect else urllib.request.build_opener(NoRedirect)
    try:
        with opener.open(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "replace"), {k.lower(): v for k, v in r.headers.items()}
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace"), {k.lower(): v for k, v in e.headers.items()}


def http_bytes(path, timeout=60):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "FactBadge-E2E/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read(), {k.lower(): v for k, v in r.headers.items()}
    except urllib.error.HTTPError as e:
        return e.code, b"", {k.lower(): v for k, v in e.headers.items()}


def meta(html, name):
    m = re.search(r'<meta\s+name="%s"\s+content="(.*?)"' % re.escape(name), html)
    return m.group(1) if m else ""


def og(html, prop):
    m = re.search(r'<meta\s+property="%s"\s+content="(.*?)"' % re.escape(prop), html)
    return m.group(1) if m else ""


def canonical(html):
    m = re.search(r'<link rel="canonical" href="(.*?)"', html)
    return m.group(1) if m else ""


EMOJI = re.compile(r"[\U0001F000-\U0001FAFF\u2600-\u27BF]")


# ---------------- SSR / HTTP checks ----------------
def ssr_checks():
    st, home, hdr = http_get("/")
    check("home 200", st == 200)
    check("home hero copy", "쇼핑몰·지도에서 광고 대신" in home and "AI 6곳 합의 순위" in home and "인용 출처 1줄" in home)
    check("home meta description + canonical + og:image", bool(meta(home, "description")) and canonical(home) == BASE + "/" and og(home, "og:image").endswith("/og/home.png"))
    check("home SSR content: simulator + check cards + extension CTA", "data-sim" in home and "FB_BADGE" not in home and "/check/airpods-pro-3" in home and "/downloads/factbadge-extension-v1.0.0.zip" in home and "AI 합의 1위 · 출처 보기" in home)
    check("home JSON-LD", 'application/ld+json' in home and "WebApplication" in home)
    check("no noindex on pages", "noindex" not in home.lower())

    st, ext, _ = http_get("/extension")
    check("extension 200 + title/meta", st == 200 and "<title>크롬 확장 프로그램" in ext and bool(meta(ext, "description")) and og(ext, "og:image").endswith("/og/extension.png"))
    check("extension page: zip link + install steps + permissions", "factbadge-extension-v1.0.0.zip" in ext and "chrome://extensions" in ext and "activeTab" in ext and "Manifest V3" in ext)
    check("extension page: FAQ + simulator", ext.count("<details") >= 5 and "data-sim" in ext)

    st, about, _ = http_get("/about")
    check("about 200 + API routes table", st == 200 and "/entities/search" in about and "/questions/{slug}/results" in about and "/categories/{key}/rankings" in about and "출처: GenRank.com" in about)

    st, item, _ = http_get("/check/airpods-pro-3")
    check("check page 200", st == 200)
    check("check page SSR verdict: rank + 6-model consensus + citation", "애플 에어팟 프로 3" in item and "GenRank 카테고리 순위" in item and "6곳" in item and "인용 출처 1줄" in item and "product.shopping.naver.com" in item)
    check("check page: source/week/methodology + GenRank raw links", "출처: GenRank.com" in item and "2026-52 주" in item and "방법론 v7.2" in item and "genrank.com/ko-kr/e/" in item and "genrank.com/ko-kr/q/" in item)
    check("check page: alternatives + checklist + share + zip link", "대체 1위 비교" in item and "구매 전 체크리스트" in item and "data-share" in item and "/downloads/factbadge-extension-v1.0.0.zip" in item)
    check("check page meta: unique title/desc/canonical/og", "애플 에어팟 프로 3" in re.search(r"<title>(.*?)</title>", item).group(1) and canonical(item) == BASE + "/check/airpods-pro-3" and og(item, "og:image").endswith("/og/check-airpods-pro-3.png") and "인용 출처" in meta(item, "description"))
    check("check page JSON-LD", 'application/ld+json' in item and "WebPage" in item)

    st, sm, sh = http_get("/sitemap.xml")
    locs = re.findall(r"<loc>(.*?)</loc>", sm)
    checks_urls = [u for u in locs if "/check/" in u]
    check("sitemap.xml 200 XML + >=15 check URLs", st == 200 and sh.get("content-type", "").startswith("application/xml") and len(checks_urls) >= 15, f"{len(checks_urls)} check urls / {len(locs)} total")
    st, rb, _ = http_get("/robots.txt")
    check("robots.txt allow + sitemap", st == 200 and "Allow: /" in rb and "Sitemap: " + BASE + "/sitemap.xml" in rb and "Disallow" not in rb)

    # every check page 200 + unique title + source line
    bad = []
    titles = set()
    for u in checks_urls:
        path = urllib.parse.urlparse(u).path
        s2, h2, _ = http_get(path)
        t = re.search(r"<title>(.*?)</title>", h2)
        t = t.group(1) if t else ""
        titles.add(t)
        if not (s2 == 200 and "출처: GenRank.com" in h2 and "AI 6곳 합의" in h2 and t):
            bad.append(path)
    check(f"all {len(checks_urls)} check pages 200 + source line + unique titles", not bad and len(titles) == len(checks_urls), bad[:4])

    st, health, _ = http_get("/api/health")
    h = json.loads(health) if st == 200 else {}
    check("api/health", st == 200 and h.get("ok") is True and h.get("api_key_configured") is True and h["counts"]["items"] >= 15 and h.get("extension", {}).get("bytes", 0) > 10000, h.get("edition"))
    zip_bytes_expected = h.get("extension", {}).get("bytes")

    # zip download
    st, zb, zh = http_bytes("/downloads/factbadge-extension-v1.0.0.zip")
    ok_zip = st == 200 and zb[:2] == b"PK"
    names = []
    if ok_zip:
        try:
            z = zipfile.ZipFile(io.BytesIO(zb)); names = z.namelist()
            man = json.loads(z.read("manifest.json"))
            ok_zip = man.get("manifest_version") == 3 and len(man.get("permissions", [])) >= 2 and set(man.get("permissions", [])) <= {"activeTab", "storage", "host_permissions"} | set(man.get("permissions", []))
            ok_zip = ok_zip and "content.js" in names and "popup.html" in names and "popup.js" in names and "content_scripts" in man
        except Exception as e:  # noqa: BLE001
            ok_zip = False; names = [str(e)]
    check("extension zip 200 + valid MV3 manifest + files", ok_zip and (zip_bytes_expected is None or len(zb) == zip_bytes_expected), f"{len(zb)} bytes · {len(names)} files")
    check("extension zip has no secret (grk_ / GENRANK key)", ok_zip and b"grk_" not in zb and b"GENRANK_API_KEY" not in zb)

    # API: live name, cache, ETag 304
    q = urllib.parse.quote("에어팟 프로 3")
    st, b1, h1 = http_get(f"/api/badge?q={q}")
    d1 = json.loads(b1) if st == 200 else {}
    check("api/badge live/name: matched + rank + 6-model consensus + citation", st == 200 and d1.get("matched") is True and d1.get("name") == "Apple AirPods Pro 3" and d1.get("category", {}).get("rank") == 1 and d1.get("consensus", {}).get("of") == 6 and d1.get("consensus", {}).get("mentioned", 0) >= 4 and d1.get("citation", {}).get("url", "").startswith("http") and d1.get("sourceLine") == "출처: GenRank.com" and d1.get("editionLabel", "").startswith("2026-52"), (d1.get("name"), d1.get("cached")))
    check("api/badge CORS + cache header + ETag", h1.get("access-control-allow-origin") == "*" and bool(h1.get("etag")) and "max-age" in h1.get("cache-control", ""))
    st2, b2, h2 = http_get(f"/api/badge?q={q}")
    d2 = json.loads(b2) if st2 == 200 else {}
    check("api/badge second call served from 5-min cache", st2 == 200 and d2.get("cached") is True and h2.get("x-factbadge-cache") == "hit", h2.get("x-factbadge-cache"))
    st3, _, h3 = http_get(f"/api/badge?q={q}", headers={"If-None-Match": h1.get("etag", "")})
    check("api/badge ETag conditional → 304", st3 == 304, st3)

    # sim=error fallback
    st, se, _ = http_get("/api/badge?q=" + urllib.parse.quote("쿠팡") + "&sim=error")
    de = json.loads(se) if st == 200 else {}
    check("api/badge ?sim=error → snapshot fallback flags", st == 200 and de.get("matched") is True and de.get("stale") is True and de.get("simulated") is True and de.get("fallbackReason") == "sim" and "스냅샷" in de.get("message", ""))
    st, sim_html, _ = http_get("/check/airpods-pro-3?sim=error")
    check("check page ?sim=error shows fallback banner", st == 200 and "data-fallback-banner" in sim_html and "스냅샷" in sim_html and "시뮬레이션 끄기" in sim_html)
    st, sim_home, _ = http_get("/?sim=error")
    check("home ?sim=error shows fallback banner", st == 200 and "data-fallback-banner" in sim_home)

    # unmatched / empty state
    nq = urllib.parse.quote("zzqqxx없는상품명98765")
    st, nb, _ = http_get(f"/api/badge?q={nq}")
    dn = json.loads(nb) if st == 200 else {}
    check("api/badge unknown name → matched:false empty payload", st == 200 and dn.get("matched") is False and "message" in dn and isinstance(dn.get("suggestions"), list))
    st, nhtml, _ = http_get(f"/check?q={nq}")
    check("check page unknown name → empty state UI", st == 200 and "찾지 못했어요" in nhtml and "다시 검색" in nhtml)

    # URL / keyword redirect
    for raw, target in [("에어팟 프로 3", "/check/airpods-pro-3"), ("https://search.shopping.naver.com/search/all?query=쿠팡", "/check/coupang"), ("쿠팡", "/check/coupang")]:
        st, _, rh = http_get("/check?q=" + urllib.parse.quote(raw), redirect=False)
        check(f"/check?q={raw[:28]} → 302 {target}", st == 302 and rh.get("location", "").endswith(target), f"{st} {rh.get('location')}")

    st, _, _ = http_get("/check/no-such-item")
    check("unknown check slug → 404", st == 404)

    # live query page (not in snapshot)
    st, live, _ = http_get("/check?q=" + urllib.parse.quote("소니 WF-1000XM6"))
    check("live /check?q= not-in-snapshot → SSR result", st == 200 and ("Sony WF-1000XM6" in live or "소니 WF-1000XM6" in live) and "인용 출처 1줄" in live and "출처: GenRank.com" in live and "data-result" in live)

    # OG images
    bad = []
    for n in ["home", "extension", "about", "check", "check-airpods-pro-3", "check-coupang"]:
        st, body, hdr = http_bytes(f"/og/{n}.png")
        if not (st == 200 and hdr.get("content-type", "").startswith("image/png") and body[:8] == b"\x89PNG\r\n\x1a\n" and len(body) > 15000):
            bad.append(f"{n}:{st}")
    check("OG PNG assets served (6 sampled of 33)", not bad, bad)

    # design / emoji / secret
    check("no emoji in SSR pages", all(not EMOJI.search(x) for x in [home, ext, about, item]))
    st, css, _ = http_get("/styles.css")
    low = css.lower()
    check("design tokens: white/warm gray/ink/deep green/amber + no gradient", "#047857" in low and "#111827" in low and "#f5f5f4" in low and "#b45309" in low and "linear-gradient" not in low and "radial-gradient" not in low and "conic-gradient" not in low and "pretendard" in low)
    key = os.environ.get("GENRANK_API_KEY") or ""
    leaked = any((key and key in x) or "grk_" in x for x in [home, ext, about, item, live, b1, b2, se])
    check("no API key / grk_ in served HTML or API JSON", not leaked)


# ---------------- Playwright flows ----------------
def launch_browser(p):
    last = None
    for attempt in range(4):
        try:
            return p.chromium.launch(executable_path=CHROME, headless=True, args=ARGS, env=ENV)
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(6)
    raise last


def run_browser():
    with sync_playwright() as p:
        browser = launch_browser(p)

        # ---------- desktop ----------
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, permissions=["clipboard-read", "clipboard-write"])
        pg = ctx.new_page(); pg.set_default_timeout(25000)
        errs = []
        pg.on("console", lambda m: errs.append("console: " + m.text) if m.type == "error" and not ("404" in m.text and "zzqqxx" in pg.url) else None)
        pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))

        pg.goto(BASE + "/", wait_until="domcontentloaded"); pg.wait_for_timeout(800)
        check("desktop home: no console errors", not errs, errs[:2])
        check("desktop home: no horizontal overflow", pg.evaluate("document.documentElement.scrollWidth - window.innerWidth") <= 0)

        # search → redirect → result
        pg.fill("#q", "에어팟 프로 3")
        pg.click("form[data-search-form] button[type=submit]")
        pg.wait_for_url("**/check/airpods-pro-3", timeout=20000); pg.wait_for_timeout(500)
        check("desktop: keyword search → /check/airpods-pro-3 result card", pg.locator("[data-result]").count() == 1 and "애플 에어팟 프로 3" in pg.content())

        # checklist persistence
        boxes = pg.locator("[data-checklist] input[type=checkbox]")
        check("desktop: checklist has 5 items", boxes.count() == 5, boxes.count())
        pg.locator("[data-checklist] label").nth(0).click()
        pg.locator("[data-checklist] label").nth(2).click()
        pg.wait_for_timeout(200)
        prog = pg.locator("[data-check-progress]").inner_text()
        pg.reload(wait_until="domcontentloaded"); pg.wait_for_timeout(500)
        prog2 = pg.locator("[data-check-progress]").inner_text()
        stored = pg.evaluate("JSON.parse(localStorage.getItem('factbadge.v1') || '{}').checks")
        check("desktop: checklist saved to localStorage + persists after reload", prog.strip() == "2 / 5" and prog2.strip() == "2 / 5" and isinstance(stored, dict) and any(len(v) == 5 and sum(1 for x in v if x) == 2 for v in stored.values()), f"{prog} → {prog2}")

        # share copy
        pg.click("[data-share]"); pg.wait_for_timeout(500)
        toast = pg.locator(".toast").inner_text() if pg.locator(".toast").count() else ""
        check("desktop: share link copy → toast", "복사했어요" in toast or "복사" in toast, toast)

        # simulator on home
        pg.goto(BASE + "/", wait_until="domcontentloaded"); pg.wait_for_timeout(700)
        pg.locator("#simulator-sec").scroll_into_view_if_needed(); pg.wait_for_timeout(300)
        pg.locator("#simulator [data-sim-tab='naver']").click()
        check("desktop sim: tab switch shows naver pane", pg.locator("#simulator [data-sim-pane='naver']").is_visible() and not pg.locator("#simulator [data-sim-pane='coupang']").is_visible())
        pg.locator("#simulator [data-sim-pane='naver'] .fb-badge").click(); pg.wait_for_timeout(250)
        pop = pg.locator("#simulator [data-sim-pane='naver'] .fb-pop")
        pop_txt = pop.inner_text() if pop.is_visible() else ""
        check("desktop sim: badge popover shows citation line + alternative + GenRank source", pop.is_visible() and "인용" in pop_txt and "대체" in pop_txt and "출처: GenRank.com" in pop_txt and "판독 카드" in pop_txt)
        pg.locator("#simulator [data-sim-tab='map']").click(); pg.wait_for_timeout(200)
        pg.locator("#simulator [data-sim-pane='map'] .fb-badge").click(); pg.wait_for_timeout(250)
        map_pop = pg.locator("#simulator [data-sim-pane='map'] .fb-pop")
        check("desktop sim: map place pane + popover", map_pop.is_visible() and "성수동 카페거리" in pg.locator("#simulator [data-sim-pane='map']").inner_text() and "인용" in map_pop.inner_text())
        pg.locator("#simulator [data-sim-tab='coupang']").click(); pg.wait_for_timeout(200)
        pg.locator("#simulator [data-sim-pane='coupang'] .fb-badge").click(); pg.wait_for_timeout(300)
        pg.locator("#simulator-sec").screenshot(path=os.path.join(OUT, "desktop-sim.png"))
        badge_txt = pg.locator("#simulator [data-sim-pane='coupang'] .fb-badge").inner_text()
        check("simulator badge text format 'AI 합의 N위 · 출처 보기'", "AI 합의 1위 · 출처 보기" in badge_txt, badge_txt)

        # extension page
        pg.goto(BASE + "/extension", wait_until="domcontentloaded"); pg.wait_for_timeout(700)
        check("desktop extension: no horizontal overflow", pg.evaluate("document.documentElement.scrollWidth - window.innerWidth") <= 0)
        pg.screenshot(path=os.path.join(OUT, "desktop-extension.png"))
        for sec in ["install", "where", "popup", "privacy", "faq", "files"]:
            check(f"extension section #{sec}", pg.locator("#" + sec).count() == 1)
        href = pg.locator("a.btn-ok[download]").first.get_attribute("href")
        check("extension page download button → zip", href == "/downloads/factbadge-extension-v1.0.0.zip", href)
        # zip download in browser context
        r = pg.request.get(BASE + "/downloads/factbadge-extension-v1.0.0.zip")
        check("extension zip downloadable from page context (200, zip)", r.status == 200 and len(r.body()) > 10000, f"{r.status} {len(r.body())}")

        # URL input via search box (client extracts query from URL)
        pg.goto(BASE + "/", wait_until="domcontentloaded"); pg.wait_for_timeout(500)
        pg.fill("#q", "https://search.shopping.naver.com/search/all?query=스타벅스")
        pg.click("form[data-search-form] button[type=submit]")
        pg.wait_for_url("**/check/starbucks", timeout=20000)
        check("desktop: pasted Naver shopping URL → /check/starbucks", "/check/starbucks" in pg.url)

        # sim=error banner in browser
        pg.goto(BASE + "/check/airpods-pro-3?sim=error", wait_until="domcontentloaded"); pg.wait_for_timeout(400)
        check("desktop: ?sim=error fallback banner visible", pg.locator("[data-fallback-banner]").is_visible() and "스냅샷" in pg.locator("[data-fallback-banner]").inner_text())
        pg.goto(BASE + "/check/zzqqxx없는상품명98765", wait_until="domcontentloaded"); pg.wait_for_timeout(300)
        check("desktop: unknown check slug shows friendly 404", "찾지 못했어요" in pg.content())

        # live result page not in snapshot
        pg.goto(BASE + "/check?q=" + urllib.parse.quote("소니 WF-1000XM6"), wait_until="domcontentloaded"); pg.wait_for_timeout(800)
        check("desktop: live /check?q= result card renders (SSR)", pg.locator("[data-result]").count() == 1 and "인용 출처 1줄" in pg.content())
        check("desktop: no console errors after all flows", not errs, errs[:3])
        ctx.close()

        # ---------- mobile ----------
        mctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1, is_mobile=True, has_touch=True)
        m = mctx.new_page(); m.set_default_timeout(25000)
        merrs = []
        m.on("console", lambda x: merrs.append("console: " + x.text) if x.type == "error" else None)
        m.on("pageerror", lambda e: merrs.append("pageerror: " + str(e)))

        m.goto(BASE + "/", wait_until="domcontentloaded"); m.wait_for_timeout(800)
        m.screenshot(path=os.path.join(OUT, "mobile-home.png"))
        check("mobile home: no horizontal overflow", m.evaluate("document.documentElement.scrollWidth - window.innerWidth") <= 0, m.evaluate("document.documentElement.scrollWidth - window.innerWidth"))
        check("mobile home: h1 + search + simulator present", "쇼핑몰·지도에서 광고 대신" in m.content() and m.locator("#q").is_visible() and m.locator("#simulator").count() == 1)

        # simulator popover fits mobile viewport
        m.locator("#simulator-sec").scroll_into_view_if_needed(); m.wait_for_timeout(300)
        m.locator("#simulator [data-sim-tab='map']").tap(); m.wait_for_timeout(250)
        m.locator("#simulator [data-sim-pane='map'] .fb-badge").tap(); m.wait_for_timeout(300)
        mpop = m.locator("#simulator [data-sim-pane='map'] .fb-pop")
        box = mpop.bounding_box() if mpop.is_visible() else None
        check("mobile sim: badge popover visible and inside viewport", bool(box) and box["x"] >= 0 and box["x"] + box["width"] <= 390 and box["y"] >= 0, box)
        check("mobile sim: no overflow while popover open", m.evaluate("document.documentElement.scrollWidth - window.innerWidth") <= 0)

        # result page on mobile
        m.goto(BASE + "/check/airpods-pro-3", wait_until="domcontentloaded"); m.wait_for_timeout(700)
        m.screenshot(path=os.path.join(OUT, "mobile-result.png"))
        check("mobile result: no horizontal overflow", m.evaluate("document.documentElement.scrollWidth - window.innerWidth") <= 0, m.evaluate("document.documentElement.scrollWidth - window.innerWidth"))
        check("mobile result: verdict + citation + actions visible in DOM", m.locator("[data-result]").count() == 1 and "인용 출처 1줄" in m.content() and "대체 1위 비교" in m.content() and m.locator("[data-share]").is_visible())
        m.locator("[data-checklist] label").nth(1).tap(); m.wait_for_timeout(200)
        prog = m.locator("[data-check-progress]").inner_text().strip()
        m.reload(wait_until="domcontentloaded"); m.wait_for_timeout(500)
        prog2 = m.locator("[data-check-progress]").inner_text().strip()
        check("mobile: checklist tap saved + persists after reload", prog == prog2 and prog != "0 / 5", f"{prog} → {prog2}")

        for path in ["/extension", "/about", "/check/seongsu-cafe-street", "/check?q=" + urllib.parse.quote("zzqqxx없는상품명98765")]:
            m.goto(BASE + path, wait_until="domcontentloaded"); m.wait_for_timeout(600)
            ov = m.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            check(f"mobile {path[:34]}: no horizontal overflow", ov <= 0, ov)
        m.goto(BASE + "/extension", wait_until="domcontentloaded"); m.wait_for_timeout(500)
        m.screenshot(path=os.path.join(OUT, "mobile-extension.png"))
        check("mobile extension: download button visible", m.locator("a.btn-ok[download]").first.is_visible())
        check("mobile: no console errors after all flows", not merrs, merrs[:3])
        mctx.close()
        browser.close()


def main():
    ssr_checks()
    try:
        run_browser()
    except Exception as e:  # noqa: BLE001
        check("Playwright flows completed", False, f"{type(e).__name__}: {e}")
    passed = sum(1 for r in results if r["ok"])
    total = len(results)
    json.dump({"base": BASE, "passed": passed, "total": total, "results": results}, open(os.path.join(OUT, "e2e-results.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"\nE2E {passed}/{total} passed · results → {os.path.join(OUT, 'e2e-results.json')}")
    sys.exit(0 if passed == total else 1)


if __name__ == "__main__":
    main()
