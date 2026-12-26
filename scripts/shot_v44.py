#!/usr/bin/env python3
"""팩트쇼핑 v4.4 — /explore 에디토리얼 셀렉트숍 리디자인 라이브 QA.
   - v44-desktop-explore.png (1440x900) · v44-dex-explore.png (1124x800) · v44-mobile-explore.png (390x844) · v44-desktop-explore-dark.png (1440x900)
   - 콘솔 오류 0 · 가로 오버플로 0 · 이미지 깨짐 0 · 배너 전환 · 카테고리 클릭 · 정렬 · 인기 순위 드롭다운 · 검색 · 페이지 2 인덱스
   - 점수 게이지(stroke-dashoffset) 애니메이션 · 다른 페이지(/) 무영향 확인
"""
import json
import os
import re
import sys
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
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:240]) if detail else ""), flush=True)
    return ok


def overflow(pg):
    return pg.evaluate("() => Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0) - window.innerWidth")


def broken_images(pg):
    return pg.evaluate("() => Array.from(document.images).filter(i => i.complete && i.naturalWidth === 0).map(i => i.currentSrc || i.src)")


def open_page(browser, w, h, dark=False):
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, locale="ko-KR")
    pg = ctx.new_page()
    pg.set_default_timeout(25000)
    errors = []
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    if dark:
        pg.add_init_script("try{localStorage.setItem('factbadge.theme','dark')}catch(e){}")
    return ctx, pg, errors


def visual_pass(browser, label, w, h, shot_name, dark=False, scroll_to=None):
    ctx, pg, errors = open_page(browser, w, h, dark)
    pg.goto(BASE + "/explore", wait_until="domcontentloaded")
    pg.wait_for_selector(".shop-card", timeout=20000)
    pg.wait_for_load_state("networkidle")
    pg.wait_for_timeout(1400)  # gauge fill + font

    check(f"{label}: grep 4-part skeleton (ex-head · ex-top · ex-cats · ex-rank · explore-catalog)",
          pg.locator(".ex-head").count() == 1 and pg.locator(".ex-top").count() == 1 and pg.locator(".ex-cats").count() == 1
          and pg.locator(".ex-rank").count() == 1 and pg.locator(".explore-catalog").count() == 1)
    check(f"{label}: headline + search pill", "환영해요. 같이 새해를 준비해 볼까요?" in pg.inner_text("h1") and pg.locator("[data-explore-search] input#ex-q").count() == 1)
    check(f"{label}: carousel 3 slides + indicator 1 / 3", pg.locator(".ex-slide").count() == 3 and pg.locator("[data-carousel-indicator]").inner_text().strip() == "1 / 3", pg.locator("[data-carousel-indicator]").inner_text())
    check(f"{label}: reco card gauge score", pg.locator(".ex-reco-badge").count() == 1 and re.match(r"^\d+(\.\d+)?$", pg.locator("[data-reco-score]").inner_text().strip()) is not None, pg.locator("[data-reco-score]").inner_text())
    offs = pg.evaluate("() => { const c = document.querySelector('.ex-gauge-fill'); return c ? parseFloat(getComputedStyle(c).strokeDashoffset) : -1; }")
    check(f"{label}: gauge animated to score arc (dashoffset < 60 of 276.46)", 0 <= offs < 60, offs)
    check(f"{label}: 8 circular category icons + 4 rank cards", pg.locator(".ex-cat").count() == 8 and pg.locator(".rk-card").count() == 4, (pg.locator(".ex-cat").count(), pg.locator(".rk-card").count()))
    check(f"{label}: rank cards use editorial index 01–04", [t.strip() for t in pg.locator(".rk-idx").all_inner_texts()] == ["01", "02", "03", "04"], pg.locator(".rk-idx").all_inner_texts())
    check(f"{label}: catalog grid 24 cards with index 01..24 + 4-col desktop / 2-col mobile",
          pg.locator(".shop-card").count() == 24 and pg.locator(".sc-idx").first.inner_text().strip() == "01" and pg.locator(".sc-idx").nth(23).inner_text().strip() == "24",
          pg.locator(".shop-card").count())
    cols = pg.evaluate("() => { const g = document.querySelector('.shop-grid'); return getComputedStyle(g).gridTemplateColumns.split(' ').length; }")
    want_cols = 2 if w < 720 else (3 if w < 1024 else 4)
    check(f"{label}: shop grid columns = {want_cols} (got {cols})", cols == want_cols, cols)
    rk_cols = pg.evaluate("() => { const g = document.querySelector('.ex-rank-grid'); return getComputedStyle(g).gridTemplateColumns.split(' ').length; }")
    check(f"{label}: rank grid columns = {2 if w < 820 else 4} (got {rk_cols})", rk_cols == (2 if w < 820 else 4), rk_cols)

    # theme surface
    want_bg = "rgb(15, 17, 21)" if dark else "rgb(250, 249, 246)"
    bg = pg.evaluate("() => getComputedStyle(document.body).backgroundColor")
    check(f"{label}: editorial canvas {'obsidian #0F1115' if dark else 'paper #FAF9F6'}", bg == want_bg, bg)

    check(f"{label}: no console errors", len(errors) == 0, "; ".join(errors[:3]))
    ov = overflow(pg)
    check(f"{label}: no horizontal overflow ({ov}px)", ov <= 1, ov)
    broken = broken_images(pg)
    check(f"{label}: no broken images", len(broken) == 0, broken[:3])

    if scroll_to:
        pg.evaluate("(sel) => { const el = document.querySelector(sel); if (el) el.scrollIntoView({block: 'center'}); }", scroll_to)
        pg.wait_for_timeout(400)
    path = os.path.join(OUT, shot_name)
    pg.screenshot(path=path, full_page=False)
    print("SHOT", path, flush=True)
    ctx.close()
    return path


