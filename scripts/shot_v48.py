#!/usr/bin/env python3
"""팩트쇼핑 v4.8 — 가격 변동 이력 자동 누적(KV)·점검 수정 라이브 QA + 스크린샷.
  - qa-shots/v48-desktop-home.png
  - qa-shots/v48-desktop-explore.png
  - qa-shots/v48-desktop-check-airpods.png
  - qa-shots/v48-desktop-check-expanded.png
  - qa-shots/v48-mobile-check-brand.png
  (검증: 스크롤 리빌 no-stuck-opacity · 가로 오버플로 0 · 계산된 animation/transition ·
   게이지 스윕+카운트업 · SVG 드로우 · 아코디언 펼침/접힘 · 찜 하트 토글 · 오늘의 비교 ·
   reduced-motion 최종 상태 · 모바일 브랜드 대체 1위 줄바꿈 · HTML 캐시 hit TTFB)
"""
import json
import os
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


def overflow(pg):
    return pg.evaluate("() => Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0) - window.innerWidth")


def broken_images(pg):
    return pg.evaluate("() => Array.from(document.images).filter(i => i.complete && i.naturalWidth === 0).map(i => i.currentSrc || i.src)")


def open_page(browser, w, h, dark=False, reduce=False):
    opts = {"viewport": {"width": w, "height": h}, "device_scale_factor": 1, "locale": "ko-KR"}
    if reduce:
        opts["reduced_motion"] = "reduce"
    ctx = browser.new_context(**opts)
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


def scroll_all(pg, step=600, pause=150):
    h = pg.evaluate("() => document.body.scrollHeight")
    y = 0
    while y < h:
        pg.evaluate("(y) => window.scrollTo(0, y)", y)
        pg.wait_for_timeout(pause)
        y += step
        h = pg.evaluate("() => document.body.scrollHeight")
    pg.evaluate("() => window.scrollTo(0, 0)")
    pg.wait_for_timeout(500)


def reveal_state(pg):
    return pg.evaluate("""() => {
      const all = [...document.querySelectorAll('[data-fb-reveal]')];
      const pending = all.filter(e => !e.hasAttribute('data-fb-done'));
      const faded = all.filter(e => e.hasAttribute('data-fb-done') && parseFloat(getComputedStyle(e).opacity) < 0.99);
      return { total: all.length, pending: pending.length, faded: faded.length,
               pendingNames: pending.slice(0, 6).map(e => (e.className || e.tagName).toString().slice(0, 48)),
               fadedNames: faded.slice(0, 6).map(e => (e.className || e.tagName).toString().slice(0, 48)) };
    }""")


def settle_reveals(pg):
    """Scroll through the page, let reveals finish; re-scroll if a late hydration fragment swapped nodes in."""
    scroll_all(pg)
    pg.wait_for_timeout(700)
    rs = reveal_state(pg)
    if rs["pending"]:
        scroll_all(pg)
        pg.wait_for_timeout(1100)
        rs = reveal_state(pg)
    return rs


