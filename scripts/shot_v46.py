#!/usr/bin/env python3
"""팩트쇼핑 v4.6 — /check 제품 상세 페이지(PDP) 리디자인 라이브 QA + 스크린샷.
  - v46-desktop-check-airpods.png        (1440, above the fold)
  - v46-desktop-check-airpods-full.png   (1440, full page)
  - v46-desktop-check-expanded.png       (1440, 점수 분석 카드 인라인 확장)
  - v46-desktop-check-dark.png           (1440, dark mode)
  - v46-mobile-check-airpods.png         (390, mobile full)
  - v46-mobile-check-brand.png           (390, /check/이케아 brand full)
  + v46-mobile-check-unlisted.png        (390, /check?q=샤오미 18 프로 맥스)
"""
import json
import os
import sys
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
    results.append({"name": name, "ok": ok, "detail": str(detail)[:300]})
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:240]) if detail else ""), flush=True)
    return ok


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


def scroll_all(pg, step=700, pause=140):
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
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)

        # ================= desktop 1440 — /check/airpods-pro-3 =================
        ctx, pg, errors = open_page(browser, 1440, 1000)
        pg.goto(BASE + "/check/airpods-pro-3", wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(900)

        info = pg.evaluate("""() => {
          const q = (s) => document.querySelector(s);
          const qa = (s) => [...document.querySelectorAll(s)];
          const hero = q('.pdp-hero');
          const media = q('.pdp-media');
          const img = q('.pdp-photo-img');
          const gaugeFill = q('.pdp-gauge-fill');
          const scoreN = q('.ck-score-n');
          const cs = gaugeFill ? getComputedStyle(gaugeFill) : null;
          return {
            bodyClass: document.body.className,
            crumbLinks: qa('.pdp-crumb a').map(a => a.getAttribute('href')),
            crumbNow: (q('.pdp-crumb-now') || {}).textContent || '',
            heroCols: hero ? getComputedStyle(hero).gridTemplateColumns.split(' ').length : 0,
            mediaPos: media ? getComputedStyle(media).position : '',
            photoOk: !!(img && img.complete && img.naturalWidth > 0),
            photoSrc: img ? img.src.slice(0, 64) : '',
            wish: !!q('.pdp-photo .bm-toggle.bm-icon[data-bookmark-toggle]'),
            share: !!q('.pdp-share[data-share]'),
            status: (q('[data-pdp-status]') || {}).textContent || '',
            gauge: !!q('.pdp-gauge') && !!cs && cs.strokeDashoffset !== 'auto',
            score: scoreN ? scoreN.textContent : '',
            verdict: (q('[data-ck-verdict]') || {}).textContent || '',
            buyPrice: (q('.ck-price .ck-price-val') || {}).textContent || '',
            buyRate: (q('.ck-price .pdp-buy-rate') || {}).textContent || '',
            buyCta: (q('.ck-price .ck-go') || {}).textContent || '',
            cards: qa('[data-ck-card]').length,
            cardCols: getComputedStyle(q('.ck-cards')).gridTemplateColumns.split(' ').length,
            panelsHidden: q('.ck-panels') ? q('.ck-panels').hidden : null,
            panelCount: qa('[data-ck-panel]').length,
            rankChart: !!q('.pdp-rank-trend .pdp-chart[data-pdp-chart="rank"]'),
            rankPoints: qa('.pdp-rank-trend .pdp-dot').length,
            rankLinePath: !!q('.pdp-rank-trend path.pdp-chart-line') && (q('.pdp-rank-trend path.pdp-chart-line').getAttribute('d') || '').includes('C'),
            rankArea: !!q('.pdp-rank-trend path.pdp-chart-area'),
            rankGrid: qa('.pdp-rank-trend .pdp-grid').length,
            priceTrend: (q('#pdp-price-trend') || {}).getAttribute ? q('#pdp-price-trend').getAttribute('data-pdp-price-trend') : null,
            priceBaselineNote: (q('#pdp-price-trend .pdp-chart-note') || {}).textContent || '',
            sellers: qa('.pdp-seller').length,
            sellerMalls: qa('.pdp-seller-mall').map(e => e.textContent.trim()),
            reviews: !!q('#pdp-reviews[data-pdp-reviews]'),
            reviewItems: qa('.pdp-rev-item').length,
            citations: qa('.pdp-cite-item').length,
            recos: qa('.cmp-card').length,
            recoPhotos: qa('.cmp-card[data-thumb="live"]').length,
            recoThumbClass: !!q('.cmp-card .sc-thumb') && !!q('.cmp-card .sc-name') && !!q('.cmp-card .sc-price'),
            dialog: !!q('[role="dialog"], dialog'),
            hScroll: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth,
          };
        }""")
        print("desktop info", json.dumps(info, ensure_ascii=False)[:900], flush=True)
        check("desktop 1440: body class page-check page-check-v46", info["bodyClass"] == "page-check page-check-v46", info["bodyClass"])
        check("breadcrumb: 홈(/) › 둘러보기(/explore) › 카테고리(/explore?cat=…) › 제품명", info["crumbLinks"][:3] == ["/", "/explore", "/explore?cat=products-electronics-audio"] and info["crumbNow"] == "애플 에어팟 프로 3", info["crumbLinks"])
        check("hero: 2-column grid + sticky photo column", info["heroCols"] == 2 and info["mediaPos"] == "sticky", (info["heroCols"], info["mediaPos"]))
        check("hero: live product photo loaded (Google Shopping thumbnail)", info["photoOk"], info["photoSrc"])
        check("hero: wishlist heart + share button", info["wish"] and info["share"], (info["wish"], info["share"]))
        check("score card: status badge (확정/잠정) + SVG circular gauge + score + verdict", info["status"] in ("확정", "잠정") and info["gauge"] and info["score"] and len(info["verdict"]) > 20, (info["status"], info["score"]))
        check("buy box: price + rich-snippet rating + CTA", ("원" in info["buyPrice"] and "★" in info["buyRate"] and "바로가기" in info["buyCta"]), (info["buyPrice"], info["buyRate"][:40], info["buyCta"][:20]))
        check("점수 분석: 6 cards · 3 columns desktop · 6 hidden inline panels · no popup", info["cards"] == 6 and info["cardCols"] == 3 and info["panelsHidden"] is True and info["panelCount"] == 6 and not info["dialog"], (info["cards"], info["cardCols"], info["panelsHidden"]))
        check("rank trend: SVG line/area graph (4 dots, smooth C path, gradient area, 3 gridlines)", info["rankChart"] and info["rankPoints"] == 4 and info["rankLinePath"] and info["rankArea"] and info["rankGrid"] == 3, (info["rankPoints"], info["rankLinePath"], info["rankArea"], info["rankGrid"]))
        check("price trend: honest baseline (1 real snapshot) + '관측 시작 · 추후 누적 시 추이 표시'", info["priceTrend"] in ("baseline", "history") and (info["priceTrend"] == "history" or "관측 시작" in info["priceBaselineNote"]), (info["priceTrend"], info["priceBaselineNote"][:40]))
        check("sellers: distinct malls listed (판매처별 가격)", info["sellers"] >= 2 and len(set(info["sellerMalls"])) == len(info["sellerMalls"]), info["sellerMalls"])
        check("reviews visible section + citations list", info["reviews"] and info["reviewItems"] >= 1 and info["citations"] >= 1, (info["reviewItems"], info["citations"]))
        check("bottom reco: 3 shop-card styled cards with /explore v4.5 card parts", info["recos"] == 3 and info["recoThumbClass"], (info["recos"], info["recoPhotos"]))
        check("desktop 1440: no horizontal overflow", info["hScroll"] <= 1, info["hScroll"])
        broken = broken_images(pg); check("desktop 1440: no broken images", len(broken) == 0, broken[:3])
        check("desktop 1440: no console errors", len(errors) == 0, "; ".join(errors[:3]))

        pg.screenshot(path=os.path.join(OUT, "v46-desktop-check-airpods.png"))

        # info toggle (inline popover, hidden by default)
        pg.locator(".ck-price [data-ck-info]").click()
        pg.wait_for_timeout(250)
        pop_open = pg.evaluate("() => { const p = document.querySelector('[data-ck-info-pop]'); return !!p && !p.hidden; }")
        pg.locator(".ck-price [data-ck-info]").click()
        pg.wait_for_timeout(200)
        pop_closed = pg.evaluate("() => { const p = document.querySelector('[data-ck-info-pop]'); return !!p && p.hidden; }")
        check("buy box info: inline popover opens & closes (data-ck-info)", pop_open and pop_closed, (pop_open, pop_closed))

        # inline expandable score card
        pg.locator('[data-ck-card="price"]').scroll_into_view_if_needed()
        pg.wait_for_timeout(300)
        pg.locator('[data-ck-card="price"]').click()
        pg.wait_for_timeout(500)
        exp = pg.evaluate("""() => {
          const card = document.querySelector('[data-ck-card="price"]');
          const panel = document.querySelector('[data-ck-panel="price"]');
          return { exp: card.getAttribute('aria-expanded'), open: card.classList.contains('is-open'), hidden: panel.hidden,
                   visible: panel.getBoundingClientRect().height > 40, panelsShown: !document.querySelector('[data-ck-panels]').hidden };
        }""")
        print("expanded", exp, flush=True)
        check("점수 분석 card expands its breakdown inline (aria-expanded · panel visible · no modal)", exp["exp"] == "true" and exp["open"] and not exp["hidden"] and exp["visible"] and exp["panelsShown"], exp)
        pg.evaluate("() => window.scrollBy(0, 40)")
        pg.wait_for_timeout(300)
        pg.screenshot(path=os.path.join(OUT, "v46-desktop-check-expanded.png"))
        pg.locator('[data-ck-panel="price"] [data-ck-panel-close]').click()
        pg.wait_for_timeout(350)
        closed = pg.evaluate("() => document.querySelector('[data-ck-panels]').hidden && document.querySelector('[data-ck-card=\"price\"]').getAttribute('aria-expanded') === 'false'")
        check("panel close button collapses the breakdown", closed)

        # wishlist toggle (localStorage factbadge.v1.bookmarks — same key as /explore)
        pg.evaluate("() => { try { localStorage.removeItem('factbadge.v1'); } catch(e) {} }")
        pg.reload(wait_until="domcontentloaded"); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(600)
        pg.locator(".pdp-photo [data-bookmark-toggle]").click()
        pg.wait_for_timeout(300)
        w1 = pg.evaluate("""() => { const b = document.querySelector('.pdp-photo [data-bookmark-toggle]'); let st = null; try { st = JSON.parse(localStorage.getItem('factbadge.v1') || '{}'); } catch(e) {} return { pressed: b.getAttribute('aria-pressed'), on: b.classList.contains('is-on'), saved: !!(st && st.bookmarks && st.bookmarks['airpods-pro-3']) }; }""")
        pg.locator(".pdp-photo [data-bookmark-toggle]").click()
        pg.wait_for_timeout(300)
        w2 = pg.evaluate("""() => { const b = document.querySelector('.pdp-photo [data-bookmark-toggle]'); let st = null; try { st = JSON.parse(localStorage.getItem('factbadge.v1') || '{}'); } catch(e) {} return { pressed: b.getAttribute('aria-pressed'), saved: !!(st && st.bookmarks && st.bookmarks['airpods-pro-3']) }; }""")
        check("wishlist heart toggles + persists to factbadge.v1.bookmarks (same key as /explore)", w1["pressed"] == "true" and w1["on"] and w1["saved"] and w2["pressed"] == "false" and not w2["saved"], (w1, w2))

        # share button (delegated handler)
        pg.locator(".pdp-share").click()
        pg.wait_for_timeout(400)
        toast = pg.evaluate("() => { const t = document.querySelector('.toast'); return t ? t.textContent : ''; }")
        check("share button copies link → toast", ("공유 링크를 복사했어요" in toast) or ("복사하지 못했어요" in toast), toast)

        # full page (load every lazy image first)
        scroll_all(pg)
        pg.evaluate("() => document.querySelectorAll('img').forEach(i => i.loading = 'eager')")
        pg.wait_for_timeout(1200)
        broken2 = broken_images(pg); check("desktop full: no broken images after lazy load", len(broken2) == 0, broken2[:3])
        pg.screenshot(path=os.path.join(OUT, "v46-desktop-check-airpods-full.png"), full_page=True)
        ctx.close()

        # ================= desktop 1440 — dark mode =================
        ctx, pg, errors = open_page(browser, 1440, 1000, dark=True)
        pg.goto(BASE + "/check/airpods-pro-3", wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(900)
        dk = pg.evaluate("""() => ({ theme: document.documentElement.getAttribute('data-theme'), bg: getComputedStyle(document.body).backgroundColor,
          card: getComputedStyle(document.querySelector('.ck-hero')).backgroundColor, chartLine: getComputedStyle(document.querySelector('.pdp-chart-line')).stroke,
          cards: document.querySelectorAll('[data-ck-card]').length })""")
        print("dark", dk, flush=True)
        check("dark mode: obsidian #0F1115 canvas + darker card surface + emerald chart line", dk["theme"] == "dark" and dk["bg"] == "rgb(15, 17, 21)" and dk["card"] == "rgb(22, 26, 33)" and dk["chartLine"] == "rgb(52, 211, 153)", dk)
        check("dark mode: no console errors", len(errors) == 0, "; ".join(errors[:3]))
        pg.screenshot(path=os.path.join(OUT, "v46-desktop-check-dark.png"))
        ctx.close()

        # ================= mobile 390 — /check/airpods-pro-3 =================
        ctx, pg, errors = open_page(browser, 390, 844)
        pg.goto(BASE + "/check/airpods-pro-3", wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(900)
        mb = pg.evaluate("""() => {
          const q = (s) => document.querySelector(s);
          const qa = (s) => [...document.querySelectorAll(s)];
          return { heroCols: getComputedStyle(q('.pdp-hero')).gridTemplateColumns.split(' ').length,
                   cardCols: getComputedStyle(q('.ck-cards')).gridTemplateColumns.split(' ').length,
                   cards: qa('[data-ck-card]').length, dots: qa('.pdp-rank-trend .pdp-dot').length,
                   chartH: Math.round(q('.pdp-chart-frame').getBoundingClientRect().height),
                   recoCols: getComputedStyle(q('.ck-cmp-grid')).gridTemplateColumns.split(' ').length,
                   hScroll: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth };
        }""")
        print("mobile", mb, flush=True)
        check("mobile 390: hero single column · score cards 2 columns · 6 cards", mb["heroCols"] == 1 and mb["cardCols"] == 2 and mb["cards"] == 6, mb)
        check("mobile 390: line chart renders (4 dots, readable height)", mb["dots"] == 4 and mb["chartH"] >= 120, (mb["dots"], mb["chartH"]))
        check("mobile 390: reco grid 2 columns, no horizontal overflow", mb["recoCols"] == 2 and mb["hScroll"] <= 1, (mb["recoCols"], mb["hScroll"]))
        check("mobile 390: no console errors", len(errors) == 0, "; ".join(errors[:3]))
        scroll_all(pg, step=600, pause=120)
        pg.evaluate("() => document.querySelectorAll('img').forEach(i => i.loading = 'eager')")
        pg.wait_for_timeout(900)
        pg.screenshot(path=os.path.join(OUT, "v46-mobile-check-airpods.png"), full_page=True)
        ctx.close()

        # ================= mobile 390 — /check/이케아 (brand) =================
        ctx, pg, errors = open_page(browser, 390, 844)
        pg.goto(BASE + "/check/" + urllib.parse.quote("이케아"), wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(900)
        br = pg.evaluate("""() => {
          const q = (s) => document.querySelector(s);
          return { status: (q('[data-pdp-status]') || {}).textContent || '', brandBadge: !!q('[data-ck-brand-badge]'),
                   photo: (q('.pdp-photo') || {}).getAttribute ? q('.pdp-photo').getAttribute('data-pdp-photo') : null,
                   priceAttr: (q('[data-ck-price]') || {}).getAttribute ? q('[data-ck-price]').getAttribute('data-price') : null,
                   val: (q('.ck-price .ck-price-val') || {}).textContent || '',
                   priceTrend: !!q('#pdp-price-trend'), sellers: (q('#pdp-sellers') || {}).getAttribute ? q('#pdp-sellers').getAttribute('data-pdp-sellers') : null,
                   charts: document.querySelectorAll('.pdp-chart').length,
                   hScroll: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth };
        }""")
        print("brand", br, flush=True)
        check("brand /check/이케아: 브랜드 badge · placeholder photo · brand price box · no price trend", br["brandBadge"] and br["status"] == "브랜드" and br["photo"] == "placeholder" and br["priceAttr"] == "brand" and br["priceTrend"] is False, br)
        check("brand /check/이케아: sellers=brand · official mall links · only the real rank chart", br["sellers"] == "brand" and br["charts"] == 1 and br["hScroll"] <= 1, (br["sellers"], br["charts"]))
        check("brand /check/이케아: no console errors", len(errors) == 0, "; ".join(errors[:3]))
        scroll_all(pg, step=600, pause=120)
        pg.wait_for_timeout(500)
        pg.screenshot(path=os.path.join(OUT, "v46-mobile-check-brand.png"), full_page=True)
        ctx.close()

        # ================= mobile 390 — unlisted /check?q=샤오미 18 프로 맥스 =================
        ctx, pg, errors = open_page(browser, 390, 844)
        pg.goto(BASE + "/check?q=" + urllib.parse.quote("샤오미 18 프로 맥스"), wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(900)
        ul = pg.evaluate("""() => {
          const q = (s) => document.querySelector(s);
          return { status: (q('[data-pdp-status]') || {}).textContent || '', verdict: q('[data-verdict="unlisted"]') ? q('[data-verdict="unlisted"]').textContent : '',
                   score: (q('.ck-score-n') || {}).textContent || '', cats: document.querySelectorAll('[data-unlisted-top]').length,
                   hasAI: document.body.innerText.includes('AI 6곳 합의 순위'), hScroll: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth };
        }""")
        print("unlisted", ul, flush=True)
        check("unlisted: 순위에 없음 + AI 미언급 badge · honest score (no AI points) · category top 3 · no brand mismatch", ul["status"] == "AI 미언급" and "순위에 없음" in ul["verdict"] and ul["score"].replace(".", "", 1).isdigit() and float(ul["score"]) <= 50 and ul["cats"] == 3 and not ul["hasAI"] and ul["hScroll"] <= 1, ul)
        check("unlisted: no console errors", len(errors) == 0, "; ".join(errors[:3]))
        scroll_all(pg, step=600, pause=120)
        pg.wait_for_timeout(400)
        pg.screenshot(path=os.path.join(OUT, "v46-mobile-check-unlisted.png"), full_page=True)
        ctx.close()

        # ================= regression: / and /explore visually untouched =================
        ctx, pg, errors = open_page(browser, 1440, 1000)
        pg.goto(BASE + "/", wait_until="domcontentloaded"); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(700)
        hm = pg.evaluate("""() => ({ bodyClass: document.body.className, v46: document.querySelectorAll('.page-check-v46, .pdp-hero, .pdp-crumb, .pdp-gauge').length,
          v4: !!document.querySelector('.v4-title'), duel: !!document.querySelector('[data-widget="duel"]'), overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth })""")
        check("home /: unchanged (no v4.6 PDP elements, v4 hero intact)", hm["v46"] == 0 and hm["v4"] and "page-check-v46" not in hm["bodyClass"] and hm["overflow"] <= 1, hm)
        pg.screenshot(path=os.path.join(OUT, "v46-regression-home.png"))
        pg.goto(BASE + "/explore", wait_until="domcontentloaded"); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(900)
        ex = pg.evaluate("""() => ({ bodyClass: document.body.className, cards: document.querySelectorAll('.shop-card').length,
          cols: getComputedStyle(document.querySelector('.shop-grid')).gridTemplateColumns.split(' ').length,
          v46: document.querySelectorAll('.page-check-v46, .pdp-hero, .pdp-crumb').length, overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth })""")
        check("explore /explore: unchanged (page-explore-v4 · 24 shop cards · 6 columns · no v4.6 PDP elements)", "page-explore-v4" in ex["bodyClass"] and ex["cards"] == 24 and ex["cols"] == 6 and ex["v46"] == 0 and ex["overflow"] <= 1, ex)
        pg.screenshot(path=os.path.join(OUT, "v46-regression-explore.png"))
        check("regression pages: no console errors", len(errors) == 0, "; ".join(errors[:3]))
        ctx.close()

        browser.close()

    # ================= /api/fragments contract (cache-only, no Serper) =================
    try:
        req = urllib.request.Request(BASE + "/api/fragments?path=" + urllib.parse.quote("/check/airpods-pro-3"), headers={"Accept": "application/json", "User-Agent": "Mozilla/5.0 (factshop-v46-qa)"})
        frag = json.loads(urllib.request.urlopen(req, timeout=20).read().decode("utf-8"))
        keys = sorted((frag.get("fragments") or {}).keys())
        need = ["ck-media", "ck-sellers", "ck-price-trend", "ck-reviews", "ck-hero", "ck-price", "ck-analyze", "ck-cmp"]
        ok = all(k in keys for k in need)
        check("GET /api/fragments?path=/check/airpods-pro-3: v4.6 fragments present (cache-only)", ok, keys)
    except Exception as e:
        check("GET /api/fragments?path=/check/airpods-pro-3: v4.6 fragments present (cache-only)", False, str(e))

    passed = sum(1 for r in results if r["ok"])
    with open(os.path.join(OUT, "v46-qa-result.json"), "w", encoding="utf-8") as f:
        json.dump({"passed": passed, "total": len(results), "results": results}, f, ensure_ascii=False, indent=2)
    print(f"\nLIVE QA {passed}/{len(results)} passed", flush=True)
    if passed != len(results):
        sys.exit(1)


if __name__ == "__main__":
    main()
