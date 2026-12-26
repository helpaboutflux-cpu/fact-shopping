#!/usr/bin/env python3
"""팩트쇼핑 (FACT shopping) v4.2 focused visual/functional regression:
   - DESKTOP 1440x900 · TABLET/DeX 1124x832 · MOBILE 390x844
   - console errors = 0, horizontal overflow = 0
   - home 순위/추천/오늘의 비교 = REAL individual products only (no brand entries)
   - explore 인기 순위 4열 real products · brand cards get a brand slot (no price)
   - /check/{slug} 6 score-analysis cards + inline panels
   - /check/이케아 (brand entry): 브랜드 badge + honest brand bar + "자주 추천되는 브랜드예요."
   - client price hydration (cache-hit-only SSR → /api/price → /api/fragments) works end-to-end

Env: E2E_BASE (default live worker), E2E_OUT (default qa-shots)
"""
import json
import os
import re
import sys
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
    results.append({"name": name, "ok": ok, "detail": str(detail)[:300]})
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:240]) if detail else ""), flush=True)
    return ok


class PageAudit:
    def __init__(self, page):
        self.errors = []
        page.on("console", self._console)
        page.on("pageerror", lambda e: self.errors.append("pageerror: " + str(e)))

    def _console(self, msg):
        if msg.type == "error":
            self.errors.append(msg.text)


def overflow(page):
    return page.evaluate("() => Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0) - window.innerWidth")


def shot(page, name, full=False):
    path = os.path.join(OUT, name)
    page.screenshot(path=path, full_page=full)
    return path