def interactions(browser):
    # ---------- desktop interactions ----------
    ctx, pg, errors = open_page(browser, 1440, 900)
    pg.goto(BASE + "/explore", wait_until="domcontentloaded")
    pg.wait_for_selector(".shop-card", timeout=20000)
    pg.wait_for_load_state("networkidle")
    pg.wait_for_timeout(900)

    # 1) banner carousel next / next → slide 2 and 3 (capture both)
    pg.click("[data-carousel-next]")
    pg.wait_for_timeout(900)
    check("carousel next → slide 2 · indicator 2 / 3", pg.get_attribute("[data-carousel]", "data-active-slide") == "1" and pg.locator("[data-carousel-indicator]").inner_text().strip() == "2 / 3",
          (pg.get_attribute("[data-carousel]", "data-active-slide"), pg.locator("[data-carousel-indicator]").inner_text()))
    s2_bg = pg.evaluate("() => getComputedStyle(document.querySelector('.ex-slide-coral')).backgroundImage")
    check("slide 2 메시지 'AI 6곳이 모두 꼽은 만장일치 1위' + coral banner image", "banner-consensus.jpg" in s2_bg and "만장일치 1위" in pg.inner_text(".ex-slide-coral"), s2_bg[-60:])
    pg.screenshot(path=os.path.join(OUT, "v44-desktop-explore-slide2.png"))
    vis2 = pg.evaluate("() => { const s = document.querySelector('.ex-slide-coral').getBoundingClientRect(); const t = document.querySelector('[data-carousel-track]').getBoundingClientRect(); return Math.abs(s.left - t.left); }")
    check("slide 2 snapped into view", vis2 < 4, vis2)
    pg.click("[data-carousel-next]")
    pg.wait_for_timeout(900)
    check("carousel next → slide 3 · indicator 3 / 3", pg.get_attribute("[data-carousel]", "data-active-slide") == "2" and pg.locator("[data-carousel-indicator]").inner_text().strip() == "3 / 3",
          pg.locator("[data-carousel-indicator]").inner_text())
    s3_bg = pg.evaluate("() => getComputedStyle(document.querySelector('.ex-slide-royal')).backgroundImage")
    check("slide 3 '지난주보다 순위가 오른 제품' + rising banner image", "banner-rising.jpg" in s3_bg and "오른 제품" in pg.inner_text(".ex-slide-royal"), s3_bg[-60:])
    pg.screenshot(path=os.path.join(OUT, "v44-desktop-explore-slide3.png"))
    pg.click("[data-carousel-prev]"); pg.wait_for_timeout(500)
    pg.click("[data-carousel-prev]"); pg.wait_for_timeout(700)
    check("carousel prev ×2 → back to slide 1", pg.get_attribute("[data-carousel]", "data-active-slide") == "0", pg.get_attribute("[data-carousel]", "data-active-slide"))

    # 2) category icon click → group:electronics filter
    pg.click('[data-ex-cat="group:electronics"]')
    pg.wait_for_url("**/explore?cat=group*", timeout=20000)
    pg.wait_for_selector(".shop-card", timeout=20000)
    pg.wait_for_load_state("networkidle")
    pg.wait_for_timeout(600)
    on_bg = pg.evaluate("() => getComputedStyle(document.querySelector('.ex-cat.is-on .ex-cat-ic')).backgroundColor")
    check("category click → 전자기기 active icon inverted to ink #111318", "group" in pg.url and pg.locator(".ex-cat.is-on").get_attribute("data-ex-cat") == "group:electronics" and on_bg == "rgb(17, 19, 24)", (pg.url, on_bg))
    check("category click → group ranking first = canon-eos-r50-2 · heading 전자기기", pg.locator(".rk-card").first.get_attribute("data-rank-item") == "canon-eos-r50-2" and "전자기기" in pg.inner_text(".explore-catalog .cat-head h2"), pg.locator(".rk-card").first.get_attribute("data-rank-item"))
    check("category click → console errors 0 · overflow 0", len(errors) == 0 and overflow(pg) <= 1, (errors[:2], overflow(pg)))
    pg.screenshot(path=os.path.join(OUT, "v44-desktop-explore-electronics.png"))

    # 3) rank category dropdown → suncare
    pg.select_option("[data-rank-select]", "products-beauty-suncare")
    pg.wait_for_url("**/explore?cat=products-beauty-suncare**", timeout=20000)
    pg.wait_for_selector(".shop-card", timeout=20000)
    pg.wait_for_load_state("networkidle")
    pg.wait_for_timeout(500)
    check("rank dropdown → ?cat=products-beauty-suncare + selected option + heading", "products-beauty-suncare" in pg.url and pg.locator("[data-rank-select]").input_value() == "products-beauty-suncare" and "선케어" in pg.inner_text(".explore-catalog .cat-head h2"), pg.locator(".explore-catalog .cat-head h2").inner_text())

    # 4) sort select (auto-submit) → consensus (AI 합의 높은 순) on the full catalog
    pg.goto(BASE + "/explore", wait_until="domcontentloaded")
    pg.wait_for_selector(".shop-card", timeout=20000)
    pg.wait_for_load_state("networkidle")
    pg.select_option("[data-sort-select]", "consensus")
    pg.wait_for_url("**sort=consensus**", timeout=20000)
    pg.wait_for_selector(".shop-card", timeout=20000)
    pg.wait_for_load_state("networkidle")
    pg.wait_for_timeout(500)
    check("sort → AI 합의 높은 순: first card = canon-eos-r50-2", "sort=consensus" in pg.url and pg.locator(".shop-card").first.get_attribute("data-item") == "canon-eos-r50-2", (pg.url, pg.locator(".shop-card").first.get_attribute("data-item")))
    check("sort → first index stays 01 · 24 cards", pg.locator(".sc-idx").first.inner_text().strip() == "01" and pg.locator(".shop-card").count() == 24)

    # 5) search box
    pg.goto(BASE + "/explore", wait_until="domcontentloaded")
    pg.wait_for_selector(".shop-card", timeout=20000)
    pg.fill("#ex-q", "갤럭시")
    pg.press("#ex-q", "Enter")
    pg.wait_for_url("**/explore?q=*", timeout=20000)
    pg.wait_for_load_state("networkidle")
    pg.wait_for_timeout(600)
    check("search submit → ‘갤럭시’ 검색 결과 + filtered cards < 24", "검색 결과" in pg.inner_text(".explore-catalog .cat-head h2") and 0 < pg.locator(".shop-card").count() < 24, pg.locator(".shop-card").count())

    # 6) page 2 numbering continues at 25
    pg.goto(BASE + "/explore?page=2", wait_until="domcontentloaded")
    pg.wait_for_selector(".shop-card", timeout=20000)
    pg.wait_for_load_state("networkidle")
    pg.wait_for_timeout(500)
    check("page 2 → cards 25..48 (first index 25) · pager 2 / 41", pg.locator(".sc-idx").first.inner_text().strip() == "25" and "2 / 41" in pg.inner_text(".pager-pos"), (pg.locator(".sc-idx").first.inner_text(), pg.locator(".pager-pos").inner_text()))

    # 7) hydration keeps markup after fragments swap: pending-price explore still has 24 cards and data-frag elements
    check("hydration fragments intact: ex-reco · ex-rank · shop-grid present", pg.locator('[data-frag="ex-reco"]').count() == 1 and pg.locator('[data-frag="ex-rank"]').count() == 1 and pg.locator('[data-frag="shop-grid"]').count() == 1)
    check("interactions: no console errors overall", len(errors) == 0, "; ".join(errors[:3]))
    ctx.close()

    # ---------- other pages untouched ----------
    ctx, pg, errors = open_page(browser, 1440, 900)
    pg.goto(BASE + "/", wait_until="domcontentloaded")
    pg.wait_for_load_state("networkidle")
    pg.wait_for_timeout(400)
    home_bg = pg.evaluate("() => getComputedStyle(document.body).backgroundColor")
    body_cls = pg.evaluate("() => document.body.className")
    check("home unaffected: body has no page-explore-v4 · canvas stays white", "page-explore-v4" not in body_cls and home_bg == "rgb(255, 255, 255)", (body_cls, home_bg))
    pg.goto(BASE + "/ranking", wait_until="domcontentloaded")
    pg.wait_for_load_state("networkidle")
    pg.wait_for_timeout(400)
    check("ranking unaffected: no explore editorial canvas · overflow 0", pg.evaluate("() => getComputedStyle(document.body).backgroundColor") == "rgb(255, 255, 255)" and overflow(pg) <= 1, pg.evaluate("() => getComputedStyle(document.body).backgroundColor"))
    ctx.close()


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
        visual_pass(browser, "desktop-1440", 1440, 900, "v44-desktop-explore.png")
        visual_pass(browser, "dex-1124", 1124, 800, "v44-dex-explore.png")
        visual_pass(browser, "mobile-390", 390, 844, "v44-mobile-explore.png")
        visual_pass(browser, "desktop-dark-1440", 1440, 900, "v44-desktop-explore-dark.png", dark=True)
        interactions(browser)
        browser.close()
    bad = [r for r in results if not r["ok"]]
    with open(os.path.join(OUT, "v44-qa-result.json"), "w", encoding="utf-8") as f:
        json.dump({"base": BASE, "total": len(results), "failed": len(bad), "results": results}, f, ensure_ascii=False, indent=1)
    print("\nV44 QA %d/%d PASS" % (len(results) - len(bad), len(results)))
    if bad:
        print(json.dumps(bad, ensure_ascii=False, indent=1))
        sys.exit(1)


if __name__ == "__main__":
    main()
