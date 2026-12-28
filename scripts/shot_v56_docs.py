#!/usr/bin/env python3
"""팩트쇼핑 v5.6 — README·저장소용 실제 화면 스크린샷 6장(docs/screenshots/) + 라이브 QA.

  docs/screenshots/home-desktop.png          1440×900  홈(라이트)
  docs/screenshots/home-mobile.png           390×844   홈(모바일)
  docs/screenshots/home-dark.png             1440×900  홈(다크모드)
  docs/screenshots/verify-desktop.png        1440×1000 /verify — 이번 주 1위 + 다음 행동 3단계 바
  docs/screenshots/check-airpods-desktop.png 1440×~1740 /check/airpods-pro-3 — 2026-52→53 주 변동 추적 + 다음 행동 3단계
  docs/screenshots/explore-mobile.png        390×1688  /explore 모바일 — 실측 반전 팩트 띠 + 인기 순위 카드 그리드 (390×844 뷰포트 2컷 세로 결합)

  검증: 콘솔 오류 0 · 페이지 오류 0 · 가로 오버플로 0 · 깨진 이미지 0 · 다음 행동 바 3단계 노출
        · #week-trace 2026-52 → 2026-53 변동 추적 노출 · #findings 반전 팩트 띠 노출
"""
import json
import os
import sys
import time
import urllib.request
from playwright.sync_api import sync_playwright

BASE = os.environ.get("E2E_BASE", "https://factbadge.helpaboutflux.workers.dev").rstrip("/")
ROOT = "/workspace/work/factbadge"
OUT = os.path.join(ROOT, "docs", "screenshots")
QA_OUT = os.path.join(ROOT, "qa-shots", "v56-docs-qa.json")
os.makedirs(OUT, exist_ok=True)
CHROME = "/workspace/.cache/chrome/chrome-linux64/chrome"
ENV = dict(os.environ)
ENV["LD_LIBRARY_PATH"] = "/workspace/.cache/libdeps/usr/lib/x86_64-linux-gnu:/workspace/.cache/chromedeps/usr/lib/x86_64-linux-gnu:/workspace/work/.libs/usr/lib/x86_64-linux-gnu"
ENV["FONTCONFIG_FILE"] = "/workspace/.fonts/fonts.conf"
ARGS = ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"]
NO_CACHE = {"Cache-Control": "no-cache"}
results = []