def ttfb_once(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (factshop-v48-qa)"})
    t0 = time.perf_counter()
    r = urllib.request.urlopen(req, timeout=25)
    body = r.read()
    dt = time.perf_counter() - t0
    return dt, r.headers.get("X-FB-Html-Cache"), r.status, len(body)


def main():
    # ================= HTTP: warm HTML cache hit TTFB =================
    for path in ["/", "/explore", "/check/airpods-pro-3"]:
        url = BASE + path
        try:
            ttfb_once(url)  # warm
            time.sleep(0.4)
            samples = [ttfb_once(url) for _ in range(3)]
            hits = [s for s in samples if s[1] == "hit"]
            best = min((s[0] for s in hits), default=min(s[0] for s in samples))
            check(f"TTFB {path}: HTML cache hit under 80ms", bool(hits) and best * 1000 < 80,
                  f"cache={samples[0][1]} best={best * 1000:.1f}ms bytes={samples[0][3]} samples={[round(s[0] * 1000, 1) for s in samples]}")
        except Exception as e:
            check(f"TTFB {path}: HTML cache hit under 80ms", False, str(e))
    try:
        h = json.loads(urllib.request.urlopen(urllib.request.Request(BASE + "/api/health?cb=" + str(int(time.time())), headers={"User-Agent": "factshop-v48-qa"}), timeout=20).read().decode("utf-8"))
        check("live /api/health version = 4.8.0", h.get("version") == "4.8.0", h.get("version"))
    except Exception as e:
        check("live /api/health version = 4.8.0", False, str(e))


    # ================= v4.8: price history KV + bug-fix live checks =================
    import urllib.parse as _up

    def http_get(path, timeout=25):
        req = urllib.request.Request(BASE + path, headers={"User-Agent": "Mozilla/5.0 (factshop-v48-qa)"})
        r = urllib.request.urlopen(req, timeout=timeout)
        return r.status, r.read().decode("utf-8", "replace"), r.headers

    def http_json(path):
        st, body, _ = http_get(path)
        return st, json.loads(body)

    try:
        st, h = http_json("/api/health?cb=" + str(int(time.time())))
        ph = (h.get("price") or {}).get("history") or {}
        check("v4.8 health: price.history = KV · pricehist:v1 · daily KST · 60-day cap · same-day dedupe",
              h.get("version") == "4.8.0" and ph.get("enabled") is True and ph.get("storage") == "kv" and str(ph.get("key_prefix", "")).startswith("pricehist:")
              and ph.get("daily") is True and ph.get("timezone") == "Asia/Seoul" and ph.get("max_days") == 60 and ph.get("same_day_dedupe") is True,
              ph)
    except Exception as e:
        check("v4.8 health: price.history config", False, str(e))

    try:
        st, p1 = http_json("/api/price?q=" + _up.quote("애플 에어팟 프로 3") + "&cb=" + str(int(time.time())))
        hist = p1.get("history")
        check("v4.8 /api/price: live matched price returns history[{date, price, store}] with today's KST snapshot",
              p1.get("matched") is True and p1.get("amount", 0) > 0 and isinstance(hist, list) and len(hist) >= 1
              and set(hist[-1].keys()) >= {"date", "price", "store"} and hist[-1]["price"] == p1.get("amount")
              and len(hist[-1]["date"]) == 10 and hist[-1]["date"] >= "2026-12-26",
              (p1.get("amount"), hist))
        st, p2 = http_json("/api/price?q=" + _up.quote("애플 에어팟 프로 3") + "&cb2=" + str(int(time.time())))
        h2 = p2.get("history") or []
        today = [x for x in h2 if hist and x.get("date") == hist[-1]["date"]]
        check("v4.8 /api/price second call same day: still exactly one snapshot for today (same-day dedupe)",
              len(h2) == len(hist) and len(today) == 1, (len(hist), len(h2)))
    except Exception as e:
        check("v4.8 /api/price history array", False, str(e))

    try:
        st, br = http_json("/api/price?q=" + _up.quote("이케아") + "&cb=" + str(int(time.time())))
        check("v4.8 /api/price brand (이케아): isBrand, no lowest price, history [] (never recorded)", br.get("isBrand") is True and br.get("matched") is False and br.get("history") == [], br.get("history"))
    except Exception as e:
        check("v4.8 /api/price brand history", False, str(e))

    try:
        st, html_ck, _ = http_get("/check/airpods-pro-3?cb=" + str(int(time.time())))
        check("v4.8 /check/airpods-pro-3 SSR: 1 recorded day → honest baseline chart (관측 시작 · 추후 누적 시 추이 표시), no invented curve",
              'data-pdp-price-trend="baseline"' in html_ck and "관측 시작 · 추후 누적 시 추이 표시" in html_ck and 'data-price-history-facts' not in html_ck and 'data-pdp-chart-points="1"' in html_ck,
              "baseline" if 'data-pdp-price-trend="baseline"' in html_ck else "other")
        check("v4.8 /check/airpods-pro-3 SSR: product photo carries data-fb-mono fallback letter + no hidden duplicate placeholder markup",
              'class="pdp-photo-img"' in html_ck and 'data-fb-mono="애"' in html_ck and 'data-img-fb hidden' not in html_ck)
        st, frag_s, _ = http_get("/api/fragments?path=" + _up.quote("/check/airpods-pro-3") + "&cb=" + str(int(time.time())))
        frag = json.loads(frag_s)
        pt = (frag.get("fragments") or {}).get("ck-price-trend", "")
        check("v4.8 /api/fragments ck-price-trend: same baseline builder as SSR (history attached for the product)",
              'data-pdp-price-trend="baseline"' in pt and 'data-frag="ck-price-trend"' in pt and "관측 시작" in pt, pt[:120])
    except Exception as e:
        check("v4.8 /check SSR price trend / fragments", False, str(e))

    try:
        st, html_bang, _ = http_get("/explore?q=" + _up.quote("!!!") + "&cb=" + str(int(time.time())))
        check("v4.8 fix /explore?q=!!!: 0 results + honest empty state instead of 983 products",
              st == 200 and "data-total-count>0개<" in html_bang and "‘!!!’와 일치하는 제품을 찾지 못했어요" in html_bang and "data-total-count>983개<" not in html_bang)
        st, html_jamo, _ = http_get("/explore?q=" + _up.quote("ㅁㄴㅇㄹ") + "&cb=" + str(int(time.time())))
        check("v4.8 fix /explore?q=ㅁㄴㅇㄹ (jamo-only): 0 results", st == 200 and "data-total-count>0개<" in html_jamo)
        st, html_norm, _ = http_get("/explore?q=" + _up.quote("에어팟") + "&cb=" + str(int(time.time())))
        check("v4.8 regression /explore?q=에어팟: normal search still filters (>=1 result)", "data-total-count>0개<" not in html_norm and "검색 결과" in html_norm)
        st, html_empty, _ = http_get("/check?q=" + _up.quote("무료배송") + "&cb=" + str(int(time.time())))
        check("v4.8 fix /check?q=무료배송 (cleanQuery empty): clean title '검색어가 비어 있어요 | 팩트쇼핑', no ‘’, 순위에 없음",
              "<title>검색어가 비어 있어요 | 팩트쇼핑</title>" in html_empty and "‘’" not in html_empty and "검색어가 비어 있어요.</h1>" in html_empty)
    except Exception as e:
        check("v4.8 explore / check fixes", False, str(e))

    with sync_playwright() as p:
        # image error fallback in the browser (explore card photo forced to fail → monogram placeholder replaces it)
        ctx, pg, errors = open_page(p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV), 1440, 1000)
        pg.goto(BASE + "/explore", wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(900)
        pg.locator(".shop-card .sc-img").first.scroll_into_view_if_needed()
        pg.wait_for_timeout(300)
        fb = pg.evaluate("""() => {
          const img = document.querySelector('.shop-card .sc-img');
          if (!img) return { skipped: true };
          const mono = img.getAttribute('data-fb-mono');
          img.src = '/__missing__.png';
          return { mono, slug: img.closest('.shop-card').getAttribute('data-item') };
        }""")
        pg.wait_for_timeout(900)
        fb2 = pg.evaluate("""(slug) => {
          const card = document.querySelector('.shop-card[data-item="' + slug + '"]');
          const ph = card.querySelector('.sc-ph.img-fb-mono');
          return { hasPh: !!ph, text: ph ? ph.textContent : '', thumb: card.getAttribute('data-thumb'),
                   brokenImgs: [...card.querySelectorAll('img')].filter(i => i.complete && i.naturalWidth === 0).length };
        }""", fb.get("slug") or "")
        print("explore img fallback", fb, fb2, flush=True)
        check("v4.8 image fallback (explore card): a failed thumbnail becomes the monogram placeholder (.sc-ph.img-fb-mono) — no broken-image icon left",
              bool(fb) and not fb.get("skipped") and fb2["hasPh"] and fb2["text"] == fb.get("mono") and fb2["thumb"] == "placeholder" and fb2["brokenImgs"] == 0, (fb, fb2))
        induced = [e for e in errors if "404" not in e]  # the forced /__missing__.png 404 is intentional
        check("v4.8 image fallback: no console errors besides the forced 404 thumbnail", len(induced) == 0 and len(errors) >= 1, "; ".join(errors[:3]))
        ctx.close()

    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)

        # ================= desktop 1440 — / (home) =================
        ctx, pg, errors = open_page(browser, 1440, 1000)
        pg.goto(BASE + "/", wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(1000)
        home = pg.evaluate("""() => {
          const q = (s) => document.querySelector(s);
          const cs = (el) => el ? getComputedStyle(el) : null;
          const root = getComputedStyle(document.documentElement);
          const title = q('.v4-title'); const card = q('.vw-card'); const side = q('.dc-side');
          return {
            fbAnim: document.documentElement.classList.contains('fb-anim'),
            tokens: [root.getPropertyValue('--ease-flow').trim(), root.getPropertyValue('--dur-fast').trim(), root.getPropertyValue('--dur-med').trim(), root.getPropertyValue('--dur-draw').trim(), root.getPropertyValue('--stagger').trim()],
            revealTotal: document.querySelectorAll('[data-fb-reveal]').length,
            titleDone: title && title.hasAttribute('data-fb-done'), titleOpacity: title ? cs(title).opacity : '',
            heroStagger: !!q('.v4-hero-in[data-fb-stagger]'),
            widgetsStagger: !!q('.v4-widgets[data-fb-stagger]'),
            cardTransition: card ? cs(card).transition : '',
            sideTransition: side ? cs(side).transition : '',
            v4go: q('.v4-go') ? cs(q('.v4-go')).transition : '',
            overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth,
          };
        }""")
        print("home", json.dumps(home, ensure_ascii=False)[:900], flush=True)
        check("home: html.fb-anim + shared motion tokens (ease-flow / 240·420·650ms / 55ms stagger)",
              home["fbAnim"] and home["tokens"] == ["cubic-bezier(0.22, 1, 0.36, 1)", "240ms", "420ms", "650ms", "55ms"], home["tokens"])
        check("home: hero title reveals immediately above-the-fold (done, opacity 1) + hero/widgets stagger groups",
              home["titleDone"] and home["titleOpacity"] == "1" and home["heroStagger"] and home["widgetsStagger"] and home["revealTotal"] >= 6,
              (home["titleDone"], home["titleOpacity"], home["revealTotal"]))
        check("home: widget card + duel side transitions computed with ease-flow (no idle animation)",
              "0.42s" in home["cardTransition"] and "cubic-bezier(0.22, 1, 0.36, 1)" in home["cardTransition"] and "0.42s" in home["sideTransition"], home["cardTransition"][:120])
        check("home 1440: no horizontal overflow", home["overflow"] <= 1, home["overflow"])
        pg.screenshot(path=os.path.join(OUT, "v48-desktop-home.png"))

        # 오늘의 비교: predict → reveal (spring/crossfade)
        pg.evaluate("() => { try { localStorage.removeItem('factbadge.duel.v1'); } catch(e) {} }")
        pg.reload(wait_until="domcontentloaded"); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(800)
        before = pg.evaluate("""() => ({ rev: document.querySelector('.duel-cmp')?.classList.contains('is-revealed'),
          q: getComputedStyle(document.querySelector('.dc-q')).opacity, n: getComputedStyle(document.querySelector('.dc-n')).opacity,
          hint: !document.querySelector('[data-dc-hint]').hidden })""")
        pg.locator('.dc-side').first.click()
        pg.wait_for_timeout(120)
        anim = pg.evaluate("""() => [...document.querySelectorAll('.duel-cmp.is-revealed .dc-side.is-picked, .duel-cmp.is-revealed .dc-side.is-winner .dc-n, .duel-cmp.is-revealed .dc-flag')].map(e => ({ c: e.className.slice(0, 28), a: getComputedStyle(e).animationName, d: getComputedStyle(e).animationDuration }))""")
        pg.wait_for_timeout(900)
        after = pg.evaluate("""() => { const box = document.querySelector('.duel-cmp'); const sides = [...box.querySelectorAll('.dc-side')];
          const picked = box.querySelector('.dc-side.is-picked'); const q = getComputedStyle(box.querySelector('.dc-q')); const n = getComputedStyle(picked ? picked.querySelector('.dc-n') : box.querySelector('.dc-n'));
          const win = box.querySelector('.dc-side.is-winner .dc-win');
          let saved = null; try { saved = JSON.parse(localStorage.getItem('factbadge.duel.v1') || 'null'); } catch(e) {}
          return { rev: box.classList.contains('is-revealed'), pickedN: box.querySelectorAll('.dc-side.is-picked').length,
            q: q.opacity, n: n.opacity, hintHidden: document.querySelector('[data-dc-hint]').hidden,
            winShown: win ? getComputedStyle(win).display : 'none', saved: !!(saved && saved.choice) }; }""")
        print("duel", before, anim, after, flush=True)
        check("home 오늘의 비교: hidden ? → click → revealed with spring score/flag animations",
              (not before["rev"]) and before["hint"] and after["rev"] and after["pickedN"] == 1 and after["q"] == "0" and after["n"] == "1" and after["hintHidden"] and after["saved"]
              and any(a["a"] == "fbPickPop" for a in anim) and any(a["a"] == "fbScorePop" for a in anim),
              (before["rev"], after["q"], after["n"], [a["a"] for a in anim]))
        rs = settle_reveals(pg)
        print("home reveal after scroll", rs, flush=True)
        check("home: every [data-fb-reveal] finished revealing (none stuck at opacity 0) + none faded", rs["pending"] == 0 and rs["faded"] == 0, rs)
        check("home: no console errors", len(errors) == 0, "; ".join(errors[:3]))
        ctx.close()

        # ================= desktop 1440 — /explore =================
        ctx, pg, errors = open_page(browser, 1440, 1000)
        pg.goto(BASE + "/explore", wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(1400)
        ex = pg.evaluate("""() => {
          const q = (s) => document.querySelector(s); const qa = (s) => [...document.querySelectorAll(s)];
          const cs = (el) => el ? getComputedStyle(el) : null;
          const g = q('.ex-gauge-fill'); const gcs = cs(g); const num = q('.ex-gauge-num');
          const card = q('.shop-card'); const rec = q('.ex-reco'); const cat = q('.ex-cat-ic'); const wish = q('.sc-wish');
          return {
            fbAnim: document.documentElement.classList.contains('fb-anim'),
            cols: getComputedStyle(q('.shop-grid')).gridTemplateColumns.split(' ').length,
            cards: qa('.shop-card').length,
            gaugeAnim: gcs ? [gcs.animationName, gcs.animationDuration, gcs.animationTimingFunction] : null,
            gaugeP: g ? g.style.getPropertyValue('--p') : '',
            countDone: num ? num.getAttribute('data-fb-count-done') : null,
            scoreText: num ? num.textContent.trim() : '',
            cardTransition: cs(card) ? cs(card).transition : '',
            recoTransition: cs(rec) ? cs(rec).transition : '',
            catTransition: cs(cat) ? cs(cat).transition : '',
            wishTransition: cs(wish) ? cs(wish).transition : '',
            cardsReveal: qa('.shop-card[data-fb-reveal]').length,
            stagger: !!q('.shop-grid[data-fb-stagger]') && !!q('.ex-rank-grid[data-fb-stagger]') && !!q('.ex-cats') && !!q('.ex-rank[data-fb-reveal]') && !!q('.explore-catalog[data-fb-reveal]'),
            overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth,
          };
        }""")
        print("explore", json.dumps(ex, ensure_ascii=False)[:1000], flush=True)
        check("explore: 6-col catalog · reveal/stagger hooks present on sections, rank and 24 shop cards",
              ex["fbAnim"] and ex["cols"] == 6 and ex["cards"] == 24 and ex["cardsReveal"] == 24 and ex["stagger"], (ex["cols"], ex["cardsReveal"], ex["stagger"]))
        check("explore: featured gauge sweeps in 650ms cubic-bezier(0.22,1,0.36,1) + count-up target done",
              ex["gaugeAnim"] == ["ex-gauge-fill", "0.65s", "cubic-bezier(0.22, 1, 0.36, 1)"] and ex["countDone"] == "1" and ex["scoreText"] != "-",
              (ex["gaugeAnim"], ex["countDone"], ex["scoreText"]))
        check("explore: computed transitions (card 420ms · reco · category circle spring · heart 240ms)",
              "0.42s" in ex["cardTransition"] and "0.42s" in ex["recoTransition"] and "0.24s" in ex["wishTransition"] and "cubic-bezier(0.34, 1.56, 0.64, 1)" in ex["catTransition"],
              (ex["cardTransition"][:70], ex["recoTransition"][:70], ex["catTransition"][:70]))
        check("explore 1440: no horizontal overflow", ex["overflow"] <= 1, ex["overflow"])
        pg.screenshot(path=os.path.join(OUT, "v48-desktop-explore.png"))

        # hover lift + soft image scale 1.03
        pg.locator('.shop-card').first.hover()
        pg.wait_for_timeout(650)
        hov = pg.evaluate("""() => { const c = document.querySelector('.shop-card'); const img = c.querySelector('.sc-img, .sc-ph-ic');
          return { card: getComputedStyle(c).transform, img: img ? getComputedStyle(img).transform : '' }; }""")
        print("explore hover", hov, flush=True)
        import re as _re
        mm = _re.search(r"matrix\(([^)]+)\)", hov["card"] or "")
        mvals = [float(x) for x in mm.group(1).split(",")] if mm else []
        lifted = bool(mvals) and mvals[5] <= -2.5
        check("explore: shop card hover lift (translateY -3px) + image scale ~1.03", lifted and ("1.03" in hov["img"]), hov)
        pg.mouse.move(10, 10)

        # wishlist heart toggle → is-on + is-pop spring + localStorage
        pg.evaluate("() => { try { localStorage.removeItem('factbadge.v1'); } catch(e) {} }")
        pg.locator('.shop-card .sc-wish').first.scroll_into_view_if_needed()
        pg.wait_for_timeout(700)
        pg.locator('.shop-card .sc-wish').first.click()
        pg.wait_for_timeout(150)
        w1 = pg.evaluate("""() => { const b = document.querySelector('.shop-card .sc-wish'); const ic = b.querySelector('.bm-ic-on .ic');
          let st = null; try { st = JSON.parse(localStorage.getItem('factbadge.v1') || '{}'); } catch(e) {}
          const slug = b.getAttribute('data-bm-slug');
          return { on: b.classList.contains('is-on'), pop: b.classList.contains('is-pop'), pressed: b.getAttribute('aria-pressed'),
                   anim: ic ? [getComputedStyle(ic).animationName, getComputedStyle(ic).animationDuration] : null,
                   saved: !!(st && st.bookmarks && st.bookmarks[slug]) }; }""")
        pg.wait_for_timeout(700)
        w1b = pg.evaluate("() => { const b = document.querySelector('.shop-card .sc-wish'); return { on: b.classList.contains('is-on'), pop: b.classList.contains('is-pop') }; }")
        pg.locator('.shop-card .sc-wish').first.click()
        pg.wait_for_timeout(250)
        w2 = pg.evaluate("""() => { const b = document.querySelector('.shop-card .sc-wish'); let st = null; try { st = JSON.parse(localStorage.getItem('factbadge.v1') || '{}'); } catch(e) {}
          const slug = b.getAttribute('data-bm-slug');
          return { on: b.classList.contains('is-on'), pressed: b.getAttribute('aria-pressed'), saved: !!(st && st.bookmarks && st.bookmarks[slug]) }; }""")
        print("wish", w1, w1b, w2, flush=True)
        check("explore wishlist heart: toggle on → is-on + is-pop spring animation (fbHeartPop 420ms) + saved",
              w1["on"] and w1["pop"] and w1["pressed"] == "true" and w1["saved"] and w1["anim"] == ["fbHeartPop", "0.42s"], w1)
        check("explore wishlist heart: pop class clears after animation, second tap un-saves", (not w1b["pop"]) and w1b["on"] and (not w2["on"]) and w2["pressed"] == "false" and not w2["saved"], (w1b, w2))

        rs = settle_reveals(pg)
        print("explore reveal after scroll", rs, flush=True)
        check("explore: every [data-fb-reveal] finished revealing (none stuck at opacity 0)", rs["pending"] == 0 and rs["faded"] == 0, rs)
        broken = broken_images(pg)
        check("explore: no broken images", len(broken) == 0, broken[:3])
        check("explore: no console errors", len(errors) == 0, "; ".join(errors[:3]))
        ctx.close()

        # ================= desktop 1440 — /check/airpods-pro-3 =================
        ctx, pg, errors = open_page(browser, 1440, 1000)
        pg.goto(BASE + "/check/airpods-pro-3", wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(1400)
        ck = pg.evaluate("""() => {
          const q = (s) => document.querySelector(s); const qa = (s) => [...document.querySelectorAll(s)];
          const cs = (el) => el ? getComputedStyle(el) : null;
          const gf = q('.pdp-gauge-fill'); const g = cs(gf); const num = q('.pdp-gauge-num');
          const line = q('.pdp-rank-trend .pdp-chart-line'); const area = q('.pdp-rank-trend .pdp-chart-area');
          const dots = qa('.pdp-rank-trend .pdp-dot'); const spark = q('.ck-spark-line'); const circles = qa('.ck-spark circle');
          const hero = q('.pdp-hero');
          return {
            fbAnim: document.documentElement.classList.contains('fb-anim'),
            gaugeAnim: g ? [g.animationName, g.animationDuration, g.animationTimingFunction, g.strokeDashoffset] : null,
            gaugeP: gf ? gf.style.getPropertyValue('--p') : '',
            countDone: num ? num.getAttribute('data-fb-count-done') : null,
            score: num ? num.textContent.trim() : '',
            lineAnim: cs(line) ? [cs(line).animationName, cs(line).animationDuration, cs(line).strokeDashoffset, cs(line).strokeDasharray] : null,
            lineCleared: !!(line && line.style.strokeDasharray === "none"), sparkCleared: !!(spark && spark.style.strokeDasharray === "none"),
            lineLen: (line && line.style.getPropertyValue("--fb-len")) || "", sparkLen: (spark && spark.style.getPropertyValue("--fb-len")) || "",
            areaOpacity: area ? cs(area).opacity : null,
            dotAnim: dots.map(d => [cs(d).animationName, cs(d).animationDelay, cs(d).opacity]),
            sparkAnim: spark ? [cs(spark).animationName, cs(spark).animationDuration, cs(spark).strokeDashoffset] : null,
            sparkDots: circles.map(c => [cs(c).animationName, cs(c).animationDelay, cs(c).opacity]),
            heroDone: hero && hero.hasAttribute('data-fb-done'),
            heroOpacity: hero ? cs(hero).opacity : '',
            sectionReveal: qa('.pdp-sec[data-fb-reveal], .ck-detail[data-fb-reveal], .sec-next[data-fb-reveal], .ck-compare[data-fb-reveal], .ck-analyze[data-fb-reveal], .cmp-card[data-fb-reveal]').length,
            overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth,
          };
        }""")
        print("check", json.dumps(ck, ensure_ascii=False)[:1300], flush=True)
        check("check: html.fb-anim + hero reveal done (opacity 1) + section/card reveal hooks",
              ck["fbAnim"] and ck["heroDone"] and ck["heroOpacity"] == "1" and ck["sectionReveal"] >= 10, (ck["heroDone"], ck["sectionReveal"]))
        check("check: circular gauge swept in 650ms ease-out and finished at final dashoffset + score count-up done",
              ck["gaugeAnim"] and ck["gaugeAnim"][0] == "pdpGauge" and ck["gaugeAnim"][1] == "0.65s" and ck["gaugeAnim"][2] == "cubic-bezier(0.22, 1, 0.36, 1)" and ck["countDone"] == "1" and ck["score"] not in ("", "-")
              and abs(float(ck["gaugeAnim"][3].replace("px", "")) - 276.46 * (1 - float(ck["gaugeP"]))) < 2.5,
              (ck["gaugeAnim"], ck["countDone"], ck["score"], ck["gaugeP"]))
        check("check: rank line draws in (pdpLineDraw 650ms, final dashoffset 0) + area faded in + 4 dots stagger",
              ck["lineAnim"] and ck["lineAnim"][0] == "pdpLineDraw" and ck["lineAnim"][1] == "0.65s" and float(ck["lineAnim"][2].replace("px", "")) < 0.5
              and ck["lineCleared"] and ck["lineLen"].endswith("px") and float(ck["lineLen"][:-2]) > 640
              and float(ck["areaOpacity"]) > 0.98 and len(ck["dotAnim"]) == 4 and all(d[0] == "pdpDotIn" and d[2] == "1" for d in ck["dotAnim"])
              and len({d[1] for d in ck["dotAnim"]}) == 4, (ck["lineAnim"], ck["lineCleared"], ck["lineLen"], ck["areaOpacity"], ck["dotAnim"]))
        check("check: stability sparkline draws in (pdpLineDraw 650ms, final dashoffset 0) + circles stagger",
              ck["sparkAnim"] and ck["sparkAnim"][0] == "pdpLineDraw" and ck["sparkAnim"][1] == "0.65s" and float(ck["sparkAnim"][2].replace("px", "")) < 0.5
              and ck["sparkCleared"] and ck["sparkLen"].endswith("px") and float(ck["sparkLen"][:-2]) > 130
              and len(ck["sparkDots"]) >= 2 and all(c[0] == "pdpDotIn" and c[2] == "1" for c in ck["sparkDots"]) and len({c[1] for c in ck["sparkDots"]}) == len(ck["sparkDots"]),
              (ck["sparkAnim"], ck["sparkCleared"], ck["sparkLen"], ck["sparkDots"]))
        check("check 1440: no horizontal overflow", ck["overflow"] <= 1, ck["overflow"])
        pg.screenshot(path=os.path.join(OUT, "v48-desktop-check.png"))

        # inline score-card accordion expand → collapse
        pg.locator('[data-ck-card="price"]').scroll_into_view_if_needed()
        pg.wait_for_timeout(600)
        pg.locator('[data-ck-card="price"]').click()
        pg.wait_for_timeout(120)
        mid = pg.evaluate("""() => { const p = document.querySelector('[data-ck-panel="price"]'); const clip = p.querySelector('.ck-panel-clip');
          return { hidden: p.hidden, open: p.classList.contains('is-open'), rows: getComputedStyle(clip).gridTemplateRows, trans: getComputedStyle(clip).transitionProperty + ' ' + getComputedStyle(clip).transitionDuration,
                   chev: getComputedStyle(document.querySelector('[data-ck-card="price"] .ck-chev')).transform, exp: document.querySelector('[data-ck-card="price"]').getAttribute('aria-expanded') }; }""")
        pg.wait_for_timeout(700)
        exp = pg.evaluate("""() => { const card = document.querySelector('[data-ck-card="price"]'); const p = document.querySelector('[data-ck-panel="price"]'); const clip = p.querySelector('.ck-panel-clip'); const inner = p.querySelector('.ck-panel-in');
          return { exp: card.getAttribute('aria-expanded'), open: card.classList.contains('is-open'), hidden: p.hidden, h: Math.round(p.getBoundingClientRect().height),
                   rows: getComputedStyle(clip).gridTemplateRows, innerOpacity: getComputedStyle(inner).opacity, chev: getComputedStyle(card.querySelector('.ck-chev')).transform, panelsShown: !document.querySelector('[data-ck-panels]').hidden }; }""")
        print("accordion open", mid, exp, flush=True)
        check("check 점수 분석: click → inline panel expands smoothly (grid-template-rows 0fr→1fr 420ms, chevron rotates 180°, aria-expanded true)",
              (not mid["hidden"]) and mid["open"] and mid["exp"] == "true" and "grid-template-rows" in mid["trans"] and "0.42s" in mid["trans"]
              and mid["chev"] not in ("none", "matrix(1, 0, 0, 1, 0, 0)")
              and exp["exp"] == "true" and exp["open"] and (not exp["hidden"]) and exp["h"] > 40 and exp["innerOpacity"] == "1" and exp["panelsShown"]
              and exp["chev"].startswith("matrix(-1"),
              (mid["trans"], mid["chev"], exp["chev"], exp["h"]))
        pg.evaluate("() => window.scrollBy(0, 40)")
        pg.wait_for_timeout(300)
        pg.screenshot(path=os.path.join(OUT, "v48-desktop-check-expanded.png"))
        pg.locator('[data-ck-panel="price"] [data-ck-panel-close]').click()
        pg.wait_for_timeout(90)
        closing = pg.evaluate("""() => { const box = document.querySelector('[data-ck-panels]'); const p = document.querySelector('[data-ck-panel="price"]');
          return { closing: box.classList.contains('is-closing'), open: p.classList.contains('is-open'), hidden: p.hidden, aria: document.querySelector('[data-ck-card="price"]').getAttribute('aria-expanded') }; }""")
        pg.wait_for_timeout(500)
        closed = pg.evaluate("""() => { const box = document.querySelector('[data-ck-panels]'); const p = document.querySelector('[data-ck-panel="price"]'); const card = document.querySelector('[data-ck-card="price"]');
          return { boxHidden: box.hidden, hidden: p.hidden, aria: card.getAttribute('aria-expanded'), open: card.classList.contains('is-open'), closing: box.classList.contains('is-closing') }; }""")
        print("accordion close", closing, closed, flush=True)
        check("check 점수 분석: close → smooth collapse (is-closing 240ms) then panels hidden · aria-expanded false",
              closing["closing"] and (not closing["open"]) and closing["aria"] == "false" and (not closing["hidden"]) and closed["boxHidden"] and closed["hidden"] and closed["aria"] == "false" and (not closed["open"]) and (not closed["closing"]),
              (closing, closed))

        # wishlist heart on PDP (heart pop spring)
        pg.evaluate("() => { try { localStorage.removeItem('factbadge.v1'); } catch(e) {} }")
        pg.reload(wait_until="domcontentloaded"); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(900)
        pg.locator(".pdp-photo [data-bookmark-toggle]").click()
        pg.wait_for_timeout(140)
        wish = pg.evaluate("""() => { const b = document.querySelector('.pdp-photo [data-bookmark-toggle]'); const ic = b.querySelector('.bm-ic-on .ic');
          let st = null; try { st = JSON.parse(localStorage.getItem('factbadge.v1') || '{}'); } catch(e) {}
          return { on: b.classList.contains('is-on'), pop: b.classList.contains('is-pop'), pressed: b.getAttribute('aria-pressed'),
                   anim: ic ? [getComputedStyle(ic).animationName, getComputedStyle(ic).animationDuration] : null, saved: !!(st && st.bookmarks && st.bookmarks['airpods-pro-3']) }; }""")
        pg.locator(".pdp-photo [data-bookmark-toggle]").click()
        pg.wait_for_timeout(200)
        wish2 = pg.evaluate("""() => { const b = document.querySelector('.pdp-photo [data-bookmark-toggle]'); return { on: b.classList.contains('is-on'), pressed: b.getAttribute('aria-pressed') }; }""")
        print("pdp wish", wish, wish2, flush=True)
        check("check PDP heart: toggle → is-on + is-pop heart spring (fbHeartPop 420ms) + saved in factbadge.v1.bookmarks",
              wish["on"] and wish["pop"] and wish["pressed"] == "true" and wish["saved"] and wish["anim"] == ["fbHeartPop", "0.42s"], wish)
        check("check PDP heart: second tap clears saved state", (not wish2["on"]) and wish2["pressed"] == "false", wish2)

        # full page scroll: all reveals done, no overlap/overflow, images
        scroll_all(pg)
        pg.evaluate("() => document.querySelectorAll('img').forEach(i => i.loading = 'eager')")
        pg.wait_for_timeout(1600)
        rs = settle_reveals(pg)
        print("check reveal after scroll", rs, flush=True)
        check("check: every [data-fb-reveal] finished revealing (none stuck at opacity 0)", rs["pending"] == 0 and rs["faded"] == 0, rs)
        broken = broken_images(pg)
        check("check: no broken images after lazy load", len(broken) == 0, broken[:3])
        check("check: no console errors", len(errors) == 0, "; ".join(errors[:3]))
        ctx.close()

        # ================= mobile 390 — /check/이케아 (brand alt row wrap fix) =================
        ctx, pg, errors = open_page(browser, 390, 844)
        pg.goto(BASE + "/check/" + urllib.parse.quote("이케아"), wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(1000)
        br = pg.evaluate("""() => {
          const q = (s) => document.querySelector(s); const rows = [...document.querySelectorAll('.alt-row')];
          const metrics = rows.slice(0, 4).map(r => {
            const side = r.querySelector('.alt-side'); const slot = side ? side.querySelector('.price-slot') : null; const amt = slot ? slot.querySelector('.ps-amount') : null; const link = side ? side.querySelector('.alt-link') : null;
            const rr = r.getBoundingClientRect(); const sr = side ? side.getBoundingClientRect() : null; const slr = slot ? slot.getBoundingClientRect() : null; const ar = amt ? amt.getBoundingClientRect() : null; const lr = link ? link.getBoundingClientRect() : null;
            const lh = amt ? parseFloat(getComputedStyle(amt).lineHeight) || parseFloat(getComputedStyle(amt).fontSize) * 1.25 : 0;
            return { rowW: Math.round(rr.width), sideW: sr ? Math.round(sr.width) : 0, slotW: slr ? Math.round(slr.width) : 0,
              amtH: ar ? Math.round(ar.height) : 0, amtLines: lh && ar ? Math.max(1, Math.round(ar.height / lh)) : 0,
              sameLine: !!(slr && lr) && Math.abs((slr.top + slr.bottom) / 2 - (lr.top + lr.bottom) / 2) < 30,
              sideRight: sr ? Math.round(sr.right) : 0, rowRight: Math.round(rr.right), sideFull: !!(sr && sr.width >= rr.width * 0.96),
              linkNowrap: link ? getComputedStyle(link).whiteSpace : '' };
          });
          return { status: (q('[data-pdp-status]') || {}).textContent || '', rows: rows.length, metrics,
                   overflow: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth };
        }""")
        print("brand mobile", json.dumps(br, ensure_ascii=False)[:1200], flush=True)
        m0 = br["metrics"][0] if br["metrics"] else {}
        check("mobile /check/이케아: brand page intact · alt rows present",
              br["status"] == "브랜드" and br["rows"] >= 2 and br["overflow"] <= 1, (br["status"], br["rows"], br["overflow"]))
        check("mobile /check/이케아: 대체 1위 side slot spans full row (no squeeze next to 판독 카드), single-line '대표 제품 보기'",
              bool(br["metrics"]) and all(m["sideFull"] and m["slotW"] >= 200 and m["amtLines"] == 1 and m["sameLine"] and m["linkNowrap"] == "nowrap" for m in br["metrics"]),
              br["metrics"])
        scroll_all(pg, step=520, pause=140)
        pg.wait_for_timeout(700)
        rs = reveal_state(pg)
        if rs["pending"]:
            scroll_all(pg, step=520, pause=140)
            pg.wait_for_timeout(1000)
            rs = reveal_state(pg)
        print("brand reveal after scroll", rs, flush=True)
        check("mobile /check/이케아: all reveals finished (none stuck at opacity 0) + no overflow", rs["pending"] == 0 and rs["faded"] == 0 and overflow(pg) <= 1, rs)
        pg.screenshot(path=os.path.join(OUT, "v48-mobile-check-brand.png"), full_page=True)
        check("mobile /check/이케아: no console errors", len(errors) == 0, "; ".join(errors[:3]))
        ctx.close()

        # ================= reduced-motion (prefers-reduced-motion: reduce) =================
        ctx, pg, errors = open_page(browser, 1440, 1000, reduce=True)
        pg.goto(BASE + "/check/airpods-pro-3", wait_until="domcontentloaded")
        pg.wait_for_load_state("networkidle")
        pg.wait_for_timeout(900)
        rm = pg.evaluate("""() => {
          const q = (s) => document.querySelector(s); const cs = (el) => el ? getComputedStyle(el) : null;
          const gf = q('.pdp-gauge-fill'); const line = q('.pdp-rank-trend .pdp-chart-line'); const area = q('.pdp-rank-trend .pdp-chart-area'); const dot = q('.pdp-rank-trend .pdp-dot');
          const hero = q('.pdp-hero'); const p = gf ? parseFloat(gf.style.getPropertyValue('--p')) : 0;
          return { fbAnim: document.documentElement.classList.contains('fb-anim'), heroOpacity: cs(hero).opacity, heroDone: hero.hasAttribute('data-fb-done'),
            gaugeAnim: cs(gf).animationName, gaugeOffset: (cs(gf).strokeDashoffset.match(/-?\\d+(?:\\.\\d+)?/) || ["NaN"])[0], expected: 276.46 * (1 - p),
            lineAnim: cs(line).animationName, lineOffset: parseFloat(cs(line).strokeDashoffset), areaOpacity: cs(area).opacity, dotOpacity: cs(dot).opacity, dotAnim: cs(dot).animationName,
            score: (q('.ck-score-n') || {}).textContent || '' };
        }""")
        print("reduced motion", rm, flush=True)
        check("reduced-motion: no fb-anim · reveal elements immediately visible (opacity 1)",
              (not rm["fbAnim"]) and rm["heroOpacity"] == "1" and float(rm["areaOpacity"]) > 0.99 and rm["dotOpacity"] == "1" and rm["score"] not in ("", "-"), rm)
        check("reduced-motion: gauge + line + dots show instant final states (animation none · dashoffset final/0)",
              rm["gaugeAnim"] == "none" and abs(float(rm["gaugeOffset"]) - rm["expected"]) < 1.5 and rm["lineAnim"] == "none" and abs(rm["lineOffset"]) < 0.5 and rm["dotAnim"] == "none", rm)
        pg.locator('[data-ck-card="price"]').scroll_into_view_if_needed()
        pg.wait_for_timeout(300)
        pg.locator('[data-ck-card="price"]').click()
        pg.wait_for_timeout(250)
        rm2 = pg.evaluate("""() => { const p = document.querySelector('[data-ck-panel="price"]'); const inner = p.querySelector('.ck-panel-in');
          return { hidden: p.hidden, open: p.classList.contains('is-open'), h: Math.round(p.getBoundingClientRect().height), innerOpacity: getComputedStyle(inner).opacity }; }""")
        check("reduced-motion: score card accordion expands instantly (no transition) and stays usable", (not rm2["hidden"]) and rm2["open"] and rm2["h"] > 40 and rm2["innerOpacity"] == "1", rm2)
        check("reduced-motion: no console errors", len(errors) == 0, "; ".join(errors[:3]))
        ctx.close()

        browser.close()

    passed = sum(1 for r in results if r["ok"])
    with open(os.path.join(OUT, "v48-qa-result.json"), "w", encoding="utf-8") as f:
        json.dump({"passed": passed, "total": len(results), "results": results}, f, ensure_ascii=False, indent=2)
    print(f"\nLIVE QA {passed}/{len(results)} passed", flush=True)
    if passed != len(results):
        sys.exit(1)


if __name__ == "__main__":
    main()
