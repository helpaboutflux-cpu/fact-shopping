#!/usr/bin/env python3
"""팩트쇼핑 (FACT shopping) v3 live E2E: SSR/HTTP checks + Playwright desktop (1440x900) & mobile (390x844).

Env:
  E2E_BASE  default https://factbadge.helpaboutflux.workers.dev
  E2E_OUT   default /workspace/work/factbadge/qa-shots
"""
import io
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from playwright.sync_api import sync_playwright

BASE = os.environ.get("E2E_BASE", "https://factbadge.helpaboutflux.workers.dev").rstrip("/")
OUT = os.environ.get("E2E_OUT", "/workspace/work/factbadge/qa-shots")
os.makedirs(OUT, exist_ok=True)

CHROME = "/workspace/.cache/chrome/chrome-linux64/chrome"
ENV = dict(os.environ)
ENV["LD_LIBRARY_PATH"] = "/workspace/.cache/libdeps/usr/lib/x86_64-linux-gnu:/workspace/.cache/chromedeps/usr/lib/x86_64-linux-gnu:/workspace/work/.libs/usr/lib/x86_64-linux-gnu"
ENV["FONTCONFIG_FILE"] = "/workspace/.fonts/fonts.conf"
ARGS = ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"]

SMART_URL = "https://smartstore.naver.com/singlegadget/products/12990038046?NaPm=ct%3Dlxyz%7Cci%3Dabc123%7Ctr%3Dsb%26sig%3Dxyz&nl-au=9876&utm_source=kakao&utm_medium=share"
NEW_SLUG = "라운드랩-자작나무-수분-선크림"
NEW_PATH = "/check/" + urllib.parse.quote(NEW_SLUG)
FORBIDDEN_ITEMS = ["coupang", "naver-shopping", "musinsa", "kurly", "baemin", "toss", "starbucks",
                   "seongsu-cafe-street", "seoul-forest", "gwangalli", "haeundae", "namsan", "gyeongbokgung", "n-seoul-tower"]

results = []


def check(name, ok, detail=""):
    ok = bool(ok)
    results.append({"name": name, "ok": ok, "detail": str(detail)[:400]})
    print(("PASS " if ok else "FAIL ") + name + ((" — " + str(detail)[:240]) if detail else ""), flush=True)
    return ok


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def http_get(path, headers=None, timeout=40, redirect=True):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "FactShop-E2E/3.0", **(headers or {})})
    opener = urllib.request.build_opener() if redirect else urllib.request.build_opener(NoRedirect)
    try:
        with opener.open(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "replace"), {k.lower(): v for k, v in r.headers.items()}
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "replace"), {k.lower(): v for k, v in e.headers.items()}


