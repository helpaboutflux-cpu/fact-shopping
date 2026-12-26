#!/usr/bin/env python3
"""팩트쇼핑 v4.3 — 실구매 평가 별점 스니펫 연동 스크린샷 + 라이브 확인.
   - v43-desktop-check-airpods.png (1440x900)
   - v43-mobile-check-airpods.png (390x844)
   - /check/airpods-pro-3 실구매 평가 카드 = 4.8점 · 검색 리치 스니펫(coupang.com) · 잠정 배지 없음
   - 콘솔 오류 0 · 가로 오버플로 0
"""
import json
import os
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


def overflow(page):
    return page.evaluate("() => Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0) - window.innerWidth")


def run(browser, label, w, h, shot_name, scroll_to=None):
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1, locale="ko-KR")
    pg = ctx.new_page()
    pg.set_default_timeout(25000)
    errors = []
    pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    pg.goto(BASE + "/check/airpods-pro-3", wait_until="domcontentloaded")
    # SSR(캐시 히트) 또는 클라이언트 하이드레이션(/api/reviews → /api/fragments) 어느 쪽이든 rated 상태가 되면 진행
    pg.wait_for_selector('[data-ck-card="rating"][data-ck-rating-state="rated"]', timeout=20000)
    pg.wait_for_timeout(500)
    state = pg.get_attribute('[data-ck-card="rating"]', "data-ck-rating-state")
    src = pg.get_attribute('[data-ck-card="rating"]', "data-ck-rating-source")
    dom = pg.get_attribute('[data-ck-card="rating"]', "data-ck-rating-domain")
    card_txt = pg.inner_text('[data-ck-card="rating"]')
    check(f"{label}: 실구매 평가 카드 rated (source={src}, domain={dom})", state == "rated" and src == "search" and dom == "coupang.com", card_txt.replace("\n", " | ")[:180])
    check(f"{label}: 카드에 4.8점·쿠팡(coupang.com)·리치 스니펫", ("4.8" in card_txt and "쿠팡(coupang.com)" in card_txt and "리치 스니펫" in card_txt), card_txt.replace("\n", " | ")[:200])
    check(f"{label}: 카드에 미연결 없음", "미연결" not in card_txt)
    check(f"{label}: 잠정 배지 없음 (4개 항목 모두 측정)", pg.locator(".ck-prov").count() == 0)
    hero = pg.inner_text(".ck-hero")
    check(f"{label}: 확정 점수 93.2 + verdict 잠정 문구 없음", ("93.2" in hero and "잠정" not in hero), hero.replace("\n", " | ")[:200])
    # 실구매 평가 패널 열기
    pg.click('[data-ck-card="rating"]')
    pg.wait_for_timeout(400)
    panel = pg.inner_text("#ck-panel-rating")
    check(f"{label}: 패널에 별점 출처·리뷰 수·다른 출처", ("쿠팡(coupang.com)" in panel and "25,718건" in panel and "다나와(prod.danawa.com)" in panel), panel.replace("\n", " | ")[:240])
    check(f"{label}: 패널에 실사용 후기·영상 건수", ("실사용 후기 6건" in panel and "영상 4건 확인" in panel), panel.replace("\n", " | ")[:180])
    check(f"{label}: 콘솔 오류 0", len(errors) == 0, "; ".join(errors[:3]))
    ov = overflow(pg)
    check(f"{label}: 가로 오버플로 없음 ({ov}px)", ov <= 1, ov)
    if scroll_to:
        pg.evaluate("(sel) => { const el = document.querySelector(sel); if (el) el.scrollIntoView({block:'center'}); }", scroll_to)
        pg.wait_for_timeout(300)
    path = os.path.join(OUT, shot_name)
    pg.screenshot(path=path, full_page=False)
    print("SHOT", path, flush=True)
    ctx.close()
    return path


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
        run(browser, "desktop-1440", 1440, 900, "v43-desktop-check-airpods.png")
        run(browser, "mobile-390", 390, 844, "v43-mobile-check-airpods.png", scroll_to='[data-ck-card="rating"]')
        browser.close()
    bad = [r for r in results if not r["ok"]]
    print("\nV43 SHOT %d/%d PASS" % (len(results) - len(bad), len(results)))
    if bad:
        print(json.dumps(bad, ensure_ascii=False, indent=1))
        sys.exit(1)


if __name__ == "__main__":
    main()
