#!/usr/bin/env python3
"""팩트쇼핑 v5.4 — 라이브 QA + 스크린샷 (1440px · 390px · 다크모드 · 유튜브/블로그 링크 검증).

  qa-shots/v54-desktop-home-clean.png      홈 전체 (배너 닫힘 · 내 목록 항목 포함 · 마스터 카드 B)
  qa-shots/v54-mobile-home-clean.png       390px 모바일 홈
  qa-shots/v54-desktop-home-dark.png       다크모드 홈 전체
  qa-shots/v54-desktop-cart-target.png     /cart 새 그리드(업로드 카드 + 시안 C) + 목표가 알림 진단
  qa-shots/v54-desktop-verify-clean.png    /verify 전체 정돈 (마스터 카드 B/C)
  qa-shots/v54-desktop-ranking-clean.png   /ranking 전체 (1위 B · 2·3위 C · 4위↓ B)
  qa-shots/v54-desktop-explore-cards.png   /explore 6열 시안 C 카드
  qa-shots/v54-desktop-check-target.png    /check 최저가 배지 + 목표가 도달
  qa-shots/v54-desktop-unlisted-clean.png  순위에 없음 2단 상세
  qa-shots/v54-desktop-check-youtube-badge.png  유튜브 링크 → /check 결과 상단 출처 배지
  qa-shots/v54-desktop-check-blog-badge.png     네이버 블로그 링크 → /check 결과 상단 출처 배지
  qa-shots/v54-mobile-check-blog-badge.png      모바일 390px 블로그 출처 배지
  qa-shots/v54-desktop-link-choices.png        비교 영상 → 후보 선택 목록
  qa-shots/v54-desktop-check-youtube-dark.png  다크모드 출처 배지 대비
"""
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
import http.client
from playwright.sync_api import sync_playwright

BASE = os.environ.get("E2E_BASE", "https://factbadge.helpaboutflux.workers.dev").rstrip("/")
OUT = os.environ.get("E2E_OUT", "/workspace/work/factbadge/qa-shots")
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


def new_page(browser, w, h, dark=False, grant_notifications=False):
    ctx = browser.new_context(viewport={"width": w, "height": h}, locale="ko-KR",
                              user_agent="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
                              extra_http_headers=NO_CACHE)
    if dark:
        ctx.add_init_script("try{localStorage.setItem('factbadge.theme','dark')}catch(e){}")
    if grant_notifications:
        ctx.grant_permissions(["notifications"], origin=BASE)
    page = ctx.new_page()
    state = {"errors": []}
    page.on("console", lambda m: state["errors"].append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: state["errors"].append(str(e)))
    return ctx, page, state


def overflow(page):
    return page.evaluate("() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth)")


def broken_images(page):
    return page.evaluate("() => Array.from(document.images).filter(i => i.complete && i.naturalWidth === 0).map(i => i.currentSrc || i.src).slice(0, 8)")


def vtext(page):
    return page.evaluate("() => document.body.innerText")


def scroll_all(page):
    h = page.evaluate("() => document.documentElement.scrollHeight")
    y = 0
    while y < h:
        page.evaluate(f"window.scrollTo(0,{y})")
        page.wait_for_timeout(90)
        y += 700
    page.wait_for_timeout(450)
    page.evaluate("window.scrollTo(0,0)")
    page.wait_for_timeout(200)


def dismiss_banner(page):
    if page.locator("[data-fallback-banner]").count() == 0 or not page.locator("[data-fallback-banner]").first.is_visible():
        return None
    wk = page.locator("[data-banner-wrap]").first.get_attribute("data-banner-week")
    page.locator("[data-banner-dismiss]").first.click()
    page.wait_for_timeout(150)
    return wk


def ttfb(path):
    u = urllib.parse.urlparse(BASE)
    conn = http.client.HTTPSConnection(u.netloc, timeout=25)
    t0 = time.time()
    conn.request("GET", path, headers={"User-Agent": "factbadge-v54-qa", "Cache-Control": "no-cache"})
    r = conn.getresponse()
    r.read()
    dt = time.time() - t0
    conn.close()
    return dt, r.status


CONTRAST_JS = """(sels) => {
  const lum = (c) => { const m = c.match(/[\\d.]+/g); if (!m) return null; const v = m.slice(0,3).map(x => { x = Number(x)/255; return x <= 0.03928 ? x/12.92 : Math.pow((x+0.055)/1.055, 2.4); }); return 0.2126*v[0]+0.7152*v[1]+0.0722*v[2]; };
  const bgOf = (el) => { let e = el; while (e) { const c = getComputedStyle(e).backgroundColor; if (c && c !== "rgba(0, 0, 0, 0)" && c !== "transparent") return c; e = e.parentElement; } return "rgb(255,255,255)"; };
  return sels.map((s) => { const el = document.querySelector(s); if (!el) return { s, missing: true }; const cs = getComputedStyle(el); const l1 = lum(cs.color), l2 = lum(bgOf(el)); const ratio = l1 !== null && l2 !== null ? +(((Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05)).toFixed(2)) : 0; return { s, ratio, color: cs.color, bg: bgOf(el) }; });
}"""


