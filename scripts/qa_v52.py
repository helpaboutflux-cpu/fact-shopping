#!/usr/bin/env python3
"""팩트쇼핑 v5.2 — 라이브 QA + 스크린샷 (1440px · 390px).

  qa-shots/v52-desktop-home-final.png         홈 확정 벤토 (데스크톱)
  qa-shots/v52-mobile-home-photo.png         모바일 홈 추천 사진 표시
  qa-shots/v52-desktop-verify-product.png    /verify 제품 모드 (스케치)
  qa-shots/v52-desktop-verify-cart.png       /verify 장바구니 모드 (스케치)
  qa-shots/v52-desktop-explore-grid.png      /explore 6열 미니 카드 단순화
  qa-shots/v52-desktop-explore-rec.png       /explore 최근 찾아본 추천 전환
  qa-shots/v52-desktop-ranking-podium.png    /ranking 새 제목·포디움(1위가 가장 높음)
  qa-shots/v52-desktop-check-collapsed.png   /check 점수 분석 6카드 접힘 + 대체 1위 비교
  qa-shots/v52-desktop-check-expanded.png    /check 카드 펼침(인라인 패널)
"""
import json
import os
import re
import sys
import time
import urllib.parse
from playwright.sync_api import sync_playwright

BASE = os.environ.get("E2E_BASE", "https://factbadge.helpaboutflux.workers.dev").rstrip("/")
OUT = os.environ.get("E2E_OUT", "/workspace/work/factbadge/qa-shots")
os.makedirs(OUT, exist_ok=True)
CHROME = "/workspace/.cache/chrome/chrome-linux64/chrome"
ENV = dict(os.environ)
ENV["LD_LIBRARY_PATH"] = "/workspace/.cache/libdeps/usr/lib/x86_64-linux-gnu:/workspace/.cache/chromedeps/usr/lib/x86_64-linux-gnu:/workspace/work/.libs/usr/lib/x86_64-linux-gnu"
ENV["FONTCONFIG_FILE"] = "/workspace/.fonts/fonts.conf"
ARGS = ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"]
CART_IMG = "/workspace/work/factbadge/_build/ocrtest/cart.png"
results = []


