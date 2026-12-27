#!/usr/bin/env python3
"""v5.2 최종 화면 스크린샷 재촬영 — 홈(전체 벤토) · 모바일 홈 · verify 제품/장바구니 · explore 그리드."""
import os
from playwright.sync_api import sync_playwright
BASE = "https://factbadge.helpaboutflux.workers.dev"
OUT = "/workspace/work/factbadge/qa-shots"
CHROME = "/workspace/.cache/chrome/chrome-linux64/chrome"
ENV = dict(os.environ)
ENV["LD_LIBRARY_PATH"] = "/workspace/.cache/libdeps/usr/lib/x86_64-linux-gnu:/workspace/.cache/chromedeps/usr/lib/x86_64-linux-gnu:/workspace/work/.libs/usr/lib/x86_64-linux-gnu"
ENV["FONTCONFIG_FILE"] = "/workspace/.fonts/fonts.conf"
ARGS = ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"]

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)
    # 1) 홈 전체 벤토 (데스크톱)
    c = b.new_context(viewport={"width": 1440, "height": 1320}, locale="ko-KR")
    p = c.new_page()
    p.goto(BASE + "/", wait_until="networkidle", timeout=45000)
    p.wait_for_timeout(900)
    p.screenshot(path=os.path.join(OUT, "v52-desktop-home-final.png"), full_page=False)
    c.close()
    # 2) 모바일 홈 (390)
    c = b.new_context(viewport={"width": 390, "height": 844}, locale="ko-KR")
    p = c.new_page()
    p.goto(BASE + "/", wait_until="networkidle", timeout=45000)
    p.wait_for_timeout(900)
    p.screenshot(path=os.path.join(OUT, "v52-mobile-home-photo.png"), full_page=False)
    p.evaluate("() => window.scrollTo(0, 560)")
    p.wait_for_timeout(400)
    p.screenshot(path=os.path.join(OUT, "v52-mobile-home-bento.png"), full_page=False)
    c.close()
    # 3) /verify 제품 · 장바구니
    c = b.new_context(viewport={"width": 1440, "height": 1000}, locale="ko-KR")
    p = c.new_page()
    p.goto(BASE + "/verify", wait_until="networkidle", timeout=45000)
    p.wait_for_timeout(800)
    p.screenshot(path=os.path.join(OUT, "v52-desktop-verify-product.png"), full_page=False)
    p.locator("[data-vf-pane='product'] [data-mode-tab='cart']").click()
    p.wait_for_timeout(500)
    p.screenshot(path=os.path.join(OUT, "v52-desktop-verify-cart.png"), full_page=False)
    c.close()
    # 4) /explore 그리드 (6열 미니 카드)
    c = b.new_context(viewport={"width": 1440, "height": 1000}, locale="ko-KR")
    p = c.new_page()
    p.goto(BASE + "/explore", wait_until="networkidle", timeout=45000)
    p.wait_for_timeout(800)
    p.locator(".shop-grid").scroll_into_view_if_needed()
    p.evaluate("() => window.scrollBy(0, -90)")
    p.wait_for_timeout(500)
    p.screenshot(path=os.path.join(OUT, "v52-desktop-explore-grid.png"), full_page=False)
    c.close()
    # 5) /ranking 포디움 (1440)
    c = b.new_context(viewport={"width": 1440, "height": 1000}, locale="ko-KR")
    p = c.new_page()
    p.goto(BASE + "/ranking", wait_until="networkidle", timeout=45000)
    p.wait_for_timeout(800)
    p.screenshot(path=os.path.join(OUT, "v52-desktop-ranking-podium.png"), full_page=False)
    c.close()
    b.close()
print("shots done")