def main():
    timings = {}
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)

        # ============ 1) 홈 데스크톱 1440 — 펜 수정 9건 + 배너 닫기 + 마스터 카드 B ============
        ctx, page, st = new_page(browser, 1440, 1000)
        page.goto(BASE + "/", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(600)
        txt = vtext(page)
        check("home: 제목 ‘이 [휴대폰] 정말 괜찮은 제품일까요?’", "정말 괜찮은 제품일까요?" in txt and page.locator(".h52-chip").count() == 1)
        check("home: 벤토 5카드 렌더", page.locator("[data-bento-grid] > [data-card]").count() == 5)
        for t in ["맞춰보세요.", "추천", "순위", "인기 급상승", "내 목록"]:
            check("home: 카드 제목 '" + t + "'", t in txt)
        if page.locator("[data-fallback-banner]").count() and page.locator("[data-fallback-banner]").first.is_visible():
            wk = page.locator("[data-banner-wrap]").first.get_attribute("data-banner-week")
            page.locator("[data-banner-dismiss]").first.click()
            page.wait_for_timeout(200)
            check("home: 구주차 배너 × 즉시 숨김 + localStorage 기억", not page.locator("[data-banner-wrap]").first.is_visible() and page.evaluate("() => localStorage.getItem('factbadge.dismissed-week.v1')") == wk, wk)
            page.reload(wait_until="networkidle", timeout=45000)
            page.wait_for_timeout(500)
            bh = page.evaluate("""() => { const w = document.querySelector('[data-banner-wrap]'); const b = document.querySelector('[data-fallback-banner]'); return !w || w.hidden || getComputedStyle(w).display === 'none' || w.getBoundingClientRect().height === 0 || !b || !b.offsetParent; }""")
            check("home: 새로고침 후에도 배너 숨김 유지", bh)
        else:
            check("home: 구주차 배너 표시(현재 주차가 최신이면 없는 게 정상)", True, "banner not visible")
        # 히어로 알약 아이콘 동기화
        chips = page.evaluate("() => JSON.parse(document.getElementById('v4-chip-data').textContent)")
        page.locator("[data-hero-chip]").hover()
        page.wait_for_timeout(150)
        seen = {}
        for _ in range(len(chips)):
            label = page.locator("[data-hero-chip-txt]").inner_text()
            seen[label] = page.locator("[data-hero-chip-ic]").inner_html().strip()
            page.locator("[data-hero-chip]").click()
            page.wait_for_timeout(120)
        expect = page.evaluate("""(chips) => { const d = document.createElement('div'); const out = {}; chips.forEach(x => { d.innerHTML = x.i; const s = d.querySelector('svg'); out[x.l] = s ? s.outerHTML : x.i; }); return out; }""", chips)
        mismatches = [l for l in expect if seen.get(l) != expect[l]]
        check("home: 알약 클릭 순환 — 8개 라벨마다 해당 선형 SVG로 함께 변경", len(seen) == 8 and not mismatches, mismatches[:2])
        check("home: 서로 다른 아이콘 8종 (휴대폰≠커피)", len(set(seen.values())) == 8)
        page.mouse.move(5, 5)
        page.wait_for_timeout(200)
        l0 = page.locator("[data-hero-chip-txt]").inner_text()
        i0 = page.locator("[data-hero-chip-ic]").inner_html()
        page.wait_for_timeout(3200)
        check("home: 2.8초 자동 순환 시 단어·아이콘 동시 변경", l0 != page.locator("[data-hero-chip-txt]").inner_text() and i0 != page.locator("[data-hero-chip-ic]").inner_html())
        sw = page.locator(".h52-modes").first
        check("home: 모드 3알약 · 구분선 0 · 카트 아이콘 0", sw.locator("[data-mode-tab]").count() == 3 and page.locator(".v4-mode-sep").count() == 0 and sw.locator(".ic").count() == 1 and "M4 5h2l2 10h10l2-7H7" not in sw.inner_html())
        dims = page.evaluate("""() => { const r = (el) => el.getBoundingClientRect(); const d = document.querySelector('[data-card="duel"]'), c = document.querySelector('[data-card="reco"]'); const sides = Array.from(document.querySelectorAll('.h52-dc-side')).map(s => { const sr = r(s), nm = r(s.querySelector('.h52-dc-name')); return { h: Math.round(sr.height), gap: Math.round(sr.bottom - nm.bottom - 10) }; }); return { d: r(d).height, c: r(c).height, sides }; }""")
        check("home: 맞춰보세요 카드 높이 ≈ 추천 카드(±24px)", abs(dims["d"] - dims["c"]) <= 24, f'{dims["d"]:.0f} vs {dims["c"]:.0f}')
        check("home: 맞춰보세요 좌우 카드 빈 여백 제거", all(s["gap"] <= 16 and s["h"] <= 280 for s in dims["sides"]), dims["sides"])
        # 추천(시안 B)
        reco = page.locator("[data-widget='reco']")
        rtxt = reco.inner_text()
        rgeo = page.evaluate("""() => { const c = document.querySelector("[data-widget='reco']"); const g = (s) => { const e = c.querySelector(s); return e ? e.getBoundingClientRect() : null; }; const nm = g('.h52-reco-name'), sc = g('.h52-reco-score'), pr = g('[data-reco-price]'), me = g('.h52-reco-media'), ad = g('.h52-reco-add'); return { nmL: nm.left, nmB: nm.bottom, scL: sc.left, scT: sc.top, prT: pr.top, meL: me.left, meT: me.top, meW: me.width, cardW: c.querySelector('.h52-reco-card').getBoundingClientRect().width, adT: ad.top, adL: ad.left }; }""")
        check("home: 추천(시안 B) — 이름 → 솔리드 에메랄드 점수 알약 → 큰 가격 → 북마크 순서", rgeo["scT"] >= rgeo["nmB"] - 4 and abs(rgeo["scL"] - rgeo["nmL"]) <= 4 and rgeo["prT"] > rgeo["scT"] and rgeo["adT"] > rgeo["prT"] - 4, rgeo)
        check("home: 추천(시안 B) — 우측 40% 썸네일", rgeo["meL"] > rgeo["nmL"] + 80 and 0.25 <= rgeo["meW"] / rgeo["cardW"] <= 0.45, f'{rgeo["meW"]:.0f}/{rgeo["cardW"]:.0f}')
        check("home: 추천 — 2줄/하단 출처 블록 없음 · 점수 알약 배경 rgb(5, 122, 85)", "지금 많이 찾는" not in rtxt and "출처:" not in rtxt and "곳 중" not in rtxt and page.evaluate("() => getComputedStyle(document.querySelector('.h52-reco-score .mc-score')).backgroundColor") == "rgb(5, 122, 85)")
        check("home: 추천 — 상품 사진 로드", page.locator("img.h52-reco-img").first.evaluate("i => i.complete && i.naturalWidth > 0"))
        # 순위
        rank = page.locator("[data-card='rank']")
        check("home: 순위 — 하단 출처 줄 제거", rank.locator("[data-gn-src]").count() == 0 and "출처:" not in rank.inner_text())
        # 인기 급상승(시안 B)
        rgeo2 = page.evaluate("""() => { const c = document.querySelector("[data-card='rising']"); const g = (s) => c.querySelector(s).getBoundingClientRect(); const cp = g('.h52-rising-copy'), me = g('.h52-rising-media'); const nm = c.querySelector('.h52-rising-name'); return { cpR: cp.right, meL: me.left, meW: me.width, ta: getComputedStyle(c.querySelector('.h52-rising-copy')).alignItems, nmFw: getComputedStyle(nm).fontWeight, pill: !!c.querySelector('.h52-rising-pill'), score: !!c.querySelector('.mc-score') }; }""")
        check("home: 인기 급상승(시안 B) — 좌측 텍스트 · 우측 40% 제품 사진", rgeo2["cpR"] <= rgeo2["meL"] + 1 and page.locator("img.h52-rising-img").first.evaluate("i => i.complete && i.naturalWidth > 0"), rgeo2)
        check("home: 인기 급상승 — 상승 알약 + 에메랄드 점수 + 출처 줄 없음", rgeo2["pill"] and rgeo2["score"] and "4위 상승" in page.locator("[data-card='rising']").inner_text() and page.locator("[data-card='rising'] [data-gn-src]").count() == 0)
        # 내 목록(시안 B + 최저가 배지 + 목표가 도달 1줄)
        page.evaluate("""() => { localStorage.setItem('factbadge.cart.v1', JSON.stringify([{ slug: 'airpods-pro-3', name: '애플 에어팟 프로 3', cat: '오디오 및 헤드폰', at: Date.now() }])); localStorage.setItem('factbadge.targets.v1', JSON.stringify({ 'airpods-pro-3': { target: 300000, name: '애플 에어팟 프로 3', at: Date.now() } })); }""")
        page.reload(wait_until="networkidle", timeout=45000)
        page.wait_for_selector("[data-home-list-item]", timeout=15000)
        page.wait_for_timeout(1800)
        item = page.locator("[data-home-list-item]").first
        itxt = item.inner_text()
        ss = page.evaluate("""() => { const el = document.querySelector('[data-home-list-item] .h52-list-score'); if (!el) return null; const b = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { w: Math.round(b.width), h: Math.round(b.height), radius: cs.borderRadius, bg: cs.backgroundColor, text: el.textContent.trim() }; }""")
        check("home: 내 목록(시안 B) — 솔리드 에메랄드 점수 알약 + 우측 썸네일", bool(ss) and ss["bg"] == "rgb(5, 122, 85)" and "999px" in ss["radius"] and re.match(r"^\d+(\.\d)?$", ss["text"]) and item.locator(".h52-list-thumb").count() == 1 and "잠정" not in itxt, ss)
        check("home: 내 목록 — 하단 안내 줄(최대 20개·로그인 불필요) 제거", page.locator(".h52-list-note").count() == 0 and "최대 20개" not in page.locator("[data-card='mylist']").inner_text())
        badge = item.locator("[data-price-badge]").first
        bs = badge.get_attribute("data-price-badge-state") if badge.count() else None
        bt = badge.inner_text() if badge.count() else ""
        check("home: 내 목록 — 최저가 자동 배지(1일차 ‘오늘 관측 시작’ / 2일↑ ‘최근 N일 중 최저가’)", badge.count() == 1 and ((bs == "observing" and "오늘 관측 시작" in bt) or (bs == "history" and bool(re.search(r"최근 \d+일|이전 대비 [▼▲]", bt)))), f"{bs} {bt[:40]}")
        tgt = item.locator("[data-list-target]")
        check("home: 내 목록 — 목표가 도달 시에만 1줄 알림", tgt.count() == 1 and tgt.is_visible() and tgt.inner_text().startswith("목표가 도달! 지금 "))
        page.evaluate("""() => localStorage.setItem('factbadge.targets.v1', JSON.stringify({ 'airpods-pro-3': { target: 1000, name: '애플 에어팟 프로 3', at: Date.now() } }))""")
        page.reload(wait_until="networkidle", timeout=45000)
        page.wait_for_selector("[data-home-list-item]", timeout=15000)
        page.wait_for_timeout(1600)
        check("home: 내 목록 — 미도달이면 1줄 알림 숨김", not page.locator("[data-home-list-item] [data-list-target]").first.is_visible())
        page.evaluate("""() => localStorage.setItem('factbadge.targets.v1', JSON.stringify({ 'airpods-pro-3': { target: 300000, name: '애플 에어팟 프로 3', at: Date.now() } }))""")
        page.reload(wait_until="networkidle", timeout=45000)
        page.wait_for_selector("[data-home-list-item]", timeout=15000)
        page.wait_for_timeout(1500)
        ft = page.evaluate("""() => { const f = document.querySelector('footer.footer'); const seo = document.querySelector('.h52-seo'); const foot = document.querySelector('.h52-bento-foot'); const bento = document.querySelector('.h52-bento'); return { inFooter: !!(f && seo && f.contains(seo)), fold: !!(f && f.querySelector('[data-home-seo-fold]')), cols: f ? f.querySelectorAll('.footer-cols > div').length : 0, note: !!(f && f.querySelector('.footer-note')), mini: document.querySelectorAll('.footer-mini').length, afterBento: bento ? !!(bento.nextElementSibling && bento.nextElementSibling.classList.contains('h52-seo')) : false, popular: document.querySelectorAll('#popular-verified .hv-pop-row').length, cats: document.querySelectorAll('#category-ai-top tr[data-item]').length, faq: document.querySelectorAll('#faq .hv-faq').length, gr: document.querySelectorAll('footer.footer a[href*="genrank.com"]').length }; }""")
        check("home: SEO/안내 블록이 <footer> 내부로 이동 · 3컬럼 공통 푸터", ft["inFooter"] and ft["fold"] and not ft["afterBento"] and ft["cols"] == 2 and ft["note"] and ft["mini"] == 0, ft)
        check("home: SEO 본문 100% 보존(인기 8 · 카테고리 16 · FAQ 7+ · GenRank 원문 링크)", ft["popular"] == 8 and ft["cats"] == 16 and ft["faq"] >= 7 and ft["gr"] >= 5)
        check("home: 가로 오버플로 0 · 콘솔 오류 0 · 깨진 이미지 0", overflow(page) == 0 and len(st["errors"]) == 0 and len(broken_images(page)) == 0, [overflow(page), st["errors"][:1], broken_images(page)])
        scroll_all(page)
        page.screenshot(path=os.path.join(OUT, "v54-desktop-home-clean.png"), full_page=True)
        ctx.close()

        # ============ 2) 홈 모바일 390 ============
        ctx, page, st = new_page(browser, 390, 844)
        page.goto(BASE + "/", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(500)
        dismiss_banner(page)
        page.evaluate("""() => { localStorage.setItem('factbadge.cart.v1', JSON.stringify([{ slug: 'airpods-pro-3', name: '애플 에어팟 프로 3', cat: '오디오 및 헤드폰', at: Date.now() }])); localStorage.setItem('factbadge.targets.v1', JSON.stringify({ 'airpods-pro-3': { target: 300000, name: '애플 에어팟 프로 3', at: Date.now() } })); }""")
        page.reload(wait_until="networkidle", timeout=45000)
        page.wait_for_selector("[data-home-list-item]", timeout=15000)
        page.wait_for_timeout(1500)
        scroll_all(page)
        check("mobile home: 가로 오버플로 0 · 콘솔 오류 0 · 깨진 이미지 0", overflow(page) == 0 and len(st["errors"]) == 0 and len(broken_images(page)) == 0, [overflow(page), st["errors"][:1]])
        mpos = page.evaluate("""() => { const c = document.querySelector("[data-card='rising']"); const cp = c.querySelector('.h52-rising-copy').getBoundingClientRect(), me = c.querySelector('.h52-rising-media').getBoundingClientRect(); return { cpR: Math.round(cp.right), meL: Math.round(me.left) }; }""")
        check("mobile home: 인기 급상승 시안 B 유지(좌 텍스트 · 우 사진)", mpos["cpR"] <= mpos["meL"] + 1, mpos)
        page.evaluate("window.scrollTo(0,0)")
        page.wait_for_timeout(200)
        page.screenshot(path=os.path.join(OUT, "v54-mobile-home-clean.png"), full_page=True)
        ctx.close()

        # ============ 3) 다크모드 홈 + 대비 ============
        ctx, page, st = new_page(browser, 1440, 1000, dark=True)
        page.goto(BASE + "/", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(500)
        dismiss_banner(page)
        page.evaluate("""() => { localStorage.setItem('factbadge.cart.v1', JSON.stringify([{ slug: 'airpods-pro-3', name: '애플 에어팟 프로 3', cat: '오디오 및 헤드폰', at: Date.now() }])); localStorage.setItem('factbadge.targets.v1', JSON.stringify({ 'airpods-pro-3': { target: 300000, name: '애플 에어팟 프로 3', at: Date.now() } })); }""")
        page.reload(wait_until="networkidle", timeout=45000)
        page.wait_for_selector("[data-home-list-item]", timeout=15000)
        page.wait_for_timeout(1500)
        cr = page.evaluate(CONTRAST_JS, [".h52-card-title", ".h52-title", ".h52-chip", ".h52-search input", ".h52-reco-name", ".h52-reco-price .pc-amount", ".h52-rising-name", ".h52-rising-meta", ".h52-list-name", ".h52-list-price .pc-amount", ".h52-dc-name", ".v4-mode-btn.is-on", ".v4-mode-btn:not(.is-on)", ".h52-rank-first .h52-rank-first-name", ".footer-brand .brand-name", ".footer-cols a", ".footer-note", ".h52-card-arrow"])
        bad = [x for x in cr if x.get("missing") or x.get("ratio", 0) < 4.5]
        check("dark home: 핵심 텍스트 대비 ≥ 4.5 (카드·검색·칩·가격·푸터)", not bad, bad[:4])
        bgs = page.evaluate("""() => { const g = (s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).backgroundColor : null; }; return { card: g('.h52-card'), search: g('.h52-search'), chip: g('.h52-chip'), recoMedia: g('.h52-reco-media'), bodyBg: getComputedStyle(document.body).backgroundColor }; }""")
        check("dark home: 하드코딩 흰 배경 잔존 0 (카드 #161920 · 검색·칩 다크)", bgs["card"] == "rgb(22, 25, 32)" and bgs["search"] == "rgb(22, 25, 32)" and bgs["chip"] == "rgb(22, 25, 32)" and bgs["recoMedia"] == "rgb(30, 34, 43)", bgs)
        check("dark home: 가로 오버플로 0 · 콘솔 오류 0", overflow(page) == 0 and len(st["errors"]) == 0, [overflow(page), st["errors"][:1]])
        scroll_all(page)
        page.screenshot(path=os.path.join(OUT, "v54-desktop-home-dark.png"), full_page=True)
        ctx.close()

        # ============ 4) /check/{slug} — 최저가 배지 · 목표가 알림 · 히어로 이미지 컴팩트 ============
        ctx, page, st = new_page(browser, 1440, 1000)
        page.goto(BASE + "/check/airpods-pro-3", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(700)
        badge = page.locator(".ck-price [data-price-badge]").first
        bs = badge.get_attribute("data-price-badge-state") if badge.count() else None
        bt = badge.inner_text() if badge.count() else ""
        check("check: 가격 영역 최저가 자동 배지", badge.count() == 1 and ((bs == "observing" and "오늘 관측 시작" in bt) or (bs == "history" and bool(re.search(r"최근 \d+일|이전 대비 [▼▲]", bt)))), f"{bs} · {bt[:48]}")
        box = page.locator(".ck-price [data-target-box]").first
        cur_price = int(box.get_attribute("data-target-price") or 0)
        check("check: 목표가 알림 인라인 입력(가격 박스 아래)", box.count() == 1 and cur_price > 0 and box.locator("[data-target-input]").count() == 1)
        check("check: 알림 권한 자동 요청 없음 (로드 직후 permission=default)", page.evaluate("() => (typeof Notification !== 'undefined') ? Notification.permission : 'unsupported'") == "default")
        lowt = max(1000, cur_price - 10000)
        box.locator("[data-target-input]").fill(str(lowt))
        box.locator("[data-target-save]").click()
        page.wait_for_timeout(200)
        stxt = box.locator("[data-target-status]").inner_text()
        check("check: 목표가 저장 → localStorage + 미도달 안내", page.evaluate("() => JSON.parse(localStorage.getItem('factbadge.targets.v1') || '{}')['airpods-pro-3'].target") == lowt and f"목표가 {lowt:,}원" in stxt and "더 내려야 도달해요" in stxt and box.locator("[data-target-notify]").is_hidden(), stxt)
        page.reload(wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(900)
        box = page.locator(".ck-price [data-target-box]").first
        check("check: 새로고침 후 저장 목표가 유지·표시", box.locator("[data-target-input]").input_value().replace(",", "") == str(lowt))
        box.locator("[data-target-input]").fill(str(cur_price + 1000))
        box.locator("[data-target-save]").click()
        page.wait_for_timeout(250)
        stxt = box.locator("[data-target-status]").inner_text()
        check("check: 목표가 도달 → ‘목표가 도달! 지금 N원’ 강조 + 알림 버튼", "목표가 도달! 지금 " in stxt and f"{cur_price:,}원" in stxt and box.locator("[data-target-status]").evaluate("el => el.classList.contains('is-hit')") and box.locator("[data-target-notify]").is_visible(), stxt)
        check("check: 클릭 전까지 권한 요청 없음", page.evaluate("() => Notification.permission") == "default")
        hgeo = page.evaluate("""() => { const m = document.querySelector('.pdp-media').getBoundingClientRect(); const f = document.querySelector('.pdp-photo').getBoundingClientRect(); const img = document.querySelector('.pdp-photo-img'); const ir = img ? img.getBoundingClientRect() : null; const info = document.querySelector('.pdp-info').getBoundingClientRect(); return { mw: Math.round(m.width), fh: Math.round(f.height), ih: ir ? Math.round(ir.height) : 0, iw: ir ? Math.round(ir.width) : 0, iFit: img ? getComputedStyle(img).objectFit : '', infoH: Math.round(info.height) }; }""")
        check("check: 히어로 사진 컴팩트(≤430px · max-height 420 · object-fit contain) + 우측 정보와 균형", hgeo["mw"] <= 430 and hgeo["fh"] <= 430 and hgeo["iw"] <= 430 and hgeo["iFit"] == "contain", hgeo)
        check("check: 가로 오버플로 0 · 콘솔 오류 0 · 깨진 이미지 0", overflow(page) == 0 and len(st["errors"]) == 0 and len(broken_images(page)) == 0, [overflow(page), st["errors"][:1]])
        check("check: HTML 에 내부 변수명(SERPER_API_KEY 등) 0건", "SERPER_API_KEY" not in page.content() and "GENRANK_API_KEY" not in page.content())
        page.evaluate("window.scrollTo(0,0)")
        page.wait_for_timeout(200)
        page.screenshot(path=os.path.join(OUT, "v54-desktop-check-target.png"), full_page=False)
        ctx.close()
        ctx, page, st = new_page(browser, 1440, 1000, grant_notifications=True)
        page.goto(BASE + "/check/airpods-pro-3", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(700)
        box = page.locator(".ck-price [data-target-box]").first
        cp = int(box.get_attribute("data-target-price") or 0)
        box.locator("[data-target-input]").fill(str(cp + 1000))
        box.locator("[data-target-save]").click()
        page.wait_for_timeout(250)
        nt = box.locator("[data-target-notify]")
        if nt.is_visible() and not nt.is_disabled():
            nt.click()
            page.wait_for_timeout(500)
        check("check: 알림 버튼 클릭 시에만 권한 흐름 → granted · ‘브라우저 알림 켜짐’", page.evaluate("() => Notification.permission") == "granted" and "브라우저 알림 켜짐" in nt.inner_text(), nt.inner_text())
        ctx.close()

        # ============ 5) 검색 별칭: /check?q=갤럭시 워치 9 → 실제 제품 / 미등재는 2단 상세 + 조사 ============
        ctx, page, st = new_page(browser, 1440, 1000)
        page.goto(BASE + "/check?q=" + urllib.parse.quote("갤럭시 워치 9"), wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(500)
        check("검색: /check?q=갤럭시 워치 9 → Samsung Galaxy Watch9 실제 상세로 연결", "/check/samsung-galaxy-watch9" in page.url and "Samsung Galaxy Watch9" in vtext(page), page.url[-60:])
        check("검색: 제품 상세에 SERPER_API_KEY 0건", "SERPER_API_KEY" not in page.content())
        ctx.close()
        ctx, page, st = new_page(browser, 1440, 1000)
        page.goto(BASE + "/check?q=" + urllib.parse.quote("갤럭시 워치 99"), wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(3600)  # 토스트가 남지 않는지 3.6초 후 확인
        ut = vtext(page)
        ugeo = page.evaluate("""() => { const h = document.querySelector('.pdp-hero'); const m = document.querySelector('.pdp-media'); const i = document.querySelector('.pdp-info'); const g = document.querySelector('.pdp-gauge'); const hs = document.querySelector('[data-hydrate-status]'); return { hero: !!h, media: !!m, info: !!i, gauge: !!g, gaugeTxt: g ? g.innerText.replace(/\\s+/g, '') : '', statusHidden: !hs || hs.hidden || !hs.offsetParent, mw: m ? Math.round(m.getBoundingClientRect().width) : 0 }; }""")
        check("미등재: 정규 제품 상세와 같은 2단 히어로(좌 사진 · 우 정보 · 원형 게이지)", ugeo["hero"] and ugeo["media"] and ugeo["info"] and ugeo["gauge"] and ugeo["mw"] <= 430, ugeo)
        check("미등재: 정직한 미측정 게이지(—) + 순위에 없음·AI 미언급 배지", "—" in ugeo["gaugeTxt"] and "순위에 없음" in ut and "AI 미언급" in ut, ugeo["gaugeTxt"])
        check("미등재: 올바른 조사 ‘갤럭시 워치 99’는 · 은(는)/을(를) 0건", "‘갤럭시 워치 99’는 아직 GenRank AI 추천 목록에 없어요" in ut and "은(는)" not in ut and "을(를)" not in ut)
        check("미등재: 최저가 박스 + 목표가 알림 + 점수 분석(미측정 정직 표기)", page.locator('[data-frag="ck-price"]').count() == 1 and page.locator('[data-frag="ck-price"] [data-target-box]').count() == 1 and page.locator(".ck-analyze").count() == 1 and "점수 분석" in ut)
        check("미등재: 내부 변수명 0건 · 로딩 토스트 잔존 0", "SERPER_API_KEY" not in page.content() and "조금 걸리고 있어요" not in ut and ugeo["statusHidden"], ugeo["statusHidden"])
        check("미등재: 가로 오버플로 0 · 콘솔 오류 0", overflow(page) == 0 and len(st["errors"]) == 0, [overflow(page), st["errors"][:1]])
        scroll_all(page)
        page.screenshot(path=os.path.join(OUT, "v54-desktop-unlisted-clean.png"), full_page=True)
        ctx.close()

        # ============ 6) /cart — 스케치 레이아웃(업로드 카드 + 시안 C 그리드) + 목표가 알림 ============
        ctx, page, st = new_page(browser, 1440, 1000)
        slugs = "airpods-pro-3,galaxy-s26-ultra,sony-zv-e10-ii"
        page.goto(BASE + "/cart?items=" + slugs, wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(900)
        cards = page.locator("[data-cart-card]")
        first_card = page.evaluate("""() => { const g = document.querySelector('[data-cart-grid]'); const f = g ? g.firstElementChild : null; return { upload: !!(f && f.hasAttribute('data-cart-upload-card')), title: f ? f.innerText.slice(0, 40).replace(/\\n/g, ' ') : '' }; }""")
        check("cart: 큰 제목 ‘내 목록’ + 우측 찾기 검색 입력", page.locator(".ct-head-v53 .ct-h1").inner_text() == "내 목록" and page.locator("[data-cart-filter]").count() == 1 and page.locator("[data-cart-filter]").get_attribute("placeholder") == "찾기")
        check("cart: 첫 카드 = ‘내 장바구니 불러오기’ 업로드 카드", first_card["upload"] and "내 장바구니 불러오기" in first_card["title"] and page.locator("[data-cart-upload-card] [data-cs-drop]").count() == 1 and page.locator("[data-cart-upload-card] [data-cs-file]").count() == 1 and page.locator("[data-cart-upload-card] [data-cs-guide]").count() == 1)
        check("cart: 담긴 제품 3개 = 시안 C 카드 + 업로드 카드 합 4장", cards.count() == 3 and page.locator("[data-cart-grid] > *").count() == 4, cards.count())
        cgeo = page.evaluate("""() => { const all = Array.from(document.querySelectorAll('[data-cart-grid] > *')); const w = all.map(c => Math.round(c.getBoundingClientRect().width)); const h = all.map(c => Math.round(c.getBoundingClientRect().height)); const cs = Array.from(document.querySelectorAll('[data-cart-card]')); const p = cs[0]; return { w, h, media: p ? !!p.querySelector('.mc-c-media') : false, add: p ? !!p.querySelector('.mc-c-add') : false, score: p ? !!p.querySelector('.mc-score-frost') : false, dock: p ? p.querySelector('.mc-c-dock').innerText.replace(/\\n/g, ' ') : '', imgOk: p ? Array.from(p.querySelectorAll('img')).every(i => i.complete && i.naturalWidth > 0) : false }; }""")
        check("cart: 데스크톱 4~5열 그리드 · 카드 높이 동일", 4 <= len(cgeo["w"]) <= 5 and max(cgeo["h"]) - min(cgeo["h"]) <= 2, cgeo["w"], )
        check("cart: 시안 C 카드(풀블리드 사진 · 좌상단 북마크/빼기 · 우상단 프로스트 점수 · 하단 도크 이름+가격)", cgeo["media"] and cgeo["add"] and cgeo["score"] and cgeo["imgOk"] and ("원 부터" in cgeo["dock"] or "가격 비교" in cgeo["dock"]), cgeo["dock"][:60])
        # 실시간 필터
        page.locator("[data-cart-filter]").fill("에어팟")
        page.wait_for_timeout(250)
        vis1 = page.locator("[data-cart-card]:visible").count()
        page.locator("[data-cart-filter]").fill("없는상품zz")
        page.wait_for_timeout(250)
        vis0 = page.locator("[data-cart-card]:visible").count()
        empty_hint = page.locator("[data-cart-filter-empty]").is_visible()
        page.locator("[data-cart-filter]").fill("")
        page.wait_for_timeout(250)
        check("cart: ‘찾기’ 실시간 필터(에어팟 → 1장 · 없는상품 → 0장+안내 · 지우면 3장 복귀)", vis1 == 1 and vis0 == 0 and empty_hint and page.locator("[data-cart-card]:visible").count() == 3, [vis1, vis0, empty_hint])
        check("cart: 그리드 아래 일괄 팩트 진단(유지·교체 검토·절약 가능 금액·1클릭 교체 보존)", page.locator("#ct-diagnosis").count() == 1 and page.locator("[data-cart-item]").count() == 3 and page.locator("[data-cart-item] [data-target-box]").count() == 3 and page.locator("[data-cart-item] [data-price-badge]").count() >= 1 and page.locator("[data-cart-replace]").count() >= 1 and page.locator("[data-cart-share]").count() == 1)
        box = page.locator("[data-cart-item] [data-target-box]").first
        p0 = int(box.get_attribute("data-target-price") or 0)
        box.locator("[data-target-input]").fill(str(p0 + 5000))
        box.locator("[data-target-save]").click()
        page.wait_for_timeout(250)
        ct = box.locator("[data-target-status]").inner_text()
        check("cart: 목표가 도달 → ‘목표가 도달! 지금 N원’ 강조 + 알림 버튼", "목표가 도달! 지금 " in ct and f"{p0:,}원" in ct and box.locator("[data-target-notify]").is_visible(), ct)
        check("cart: 가로 오버플로 0 · 콘솔 오류 0 · 깨진 이미지 0", overflow(page) == 0 and len(st["errors"]) == 0 and len(broken_images(page)) == 0, [overflow(page), st["errors"][:1], broken_images(page)])
        scroll_all(page)
        page.screenshot(path=os.path.join(OUT, "v54-desktop-cart-target.png"), full_page=True)
        ctx.close()
        ctx, page, st = new_page(browser, 390, 844)
        page.goto(BASE + "/cart?items=" + slugs, wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(700)
        mcols = page.evaluate("() => { const g = document.querySelector('[data-cart-grid]'); return getComputedStyle(g).gridTemplateColumns.split(' ').length; }")
        check("mobile cart: 2열 그리드 · 가로 오버플로 0 · 콘솔 오류 0", mcols == 2 and overflow(page) == 0 and len(st["errors"]) == 0, [mcols, overflow(page)])
        ctx.close()

        # ============ 7) /verify ============
        ctx, page, st = new_page(browser, 1440, 1000)
        page.goto(BASE + "/verify", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(600)
        vt = vtext(page)
        if page.locator("[data-fallback-banner]").count() and page.locator("[data-fallback-banner]").first.is_visible():
            vw = dismiss_banner(page)
            check("verify: 구주차 배너 × 닫기", bool(vw) and page.evaluate("() => localStorage.getItem('factbadge.dismissed-week.v1')") == vw)
        check("verify: 모드 2알약 · 구분선 0 · 제목 ‘이번 주 1위’", page.locator("[data-mode-switch]").first.locator("[data-mode-tab]").count() == 2 and page.locator(".v4-mode-sep").count() == 0 and "이번 주 1위" in vt and "이번 주 최고의 제품" not in vt)
        vf = page.locator(".vf-top").first
        vft = vf.inner_text()
        v1 = page.evaluate("""() => { const c = document.querySelector('.vf-first'); const g = (s) => { const e = c.querySelector(s); return e ? e.getBoundingClientRect() : null; }; const sc = g('.vf-first-meta .mc-score'), rt = g('.vf-first-rating'), me = g('.vf-first-media'), cp = g('.vf-first-copy'); return { sc: !!sc, scBg: sc ? getComputedStyle(c.querySelector('.mc-score')).backgroundColor : '', rating: !!rt, below: !!(sc && rt && rt.top >= sc.bottom - 2), meL: me ? Math.round(me.left) : 0, cpR: cp ? Math.round(cp.right) : 0, meW: me ? Math.round(me.width) : 0, add: !!c.querySelector('.mc-b-add'), price: c.querySelector('.vf-first-price') ? c.querySelector('.vf-first-price').innerText.slice(0, 24) : '' }; }""")
        check("verify: 이번 주 1위 = 마스터 카드 B(에메랄드 점수 알약 · 별점 아래 · 가격 · 북마크 / 우측 사진)", v1["sc"] and v1["scBg"] == "rgb(5, 122, 85)" and v1["rating"] and v1["below"] and v1["cpR"] <= v1["meL"] + 1 and v1["add"] and "원" in v1["price"], v1)
        check("verify: 1위 카드 AI 언급 줄 제거", "곳 중" not in vft and vf.locator(".vf-cons").count() == 0)
        mins = page.locator(".vf-mini")
        m_ok = mins.count() == 2
        for i in range(mins.count()):
            m = mins.nth(i)
            mm = m.evaluate("el => { const nm = el.querySelector('.vf-mini-name'); const im = el.querySelector('.vf-mini-media .pc-ph, .vf-mini-media img'); return { fs: parseFloat(getComputedStyle(nm).fontSize), media: !!el.querySelector('.vf-mini-media.mc-b-media'), score: !!el.querySelector('.mc-score'), img: !!im }; }")
            m_ok = m_ok and mm["fs"] >= 14 and mm["media"] and mm["score"] and mm["img"]
        check("verify: 2·3위 미니 카드(큰 제목 · 마스터 B · 사진 · 에메랄드 점수)", m_ok)
        promo = page.locator(".vf-promo").first
        pp = page.evaluate("""() => { const p = document.querySelector('.vf-promo .vf-promo-pills'); const ws = Array.from(p.querySelectorAll('.vf-promo-pill')).map(e => e.getBoundingClientRect()); const c = document.querySelector('.vf-promo').getBoundingClientRect(); return { n: ws.length, fill: Math.round((Math.max(...ws.map(w => w.right)) - Math.min(...ws.map(w => w.left))) / (c.width - 36) * 100), flow: !!document.querySelector('.vf-promo-flow') }; }""")
        check("verify: 팩트쇼핑에서 쇼핑하기 — 알약 6 · 흐름 바 · 폭 85%↑ 채움", pp["n"] == 6 and pp["flow"] and pp["fill"] >= 85, pp)
        duel = page.locator("#today-compare").inner_text()
        check("verify: 오늘의 비교 — 라벨·부제·도전/맞대결 제거 · 팩트 점수 · 최저가만", page.locator("#today-compare .eyebrow").count() == 0 and page.locator("#today-compare .sec-sub").count() == 0 and page.locator(".duel-tag").count() == 0 and "도전" not in duel and "맞대결" not in duel and page.locator(".duel-fs").count() == 2 and "팩트 점수" in duel and "곳 중" not in duel and page.locator("#today-compare .ps-alt").count() == 0)
        check("verify: 실시간 인기·입력 안내 섹션 제거", page.locator("#live-popular").count() == 0 and page.locator("#verify-how").count() == 0 and "지금 많이 찾는 제품" not in vt and "입력 안내" not in vt)
        check("verify: 가로 오버플로 0 · 콘솔 오류 0 · 깨진 이미지 0", overflow(page) == 0 and len(st["errors"]) == 0 and len(broken_images(page)) == 0, [overflow(page), st["errors"][:1]])
        scroll_all(page)
        page.screenshot(path=os.path.join(OUT, "v54-desktop-verify-clean.png"), full_page=True)
        ctx.close()

        # ============ 8) /ranking ============
        ctx, page, st = new_page(browser, 1440, 1000)
        page.goto(BASE + "/ranking", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(600)
        rt = vtext(page)
        if page.locator("[data-fallback-banner]").count() and page.locator("[data-fallback-banner]").first.is_visible():
            rw = dismiss_banner(page)
            check("ranking: 구주차 배너 × 닫기", bool(rw) and page.evaluate("() => localStorage.getItem('factbadge.dismissed-week.v1')") == rw)
        check("ranking: 상단 작은 줄·2줄 설명·하단 카테고리 바·하단 설명 제거", page.locator(".rk52-head .eyebrow").count() == 0 and page.locator(".rk52-head .lede").count() == 0 and page.locator(".tabs-scroll").count() == 0 and page.locator(".rk52 .h-note").count() == 0 and "AI 6곳이 실제 답변에 넣은 빈도" not in rt)
        sw = page.evaluate("() => { const s = document.querySelector('.rk52-select'); const b = s.getBoundingClientRect(); const fs = parseFloat(getComputedStyle(s).fontSize); return { em: +(b.width / fs).toFixed(2), label: s.options[s.selectedIndex].text }; }")
        check("ranking: 드롭다운 폭 Slim(전체 ≈ 4.5em)", 4.0 <= sw["em"] <= 5.2, sw)
        p1 = page.locator(".podium-1").first
        p1t = p1.inner_text()
        p1d = page.evaluate("""() => { const p = document.querySelector('.podium-1'); const brand = p.querySelector('.pc-price.is-brand .pc-amount'); const tile = p.querySelector('.podium-brand-tile'); const img = p.querySelector('.podium-main-media img'); const sc = p.querySelector('.mc-score'); const me = p.querySelector('.podium-main-media').getBoundingClientRect(); const cp = p.querySelector('.pc-main-copy').getBoundingClientRect(); const t2 = document.querySelector('.podium [data-podium-rank="2"]'); const t3 = document.querySelector('.podium [data-podium-rank="3"]'); const nm = t2 ? t2.querySelector('.pc-name') : null; return { brandFont: brand ? parseFloat(getComputedStyle(brand).fontSize) : null, tile: !!tile, imgOk: img ? (img.complete && img.naturalWidth > 0) : false, scoreBg: sc ? getComputedStyle(sc).backgroundColor : '', meL: Math.round(me.left), cpR: Math.round(cp.right), name2: nm ? parseFloat(getComputedStyle(nm).fontSize) : 0, isC: t2 ? t2.getAttribute('data-mcard') === 'c' && !!t2.querySelector('.mc-c-media') && !!t2.querySelector('.mc-score-frost') && !!t2.querySelector('.mc-c-dock') : false, img2: t2 ? !!t2.querySelector('.mc-c-media img, .mc-c-media .pc-ph') : false }; }""")
        check("ranking: 1위 = 마스터 카드 B(에메랄드 점수 · 우측 이미지/브랜드 아이콘 타일 · AI 언급·출처 줄 제거)", p1d["scoreBg"] == "rgb(5, 122, 85)" and p1d["cpR"] <= p1d["meL"] + 1 and (p1d["imgOk"] or p1d["tile"]) and "곳 중" not in p1t and "평균" not in p1t and p1.locator("[data-gn-src]").count() == 0, p1d)
        if p1d["brandFont"] is not None:
            check("ranking: 1위 브랜드 ‘대표 제품 보기’ 글씨 작게(≤15px)", p1d["brandFont"] <= 15, p1d["brandFont"])
        check("ranking: 2·3위 = 시안 C(풀블리드 사진 · 프로스트 점수 · 도크) · 제품명 크게(≥15px)", p1d["isC"] and p1d["img2"] and p1d["name2"] >= 15, p1d)
        rows = page.locator(".rk52 .rank-row")
        rc = rows.count()
        check("ranking: 4위 이하 리스트 ≥ 20행 · 출처 줄 0", rc >= 20 and page.locator(".rk52 .rank-row [data-gn-src]").count() == 0 and "출처: GenRank" not in page.locator(".rk52 .rank-rest").inner_text(), rc)
        geo = page.evaluate("""() => {
          const rows = Array.from(document.querySelectorAll('.rk52 .rank-row'));
          const rect = (el) => el.getBoundingClientRect(); const hit = (a, b) => !(a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5);
          let overlaps = 0, mediaRight = 0, scoreInBody = 0, addInBody = 0, radarOk = 0, radarBad = 0, bookmarkIcon = 0;
          rows.forEach((r) => {
            const rank = rect(r.querySelector('.rr-rank')), body = rect(r.querySelector('.rr-body')), media = r.querySelector('.rr-media') ? rect(r.querySelector('.rr-media')) : null, score = r.querySelector('.rr-score') ? rect(r.querySelector('.rr-score')) : null, add = r.querySelector('.rr-add') ? rect(r.querySelector('.rr-add')) : null;
            const els = [rank, body, media].filter(Boolean);
            for (let i = 0; i < els.length; i++) for (let j = i + 1; j < els.length; j++) if (hit(els[i], els[j])) overlaps++;
            if (media && media.left >= body.right - 1) mediaRight++;
            if (score && score.left >= body.left - 1 && score.right <= body.right + 1) scoreInBody++;
            if (add && add.left >= body.left - 1 && add.right <= body.right + 1) addInBody++;
            if (r.querySelector('.rr-add.cart-add-ic.mc-b-add') && r.querySelector('.rr-add svg')) bookmarkIcon++;
            const tag = r.querySelector('.rr-radar-inline');
            if (tag) { const t = rect(tag); const fs = parseFloat(getComputedStyle(tag).fontSize); const meta = tag.closest('.rr-meta'); if (meta && !hit(t, rank) && fs <= 11) radarOk++; else radarBad++; }
          });
          return { total: rows.length, overlaps, mediaRight, scoreInBody, addInBody, radarOk, radarBad, bookmarkIcon };
        }""")
        check("ranking: 4위 이하 — 순위 배지·본문·썸네일 겹침 0 · 썸네일 우측", geo["overlaps"] == 0 and geo["mediaRight"] == geo["total"], geo)
        check("ranking: 4위 이하 — 에메랄드 점수 알약·북마크 아이콘 모두 본문 안 · 담기 텍스트 버튼 0", geo["scoreInBody"] == geo["total"] and geo["addInBody"] == geo["total"] and geo["bookmarkIcon"] == geo["total"] and page.locator(".rk52 .rank-row .cart-add-sm").count() == 0, geo)
        check("ranking: 4위 이하 — 레이더 태그 메타 줄 안쪽·≤11px·순위 배지 비겹침", geo["radarBad"] == 0 and geo["radarOk"] >= 1, geo)
        check("ranking: 가로 오버플로 0 · 콘솔 오류 0 · 깨진 이미지 0", overflow(page) == 0 and len(st["errors"]) == 0 and len(broken_images(page)) == 0, [overflow(page), st["errors"][:1]])
        scroll_all(page)
        page.screenshot(path=os.path.join(OUT, "v54-desktop-ranking-clean.png"), full_page=True)
        ctx.close()
        ctx, page, st = new_page(browser, 390, 844)
        page.goto(BASE + "/ranking", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(500)
        dismiss_banner(page)
        scroll_all(page)
        check("mobile ranking: 가로 오버플로 0 · 콘솔 오류 0", overflow(page) == 0 and len(st["errors"]) == 0)
        ctx.close()

        # ============ 9) /explore 6열 시안 C 카드 ============
        ctx, page, st = new_page(browser, 1440, 1000)
        page.goto(BASE + "/explore", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(600)
        if page.locator("[data-fallback-banner]").count() and page.locator("[data-fallback-banner]").first.is_visible():
            dismiss_banner(page)
        scroll_all(page)
        ex = page.evaluate("""() => { const cards = Array.from(document.querySelectorAll('.shop-grid .shop-card.pcard-mini')); const c0 = cards[0]; const g = c0 ? c0.getBoundingClientRect() : null; const media = c0 ? c0.querySelector('.mc-c-media') : null; const dock = c0 ? c0.querySelector('.mc-c-dock') : null; const img = c0 ? c0.querySelector('.mc-c-media img') : null; return { n: cards.length, c: cards.filter(c => c.getAttribute('data-mcard') === 'c' && c.querySelector('.mc-c-media') && c.querySelector('.mc-c-add.pc-corner') && c.querySelector('.mc-score-frost') && c.querySelector('.mc-c-dock')).length, cols: getComputedStyle(document.querySelector('.shop-grid')).gridTemplateColumns.split(' ').length, mediaRatio: media ? +(media.getBoundingClientRect().height / g.height).toFixed(2) : 0, nameFs: c0 ? parseFloat(getComputedStyle(c0.querySelector('.pc-name')).fontSize) : 0, imgOk: img ? (img.complete && img.naturalWidth > 0) : false, imgFit: img ? getComputedStyle(img).objectFit : '', scoreTxt: c0 ? c0.querySelector('.mc-score').innerText.trim() : '' }; }""")
        check("explore: 24개 6열 시안 C 카드(풀블리드 사진 72% · 북마크 원형 · 프로스트 점수 · 도크)", ex["n"] == 24 and ex["c"] == 24 and ex["cols"] == 6 and 0.6 <= ex["mediaRatio"] <= 0.8 and ex["imgFit"] == "contain" and ex["imgOk"] and bool(re.match(r"^\d+(\.\d)?$", ex["scoreTxt"])), ex)
        check("explore: 가로 오버플로 0 · 콘솔 오류 0 · 깨진 이미지 0", overflow(page) == 0 and len(st["errors"]) == 0 and len(broken_images(page)) == 0, [overflow(page), st["errors"][:1], broken_images(page)])
        page.screenshot(path=os.path.join(OUT, "v54-desktop-explore-cards.png"), full_page=True)
        ctx.close()
        ctx, page, st = new_page(browser, 390, 844)
        page.goto(BASE + "/explore", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(500)
        dismiss_banner(page)
        scroll_all(page)
        mcols = page.evaluate("() => getComputedStyle(document.querySelector('.shop-grid')).gridTemplateColumns.split(' ').length")
        check("mobile explore: 2열 그리드 · 가로 오버플로 0 · 콘솔 오류 0", mcols == 2 and overflow(page) == 0 and len(st["errors"]) == 0, [mcols, overflow(page)])
        ctx.close()

        # ============ 10) 공통 3컬럼 푸터 전 페이지 ============
        ctx, page, st = new_page(browser, 1440, 900)
        for path in ["/", "/verify", "/explore", "/ranking", "/cart", "/check/airpods-pro-3", "/about", "/radar"]:
            page.goto(BASE + path, wait_until="networkidle", timeout=45000)
            page.wait_for_timeout(300)
            r = page.evaluate("""() => { const f = document.querySelector('footer.footer'); return f ? { brand: !!f.querySelector('.footer-brand'), cols: f.querySelectorAll('.footer-cols > div').length, note: !!f.querySelector('.footer-note'), mini: document.querySelectorAll('.footer-mini').length, genrank: !!f.querySelector('a[href*="genrank.com"]'), about: !!f.querySelector('a[href="/about"]') } : null; }""")
            check(f"공통 푸터: {path} — 3컬럼 + 면책 + 도구 링크", bool(r) and r["brand"] and r["cols"] == 2 and r["note"] and r["mini"] == 0 and r["genrank"] and r["about"], r)
            check(f"공통 푸터: {path} — 콘솔 오류 0", len(st["errors"]) == 0, st["errors"][:1])
            st["errors"].clear()
        ctx.close()

        # ============ 11) 다크모드 전 페이지(대비·오버플로·콘솔) ============
        for path, sels in [("/verify", [".vf-first-name a", ".vf-first-price .pc-amount", ".vf-mini-name", ".vf-promo-copy"]), ("/explore", [".shop-card .mc-c-dock .pc-name", ".shop-card .mc-c-dock .pc-amount"]), ("/ranking", [".podium-1 .podium-name a", ".rank-row .rr-name", ".rank-row .rr-price .pc-amount"]), ("/cart", [".ct-head-v53 .ct-h1", "[data-cart-card] .ct-pcard-name a", "[data-cart-card] .ct-pcard-price .pc-amount"]), ("/check/airpods-pro-3", [".ck-title", ".ck-price-val", ".pdp-buy-lbl"])]:
            ctx, page, st = new_page(browser, 1440, 1000, dark=True)
            page.goto(BASE + path, wait_until="networkidle", timeout=45000)
            page.wait_for_timeout(500)
            dismiss_banner(page)
            cr = page.evaluate(CONTRAST_JS, sels)
            bad = [x for x in cr if x.get("missing") or x.get("ratio", 0) < 3.2]
            check(f"dark {path}: 핵심 텍스트 대비 확보 · 오버플로 0 · 콘솔 0", not bad and overflow(page) == 0 and len(st["errors"]) == 0, {"bad": bad[:2], "ov": overflow(page), "err": st["errors"][:1]})
            ctx.close()

        # ============ 13) v5.4: 유튜브 · 네이버 블로그 링크 검증 ============
        YT_URL = "https://www.youtube.com/watch?v=S8IONpriO9Y"
        BLOG_URL = "https://blog.naver.com/holpi37/224212269794"
        CMP_URL = "https://www.youtube.com/watch?v=Quc1BIfPFaw"
        API = BASE + "/api/resolve"

        def post_json(url, payload):
            req = urllib.request.Request(url, data=json.dumps(payload).encode("utf-8"),
                                         headers={"Content-Type": "application/json", "User-Agent": "factbadge-v54-qa"}, method="POST")
            with urllib.request.urlopen(req, timeout=25) as r:
                return r.status, json.loads(r.read().decode("utf-8"))

        try:
            st_code, yt = post_json(API, {"url": YT_URL})
            check("v5.4 POST /api/resolve 유튜브: oEmbed 제목·채널 + 후보 1개(애플 에어팟 프로 3)",
                  st_code == 200 and yt.get("service") == "youtube" and "에어팟 프로 3" in (yt.get("title") or "")
                  and bool(yt.get("channel")) and [c["slug"] for c in yt.get("candidates", [])] == ["airpods-pro-3"]
                  and (yt.get("single") or {}).get("slug") == "airpods-pro-3",
                  {k: yt.get(k) for k in ("service", "title", "channel", "cleanedTitle", "redirect")})
            check("v5.4 POST /api/resolve 유튜브: 제목 노이즈 정리 ‘에어팟 프로 3’ → /check/airpods-pro-3?from=youtube 302 주소",
                  yt.get("cleanedTitle") == "에어팟 프로 3" and (yt.get("redirect") or "").startswith("/check/airpods-pro-3?from=youtube&src="),
                  yt.get("redirect"))
            st_code, blog = post_json(API, {"url": BLOG_URL})
            check("v5.4 POST /api/resolve 네이버 블로그: m.blog 변환 fetch · og:title · 후보 1개(삼성 갤럭시 S26 울트라)",
                  st_code == 200 and blog.get("service") == "blog" and "갤럭시 S26 울트라" in (blog.get("title") or "")
                  and [c["slug"] for c in blog.get("candidates", [])] == ["galaxy-s26-ultra"]
                  and (blog.get("redirect") or "").startswith("/check/galaxy-s26-ultra?from=blog&src="),
                  {k: blog.get(k) for k in ("service", "title", "cleanedTitle", "redirect")})
            st_code, cmp_ = post_json(API, {"url": CMP_URL})
            cmp_slugs = [c["slug"] for c in cmp_.get("candidates", [])]
            check("v5.4 비교 영상: 제품 후보 2개(갤럭시 S26 울트라 · 아이폰 18 프로 맥스) · single 없음 → 선택 목록",
                  st_code == 200 and cmp_.get("single") is None and "galaxy-s26-ultra" in cmp_slugs and "iphone-18-pro-max" in cmp_slugs,
                  cmp_slugs)
            st_code, bad_ip = post_json(API, {"url": "http://169.254.169.254/latest/meta-data"})
            check("v5.4 SSRF: 내부 IP 링크 allowed=false · 제목·후보 없음",
                  st_code == 200 and bad_ip.get("allowed") is False and bad_ip.get("candidates") == [] and bad_ip.get("title") is None,
                  bad_ip.get("reason"))
            st_code, bad_port = post_json(API, {"url": "https://youtube.com:8443/watch?v=S8IONpriO9Y"})
            check("v5.4 SSRF: 비표준 포트 링크 거부", st_code == 200 and bad_port.get("allowed") is False, bad_port.get("reason"))
            st_code, bad_host = post_json(API, {"url": "https://www.youtube.com.evil.com/watch?v=S8IONpriO9Y"})
            check("v5.4 SSRF: 가짜 호스트 링크 거부", st_code == 200 and bad_host.get("allowed") is False, bad_host.get("reason"))
            st_code, bad_blog = post_json(API, {"url": "https://blog.naver.com/zzqqxxnoexist999/999999999996"})
            check("v5.4 없는 블로그 글: 가짜 매칭 0 · 정직한 error(no-title)",
                  st_code == 200 and bad_blog.get("candidates") == [] and bool(bad_blog.get("error")), bad_blog.get("error"))
        except Exception as e:
            check("v5.4 POST /api/resolve 호출", False, str(e))

        # 홈 검색창 안내문구
        ctx, page, st = new_page(browser, 1440, 1000)
        page.goto(BASE + "/", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(500)
        ph = page.locator("form[data-v4-search-form] input[name=q]").first.get_attribute("placeholder")
        hint = page.locator("[data-v4-hint]").first.inner_text()
        check("v5.4 홈 검색 placeholder ‘제품명 · 스토어/유튜브/블로그 링크’ + 스토어·유튜브·블로그 안내",
              ph == "제품명 · 스토어/유튜브/블로그 링크" and "유튜브" in hint and "블로그" in hint, [ph, hint])
        ctx.close()

        # /verify 제품 모드에서 유튜브 URL 입력 → /check/{slug} 출처 배지
        ctx, page, st = new_page(browser, 1440, 1000)
        page.goto(BASE + "/verify", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(500)
        if page.locator("[data-fallback-banner]").count() and page.locator("[data-fallback-banner]").first.is_visible():
            dismiss_banner(page)
        vph = page.locator("form[data-v4-search-form] input[name=q]").first.get_attribute("placeholder")
        paste_title = page.locator("[data-vf-paste-url]").first.get_attribute("title")
        check("v5.4 /verify: placeholder ‘제품명 · 스토어/유튜브/블로그 링크’ + URL 붙여넣기 버튼(유튜브·블로그 안내)",
              vph == "제품명 · 스토어/유튜브/블로그 링크" and page.locator("[data-vf-paste-url]").count() == 1
              and "유튜브" in (paste_title or "") and "블로그" in (paste_title or ""), [vph, paste_title])
        page.locator("form[data-v4-search-form] input[name=q]").first.fill(YT_URL)
        page.locator("form[data-v4-search-form]").first.press("Enter")
        page.wait_for_url(re.compile(r"/check/airpods-pro-3\?from=youtube"), timeout=30000)
        page.wait_for_timeout(700)
        yt_badge = page.locator("[data-link-source='youtube']").first
        yb = yt_badge.evaluate("""el => { const r = el.getBoundingClientRect(); const h1 = document.querySelector('h1.ck-title'); const hero = document.querySelector('.pdp-hero'); return { href: el.getAttribute('href'), text: el.innerText, label: el.querySelector('.ck-src-label') ? el.querySelector('.ck-src-label').textContent : '', top: r.top, bottom: r.bottom, heroTop: hero ? hero.getBoundingClientRect().top : 0, w: r.width, vw: innerWidth, tag: el.tagName, target: el.getAttribute('target'), rel: el.getAttribute('rel') }; }""")
        check("v5.4 /verify→유튜브: /check/airpods-pro-3?from=youtube&src= 이동 + 결과 상단 출처 배지(유튜브 영상에서 확인 · 원문 링크)",
              "/check/airpods-pro-3" in page.url and "from=youtube" in page.url and yt_badge.count() == 1
              and yb["label"] == "유튜브 영상에서 확인" and yb["href"] == YT_URL and yb["tag"] == "A" and yb["target"] == "_blank"
              and "noopener" in (yb["rel"] or "") and "에어팟 프로 3" in yb["text"]
              and yb["bottom"] <= yb["heroTop"] + 2 and yb["w"] <= yb["vw"],
              {k: yb[k] for k in ("href", "label", "top", "bottom", "heroTop", "w")})
        check("v5.4 유튜브 링크 결과: 제목 ‘애플 에어팟 프로 3’ · 배지 1개 · 콘솔 0 · 오버플로 0",
              page.locator("h1.ck-title").first.inner_text().strip() == "애플 에어팟 프로 3" and page.locator(".ck-src").count() == 1
              and len(st["errors"]) == 0 and overflow(page) == 0,
              [page.locator("h1.ck-title").first.inner_text(), st["errors"][:1], overflow(page)])
        page.screenshot(path=os.path.join(OUT, "v54-desktop-check-youtube-badge.png"), full_page=False)
        ctx.close()

        # /verify 에서 네이버 블로그 URL 입력 → /check/galaxy-s26-ultra + 블로그 배지 (데스크톱·390px)
        for w, h, shot in [(1440, 1000, "v54-desktop-check-blog-badge.png"), (390, 844, "v54-mobile-check-blog-badge.png")]:
            ctx, page, st = new_page(browser, w, h)
            page.goto(BASE + "/verify", wait_until="networkidle", timeout=45000)
            page.wait_for_timeout(500)
            if page.locator("[data-fallback-banner]").count() and page.locator("[data-fallback-banner]").first.is_visible():
                dismiss_banner(page)
            page.locator("form[data-v4-search-form] input[name=q]").first.fill(BLOG_URL)
            page.locator("form[data-v4-search-form]").first.press("Enter")
            page.wait_for_url(re.compile(r"/check/galaxy-s26-ultra\?from=blog"), timeout=30000)
            page.wait_for_timeout(700)
            bb = page.locator("[data-link-source='blog']").first
            bi = bb.evaluate("el => ({ href: el.getAttribute('href'), label: el.querySelector('.ck-src-label') ? el.querySelector('.ck-src-label').textContent : '', text: el.innerText, w: el.getBoundingClientRect().width, vw: innerWidth, top: el.getBoundingClientRect().top, heroTop: (document.querySelector('.pdp-hero') || {getBoundingClientRect:()=>({top:0})}).getBoundingClientRect().top })")
            check(f"v5.4 {w}px 블로그 링크: /check/galaxy-s26-ultra?from=blog + ‘네이버 블로그에서 확인’ 배지(원문 링크 · 결과 상단)",
                  "from=blog" in page.url and bb.count() == 1 and bi["label"] == "네이버 블로그에서 확인" and bi["href"] == BLOG_URL
                  and "갤럭시 S26 울트라" in bi["text"] and bi["top"] < bi["heroTop"] and bi["w"] <= bi["vw"] + 1, bi)
            check(f"v5.4 {w}px 블로그 결과: ‘삼성 갤럭시 S26 울트라’ · 가로 오버플로 0 · 콘솔 오류 0",
                  page.locator("h1.ck-title").first.inner_text().strip() == "삼성 갤럭시 S26 울트라" and overflow(page) == 0 and len(st["errors"]) == 0,
                  [page.locator("h1.ck-title").first.inner_text(), overflow(page), st["errors"][:1]])
            page.screenshot(path=os.path.join(OUT, shot), full_page=False)
            ctx.close()

        # 비교 영상 URL → 후보 선택 목록 → 제품 클릭 시 배지 유지
        ctx, page, st = new_page(browser, 1440, 1000)
        page.goto(BASE + "/check?q=" + urllib.parse.quote(CMP_URL, safe=""), wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(600)
        if page.locator("[data-fallback-banner]").count() and page.locator("[data-fallback-banner]").first.is_visible():
            dismiss_banner(page)
        ch_n = page.locator("[data-link-choice]").count()
        ch_txt = vtext(page)
        check("v5.4 비교 영상: 후보 선택 목록 2개 + 유튜브 출처 배지 + 정리 제목 표시",
              ch_n == 2 and page.locator("[data-link-choices]").count() == 1 and "유튜브 영상에서 확인" in ch_txt
              and "영상에서 찾은 제품 후보 2개" in ch_txt and page.locator("[data-link-source='youtube']").count() == 1
              and "갤럭시 S26 울트라 vs 아이폰 18 프로 맥스" in ch_txt,
              {"n": ch_n, "head": ch_txt[:90]})
        check("v5.4 후보 목록: 가로 오버플로 0 · 콘솔 오류 0 · 깨진 이미지 0",
              overflow(page) == 0 and len(st["errors"]) == 0 and len(broken_images(page)) == 0, [overflow(page), st["errors"][:1]])
        page.screenshot(path=os.path.join(OUT, "v54-desktop-link-choices.png"), full_page=True)
        page.locator("[data-link-choice='galaxy-s26-ultra'] a").first.click()
        page.wait_for_url(re.compile(r"/check/galaxy-s26-ultra\?from=youtube"), timeout=30000)
        page.wait_for_timeout(600)
        check("v5.4 후보 클릭 → 제품 상세에 유튜브 출처 배지 유지 · 오버플로 0 · 콘솔 0",
              page.locator("[data-link-source='youtube']").count() == 1 and "유튜브 영상에서 확인" in vtext(page)
              and overflow(page) == 0 and len(st["errors"]) == 0)
        ctx.close()

        # 블로그 실패(없는 글)·지원하지 않는 유튜브 주소 → 정직 안내
        ctx, page, st = new_page(browser, 1440, 1000)
        page.goto(BASE + "/check?q=" + urllib.parse.quote("https://blog.naver.com/zzqqxxnoexist999/999999999997", safe=""), wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(500)
        fail_txt = vtext(page)
        check("v5.4 못 읽는 블로그: ‘블로그 제목을 자동으로 읽지 못했어요 — 제품명을 직접 입력해 주세요’ 정직 안내 + 직접 입력 폼",
              "블로그 제목을 자동으로 읽지 못했어요 — 제품명을 직접 입력해 주세요" in fail_txt
              and page.locator("[data-url-unreadable][data-link-service='blog']").count() == 1
              and page.locator("[data-url-unreadable] form.search input[name=q]").count() == 1, fail_txt[:120])
        page.goto(BASE + "/check?q=" + urllib.parse.quote("https://www.youtube.com/@somechannel", safe=""), wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(400)
        yt_fail = vtext(page)
        check("v5.4 영상이 아닌 유튜브 주소: ‘유튜브 영상 정보를 읽지 못했어요 — 제품명을 직접 입력해 주세요’ 안내",
              "유튜브 영상 정보를 읽지 못했어요 — 제품명을 직접 입력해 주세요" in yt_fail
              and page.locator("[data-url-unreadable][data-link-service='youtube']").count() == 1, yt_fail[:120])
        ctx.close()

        # 다크모드: 출처 배지 대비 + 오버플로 0
        ctx, page, st = new_page(browser, 1440, 1000, dark=True)
        page.goto(BASE + "/check/airpods-pro-3?from=youtube&src=" + urllib.parse.quote(YT_URL, safe="") + "&st=" + urllib.parse.quote("에어팟 프로 3 한달 써보니", safe=""), wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(600)
        dismiss_banner(page)
        cr = page.evaluate(CONTRAST_JS, [".ck-src .ck-src-label", ".ck-src .ck-src-title", ".ck-title"])
        bad = [x for x in cr if x.get("missing") or x.get("ratio", 0) < 3.2]
        check("v5.4 다크모드 출처 배지 대비 확보 · 가로 오버플로 0 · 콘솔 오류 0",
              not bad and overflow(page) == 0 and len(st["errors"]) == 0, {"bad": bad[:2], "ov": overflow(page), "err": st["errors"][:1]})
        page.screenshot(path=os.path.join(OUT, "v54-desktop-check-youtube-dark.png"), full_page=False)
        ctx.close()

        # ============ 12) TTFB ============
        for path in ["/", "/verify", "/explore", "/ranking", "/check/airpods-pro-3", "/cart"]:
            dt, code = ttfb(path)
            timings[path] = round(dt, 3)
            check(f"TTFB {path} < 0.6s", code == 200 and dt < 0.6, f"{dt:.3f}s HTTP {code}")
        dt, code = ttfb("/check/airpods-pro-3?from=youtube&src=" + urllib.parse.quote(YT_URL, safe="") + "&st=qa")
        timings["check-from-youtube"] = round(dt, 3)
        check("TTFB 출처 배지 /check?from=youtube < 0.8s", code == 200 and dt < 0.8, f"{dt:.3f}s HTTP {code}")
        dt, code = ttfb("/api/resolve")
        timings["resolve-GET-405"] = round(dt, 3)
        check("POST 전용 /api/resolve GET → 405", code == 405, f"{dt:.3f}s HTTP {code}")
        print("TTFB", json.dumps(timings), flush=True)
        browser.close()

    okc = sum(1 for r in results if r["ok"])
    print(f"\nQA v5.4 {okc}/{len(results)} passed", flush=True)
    with open("/workspace/work/factbadge/_build/qa_v54_results.json", "w", encoding="utf-8") as f:
        json.dump({"passed": okc, "total": len(results), "ttfb": timings, "results": results}, f, ensure_ascii=False, indent=1)
    if okc != len(results):
        sys.exit(1)


if __name__ == "__main__":
    main()