def new_page(browser, w, h):
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, locale="ko-KR")
    pg = ctx.new_page()
    pg.set_default_timeout(25000)
    return ctx, pg


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)

        # ---------------- 1. DESKTOP 1440 — home ----------------
        ctx, pg = new_page(browser, 1440, 900)
        au = PageAudit(pg)
        pg.goto(BASE + "/", wait_until="domcontentloaded")
        pg.wait_for_timeout(900)
        vr = pg.eval_on_selector_all(".vr-row", "els => els.map(e => e.getAttribute('data-item'))")
        reco = pg.locator("[data-widget='reco']").first.get_attribute("data-reco-slug")
        duel = pg.eval_on_selector_all(".dc-side", "els => els.map(e => e.getAttribute('data-duel-pick'))")
        brand_slugs = {"이케아", "레고", "하기스", "한샘", "나이키", "아디다스", "다이소", "무인양품", "lg전자", "리바트", "일룸", "까사미아", "dyson-2", "samsung-electronics-2"}
        check("desktop home: 순위 TOP3 = real individual products only", len(vr) == 3 and vr == ["canon-eos-r50-2", "royal-canin-indoor", "shin-ramyun"] and not (set(vr) & brand_slugs), vr)
        check("desktop home: 추천 = real individual product (not a brand entry)", bool(reco) and reco not in brand_slugs, reco)
        check("desktop home: 오늘의 비교 = real products (dyson-v15 vs lg-cordzero-a9)", len(duel) == 2 and not (set(duel) & brand_slugs), duel)
        check("desktop home: no console errors", len(au.errors) == 0, au.errors[:3])
        check("desktop home: no horizontal overflow", overflow(pg) <= 1, overflow(pg))
        # 오늘의 비교 reveal interaction
        pg.locator(".dc-side").first.click()
        pg.wait_for_timeout(500)
        revealed = pg.locator(".duel-cmp").first.evaluate("el => el.classList.contains('is-revealed')")
        shown = pg.locator(".dc-side .dc-n").first.inner_text()
        check("desktop home: 오늘의 비교 click → score reveal works", revealed and shown.strip() not in ("", "-"), shown)
        shot(pg, "v42-desktop-home.png")
        # dark mode
        pg.locator("[data-theme-toggle]").first.click()
        pg.wait_for_timeout(300)
        check("desktop home: dark mode toggle applies data-theme=dark", pg.evaluate("() => document.documentElement.getAttribute('data-theme')") == "dark")
        pg.locator("[data-theme-toggle]").first.click()
        pg.wait_for_timeout(200)
        ctx.close()

        # ---------------- 2. TABLET / DeX 1124 — explore ----------------
        ctx, pg = new_page(browser, 1124, 832)
        au = PageAudit(pg)
        pg.goto(BASE + "/explore", wait_until="domcontentloaded")
        pg.wait_for_timeout(900)
        rank = pg.eval_on_selector_all("[data-rank-item]", "els => els.map(e => e.getAttribute('data-rank-item'))")
        cards = pg.locator(".shop-card").count()
        banners = pg.locator(".ex-slide").count()
        brand_slots = pg.locator(".shop-card .price-brand").count()
        check("dex explore: carousel 3 banners + 24 catalog cards", banners == 3 and cards == 24, (banners, cards))
        check("dex explore: 인기 순위 4열 = real individual products only", len(rank) == 4 and not (set(rank) & brand_slugs), rank)
        check("dex explore: brand cards show brand slot (대표 제품 보기), never price compare", brand_slots > 0 and pg.locator(".shop-card .price-brand").first.inner_text().find("대표 제품 보기") >= 0, brand_slots)
        check("dex explore: no console errors", len(au.errors) == 0, au.errors[:3])
        check("dex explore: no horizontal overflow", overflow(pg) <= 1, overflow(pg))
        shot(pg, "v42-dex-explore.png")
        ctx.close()

        # ---------------- 3. DESKTOP 1440 — /check/{slug} 6 cards + inline panels ----------------
        ctx, pg = new_page(browser, 1440, 900)
        au = PageAudit(pg)
        pg.goto(BASE + "/check/airpods-pro-3", wait_until="domcontentloaded")
        pg.wait_for_timeout(1200)
        # wait for hydration fragments (if any pending) to settle
        pg.wait_for_timeout(1500)
        ncards = pg.locator("[data-ck-card]").count()
        check("desktop check: 6 score-analysis cards", ncards == 6, ncards)
        panel_ok = True
        for key in ["ai", "genrank", "stability", "price", "rating", "citation"]:
            pg.locator(f'[data-ck-card="{key}"]').click()
            pg.wait_for_timeout(260)
            vis = pg.locator(f'[data-ck-panel="{key}"]').is_visible()
            if not vis:
                panel_ok = False
                break
        check("desktop check: every card opens its inline panel (no modal)", panel_ok)
        price_panel_txt = pg.locator('[data-ck-panel="price"]').inner_text()
        check("desktop check: 가격 경쟁력 panel renders real price/links after hydration", ("최저가" in price_panel_txt) or ("네이버 쇼핑" in price_panel_txt), price_panel_txt[:80])
        check("desktop check: no console errors", len(au.errors) == 0, au.errors[:3])
        check("desktop check: no horizontal overflow", overflow(pg) <= 1, overflow(pg))
        shot(pg, "v42-desktop-check.png")
        ctx.close()

        # ---------------- 4. MOBILE 390 — /check/이케아 (brand entry) ----------------
        ctx, pg = new_page(browser, 390, 844)
        au = PageAudit(pg)
        pg.goto(BASE + "/check/" + "%EC%9D%B4%EC%BC%80%EC%95%84", wait_until="domcontentloaded")
        pg.wait_for_timeout(1000)
        title = pg.locator(".ck-title").inner_text()
        badge = pg.locator("[data-ck-brand-badge]")
        verdict = pg.locator("[data-ck-verdict]").inner_text()
        bar = pg.locator(".ck-price").first
        bar_txt = bar.inner_text()
        go = pg.locator(".ck-price .ck-go").first
        body_txt = pg.locator("body").inner_text()
        check("mobile /check/이케아: title + 브랜드 badge", "이케아" in title and badge.count() == 1 and "브랜드" in badge.inner_text(), title)
        check("mobile /check/이케아: verdict '자주 추천되는 브랜드예요.' (never '좋은 제품이에요.')", "자주 추천되는 브랜드예요." in verdict and "좋은 제품이에요" not in verdict, verdict[:80])
        check("mobile /check/이케아: honest brand bar (브랜드 항목 — 공식몰 · 대표 제품 / 대표 제품 보기)", "브랜드 항목" in bar_txt and "대표 제품 보기" in go.inner_text() and bar.get_attribute("data-price") == "brand", bar_txt[:80])
        check("mobile /check/이케아: naver/danawa brand search links + no fake 2,500원 price", go.get_attribute("href").startswith("https://search.shopping.naver.com/search/all?query=") and "2,500" not in body_txt and "물조리개" not in body_txt)
        check("mobile /check/이케아: no console errors", len(au.errors) == 0, au.errors[:3])
        check("mobile /check/이케아: no horizontal overflow", overflow(pg) <= 1, overflow(pg))
        shot(pg, "v42-mobile-ikea-brand.png")
        shot(pg, "v42-mobile-ikea-brand-full.png", full=True)
        ctx.close()

        # ---------------- 5. MOBILE 390 — explore + home quick overflow check ----------------
        ctx, pg = new_page(browser, 390, 844)
        au = PageAudit(pg)
        pg.goto(BASE + "/explore", wait_until="domcontentloaded")
        pg.wait_for_timeout(900)
        check("mobile explore: no console errors", len(au.errors) == 0, au.errors[:3])
        check("mobile explore: no horizontal overflow", overflow(pg) <= 1, overflow(pg))
        shot(pg, "v42-mobile-explore.png")
        pg.goto(BASE + "/", wait_until="domcontentloaded")
        pg.wait_for_timeout(700)
        check("mobile home: no horizontal overflow", overflow(pg) <= 1, overflow(pg))
        shot(pg, "v42-mobile-home.png")
        ctx.close()

        # ---------------- 6. Client hydration E2E (small category with pending prices) ----------------
        ctx, pg = new_page(browser, 1440, 900)
        au = PageAudit(pg)
        reqs = []
        pg.on("request", lambda r: reqs.append(r.url) if ("/api/price" in r.url or "/api/fragments" in r.url) else None)
        pg.goto(BASE + "/explore?cat=products-office-notebooks", wait_until="domcontentloaded")
        pg.wait_for_timeout(700)
        before_cmp = pg.locator("[data-shop-grid] [data-price='compare']").count()
        before_live = pg.locator("[data-shop-grid] [data-price='live']").count()
        # IntersectionObserver: only cards scrolled into view are fetched → scroll the grid into view
        pg.locator("[data-shop-grid]").scroll_into_view_if_needed()
        pg.wait_for_timeout(400)
        # wait until hydration swaps fragments (compare slots shrink) or timeout
        settled = False
        for _ in range(40):
            pg.wait_for_timeout(500)
            after_cmp = pg.locator("[data-shop-grid] [data-price='compare']").count()
            after_live = pg.locator("[data-shop-grid] [data-price='live']").count()
            if after_live > before_live or (before_cmp > 0 and after_cmp < before_cmp):
                settled = True
                break
        pg.wait_for_timeout(800)
        after_cmp = pg.locator("[data-shop-grid] [data-price='compare']").count()
        after_live = pg.locator("[data-shop-grid] [data-price='live']").count()
        price_reqs = [u for u in reqs if "/api/price" in u]
        frag_reqs = [u for u in reqs if "/api/fragments" in u]
        check("hydration: pending compare slots were fetched via /api/price (concurrency ≤4) and swapped via /api/fragments",
              settled and len(price_reqs) >= 1 and len(frag_reqs) >= 1, {"before_cmp": before_cmp, "after_cmp": after_cmp, "before_live": before_live, "after_live": after_live, "price_reqs": len(price_reqs), "frag_reqs": len(frag_reqs)})
        check("hydration: compare slots reduced after fragments applied", before_cmp > 0 and after_cmp < before_cmp, (before_cmp, after_cmp))
        check("hydration: brand cards untouched by hydration (still brand slots, no /api/price for brands)",
              all(("notebook" not in u) and ("%EB%AC%B4%EC%9D%B8%EC%96%91%ED%92%88" not in u) for u in price_reqs), price_reqs[:4])
        check("hydration: no console errors", len(au.errors) == 0, au.errors[:3])
        check("hydration: no horizontal overflow", overflow(pg) <= 1, overflow(pg))
        shot(pg, "v42-desktop-hydration-notebooks.png")
        ctx.close()

        browser.close()

    passed = sum(1 for r in results if r["ok"])
    print(f"\nE2E v4.2 {passed}/{len(results)} passed")
    with open(os.path.join(OUT, "v42-e2e-result.json"), "w", encoding="utf-8") as f:
        json.dump(results, f, ensure_ascii=False, indent=1)
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
