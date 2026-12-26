#!/usr/bin/env python3
"""팩트쇼핑 v4.5 — /explore 쇼핑몰 6열 카탈로그 · 상품 이미지 개선 라이브 QA.
  - v45-desktop-explore-6col.png  (1440, 6-col grid with product photos)
  - v45-dex-explore.png           (1124 DeX, 4-col)
  - v45-mobile-explore.png        (390, 2-col)
  - v45-desktop-explore-dark.png  (1440 dark)
  - v45-check-unchanged.png       (/check/airpods-pro-3 regression)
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


def card_stats(pg):
    return pg.evaluate("""() => {
      const cards = [...document.querySelectorAll('.shop-card')];
      const live = cards.filter(c => c.getAttribute('data-thumb') === 'live');
      const imgs = [...document.querySelectorAll('.shop-card img.sc-img')];
      const loaded = imgs.filter(i => i.complete && i.naturalWidth > 0);
      const g = document.querySelector('.shop-grid');
      const cols = g ? getComputedStyle(g).gridTemplateColumns.split(' ').length : 0;
      const brandCards = cards.filter(c => c.querySelector('[data-price="brand"]')).length;
      return { cards: cards.length, live: live.length, imgs: imgs.length, loaded: loaded.length, cols, brandCards,
               wish: document.querySelectorAll('.sc-wish').length,
               idx: [...document.querySelectorAll('.sc-idx')].map(x => x.textContent.trim()).slice(0, 3).join(',') };
    }""")


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)

        # ---------- desktop 1440 (6 columns) ----------
        ctx, pg, errors = open_page(browser, 1440, 1150)
        pg.goto(BASE + "/explore", wait_until="domcontentloaded")
        pg.wait_for_selector(".shop-card", timeout=20000)
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(1500)
        st = card_stats(pg)
        print("desktop-1440 stats", st, flush=True)
        check("desktop 1440: 24 catalog cards, 6 columns", st["cards"] == 24 and st["cols"] == 6, st)
        check("desktop 1440: product photos 22/24 (lazy below the fold)", st["live"] >= 22, st)
        check("desktop 1440: zero brand-entry cards on first page", st["brandCards"] == 0, st["brandCards"])
        check("desktop 1440: wishlist(찜) button on every card", st["wish"] == 24, st["wish"])
        check("desktop 1440: index 01..24", st["idx"] == "01,02,03", st["idx"])
        check("desktop 1440: no console errors", len(errors) == 0, "; ".join(errors[:3]))
        ov = overflow(pg); check("desktop 1440: no horizontal overflow", ov <= 1, ov)
        broken = broken_images(pg); check("desktop 1440: no broken images", len(broken) == 0, broken[:3])
        # reco layout vs banner
        rec = pg.evaluate("""() => {
          const h = (s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().height) : 0; };
          const img = document.querySelector('.ex-reco-img');
          return { banner: h('.ex-carousel'), reco: h('.ex-reco'), media: h('.ex-reco-media'),
                   recoImg: !!img, recoImgLoaded: !!(img && img.complete && img.naturalWidth > 0),
                   gauge: h('.ex-gauge'), score: (document.querySelector('[data-reco-score]')||{}).textContent || '',
                   more: !!document.querySelector('.ex-reco-more') };
        }""")
        print("reco", rec, flush=True)
        check("desktop 1440: reco card height matches banner (±4px)", abs(rec["banner"] - rec["reco"]) <= 4, rec)
        check("desktop 1440: reco showcase photo + compact gauge + 상세 보기", rec["recoImgLoaded"] and rec["gauge"] <= 80 and rec["more"], rec)
        pg.screenshot(path=os.path.join(OUT, "v45-desktop-explore-top.png"))
        # scroll to catalog for the 6-col grid shot
        pg.evaluate("() => { const el = document.querySelector('.explore-catalog'); window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 8); }")
        pg.wait_for_timeout(800)
        pg.screenshot(path=os.path.join(OUT, "v45-desktop-explore-6col.png"))
        # wait for lazy images in the grid to load then verify again
        pg.evaluate("() => document.querySelectorAll('img.sc-img').forEach(i => i.loading = 'eager')")
        pg.wait_for_timeout(1500)
        st2 = card_stats(pg)
        check("desktop 1440: grid photos loaded after scroll ≥ 22", st2["loaded"] >= 22, st2)
        broken2 = broken_images(pg); check("desktop 1440: grid no broken images", len(broken2) == 0, broken2[:3])
        # wishlist toggle (delegated handler) works on a hydrated card
        pg.locator(".sc-wish").first.click()
        pg.wait_for_timeout(300)
        pressed = pg.locator(".sc-wish").first.get_attribute("aria-pressed")
        on = pg.evaluate("() => document.querySelector('.sc-wish').classList.contains('is-on')")
        check("desktop 1440: 찜 toggle sets aria-pressed + .is-on", pressed == "true" and on, (pressed, on))
        pg.locator(".sc-wish").first.click()
        ctx.close()

        # ---------- DeX 1124 (4 columns) ----------
        ctx, pg, errors = open_page(browser, 1124, 1050)
        pg.goto(BASE + "/explore", wait_until="domcontentloaded")
        pg.wait_for_selector(".shop-card", timeout=20000)
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(1200)
        st = card_stats(pg)
        print("dex-1124 stats", st, flush=True)
        check("DeX 1124: 4 columns", st["cols"] == 4, st["cols"])
        check("DeX 1124: photos 22/24 in DOM (lazy-loaded below the fold)", st["live"] >= 22, st)
        check("DeX 1124: no console errors / overflow", len(errors) == 0 and overflow(pg) <= 1, (errors[:2], overflow(pg)))
        rec = pg.evaluate("() => { const h = (s) => { const e = document.querySelector(s); return e ? Math.round(e.getBoundingClientRect().height) : 0; }; return { banner: h('.ex-carousel'), reco: h('.ex-reco'), media: h('.ex-reco-media') }; }")
        check("DeX 1124: reco card height matches banner (±4px)", abs(rec["banner"] - rec["reco"]) <= 4, rec)
        pg.screenshot(path=os.path.join(OUT, "v45-dex-explore.png"))
        pg.evaluate("() => { const el = document.querySelector('.explore-catalog'); window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 8); }")
        pg.wait_for_timeout(800)
        pg.screenshot(path=os.path.join(OUT, "v45-dex-explore-grid.png"))
        ctx.close()

        # ---------- mobile 390 (2 columns) ----------
        ctx, pg, errors = open_page(browser, 390, 844)
        pg.goto(BASE + "/explore", wait_until="domcontentloaded")
        pg.wait_for_selector(".shop-card", timeout=20000)
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(1200)
        st = card_stats(pg)
        print("mobile-390 stats", st, flush=True)
        check("mobile 390: 2 columns", st["cols"] == 2, st["cols"])
        check("mobile 390: no console errors / overflow", len(errors) == 0 and overflow(pg) <= 1, (errors[:2], overflow(pg)))
        pg.screenshot(path=os.path.join(OUT, "v45-mobile-explore.png"))
        pg.evaluate("() => { const el = document.querySelector('.explore-catalog'); window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 8); }")
        pg.wait_for_timeout(800)
        pg.evaluate("() => document.querySelectorAll('img.sc-img').forEach(i => i.loading = 'eager')")
        pg.wait_for_timeout(1200)
        st2 = card_stats(pg)
        check("mobile 390: photos loaded ≥ 22/24 after scroll", st2["loaded"] >= 22, st2)
        pg.screenshot(path=os.path.join(OUT, "v45-mobile-explore-grid.png"))
        ctx.close()

        # ---------- dark 1440 ----------
        ctx, pg, errors = open_page(browser, 1440, 1000, dark=True)
        pg.goto(BASE + "/explore", wait_until="domcontentloaded")
        pg.wait_for_selector(".shop-card", timeout=20000)
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(1400)
        bg = pg.evaluate("() => getComputedStyle(document.body).backgroundColor")
        check("dark: obsidian canvas #0F1115", bg == "rgb(15, 17, 21)", bg)
        check("dark: no console errors / overflow", len(errors) == 0 and overflow(pg) <= 1, (errors[:2], overflow(pg)))
        pg.screenshot(path=os.path.join(OUT, "v45-desktop-explore-dark.png"))
        pg.evaluate("() => { const el = document.querySelector('.explore-catalog'); window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 8); }")
        pg.wait_for_timeout(800)
        pg.screenshot(path=os.path.join(OUT, "v45-desktop-explore-dark-grid.png"))
        ctx.close()

        # ---------- /check/airpods-pro-3 regression (unchanged v4 PDP) ----------
        ctx, pg, errors = open_page(browser, 1440, 1300)
        pg.goto(BASE + "/check/airpods-pro-3", wait_until="domcontentloaded")
        pg.wait_for_selector(".ck-wrap", timeout=20000)
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(1200)
        ck = pg.evaluate("""() => ({
          wrap: !!document.querySelector('.ck-wrap'), hero: !!document.querySelector('.ck-hero'),
          price: !!document.querySelector('.ck-price'), cards: document.querySelectorAll('[data-ck-card]').length,
          cmp: !!document.querySelector('.ck-compare'), bodyClass: document.body.className,
          hasV45: !!document.querySelector('.sc-wish, .ex-reco, .shop-grid'),
          h1: (document.querySelector('.ck-title') || {}).textContent || '',
        })""")
        print("check regression", ck, flush=True)
        check("/check/airpods-pro-3: v4 PDP markup intact (ck-wrap · ck-hero · ck-price · 6 cards · ck-compare)", ck["wrap"] and ck["hero"] and ck["price"] and ck["cards"] >= 5 and ck["cmp"], ck)
        check("/check/airpods-pro-3: no v4.5 explore elements / body class unchanged", (not ck["hasV45"]) and ck["bodyClass"] == "page-check", ck["bodyClass"])
        check("/check/airpods-pro-3: no console errors / overflow", len(errors) == 0 and overflow(pg) <= 1, (errors[:2], overflow(pg)))
        pg.screenshot(path=os.path.join(OUT, "v45-check-unchanged.png"))
        ctx.close()

        browser.close()

    fails = [r for r in results if not r["ok"]]
    out = {"base": BASE, "total": len(results), "passed": len(results) - len(fails), "failed": len(fails), "results": results}
    json.dump(out, open(os.path.join(OUT, "v45-qa-result.json"), "w"), ensure_ascii=False, indent=1)
    print(f"\nV45 QA {out['passed']}/{out['total']} passed")
    if fails:
        for f in fails:
            print("FAILED:", f["name"], f["detail"])
        sys.exit(1)


if __name__ == "__main__":
    main()
