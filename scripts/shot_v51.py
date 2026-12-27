#!/usr/bin/env python3
"""팩트쇼핑 v5.1 — 제품 상세 레이더 통합 + 저장·장바구니 통합('내 목록') 라이브 QA + 스크린샷.

  - qa-shots/v51-desktop-check-flagged.png   (Sony ZV-E10 II — #radar-check 강한 경고 2개)
  - qa-shots/v51-mobile-check-flagged.png    (390px 모바일 — 같은 제품 상세 전체)
  - qa-shots/v51-desktop-check-airpods.png   (애플 에어팟 프로 3 — 특이 편향 신호 없음)
  - qa-shots/v51-desktop-cart-integrated.png (통합 내 목록 + 레이더 1줄 + 1클릭 교체)

  검증 요약
   · HTTP/SSR: /api/health 5.1.0 · /saved → 301 /cart · #radar-check flagged/clean/limited/brand
              · /explore 카드 태그 0/1 · /cart 통합 목록 · /radar → #radar-check 링크 · TTFB
   · Playwright(1440·390): 단일 담기 토글 · 저장+장바구니 무손실 병합(중복 제거) · 헤더 중복 제거
              · 1클릭 교체 · 가로 오버플로 0 · 깨진 이미지 0 · 콘솔 오류 0
"""
import http.client
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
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

T = {
    "flagged": "/check/sony-zv-e10-ii",
    "clean": "/check/airpods-pro-3",
    "brand": "/check/" + urllib.parse.quote("이케아"),
    "limited": "/check/" + urllib.parse.quote("샥즈-오픈런-프로-2"),
    "clio": "/check/" + urllib.parse.quote("클리오-킬래쉬-슈퍼프루프-마스카라"),
}


