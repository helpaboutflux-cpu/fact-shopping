#!/usr/bin/env python3
"""Generate 1200x630 OG cards for 팩트쇼핑 (FACT shopping) (home, extension, about, generic check, per-check pages)."""
import json
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SNAP = json.load(open(os.path.join(ROOT, "src", "snapshot.json"), encoding="utf-8"))
OUT = os.path.join(ROOT, "public", "og")
os.makedirs(OUT, exist_ok=True)

FONT = "/usr/share/fonts/pickle-hwp/NotoSansCJKkr-Regular.ttf"
BG = (255, 255, 255)
BAND = (245, 245, 244)
INK = (17, 24, 39)
SOFT = (55, 65, 81)
MUTED = (107, 114, 128)
GREEN = (4, 120, 87)
GREEN_TINT = (236, 253, 245)
GREEN_LINE = (167, 243, 208)
LINE = (231, 229, 228)


def font(size):
    return ImageFont.truetype(FONT, size)


def wrap(draw, text, fnt, max_w):
    lines, cur = [], ""
    for ch in text:
        if ch == "\n":
            lines.append(cur); cur = ""; continue
        if draw.textlength(cur + ch, font=fnt) > max_w and cur:
            if " " in cur and ch != " ":
                idx = cur.rfind(" ")
                lines.append(cur[:idx]); cur = cur[idx + 1:] + ch
            else:
                lines.append(cur); cur = ch
        else:
            cur += ch
    if cur:
        lines.append(cur)
    return lines


def bold(d, xy, text, f, fill, w=2):
    d.text(xy, text, font=f, fill=fill, stroke_width=w, stroke_fill=fill)


def card(name, kicker, title, sub, chip=None, big=None, big_sub=None):
    img = Image.new("RGB", (1200, 630), BG)
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 1200, 12], fill=GREEN)
    d.rectangle([44, 44, 1156, 586], outline=LINE, width=2)
    d.text((84, 82), kicker, font=font(26), fill=GREEN)
    t_size = 76 if len(title) <= 16 else (64 if len(title) <= 24 else 54)
    f_title = font(t_size)
    lines = wrap(d, title, f_title, 760 if big else 980)[:2]
    y = 128
    for ln in lines:
        bold(d, (84, y), ln, f_title, INK, 2)
        y += int(t_size * 1.2)
    y += 8
    f_sub = font(29)
    for ln in wrap(d, sub, f_sub, 720 if big else 960)[:3]:
        d.text((84, y), ln, font=f_sub, fill=SOFT)
        y += 42
    if big:
        bx = 850
        d.rounded_rectangle([bx, 120, 1116, 360], radius=20, fill=GREEN_TINT, outline=GREEN_LINE, width=2)
        f_big = font(112)
        bw = d.textlength(big, font=f_big)
        bold(d, (bx + (266 - bw) / 2, 132), big, f_big, GREEN, 3)
        if big_sub:
            f_bs = font(25)
            sw = d.textlength(big_sub, font=f_bs)
            d.text((bx + (266 - sw) / 2, 292), big_sub, font=f_bs, fill=SOFT)
    if chip:
        f_chip = font(23)
        w = int(d.textlength(chip, font=f_chip)) + 32
        d.rounded_rectangle([84, 500, 84 + w, 544], radius=22, fill=GREEN_TINT, outline=GREEN_LINE, width=2)
        d.text((100, 509), chip, font=f_chip, fill=GREEN)
    # wordmark bottom right
    f_mark = font(36)
    mark = "팩트쇼핑"
    mw = d.textlength(mark, font=f_mark)
    bold(d, (1112 - mw, 492), mark, f_mark, INK, 1)
    d.text((1112 - mw - 6 - d.textlength("FACT shopping", font=font(22)), 504), "FACT shopping", font=font(22), fill=MUTED)
    d.line([(84, 556), (1116, 556)], fill=LINE, width=2)
    d.text((84, 562), f"출처: GenRank.com · AI 6곳 실측 · {SNAP['meta']['edition_label']} · 방법론 v{SNAP['meta']['methodology_version']}", font=font(19), fill=MUTED)
    img.save(os.path.join(OUT, name), "PNG", optimize=True)


def real_citation_total():
    """Count citation URLs across individual products (pure brand entries excluded, same rule as radar.js)."""
    import re
    src = open(os.path.join(ROOT, "src", "lib", "brands.js"), encoding="utf-8").read()
    m = re.search(r"BRAND_ENTRY_SLUGS\s*=\s*\[(.*?)\]", src, re.S)
    brands = set(re.findall(r'"([^"]+)"', m.group(1))) if m else set()
    total = 0
    for slug, it in SNAP["items"].items():
        if it.get("kind") != "product" or slug in brands:
            continue
        total += len(it.get("citations") or [])
    return total