def check(name, ok, detail=""):
    ok = bool(ok)
    results.append({"name": name, "ok": ok, "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:260]) if detail else ""), flush=True)
    return ok


def new_page(browser, w, h, dark=False, mobile=False):
    ctx = browser.new_context(viewport={"width": w, "height": h}, locale="ko-KR", is_mobile=mobile, has_touch=mobile,
                              user_agent="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
                              extra_http_headers=NO_CACHE)
    if dark:
        ctx.add_init_script("try{localStorage.setItem('factbadge.theme','dark')}catch(e){}")
    page = ctx.new_page()
    st = {"errors": []}
    page.on("console", lambda m: st["errors"].append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: st["errors"].append(str(e)))
    return ctx, page, st


def overflow(page):
    return page.evaluate("() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth)")


def broken_images(page):
    return page.evaluate("""() => Array.from(document.images)
      .filter(i => i.complete && i.naturalWidth === 0 && i.getAttribute('src'))
      .map(i => i.currentSrc || i.src).slice(0, 8)""")


def scroll_all(page, step=650):
    h = page.evaluate("() => document.documentElement.scrollHeight")
    y = 0
    while y < h:
        page.evaluate(f"window.scrollTo(0,{y})")
        page.wait_for_timeout(110)
        y += step
    page.wait_for_timeout(450)
    page.evaluate("window.scrollTo(0,0)")
    page.wait_for_timeout(250)


def goto(page, path):
    page.goto(BASE + path, wait_until="networkidle", timeout=45000)
    page.wait_for_timeout(900)


def health():
    try:
        req = urllib.request.Request(BASE + "/api/health?cb=" + str(int(time.time())), headers={"User-Agent": "factbadge-v56-qa", "Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.loads(r.read().decode("utf-8"))
    except Exception as e:  # noqa: BLE001
        return {"error": str(e)}


def main():
    h = health()
    check("live /api/health version 5.6.0", h.get("version") == "5.6.0", h.get("version"))

    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)

        # 1) home-desktop 1440×900
        ctx, page, st = new_page(browser, 1440, 900)
        goto(page, "/")
        scroll_all(page)
        ov, bi = overflow(page), broken_images(page)
        check("home-desktop 1440×900: 콘솔 0 · 오버플로 0 · 깨진 이미지 0", len(st["errors"]) == 0 and ov == 0 and len(bi) == 0, {"err": st["errors"][:2], "ov": ov, "bi": bi})
        page.screenshot(path=os.path.join(OUT, "home-desktop.png"), full_page=False)
        ctx.close()

        # 2) home-mobile 390×844
        ctx, page, st = new_page(browser, 390, 844, mobile=True)
        goto(page, "/")
        scroll_all(page)
        ov, bi = overflow(page), broken_images(page)
        check("home-mobile 390×844: 콘솔 0 · 오버플로 0 · 깨진 이미지 0", len(st["errors"]) == 0 and ov == 0 and len(bi) == 0, {"err": st["errors"][:2], "ov": ov, "bi": bi})
        page.evaluate("window.scrollTo(0,0)")
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(OUT, "home-mobile.png"), full_page=False)
        ctx.close()

        # 3) home-dark 1440×900
        ctx, page, st = new_page(browser, 1440, 900, dark=True)
        goto(page, "/")
        scroll_all(page)
        ov, bi = overflow(page), broken_images(page)
        theme = page.evaluate("() => document.documentElement.getAttribute('data-theme') || document.body.getAttribute('data-theme') || ''")
        bg = page.evaluate("() => getComputedStyle(document.body).backgroundColor")
        check("home-dark 1440×900: 다크 테마 적용 · 콘솔 0 · 오버플로 0 · 깨진 이미지 0", len(st["errors"]) == 0 and ov == 0 and len(bi) == 0 and (theme == "dark" or bg in ("rgb(10, 16, 14)", "rgb(15, 17, 21)")), {"theme": theme, "bg": bg, "err": st["errors"][:2], "ov": ov, "bi": bi})
        page.screenshot(path=os.path.join(OUT, "home-dark.png"), full_page=False)
        ctx.close()

        # 4) verify-desktop 1440×1000 — 이번 주 1위 + 다음 행동 3단계
        ctx, page, st = new_page(browser, 1440, 1000)
        goto(page, "/verify")
        scroll_all(page)
        ov, bi = overflow(page), broken_images(page)
        na = page.evaluate("""() => { const el = document.querySelector('[data-next-actions]'); if (!el) return null;
          const r = el.getBoundingClientRect();
          return { visible: r.top < innerHeight && r.bottom > 0, top: Math.round(r.top), bottom: Math.round(r.bottom),
                   steps: el.querySelectorAll('[data-next-step]').length,
                   labels: Array.from(el.querySelectorAll('.na-t')).map(x => x.textContent.trim()),
                   links: Array.from(el.querySelectorAll('a[href]')).map(a => a.getAttribute('href')) }; }""")
        check("verify-desktop: 다음 행동 3단계 바 노출(SSR) · 3단계 라벨", bool(na) and na["steps"] == 3 and na["visible"]
              and "최저가 바로 가기" in na["labels"] and "대체 1위와 바로 비교" in na["labels"] and "내 목록에 담고 목표가 알림 걸기" in na["labels"], na)
        check("verify-desktop: 콘솔 0 · 오버플로 0 · 깨진 이미지 0", len(st["errors"]) == 0 and ov == 0 and len(bi) == 0, {"err": st["errors"][:2], "ov": ov, "bi": bi})
        page.evaluate("window.scrollTo(0,0)")
        page.wait_for_timeout(250)
        page.screenshot(path=os.path.join(OUT, "verify-desktop.png"), full_page=False)
        ctx.close()

        # 5) check-airpods-desktop — 1440 폭, 히어로 + 2026-52→53 변동 추적 + 다음 행동 3단계까지 클립
        ctx, page, st = new_page(browser, 1440, 900)
        goto(page, "/check/airpods-pro-3")
        scroll_all(page)
        ov, bi = overflow(page), broken_images(page)
        info = page.evaluate("""() => {
          const box = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { top: Math.round(r.top + scrollY), bottom: Math.round(r.bottom + scrollY) }; };
          const na = document.querySelector('[data-next-actions]');
          const wk = document.querySelector('#week-trace');
          return { next: box('[data-next-actions]'), wk: box('#week-trace'),
                   steps: na ? na.querySelectorAll('[data-next-step]').length : 0,
                   nextLabels: na ? Array.from(na.querySelectorAll('.na-t')).map(x => x.textContent.trim()) : [],
                   nextLinks: na ? Array.from(na.querySelectorAll('a[href]')).map(a => a.getAttribute('href')) : [],
                   wkPrev: wk ? wk.getAttribute('data-week-prev') : null, wkCur: wk ? wk.getAttribute('data-week-cur') : null,
                   wkChanged: wk ? wk.getAttribute('data-week-changed') : null, wkText: wk ? wk.innerText.slice(0, 220) : "" }; }""")
        check("check-airpods: #week-trace 2026-52 주 → 2026-53 주 · 변동(6/6 → 4/6) SSR", info["wkPrev"] == "2026-52 주" and info["wkCur"] == "2026-53 주" and info["wkChanged"] == "1" and "6/6 → 4/6" in info["wkText"], info["wkText"][:120])
        check("check-airpods: 다음 행동 3단계 바 — 최저가 · 대체 1위(/check/…) · 목표가(#ck-target)·/cart#cart-week-trace",
              info["steps"] == 3 and any(l.startswith("https://") for l in info["nextLinks"]) and any(l.startswith("/check/") for l in info["nextLinks"])
              and "#ck-target" in info["nextLinks"] and "/cart#cart-week-trace" in info["nextLinks"], info["nextLinks"])
        check("check-airpods: 콘솔 0 · 오버플로 0 · 깨진 이미지 0", len(st["errors"]) == 0 and ov == 0 and len(bi) == 0, {"err": st["errors"][:2], "ov": ov, "bi": bi})
        clip_h = info["next"]["bottom"] + 28
        tmp = os.path.join("/workspace/tmp", "v56-check-full.png")
        page.evaluate("window.scrollTo(0,0)")
        page.wait_for_timeout(250)
        page.screenshot(path=tmp, full_page=True)
        try:
            from PIL import Image
            im = Image.open(tmp)
            im.crop((0, 0, 1440, min(clip_h, im.size[1]))).save(os.path.join(OUT, "check-airpods-desktop.png"))
        except Exception as e:  # noqa: BLE001
            check("PIL crop for check-airpods", False, str(e))
            raise
        ctx.close()

        # 6) explore-mobile — 390×844 뷰포트 2컷(실측 반전 팩트 띠 · 인기 순위 카드 그리드) 세로 결합
        ctx, page, st = new_page(browser, 390, 844, mobile=True)
        goto(page, "/explore")
        scroll_all(page)
        ov, bi = overflow(page), broken_images(page)
        ex = page.evaluate("""() => { const box = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { top: Math.round(r.top + scrollY), h: Math.round(r.height) }; };
          return { findings: box('#findings'), rank: box('.ex-rank-grid'), grid: box('.shop-grid'),
                   facts: document.querySelectorAll('#findings .fd-strip-item').length,
                   cards: document.querySelectorAll('.ex-rank-grid .sc-card, .ex-rank-grid > *').length }; }""")
        check("explore-mobile: 실측 반전 팩트 띠 #findings 3팩트 SSR · 카드 그리드 존재", ex["facts"] == 3 and ex["rank"] is not None and ex["rank"]["h"] > 200, ex)
        check("explore-mobile: 콘솔 0 · 오버플로 0 · 깨진 이미지 0", len(st["errors"]) == 0 and ov == 0 and len(bi) == 0, {"err": st["errors"][:2], "ov": ov, "bi": bi})
        p1 = os.path.join("/workspace/tmp", "v56-ex-a.png")
        p2 = os.path.join("/workspace/tmp", "v56-ex-b.png")
        page.evaluate(f"window.scrollTo(0,{ex['findings']['top'] - 14})")
        page.wait_for_timeout(450)
        page.screenshot(path=p1, full_page=False)
        page.evaluate(f"window.scrollTo(0,{ex['rank']['top'] - 84})")
        page.wait_for_timeout(650)
        page.screenshot(path=p2, full_page=False)
        from PIL import Image
        a, b = Image.open(p1), Image.open(p2)
        stitched = Image.new("RGB", (390, a.size[1] + b.size[1]), (255, 255, 255))
        stitched.paste(a, (0, 0)); stitched.paste(b, (0, a.size[1]))
        stitched.save(os.path.join(OUT, "explore-mobile.png"))
        ctx.close()
        browser.close()

    files = {}
    for fn in ["home-desktop.png", "home-mobile.png", "home-dark.png", "verify-desktop.png", "check-airpods-desktop.png", "explore-mobile.png"]:
        fp = os.path.join(OUT, fn)
        if os.path.exists(fp):
            from PIL import Image
            with Image.open(fp) as im:
                files[fn] = {"bytes": os.path.getsize(fp), "size": list(im.size)}
        else:
            files[fn] = None
    check("docs/screenshots 6장 생성", all(v and v["bytes"] > 20000 for v in files.values()), files)
    ok_n = sum(1 for r in results if r["ok"])
    json.dump({"ok": ok_n == len(results), "passed": ok_n, "total": len(results), "files": files, "results": results},
              open(QA_OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"\nV56 DOCS QA {ok_n}/{len(results)} passed · {QA_OUT}")
    if ok_n != len(results):
        sys.exit(1)


if __name__ == "__main__":
    main()