def http_bytes(path, timeout=60):
    req = urllib.request.Request(BASE + path, headers={"User-Agent": "FactShop-E2E/3.0"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read(), {k.lower(): v for k, v in r.headers.items()}
    except urllib.error.HTTPError as e:
        return e.code, b"", {k.lower(): v for k, v in e.headers.items()}


def meta(html, name):
    m = re.search(r'<meta\s+name="%s"\s+content="(.*?)"' % re.escape(name), html)
    return m.group(1) if m else ""


def og(html, prop):
    m = re.search(r'<meta\s+property="%s"\s+content="(.*?)"' % re.escape(prop), html)
    return m.group(1) if m else ""


def canonical(html):
    m = re.search(r'<link rel="canonical" href="(.*?)"', html)
    return m.group(1) if m else ""


def title_of(html):
    m = re.search(r"<title>(.*?)</title>", html)
    return m.group(1) if m else ""


EMOJI = re.compile(r"[\U0001F000-\U0001FAFF\u2600-\u27BF]")


def slot_counts(html):
    return {
        "price_live": len(re.findall(r'data-price="live"', html)),
        "price_compare": len(re.findall(r'data-price="compare"', html)),
        "slot_price": len(re.findall(r'data-slot="price"', html)),
        "slot_map": len(re.findall(r'data-slot="map"', html)),
        "slot_site": len(re.findall(r'data-slot="site"', html)),
        "slot_any": len(re.findall(r'data-slot="', html)),
    }


def no_forbidden_items(html):
    return [x for x in FORBIDDEN_ITEMS if f'data-item="{x}"' in html]


# ---------------- SSR / HTTP checks ----------------
def ssr_checks():
    # ---- home ----
    st, home, hdr = http_get("/")
    check("home 200", st == 200)
    check("home brand/nav 4 tabs: 팩트쇼핑 · 제품 검증 · 둘러보기 · 순위",
          "팩트쇼핑" in home and "FACT shopping" in home
          and all(f'<a href="{h}"' in home for h in ["/", "/verify", "/explore", "/ranking"])
          and all(t in home for t in ["제품 검증", "둘러보기", "순위"]))
    check("home hero: 오늘은 무엇을 찾아볼까요? + 통합 검색바", "오늘은 무엇을 찾아볼까요?" in home
          and 'placeholder="제품명 또는 스토어 링크 입력"' in home and 'action="/check"' in home)
    check("home 3 widgets: 오늘의 대결 · 순위(1·2·3위) · 둘러보기",
          'data-widget="duel"' in home and "오늘의 대결" in home and 'data-widget="ranking"' in home
          and "이주의 인기 제품 1·2·3위" in home and 'data-widget="explore"' in home and "대표 인기 제품" in home)
    duel_sides = re.findall(r'data-duel-side="([^"]+)"', home)
    check("home today duel = two real same-category products (date-based daily duel, not place/platform)",
          'data-duel="' in home and "VS" in home and len(duel_sides) == 2 and duel_sides[0] != duel_sides[1]
          and not no_forbidden_items(home), duel_sides)
    check("home widgets have no place/platform items", not no_forbidden_items(home))
    check("home meta/canonical/og:image + JSON-LD", bool(meta(home, "description")) and canonical(home) == BASE + "/"
          and og(home, "og:image").endswith("/og/home.png") and 'application/ld+json' in home and "WebApplication" in home)
    check("home brand icon: line SVG (no emoji, no <img> logo)", 'class="ic brand-ic"' in home and not EMOJI.search(home))

    # ---- verify ----
    st, ver, _ = http_get("/verify")
    check("verify 200: 정말로 괜찮은 제품일까요? + 스토어 링크/제품명 입력", st == 200 and "<h1>정말로 괜찮은 제품일까요?</h1>" in ver
          and 'placeholder="스토어 링크 또는 제품명 입력"' in ver)
    check("verify sections: 오늘의 비교 + 실시간 인기 (products only)", st == 200 and "오늘의 비교" in ver and "실시간 인기" in ver
          and 'class="duel"' in ver and len(re.findall(r'data-duel-side="([^"]+)"', ver)) >= 2 and ver.count('class="rank-row"') >= 5
          and not no_forbidden_items(ver))
    vs = slot_counts(ver)
    check("verify price slots (duel 2 + top5 5 = 7 compare)", vs["price_compare"] >= 7 and vs["price_compare"] == vs["slot_price"], vs)

    # ---- explore v3 ----
    st, exp, _ = http_get("/explore")
    check("explore 200: 광고 없이 고르는 인기 제품 + GenRank edition", st == 200 and "광고 없이 고르는 인기 제품." in exp and "2026-52 주" in exp)
    check("explore main banner carousel: 3 slides + indicator 1 / 3 + arrows + pause + dots",
          'data-carousel' in exp and exp.count('class="banner-slide') == 3 and 'data-carousel-indicator' in exp
          and "1 / 3" in exp and 'data-carousel-prev' in exp and 'data-carousel-next' in exp and 'data-carousel-pause' in exp
          and exp.count('data-carousel-dot=') == 3)
    check("explore banner slides: 만장일치 1위 · 급상승 주목 · 광고 없는 쇼핑 카테고리",
          "AI 6곳이 모두 꼽은 만장일치 1위" in exp and "지난주보다 순위가 오른 제품" in exp and "개 쇼핑 카테고리" in exp)
    check("explore strip banner (스토어 링크 직접 검증 CTA → /verify)",
          'data-strip-banner' in exp and "스토어 링크를 붙여넣으면" in exp and "스토어 링크로 직접 검증하기" in exp)
    m_cnt = re.search(r'data-total-count>(\d+)개', exp)
    total_products = int(m_cnt.group(1)) if m_cnt else 0
    check("explore total product count >= 900", total_products >= 900, total_products)
    chips = re.findall(r'<a class="cat-chip[^"]*"', exp)
    check("explore category chips: 전체 + 102 categories, no shop-platform/place chips", len(chips) == 103
          and "전체" in exp and "쇼핑 플랫폼" not in exp and "장소·지도" not in exp, len(chips))
    check("explore sort select: 인기순 · AI 합의 높은 순 · 급상승순", 'data-sort-select' in exp and 'value="popular"' in exp
          and 'value="consensus"' in exp and 'value="trending"' in exp and "AI 합의 높은 순" in exp and "급상승순" in exp)
    cards = re.findall(r'class="shop-card"', exp)
    check("explore shop grid page 1 = 24 cards", len(cards) == 24, len(cards))
    check("explore cards: data-kind=product + data-thumb=placeholder (no fake images, 0 <img class=sc-img>)",
          exp.count('data-kind="product"') == 24 and exp.count('data-thumb="placeholder"') == 24
          and 'data-thumb="live"' not in exp and 'class="sc-img"' not in exp)
    badges = re.findall(r'class="sc-badge[^"]*"[^>]*>.*?<span>AI (\d)/6 추천 · 광고 없음</span>', exp, re.S)
    check("explore cards: every card has 'AI N/6 추천 · 광고 없음' badge", len(badges) == 24, len(badges))
    check("explore cards: every card has a price slot (compare when Naver unconfigured)",
          exp.count('class="shop-card"') == 24 and len(re.findall(r'data-price="compare"', exp)) == 24
          and 'data-price="live"' not in exp)
    check("explore cards have placeholder monogram + category icon", exp.count('class="sc-mono"') == 24 and exp.count('class="ic sc-ph-ic"') == 24)
    check("explore no place/platform product cards", not no_forbidden_items(exp))
    check("explore pager: 더 보기 link page=2 + 1 / 41", 'data-load-more' in exp and "page=2" in exp and "1 / 41" in exp)

    st, exp2, _ = http_get("/explore?page=2")
    check("explore?page=2 200: 24 different cards + pager 2 / 41", st == 200 and exp2.count('class="shop-card"') == 24
          and re.search(r'data-item="([^"]+)"', exp2).group(1) != re.search(r'data-item="([^"]+)"', exp).group(1)
          and "2 / 41" in exp2)

    st, exp_cat, _ = http_get("/explore?cat=products-beauty-suncare")
    check("explore?cat=products-beauty-suncare → 10 sun-care cards, 헤더 '선케어 및 자외선 차단제'",
          st == 200 and exp_cat.count('class="shop-card"') == 10 and "선케어 및 자외선 차단제" in exp_cat
          and exp_cat.count('data-cat="products-beauty-suncare"') == 10
          and f'data-item="{NEW_SLUG}"' in exp_cat)
    first_pop = re.search(r'class="shop-card" data-item="([^"]+)"', exp_cat)
    check("explore suncare popular first = 라운드랩 자작나무 수분 선크림", first_pop and first_pop.group(1) == NEW_SLUG, first_pop.group(1) if first_pop else "")

    st, exp_cons, _ = http_get("/explore?sort=consensus")
    first_cons = re.search(r'class="shop-card" data-item="([^"]+)"', exp_cons)
    first_pop_all = re.search(r'class="shop-card" data-item="([^"]+)"', exp)
    check("explore?sort=consensus reorders (AI 합의 높은 순 → canon-eos-r50-2 first, selected option)",
          st == 200 and first_cons and first_cons.group(1) == "canon-eos-r50-2"
          and first_pop_all and first_pop_all.group(1) != first_cons.group(1) and 'value="consensus" selected' in exp_cons,
          first_cons.group(1) if first_cons else "")
    st, exp_trend, _ = http_get("/explore?sort=trending")
    first_trend = re.search(r'class="shop-card" data-item="([^"]+)"', exp_trend)
    check("explore?sort=trending reorders (급상승순 → 아디다스 아디제로 드롭셋 프로 first)",
          st == 200 and first_trend and first_trend.group(1) == "아디다스-아디제로-드롭셋-프로" and 'value="trending" selected' in exp_trend,
          first_trend.group(1) if first_trend else "")
    st, exp_cat_trend, _ = http_get("/explore?cat=products-beauty-suncare&sort=trending")
    first_ct = re.search(r'class="shop-card" data-item="([^"]+)"', exp_cat_trend)
    check("explore suncare + trending → 달바 워터풀 톤업 선크림 first", st == 200 and first_ct and first_ct.group(1) == "달바-워터풀-톤업-선크림"
          and exp_cat_trend.count('class="shop-card"') == 10, first_ct.group(1) if first_ct else "")
    check("explore invalid cat falls back to 전체 (all products)", http_get("/explore?cat=place")[0] == 200
          and "전체 쇼핑 제품" in http_get("/explore?cat=place")[1] and not no_forbidden_items(http_get("/explore?cat=place")[1]))

    # ---- ranking v3 ----
    st, rank, _ = http_get("/ranking")
    check("ranking 200: 이주의 인기 제품 순위 + 103 category tabs (전체 + 102)", st == 200 and "이주의 인기 제품 순위" in rank
          and rank.count('class="tab') >= 103 and "tabs-scroll" in rank, rank.count('class="tab'))
    check("ranking tabs: no 쇼핑 플랫폼/장소·지도 tabs", "쇼핑 플랫폼" not in rank and "장소·지도" not in rank and "장소·지도" not in rank)
    ranks = re.findall(r'data-podium-rank="(\d)"', rank)
    check("ranking podium DOM order = 2위 · 1위 · 3위", ranks[:3] == ["2", "1", "3"], ranks[:3])
    check("ranking all 1·2·3 = 하기스 · canon-eos-r50-2 · 레고 (AI consensus sorted)",
          'data-podium-rank="1" data-item="하기스"' in rank and 'data-podium-rank="2" data-item="canon-eos-r50-2"' in rank
          and 'data-podium-rank="3" data-item="레고"' in rank)
    check("ranking all shows top 30 (podium 3 + 27 rest rows) + rank-count",
          rank.count('class="rank-row"') == 27 and "상위 30개 표시 · 전체 983개 · 102개 쇼핑 카테고리" in rank, rank.count('class="rank-row"'))
    rs = slot_counts(rank)
    check("ranking: podium(3) + rest(27) price slots = 30 compare", rs["price_compare"] == 30 and rs["price_compare"] == rs["slot_price"], rs)
    check("ranking: no place/platform items anywhere", not no_forbidden_items(rank) and 'data-kind="place"' not in rank and 'data-kind="platform"' not in rank)
    check("ranking: no map slots (place gone)", rs["slot_map"] == 0 and rs["slot_site"] == 0)
    st, rk_phones, _ = http_get("/ranking?cat=products-electronics-phones")
    check("ranking?cat=products-electronics-phones → 이주의 스마트폰 및 태블릿 순위, 1위 galaxy-s26-ultra",
          st == 200 and "이주의 스마트폰 및 태블릿 순위" in rk_phones
          and 'data-podium-rank="1" data-item="galaxy-s26-ultra"' in rk_phones
          and rk_phones.count("podium-card") == 3 and not no_forbidden_items(rk_phones))
    st, rk_sun, _ = http_get("/ranking?cat=products-beauty-suncare")
    check("ranking?cat=products-beauty-suncare 200 + 3-item podium + 라운드랩 1위",
          st == 200 and "이주의 선케어 및 자외선 차단제 순위" in rk_sun and rk_sun.count("podium-card") == 3
          and f'data-podium-rank="1" data-item="{NEW_SLUG}"' in rk_sun)
    st, rk_place, _ = http_get("/ranking?cat=place")
    check("ranking?cat=place is not a real tab → falls back to 전체 products (no place)", st == 200
          and "이주의 인기 제품 순위" in rk_place and not no_forbidden_items(rk_place))
    st, rk_sleep, _ = http_get("/ranking?cat=products-health-sleep")
    check("ranking?cat=products-health-sleep 200 + podium", st == 200 and rk_sleep.count("podium-card") == 3 and not no_forbidden_items(rk_sleep))

    # ---- check result (legacy curated item) ----
    st, item, _ = http_get("/check/airpods-pro-3")
    check("check/airpods-pro-3 200 + title/meta/canonical/og", st == 200 and "애플 에어팟 프로 3" in title_of(item)
          and canonical(item) == BASE + "/check/airpods-pro-3" and og(item, "og:image").endswith("/og/check-airpods-pro-3.png")
          and bool(meta(item, "description")))
    check("result top: conclusion card 먼저 → verdict card", 0 < item.find("data-conclusion") < item.find("data-result")
          and 'data-tone="good"' in item and "3초 결론" in item and "추천 신뢰 높음" in item and "믿고 볼 후보" in item)
    check("result: 바로 할 일 3버튼 (대체 1위와 비교 / 최저가 · 실구매 후기 확인 / 구매 전 체크 저장)",
          all(x in item for x in ['data-todo="compare"', 'data-todo="price"', 'data-todo="check"',
                                  "대체 1위와 비교", "최저가 · 실구매 후기 확인", "구매 전 체크 저장"]))
    check("result: price slot = 가격 비교 (compare links to Naver Shopping + Danawa, exact product name)",
          'data-price="compare"' in item and 'search.shopping.naver.com/search/all?query=%EC%95%A0%ED%94%8C%20%EC%97%90%EC%96%B4%ED%8C%9F%20%ED%94%84%EB%A1%9C%203' in item
          and "search.danawa.com/dsearch.php?query=" in item and 'data-price="live"' not in item)
    check("result: AI 6곳 합의 순위 + category rank + citations + 출처",
          "AI 6곳 합의 순위" in item and "GenRank 카테고리 순위" in item and "인용 출처 1줄" in item
          and "인용 출처 더 보기" in item and "출처: GenRank.com" in item and "2026-52 주" in item and "방법론 v7.2" in item
          and "genrank.com/ko-kr/e/" in item and "genrank.com/ko-kr/q/" in item)
    check("result: 대체 1위 비교 + 구매 전 체크리스트 + price slots on alt rows",
          'id="alts"' in item and 'id="checklist"' in item and "대체 1위 비교" in item and "구매 전 체크리스트" in item
          and item.count("alt-row") >= 1 and item.find('data-slot="price"', item.find('id="alts"')) > 0)
    rs2 = slot_counts(item)
    check("result: price slots (conclusion + 4 alts + 4 related ≥ 9 compare)", rs2["price_compare"] >= 9 and rs2["price_compare"] == rs2["slot_price"], rs2)
    check("result: share + GenRank 원문 + extension zip + related", "data-share" in item and "/downloads/factbadge-extension-v1.0.0.zip" in item and "함께 비교하면 좋은 항목" in item)
    fsm = re.search(r'data-fact-score-value="([^"]+)"[^>]*data-fact-provisional="([^"]+)"[^>]*data-fact-measured-max="([^"]+)"', item)
    check("팩트 점수 on /check/airpods-pro-3: 91.1 · 잠정(65점 만점 환산) · 4 parts(2 measured) · transparent basis",
          bool(fsm) and fsm.group(1) == "91.1" and fsm.group(2) == "1" and fsm.group(3) == "65"
          and item.count('data-fs-part="') == 4 and item.count('data-fs-measured="0"') == 2
          and "잠정" in item and "가격·평점 미연결" in item and "AI 6곳 합의 47.4/50" in item and "순위 안정성 11.8/15" in item,
          fsm.groups() if fsm else None)

    # ---- check result (new catalog item, Korean slug) ----
    st, newp, _ = http_get(NEW_PATH)
    check("new product check page 200 (Korean slug percent-encoded): 라운드랩 자작나무 수분 선크림",
          st == 200 and "라운드랩 자작나무 수분 선크림" in title_of(newp) and "선케어 및 자외선 차단제" in newp
          and canonical(newp) == BASE + NEW_PATH and og(newp, "og:image").endswith("/og/check.png"))
    check("new product page: conclusion (compare tone) + 3 todo buttons + price compare slot",
          'data-conclusion' in newp and 'data-tone="compare"' in newp and "대체 1위와 비교 추천" in newp
          and all(x in newp for x in ['data-todo="compare"', 'data-todo="price"', 'data-todo="check"', 'data-price="compare"']))
    check("new product page: AI 6곳 합의 (5곳 · 평균 3.8위) + citation + alternatives + 4-week trend",
          "AI 6곳 합의" in newp and "5곳" in newp and "평균 3.8위" in newp and "인용 출처 1줄" in newp
          and "blog.naver.com" in newp and newp.count("alt-row") == 4 and "최근 4주" in newp
          and "출처: GenRank.com" in newp and "genrank.com/ko-kr/c/products-beauty-suncare" in newp)
    check("new product page: alternatives link internally to /check/… cards",
          newp.count('class="alt-link"') >= 3 and "/check/" in newp)

    # legacy place page still works (kept for SEO, excluded from ranking/explore)
    st, forest, _ = http_get("/check/seoul-forest")
    check("legacy /check/seoul-forest still 200 (compare tone, map slot) — excluded from ranking/explore only",
          st == 200 and 'data-tone="compare"' in forest and "대체 1위와 비교 추천" in forest and 'data-slot="map"' in forest)
    st, laneige, _ = http_get("/check/laneige-neo-cushion")
    check("conclusion tone=caution on /check/laneige-neo-cushion (AI 언급 적음 — 광고·후기 주의)",
          st == 200 and 'data-tone="caution"' in laneige and "AI 언급 적음" in laneige and "광고·후기 주의" in laneige)
    st, airwrap, _ = http_get("/check/dyson-airwrap")
    check("conclusion tone=neutral on /check/dyson-airwrap", st == 200 and 'data-tone="neutral"' in airwrap and "직접 비교 추천" in airwrap)

    # sim=error fallback
    st, sim_html, _ = http_get("/check/airpods-pro-3?sim=error")
    check("check ?sim=error keeps fallback banner", st == 200 and "data-fallback-banner" in sim_html and "스냅샷" in sim_html and "시뮬레이션 끄기" in sim_html)
    st, sim_home, _ = http_get("/?sim=error")
    check("home ?sim=error shows fallback banner", st == 200 and "data-fallback-banner" in sim_home)

    # extension / about / sitemap / robots
    st, ext, _ = http_get("/extension")
    check("extension 200 + zip link + install steps + permissions", st == 200 and "factbadge-extension-v1.0.0.zip" in ext
          and "chrome://extensions" in ext and "activeTab" in ext and "Manifest V3" in ext and ext.count("<details") >= 5 and "data-sim" in ext)
    st, about, _ = http_get("/about")
    check("about 200: v3 catalog routes + Serper.dev Google Shopping price integration + URL handling", st == 200 and "/categories/{key}/rankings" in about
          and "/categories/{key}/questions" in about and "/categories/{key}/history" in about
          and "SERPER_API_KEY" in about and "google.serper.dev/shopping" in about and "/api/price" in about
          and "NAVER_CLIENT_ID" in about and "2026-07-31" in about and "72시간" in about
          and "스마트스토어" in about and "판매자 슬러그" in about and "출처: GenRank.com" in about)

    st, sm, sh = http_get("/sitemap.xml")
    locs = re.findall(r"<loc>(.*?)</loc>", sm)
    checks_urls = [u for u in locs if "/check/" in u]
    check("sitemap.xml 200 + 4 tabs + all 997 check URLs (incl. new products)", st == 200 and sh.get("content-type", "").startswith("application/xml")
          and all(any(u.endswith(p) for u in locs) for p in ["/", "/verify", "/explore", "/ranking", "/extension", "/about"])
          and len(checks_urls) == 997, f"{len(checks_urls)} check urls / {len(locs)} total")
    st, rb, _ = http_get("/robots.txt")
    check("robots.txt allow + sitemap", st == 200 and "Allow: /" in rb and "Sitemap: " + BASE + "/sitemap.xml" in rb and "Disallow" not in rb)

    # sample new check pages across all categories (not all 997 — sample 24 spread evenly)
    sample = [checks_urls[int(i * (len(checks_urls) - 1) / 23)] for i in range(24)]
    bad, titles = [], set()
    for u in sample:
        path = urllib.parse.urlparse(u).path
        s2, h2, _ = http_get("/" + path.lstrip("/"))
        t = title_of(h2)
        titles.add(t)
        if not (s2 == 200 and "출처: GenRank.com" in h2 and "data-conclusion" in h2 and t and "data-result" in h2):
            bad.append((path, s2))
    check("24 sampled check pages (spread across catalog): 200 + conclusion + source line + unique titles", not bad and len(titles) == len(sample), bad[:4])

    # ---- api/health ----
    st, health, _ = http_get("/api/health")
    h = json.loads(health) if st == 200 else {}
    check("api/health: factshop v3.1 + api key configured + Serper price config (unconfigured honest, 72h cache + KV) + catalog counts",
          st == 200 and h.get("ok") is True and h.get("service") == "factshop" and h.get("brand") == "팩트쇼핑"
          and h.get("version") == "3.1.0" and h.get("api_key_configured") is True
          and h.get("price", {}).get("configured") is False and h.get("price", {}).get("provider") == "serper-google-shopping"
          and h.get("price", {}).get("upstream") == "https://google.serper.dev/shopping" and h.get("price", {}).get("timeout_ms") == 6000
          and h.get("price", {}).get("cache_seconds") == 259200 and h.get("price", {}).get("cache_hours") == 72
          and h.get("price", {}).get("cache", {}).get("cache_api") is True and h.get("price", {}).get("cache", {}).get("kv") is True
          and h.get("cache", {}).get("price_seconds") == 259200 and h.get("cache", {}).get("price_cache_hours") == 72
          and h.get("cache", {}).get("price_cache_kv") is True and h.get("cache", {}).get("price_cache_api") is True
          and h.get("price", {}).get("legacy_naver_shopping_api_ended") == "2026-07-31"
          and h.get("reviews", {}).get("configured") is False and h.get("reviews", {}).get("provider") == "serper-google-reviews"
          and h.get("reviews", {}).get("endpoints", {}).get("search") == "https://google.serper.dev/search"
          and h.get("reviews", {}).get("endpoints", {}).get("videos") == "https://google.serper.dev/videos"
          and h.get("reviews", {}).get("images_endpoint_used") is False and h.get("reviews", {}).get("cache_seconds") == 259200
          and h.get("fact_score", {}).get("version") == "1.0" and h.get("fact_score", {}).get("total") == 100
          and h.get("fact_score", {}).get("weights") == {"ai": 50, "stability": 15, "price": 20, "rating": 15}
          and h.get("fact_score", {}).get("provisional_rescale") is True and h.get("fact_score", {}).get("zero_when_no_ai_mention") is True
          and h.get("counts", {}).get("products", 0) >= 900 and h.get("counts", {}).get("product_categories", 0) == 102
          and h.get("counts", {}).get("categories", 0) == 102
          and h.get("extension", {}).get("bytes", 0) > 10000, h.get("counts"))
    zip_bytes_expected = h.get("extension", {}).get("bytes")

    # ---- 팩트 점수 (100점 만점): /ranking · /explore 칩, /about 공식 산정 방식 ----
    check("팩트 점수 on /ranking + /explore: chips on ranked products (≥3) and every explore card (24) + 잠정 badge",
          len(re.findall(r"data-fact-score-chip", rank)) >= 3 and len(re.findall(r"data-fact-score-chip", exp)) == 24
          and 'data-fact-score-chip' in rank and re.search(r'data-fact-score-chip[^>]*data-fact-provisional="1"', exp) is not None
          and "팩트 점수" in rank and "팩트 점수" in exp)
    check("팩트 점수 official disclosure on /about: weights 50/15/20/15 + 잠정 환산 + AI 0/6 rule + 표시 위치",
          "팩트 점수 (100점 만점)" in about and "<strong>50점</strong>" in about and "<strong>15점</strong>" in about
          and "<strong>20점</strong>" in about and "잠정 환산" in about and "AI 0/6" in about and "SERPER_API_KEY" in about
          and "data-fact-score-value" in about)

    # ---- api/price: honest fallback when keys absent ----
    q = urllib.parse.quote("삼성 갤럭시 S26 울트라")
    st, pr_body, pr_hdr = http_get(f"/api/price?q={q}")
    pr = json.loads(pr_body) if st == 200 else {}
    check("api/price?q=… → 200 configured:false, matched:false, amount:null, image:null, provider serper-google-shopping (no invented numbers)",
          st == 200 and pr.get("ok") is True and pr.get("configured") is False and pr.get("matched") is False
          and pr.get("amount") is None and pr.get("amountText") is None and pr.get("image") is None and pr.get("offers") == []
          and pr.get("alternates") == [] and pr.get("rating") is None and pr.get("ratingCount") is None
          and pr.get("source") is None and pr.get("provider") == "serper-google-shopping" and pr.get("error") is None
          and "SERPER_API_KEY" in (pr.get("note") or ""), pr.get("configured"))
    check("api/price compare links: Naver Shopping + Danawa + Coupang exact product name + fallbackLinks + CORS + cache header",
          pr.get("links", {}).get("naver", "").startswith("https://search.shopping.naver.com/search/all?query=" + q)
          and pr.get("links", {}).get("danawa", "").startswith("https://search.danawa.com/dsearch.php?query=" + q)
          and pr.get("links", {}).get("coupang", "").startswith("https://www.coupang.com/np/search?q=" + q)
          and pr.get("fallbackLinks") == pr.get("links")
          and pr_hdr.get("access-control-allow-origin") == "*" and "max-age" in pr_hdr.get("cache-control", ""))
    st, pr_nf, _ = http_get(f"/api/price?q={urllib.parse.quote('샤오미 18 프로맥스')}")
    prn = json.loads(pr_nf) if st == 200 else {}
    check("api/price 샤오미 18 프로맥스 → exact query echoed, honest unconfigured fallback (no wrong product data)",
          st == 200 and prn.get("query") == "샤오미 18 프로맥스" and prn.get("matched") is False and prn.get("amount") is None)

    # ---- api/reviews: Serper.dev /search + /videos (never /images); honest fallback when SERPER_API_KEY absent ----
    rq_raw = "샤오미 18 프로맥스"
    rq = urllib.parse.quote(rq_raw)
    st, rv_body, rv_hdr = http_get(f"/api/reviews?q={rq}")
    rvj = json.loads(rv_body) if st == 200 else {}
    check("api/reviews?q=… → 200 configured:false, reviews[] videos[] empty, no fake reviews, provider serper-google-reviews",
          st == 200 and rvj.get("ok") is True and rvj.get("configured") is False and rvj.get("reviews") == [] and rvj.get("videos") == []
          and rvj.get("query") == rq_raw and rvj.get("error") is None and rvj.get("provider") == "serper-google-reviews"
          and "SERPER_API_KEY" in (rvj.get("note") or ""), rvj.get("note"))
    check("api/reviews links: 네이버 블로그 · 유튜브 · 다나와 with exact query + fallbackLinks + CORS + cache header",
          rvj.get("links", {}).get("naverBlog", "").startswith("https://search.naver.com/search.naver") and rq in rvj.get("links", {}).get("naverBlog", "")
          and rvj.get("links", {}).get("youtube", "").startswith("https://www.youtube.com/results?search_query=") and rq in rvj.get("links", {}).get("youtube", "")
          and rvj.get("links", {}).get("danawa", "").startswith("https://search.danawa.com/dsearch.php?query=") and rq in rvj.get("links", {}).get("danawa", "")
          and rvj.get("fallbackLinks") == rvj.get("links")
          and rv_hdr.get("access-control-allow-origin") == "*" and "max-age" in rv_hdr.get("cache-control", ""))
    check("api/reviews never exposes /images endpoint or thumbnail data in fallback",
          rvj.get("images_endpoint_used") is None and "serper.dev/images" not in rv_body and "thumbnail" not in rvj)
    st, pr_html, _ = http_get(f"/api/price?q={urllib.parse.quote(SMART_URL)}")
    check("api/price with a raw store URL is not treated as a product name", st == 200 and json.loads(pr_html).get("matched") is False)

    # ---- api/badge live (tolerant of quota fallback) + sim + etag ----
    qb = urllib.parse.quote("에어팟 프로 3")
    st, b1, h1 = http_get(f"/api/badge?q={qb}")
    d1 = json.loads(b1) if st == 200 else {}
    ok_name = d1.get("name") in ("Apple AirPods Pro 3", "애플 에어팟 프로 3")
    check("api/badge: matched + category rank 1 + 6-model consensus (>=4) + citation + conclusion good + sourceLine",
          st == 200 and d1.get("matched") is True and ok_name
          and d1.get("category", {}).get("rank") == 1 and d1.get("consensus", {}).get("of") == 6
          and d1.get("consensus", {}).get("mentioned", 0) >= 4 and d1.get("citation", {}).get("url", "").startswith("http")
          and d1.get("sourceLine") == "출처: GenRank.com" and d1.get("conclusion", {}).get("tone") == "good"
          and d1.get("conclusion", {}).get("label") == "추천 신뢰 높음", (d1.get("name"), d1.get("stale"), d1.get("fallbackReason")))
    check("api/badge CORS + ETag + cache header", h1.get("access-control-allow-origin") == "*" and bool(h1.get("etag")) and "max-age" in h1.get("cache-control", ""))
    st3, _, _ = http_get(f"/api/badge?q={qb}", headers={"If-None-Match": h1.get("etag", "")})
    check("api/badge ETag conditional → 304", st3 == 304, st3)
    st, se, _ = http_get("/api/badge?q=" + urllib.parse.quote("쿠팡") + "&sim=error")
    de = json.loads(se) if st == 200 else {}
    check("api/badge ?sim=error → snapshot fallback flags (stale/simulated/fallbackReason)",
          st == 200 and de.get("matched") is True and de.get("stale") is True
          and de.get("simulated") is True and de.get("fallbackReason") == "sim" and "스냅샷" in de.get("message", ""))
    st, bnew, _ = http_get("/api/badge?q=" + urllib.parse.quote(NEW_SLUG) + "&sim=error")
    dbn = json.loads(bnew) if st == 200 else {}
    check("api/badge ?sim=error on a new Korean-slug product → snapshot matched + consensus + citation",
          st == 200 and dbn.get("matched") is True and dbn.get("slug") == NEW_SLUG
          and dbn.get("consensus", {}).get("mentioned") == 5 and len(dbn.get("citations", [])) >= 1
          and dbn.get("categoryLabel") == "선케어 및 자외선 차단제")

    # ---- URL bug regression: smartstore seller slug must NEVER become a product name ----
    smart_q = urllib.parse.quote(SMART_URL)
    st, rj, _ = http_get(f"/api/resolve-url?url={smart_q}")
    r = json.loads(rj) if st == 200 else {}
    rv, mt = r.get("resolved", {}), r.get("meta") or {}
    check("resolve-url: tracking stripped (NaPm/nl-au/utm), seller slug not a query, fetch allowed",
          st == 200 and rv.get("fromUrl") is True and rv.get("host") == "smartstore.naver.com" and rv.get("needsFetch") is True
          and rv.get("allowed") is True and not rv.get("query") and "NaPm" not in (rv.get("cleanUrl") or "")
          and "nl-au" not in (rv.get("cleanUrl") or "") and "utm_" not in (rv.get("cleanUrl") or "")
          and "singlegadget" not in (rv.get("query") or ""), rv)
    print("  INFO resolve-url meta:", {k: mt.get(k) for k in ("ok", "reason", "status", "title")}, flush=True)

    st, raw_page, rh = http_get(f"/check?q={smart_q}", redirect=False)
    if mt.get("ok") and mt.get("title") and "갤럭시" in (mt.get("title") or ""):
        if st == 302:
            loc = rh.get("location", "")
            check("smartstore URL (og:title OK) → Galaxy product redirect, never torriden", "/check/galaxy-s26-ultra" in loc and "torriden" not in loc, loc)
        else:
            check("smartstore URL (og:title OK) → Galaxy result, never torriden", st == 200 and "갤럭시" in raw_page and "data-result" in raw_page
                  and "토리든 다이브인 세럼" not in raw_page and "/check/torriden-serum" not in raw_page and rh.get("location") is None)
    else:
        check("smartstore URL (fetch blocked) → 200 honest page, NO redirect", st == 200 and not rh.get("location"), f"status {st} reason {mt.get('reason')}")
        check("smartstore URL fallback: 링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요",
              "링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요" in raw_page and "data-url-unreadable" in raw_page)
        check("smartstore URL fallback: never lands on torriden serum (no data-result, no 토리든)",
              "data-result" not in raw_page and "토리든" not in raw_page and "/check/torriden-serum" not in raw_page
              and "singlegadget" not in re.sub(r'url-fail-url">[^<]*', "", raw_page).replace("data-host", ""))
        m = re.search(r'data-reason="([^"]+)"', raw_page)
        check("smartstore URL fallback shows an honest reason (timeout/blocked/login/rate-limited/http)",
              bool(m) and m.group(1) in ("timeout", "blocked", "login", "rate-limited", "http", "no-title", "network", "content-type"), m.group(1) if m else None)

    st, bb, _ = http_get(f"/api/badge?url={smart_q}")
    db = json.loads(bb) if st == 200 else {}
    if mt.get("ok") and "갤럭시" in (mt.get("title") or ""):
        check("api/badge?url=smartstore → Galaxy, never torriden", st == 200 and "토리든" not in str(db.get("name")) and "갤럭시" in (db.get("name") or ""))
    else:
        check("api/badge?url=smartstore → matched:false + honest urlUnreadable message (never torriden)",
              st == 200 and db.get("matched") is False and db.get("urlUnreadable") is True
              and "링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요" in (db.get("message") or "")
              and "토리든" not in (db.get("name") or ""))

    for raw, target in [
        ("https://search.shopping.naver.com/search/all?query=스타벅스", "/check/starbucks"),
        ("https://map.naver.com/p/search/성수동 카페거리", "/check/seongsu-cafe-street"),
        ("에어팟 프로 3", "/check/airpods-pro-3"),
        ("쿠팡 로켓배송", "/check/coupang"),
        ("라운드랩 자작나무 수분 선크림", NEW_PATH),
    ]:
        st, _, rh = http_get("/check?q=" + urllib.parse.quote(raw), redirect=False)
        loc = urllib.parse.unquote(rh.get("location", ""))
        check(f"/check?q={raw[:30]} → 302 {urllib.parse.unquote(target)}", st == 302 and loc.endswith(urllib.parse.unquote(target)), f"{st} {loc[:120]}")

    for raw, forbidden in [
        ("갤럭시워치 9", "galaxy-s26-ultra"),
        ("에어팟 프로 3 케이스", "airpods-pro-3"),
        ("갤럭시 S26 울트라 케이스", "galaxy-s26-ultra"),
        ("singlegadget", "torriden-serum"),
        ("12990038046", "torriden-serum"),
    ]:
        st, _, rh = http_get("/check?q=" + urllib.parse.quote(raw), redirect=False)
        loc = rh.get("location", "")
        check(f"/check?q={raw} never auto-redirects to {forbidden}", not (st == 302 and forbidden in loc), f"{st} {loc[:120]}")

    st, unmatched, _ = http_get("/check?q=" + urllib.parse.quote("zzqqxx없는상품명98765"))
    check("unknown product → 순위에 없음 UI (안내 + 직접 다시 검색)", st == 200 and "순위에 없음" in unmatched and "아직 GenRank 983개 검증 목록에 없는 제품이에요" in unmatched and "직접 다시 검색" in unmatched)

    # ---- 2026-12-26 cross-brand mismatch bug: 샤오미 18 프로맥스 must NEVER jump to 애플 아이폰 18 프로 맥스 ----
    xiaomi_raw = "샤오미 18 프로맥스"
    xiaomi_q = urllib.parse.quote(xiaomi_raw)
    st, xo, xh = http_get(f"/check?q={xiaomi_q}", redirect=False)
    check("샤오미 18 프로맥스 → 200 (no 302) — never redirects to iphone-18-pro-max / any other brand",
          st == 200 and not xh.get("location") and "data-result" not in xo and "iphone-18-pro-max" not in xo
          and "애플 아이폰 18" not in xo and 'data-verdict="unlisted"' in xo, f"{st} {xh.get('location')}")
    check("순위에 없음 screen: badge + 안내 문구 + '아직 GenRank 983개 검증 목록에 없는 제품이에요'",
          "순위에 없음" in xo and "AI 6곳 상위 추천 목록에 없거나 아직 미수집된 제품" in xo
          and "아직 GenRank 983개 검증 목록에 없는 제품이에요" in xo and "data-unlisted-verdict" in xo)
    check("순위에 없음 reviews: 키 미연결 → 정확한 검색어 그대로 네이버 블로그·유튜브·다나와 후기 링크 3종, no fake rating",
          all(f'data-review-link="{k}"' in xo for k in ("naver-blog", "youtube", "danawa"))
          and "search.naver.com/search.naver" in xo and f"search_query={xiaomi_q}" in xo
          and f"search.danawa.com/dsearch.php?query={xiaomi_q}" in xo
          and 'data-review-live' not in xo and not re.search(r"평점 \d", xo))
    check("순위에 없음 price: exact-query compare slot (Serper when key set) + Naver/Danawa/Coupang direct links",
          f'data-price-q="{xiaomi_raw}"' in xo and f"search.shopping.naver.com/search/all?query={xiaomi_q}" in xo
          and f"search.danawa.com/dsearch.php?query={xiaomi_q}" in xo and f"coupang.com/np/search?q={xiaomi_q}" in xo
          and 'data-price="compare"' in xo)
    check("팩트 점수 on 순위에 없음 page: AI 0/50 provisional (value 0 · measured max 50) — never invented",
          'data-fact-score-value="0"' in xo and 'data-fact-provisional="1"' in xo and 'data-fact-measured-max="50"' in xo
          and "순위에 없음 — AI 6곳 상위 추천 목록에 없어 0/50" in xo)
    check("순위에 없음 category: 같은 카테고리(스마트폰 및 태블릿) AI 6곳 합의 1~3위 + 1위 galaxy-s26-ultra",
          'data-unlisted-category="products-electronics-phones"' in xo and xo.count("data-unlisted-top=") == 3
          and 'data-unlisted-top="galaxy-s26-ultra"' in xo and "스마트폰 및 태블릿 · AI 6곳 합의 1~3위" in xo
          and 'data-unlisted-top="iphone-18-pro-max"' not in xo)

    for raw in ["샤오미 18 프로 맥스", "Xiaomi 18 Pro Max", "삼성 아이폰 18", "LG 갤럭시 S26", "애플 갤럭시 S26 울트라", "구글 갤럭시 S26 울트라"]:
        st, _, rh = http_get("/check?q=" + urllib.parse.quote(raw), redirect=False)
        loc = urllib.parse.unquote(rh.get("location", ""))
        check(f"cross-brand guard: {raw} → no redirect to another brand (200 순위에 없음)",
              st == 200 and not rh.get("location"), f"{st} {loc[:120]}")

    for raw, slug in [("아이폰 18 프로 맥스", "iphone-18-pro-max"), ("갤럭시 S26 울트라", "galaxy-s26-ultra"), ("다이슨 에어랩", "dyson-airwrap")]:
        st, _, rh = http_get("/check?q=" + urllib.parse.quote(raw), redirect=False)
        loc = urllib.parse.unquote(rh.get("location", ""))
        check(f"normal search intact: {raw} → 302 /check/{slug}", st == 302 and loc.endswith("/check/" + slug), f"{st} {loc[:120]}")

    st, xb, _ = http_get("/api/badge?q=" + xiaomi_q)
    xbj = json.loads(xb) if st == 200 else {}
    check("api/badge 샤오미 18 프로맥스 → never an apple iphone payload (matched:false or real Xiaomi entity)",
          st == 200 and "아이폰" not in str(xbj.get("name")) and (xbj.get("matched") is False or "샤오미" in str(xbj.get("name"))),
          (st, xbj.get("matched"), xbj.get("name")))
    st, _, _ = http_get("/check/no-such-item")
    check("unknown check slug → 404", st == 404)
    st, _, _ = http_get("/no-such-page")
    check("unknown page → 404", st == 404)

    # extension zip
    st, zb, zh = http_bytes("/downloads/factbadge-extension-v1.0.0.zip")
    ok_zip = st == 200 and zb[:2] == b"PK"
    names = []
    if ok_zip:
        try:
            z = zipfile.ZipFile(io.BytesIO(zb)); names = z.namelist()
            man = json.loads(z.read("manifest.json"))
            ok_zip = man.get("manifest_version") == 3 and "content.js" in names and "popup.html" in names and "popup.js" in names
        except Exception as e:  # noqa: BLE001
            ok_zip = False; names = [str(e)]
    check("existing extension zip 200 + valid MV3 + no secrets", ok_zip and (zip_bytes_expected is None or len(zb) == zip_bytes_expected)
          and b"grk_" not in zb and b"GENRANK_API_KEY" not in zb and b"NAVER_CLIENT_SECRET" not in zb and b"SERPER_API_KEY" not in zb, f"{len(zb)} bytes · {len(names)} files")

    # OG images (legacy dedicated cards + generic check.png)
    bad = []
    for n in ["home", "extension", "about", "check", "check-airpods-pro-3", "check-coupang"]:
        st, body, hdr = http_bytes(f"/og/{n}.png")
        if not (st == 200 and hdr.get("content-type", "").startswith("image/png") and body[:8] == b"\x89PNG\r\n\x1a\n" and len(body) > 15000):
            bad.append(f"{n}:{st}")
    check("OG PNG assets served (incl. generic check.png for new catalog items)", not bad, bad)

    # design tokens / no emoji / no secret leak
    check("no emoji in SSR pages", all(not EMOJI.search(x) for x in [home, ver, exp, exp2, exp_cat, rank, rk_phones, item, newp, xo]))
    st, css, _ = http_get("/styles.css")
    low = css.lower()
    check("design tokens: white / warm gray / ink / deep green / amber / blue + no gradient + Pretendard",
          "#047857" in low and "#111827" in low and "#f5f5f4" in low and "#b45309" in low and "#1d4ed8" in low
          and "linear-gradient" not in low and "radial-gradient" not in low and "conic-gradient" not in low and "pretendard" in low)
    check("v3 explore CSS: mobile 2-col default + 4-col desktop (min-width: 960px) + aspect-ratio 1/1",
          "grid-template-columns: repeat(2, minmax(0, 1fr))" in css and "grid-template-columns: repeat(4, minmax(0, 1fr))" in css
          and "aspect-ratio: 1 / 1" in css and "-webkit-line-clamp: 2" in css)
    key = os.environ.get("GENRANK_API_KEY") or ""
    leaked = any((key and key in x) or "grk_" in x for x in [home, ver, exp, rank, item, newp, b1, se])
    check("no API key / grk_ in served HTML or API JSON", not leaked)


# ---------------- Playwright flows ----------------
def launch_browser(p):
    last = None
    for _ in range(4):
        try:
            return p.chromium.launch(executable_path=CHROME, headless=True, args=ARGS, env=ENV)
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(6)
    raise last


def first_grid_slugs(pg, n=4):
    return pg.locator("[data-shop-grid] .shop-card").evaluate_all("(els, n) => els.slice(0, n).map(e => e.getAttribute('data-item'))", n)


def run_browser():
    with sync_playwright() as p:
        browser = launch_browser(p)

        # ================= desktop 1440x900 =================
        ctx = browser.new_context(viewport={"width": 1440, "height": 900}, permissions=["clipboard-read", "clipboard-write"])
        pg = ctx.new_page(); pg.set_default_timeout(30000)
        errs = []
        pg.on("console", lambda m: errs.append("console: " + m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))

        def no_overflow(label):
            ov = pg.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            check(f"desktop {label}: no horizontal overflow", ov <= 0, ov)

        # home
        pg.goto(BASE + "/", wait_until="domcontentloaded"); pg.wait_for_timeout(900)
        pg.screenshot(path=os.path.join(OUT, "v3-desktop-home.png"))
        no_overflow("home")
        check("desktop home: 3 widgets in one row (duel / rank / explore)",
              pg.locator(".widgets .widget").count() == 3
              and pg.locator('[data-widget="duel"]').is_visible() and pg.locator('[data-widget="ranking"]').is_visible()
              and pg.locator('[data-widget="explore"]').is_visible())
        boxes = [pg.locator('[data-widget="duel"]').bounding_box(), pg.locator('[data-widget="ranking"]').bounding_box(), pg.locator('[data-widget="explore"]').bounding_box()]
        check("desktop home: widgets are side by side (same row)", all(boxes) and abs(boxes[0]["y"] - boxes[1]["y"]) < 40 and abs(boxes[1]["y"] - boxes[2]["y"]) < 40)
        duel_txt = pg.locator('[data-widget="duel"]').inner_text()
        check("desktop home: duel shows two real products + VS (date-based daily duel)",
              pg.locator('[data-widget="duel"] [data-duel-side]').count() == 2 and "VS" in duel_txt
              and pg.locator('[data-widget="duel"] [data-price="compare"]').count() == 2, duel_txt[:80])
        check("desktop home: rank widget 1·2·3 + price slots + products only", pg.locator('[data-widget="ranking"] .wrank-row').count() == 3
              and pg.locator('[data-widget="ranking"] [data-price="compare"]').count() == 3
              and pg.locator('[data-widget="explore"] [data-item]').count() == 1)
        home_items = pg.locator("[data-item]").evaluate_all("els => els.map(e => e.getAttribute('data-item'))")
        check("desktop home: no place/platform items in any widget", not any(x in FORBIDDEN_ITEMS for x in home_items), [x for x in home_items if x in FORBIDDEN_ITEMS])

        # search flow: home → /check/airpods-pro-3
        pg.fill("#q", "애플 에어팟 프로 3")
        pg.click("form[data-search-form] button[type=submit]")
        pg.wait_for_url("**/check/airpods-pro-3", timeout=25000); pg.wait_for_timeout(500)
        check("desktop: keyword search → /check/airpods-pro-3", pg.locator("[data-result]").count() == 1 and "애플 에어팟 프로 3" in pg.content())
        pg.screenshot(path=os.path.join(OUT, "v3-desktop-check.png"))
        concl = pg.locator("[data-conclusion]")
        check("desktop result: conclusion card visible with 3 todo buttons", concl.is_visible()
              and concl.locator('[data-todo="compare"]').is_visible() and concl.locator('[data-todo="price"]').is_visible() and concl.locator('[data-todo="check"]').is_visible())
        check("desktop result: conclusion badge = 추천 신뢰 높음 / 믿고 볼 후보", "추천 신뢰 높음" in concl.inner_text() and "믿고 볼 후보" in concl.inner_text())
        check("desktop result: 팩트 점수 block visible in conclusion (91.1 · 잠정 · 4 parts)",
              concl.locator("[data-fact-score]").is_visible() and concl.locator("[data-fact-score]").get_attribute("data-fact-score-value") == "91.1"
              and concl.locator("[data-fact-score] .fs-part").count() == 4 and "잠정" in concl.locator("[data-fact-score]").inner_text())
        price_href = concl.locator('[data-slot="price"] .ps-link').first.get_attribute("href")
        check("desktop result: price slot compare → Naver Shopping search (new tab)", price_href.startswith("https://search.shopping.naver.com/search/all?query="), price_href[:70])
        check("desktop result: Danawa compare link present", concl.locator('[data-slot="price"] .ps-alt a').count() == 2
              and "search.danawa.com" in concl.locator('[data-slot="price"] .ps-alt a').nth(1).get_attribute("href"))

        pg.locator('[data-todo="compare"]').click(); pg.wait_for_timeout(400)
        check("desktop todo①: scrolls to #alts (대체 1위 비교)", pg.url.endswith("#alts") and pg.locator("#alts").is_visible()
              and pg.locator("#alts").evaluate("el => el.getBoundingClientRect().top < window.innerHeight"))

        boxes_c = pg.locator("[data-checklist] input[type=checkbox]")
        check("desktop: checklist has 5 items", boxes_c.count() == 5, boxes_c.count())
        pg.locator("[data-checklist] label").nth(0).click()
        pg.locator("[data-checklist] label").nth(2).click()
        pg.wait_for_timeout(200)
        prog = pg.locator("[data-check-progress]").inner_text()
        pg.evaluate("window.scrollTo(0,0)")
        pg.locator('[data-todo="check"]').click(); pg.wait_for_timeout(400)
        check("desktop todo③: scrolls to #checklist (구매 전 체크 저장)", pg.url.endswith("#checklist") and pg.locator("#checklist").is_visible())
        pg.reload(wait_until="domcontentloaded"); pg.wait_for_timeout(500)
        prog2 = pg.locator("[data-check-progress]").inner_text()
        stored = pg.evaluate("JSON.parse(localStorage.getItem('factbadge.v1') || '{}').checks")
        check("desktop: checklist saved to localStorage + persists after reload", prog.strip() == "2 / 5" and prog2.strip() == "2 / 5"
              and isinstance(stored, dict) and any(len(v) == 5 and sum(1 for x in v if x) == 2 for v in stored.values()), f"{prog} → {prog2}")

        pg.click("[data-share]"); pg.wait_for_timeout(500)
        toast = pg.locator(".toast").inner_text() if pg.locator(".toast").count() else ""
        check("desktop: share link copy → toast", "복사" in toast, toast)

        pg.goto(BASE + "/check/airpods-pro-3?sim=error", wait_until="domcontentloaded"); pg.wait_for_timeout(400)
        check("desktop: ?sim=error fallback banner visible", pg.locator("[data-fallback-banner]").is_visible() and "스냅샷" in pg.locator("[data-fallback-banner]").inner_text())

        # verify page
        pg.goto(BASE + "/verify", wait_until="domcontentloaded"); pg.wait_for_timeout(700)
        no_overflow("verify")
        check("desktop verify: 오늘의 비교 duel + 실시간 인기 top5", pg.locator("#today-compare .duel").count() == 1 and pg.locator("#live-popular .rank-row").count() == 5)
        pg.screenshot(path=os.path.join(OUT, "v3-desktop-verify.png"))

        # URL regression through the real UI (home search box)
        pg.goto(BASE + "/", wait_until="domcontentloaded"); pg.wait_for_timeout(500)
        pg.fill("#q", SMART_URL)
        pg.click("form[data-search-form] button[type=submit]")
        pg.wait_for_load_state("domcontentloaded"); pg.wait_for_timeout(1500)
        cur = pg.url
        if "/check/torriden-serum" in cur:
            check("desktop UI: smartstore URL never lands on torriden serum", False, cur)
        elif "url-unreadable" in pg.content() or pg.locator("[data-url-unreadable]").count() > 0:
            pg.screenshot(path=os.path.join(OUT, "v3-desktop-url-fail.png"))
            check("desktop UI: smartstore URL → honest '링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요'",
                  "링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요" in pg.content()
                  and pg.locator("[data-result]").count() == 0 and "토리든" not in pg.content())
            check("desktop UI: URL fail page keeps a direct product-name input form", pg.locator("#q-direct").is_visible()
                  and "상품명 직접 입력" in pg.locator("#q-direct").get_attribute("placeholder"))
            pg.fill("#q-direct", "갤럭시 S26 울트라")
            pg.locator("[data-url-unreadable] button[type=submit]").click()
            pg.wait_for_url("**/check/galaxy-s26-ultra", timeout=25000)
            check("desktop UI: direct product name from fail page → /check/galaxy-s26-ultra", "/check/galaxy-s26-ultra" in pg.url)
        else:
            check("desktop UI: smartstore URL resolved via og:title → Galaxy, never torriden",
                  ("갤럭시" in pg.content()) and ("토리든 다이브인 세럼" not in pg.content()) and "/check/torriden-serum" not in cur, cur)

        # ===== explore desktop v3 =====
        pg.goto(BASE + "/explore", wait_until="domcontentloaded"); pg.wait_for_timeout(700)
        pg.screenshot(path=os.path.join(OUT, "v3-desktop-explore.png"))
        no_overflow("explore")
        check("desktop explore: carousel visible with 3 slides + prev/next/pause controls",
              pg.locator(".main-banner").is_visible() and pg.locator(".banner-slide").count() == 3
              and pg.locator("[data-carousel-prev]").is_visible() and pg.locator("[data-carousel-next]").is_visible()
              and pg.locator("[data-carousel-pause]").is_visible())
        ind0 = pg.locator("[data-carousel-indicator]").inner_text().strip()
        check("desktop explore: carousel indicator starts at 1 / 3", ind0 == "1 / 3", ind0)
        # autoplay → 2 / 3
        pg.wait_for_timeout(5600)
        ind1 = pg.locator("[data-carousel-indicator]").inner_text().strip()
        check("desktop explore: carousel autoplay advances to 2 / 3", ind1 == "2 / 3", ind1)
        # pause stops autoplay
        pg.locator("[data-carousel-pause]").click(); pg.wait_for_timeout(200)
        paused_attr = pg.locator("[data-carousel-pause]").get_attribute("aria-pressed")
        paused_txt = pg.locator("[data-carousel-pause]").inner_text().strip()
        pg.wait_for_timeout(5600)
        ind2 = pg.locator("[data-carousel-indicator]").inner_text().strip()
        check("desktop explore: pause button stops autoplay (aria-pressed=true, label 재생, indicator stays 2 / 3)",
              paused_attr == "true" and paused_txt == "재생" and ind2 == "2 / 3", f"{paused_attr}/{paused_txt}/{ind2}")
        pg.locator("[data-carousel-pause]").click(); pg.wait_for_timeout(200)
        # prev / next / dot
        pg.locator("[data-carousel-prev]").click(); pg.wait_for_timeout(700)
        ind3 = pg.locator("[data-carousel-indicator]").inner_text().strip()
        pg.locator("[data-carousel-next]").click(); pg.wait_for_timeout(700)
        ind4 = pg.locator("[data-carousel-indicator]").inner_text().strip()
        pg.locator("[data-carousel-dot='2']").click(); pg.wait_for_timeout(700)
        ind5 = pg.locator("[data-carousel-indicator]").inner_text().strip()
        check("desktop explore: prev → 1 / 3, next → 2 / 3, dot 3 → 3 / 3", ind3 == "1 / 3" and ind4 == "2 / 3" and ind5 == "3 / 3", f"{ind3} {ind4} {ind5}")
        check("desktop explore: strip banner visible with CTA to /verify",
              pg.locator("[data-strip-banner]").is_visible() and pg.locator("[data-strip-banner] a").first.get_attribute("href") == "/verify")

        # 4-col grid
        ys = pg.locator("[data-shop-grid] .shop-card").evaluate_all("els => els.slice(0, 5).map(e => Math.round(e.getBoundingClientRect().top))")
        check("desktop explore: 4-column product grid (first 4 cards same y, 5th on next row)", len(ys) == 5 and len(set(ys[:4])) == 1 and ys[4] > ys[0], ys)
        check("desktop explore: 24 cards on page 1, all product + placeholder thumb + badge + price",
              pg.locator("[data-shop-grid] .shop-card").count() == 24
              and pg.locator("[data-shop-grid] .shop-card[data-kind='product']").count() == 24
              and pg.locator("[data-shop-grid] [data-thumb='placeholder']").count() == 24
              and pg.locator("[data-shop-grid] img.sc-img").count() == 0
              and pg.locator("[data-shop-grid] .sc-badge").count() == 24
              and pg.locator("[data-shop-grid] [data-price='compare']").count() == 24)
        first_badge = pg.locator("[data-shop-grid] .sc-badge").first.inner_text()
        check("desktop explore: card badge format 'AI N/6 추천 · 광고 없음'", bool(re.search(r"AI \d/6 추천 · 광고 없음", first_badge)), first_badge)

        # sort select → consensus
        before_pop = first_grid_slugs(pg, 1)
        pg.select_option("[data-sort-select]", "consensus")
        pg.wait_for_url("**/explore?cat=all&sort=consensus*", timeout=15000); pg.wait_for_timeout(600)
        after_cons = first_grid_slugs(pg, 1)
        check("desktop explore: sort select 'AI 합의 높은 순' → URL sort=consensus + order changes (canon-eos-r50-2 first)",
              "sort=consensus" in pg.url and pg.locator("[data-sort-select]").input_value() == "consensus"
              and after_cons == ["canon-eos-r50-2"] and after_cons != before_pop, f"{before_pop} → {after_cons}")
        pg.select_option("[data-sort-select]", "trending")
        pg.wait_for_url("**/explore?cat=all&sort=trending*", timeout=15000); pg.wait_for_timeout(600)
        after_trend = first_grid_slugs(pg, 1)
        check("desktop explore: sort select '급상승순' → URL sort=trending + 아디다스 아디제로 드롭셋 프로 first",
              "sort=trending" in pg.url and after_trend == ["아디다스-아디제로-드롭셋-프로"], after_trend)

        # category chip click → suncare, then trending sort
        pg.goto(BASE + "/explore", wait_until="domcontentloaded"); pg.wait_for_timeout(600)
        pg.locator(".cat-chip", has_text="선케어·자외선 차단제").first.click()
        pg.wait_for_url("**/explore?cat=products-beauty-suncare*", timeout=15000); pg.wait_for_timeout(500)
        check("desktop explore: category chip click → 선케어·자외선 차단제 (10 cards, all same category)",
              pg.locator("[data-shop-grid] .shop-card").count() == 10
              and pg.locator("[data-shop-grid] .shop-card[data-cat='products-beauty-suncare']").count() == 10
              and first_grid_slugs(pg, 1) == [NEW_SLUG], first_grid_slugs(pg, 1))
        pg.select_option("[data-sort-select]", "trending")
        pg.wait_for_url("**/explore?cat=products-beauty-suncare&sort=trending*", timeout=15000); pg.wait_for_timeout(600)
        check("desktop explore: suncare + 급상승순 → 달바 워터풀 톤업 선크림 first",
              first_grid_slugs(pg, 1) == ["달바-워터풀-톤업-선크림"], first_grid_slugs(pg, 1))

        # pager '더 보기' → page 2
        pg.goto(BASE + "/explore", wait_until="domcontentloaded"); pg.wait_for_timeout(600)
        page1_first = first_grid_slugs(pg, 1)
        pg.locator("[data-load-more]").click()
        pg.wait_for_url("**/explore?cat=all&sort=popular&page=2*", timeout=15000); pg.wait_for_timeout(600)
        check("desktop explore: 더 보기 click → page 2 with 24 new cards + pager '2 / 41'",
              pg.locator("[data-shop-grid] .shop-card").count() == 24 and first_grid_slugs(pg, 1) != page1_first
              and "2 / 41" in pg.locator("[data-page-pos]").inner_text(), first_grid_slugs(pg, 1))

        # card click → check page
        pg.locator("[data-shop-grid] .shop-card .sc-name a").first.click()
        pg.wait_for_url("**/check/**", timeout=15000); pg.wait_for_timeout(600)
        check("desktop explore: card click → /check/{slug} verification result", "/check/" in pg.url
              and pg.locator("[data-result]").count() == 1 and pg.locator("[data-conclusion]").is_visible())

        # ===== ranking desktop v3 =====
        pg.goto(BASE + "/ranking", wait_until="domcontentloaded"); pg.wait_for_timeout(700)
        pg.screenshot(path=os.path.join(OUT, "v3-desktop-ranking.png"))
        no_overflow("ranking")
        dom_ranks = pg.locator(".podium [data-podium-rank]").evaluate_all("els => els.map(e => e.getAttribute('data-podium-rank'))")
        check("desktop ranking: podium DOM order 2·1·3", dom_ranks == ["2", "1", "3"], dom_ranks)
        b1 = pg.locator('[data-podium-rank="1"]').bounding_box()
        b2 = pg.locator('[data-podium-rank="2"]').bounding_box()
        b3 = pg.locator('[data-podium-rank="3"]').bounding_box()
        check("desktop ranking: 1위 card is center, larger and taller than 2·3위",
              b1 and b2 and b3 and b1["x"] > b2["x"] and b1["x"] < b3["x"] and b1["width"] >= b2["width"] and b1["y"] < b2["y"] + 2,
              (round(b1["x"]), round(b2["x"]), round(b3["x"])))
        check("desktop ranking: podium has price slots + AI consensus", pg.locator(".podium [data-slot='price']").count() == 3
              and "AI 6곳 중" in pg.locator(".podium").inner_text())
        check("desktop ranking: 103 category tabs in one horizontal scroller", pg.locator(".tabs-scroll .tab").count() == 103
              and pg.locator(".tabs-scroll").evaluate("el => el.scrollWidth > el.clientWidth"))
        check("desktop ranking: no place/platform items", pg.locator("[data-item]").evaluate_all("els => els.filter(e => %s.includes(e.getAttribute('data-item'))).length" % json.dumps(FORBIDDEN_ITEMS)) == 0)
        pg.locator(".tabs-scroll .tab", has_text="스마트폰·태블릿").first.click()
        pg.wait_for_url("**/ranking?cat=products-electronics-phones", timeout=15000); pg.wait_for_timeout(500)
        first_item = pg.locator('[data-podium-rank="1"]').get_attribute("data-item")
        check("desktop ranking: tab click → 스마트폰 및 태블릿, 1위 galaxy-s26-ultra", first_item == "galaxy-s26-ultra"
              and "이주의 스마트폰 및 태블릿 순위" in pg.content(), first_item)
        pboxes_r = pg.locator(".podium-card").evaluate_all("els => els.map(e => e.getBoundingClientRect().width)")
        check("desktop ranking: filtered podium still 3 cards with 1위 wider", len(pboxes_r) == 3 and pboxes_r[1] >= pboxes_r[0] and pboxes_r[1] >= pboxes_r[2], [round(x) for x in pboxes_r])

        # extension page simulator still works
        pg.goto(BASE + "/extension", wait_until="domcontentloaded"); pg.wait_for_timeout(700)
        no_overflow("extension")
        pg.locator("#sim-ext").scroll_into_view_if_needed(); pg.wait_for_timeout(300)
        pg.locator("#sim-ext [data-sim-tab='naver']").click(); pg.wait_for_timeout(200)
        pg.locator("#sim-ext [data-sim-pane='naver'] .fb-badge").click(); pg.wait_for_timeout(250)
        check("desktop extension: simulator badge popover opens", pg.locator("#sim-ext [data-sim-pane='naver'] .fb-pop").is_visible()
              and "출처: GenRank.com" in pg.locator("#sim-ext [data-sim-pane='naver'] .fb-pop").inner_text())
        href = pg.locator("a.btn-ok[download]").first.get_attribute("href")
        check("desktop extension: zip download button", href == "/downloads/factbadge-extension-v1.0.0.zip", href)

        # about page
        pg.goto(BASE + "/about", wait_until="domcontentloaded"); pg.wait_for_timeout(500)
        no_overflow("about")
        check("desktop about: mentions 102 shopping categories and product count", "102개 쇼핑 카테고리" in pg.content() and "983개 제품" in pg.content())

        # 2026-12-26: home search '샤오미 18 프로맥스' → 순위에 없음 (never iPhone 18 Pro Max)
        pg.goto(BASE + "/", wait_until="domcontentloaded"); pg.wait_for_timeout(500)
        pg.fill("#q", "샤오미 18 프로맥스")
        pg.click("form[data-search-form] button[type=submit]")
        pg.wait_for_load_state("domcontentloaded"); pg.wait_for_timeout(1800)
        check("desktop UI: search '샤오미 18 프로맥스' → /check?q=… 순위에 없음 (no iPhone redirect)",
              "/check?q=" in pg.url and "/check/iphone-18-pro-max" not in pg.url and "data-result" not in pg.content(), pg.url[:140])
        no_overflow("unlisted")
        check("desktop unlisted: 순위에 없음 badge + verdict + 3 review links + price compare + category top3",
              pg.locator('[data-verdict="unlisted"]').is_visible()
              and "순위에 없음" in pg.locator("[data-unlisted-verdict]").inner_text()
              and "AI 6곳 상위 추천 목록에 없거나 아직 미수집된 제품" in pg.locator("[data-unlisted-verdict]").inner_text()
              and pg.locator("[data-review-link]").count() == 3
              and pg.locator("[data-review-link='naver-blog']").is_visible() and pg.locator("[data-review-link='youtube']").is_visible()
              and pg.locator("[data-review-link='danawa']").is_visible()
              and pg.locator("[data-unlisted-price] [data-price='compare']").is_visible()
              and pg.locator("[data-unlisted-price] [data-price-link]").count() == 3
              and pg.locator("[data-unlisted-top]").count() == 3
              and pg.locator("[data-unlisted-top='galaxy-s26-ultra']").count() == 1)
        pg.screenshot(path=os.path.join(OUT, "v31-desktop-unlisted-top.png"))
        pg.screenshot(path=os.path.join(OUT, "v31-desktop-unlisted.png"), full_page=True)

        check("desktop: no console errors across all flows", not errs, errs[:3])
        ctx.close()

        # ================= mobile 390x844 =================
        mctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1, is_mobile=True, has_touch=True)
        m = mctx.new_page(); m.set_default_timeout(30000)
        merrs = []
        m.on("console", lambda x: merrs.append("console: " + x.text) if x.type == "error" else None)
        m.on("pageerror", lambda e: merrs.append("pageerror: " + str(e)))

        def m_no_overflow(label):
            ov = m.evaluate("document.documentElement.scrollWidth - window.innerWidth")
            check(f"mobile {label}: no horizontal overflow", ov <= 0, ov)

        m.goto(BASE + "/", wait_until="domcontentloaded"); m.wait_for_timeout(900)
        m.screenshot(path=os.path.join(OUT, "v3-mobile-home.png"))
        m_no_overflow("home")
        check("mobile home: brand + 4 nav tabs visible", m.locator(".topbar .brand").is_visible() and m.locator(".nav a").count() == 4)
        nav_boxes = m.locator(".nav a").evaluate_all("els => els.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; })")
        check("mobile home: 4 tabs fit in one row within 390px", all(0 <= a and b <= 390 for a, b in nav_boxes) and len({round((a + b) / 2) for a, b in nav_boxes}) == 4, nav_boxes)
        check("mobile home: hero title + search + 3 widgets + price slots", "오늘은 무엇을 찾아볼까요?" in m.content() and m.locator("#q").is_visible()
              and m.locator(".widgets .widget").count() == 3 and m.locator('[data-widget="duel"] [data-price="compare"]').count() == 2)
        m.screenshot(path=os.path.join(OUT, "v3-mobile-home-full.png"), full_page=True)

        # mobile verify result
        m.goto(BASE + "/check/airpods-pro-3", wait_until="domcontentloaded"); m.wait_for_timeout(800)
        m.screenshot(path=os.path.join(OUT, "v3-mobile-verify-result.png"))
        m_no_overflow("check result")
        concl_m = m.locator("[data-conclusion]")
        check("mobile result: conclusion + price slot + 3 todo buttons visible in first viewport",
              concl_m.is_visible() and "추천 신뢰 높음" in concl_m.inner_text()
              and concl_m.locator('[data-todo="compare"]').is_visible() and concl_m.locator('[data-todo="price"]').is_visible() and concl_m.locator('[data-todo="check"]').is_visible()
              and concl_m.locator('[data-price="compare"]').is_visible())
        cbox = m.locator('[data-todo="check"]').bounding_box()
        check("mobile result: todos are stacked and inside viewport", bool(cbox) and cbox["x"] >= 0 and cbox["x"] + cbox["width"] <= 390, cbox)
        m.locator('[data-todo="compare"]').tap(); m.wait_for_timeout(400)
        check("mobile todo①: jumps to #alts", m.url.endswith("#alts") and m.locator("#alts").is_visible())
        m.locator("[data-checklist] label").nth(1).tap(); m.wait_for_timeout(200)
        prog_m = m.locator("[data-check-progress]").inner_text().strip()
        m.reload(wait_until="domcontentloaded"); m.wait_for_timeout(500)
        prog_m2 = m.locator("[data-check-progress]").inner_text().strip()
        check("mobile: checklist tap saved + persists after reload", prog_m == prog_m2 and prog_m != "0 / 5", f"{prog_m} → {prog_m2}")

        # mobile explore v3 (required screenshot)
        m.goto(BASE + "/explore", wait_until="domcontentloaded"); m.wait_for_timeout(800)
        m.screenshot(path=os.path.join(OUT, "v3-mobile-explore.png"))
        m_no_overflow("explore")
        check("mobile explore: carousel visible + indicator 1 / 3 + pause button visible",
              m.locator(".main-banner").is_visible() and m.locator("[data-carousel-indicator]").inner_text().strip() == "1 / 3"
              and m.locator("[data-carousel-pause]").is_visible())
        # pause autoplay then simulate touch swipe (native horizontal scroll) → indicator 2 / 3
        m.locator("[data-carousel-pause]").tap(); m.wait_for_timeout(200)
        m.evaluate("(() => { const t = document.querySelector('[data-carousel-track]'); t.scrollLeft = t.clientWidth; })()")
        m.wait_for_timeout(600)
        ind_sw = m.locator("[data-carousel-indicator]").inner_text().strip()
        check("mobile explore: touch swipe (horizontal scroll) → indicator 2 / 3", ind_sw == "2 / 3", ind_sw)
        mys = m.locator("[data-shop-grid] .shop-card").evaluate_all("els => els.slice(0, 3).map(e => Math.round(e.getBoundingClientRect().top))")
        check("mobile explore: 2-column grid (first 2 cards same y, 3rd card next row)", len(mys) == 3 and mys[0] == mys[1] and mys[2] > mys[0], mys)
        card_w = m.locator("[data-shop-grid] .shop-card").first.bounding_box()
        check("mobile explore: 24 cards + cards inside 390px + badge & price visible",
              m.locator("[data-shop-grid] .shop-card").count() == 24 and card_w and card_w["x"] >= 0 and card_w["x"] + card_w["width"] <= 390
              and m.locator("[data-shop-grid] .shop-card").first.locator(".sc-badge").is_visible()
              and m.locator("[data-shop-grid] .shop-card").first.locator("[data-price='compare']").is_visible())
        chips_scroll = m.locator(".cat-chips").evaluate("el => ({ sw: el.scrollWidth, cw: el.clientWidth, wrap: Array.from(el.children).slice(0,2).every(c => Math.round(c.getBoundingClientRect().top) === Math.round(el.children[0].getBoundingClientRect().top)) })")
        check("mobile explore: category chips scroll horizontally in one row (no wrap)", chips_scroll["sw"] > chips_scroll["cw"] and chips_scroll["wrap"], chips_scroll)
        check("mobile explore: sort select visible", m.locator("[data-sort-select]").is_visible())
        m.screenshot(path=os.path.join(OUT, "v3-mobile-explore-full.png"), full_page=True)

        for path, label in [("/verify", "verify"), ("/ranking", "ranking"), ("/about", "about"), ("/extension", "extension")]:
            m.goto(BASE + path, wait_until="domcontentloaded"); m.wait_for_timeout(700)
            m_no_overflow(label)
            if label == "ranking":
                m.screenshot(path=os.path.join(OUT, "v3-mobile-ranking.png"))
                pboxes = m.locator(".podium-card").evaluate_all("els => els.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), Math.round(r.top), Math.round(r.bottom)]; })")
                check("mobile ranking: 3 podium cards visible, inside 390px, 1위 center taller-start", len(pboxes) == 3 and all(b[0] >= 0 and b[1] <= 390 for b in pboxes)
                      and pboxes[1][2] < pboxes[0][2] and pboxes[1][2] < pboxes[2][2], pboxes)
                check("mobile ranking: podium cards have price slots", m.locator(".podium [data-slot='price']").count() == 3)
                check("mobile ranking: 103 tabs horizontal scroll (nowrap), no place/platform items",
                      m.locator(".tabs-scroll .tab").count() == 103 and m.locator(".tabs-scroll").evaluate("el => el.scrollWidth > el.clientWidth")
                      and m.locator("[data-item]").evaluate_all("els => els.filter(e => %s.includes(e.getAttribute('data-item'))).length" % json.dumps(FORBIDDEN_ITEMS)) == 0)
            if label == "verify":
                m.screenshot(path=os.path.join(OUT, "v3-mobile-verify.png"))
                check("mobile verify: 오늘의 비교 + 실시간 인기", m.locator("#today-compare .duel").is_visible() and m.locator("#live-popular .rank-row").count() == 5)

        # 2026-12-26: mobile 순위에 없음 (샤오미 18 프로맥스)
        m.goto(BASE + "/check?q=" + urllib.parse.quote("샤오미 18 프로맥스"), wait_until="domcontentloaded"); m.wait_for_timeout(900)
        m_no_overflow("unlisted")
        check("mobile unlisted: 순위에 없음 + reviews 3 links + price slot + 3 category tops (no iPhone)",
              m.locator('[data-verdict="unlisted"]').is_visible() and m.locator("[data-review-link]").count() == 3
              and m.locator("[data-unlisted-top]").count() == 3 and m.locator("[data-unlisted-price] [data-price='compare']").is_visible()
              and "iphone-18-pro-max" not in m.content())
        m.screenshot(path=os.path.join(OUT, "v31-mobile-unlisted.png"))
        m.screenshot(path=os.path.join(OUT, "v31-mobile-unlisted-full.png"), full_page=True)

        # mobile URL failure page
        m.goto(BASE + "/check?q=" + urllib.parse.quote(SMART_URL), wait_until="domcontentloaded"); m.wait_for_timeout(1200)
        if m.locator("[data-url-unreadable]").count():
            m_no_overflow("url fail")
            check("mobile url fail: honest message + direct input visible", "링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요" in m.content()
                  and m.locator("#q-direct").is_visible() and m.locator("[data-result]").count() == 0 and "토리든" not in m.content())
            m.screenshot(path=os.path.join(OUT, "v3-mobile-url-fail.png"))
        else:
            check("mobile url fail: (og:title succeeded live) no torriden result", "토리든 다이브인 세럼" not in m.content() or "갤럭시" in m.content())

        check("mobile: no console errors across all flows", not merrs, merrs[:3])
        mctx.close()
        browser.close()


def main():
    ssr_checks()
    try:
        run_browser()
    except Exception as e:  # noqa: BLE001
        check("Playwright flows completed", False, f"{type(e).__name__}: {e}")
    passed = sum(1 for r in results if r["ok"])
    total = len(results)
    json.dump({"base": BASE, "passed": passed, "total": total, "results": results},
              open(os.path.join(OUT, "e2e-results.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"\nE2E {passed}/{total} passed · results → {os.path.join(OUT, 'e2e-results.json')}")
    sys.exit(0 if passed == total else 1)


if __name__ == "__main__":
    main()