def main():
    card("home.png", "팩트쇼핑 · FACT shopping · AI 6곳 합의 + 최저가 비교",
         "오늘은 무엇을 찾아볼까요?",
         "제품명 또는 스토어 링크를 붙여넣으면 AI 6곳 합의 순위·인용 출처 1줄·최저가 비교까지 한 화면에 확인하세요.",
         f"측정 제품 {SNAP['meta']['counts']['items']}개 · AI 6곳 · {SNAP['meta']['week_label']}")
    card("explore.png", "팩트쇼핑 둘러보기 · 102개 쇼핑 카테고리",
         "둘러보기 — 쇼핑 제품 탐색",
         "AI 6곳 합의 순위와 인용 출처, 실제 최저가를 한 화면에서 비교하는 쇼핑 카탈로그. 카테고리·정렬·검색을 지원합니다.",
         f"제품 {SNAP['meta']['counts']['products']}개 · 카테고리 {SNAP['meta']['counts']['categories']}개 · {SNAP['meta']['week_label']}")
    card("ranking.png", "팩트쇼핑 순위 · GenRank.com 실측",
         "AI 6곳 합의 순위",
         "AI 6곳이 실제 답변에 넣은 빈도(언급 수)와 평균 순위로 정렬한 이번 주 쇼핑 제품 순위입니다.",
         f"언급 수 → 평균 순위 → 카테고리 순위 · {SNAP['meta']['week_label']}")
    card("verify.png", "팩트쇼핑 제품 검증 · 스토어 링크·제품명 입력",
         "정말로 괜찮은 제품일까요?",
         "스토어 링크나 제품명을 넣으면 3초 결론, AI 6곳 합의 순위, 인용 출처 1줄, 최저가 비교를 한 화면에 보여 줍니다.",
         f"출처: GenRank.com · {SNAP['meta']['week_label']}")
    card("saved.png", "팩트쇼핑 저장한 제품 · localStorage",
         "저장한 제품을 다시 봅니다.",
         "제품 검증 결과에서 저장(북마크)한 제품을 이 브라우저에서 다시 보고, 장바구니 팩트 진단으로 한 번에 비교하세요.",
         f"로그인 불필요 · 서버 전송 없음 · {SNAP['meta']['week_label']}")
    card("radar.png", "AI 거품·편향 탐지기 · GenRank.com 실측",
         "AI가 추천한 이유를,\n데이터로 뜯어봤어요.",
         "인용 출처 편중 · 국내·글로벌 AI 의견 불일치 · 고순위·저합의 제품 · 4주 순위 급변동을 근거와 원문 링크로 공개합니다.",
         f"개별 제품 598개 · 인용 {real_citation_total()}건 · {SNAP['meta']['week_label']}",
         big=f"{real_citation_total()}", big_sub="개별 제품 인용 URL")
    card("cart.png", "장바구니 팩트 진단 · GenRank.com 실측",
         "담아 둔 상품,\n한 번에 팩트 체크.",
         "유지 · 교체 검토 · 직접 확인 필요로 진단하고 같은 카테고리 AI 합의 1순위 대체품과 절약 가능 금액을 계산합니다.",
         f"최대 10개 · localStorage · 로그인 불필요 · {SNAP['meta']['week_label']}",
         big="교체", big_sub="1클릭 대체 1위")
    card("extension.png", "크롬 확장 프로그램 · Manifest V3 · v1.0.0",
         "광고 옆에 붙는 팩트쇼핑 배지.",
         "쿠팡·네이버 쇼핑·네이버 지도·카카오맵에서 상품명·장소명 옆에 AI 6곳 합의 순위가 조용히 붙습니다.",
         "상품명 옆 배지 · 클릭하면 인용 출처 1줄 + 대체 1위")
    card("about.png", "소개 · 데이터 · 방법론",
         "출처: GenRank.com.",
         "GenRank.com API v2의 AI 6곳 답변에서 합의 순위·인용 출처·대체 1위를 읽는 방법과 가격·링크 처리 원칙.",
         "5분 캐시 · ETag · 폴백 스냅샷 · 시크릿은 Worker에만")
    card("check.png", "팩트쇼핑 검증 결과",
         "정말로 괜찮은 제품일까요?",
         "3초 결론과 바로 할 일 3가지, AI 6곳 합의 순위와 인용 출처 1줄, 최저가 비교를 한 화면에.",
         f"측정 제품 {SNAP['meta']['counts']['items']}개 · {SNAP['meta']['edition_label']}")
    groups = {g["id"]: g["name"] for g in SNAP["meta"]["groups"]}
    # Only the curated og_slugs list (29) gets a per-product card — keeps public/og small.
    for slug in SNAP["meta"].get("og_slugs", []):
        it = SNAP["items"].get(slug)
        if not it:
            continue
        c = it["category"]
        cs = it.get("consensus") or {}
        sub = it.get("blurb") or ""
        if len(sub) > 64:
            sub = sub[:63].rstrip() + "…"
        card(f"check-{slug}.png", f"팩트쇼핑 검증 · {groups.get(it['group'], '')} · {c['name']}",
             it["name"], sub,
             f"AI {cs.get('of', 6)}곳 중 {cs.get('mentioned', 0)}곳 언급 · 평균 {cs.get('meanRank', '-')}위",
             big=f"{c['rank']}위", big_sub=f"/ {c['total']}개 중 · AI {cs.get('of', 6)}곳 합의")
    print("og cards:", len(os.listdir(OUT)))


if __name__ == "__main__":
    main()
