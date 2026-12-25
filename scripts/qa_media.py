#!/usr/bin/env python3
"""Quick visual QA: viewport screenshots (mobile home/result, desktop sim/extension) + console errors + overflow."""
import os
import sys
from playwright.sync_api import sync_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8793").rstrip("/")
OUT = sys.argv[2] if len(sys.argv) > 2 else "/workspace/work/factbadge/qa-shots"
os.makedirs(OUT, exist_ok=True)

CHROME = "/workspace/.cache/chrome/chrome-linux64/chrome"
ENV = dict(os.environ)
ENV["LD_LIBRARY_PATH"] = "/workspace/.cache/libdeps/usr/lib/x86_64-linux-gnu:/workspace/.cache/chromedeps/usr/lib/x86_64-linux-gnu:/workspace/work/.libs/usr/lib/x86_64-linux-gnu"
ENV["FONTCONFIG_FILE"] = "/workspace/.fonts/fonts.conf"
ARGS = ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"]

errs = []


def watch(pg):
    pg.on("console", lambda m: errs.append(("console", m.text)) if m.type == "error" else None)
    pg.on("pageerror", lambda e: errs.append(("pageerror", str(e))))


def go(pg, path):
    pg.goto(BASE + path, wait_until="domcontentloaded", timeout=25000)
    pg.wait_for_timeout(900)


with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, headless=True, args=ARGS, env=ENV)
    ctx = b.new_context(viewport={"width": 390, "height": 844})
    m = ctx.new_page(); m.set_default_timeout(20000); watch(m)

    go(m, "/")
    m.screenshot(path=os.path.join(OUT, "mobile-home.png"))
    print("mobile home overflow:", m.evaluate("document.documentElement.scrollWidth - window.innerWidth"), "h:", m.evaluate("document.documentElement.scrollHeight"), flush=True)

    go(m, "/check/airpods-pro-3")
    m.screenshot(path=os.path.join(OUT, "mobile-result.png"))
    print("mobile result overflow:", m.evaluate("document.documentElement.scrollWidth - window.innerWidth"), "h:", m.evaluate("document.documentElement.scrollHeight"), flush=True)

    # simulator interactions on mobile (tab switch + badge popover)
    go(m, "/extension")
    m.locator("#sim-ext").scroll_into_view_if_needed()
    m.wait_for_timeout(300)
    m.screenshot(path=os.path.join(OUT, "mobile-extension.png"))
    m.locator("#sim-ext [data-sim-tab='map']").click()
    m.locator("#sim-ext [data-sim-pane='map'] .fb-badge").click()
    m.wait_for_timeout(300)
    m.locator("#sim-ext").screenshot(path=os.path.join(OUT, "mobile-sim-map-pop.png"))
    print("mobile ext overflow:", m.evaluate("document.documentElement.scrollWidth - window.innerWidth"), flush=True)
    ctx.close()

    ctx2 = b.new_context(viewport={"width": 1440, "height": 900})
    d = ctx2.new_page(); d.set_default_timeout(20000); watch(d)
    go(d, "/")
    d.locator("#simulator-sec").scroll_into_view_if_needed()
    d.wait_for_timeout(300)
    d.locator("#simulator-sec").screenshot(path=os.path.join(OUT, "desktop-sim.png"))
    print("desktop home overflow:", d.evaluate("document.documentElement.scrollWidth - window.innerWidth"), flush=True)
    go(d, "/extension")
    d.screenshot(path=os.path.join(OUT, "desktop-extension.png"))
    print("desktop ext overflow:", d.evaluate("document.documentElement.scrollWidth - window.innerWidth"), flush=True)
    go(d, "/check/airpods-pro-3")
    d.screenshot(path=os.path.join(OUT, "desktop-result.png"))
    ctx2.close()
    b.close()

print("errors:", errs, flush=True)
