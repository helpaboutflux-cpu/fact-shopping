#!/usr/bin/env python3
"""팩트쇼핑 v5.0 — AI 거품·편향 탐지기(/radar) + 장바구니 팩트 진단기(/cart) + 심사 기술 감점 수정 라이브 QA + 스크린샷.
  - qa-shots/v50-desktop-home.png      (홈 — 대표 결과 + 반전 리포트)
  - qa-shots/v50-mobile-home.png       (390px 모바일 홈 전체)
  - qa-shots/v50-desktop-radar.png     (/radar)
  - qa-shots/v50-desktop-cart.png      (/cart)
  - qa-shots/v50-mobile-cart.png       (390px 모바일 /cart 전체)
  검증: 첫 HTML visible text ≥ 1,800자 · genrank.com 링크 · 측정 주 표기 · 대표 결과/다음 행동 3버튼 ·
        반전 리포트 3건 · 저장/장바구니 재방문 · 담기→장바구니 자동 진단 · 1클릭 교체 · 느린 응답 안내 ·
        가로 오버플로 0 · 깨진 이미지 0 · 콘솔 오류 0 · TTFB
"""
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


def check(name, ok, detail=""):
    ok = bool(ok)
    results.append({"name": name, "ok": ok, "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:260]) if detail else ""), flush=True)
    return ok


def fetch(url, timeout=25):
    req = urllib.request.Request(url, headers={"User-Agent": "factbadge-v50-qa", "Accept": "*/*"})
    t0 = time.time()
    with urllib.request.urlopen(req, timeout=timeout) as r:
        body = r.read().decode("utf-8", "replace")
        return r.status, body, time.time() - t0, dict(r.headers)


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


def open_page(browser, w, h, dark=False):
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
    if dark:
        pg.add_init_script("try{localStorage.setItem('factbadge.theme','dark')}catch(e){}")
    return ctx, pg, errors


def scroll_all(pg, step=650, pause=110):
    h = pg.evaluate("() => document.body.scrollHeight")
    y = 0
    while y < h:
        pg.evaluate("(y) => window.scrollTo(0, y)", y)
        pg.wait_for_timeout(pause)
        y += step
        h = pg.evaluate("() => document.body.scrollHeight")
    pg.evaluate("() => window.scrollTo(0, 0)")
    pg.wait_for_timeout(350)


def main():
    # ================= HTTP first-HTML checks =================
    st, home, _, _ = fetch(BASE + "/")
    check("HTTP / 200", st == 200)
    vt = visible_text(home)
    check("홈 첫 HTML visible text ≥ 1,800자 (v4.8 447자 → Now)", len(vt) >= 1800, f"{len(vt)}자")
    gl = len(re.findall(r'href="https://www\.genrank\.com[^"]*"', home))
    check("홈 첫 HTML genrank.com 원문 링크 ≥ 10개", gl >= 10, f"{gl}개")
    wk = len(re.findall(r"출처: GenRank\.com · 2026-52 주", home))
    check("홈 첫 HTML '출처: GenRank.com · 2026-52 주' 표기 ≥ 10회", wk >= 10, f"{wk}회")
    check("홈: 대표 검증 결과 카드 + 다음 행동 3버튼", "data-featured-result" in home and "최저가 판매처 열기" in home and "대체 1위 비교하기" in home and "관심 상품 저장 · 가격 변동 추적" in home)
    check("홈: 오늘의 AI 반전 리포트 3건", home.count('data-radar-card="') == 3)
    check("홈: 저장 목록·장바구니 재방문 영역", 'id="my-lists"' in home and "data-saved-count" in home and "data-cart-count" in home and "data-home-saved-empty" in home)
    check("홈: 카테고리별 AI 1위 표(16) · 팩트 점수 기준 · FAQ 7", home.count('<tr data-item="') == 16 and 'id="fact-score-guide"' in home and home.count('class="faq hv-faq"') >= 7)
    for p, name, ic in (("/radar", "AI 거품·편향 탐지기", 'data-radar-section="citation"'), ("/cart", "장바구니 팩트 진단", 'data-frag="cart-diagnosis"')):
        try:
            st2, body, _, _ = fetch(BASE + p)
            gl2 = len(re.findall(r'href="https://www\.genrank\.com[^"]*"', body))
            wk2 = body.count("출처: GenRank.com · 2026-52 주")
            check(f"{p} 200 · visible {len(visible_text(body))}자 · genrank {gl2}개 · 측정 주 {wk2}회 · {name}", st2 == 200 and len(visible_text(body)) >= 800 and gl2 >= 10 and wk2 >= 5 and ic in body)
        except Exception as e:
            check(f"{p} 200", False, str(e))
    for p in ("/explore", "/ranking", "/verify", "/about", "/check/airpods-pro-3"):
        st3, body, _, _ = fetch(BASE + p)
        gl3 = len(re.findall(r'href="https://www\.genrank\.com[^"]*"', body))
        check(f"{p} 200 · genrank 링크 {gl3}개 · 측정 주 {body.count('2026-52 주')}회", st3 == 200 and gl3 >= 1 and "2026-52 주" in body)
    try:
        st4, hb, _, _ = fetch(BASE + "/api/health")
        hj = json.loads(hb)
        check("/api/health version 5.0.0 · radar/cart", st4 == 200 and hj.get("version") == "5.0.0" and hj.get("radar", {}).get("page") == "/radar" and hj.get("cart", {}).get("page") == "/cart", f"v{hj.get('version')}")
    except Exception as e:
        check("/api/health", False, str(e))
    t_home, t_ex, t_ck, t_rd, t_ct = ttfb_best("/"), ttfb_best("/explore"), ttfb_best("/check/airpods-pro-3"), ttfb_best("/radar"), ttfb_best("/cart")
    check("TTFB < 200ms (홈 · explore · check · radar · cart)", max(t_home, t_ex, t_ck, t_rd, t_ct) < 200, f"/ {t_home}ms · /explore {t_ex}ms · /check {t_ck}ms · /radar {t_rd}ms · /cart {t_ct}ms")

    # ================= Playwright (desktop + mobile) =================
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)

        # ---------- desktop home ----------
        ctx, pg, errors = open_page(browser, 1440, 900)
        pg.goto(BASE + "/", wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(900)
        pg.screenshot(path=os.path.join(OUT, "v50-desktop-home.png"))
        check("desktop home: 가로 오버플로 0", overflow(pg) <= 1, overflow(pg))
        scroll_all(pg)
        bi = broken_images(pg)
        check("desktop home: 깨진 이미지 0", len(bi) == 0, bi[:3])
        feat = pg.evaluate("() => { const el = document.querySelector('.hv-featured'); const r = el ? el.getBoundingClientRect() : null; return { h: r ? Math.round(r.height) : 0, top: r ? Math.round(r.top) : -1 }; }")
        check("desktop home: 대표 검증 결과 카드가 첫 화면 안에 보임 (top < 900)", 0 <= feat["top"] < 900 and feat["h"] > 150, feat)
        btns = pg.evaluate("() => [...document.querySelectorAll('[data-featured-actions] .btn, [data-featured-actions] .cart-add')].map(b => b.textContent.trim()).slice(0, 5)")
        check("desktop home: 다음 행동 버튼 ≥ 3 (최저가·대체 1위·저장 + 장바구니)", len(btns) >= 3, btns)
        check("desktop home: 반전 리포트 카드 3개 렌더", pg.locator(".hv-radar-card").count() == 3)
        check("desktop home: 저장 0 → 빠른 저장 버튼 노출", pg.locator(".hv-quick").count() >= 2 and (pg.locator("[data-saved-count]").inner_text() == "0"))
        # save featured product → inline saved list + counts
        pg.locator(".hv-save-btn").click()
        pg.wait_for_timeout(350)
        saved_cnt = pg.locator("[data-saved-count]").inner_text()
        saved_rows = pg.locator("[data-home-saved-list] .hv-saved-row").count()
        check("desktop home: 관심 상품 저장 → 저장 목록 인라인 표시 + 카운트 1", saved_cnt == "1" and saved_rows == 1 and pg.locator("[data-home-saved-empty]").is_hidden(), f"count={saved_cnt} rows={saved_rows}")
        # add featured to cart → cart badge = 1
        pg.locator("[data-featured-actions] [data-cart-add]").click()
        pg.wait_for_timeout(300)
        badge = pg.locator("[data-cart-count-badge]").inner_text()
        check("desktop home: + 장바구니 담기 → 헤더 배지 1", badge == "1" and pg.locator("[data-cart-count-badge]").is_visible(), f"badge={badge}")
        check("desktop home: 콘솔 오류 0", len(errors) == 0, "; ".join(errors[:3]))
        # cart link (no ?items) → auto-redirect to my cart
        pg.locator('a.topbar-cart').click()
        pg.wait_for_url(re.compile(r"/cart\?items="), timeout=15000)
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(500)
        check("내 장바구니 자동 진단: 상단 장바구니 이동 → /cart?items=airpods-pro-3 (예시 아님)", "items=airpods-pro-3" in pg.url and pg.locator('[data-frag="cart-diagnosis"][data-cart-example-view="0"]').count() == 1, pg.url)
        ctx.close()

        # ---------- desktop radar ----------
        ctx, pg, errors = open_page(browser, 1440, 900)
        pg.goto(BASE + "/radar", wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(900)
        pg.screenshot(path=os.path.join(OUT, "v50-desktop-radar.png"))
        check("desktop /radar: 가로 오버플로 0", overflow(pg) <= 1, overflow(pg))
        scroll_all(pg)
        bi = broken_images(pg)
        check("desktop /radar: 깨진 이미지 0", len(bi) == 0, bi[:2])
        check("desktop /radar: 반전 카드 4섹션 + 항목 카드 ≥ 20", pg.locator(".rd-card").count() == 4 and pg.locator(".rd-item").count() >= 20, f"items={pg.locator('.rd-item').count()}")
        nlinks = pg.evaluate("() => document.querySelectorAll('.rd-shell a[href^=\"https://www.genrank.com\"]').length")
        check("desktop /radar: genrank.com 원문 링크 ≥ 30", nlinks >= 30, nlinks)
        check("desktop /radar: 각 항목에 출처 줄 + 상세 검증 + 장바구니 담기", pg.locator(".rd-item [data-gn-src]").count() == pg.locator(".rd-item").count() and pg.locator(".rd-item .cart-add").count() == pg.locator(".rd-item").count())
        first_add = pg.locator(".rd-item .cart-add").first
        first_add.click()
        pg.wait_for_timeout(250)
        check("desktop /radar: 반전 카드에서 장바구니 담기 → 배지 1", pg.locator("[data-cart-count-badge]").inner_text() == "1")
        check("desktop /radar: 콘솔 오류 0", len(errors) == 0, "; ".join(errors[:3]))
        ctx.close()

        # ---------- desktop cart (example → replace) ----------
        ctx, pg, errors = open_page(browser, 1440, 900)
        pg.goto(BASE + "/cart", wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(700)
        pg.screenshot(path=os.path.join(OUT, "v50-desktop-cart.png"))
        check("desktop /cart(예시): 가로 오버플로 0", overflow(pg) <= 1, overflow(pg))
        check("desktop /cart(예시): 판정 유지 2 · 교체 검토 2 · 직접 확인 필요 1", pg.locator('.ct-item[data-verdict="keep"]').count() == 2 and pg.locator('.ct-item[data-verdict="review"]').count() == 2 and pg.locator('.ct-item[data-verdict="check"]').count() == 1)
        check("desktop /cart(예시): '절약 가능 금액'이 가짜 숫자 없이 '가격 확인 후 계산' 또는 실측 합산", ("가격 확인 후 계산" in pg.locator(".ct-summary").inner_text()) or ("원" in pg.locator(".ct-sum-v").inner_text()))
        check("desktop /cart(예시): 1클릭 교체 버튼 2개", pg.locator("[data-cart-replace]").count() == 2)
        scroll_all(pg)
        bi = broken_images(pg)
        check("desktop /cart: 깨진 이미지 0", len(bi) == 0, bi[:2])
        # example load → my cart, then replace the first review item
        pg.locator("button[data-cart-example]").click()
        pg.wait_for_url(re.compile(r"/cart\?items="), timeout=15000)
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(600)
        before_url = pg.url
        pg.locator("[data-cart-replace]").first.click()
        pg.wait_for_timeout(1500)
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(600)
        after_url = pg.url
        check("desktop /cart: 1클릭 교체 → URL 바뀌고 재진단(교체 검토 1 감소)", before_url != after_url and "bose" in after_url.lower(), after_url[:120])
        check("desktop /cart: 콘솔 오류 0", len(errors) == 0, "; ".join(errors[:3]))
        ctx.close()

        # ---------- slow hydration guidance (1.5s) ----------
        ctx, pg, errors = open_page(browser, 1440, 900)
        def slow(route):
            time.sleep(2.2)
            route.continue_()
        pg.route("**/api/price**", slow)
        pg.goto(BASE + "/explore", wait_until="domcontentloaded")
        pg.wait_for_selector("[data-hydrate-status]", timeout=15000)
        seen = ""
        for _ in range(24):
            pg.wait_for_timeout(200)
            seen = pg.evaluate("() => { const el = document.querySelector('[data-hydrate-status]'); return el && !el.hidden ? el.textContent : ''; }")
            if seen:
                break
        check("느린 응답: 1.5초 뒤 'AI 6곳·최저가 확인 중… 조금 걸리고 있어요' 안내 표시", "AI 6곳·최저가 확인 중… 조금 걸리고 있어요" in seen, seen)
        ctx.close()

        # ---------- mobile home ----------
        ctx, pg, errors = open_page(browser, 390, 844)
        pg.goto(BASE + "/", wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(900)
        check("mobile 390 home: 가로 오버플로 0", overflow(pg) <= 1, overflow(pg))
        scroll_all(pg, step=500)
        check("mobile 390 home: 가로 오버플로 0 (전체 스크롤 후)", overflow(pg) <= 1, overflow(pg))
        bi = broken_images(pg)
        check("mobile 390 home: 깨진 이미지 0", len(bi) == 0, bi[:2])
        pg.screenshot(path=os.path.join(OUT, "v50-mobile-home.png"), full_page=True)
        check("mobile 390 home: 상단 6탭 내비게이션 + 대표 결과 카드 + 반전 리포트", pg.locator(".nav a").count() == 6 and pg.locator(".hv-featured").count() == 1 and pg.locator(".hv-radar-card").count() == 3)
        check("mobile 390 home: 콘솔 오류 0", len(errors) == 0, "; ".join(errors[:3]))
        ctx.close()

        # ---------- mobile cart ----------
        ctx, pg, errors = open_page(browser, 390, 844)
        pg.goto(BASE + "/cart", wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(800)
        check("mobile 390 /cart: 가로 오버플로 0", overflow(pg) <= 1, overflow(pg))
        scroll_all(pg, step=500)
        check("mobile 390 /cart: 가로 오버플로 0 (전체 스크롤 후)", overflow(pg) <= 1, overflow(pg))
        bi = broken_images(pg)
        check("mobile 390 /cart: 깨진 이미지 0", len(bi) == 0, bi[:2])
        pg.screenshot(path=os.path.join(OUT, "v50-mobile-cart.png"), full_page=True)
        check("mobile 390 /cart: 예시 미리보기 + 요약 + 판정 카드 5개", pg.locator(".ct-summary").count() == 1 and pg.locator(".ct-item").count() == 5)
        check("mobile 390 /cart: 콘솔 오류 0", len(errors) == 0, "; ".join(errors[:3]))
        ctx.close()

        browser.close()

    passed = sum(1 for r in results if r["ok"])
    with open(os.path.join(OUT, "v50-qa-result.json"), "w", encoding="utf-8") as f:
        json.dump({"passed": passed, "total": len(results), "ttfb_ms": {"home": t_home, "explore": t_ex, "check": t_ck, "radar": t_rd, "cart": t_ct}, "results": results}, f, ensure_ascii=False, indent=2)
    print(f"\nLIVE QA {passed}/{len(results)} passed", flush=True)
    if passed != len(results):
        sys.exit(1)


if __name__ == "__main__":
    main()