def check(name, ok, detail=""):
    ok = bool(ok)
    results.append({"name": name, "ok": ok, "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:300]) if detail else ""), flush=True)
    return ok


def fetch(url, timeout=25):
    req = urllib.request.Request(url, headers={"User-Agent": "factbadge-v51-qa", "Accept": "*/*"})
    t0 = time.time()
    with urllib.request.urlopen(req, timeout=25 if timeout is None else timeout) as r:
        body = r.read().decode("utf-8", "replace")
        return r.status, body, time.time() - t0, dict(r.headers)


def fetch_status_no_redirect(url, timeout=15):
    """Return (status, Location header) for the first response without following redirects."""
    u = urllib.parse.urlparse(url)
    cls = http.client.HTTPSConnection if u.scheme == "https" else http.client.HTTPConnection
    conn = cls(u.hostname, u.port, timeout=timeout)
    path = (u.path or "/") + (("?" + u.query) if u.query else "")
    conn.request("GET", path, headers={"User-Agent": "factbadge-v51-qa"})
    r = conn.getresponse()
    r.read(64)
    loc = r.getheader("Location")
    status = r.status
    conn.close()
    return status, loc


def visible_text(html):
    b = re.sub(r"<script[\s\S]*?</script>", "", html)
    b = re.sub(r"<style[\s\S]*?</style>", "", b)
    t = re.sub(r"<[^>]+>", " ", b)
    for a, c in (("&nbsp;", " "), ("&amp;", "&"), ("&lt;", "<"), ("&gt;", ">"), ("&quot;", '"'), ("&#39;", "'")):
        t = t.replace(a, c)
    return re.sub(r"\s+", " ", t).strip()


def ttfb_best(path, tries=4):
    best = 999.0
    for _ in range(tries):
        try:
            st, body, dt, hdr = fetch(BASE + path)
            if st == 200:
                best = min(best, dt)
        except Exception:
            pass
    return round(best * 1000, 1)


def overflow(pg):
    return pg.evaluate("() => Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0) - window.innerWidth")


def broken_images(pg):
    return pg.evaluate("() => Array.from(document.images).filter(i => i.complete && i.naturalWidth === 0).map(i => i.currentSrc || i.src)")


def open_page(browser, w, h, seed=None):
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, locale="ko-KR")
    try:
        ctx.grant_permissions(["clipboard-read", "clipboard-write"], origin=BASE)
    except Exception:
        pass
    pg = ctx.new_page()
    pg.set_default_timeout(25000)
    errors = []
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    if seed is not None:
        pg.add_init_script("try{localStorage.clear();" + ";".join(
            "localStorage.setItem(" + json.dumps(k) + "," + json.dumps(json.dumps(v)) + ")" for k, v in seed.items()
        ) + "}catch(e){}")
    return ctx, pg, errors


def scroll_all(pg, step=600, pause=90):
    h = pg.evaluate("() => document.body.scrollHeight")
    y = 0
    while y < h:
        pg.evaluate("(y) => window.scrollTo(0, y)", y)
        pg.wait_for_timeout(pause)
        y += step
        h = pg.evaluate("() => document.body.scrollHeight")
    pg.evaluate("() => window.scrollTo(0, 0)")
    pg.wait_for_timeout(300)


def scroll_to_radar(pg, offset=80):
    pg.evaluate("(off) => { const el = document.getElementById('radar-check'); if (!el) return; const y = el.getBoundingClientRect().top + window.scrollY - off; window.scrollTo(0, Math.max(0, y)); }", offset)
    pg.wait_for_timeout(450)


def main():
    # ================= HTTP first-HTML checks =================
    st, home, _, _ = fetch(BASE + "/")
    check("HTTP / 200", st == 200)
    vt = visible_text(home)
    check("홈 첫 HTML visible text ≥ 1,800자", len(vt) >= 1800, f"{len(vt)}자")
    gl = len(re.findall(r'href="https://www\.genrank\.com[^"]*"', home))
    check("홈 첫 HTML genrank.com 원문 링크 ≥ 10개", gl >= 10, f"{gl}개")
    check("홈: 저장·장바구니 통합 '내 목록' 단일 섹션 (분할 카드 0)", 'id="my-lists"' in home and "data-home-unified" in home and "data-home-saved-list" not in home and "data-home-cart" not in home and "data-saved-count" not in home)
    check("홈: 상단 헤더 단일 진입점 (저장 아이콘 제거 · 내 목록 1개)", home.count('class="topbar-ic topbar-cart topbar-list"') == 1 and "topbar-saved" not in home and "data-saved-link" not in home and 'href="/saved"' not in home and home.count('data-cart-count-badge') == 1)
    check("홈: 단일 토글 버튼 (data-bookmark-toggle 0)", "data-bookmark-toggle" not in home and "data-cart-add" in home and "data-cart-add-txt" in home)
    check("홈: 오늘의 AI 반전 리포트 3건", home.count('data-radar-card="') == 3)
    check("홈: 카테고리별 AI 1위 표(16) · 팩트 점수 기준 · FAQ 7", home.count('<tr data-item="') == 16 and 'id="fact-score-guide"' in home and home.count('class="faq hv-faq"') >= 7)

    # /api/health
    try:
        st4, hb, _, _ = fetch(BASE + "/api/health")
        hj = json.loads(hb)
        radar_ok = hj.get("radar", {}).get("integrated") == "/check/{slug}#radar-check" and hj.get("radar", {}).get("entity_diagnosis") == "diagnoseEntityRadar"
        cart_ok = hj.get("cart", {}).get("unified") is True and hj.get("cart", {}).get("max_items") == 20 and hj.get("cart", {}).get("legacy_redirect") == "/saved"
        check("/api/health version 5.1.0 · radar integrated · cart unified/20/legacy_redirect", st4 == 200 and hj.get("version") == "5.1.0" and radar_ok and cart_ok, f"v{hj.get('version')} radar={hj.get('radar')} cart.unified={hj.get('cart', {}).get('unified')}")
    except Exception as e:
        check("/api/health", False, str(e))

    # /saved → 301 → /cart (legacy compatibility)
    try:
        s_code, s_loc = fetch_status_no_redirect(BASE + "/saved")
        check("/saved → 301 Location /cart", s_code in (301, 302, 307, 308) and s_loc and s_loc.endswith("/cart"), f"{s_code} → {s_loc}")
        st_s, body_s, _, _ = fetch(BASE + "/saved")
        check("/saved 최종 도착 = 통합 내 목록 페이지", st_s == 200 and 'data-unified-list="1"' in body_s and "내 목록" in body_s and "data-saved-list" not in body_s)
    except Exception as e:
        check("/saved 호환", False, str(e))

    # ---- /check flagged (Sony) ----
    st, sony, _, _ = fetch(BASE + T["flagged"])
    check("Sony ZV-E10 II 200 · #radar-check flagged 2개", st == 200 and 'id="radar-check"' in sony and 'data-radar-check="flagged"' in sony and 'data-radar-count="2"' in sony)
    check("Sony: 블로그 인용 100% + 글로벌 AI만 추천 + 실제 도메인/엔진 근거", "블로그 인용 100%" in sony and "글로벌 AI만 추천" in sony and "tilnote.io · reddit.com · slrclub.win" in sony and "국내 AI 0/2곳" in sony and "글로벌 AI 3/4곳" in sony)
    check("Sony: genrank 원문 링크 + 출처 표기 + 근거 원문", "https://www.genrank.com/ko-kr/e/sony-zv-e10-ii" in sony and "출처: GenRank.com · 2026-52 주" in sony and "근거 원문:" in sony)
    i_price, i_radar, i_analyze = sony.find('class="ck-price"'), sony.find('id="radar-check"'), sony.find('class="ck-analyze"')
    check("Sony: #radar-check 위치 = 최저가 박스 아래 · 점수 분석 위", 0 < i_price < i_radar < i_analyze, f"{i_price} < {i_radar} < {i_analyze}")
    check("Sony: 단일 담기 토글 1개 · 북마크 토글 0", sony.count("data-cart-add ") == 1 and "data-bookmark-toggle" not in sony)

    # ---- /check clean (AirPods) ----
    st, air, _, _ = fetch(BASE + T["clean"])
    check("에어팟 프로 3 200 · #radar-check clean", st == 200 and 'data-radar-check="clean"' in air and "특이 편향 신호 없음" in air and "AI 합의와 인용 출처가 고른 편이에요" in air)
    check("에어팟: 경고 항목 0 (억지 신호 없음)", 'data-radar-kind=' not in air)

    # ---- /check limited (0/6, no signal) & brand & Clio ----
    try:
        st_l, lim, _, _ = fetch(BASE + T["limited"])
        check("샥즈 오픈런 프로 2: 데이터 부족 정직 안내 (limited)", st_l == 200 and 'data-radar-check="limited"' in lim and "데이터가 적어 편향 여부를 단정하기 어려워요" in lim)
        st_b, brand, _, _ = fetch(BASE + T["brand"])
        check("이케아(브랜드): 레이더 진단 제외 안내", st_b == 200 and 'data-radar-check="brand"' in brand and "단일 제품이 아니어서 AI 거품·편향 진단 대상에서 제외" in brand)
        st_c, clio, _, _ = fetch(BASE + T["clio"])
        check("클리오 킬래쉬: 국내 AI만 추천 + 3개 신호", st_c == 200 and 'data-radar-check="flagged"' in clio and 'data-radar-count="3"' in clio and "국내 AI만 추천" in clio and "2위·합의 2/6" in clio)
    except Exception as e:
        check("/check limited/brand/clio", False, str(e))

    # ---- /explore ----
    st, ex, _, _ = fetch(BASE + "/explore")
    check("/explore 200 · 단일 토글 · 하트/북마크 0", st == 200 and "data-bookmark-toggle" not in ex and 'class="sc-wish"' not in ex and ex.count("data-cart-add ") >= 24)
    card_tags = len(re.findall(r'class="radar-tag radar-tag-', ex))
    check("/explore: 실제 신호 제품에만 레이더 태그 (1개 이상, 24개 카드 전부는 아님)", 0 < card_tags < 24, f"tags={card_tags}")

    # ---- /cart ----
    st, cart, _, _ = fetch(BASE + "/cart")
    check("/cart 200 · 통합 내 목록 (data-unified-list · 저장+장바구니 안내)", st == 200 and 'data-unified-list="1"' in cart and "저장한 제품과 장바구니를 하나의 목록으로 합쳤어요" in cart and "예시 목록 불러오기" in cart)
    check("/cart 예시: 6개 (유지 2 · 교체 검토 3 · 직접 확인 필요 1) · 레이더 1줄 · 1클릭 교체 3개", cart.count('data-verdict="keep"') == 2 and cart.count('data-verdict="review"') == 3 and cart.count('data-verdict="check"') == 1 and 'data-ct-radar="citation"' in cart and "블로그 인용 100%" in cart and cart.count("data-cart-replace") == 3)
    check("/cart: 레이더 근거 링크 → /check/sony-zv-e10-ii#radar-check", 'href="/check/sony-zv-e10-ii#radar-check"' in cart)

    # ---- /radar ----
    st, radar, _, _ = fetch(BASE + "/radar")
    gr_radar = len(re.findall(r'href="https://www\.genrank\.com[^"]*"', radar))
    check("/radar 200 · 상단 통합 안내 문구", st == 200 and "data-radar-integrated" in radar and "개별 제품 상세 화면에도 같은 진단이 통합돼 있어요" in radar)
    item_links = re.findall(r'<a class="rd-item-name" href="([^"]+)"', radar)
    check("/radar: 모든 항목 메인 링크 → /check/{slug}#radar-check", len(item_links) >= 20 and all(h.endswith("#radar-check") for h in item_links), f"items={len(item_links)}")
    check("/radar: 기존 실측 통계·원문 링크·방법론 유지", gr_radar >= 30 and 'data-radar-section="citation"' in radar and 'data-radar-section="engine"' in radar and 'data-radar-section="contrast"' in radar and 'data-radar-section="volatility"' in radar and "이 수치는 어떻게 계산했나" in radar, f"genrank={gr_radar}")

    # ---- TTFB ----
    paths = ["/", "/explore", T["flagged"], T["clean"], "/radar", "/cart"]
    t = {p: ttfb_best(p) for p in paths}
    check("TTFB < 200ms (홈 · explore · check flagged/clean · radar · cart)", max(t.values()) < 200, " · ".join(f"{p}={v}ms" for p, v in t.items()))

    # ================= Playwright (desktop + mobile) =================
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)

        # ---------- desktop: flagged product detail ----------
        ctx, pg, errors = open_page(browser, 1440, 1000)
        pg.goto(BASE + T["flagged"], wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(800)
        check("desktop Sony: 가로 오버플로 0", overflow(pg) <= 1, overflow(pg))
        check("desktop Sony: #radar-check 강한 경고 카드 2개 렌더", pg.locator('#radar-check[data-radar-check="flagged"] .pdp-radar-item').count() == 2)
        rtext = pg.locator("#radar-check").inner_text()
        check("desktop Sony: 화면 문구 (제목 · 한 줄 결론 · 왜 주의 · 인용 도메인 · 원문 링크)", "이 제품의 편향·거품 진단" in rtext and "인용 출처 3건이 모두 블로그·커뮤니티 글이에요" in rtext and "협찬·광고성 후기" in rtext and "tilnote.io · reddit.com · slrclub.win" in rtext and "GenRank.com에서 보기" in rtext)
        check("desktop Sony: 단일 담기 토글 1개 (북마크 하트 0)", pg.locator("[data-cart-add]").count() == 1 and pg.locator("[data-bookmark-toggle]").count() == 0)
        bi = broken_images(pg)
        check("desktop Sony: 깨진 이미지 0", len(bi) == 0, bi[:3])
        # unified toggle on PDP: 담기 → 담김 + badge 1
        pg.locator("[data-cart-add]").first.click()
        pg.wait_for_timeout(300)
        check("desktop Sony: PDP 담기 토글 → 담김 + 헤더 배지 1", pg.locator("[data-cart-add]").first.get_attribute("aria-pressed") == "true" and pg.locator("[data-cart-count-badge]").inner_text() == "1" and "담김" in pg.locator("[data-cart-add]").first.inner_text(), pg.locator("[data-cart-add]").first.inner_text().strip())
        pg.wait_for_timeout(2500)  # 토스트 사라진 뒤 깔끔한 스크린샷
        scroll_to_radar(pg, 78)
        pg.screenshot(path=os.path.join(OUT, "v51-desktop-check-flagged.png"))
        check("desktop Sony: 콘솔 오류 0", len(errors) == 0, "; ".join(errors[:3]))
        ctx.close()

        # ---------- desktop: clean product detail (AirPods) ----------
        ctx, pg, errors = open_page(browser, 1440, 1000)
        pg.goto(BASE + T["clean"], wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(700)
        ctext = pg.locator("#radar-check").inner_text()
        check("desktop 에어팟: clean 안내 렌더 (경고 0)", pg.locator('#radar-check[data-radar-check="clean"]').count() == 1 and "특이 편향 신호 없음" in ctext and "AI 합의와 인용 출처가 고른 편이에요" in ctext and pg.locator("#radar-check .pdp-radar-item").count() == 0)
        check("desktop 에어팟: 가로 오버플로 0", overflow(pg) <= 1, overflow(pg))
        check("desktop 에어팟: 단일 토글 1개 · 북마크 0", pg.locator("[data-cart-add]").count() == 1 and pg.locator("[data-bookmark-toggle]").count() == 0)
        bi = broken_images(pg)
        check("desktop 에어팟: 깨진 이미지 0", len(bi) == 0, bi[:3])
        scroll_to_radar(pg, 78)
        pg.screenshot(path=os.path.join(OUT, "v51-desktop-check-airpods.png"))
        check("desktop 에어팟: 콘솔 오류 0", len(errors) == 0, "; ".join(errors[:3]))
        ctx.close()

        # ---------- desktop: /explore tags + single toggle + header ----------
        ctx, pg, errors = open_page(browser, 1440, 900)
        pg.goto(BASE + "/explore", wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(700)
        check("desktop /explore: 가로 오버플로 0", overflow(pg) <= 1, overflow(pg))
        check("desktop /explore: 헤더 단일 '내 목록' 진입점 (중복 0)", pg.locator(".topbar-list").count() == 1 and pg.locator(".topbar-saved").count() == 0 and pg.locator(".nav a").count() == 5 and pg.locator("[data-cart-count-badge]").count() == 1)
        check("desktop /explore: 카드마다 단일 담기 토글 · 찜 하트 0", pg.evaluate("() => [...document.querySelectorAll('.shop-card')].every(c => c.querySelectorAll('[data-cart-add]').length === 1 && c.querySelectorAll('[data-bookmark-toggle], .sc-wish').length === 0)") is True)
        tags = pg.evaluate("() => [...document.querySelectorAll('.shop-card')].map(c => ({ slug: c.getAttribute('data-item'), tag: (c.querySelector('.radar-tag') || {}).textContent || '' }))")
        check("desktop /explore: 실제 신호 카드에만 1개 태그 · 깨끗한 카드는 태그 0", sum(1 for x in tags if x["tag"]) > 0 and sum(1 for x in tags if not x["tag"]) > 0, f"tagged={sum(1 for x in tags if x['tag'])}/{len(tags)} ex={[x['tag'] for x in tags if x['tag']][:3]}")
        first_btn = pg.locator(".shop-card [data-cart-add]").first
        first_btn.click()
        pg.wait_for_timeout(300)
        check("desktop /explore: 담기 토글 ON → 담김 · 배지 1", first_btn.get_attribute("aria-pressed") == "true" and "담김" in first_btn.inner_text() and pg.locator("[data-cart-count-badge]").inner_text() == "1")
        first_btn.click()
        pg.wait_for_timeout(300)
        check("desktop /explore: 담기 토글 OFF → 담기 · 배지 숨김", first_btn.get_attribute("aria-pressed") == "false" and "담기" in first_btn.inner_text() and pg.locator("[data-cart-count-badge]").is_hidden())
        bi = broken_images(pg)
        check("desktop /explore: 깨진 이미지 0", len(bi) == 0, bi[:3])
        pg.screenshot(path=os.path.join(OUT, "v51-desktop-explore-tags.png"))
        check("desktop /explore: 콘솔 오류 0", len(errors) == 0, "; ".join(errors[:3]))
        ctx.close()

        # ---------- desktop: legacy saved+cart merge (no loss, no duplicate) ----------
        seed = {
            "factbadge.v1": {"checks": {"k": [True, False]}, "bookmarks": {
                "sony-zv-e10-ii": {"slug": "sony-zv-e10-ii", "name": "Sony ZV-E10 II", "cat": "카메라 및 사진", "score": "62", "at": 2000},
                "airpods-pro-3": {"slug": "airpods-pro-3", "name": "애플 에어팟 프로 3", "cat": "오디오 및 헤드폰", "score": "91", "at": 1000},
            }},
            "factbadge.cart.v1": [
                {"slug": "airpods-pro-3", "name": "애플 에어팟 프로 3", "cat": "오디오 및 헤드폰", "at": 3000},
                {"slug": "torriden-serum", "name": "토리든 다이브인 세럼", "cat": "스킨케어", "at": 500},
            ],
        }
        ctx, pg, errors = open_page(browser, 1440, 900, seed=seed)
        pg.goto(BASE + "/explore", wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(500)
        state = pg.evaluate("() => ({ cart: JSON.parse(localStorage.getItem('factbadge.cart.v1') || '[]'), store: JSON.parse(localStorage.getItem('factbadge.v1') || '{}') })")
        merged = sorted(x["slug"] for x in state["cart"])
        check("마이그레이션: 저장 2 + 장바구니 2 → 중복 제거 3개 (airpods 중복 1회)", merged == ["airpods-pro-3", "sony-zv-e10-ii", "torriden-serum"], merged)
        check("마이그레이션: 기존 bookmarks 비움 · 체크리스트(checks) 보존", "bookmarks" not in state["store"] and state["store"].get("checks") == {"k": [True, False]}, state["store"])
        check("마이그레이션: 헤더 배지 3 · 현재 페이지의 담긴 카드 버튼 담김 상태", pg.locator("[data-cart-count-badge]").inner_text() == "3" and pg.evaluate("() => [...document.querySelectorAll('[data-cart-add][aria-pressed=\"true\"]')].every(b => ['airpods-pro-3','sony-zv-e10-ii','torriden-serum'].includes(b.getAttribute('data-cart-slug')))") is True)
        pg.goto(BASE + T["flagged"], wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(400)
        sony_btn = pg.locator('[data-cart-add][data-cart-slug="sony-zv-e10-ii"]').first
        check("마이그레이션: 기존 저장 제품(Sony)이 상세 페이지에서 담김으로 표시 (배지 3)", sony_btn.get_attribute("aria-pressed") == "true" and "담김" in sony_btn.inner_text() and pg.locator("[data-cart-count-badge]").inner_text() == "3")
        pg.goto(BASE + "/cart", wait_until="domcontentloaded")
        pg.wait_for_url(re.compile(r"/cart\?items="), timeout=15000)
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(500)
        slugs_in_url = urllib.parse.parse_qs(urllib.parse.urlparse(pg.url).query).get("items", [""])[0].split(",")
        check("마이그레이션 후 /cart → 통합 목록 3개 자동 진단 (기존 저장 항목 사라지지 않음)", len(slugs_in_url) == 3 and pg.locator(".ct-item").count() == 3 and pg.locator('[data-unified-list="1"]').count() == 1, pg.url[:140])
        check("마이그레이션 후 /cart: 콘솔 오류 0", len(errors) == 0, "; ".join(errors[:3]))
        ctx.close()

        # ---------- desktop: unified cart (example → load → radar line → replace) ----------
        ctx, pg, errors = open_page(browser, 1440, 1300)
        pg.goto(BASE + "/cart", wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(700)
        check("desktop /cart(예시): 통합 내 목록 · 6개 판정 (유지 2 · 교체 검토 3 · 확인 1)", pg.locator(".ct-item").count() == 6 and pg.locator('.ct-item[data-verdict="keep"]').count() == 2 and pg.locator('.ct-item[data-verdict="review"]').count() == 3 and pg.locator('.ct-item[data-verdict="check"]').count() == 1)
        check("desktop /cart(예시): Sony 레이더 경고 1줄 통합 (블로그 인용 100% 외 1개)", pg.locator('[data-ct-radar="citation"]').count() == 1 and "블로그 인용 100%" in pg.locator('[data-ct-radar="citation"]').inner_text() and "인용 출처 3건이 모두" in pg.locator('[data-ct-radar="citation"]').inner_text())
        check("desktop /cart(예시): 가로 오버플로 0", overflow(pg) <= 1, overflow(pg))
        # load example into this browser's unified list → /cart?items=…
        pg.locator("button[data-cart-example]").click()
        pg.wait_for_url(re.compile(r"/cart\?items="), timeout=15000)
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(700)
        check("desktop /cart: 예시 목록 불러오기 → 내 목록 ?items= 자동 진단 · 6개 유지", "items=" in pg.url and pg.locator(".ct-item").count() == 6 and pg.locator('[data-cart-example-view="0"]').count() == 1)
        check("desktop /cart: 통합 목록 컨트롤 (공유 · 비우기 · 담긴 상품 6/20)", pg.locator("[data-cart-share]").count() == 1 and pg.locator("[data-cart-clear]").count() == 1 and "6" in pg.locator(".ct-count").inner_text() and "/ 20" in pg.locator(".ct-count").inner_text())
        # screenshot: top of the unified list — heading + summary + Sony radar line within the 1300px viewport
        pg.evaluate("() => window.scrollTo(0, 0)")
        pg.wait_for_timeout(450)
        radar_in_view = pg.evaluate("() => { const el = document.querySelector('[data-ct-radar=\"citation\"]'); if (!el) return false; const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= window.innerHeight; }")
        check("desktop /cart: 스크린샷 뷰포트 안에 통합 목록 제목·요약·Sony 레이더 경고가 함께 보임", radar_in_view is True)
        check("desktop /cart: 스크린샷 시점 가로 오버플로 0", overflow(pg) <= 1, overflow(pg))
        pg.screenshot(path=os.path.join(OUT, "v51-desktop-cart-integrated.png"))
        scroll_all(pg)
        bi = broken_images(pg)
        check("desktop /cart: 깨진 이미지 0", len(bi) == 0, bi[:3])
        # 1-click replace on the first review item (Sony → Canon EOS R50)
        before_url = pg.url
        pg.locator("[data-cart-replace]").first.click()
        pg.wait_for_timeout(1400)
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(500)
        check("desktop /cart: 1클릭 교체 → URL 교체 + 재진단 (canon-eos-r50-2)", before_url != pg.url and "canon-eos-r50-2" in pg.url.lower(), pg.url[:140])
        check("desktop /cart: 콘솔 오류 0", len(errors) == 0, "; ".join(errors[:3]))
        ctx.close()

        # ---------- desktop: /radar link → #radar-check + /saved lands on unified /cart ----------
        ctx, pg, errors = open_page(browser, 1440, 900)
        pg.goto(BASE + "/radar", wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(500)
        first_href = pg.locator(".rd-item-name").first.get_attribute("href")
        check("desktop /radar: 첫 항목 링크가 /check/{slug}#radar-check", first_href and first_href.endswith("#radar-check"), first_href)
        pg.locator(".rd-item-name").first.click()
        pg.wait_for_load_state("domcontentloaded")
        pg.wait_for_timeout(700)
        check("desktop /radar: 항목 클릭 → 제품 상세 #radar-check 도착", pg.url.endswith("#radar-check") and pg.locator("#radar-check").count() == 1, pg.url)
        pg.goto(BASE + "/saved", wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(400)
        check("desktop /saved → 통합 /cart 도착", pg.url.rstrip("/").endswith("/cart") and pg.locator('[data-unified-list="1"]').count() == 1, pg.url)
        ctx.close()

        # ---------- mobile 390: flagged detail ----------
        ctx, pg, errors = open_page(browser, 390, 844)
        pg.goto(BASE + T["flagged"], wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(800)
        check("mobile 390 Sony: 가로 오버플로 0", overflow(pg) <= 1, overflow(pg))
        scroll_all(pg, step=500)
        check("mobile 390 Sony: 전체 스크롤 후 가로 오버플로 0", overflow(pg) <= 1, overflow(pg))
        check("mobile 390 Sony: #radar-check flagged 2개 + 단일 토글", pg.locator('#radar-check[data-radar-check="flagged"] .pdp-radar-item').count() == 2 and pg.locator("[data-cart-add]").count() == 1 and pg.locator("[data-bookmark-toggle]").count() == 0)
        bi = broken_images(pg)
        check("mobile 390 Sony: 깨진 이미지 0", len(bi) == 0, bi[:3])
        pg.evaluate("() => window.scrollTo(0, 0)")
        pg.wait_for_timeout(300)
        pg.screenshot(path=os.path.join(OUT, "v51-mobile-check-flagged.png"), full_page=True)
        check("mobile 390 Sony: 콘솔 오류 0", len(errors) == 0, "; ".join(errors[:3]))
        ctx.close()

        # ---------- mobile 390: home / explore / cart / radar overflow & header ----------
        ctx, pg, errors = open_page(browser, 390, 844)
        for path, name in [("/", "home"), ("/explore", "explore"), ("/cart", "cart"), ("/radar", "radar")]:
            pg.goto(BASE + path, wait_until="domcontentloaded")
            pg.wait_for_load_state("networkidle")
            pg.wait_for_timeout(600)
            check(f"mobile 390 {path}: 첫 화면 가로 오버플로 0", overflow(pg) <= 1, overflow(pg))
            scroll_all(pg, step=500)
            check(f"mobile 390 {path}: 전체 스크롤 후 가로 오버플로 0", overflow(pg) <= 1, overflow(pg))
            bi = broken_images(pg)
            check(f"mobile 390 {path}: 깨진 이미지 0", len(bi) == 0, bi[:2])
            if path == "/":
                check("mobile 390 home: 상단 5탭 + 단일 내 목록 진입점 + 대표 카드 + 반전 리포트", pg.locator(".nav a").count() == 5 and pg.locator(".topbar-list").count() == 1 and pg.locator(".topbar-saved").count() == 0 and pg.locator(".hv-featured").count() == 1 and pg.locator(".hv-radar-card").count() == 3)
                pg.evaluate("() => window.scrollTo(0, 0)")
                pg.screenshot(path=os.path.join(OUT, "v51-mobile-home.png"), full_page=True)
            if path == "/explore":
                check("mobile 390 explore: 카드 2열 · 단일 담기 토글 · 북마크 0", pg.locator(".shop-card").count() == 24 and pg.locator("[data-bookmark-toggle]").count() == 0 and pg.locator(".shop-card [data-cart-add]").count() == 24)
            if path == "/cart":
                check("mobile 390 cart: 예시 통합 목록 6개 + 레이더 1줄", pg.locator(".ct-item").count() == 6 and pg.locator('[data-ct-radar="citation"]').count() == 1)
                pg.evaluate("() => window.scrollTo(0, 0)")
                pg.screenshot(path=os.path.join(OUT, "v51-mobile-cart.png"), full_page=True)
        check("mobile 390: 콘솔 오류 0", len(errors) == 0, "; ".join(errors[:3]))
        ctx.close()

        browser.close()

    passed = sum(1 for r in results if r["ok"])
    with open(os.path.join(OUT, "v51-qa-result.json"), "w", encoding="utf-8") as f:
        json.dump({"passed": passed, "total": len(results), "ttfb_ms": t, "results": results}, f, ensure_ascii=False, indent=2)
    print(f"\nLIVE QA {passed}/{len(results)} passed", flush=True)
    if passed != len(results):
        sys.exit(1)


if __name__ == "__main__":
    main()
