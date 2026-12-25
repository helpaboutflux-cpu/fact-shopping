#!/usr/bin/env python3
"""팩트쇼핑 (FACT shopping) v2 live E2E: SSR/HTTP checks + Playwright desktop (1440x900) & mobile (390x844).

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

SMART_URL = "https://smartstore.naver.com/singlegadget/products/12990038046?NaPm=ct%3Dlxyz%7Cci%3Dabc123%7Ctr%3Dsb%26sig%3Dxyz&nl-au=9876&utm_source=kakao&utm_medium=share"

results = []


def check(name, ok, detail=""):
    ok = bool(ok)
    results.append({"name": name, "ok": ok, "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:220]) if detail else ""), flush=True)
    return ok


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def http_get(path, headers=None, timeout=40, redirect=True):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "FactShop-E2E/2.0", **(headers or {})})
    opener = urllib.request.build_opener() if redirect else urllib.request.build_opener(NoRedirect)
    try:
        with opener.open(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "replace"), {k.lower(): v for k, v in r.headers.items()}
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace"), {k.lower(): v for k, v in e.headers.items()}


def http_bytes(path, timeout=60):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "FactShop-E2E/2.0"})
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


def title_of(html):
    m = re.search(r"<title>(.*?)</title>", html)
    return m.group(1) if m else ""


EMOJI = re.compile(r"[\U0001F000-\U0001FAFF\u2600-\u27BF]")


def slot_counts(html):
    return {
        "price_live": len(re.findall(r'data-price="live"', html)),
        "price_compare": len(re.findall(r'data-price="compare"', html)),
        "slot_price": len(re.findall(r'data-slot="price"', html)),
        "slot_map": len(re.findall(r'data-slot="map"', html)),
        "slot_site": len(re.findall(r'data-slot="site"', html)),
        "slot_any": len(re.findall(r'data-slot="', html)),
    }


# ---------------- SSR / HTTP checks ----------------
def ssr_checks():
    # ---- home ----
    st, home, hdr = http_get("/")
    check("home 200", st == 200)
    check("home brand/nav 4 tabs: 팩트쇼핑 · 제품 검증 · 둘러보기 · 순위",
          "팩트쇼핑" in home and "FACT shopping" in home
          and all(f'<a href="{h}"' in home for h in ["/", "/verify", "/explore", "/ranking"])
          and all(t in home for t in ["제품 검증", "둘러보기", "순위"]))
    check("home hero: 오늘은 무엇을 찾아볼까요? + 통합 검색바", "오늘은 무엇을 찾아볼까요?" in home
          and 'placeholder="제품명 또는 스토어 링크 입력"' in home and 'action="/check"' in home)
    check("home 3 widgets: 오늘의 대결 · 순위(1·2·3위) · 둘러보기",
          'data-widget="duel"' in home and "오늘의 대결" in home and 'data-widget="ranking"' in home
          and "이주의 인기 제품 1·2·3위" in home and 'data-widget="explore"' in home and "대표 인기 제품" in home)
    check("home today duel = 실측 1·2위 (갤럭시 S26 울트라 vs 아이폰 18 프로 맥스)",
          'data-duel="galaxy-s26-ultra-iphone-18-pro-max"' in home and "VS" in home)
    check("home meta/canonical/og:image + JSON-LD", bool(meta(home, "description")) and canonical(home) == BASE + "/"
          and og(home, "og:image").endswith("/og/home.png") and 'application/ld+json' in home and "WebApplication" in home)
    check("home brand icon: line SVG (no emoji, no <img> logo)", 'class="ic brand-ic"' in home and not EMOJI.search(home))

    # ---- verify ----
    st, ver, _ = http_get("/verify")
    check("verify 200: 정말로 괜찮은 제품일까요? + 스토어 링크/제품명 입력", st == 200 and "<h1>정말로 괜찮은 제품일까요?</h1>" in ver
          and 'placeholder="스토어 링크 또는 제품명 입력"' in ver)
    check("verify sections: 오늘의 비교 + 실시간 인기", st == 200 and "오늘의 비교" in ver and "실시간 인기" in ver
          and 'data-duel="galaxy-s26-ultra-iphone-18-pro-max"' in ver and ver.count('class="rank-row"') >= 5)
    vs = slot_counts(ver)
    check("verify price slots (duel 2 + top5 5 = 7 compare)", vs["price_compare"] >= 7 and vs["price_compare"] == vs["slot_price"], vs)

    # ---- explore ----
    st, exp, _ = http_get("/explore")
    check("explore 200: hero 1위 highlight + 광고 없는 제품 찾기", st == 200 and "이주의 1위 제품" in exp
          and "광고 없는" in exp and "제품 찾기" in exp and 'data-explore-hero' in exp)
    check("explore category filter tabs + 인기 제품 grid (15 products)", st == 200 and exp.count('class="tab') >= 6
          and "인기 제품" in exp and exp.count("item-card") >= 15)
    es = slot_counts(exp)
    check("explore: every product card has a price slot (hero + 15 cards = 16 compare)",
          es["price_compare"] >= 16 and es["price_compare"] == es["slot_price"], es)
    check("explore: no fake price numbers (amount=null, no data-price=live while unconfigured)", 'data-price="live"' not in exp)

    st, exp_dev, _ = http_get("/explore?cat=device")
    check("explore?cat=device filters to 전자기기 (7)", st == 200 and exp_dev.count("item-card") == 7
          and 'data-item="galaxy-s26-ultra"' in exp_dev and 'data-item="torriden-serum"' not in exp_dev)
    st, exp_beauty, _ = http_get("/explore?cat=beauty")
    check("explore?cat=beauty filters to 뷰티·패션 (7)", st == 200 and exp_beauty.count("item-card") == 7
          and 'data-item="torriden-serum"' in exp_beauty and 'data-item="galaxy-s26-ultra"' not in exp_beauty)

    # ---- ranking ----
    st, rank, _ = http_get("/ranking")
    check("ranking 200: 이주의 인기 제품 순위 + category tabs", st == 200 and "이주의 인기 제품 순위" in rank and rank.count('class="tab') >= 5)
    ranks = re.findall(r'data-podium-rank="(\d)"', rank)
    check("ranking podium DOM order = 2위 · 1위 · 3위", ranks[:3] == ["2", "1", "3"], ranks[:3])
    check("ranking podium names: 2위 토리든 · 1위 농심 신라면 · 3위 갤럭시 S26 울트라",
          "토리든 다이브인 세럼" in rank and "농심 신라면" in rank and "삼성 갤럭시 S26 울트라" in rank)
    rs = slot_counts(rank)
    check("ranking: podium(3) + rest(12) price slots = 15 compare", rs["price_compare"] >= 15 and rs["price_compare"] == rs["slot_price"], rs)
    st, rk_dev, _ = http_get("/ranking?cat=device")
    dev_first = re.search(r'data-podium-rank="1"\s+data-item="([^"]+)"', rk_dev)
    check("ranking?cat=device → 이주의 전자기기 순위, 1위 galaxy-s26-ultra", st == 200 and "이주의 전자기기 순위" in rk_dev
          and dev_first and dev_first.group(1) == "galaxy-s26-ultra", dev_first.group(1) if dev_first else "")
    for cid, label in [("beauty", "뷰티·패션"), ("shop", "쇼핑 플랫폼"), ("place", "장소·지도")]:
        s2, h2, _ = http_get(f"/ranking?cat={cid}")
        check(f"ranking?cat={cid} 200 + 3-item podium", s2 == 200 and f"이주의 {label} 순위" in h2 and h2.count("podium-card") == 3)
    st, rk_place, _ = http_get("/ranking?cat=place")
    check("ranking place items use map slots (not fake prices)", 'data-slot="map"' in rk_place and 'data-price=' not in rk_place)

    # ---- check result: conclusion + 3 todos + price slot + verdict ----
    st, item, _ = http_get("/check/airpods-pro-3")
    check("check/airpods-pro-3 200 + title/meta/canonical/og", st == 200 and "애플 에어팟 프로 3" in title_of(item)
          and canonical(item) == BASE + "/check/airpods-pro-3" and og(item, "og:image").endswith("/og/check-airpods-pro-3.png")
          and bool(meta(item, "description")))
    check("result top: conclusion card 먼저 → verdict card", 0 < item.find("data-conclusion") < item.find("data-result")
          and 'data-tone="good"' in item and "3초 결론" in item and "추천 신뢰 높음" in item and "믿고 볼 후보" in item)
    check("result: 바로 할 일 3버튼 (대체 1위와 비교 / 최저가 · 실구매 후기 확인 / 구매 전 체크 저장)",
          all(x in item for x in ['data-todo="compare"', 'data-todo="price"', 'data-todo="check"',
                                   "대체 1위와 비교", "최저가 · 실구매 후기 확인", "구매 전 체크 저장"]))
    check("result: price slot = 가격 비교 (compare links to Naver Shopping + Danawa, exact product name)",
          'data-price="compare"' in item and 'search.shopping.naver.com/search/all?query=%EC%95%A0%ED%94%8C%20%EC%97%90%EC%96%B4%ED%8C%9F%20%ED%94%84%EB%A1%9C%203' in item
          and "search.danawa.com/dsearch.php?query=" in item and 'data-price="live"' not in item)
    check("result: AI 6곳 합의 순위 + category rank + citations + 출처",
          "AI 6곳 합의 순위" in item and "GenRank 카테고리 순위" in item and "인용 출처 1줄" in item
          and "인용 출처 더 보기" in item and "출처: GenRank.com" in item and "2026-52 주" in item and "방법론 v7.2" in item
          and "genrank.com/ko-kr/e/" in item and "genrank.com/ko-kr/q/" in item)
    check("result: 대체 1위 비교 + 구매 전 체크리스트 + price slots on alt rows",
          'id="alts"' in item and 'id="checklist"' in item and "대체 1위 비교" in item and "구매 전 체크리스트" in item
          and item.count("alt-row") >= 1 and item.find('data-slot="price"', item.find('id="alts"')) > 0)
    rs2 = slot_counts(item)
    check("result: price slots (conclusion + 4 alts + 4 related ≥ 9 compare)", rs2["price_compare"] >= 9 and rs2["price_compare"] == rs2["slot_price"], rs2)
    check("result: share + GenRank 원문 + extension zip + related", "data-share" in item and "/downloads/factbadge-extension-v1.0.0.zip" in item and "함께 비교하면 좋은 항목" in item)

    # other conclusion tones from real snapshot data
    st, forest, _ = http_get("/check/seoul-forest")
    check("conclusion tone=compare on /check/seoul-forest (대체 1위와 비교 추천)",
          st == 200 and 'data-tone="compare"' in forest and "대체 1위와 비교 추천" in forest and 'data-slot="map"' in forest)
    st, laneige, _ = http_get("/check/laneige-neo-cushion")
    check("conclusion tone=caution on /check/laneige-neo-cushion (AI 언급 적음 — 광고·후기 주의)",
          st == 200 and 'data-tone="caution"' in laneige and "AI 언급 적음" in laneige and "광고·후기 주의" in laneige)
    st, airwrap, _ = http_get("/check/dyson-airwrap")
    check("conclusion tone=neutral on /check/dyson-airwrap", st == 200 and 'data-tone="neutral"' in airwrap and "직접 비교 추천" in airwrap)

    # place result: map slot + adapted todo label
    check("place result uses 지도·후기 확인 + 지도에서 보기 (no fake price)",
          "지도 · 후기 확인" in forest and "지도에서 보기" in forest and 'data-price=' not in forest)

    # sim=error fallback
    st, sim_html, _ = http_get("/check/airpods-pro-3?sim=error")
    check("check ?sim=error keeps fallback banner", st == 200 and "data-fallback-banner" in sim_html and "스냅샷" in sim_html and "시뮬레이션 끄기" in sim_html)
    st, sim_home, _ = http_get("/?sim=error")
    check("home ?sim=error shows fallback banner", st == 200 and "data-fallback-banner" in sim_home)

    # extension / about / sitemap / robots
    st, ext, _ = http_get("/extension")
    check("extension 200 + zip link + install steps + permissions", st == 200 and "factbadge-extension-v1.0.0.zip" in ext
          and "chrome://extensions" in ext and "activeTab" in ext and "Manifest V3" in ext and ext.count("<details") >= 5 and "data-sim" in ext)
    st, about, _ = http_get("/about")
    check("about 200: API routes + Naver price integration + URL handling", st == 200 and "/entities/search" in about
          and "NAVER_CLIENT_ID" in about and "NAVER_CLIENT_SECRET" in about and "/api/price" in about
          and "스마트스토어" in about and "판매자 슬러그" in about and "출처: GenRank.com" in about)

    st, sm, sh = http_get("/sitemap.xml")
    locs = re.findall(r"<loc>(.*?)</loc>", sm)
    checks_urls = [u for u in locs if "/check/" in u]
    check("sitemap.xml 200 + 4 tabs + 29 check URLs", st == 200 and sh.get("content-type", "").startswith("application/xml")
          and all(any(u.endswith(p) for u in locs) for p in ["/", "/verify", "/explore", "/ranking", "/extension", "/about"]) and len(checks_urls) >= 29,
          f"{len(checks_urls)} check urls / {len(locs)} total")
    st, rb, _ = http_get("/robots.txt")
    check("robots.txt allow + sitemap", st == 200 and "Allow: /" in rb and "Sitemap: " + BASE + "/sitemap.xml" in rb and "Disallow" not in rb)

    bad, titles = [], set()
    for u in checks_urls:
        path = urllib.parse.urlparse(u).path
        s2, h2, _ = http_get(path)
        t = title_of(h2)
        titles.add(t)
        if not (s2 == 200 and "출처: GenRank.com" in h2 and "data-conclusion" in h2 and t):
            bad.append(path)
    check(f"all {len(checks_urls)} check pages 200 + conclusion + source line + unique titles", not bad and len(titles) == len(checks_urls), bad[:4])

    # ---- api/health ----
    st, health, _ = http_get("/api/health")
    h = json.loads(health) if st == 200 else {}
    check("api/health: factshop v2 + api key configured + price unconfigured honest + extension bytes",
          st == 200 and h.get("ok") is True and h.get("service") == "factshop" and h.get("brand") == "팩트쇼핑"
          and h.get("version") == "2.0.0" and h.get("api_key_configured") is True
          and h.get("price", {}).get("configured") is False and h.get("price", {}).get("provider") == "naver-shopping-search"
          and h.get("extension", {}).get("bytes", 0) > 10000, h.get("edition"))
    zip_bytes_expected = h.get("extension", {}).get("bytes")

    # ---- api/price: honest fallback when keys absent ----
    q = urllib.parse.quote("삼성 갤럭시 S26 울트라")
    st, pr_body, pr_hdr = http_get(f"/api/price?q={q}")
    pr = json.loads(pr_body) if st == 200 else {}
    check("api/price?q=… → 200 configured:false, matched:false, amount:null (no invented numbers)",
          st == 200 and pr.get("ok") is True and pr.get("configured") is False and pr.get("matched") is False
          and pr.get("amount") is None and pr.get("amountText") is None and pr.get("offers") == [], pr.get("configured"))
    check("api/price compare links: Naver Shopping + Danawa exact product name + CORS + cache header",
          pr.get("links", {}).get("naver", "").startswith("https://search.shopping.naver.com/search/all?query=" + q)
          and pr.get("links", {}).get("danawa", "").startswith("https://search.danawa.com/dsearch.php?query=" + q)
          and pr_hdr.get("access-control-allow-origin") == "*" and "max-age" in pr_hdr.get("cache-control", ""))
    st, pr_html, _ = http_get(f"/api/price?q={urllib.parse.quote(SMART_URL)}")
    check("api/price with a raw store URL is not treated as a product name", st == 200 and json.loads(pr_html).get("matched") is False)

    # ---- api/badge live + cache + etag + sim ----
    qb = urllib.parse.quote("에어팟 프로 3")
    st, b1, h1 = http_get(f"/api/badge?q={qb}")
    d1 = json.loads(b1) if st == 200 else {}
    check("api/badge live: matched + rank + 6-model consensus + citation + conclusion",
          st == 200 and d1.get("matched") is True and d1.get("name") == "Apple AirPods Pro 3"
          and d1.get("category", {}).get("rank") == 1 and d1.get("consensus", {}).get("of") == 6
          and d1.get("consensus", {}).get("mentioned", 0) >= 4 and d1.get("citation", {}).get("url", "").startswith("http")
          and d1.get("sourceLine") == "출처: GenRank.com" and d1.get("conclusion", {}).get("tone") == "good"
          and d1.get("conclusion", {}).get("label") == "추천 신뢰 높음", (d1.get("name"), d1.get("cached")))
    check("api/badge CORS + ETag + cache header", h1.get("access-control-allow-origin") == "*" and bool(h1.get("etag")) and "max-age" in h1.get("cache-control", ""))
    st2, b2, h2 = http_get(f"/api/badge?q={qb}")
    d2 = json.loads(b2) if st2 == 200 else {}
    check("api/badge 5-min cache hit", st2 == 200 and d2.get("cached") is True and h2.get("x-factbadge-cache") == "hit", h2.get("x-factbadge-cache"))
    st3, _, _ = http_get(f"/api/badge?q={qb}", headers={"If-None-Match": h1.get("etag", "")})
    check("api/badge ETag conditional → 304", st3 == 304, st3)
    st, se, _ = http_get("/api/badge?q=" + urllib.parse.quote("쿠팡") + "&sim=error")
    de = json.loads(se) if st == 200 else {}
    check("api/badge ?sim=error → snapshot fallback flags", st == 200 and de.get("matched") is True and de.get("stale") is True
          and de.get("simulated") is True and de.get("fallbackReason") == "sim" and "스냅샷" in de.get("message", ""))

    # ---- URL bug regression: smartstore seller slug must NEVER become a product name ----
    smart_q = urllib.parse.quote(SMART_URL)
    st, rj, _ = http_get(f"/api/resolve-url?url={smart_q}")
    r = json.loads(rj) if st == 200 else {}
    rv, mt = r.get("resolved", {}), r.get("meta") or {}
    check("resolve-url: tracking stripped (NaPm/nl-au/utm), seller slug not a query, fetch allowed",
          st == 200 and rv.get("fromUrl") is True and rv.get("host") == "smartstore.naver.com" and rv.get("needsFetch") is True
          and rv.get("allowed") is True and not rv.get("query") and "NaPm" not in (rv.get("cleanUrl") or "")
          and "nl-au" not in (rv.get("cleanUrl") or "") and "utm_" not in (rv.get("cleanUrl") or "")
          and "singlegadget" not in (rv.get("query") or ""), rv)
    print("  INFO resolve-url meta:", {k: mt.get(k) for k in ("ok", "reason", "status", "title")}, flush=True)

    st, raw_page, rh = http_get(f"/check?q={smart_q}", redirect=False)
    if mt.get("ok") and mt.get("title") and "갤럭시" in (mt.get("title") or ""):
        # og:title was readable → must go to the Galaxy product (or live Galaxy result), never torriden
        if st == 302:
            loc = rh.get("location", "")
            check("smartstore URL (og:title OK) → Galaxy product redirect, never torriden", "/check/galaxy-s26-ultra" in loc and "torriden" not in loc, loc)
        else:
            check("smartstore URL (og:title OK) → Galaxy result, never torriden", st == 200 and "갤럭시" in raw_page and "data-result" in raw_page
                  and "토리든 다이브인 세럼" not in raw_page and "/check/torriden-serum" not in raw_page and rh.get("location") is None)
    else:
        # blocked/login/timeout → honest direct-input page, no redirect, no wrong product
        check("smartstore URL (fetch blocked) → 200 honest page, NO redirect",
              st == 200 and not rh.get("location"), f"status {st} reason {mt.get('reason')}")
        check("smartstore URL fallback: 링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요",
              "링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요" in raw_page and "data-url-unreadable" in raw_page)
        check("smartstore URL fallback: never lands on torriden serum (no data-result, no 토리든, no /check/torriden-serum)",
              "data-result" not in raw_page and "토리든" not in raw_page and "/check/torriden-serum" not in raw_page
              and "singlegadget" not in re.sub(r'url-fail-url">[^<]*', "", raw_page).replace("data-host", ""))
        m = re.search(r'data-reason="([^"]+)"', raw_page)
        check("smartstore URL fallback shows an honest reason (timeout/blocked/login/rate-limited/http)",
              bool(m) and m.group(1) in ("timeout", "blocked", "login", "rate-limited", "http", "no-title", "network", "content-type"), m.group(1) if m else None)

    # api/badge with the same URL
    st, bb, _ = http_get(f"/api/badge?url={smart_q}")
    db = json.loads(bb) if st == 200 else {}
    if mt.get("ok") and "갤럭시" in (mt.get("title") or ""):
        check("api/badge?url=smartstore → Galaxy, never torriden", st == 200 and "토리든" not in str(db.get("name")) and "갤럭시" in (db.get("name") or ""))
    else:
        check("api/badge?url=smartstore → matched:false + honest urlUnreadable message (never torriden)",
              st == 200 and db.get("matched") is False and db.get("urlUnreadable") is True
              and "링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요" in (db.get("message") or "")
              and "토리든" not in (db.get("name") or ""))

    # other URL + strict matching regressions
    for raw, target in [
        ("https://search.shopping.naver.com/search/all?query=스타벅스", "/check/starbucks"),
        ("https://map.naver.com/p/search/성수동 카페거리", "/check/seongsu-cafe-street"),
        ("에어팟 프로 3", "/check/airpods-pro-3"),
        ("쿠팡 로켓배송", "/check/coupang"),
    ]:
        st, _, rh = http_get("/check?q=" + urllib.parse.quote(raw), redirect=False)
        check(f"/check?q={raw[:36]} → 302 {target}", st == 302 and rh.get("location", "").endswith(target), f"{st} {rh.get('location')}")

    for raw, forbidden in [
        ("갤럭시워치 9", "galaxy-s26-ultra"),
        ("애플워치 11", "galaxy-s26-ultra"),
        ("에어팟 프로 3 케이스", "airpods-pro-3"),
        ("갤럭시 S26 울트라 케이스", "galaxy-s26-ultra"),
        ("singlegadget", "torriden-serum"),
        ("12990038046", "torriden-serum"),
    ]:
        st, _, rh = http_get("/check?q=" + urllib.parse.quote(raw), redirect=False)
        loc = rh.get("location", "")
        check(f"/check?q={raw} never auto-redirects to {forbidden}", not (st == 302 and forbidden in loc), f"{st} {loc}")

    st, unmatched, _ = http_get("/check?q=" + urllib.parse.quote("zzqqxx없는상품명98765"))
    check("unknown product → empty state UI (찾지 못했어요 + 다시 검색)", st == 200 and "찾지 못했어요" in unmatched and "직접 다시 검색" in unmatched)
    st, _, _ = http_get("/check/no-such-item")
    check("unknown check slug → 404", st == 404)
    st, _, _ = http_get("/no-such-page")
    check("unknown page → 404", st == 404)

    # extension zip
    st, zb, zh = http_bytes("/downloads/factbadge-extension-v1.0.0.zip")
    ok_zip = st == 200 and zb[:2] == b"PK"
    names = []
    if ok_zip:
        try:
            z = zipfile.ZipFile(io.BytesIO(zb)); names = z.namelist()
            man = json.loads(z.read("manifest.json"))
            ok_zip = man.get("manifest_version") == 3 and "content.js" in names and "popup.html" in names and "popup.js" in names
        except Exception as e:  # noqa: BLE001
            ok_zip = False; names = [str(e)]
    check("existing extension zip 200 + valid MV3 + no secrets", ok_zip and (zip_bytes_expected is None or len(zb) == zip_bytes_expected)
          and b"grk_" not in zb and b"GENRANK_API_KEY" not in zb and b"NAVER_CLIENT_SECRET" not in zb, f"{len(zb)} bytes · {len(names)} files")

    # OG images
    bad = []
    for n in ["home", "extension", "about", "check", "check-airpods-pro-3", "check-coupang"]:
        st, body, hdr = http_bytes(f"/og/{n}.png")
        if not (st == 200 and hdr.get("content-type", "").startswith("image/png") and body[:8] == b"\x89PNG\r\n\x1a\n" and len(body) > 15000):
            bad.append(f"{n}:{st}")
    check("OG PNG assets served", not bad, bad)

    # design tokens / no emoji / no secret leak
    check("no emoji in SSR pages", all(not EMOJI.search(x) for x in [home, ver, exp, rank, item]))
    st, css, _ = http_get("/styles.css")
    low = css.lower()
    check("design tokens: white / warm gray / ink / deep green / amber / blue + no gradient + Pretendard",
          "#047857" in low and "#111827" in low and "#f5f5f4" in low and "#b45309" in low and "#1d4ed8" in low
          and "linear-gradient" not in low and "radial-gradient" not in low and "conic-gradient" not in low and "pretendard" in low)
    key = os.environ.get("GENRANK_API_KEY") or ""
    leaked = any((key and key in x) or "grk_" in x for x in [home, ver, exp, rank, item, b1, b2, se])
    check("no API key / grk_ in served HTML or API JSON", not leaked)


# ---------------- Playwright flows ----------------
def launch_browser(p):
    last = None
    for _ in range(4):
        try:
            return p.chromium.launch(executable_path=CHROME, headless=True, args=ARGS, env=ENV)
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(6)
    raise last


def run_browser():
    with sync_playwright() as p:
        browser = launch_browser(p)

        # ================= desktop 1440x900 =================
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, permissions=["clipboard-read", "clipboard-write"])
        pg = ctx.new_page(); pg.set_default_timeout(30000)
        errs = []
        pg.on("console", lambda m: errs.append("console: " + m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))

        def no_overflow(label):
            ov = pg.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            check(f"desktop {label}: no horizontal overflow", ov <= 0, ov)

        # home
        pg.goto(BASE + "/", wait_until="domcontentloaded"); pg.wait_for_timeout(900)
        pg.screenshot(path=os.path.join(OUT, "v2-desktop-home.png"))
        no_overflow("home")
        check("desktop home: 3 widgets in one row (duel / rank / explore)",
              pg.locator(".widgets .widget").count() == 3
              and pg.locator('[data-widget="duel"]').is_visible() and pg.locator('[data-widget="ranking"]').is_visible()
              and pg.locator('[data-widget="explore"]').is_visible())
        boxes = [pg.locator('[data-widget="duel"]').bounding_box(), pg.locator('[data-widget="ranking"]').bounding_box(), pg.locator('[data-widget="explore"]').bounding_box()]
        check("desktop home: widgets are side by side (same row)", all(boxes) and abs(boxes[0]["y"] - boxes[1]["y"]) < 40 and abs(boxes[1]["y"] - boxes[2]["y"]) < 40)
        check("desktop home: duel shows Galaxy vs iPhone + VS", "갤럭시 S26 울트라" in pg.locator('[data-widget="duel"]').inner_text()
              and "아이폰 18 프로 맥스" in pg.locator('[data-widget="duel"]').inner_text() and "VS" in pg.locator('[data-widget="duel"]').inner_text())
        check("desktop home: rank widget 1·2·3 + price slots", pg.locator('[data-widget="ranking"] .wrank-row').count() == 3
              and pg.locator('[data-widget="ranking"] [data-price="compare"]').count() == 3)

        # search flow: home → /check/airpods-pro-3
        pg.fill("#q", "애플 에어팟 프로 3")
        pg.click("form[data-search-form] button[type=submit]")
        pg.wait_for_url("**/check/airpods-pro-3", timeout=25000); pg.wait_for_timeout(500)
        check("desktop: keyword search → /check/airpods-pro-3", pg.locator("[data-result]").count() == 1 and "애플 에어팟 프로 3" in pg.content())
        pg.screenshot(path=os.path.join(OUT, "v2-desktop-check.png"))
        concl = pg.locator("[data-conclusion]")
        check("desktop result: conclusion card visible with 3 todo buttons", concl.is_visible()
              and concl.locator('[data-todo="compare"]').is_visible() and concl.locator('[data-todo="price"]').is_visible() and concl.locator('[data-todo="check"]').is_visible())
        check("desktop result: conclusion badge = 추천 신뢰 높음 / 믿고 볼 후보", "추천 신뢰 높음" in concl.inner_text() and "믿고 볼 후보" in concl.inner_text())
        price_href = concl.locator('[data-slot="price"] .ps-link').first.get_attribute("href")
        check("desktop result: price slot compare → Naver Shopping search (new tab)", price_href.startswith("https://search.shopping.naver.com/search/all?query="), price_href[:70])
        check("desktop result: Danawa compare link present", concl.locator('[data-slot="price"] .ps-alt a').count() == 2
              and "search.danawa.com" in concl.locator('[data-slot="price"] .ps-alt a').nth(1).get_attribute("href"))

        # todo 1: 대체 1위와 비교 → #alts highlighted & visible
        pg.locator('[data-todo="compare"]').click(); pg.wait_for_timeout(400)
        check("desktop todo①: scrolls to #alts (대체 1위 비교)", pg.url.endswith("#alts") and pg.locator("#alts").is_visible()
              and pg.locator("#alts").evaluate("el => el.getBoundingClientRect().top < window.innerHeight"))

        # checklist persistence
        boxes_c = pg.locator("[data-checklist] input[type=checkbox]")
        check("desktop: checklist has 5 items", boxes_c.count() == 5, boxes_c.count())
        pg.locator("[data-checklist] label").nth(0).click()
        pg.locator("[data-checklist] label").nth(2).click()
        pg.wait_for_timeout(200)
        prog = pg.locator("[data-check-progress]").inner_text()
        # todo 3: 구매 전 체크 저장 → #checklist highlighted
        pg.evaluate("window.scrollTo(0,0)")
        pg.locator('[data-todo="check"]').click(); pg.wait_for_timeout(400)
        check("desktop todo③: scrolls to #checklist (구매 전 체크 저장)", pg.url.endswith("#checklist") and pg.locator("#checklist").is_visible())
        pg.reload(wait_until="domcontentloaded"); pg.wait_for_timeout(500)
        prog2 = pg.locator("[data-check-progress]").inner_text()
        stored = pg.evaluate("JSON.parse(localStorage.getItem('factbadge.v1') || '{}').checks")
        check("desktop: checklist saved to localStorage + persists after reload", prog.strip() == "2 / 5" and prog2.strip() == "2 / 5"
              and isinstance(stored, dict) and any(len(v) == 5 and sum(1 for x in v if x) == 2 for v in stored.values()), f"{prog} → {prog2}")

        # share copy
        pg.click("[data-share]"); pg.wait_for_timeout(500)
        toast = pg.locator(".toast").inner_text() if pg.locator(".toast").count() else ""
        check("desktop: share link copy → toast", "복사" in toast, toast)

        # sim=error banner in browser
        pg.goto(BASE + "/check/airpods-pro-3?sim=error", wait_until="domcontentloaded"); pg.wait_for_timeout(400)
        check("desktop: ?sim=error fallback banner visible", pg.locator("[data-fallback-banner]").is_visible() and "스냅샷" in pg.locator("[data-fallback-banner]").inner_text())

        # verify page
        pg.goto(BASE + "/verify", wait_until="domcontentloaded"); pg.wait_for_timeout(700)
        no_overflow("verify")
        check("desktop verify: 오늘의 비교 duel + 실시간 인기 top5", pg.locator("#today-compare .duel").count() == 1 and pg.locator("#live-popular .rank-row").count() == 5)
        pg.screenshot(path=os.path.join(OUT, "v2-desktop-verify.png"))

        # URL regression through the real UI (home search box)
        pg.goto(BASE + "/", wait_until="domcontentloaded"); pg.wait_for_timeout(500)
        pg.fill("#q", SMART_URL)
        pg.click("form[data-search-form] button[type=submit]")
        pg.wait_for_load_state("domcontentloaded"); pg.wait_for_timeout(1500)
        cur = pg.url
        if "/check/torriden-serum" in cur:
            check("desktop UI: smartstore URL never lands on torriden serum", False, cur)
        elif "url-unreadable" in pg.content() or pg.locator("[data-url-unreadable]").count() > 0:
            pg.screenshot(path=os.path.join(OUT, "v2-desktop-url-fail.png"))
            txt = pg.locator("[data-url-unreadable]").inner_text()
            check("desktop UI: smartstore URL → honest '링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요'",
                  "링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요" in pg.content()
                  and pg.locator("[data-result]").count() == 0 and "토리든" not in pg.content())
            check("desktop UI: URL fail page keeps a direct product-name input form", pg.locator("#q-direct").is_visible()
                  and "상품명 직접 입력" in pg.locator("#q-direct").get_attribute("placeholder"))
            # direct input from the fail page still works
            pg.fill("#q-direct", "갤럭시 S26 울트라")
            pg.locator("[data-url-unreadable] button[type=submit]").click()
            pg.wait_for_url("**/check/galaxy-s26-ultra", timeout=25000)
            check("desktop UI: direct product name from fail page → /check/galaxy-s26-ultra", "/check/galaxy-s26-ultra" in pg.url)
        else:
            # og:title succeeded live → Galaxy result
            check("desktop UI: smartstore URL resolved via og:title → Galaxy, never torriden",
                  ("갤럭시" in pg.content()) and ("토리든 다이브인 세럼" not in pg.content()) and "/check/torriden-serum" not in cur, cur)

        # explore desktop
        pg.goto(BASE + "/explore", wait_until="domcontentloaded"); pg.wait_for_timeout(800)
        pg.screenshot(path=os.path.join(OUT, "v2-desktop-explore.png"))
        no_overflow("explore")
        check("desktop explore: hero + promo card side by side", pg.locator(".explore-hero .hero-feature").is_visible()
              and pg.locator(".hero-promo").is_visible() and "광고 없는" in pg.locator(".hero-promo").inner_text())
        check("desktop explore: 3-column product grid (first row same y)",
              pg.locator(".item-grid .item-card").count() == 15
              and len({round(pg.locator(".item-grid .item-card").nth(i).bounding_box()["y"]) for i in range(3)}) == 1)
        # category filter via click
        pg.locator('.tabs a.tab', has_text="뷰티·패션").first.click()
        pg.wait_for_url("**/explore?cat=beauty", timeout=15000); pg.wait_for_timeout(400)
        check("desktop explore: filter tab click → 뷰티·패션 (7 cards)", pg.locator(".item-grid .item-card").count() == 7
              and 'data-item="torriden-serum"' in pg.content() and 'data-item="galaxy-s26-ultra"' not in pg.content())

        # ranking desktop
        pg.goto(BASE + "/ranking", wait_until="domcontentloaded"); pg.wait_for_timeout(800)
        pg.screenshot(path=os.path.join(OUT, "v2-desktop-ranking.png"))
        no_overflow("ranking")
        dom_ranks = pg.locator(".podium [data-podium-rank]").evaluate_all("els => els.map(e => e.getAttribute('data-podium-rank'))")
        check("desktop ranking: podium DOM order 2·1·3", dom_ranks == ["2", "1", "3"], dom_ranks)
        b1 = pg.locator('[data-podium-rank="1"]').bounding_box()
        b2 = pg.locator('[data-podium-rank="2"]').bounding_box()
        b3 = pg.locator('[data-podium-rank="3"]').bounding_box()
        check("desktop ranking: 1위 card is center, larger and taller than 2·3위",
              b1 and b2 and b3 and b1["x"] > b2["x"] and b1["x"] < b3["x"] and b1["width"] >= b2["width"] and b1["y"] < b2["y"] + 2,
              (round(b1["x"]), round(b2["x"]), round(b3["x"])))
        check("desktop ranking: podium has price slots + AI consensus", pg.locator(".podium [data-slot='price']").count() == 3
              and "AI 6곳 중" in pg.locator(".podium").inner_text())
        pg.locator('.tabs a.tab', has_text="전자기기").first.click()
        pg.wait_for_url("**/ranking?cat=device", timeout=15000); pg.wait_for_timeout(400)
        first_item = pg.locator('[data-podium-rank="1"]').get_attribute("data-item")
        check("desktop ranking: tab click → 전자기기, 1위 galaxy-s26-ultra", first_item == "galaxy-s26-ultra" and "이주의 전자기기 순위" in pg.content(), first_item)

        # extension page simulator still works
        pg.goto(BASE + "/extension", wait_until="domcontentloaded"); pg.wait_for_timeout(700)
        no_overflow("extension")
        pg.locator("#sim-ext").scroll_into_view_if_needed(); pg.wait_for_timeout(300)
        pg.locator("#sim-ext [data-sim-tab='naver']").click(); pg.wait_for_timeout(200)
        pg.locator("#sim-ext [data-sim-pane='naver'] .fb-badge").click(); pg.wait_for_timeout(250)
        check("desktop extension: simulator badge popover opens", pg.locator("#sim-ext [data-sim-pane='naver'] .fb-pop").is_visible()
              and "출처: GenRank.com" in pg.locator("#sim-ext [data-sim-pane='naver'] .fb-pop").inner_text())
        href = pg.locator("a.btn-ok[download]").first.get_attribute("href")
        check("desktop extension: zip download button", href == "/downloads/factbadge-extension-v1.0.0.zip", href)

        # about page
        pg.goto(BASE + "/about", wait_until="domcontentloaded"); pg.wait_for_timeout(500)
        no_overflow("about")

        check("desktop: no console errors across all flows", not errs, errs[:3])
        ctx.close()

        # ================= mobile 390x844 =================
        mctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1, is_mobile=True, has_touch=True)
        m = mctx.new_page(); m.set_default_timeout(30000)
        merrs = []
        m.on("console", lambda x: merrs.append("console: " + x.text) if x.type == "error" else None)
        m.on("pageerror", lambda e: merrs.append("pageerror: " + str(e)))

        def m_no_overflow(label):
            ov = m.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            check(f"mobile {label}: no horizontal overflow", ov <= 0, ov)

        m.goto(BASE + "/", wait_until="domcontentloaded"); m.wait_for_timeout(900)
        m.screenshot(path=os.path.join(OUT, "v2-mobile-home.png"))
        m_no_overflow("home")
        check("mobile home: brand + 4 nav tabs visible", m.locator(".topbar .brand").is_visible() and m.locator(".nav a").count() == 4)
        nav_boxes = m.locator(".nav a").evaluate_all("els => els.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; })")
        check("mobile home: 4 tabs fit in one row within 390px", all(0 <= a and b <= 390 for a, b in nav_boxes) and len({round((a + b) / 2) for a, b in nav_boxes}) == 4, nav_boxes)
        check("mobile home: hero title + search + 3 widgets + price slots", "오늘은 무엇을 찾아볼까요?" in m.content() and m.locator("#q").is_visible()
              and m.locator(".widgets .widget").count() == 3 and m.locator('[data-widget="duel"] [data-price="compare"]').count() == 2)
        m.screenshot(path=os.path.join(OUT, "v2-mobile-home-full.png"), full_page=True)

        # mobile verify result (required screenshot)
        m.goto(BASE + "/check/airpods-pro-3", wait_until="domcontentloaded"); m.wait_for_timeout(800)
        m.screenshot(path=os.path.join(OUT, "v2-mobile-verify-result.png"))
        m_no_overflow("check result")
        concl_m = m.locator("[data-conclusion]")
        check("mobile result: conclusion + price slot + 3 todo buttons visible in first viewport",
              concl_m.is_visible() and "추천 신뢰 높음" in concl_m.inner_text()
              and concl_m.locator('[data-todo="compare"]').is_visible() and concl_m.locator('[data-todo="price"]').is_visible() and concl_m.locator('[data-todo="check"]').is_visible()
              and concl_m.locator('[data-price="compare"]').is_visible())
        cbox = m.locator('[data-todo="check"]').bounding_box()
        check("mobile result: todos are stacked and inside viewport", bool(cbox) and cbox["x"] >= 0 and cbox["x"] + cbox["width"] <= 390, cbox)
        m.locator('[data-todo="compare"]').tap(); m.wait_for_timeout(400)
        check("mobile todo①: jumps to #alts", m.url.endswith("#alts") and m.locator("#alts").is_visible())
        m.locator("[data-checklist] label").nth(1).tap(); m.wait_for_timeout(200)
        prog_m = m.locator("[data-check-progress]").inner_text().strip()
        m.reload(wait_until="domcontentloaded"); m.wait_for_timeout(500)
        prog_m2 = m.locator("[data-check-progress]").inner_text().strip()
        check("mobile: checklist tap saved + persists after reload", prog_m == prog_m2 and prog_m != "0 / 5", f"{prog_m} → {prog_m2}")

        for path, label in [("/verify", "verify"), ("/explore", "explore"), ("/ranking", "ranking"), ("/about", "about"), ("/extension", "extension")]:
            m.goto(BASE + path, wait_until="domcontentloaded"); m.wait_for_timeout(700)
            m_no_overflow(label)
            if label == "explore":
                m.screenshot(path=os.path.join(OUT, "v2-mobile-explore.png"))
                check("mobile explore: filter tabs wrap + cards 1 column", m.locator(".tabs .tab").count() >= 6 and m.locator(".item-grid .item-card").count() == 15)
            if label == "ranking":
                m.screenshot(path=os.path.join(OUT, "v2-mobile-ranking.png"))
                pboxes = m.locator(".podium-card").evaluate_all("els => els.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)]; })")
                check("mobile ranking: 3 podium cards visible, inside 390px, 1위 center taller-start", len(pboxes) == 3 and all(b[0] >= 0 and b[1] <= 390 for b in pboxes)
                      and pboxes[1][2] < pboxes[0][2] and pboxes[1][2] < pboxes[2][2], pboxes)
                check("mobile ranking: podium cards have price slots", m.locator(".podium [data-slot='price']").count() == 3)
            if label == "verify":
                m.screenshot(path=os.path.join(OUT, "v2-mobile-verify.png"))
                check("mobile verify: 오늘의 비교 + 실시간 인기", m.locator("#today-compare .duel").is_visible() and m.locator("#live-popular .rank-row").count() == 5)

        # mobile URL failure page
        m.goto(BASE + "/check?q=" + urllib.parse.quote(SMART_URL), wait_until="domcontentloaded"); m.wait_for_timeout(1200)
        if m.locator("[data-url-unreadable]").count():
            m_no_overflow("url fail")
            check("mobile url fail: honest message + direct input visible", "링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요" in m.content()
                  and m.locator("#q-direct").is_visible() and m.locator("[data-result]").count() == 0 and "토리든" not in m.content())
            m.screenshot(path=os.path.join(OUT, "v2-mobile-url-fail.png"))
        else:
            check("mobile url fail: (og:title succeeded live) no torriden result", "토리든 다이브인 세럼" not in m.content() or "갤럭시" in m.content())

        check("mobile: no console errors across all flows", not merrs, merrs[:3])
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
    json.dump({"base": BASE, "passed": passed, "total": total, "results": results},
              open(os.path.join(OUT, "e2e-results.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"\nE2E {passed}/{total} passed · results → {os.path.join(OUT, 'e2e-results.json')}")
    sys.exit(0 if passed == total else 1)


if __name__ == "__main__":
    main()