def check(name, ok, detail=""):
    ok = bool(ok)
    results.append({"name": name, "ok": ok, "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:260]) if detail else ""), flush=True)
    return ok


def new_page(browser, w, h):
    ctx = browser.new_context(viewport={"width": w, "height": h}, locale="ko-KR", user_agent="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36")
    page = ctx.new_page()
    state = {"errors": [], "badimg": []}
    page.on("console", lambda m: state["errors"].append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: state["errors"].append(str(e)))
    return ctx, page, state


def overflow(page):
    return page.evaluate("() => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth)")


def broken_images(page):
    return page.evaluate("""() => Array.from(document.images).filter(i => i.complete && i.naturalWidth === 0).map(i => i.currentSrc || i.src).slice(0, 8)""")


def visible_text(page):
    return page.evaluate("() => document.body.innerText")


def ttfb(path):
    import http.client
    u = urllib.parse.urlparse(BASE)
    conn = http.client.HTTPSConnection(u.netloc, timeout=25)
    t0 = time.time()
    conn.request("GET", path, headers={"User-Agent": "factbadge-v52-qa"})
    r = conn.getresponse()
    r.read()
    dt = time.time() - t0
    conn.close()
    return dt, r.status


def main():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=CHROME, args=ARGS, env=ENV)

        # ---------------- 1) 홈 데스크톱 1440 ----------------
        ctx, page, st = new_page(browser, 1440, 1000)
        page.goto(BASE + "/", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(500)
        txt = visible_text(page)
        check("home: 제목 ‘이 [휴대폰] 정말 괜찮은 제품일까요?’", "정말 괜찮은 제품일까요?" in txt and page.locator(".h52-chip").count() == 1)
        check("home: 벤토 5카드 렌더", page.locator("[data-bento-grid] > [data-card]").count() == 5, page.locator("[data-bento-grid] > [data-card]").count())
        for t in ["맞춰보세요.", "뭐가 더 괜찮을까요?", "추천", "순위", "인기 급상승", "내 목록"]:
            check("home: 카드 제목 '" + t + "'", t in txt)
        check("home: 모드 3알약 검증·탐색·장바구니", page.locator("[data-mode-switch] [data-mode-tab]").count() == 3)
        check("home: 헤더에 레이더 탭 0건", "레이더" not in page.locator("nav.nav").inner_text())
        check("home: 가로 오버플로 0 (1440)", overflow(page) == 0, overflow(page))
        check("home: 콘솔 오류 0", len(st["errors"]) == 0, st["errors"][:2])
        check("home: 깨진 이미지 0", len(broken_images(page)) == 0, broken_images(page))
        reco_img = page.locator("[data-widget='reco'] img").first
        check("home: 추천 카드 실제 사진 <img> 표시", reco_img.count() == 1 and reco_img.evaluate("i => i.complete && i.naturalWidth > 0"), reco_img.get_attribute("src") if reco_img.count() else "")
        # 카드 편집: 숨김 → 복원
        page.locator("[data-bento-edit]").click()
        check("home: 카드 편집 패널 열림", page.locator("[data-bento-edit-panel]").is_visible())
        page.locator("[data-bento-toggle='rising']").uncheck()
        page.wait_for_timeout(150)
        check("home: 카드 편집 — 인기 급상승 숨김", not page.locator("[data-card='rising']").is_visible())
        page.locator("[data-bento-reset]").click()
        page.wait_for_timeout(150)
        check("home: 카드 편집 — 기본 배치 복원", page.locator("[data-card='rising']").is_visible())
        page.locator("[data-bento-edit]").click()
        page.wait_for_timeout(200)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT, "v52-desktop-home-final.png"), full_page=False)
        # 장바구니 모드(홈): 스캐너 표시 + 검색 폼 숨김
        page.locator("[data-mode-switch] [data-mode-tab='cart']").click()
        page.wait_for_timeout(200)
        check("home: 장바구니 모드 — 스캐너 표시/검색 숨김", page.locator("[data-cart-scan-host]").is_visible() and not page.locator("[data-v4-search-form]").is_visible())
        page.locator("[data-mode-switch] [data-mode-tab='verify']").click()
        page.wait_for_timeout(150)
        # duel 클릭 → 점수 공개
        page.locator(".dc-side").first.click()
        page.wait_for_timeout(300)
        check("home: 맞춰보세요 클릭 → 점수 공개", page.locator("[data-duel-box].is-revealed, .duel-cmp.is-revealed").count() >= 1 and page.locator(".h52-dc-side.is-picked").count() == 1)
        # 홈 순위 카테고리 변경 → 카드 갱신
        page.locator("[data-home-rank-select]").select_option("products-electronics-audio")
        page.wait_for_timeout(900)
        check("home: 순위 카테고리 변경 → 서버 카드 교체", "products-electronics-audio" in (page.locator("[data-frag='home-rank']").get_attribute("data-rank-cat") or ""), page.locator("[data-frag='home-rank']").get_attribute("data-rank-cat"))
        ctx.close()

        # ---------------- 2) 홈 모바일 390 ----------------
        ctx, page, st = new_page(browser, 390, 844)
        page.goto(BASE + "/", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(500)
        check("mobile home: 가로 오버플로 0", overflow(page) == 0, overflow(page))
        check("mobile home: 콘솔 오류 0", len(st["errors"]) == 0, st["errors"][:2])
        check("mobile home: 깨진 이미지 0", len(broken_images(page)) == 0, broken_images(page))
        m_img = page.locator("[data-widget='reco'] img").first
        check("mobile home: 추천 사진 로드", m_img.count() == 1 and m_img.evaluate("i => i.complete && i.naturalWidth > 0"))
        check("mobile home: nav 4열 레이아웃", page.evaluate("() => getComputedStyle(document.querySelector('nav.nav')).gridTemplateColumns.split(' ').length") == 4)
        page.screenshot(path=os.path.join(OUT, "v52-mobile-home-photo.png"), full_page=False)
        ctx.close()

        # ---------------- 3) /verify 제품 · 장바구니 모드 ----------------
        ctx, page, st = new_page(browser, 1440, 1000)
        page.goto(BASE + "/verify", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(400)
        check("verify: 제품 모드 기본 표시", page.locator("[data-vf-pane='product']").is_visible() and not page.locator("[data-vf-pane='cart']").is_visible())
        check("verify: 제목 ‘정말 최고의 제품일까요?’", "정말" in visible_text(page) and "최고의" in visible_text(page) and "제품일까요?" in visible_text(page))
        check("verify: URL 붙여넣기 칩 + 검색 바", page.locator("[data-vf-paste-url]").is_visible() and page.locator("input[name='q']").get_attribute("placeholder") == "제품명 또는 URL 입력")
        sw_tabs = page.evaluate("() => Array.from(document.querySelectorAll('[data-mode-switch]')).map(sw => Array.from(sw.querySelectorAll('[data-mode-tab]')).map(t => t.getAttribute('data-mode-tab')))")
        check("verify: 모드 2알약 제품·장바구니(모드 스위치마다 2탭)", sw_tabs and all(t == ["verify", "cart"] for t in sw_tabs) and page.locator("[data-vf-pane='product'] [data-mode-tab='verify'].is-on").count() == 1, sw_tabs)
        check("verify: 이번 주 최고의 제품 1·2·3위", page.locator("[data-vf-pane='product'] [data-vf-rank='1']").count() == 1 and page.locator("[data-vf-pane='product'] [data-vf-rank='2']").count() == 1 and page.locator("[data-vf-pane='product'] [data-vf-rank='3']").count() == 1)
        check("verify: 팩트쇼핑에서 쇼핑하기 + 기울어진 알약 3", ("가격 비교," in visible_text(page) and "최고의 제품을 바로 찾아보세요." in visible_text(page)) and page.locator(".vf-promo-pill").count() == 3)
        rot = page.evaluate("() => getComputedStyle(document.querySelector('.vf-pill-1')).transform")
        check("verify: 알약 회전(rotate) 적용", rot and rot != "none", rot)
        check("verify: 가로 오버플로 0 (1440)", overflow(page) == 0, overflow(page))
        check("verify: 콘솔 오류 0", len(st["errors"]) == 0, st["errors"][:2])
        check("verify: 깨진 이미지 0", len(broken_images(page)) == 0, broken_images(page))
        page.screenshot(path=os.path.join(OUT, "v52-desktop-verify-product.png"), full_page=False)
        # URL 붙여넣기 칩 (클립보드 권한 없어도 안내만 — 예외 없이 동작)
        page.locator("[data-vf-paste-url]").click()
        page.wait_for_timeout(300)
        # 장바구니 모드
        page.locator("[data-vf-pane='product'] [data-mode-tab='cart']").click()
        page.wait_for_timeout(350)
        check("verify: 장바구니 모드 전환", page.locator("[data-vf-pane='cart']").is_visible() and not page.locator("[data-vf-pane='product']").is_visible())
        ctxt = page.locator("[data-vf-pane='cart']").inner_text()
        check("verify: 장바구니 제목 ‘정말 최고의 제품만 선택했을까요?’", "제품만" in ctxt and "선택했을까요?" in ctxt)
        check("verify: 드롭존(영수증 SVG·문구) + 이미지 가이드 + 원형 →", page.locator("[data-vf-pane='cart'] .cs-receipt-svg").count() == 1 and "장바구니 이미지를 붙여넣거나 선택" in ctxt and page.locator("[data-vf-pane='cart'] [data-cs-guide]").count() == 1 and page.locator("[data-vf-pane='cart'] [data-cs-go-round]").is_disabled())
        # 이미지 가이드 펼침
        page.locator("[data-vf-pane='cart'] [data-cs-guide]").click()
        page.wait_for_timeout(150)
        check("verify: 이미지 가이드 펼침", page.locator("[data-vf-pane='cart'] [data-cs-guide-box]").is_visible())
        page.screenshot(path=os.path.join(OUT, "v52-desktop-verify-cart.png"), full_page=False)
        # 텍스트 복붙 → 확인 체크리스트 → 수정/해제 → 한 번에 팩트 진단 → /cart
        page.locator("[data-vf-pane='cart'] [data-cs-textbox] summary").click()
        page.locator("[data-vf-pane='cart'] [data-cs-text]").fill("애플 에어팟 프로 3\n소니 ZV-E10 II\n다이슨 에어랩 멀티 스타일러 롱")
        page.locator("[data-vf-pane='cart'] [data-cs-text-go]").click()
        page.wait_for_timeout(300)
        rev_h = page.locator("[data-vf-pane='cart'] [data-cs-review-h]").inner_text()
        check("verify: 확인 체크리스트 ‘이 상품 N개로 진단할까요?’", rev_h == "이 상품 3개로 진단할까요?" and page.locator("[data-vf-pane='cart'] .cs-item").count() == 3, rev_h)
        # 상품명 수정 + 추가 + 해제
        page.locator("[data-vf-pane='cart'] [data-cs-name='2']").fill("다이슨 에어랩 멀티 스타일러 롱")
        page.locator("[data-vf-pane='cart'] [data-cs-add-input]").fill("샤오미 18 프로 맥스")
        page.locator("[data-vf-pane='cart'] [data-cs-add-btn]").click()
        page.wait_for_timeout(150)
        check("verify: 수동 추가 → 4개", "4개" in page.locator("[data-vf-pane='cart'] [data-cs-review-h]").inner_text())
        page.locator("[data-vf-pane='cart'] [data-cs-check='3']").uncheck()
        page.wait_for_timeout(150)
        page.locator("[data-vf-pane='cart'] [data-cs-go]").click()
        page.wait_for_url("**/cart*", timeout=15000)
        page.wait_for_timeout(800)
        check("verify: 한 번에 팩트 진단 → /cart 이동", "/cart" in page.url, page.url[:120])
        cart_txt = visible_text(page)
        check("verify: /cart 에 담긴 상품 진단 표시", ("에어팟" in cart_txt) and ("Sony ZV-E10 II" in cart_txt or "소니" in cart_txt), page.url[:160])
        stored = page.evaluate("() => JSON.parse(localStorage.getItem('factbadge.cart.v1') || '[]').map(x => x.slug)")
        check("verify: localStorage factbadge.cart.v1 저장(2개 매칭)", len(stored) >= 2, stored)
        ctx.close()

        # ---------------- 4) /verify 장바구니 — 이미지 업로드 → 4차 브라우저 OCR 실동작 ----------------
        ctx, page, st = new_page(browser, 1440, 1000)
        page.goto(BASE + "/verify", wait_until="networkidle", timeout=45000)
        page.locator("[data-vf-pane='product'] [data-mode-tab='cart']").click()
        page.wait_for_timeout(300)
        page.locator("[data-vf-pane='cart'] [data-cs-file]").set_input_files(CART_IMG)
        page.wait_for_timeout(1200)
        s1 = page.locator("[data-vf-pane='cart'] [data-cs-status]").inner_text()
        check("verify OCR: 이미지 선택 → 준비 문구 + 원형 → 활성", "이미지를 올렸어요" in s1 and not page.locator("[data-vf-pane='cart'] [data-cs-go-round]").is_disabled(), s1[:60])
        page.locator("[data-vf-pane='cart'] [data-cs-go-round]").click()
        ok_rev = False
        detail = ""
        t0 = time.time()
        while time.time() - t0 < 110:
            if page.locator("[data-vf-pane='cart'] [data-cs-review]").is_visible():
                ok_rev = True
                break
            page.wait_for_timeout(1500)
        sttxt = page.locator("[data-vf-pane='cart'] [data-cs-status]").inner_text()
        names = page.locator("[data-vf-pane='cart'] .cs-item-name").evaluate_all("els => els.map(e => e.value)")
        detail = "(" + str(round(time.time() - t0, 1)) + "s) " + sttxt[:110] + " | " + " / ".join(names)
        check("verify OCR: 4단계 폴백 실동작 → 상품명 추출", ok_rev and len(names) >= 1, detail)
        check("verify OCR: 읽은 상품명이 실제 카트와 일치", any(("에어팟" in n) or ("다이슨" in n) or ("갤럭시" in n) for n in names), " / ".join(names))
        page.screenshot(path=os.path.join(OUT, "v52-desktop-verify-cart-ocr.png"), full_page=False)
        ctx.close()

        # ---------------- 5) /explore 그리드 + 최근 찾아본 추천 + 뒤로가기 ----------------
        ctx, page, st = new_page(browser, 1440, 1000)
        page.goto(BASE + "/explore", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(500)
        cards = page.locator(".shop-grid .shop-card")
        check("explore: 24개 6열 그리드", cards.count() == 24, cards.count())
        check("explore: 미니 카드 단순화(번호·카테고리·외 N곳 없음)", page.locator(".sc-idx").count() == 0 and page.locator(".sc-cat").count() == 0 and "외 1곳" not in visible_text(page))
        check("explore: 원형 점수 배지 + GenRank ↗ + AI 6/6 메타", page.locator(".shop-grid .pc-score").count() == 24 and page.locator(".shop-grid .pc-gr").count() == 24 and page.locator(".shop-grid .pc-ai").count() == 24)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        check("explore: 가로 오버플로 0", overflow(page) == 0, overflow(page))
        rtxt0 = page.locator("[data-widget='reco']").inner_text()
        check("explore: 이번 주 추천 헤더 중복 없음", rtxt0.count("이번 주 추천") == 1 and "지금 많이 찾는" in rtxt0, rtxt0[:90].replace("\n", " "))
        check("explore: 추천 카드 판매처에 특가폰/알뜰폰 안내 문자열 없음", ("특가폰" not in rtxt0) and ("알뜰폰" not in rtxt0) and ("안내" not in rtxt0))
        check("explore: 콘솔 오류 0", len(st["errors"]) == 0, st["errors"][:2])
        check("explore: 깨진 이미지 0", len(broken_images(page)) == 0, broken_images(page))
        page.screenshot(path=os.path.join(OUT, "v52-desktop-explore-grid.png"), full_page=False)
        # 최근 찾아본 → 이번 주 추천 전환
        page.evaluate("""() => localStorage.setItem('factbadge.recents', JSON.stringify([{slug:'airpods-pro-3', name:'애플 에어팟 프로 3', cat:'products-electronics-audio', catName:'오디오 및 헤드폰', at: Date.now()}]))""")
        page.reload(wait_until="networkidle", timeout=45000)
        page.wait_for_selector("[data-widget='reco'][data-reco-mode='recent']", timeout=15000)
        page.wait_for_timeout(2500)
        reco = page.locator("[data-widget='reco']")
        reco_txt = reco.inner_text()
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(200)
        check("explore: 최근 찾아본 추천으로 전환", "최근 찾아본" in reco_txt and "관련 제품" in reco_txt, reco_txt[:80].replace("\n", " "))
        check("explore: 전환 카드 헤더 중복 없음", reco_txt.count("이번 주 추천") == 1, reco_txt[:80].replace("\n", " "))
        check("explore: 다른 제품 판매처 문자열 잔존 0 (알뜰폰/특가폰 등)", ("알뜰폰" not in reco_txt) and ("특가폰" not in reco_txt), reco_txt[:120].replace("\n", " "))
        r_name = reco.locator("[data-reco-name]").inner_text()
        r_img = reco.locator("img.ex-reco-img")
        check("explore: 전환 카드 실제 상품 사진 <img> 표시", r_img.count() == 1 and r_img.evaluate("i => i.complete && i.naturalWidth > 0"), r_name + " · " + (r_img.get_attribute("src") or "")[:60])
        r_score = reco.locator("[data-fact-score-value]").first.get_attribute("data-fact-score-value")
        r_prov = reco.locator("[data-fact-provisional]").first.get_attribute("data-fact-provisional")
        r_slug = reco.get_attribute("data-reco-slug")
        # /check 와 점수 일치 확인
        chk = page.request.get(BASE + "/check/" + r_slug)
        chk_html = chk.text()
        m_score = re.search(r'data-fact-score-value="([^"]+)"', chk_html)
        m_prov = re.search(r'data-fact-provisional="([^"]+)"', chk_html)
        check("explore: 전환 카드 점수 = /check 점수", bool(m_score) and m_score.group(1) == r_score, f"reco {r_score} vs check {m_score.group(1) if m_score else None} ({r_slug})")
        check("explore: 잠정/확정 표기 = /check 와 동일", bool(m_prov) and m_prov.group(1) == r_prov, f"reco prov={r_prov} check prov={m_prov.group(1) if m_prov else None}")
        page.screenshot(path=os.path.join(OUT, "v52-desktop-explore-rec.png"), full_page=False)
        # /explore → /check → 뒤로가기 → /explore 복귀 + 둘러보기 탭 활성
        reco.locator("[data-reco-name]").click()
        page.wait_for_url("**/check/**", timeout=15000)
        page.wait_for_load_state("networkidle")
        page.go_back()
        page.wait_for_timeout(800)
        back_url = page.url
        cur = page.locator("nav.nav a[aria-current='page']").inner_text() if page.locator("nav.nav a[aria-current='page']").count() else ""
        check("explore → /check → 뒤로가기 → /explore + 둘러보기 탭 활성", "/explore" in back_url and "둘러보기" in cur, back_url + " · " + cur)
        ctx.close()

        # ---------------- 6) /ranking 포디움 + 라벨 ----------------
        ctx, page, st = new_page(browser, 1440, 1000)
        page.goto(BASE + "/ranking", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(600)
        check("ranking: 제목 ‘이 주의 [카테고리 ▾] 순위 알아보기’", "이 주의" in visible_text(page) and "순위 알아보기" in visible_text(page) and page.locator("[data-ranking-cat]").count() == 1)
        boxes = page.evaluate("""() => { const o = {}; document.querySelectorAll('[data-podium-rank]').forEach(el => { const r = el.getBoundingClientRect(); const k = el.getAttribute('data-podium-rank'); if (!o[k]) o[k] = {top: r.top, h: r.height, w: r.width, left: r.left}; }); return o; }""")
        b1, b2, b3 = boxes.get("1", {}), boxes.get("2", {}), boxes.get("3", {})
        check("ranking: 1위 카드가 2위·3위보다 높음(height)", b1.get("h", 0) > b2.get("h", 0) and b1.get("h", 0) > b3.get("h", 0), f"1위 h={b1.get('h')} · 2위 h={b2.get('h')} · 3위 h={b3.get('h')}")
        check("ranking: 1위 카드가 중앙 + 가장 높은 위치(top 최소)", b1.get("top", 9e9) < b2.get("top", 0) and b1.get("top", 9e9) < b3.get("top", 0) and b2.get("left", 0) < b1.get("left", 0) < b3.get("left", 0), f"top 1={round(b1.get('top',0))} 2={round(b2.get('top',0))} 3={round(b3.get('top',0))} · left 2={round(b2.get('left',0))} 1={round(b1.get('left',0))} 3={round(b3.get('left',0))}")
        ptxt = page.locator(".podium").inner_text()
        check("ranking: AI 합의 1위 / GenRank N위 라벨 구분", "AI 합의 1위" in ptxt and bool(re.search(r"GenRank \d+위", ptxt)), ptxt[:90].replace("\n", " "))
        check("ranking: 가로 오버플로 0", overflow(page) == 0, overflow(page))
        check("ranking: 콘솔 오류 0", len(st["errors"]) == 0, st["errors"][:2])
        check("ranking: 깨진 이미지 0", len(broken_images(page)) == 0, broken_images(page))
        page.screenshot(path=os.path.join(OUT, "v52-desktop-ranking-podium.png"), full_page=False)
        # 카테고리 드롭다운 → 오디오 및 헤드폰
        page.locator("[data-ranking-cat]").select_option("products-electronics-audio")
        page.wait_for_url("**/ranking?cat=products-electronics-audio*", timeout=15000)
        page.wait_for_load_state("networkidle")
        page.wait_for_timeout(400)
        atxt = page.locator(".podium").inner_text()
        check("ranking: 드롭다운 → 오디오 및 헤드폰 이동 + AI 합의/GenRank 라벨", "products-electronics-audio" in page.url and "AI 합의 1위" in atxt and "GenRank" in atxt, page.url[:100])
        page.screenshot(path=os.path.join(OUT, "v52-desktop-ranking-audio.png"), full_page=False)
        ctx.close()

        # ranking 모바일 390
        ctx, page, st = new_page(browser, 390, 844)
        page.goto(BASE + "/ranking", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(400)
        check("mobile ranking: 가로 오버플로 0", overflow(page) == 0, overflow(page))
        page.screenshot(path=os.path.join(OUT, "v52-mobile-ranking.png"), full_page=False)
        ctx.close()

        # ---------------- 7) /check/{slug} — 카드 접힘/펼침 + 하단 단순화 + 스파크라인 ----------------
        ctx, page, st = new_page(browser, 1440, 1000)
        page.goto(BASE + "/check/airpods-pro-3", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(700)
        tk = visible_text(page)
        check("check: 하단 중복 상세 제거(함께 비교하면 좋은 항목 없음)", "함께 비교하면 좋은 항목" not in tk and page.locator(".cmp-card").count() == 0)
        check("check: ‘대체 1위 비교’ 유지 + 산정 내역 접힘", "대체 1위 비교" in tk and page.locator("details#score-detail:not([open])").count() == 1)
        check("check: 6카드 표시 + 패널 모두 접힘", page.locator(".ck-card").count() == 6 and page.locator(".ck-card[aria-expanded='true']").count() == 0 and page.locator(".ck-panel:visible").count() == 0)
        # 접힌 상세가 SSR HTML 에 존재하는지
        html = page.content()
        check("check: 접힌 상세도 SSR HTML 에 존재(판매처·가격흐름·후기·인용)", all(x in html for x in ['id="pdp-sellers"', 'id="pdp-price-trend"', 'id="pdp-reviews"', 'id="pdp-citations"']))
        # 스파크라인 비왜곡 원
        dot = page.evaluate("""() => { const d = document.querySelector('.ck-spark-dot'); if (!d) return null; const r = d.getBoundingClientRect(); const cs = getComputedStyle(d); return {w: r.width, h: r.height, br: cs.borderRadius}; }""")
        check("check: 스파크라인 점이 정원(찌그러짐 없음)", bool(dot) and abs(dot["w"] - dot["h"]) < 0.6 and dot["w"] >= 7, dot)
        check("check: 스파크라인 축 라벨(주차·순위)", page.locator(".ck-spark-axis .ck-spark-w").count() == 2 and "위 →" in page.locator(".ck-spark-rk").inner_text(), page.locator(".ck-spark-rk").inner_text())
        check("check: 가로 오버플로 0", overflow(page) == 0, overflow(page))
        check("check: 콘솔 오류 0", len(st["errors"]) == 0, st["errors"][:2])
        check("check: 깨진 이미지 0", len(broken_images(page)) == 0, broken_images(page))
        # 1위 펼침 전 전체 캡처 (6카드 + 하단 대체 1위 비교가 보이도록 스크롤)
        page.locator(".ck-analyze").scroll_into_view_if_needed()
        page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(OUT, "v52-desktop-check-collapsed.png"), full_page=False)
        # 가격 경쟁력 카드 클릭 → 인라인 펼침
        page.locator("[data-ck-card='price']").click()
        page.wait_for_timeout(600)
        check("check: 카드 클릭 → 같은 줄 아래 인라인 패널 펼침", page.locator(".ck-panel[data-ck-panel='price'].is-open").count() == 1 and page.locator("[data-ck-card='price']").get_attribute("aria-expanded") == "true")
        check("check: 패널 안에 판매처·최저가 흐름 상세 표시", page.locator(".ck-panel[data-ck-panel='price'] #pdp-sellers").is_visible())
        page.locator(".ck-analyze").scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(OUT, "v52-desktop-check-expanded.png"), full_page=False)
        # 순위 안정성 카드로 전환
        page.locator("[data-ck-card='stability']").click()
        page.wait_for_timeout(600)
        check("check: 다른 카드 클릭 → 패널 전환(하나만 열림)", page.locator(".ck-panel[data-ck-panel='stability'].is-open").count() == 1 and page.locator(".ck-panel.is-open").count() == 1 and page.locator("[data-ck-card='price']").get_attribute("aria-expanded") == "false")
        check("check: 순위 안정성 패널 안 4주 그래프 표시", page.locator(".ck-panel[data-ck-panel='stability'] .pdp-chart-line").count() >= 1)
        # 닫기
        page.locator(".ck-panel[data-ck-panel='stability'] [data-ck-panel-close]").click()
        page.wait_for_timeout(500)
        check("check: 닫기 → 모든 패널 접힘", page.locator(".ck-panel.is-open").count() == 0 and page.locator(".ck-card[aria-expanded='true']").count() == 0)
        # 뒤로가기 버튼: 같은 출처 referrer 가 있을 때 history.back()
        page.goto(BASE + "/explore", wait_until="networkidle", timeout=45000)
        page.locator(".shop-grid .shop-card .sc-name a").first.click()
        page.wait_for_url("**/check/**", timeout=15000)
        page.wait_for_load_state("networkidle")
        page.locator("[data-ck-back]").click()
        page.wait_for_timeout(900)
        check("check: < 뒤로가기 → 직전 /explore 복귀", "/explore" in page.url, page.url[:120])
        # referrer 없는 직접 진입 → /verify 폴백
        ctx2, p2, st2 = new_page(browser, 1440, 900)
        p2.goto(BASE + "/check/airpods-pro-3", wait_until="networkidle", timeout=45000)
        p2.locator("[data-ck-back]").click()
        p2.wait_for_url("**/verify", timeout=10000)
        check("check: referrer 없는 직접 진입 → < 는 /verify 폴백", "/verify" in p2.url, p2.url[:100])
        ctx2.close()
        ctx.close()

        # sony-zv-e10-ii (편향 신호 있는 제품) 확인
        ctx, page, st = new_page(browser, 1440, 1000)
        page.goto(BASE + "/check/sony-zv-e10-ii", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(500)
        check("check(sony): 하단 중복 상세 제거 + 대체 1위 비교 유지", "함께 비교하면 좋은 항목" not in visible_text(page) and "대체 1위 비교" in visible_text(page))
        check("check(sony): #radar-check 편향 진단 유지", page.locator("#radar-check").count() == 1)
        page.locator("[data-ck-card='ai']").click()
        page.wait_for_timeout(500)
        check("check(sony): AI의 순위 카드 펼침", page.locator(".ck-panel[data-ck-panel='ai'].is-open").count() == 1)
        check("check(sony): 가로 오버플로 0 · 콘솔 오류 0", overflow(page) == 0 and len(st["errors"]) == 0, (overflow(page), st["errors"][:1]))
        page.screenshot(path=os.path.join(OUT, "v52-desktop-check-sony.png"), full_page=False)
        ctx.close()

        # ---------------- 8) /cart 상단 스캐너 ----------------
        ctx, page, st = new_page(browser, 1440, 1000)
        page.goto(BASE + "/cart", wait_until="networkidle", timeout=45000)
        page.wait_for_timeout(400)
        check("cart: 상단 ‘장바구니 캡처 올리기’ 스캐너", page.locator("[data-cs-variant='cart']").count() == 1 and "장바구니 캡처 올리기" in visible_text(page))
        check("cart: 가로 오버플로 0 · 콘솔 오류 0", overflow(page) == 0 and len(st["errors"]) == 0)
        ctx.close()

        browser.close()

    # TTFB
    for pth in ["/", "/verify", "/explore", "/ranking", "/check/airpods-pro-3", "/cart"]:
        dt, code = ttfb(pth)
        check(f"TTFB {pth}", code == 200 and dt < 1.6, f"{dt:.2f}s · HTTP {code}")

    passed = sum(1 for r in results if r["ok"])
    print(f"\nQA {passed}/{len(results)} passed")
    json.dump(results, open("/workspace/work/factbadge/_build/qa_v52_results.json", "w"), ensure_ascii=False, indent=1)
    if passed != len(results):
        sys.exit(1)


if __name__ == "__main__":
    main()
