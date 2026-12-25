#!/usr/bin/env python3
"""Collect real shopping-product catalog data from GenRank API v2 for FactShopping v3.

Reuses raw responses cached under _build/raw (no secrets stored).
GENRANK_API_KEY is read from the environment only.

Usage:
  GENRANK_API_KEY=... python3 scripts/collect_catalog.py --plan    # show category/question picks
  GENRANK_API_KEY=... python3 scripts/collect_catalog.py --fetch   # fetch missing raw files
  GENRANK_API_KEY=... python3 scripts/collect_catalog.py --build   # write _build/catalog_items.json
"""
import json
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import unicodedata
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "_build", "raw")
BASE = "https://www.genrank.com/api/v2"
UA = "FactShop/3.0 (https://factbadge.helpaboutflux.workers.dev)"
KST = timezone(timedelta(hours=9))

# Selected leaf categories (GenRank level-3 category keys under `products`).
SELECT = [
    # 전자기기 18
    "products-electronics-phones", "products-electronics-computers", "products-electronics-audio", "products-electronics-cameras",
    "products-electronics-wearables", "products-electronics-gaming", "products-electronics-smarthome", "products-electronics-tvs",
    "products-electronics-networking", "products-electronics-printers", "products-electronics-storage", "products-electronics-power",
    "products-electronics-ereaders", "products-electronics-drones", "products-electronics-projectors", "products-electronics-peripherals",
    "products-electronics-speakers", "products-electronics-phone-accessories",
    # 홈·리빙 15
    "products-home-furniture", "products-home-mattresses", "products-home-bedding", "products-home-appliances-major",
    "products-home-appliances-small", "products-home-coffee-machines", "products-home-cookware", "products-home-tableware",
    "products-home-vacuums", "products-home-air", "products-home-decor", "products-home-lighting", "products-home-storage",
    "products-home-cleaning", "products-home-tools",
    # 패션 11
    "products-fashion-shoes", "products-fashion-bags", "products-fashion-luggage", "products-fashion-watches",
    "products-fashion-jewelry", "products-fashion-activewear", "products-fashion-outerwear", "products-fashion-underwear",
    "products-fashion-eyewear", "products-fashion-denim", "products-fashion-accessories",
    # 뷰티 17
    "products-beauty-skincare", "products-beauty-cleansing", "products-beauty-toner", "products-beauty-serum",
    "products-beauty-moisturizer", "products-beauty-masks", "products-beauty-suncare", "products-beauty-base-makeup",
    "products-beauty-lip", "products-beauty-eye-makeup", "products-beauty-haircare", "products-beauty-scalp",
    "products-beauty-fragrance", "products-beauty-bath", "products-beauty-grooming", "products-beauty-oral",
    "products-beauty-devices",
    # 건강 6
    "products-health-vitamins", "products-health-sports-nutrition", "products-health-otc", "products-health-monitors",
    "products-health-massage", "products-health-sleep",
    # 식품·음료 13
    "products-food-coffee", "products-food-tea", "products-food-snacks", "products-food-chocolate", "products-food-softdrinks",
    "products-food-energy-drinks", "products-food-beer", "products-food-wine", "products-food-dairy", "products-food-condiments",
    "products-food-instant", "products-food-breakfast", "products-food-frozen",
    # 베이비·키즈 7
    "products-baby-strollers", "products-baby-feeding", "products-baby-diapering", "products-baby-nursery",
    "products-baby-care", "products-baby-toys", "products-baby-dolls",
    # 반려동물 6
    "products-pets-dog-food", "products-pets-cat-food", "products-pets-toys", "products-pets-grooming",
    "products-pets-beds", "products-pets-health",
    # 스포츠 6
    "products-sports-camping", "products-sports-fitness", "products-sports-cycling", "products-sports-running",
    "products-sports-golf", "products-sports-fishing",
    # 문구·사무 3
    "products-office-pens", "products-office-notebooks", "products-office-art",
]

GROUP_BY_PARENT = {
    "electronics": "electronics", "home": "home", "fashion": "fashion", "beauty": "beauty",
    "health": "health", "food": "food", "baby": "baby", "pets": "pets", "sports": "sports", "office": "office",
}

# Korean / English keywords for questions whose slug does not start with the category key.
KW = {
    "products-electronics-phone-accessories": ["폰케이스", "케이스", "보호필름", "강화유리", "거치"],
    "products-electronics-speakers": ["스피커", "사운드바", "홈오디오", "턴테이블"],
    "products-electronics-peripherals": ["키보드", "마우스", "주변기기"],
    "products-electronics-projectors": ["프로젝터", "빔프로젝터"],
    "products-electronics-drones": ["드론", "액션캠"],
    "products-electronics-ereaders": ["전자책", "이북"],
    "products-electronics-power": ["보조배터리", "충전기"],
    "products-electronics-storage": ["SSD", "외장하드", "NAS", "메모리카드", "저장장치"],
    "products-electronics-printers": ["프린터", "복합기", "스캐너"],
    "products-electronics-networking": ["공유기", "와이파이", "메시", "증폭기"],
    "products-electronics-tvs": ["TV", "모니터", "디스플레이"],
    "products-electronics-smarthome": ["스마트홈", "도어락", "스마트 플러그", "AI 스피커", "스마트 조명", "홈 자동화"],
    "products-electronics-gaming": ["게이밍", "게임기", "그래픽카드", "게임용"],
    "products-electronics-wearables": ["스마트워치", "웨어러블", "스마트밴드", "스마트링", "피트니스"],
    "products-electronics-cameras": ["카메라", "미러리스", "똑딱이"],
    "products-electronics-audio": ["이어폰", "헤드폰", "이어버드", "노이즈캔슬링", "헤드셋"],
    "products-electronics-computers": ["노트북", "컴퓨터", "미니 PC", "일체형"],
    "products-electronics-phones": ["스마트폰", "태블릿", "폴더블", "효도폰"],
    "products-home-furniture": ["가구"],
    "products-home-mattresses": ["매트리스"],
    "products-home-bedding": ["침구", "베개", "이불"],
    "products-home-appliances-major": ["대형 가전", "가전 브랜드", "생활가전", "가전"],
    "products-home-appliances-small": ["소형 주방가전", "에어프라이어", "멀티쿠커", "주방가전"],
    "products-home-coffee-machines": ["커피머신", "에스프레소 머신"],
    "products-home-cookware": ["조리도구", "냄비", "프라이팬", "베이킹"],
    "products-home-tableware": ["식기", "그릇"],
    "products-home-vacuums": ["청소기", "로봇청소기"],
    "products-home-air": ["공기청정기", "제습기", "냉난방", "가습기"],
    "products-home-decor": ["인테리어", "홈 데코", "홈데코"],
    "products-home-lighting": ["조명"],
    "products-home-storage": ["수납", "정리"],
    "products-home-cleaning": ["세제", "청소용품", "세탁"],
    "products-home-tools": ["공구", "DIY"],
    "products-fashion-shoes": ["신발", "스니커즈", "운동화"],
    "products-fashion-bags": ["핸드백", "지갑", "가방"],
    "products-fashion-luggage": ["캐리어", "여행가방"],
    "products-fashion-watches": ["시계"],
    "products-fashion-jewelry": ["주얼리", "보석"],
    "products-fashion-activewear": ["운동복", "애슬레저", "요가"],
    "products-fashion-outerwear": ["아우터", "재킷", "패딩"],
    "products-fashion-underwear": ["언더웨어", "속옷", "베이직"],
    "products-fashion-eyewear": ["선글라스", "안경"],
    "products-fashion-denim": ["청바지", "데님"],
    "products-fashion-accessories": ["패션 잡화", "잡화"],
    "products-beauty-skincare": ["스킨케어", "피부"],
    "products-beauty-cleansing": ["클렌징", "세안"],
    "products-beauty-toner": ["토너"],
    "products-beauty-serum": ["세럼", "앰플"],
    "products-beauty-moisturizer": ["크림", "로션", "보습"],
    "products-beauty-masks": ["마스크팩", "마스크"],
    "products-beauty-suncare": ["선크림", "선스틱", "자외선", "선케어"],
    "products-beauty-base-makeup": ["쿠션", "파운데이션", "커버"],
    "products-beauty-lip": ["립", "틴트", "립스틱"],
    "products-beauty-eye-makeup": ["아이 메이크업", "섀도우", "마스카라", "아이라이너"],
    "products-beauty-haircare": ["헤어케어", "샴푸", "트리트먼트", "린스"],
    "products-beauty-scalp": ["두피", "탈모"],
    "products-beauty-fragrance": ["향수"],
    "products-beauty-bath": ["바디케어", "바디", "배스"],
    "products-beauty-grooming": ["면도", "그루밍", "쉐이빙"],
    "products-beauty-oral": ["구강", "칫솔", "치약"],
    "products-beauty-devices": ["스타일러", "헤어 스타일링", "에어랩", "드라이어", "뷰티 디바이스"],
    "products-health-vitamins": ["비타민", "영양제"],
    "products-health-sports-nutrition": ["스포츠 영양", "단백질", "보충제"],
    "products-health-otc": ["상비약", "일반의약품"],
    "products-health-monitors": ["건강 측정", "혈압계", "체지방", "체온계"],
    "products-health-massage": ["마사지", "안마"],
    "products-health-sleep": ["수면"],
    "products-food-coffee": ["커피"],
    "products-food-tea": ["차 브랜드", "좋은 차", "차는", "티 브랜드"],
    "products-food-snacks": ["과자", "스낵", "간식"],
    "products-food-chocolate": ["초콜릿", "캔디"],
    "products-food-softdrinks": ["탄산", "주스", "음료"],
    "products-food-energy-drinks": ["에너지", "스포츠 음료"],
    "products-food-beer": ["맥주"],
    "products-food-wine": ["와인"],
    "products-food-dairy": ["우유", "유제품", "대체유"],
    "products-food-condiments": ["소스", "조미료"],
    "products-food-instant": ["라면", "간편식"],
    "products-food-breakfast": ["시리얼", "아침식사"],
    "products-food-frozen": ["아이스크림", "빙과"],
    "products-baby-strollers": ["유모차", "카시트"],
    "products-baby-feeding": ["수유", "이유", "젖병", "유축기"],
    "products-baby-diapering": ["기저귀", "물티슈"],
    "products-baby-nursery": ["아기침대", "유아 가구"],
    "products-baby-care": ["베이비 스킨케어", "아기 로션", "목욕용품"],
    "products-baby-toys": ["장난감"],
    "products-baby-dolls": ["인형", "피규어"],
    "products-pets-dog-food": ["강아지 사료", "강아지 간식", "개 사료"],
    "products-pets-cat-food": ["고양이 사료", "고양이 간식", "고양이 모래"],
    "products-pets-toys": ["반려동물 장난감", "강아지 장난감", "고양이 장난감"],
    "products-pets-grooming": ["반려동물 미용", "미용 도구", "미용용품"],
    "products-pets-beds": ["하우스", "이동장", "배변"],
    "products-pets-health": ["반려동물 영양제", "반려동물 건강", "관절"],
    "products-sports-camping": ["캠핑", "등산"],
    "products-sports-fitness": ["홈트", "운동 기구", "홈짐", "피트니스"],
    "products-sports-cycling": ["자전거", "사이클"],
    "products-sports-running": ["러닝"],
    "products-sports-golf": ["골프"],
    "products-sports-fishing": ["낚시"],
    "products-office-pens": ["펜", "필기구"],
    "products-office-notebooks": ["노트", "다이어리", "플래너"],
    "products-office-art": ["미술"],
}

# Optional manual overrides (leaf key -> question slug) when the auto picker is too narrow.
OVERRIDE = {
    "products-electronics-audio": "electronics-audio-best-general",
    "products-electronics-wearables": "electronics-wearables-best-general",
    "products-electronics-smarthome": "electronics-smarthome-best-general",
    "products-electronics-tvs": "tvs-picture-quality-ko",
    "products-electronics-networking": "wi-fi-routers-overall-ko",
    "products-electronics-gaming": "electronics-gaming-best-general",
    "products-electronics-cameras": "beginner-cameras-learning-photography-ko",
    "products-electronics-peripherals": "computer-keyboards-mice-ko",
    "products-electronics-speakers": "speakers-offer-sound-price-ko",
    "products-home-cookware": "cookware-offers-value-money-ko",
    "products-fashion-bags": "affordable-handbags-offer-quality-ko",
    "products-fashion-watches": "watches-everyday-wear-ko",
    "products-fashion-activewear": "activewear-brands-offer-quality-price-ko",
    "products-fashion-outerwear": "brands-make-outerwear-jackets-ko",
    "products-fashion-underwear": "underwear-brands-comfort-quality-ko",
    "products-beauty-haircare": "hair-care-products-damaged-hair-ko",
    "products-beauty-fragrance": "perfumes-someone-buying-first-fragrance-ko",
    "products-health-monitors": "home-health-monitoring-devices-ko",
    "products-food-wine": "budget-friendly-wines-ko",
    "products-food-condiments": "sauce-condiment-brands-ko",
    "products-food-breakfast": "breakfast-cereals-ko",
    "products-food-frozen": "ice-cream-brands-ko",
    "products-baby-toys": "toy-brands-trusted-parents-ko",
    "products-baby-dolls": "doll-action-figure-brands-popular-ko",
    "products-pets-grooming": "pet-grooming-brands-trusted-ko",
    "products-pets-beds": "pets-beds-transactional-pee-pad",
    "products-sports-camping": "camping-hiking-gear-brands-trusted-ko",
    "products-sports-fitness": "home-fitness-equipment-brands-offer-value-ko",
    "products-sports-cycling": "value-money-bikes-ko",
    "products-sports-golf": "golf-equipment-beginner-golfers-ko",
    "products-office-pens": "pens-offer-quality-price-ko",
    "products-office-notebooks": "notebooks-planners-ko",
    "products-office-art": "art-supplies-offer-quality-price-ko",
}

_last_call = [0.0]


def api(path, name, force=False):
    os.makedirs(RAW, exist_ok=True)
    dest = os.path.join(RAW, name + ".json")
    if os.path.exists(dest) and not force:
        try:
            return json.load(open(dest, encoding="utf-8")), True
        except Exception:  # noqa: BLE001
            pass
    key = os.environ.get("GENRANK_API_KEY")
    if not key:
        sys.exit("GENRANK_API_KEY is not set")
    last = None
    for attempt in range(6):
        wait = 2.2 - (time.time() - _last_call[0])
        if wait > 0:
            time.sleep(wait)
        try:
            req = urllib.request.Request(BASE + path, headers={
                "Authorization": "Bearer " + key, "Accept": "application/json", "User-Agent": UA,
            })
            _last_call[0] = time.time()
            with urllib.request.urlopen(req, timeout=50) as res:
                data = json.loads(res.read().decode("utf-8"))
                rem = res.headers.get("X-Quota-Remaining")
            json.dump(data, open(dest, "w", encoding="utf-8"), ensure_ascii=False)
            print(f"  fetched {name} (quota left {rem})", flush=True)
            return data, False
        except urllib.error.HTTPError as e:
            last = e
            if e.code == 429:
                ra = e.headers.get("Retry-After") if e.headers else None
                try:
                    sec = int(ra) + 2
                except Exception:  # noqa: BLE001
                    sec = 20 + 8 * attempt
                print(f"  429 on {name}; waiting {sec}s", flush=True)
                time.sleep(sec)
                continue
            if e.code in (500, 502, 503):
                time.sleep(4 * (attempt + 1))
                continue
            if e.code == 404:
                return {"_not_found": True}, False
            raise
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(2.5 * (attempt + 1))
    raise RuntimeError(f"GET {path} failed: {last}")


def norm(s):
    s = unicodedata.normalize("NFKC", str(s or "")).lower()
    return "".join(ch for ch in s if ch.isalnum())


def load_categories():
    d = json.load(open(os.path.join(RAW, "categories-ko.json"), encoding="utf-8"))
    return {c["key"]: c for c in d["categories"]}


def parent_of(leaf):
    return "products-" + leaf.split("-")[1]


def load_qlist(parent):
    return json.load(open(os.path.join(RAW, f"qlist-{parent}.json"), encoding="utf-8"))["questions"]


def pick_question(leaf, by):
    short = leaf[len("products-"):]
    parent = parent_of(leaf)
    qs = [q for q in load_qlist(parent) if q.get("status", "active") == "active"]
    if leaf in OVERRIDE:
        hit = next((q for q in qs if q["slug"] == OVERRIDE[leaf]), None)
        if hit:
            return hit
        print("  OVERRIDE NOT FOUND", leaf, OVERRIDE[leaf])
    kws = KW.get(leaf, [])
    best = None
    for q in qs:
        s = q["slug"]
        t = q["text"]
        pref = s.startswith(short + "-") or s == short
        hits = sum(1 for k in kws if (k.lower() in t.lower() or k.lower() in s.lower()))
        if not pref and not hits:
            continue
        g = 0
        if re.match(r"^" + re.escape(short) + r"-best-general(-\d+)?$", s):
            g += 140
        if "best-general" in s:
            g += 50
        if "overall" in s:
            g += 110
        if re.search(r"가장 (좋은|맛있는|인기 있는|믿을 만한|편한|잘 만드는|많이 찾는)", t):
            g += 70
        if re.search(r"가성비 (좋은|가장 좋은|뛰어난)", t):
            g += 60
        if "브랜드 순위" in t:
            g += 50
        if pref:
            g += 25
        g += min(hits, 3) * 8
        w = q.get("weeks_measured") or 0
        sc = (q.get("rank") or {}).get("score") or 0
        val = g + w * 5 + sc * 0.6
        if best is None or val > best[0]:
            best = (val, g, q)
    return best[2] if best else None


def plan():
    by = load_categories()
    picks = {}
    for leaf in SELECT:
        q = pick_question(leaf, by)
        picks[leaf] = q["slug"] if q else None
        if q:
            print(f"{leaf:42s} | {q['slug']:46s} | {q['text'][:38]:38s} | w{q.get('weeks_measured')}")
        else:
            print("NO QUESTION", leaf)
    json.dump(picks, open(os.path.join(ROOT, "_build", "qmap.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"\n{len(picks)} categories · {sum(1 for v in picks.values() if v)} picked")


def fetch():
    by = load_categories()
    qmap = json.load(open(os.path.join(ROOT, "_build", "qmap.json"), encoding="utf-8"))
    n_rank = n_qres = n_hist = 0
    for leaf in SELECT:
        slug = qmap.get(leaf)
        rk, c1 = api(f"/categories/{leaf}/rankings?language=ko&limit=10", f"rank-{leaf}")
        n_rank += 0 if c1 else 1
        if leaf == "products-beauty-suncare":
            hist_name = "hist-products-beauty-suncare"
        else:
            hist_name = f"hist-{leaf}"
        h, c2 = api(f"/categories/{leaf}/history?language=ko&weeks=4&top=10", hist_name)
        n_hist += 0 if c2 else 1
        if slug:
            qr, c3 = api(f"/questions/{urllib.parse.quote(slug)}/results?language=ko", f"qres2-{slug}")
            n_qres += 0 if c3 else 1
            if qr.get("_not_found"):
                print("  QRES NOT FOUND", leaf, slug)
        cs = (rk or {}).get("rankings") or []
        print(f"## {leaf} · {by[leaf]['name_ko']} · ranks {len(cs)} · q {slug}", flush=True)
    print(f"done · new calls rankings {n_rank} · history {n_hist} · qres {n_qres}", flush=True)


def clean(s, n=90):
    s = " ".join(str(s or "").split())
    return s if len(s) <= n else s[: n - 1].rstrip() + "…"


def build_consensus_and_citations(entity, qres):
    """Replicate the snapshot consensus/citation algorithm for one entity inside a question result."""
    models = (qres or {}).get("models") or []
    responses = (qres or {}).get("responses") or []
    by_model = {}
    for r in responses:
        by_model.setdefault(r.get("model_id"), r)
    n_name = norm(entity.get("name"))
    rows = []
    for m in models:
        mid = m.get("model_id")
        r = by_model.get(mid)
        rank = None
        if r and r.get("status") == "ok":
            for e in (r.get("entities") or []):
                if e.get("id") == entity.get("id") or e.get("slug") == entity.get("slug") or norm(e.get("name")) == n_name:
                    rank = e.get("rank")
                    break
        rows.append({
            "id": mid, "name": m.get("name") or mid, "provider": m.get("provider") or "",
            "rank": rank, "mentioned": rank is not None, "status": (r or {}).get("status") or "missing",
        })
    ranks = [x["rank"] for x in rows if x["rank"] is not None]
    consensus = {
        "of": len(rows), "mentioned": len(ranks),
        "rank1": sum(1 for x in ranks if x == 1),
        "bestRank": min(ranks) if ranks else None,
        "meanRank": round(sum(ranks) / len(ranks), 2) if ranks else None,
        "models": rows,
    }
    # citations: from answers that actually named the entity, best-ranked answer first.
    ent_tokens = set()
    for t in [entity.get("name")] + list(entity.get("aliases") or []):
        n = norm(t)
        if len(n) >= 4:
            ent_tokens.add(n)
    parts = [p for p in re.split(r"[\s()]+", str(entity.get("name") or "")) if p]
    for k in range(1, len(parts)):
        n = norm("".join(parts[:k]))
        if len(n) >= 4:
            ent_tokens.add(n)

    def ent_match(c):
        hay = norm((c.get("title") or "") + " " + (c.get("url") or ""))
        return any(tok in hay for tok in ent_tokens)

    seen = set()
    named = [(x["rank"], i, x) for i, x in enumerate(rows) if x["rank"] is not None]
    named.sort(key=lambda t: (t[0], t[1]))
    citations = []
    used_answer = set()
    for _, _, x in named:
        r = by_model.get(x["id"])
        if not r:
            continue
        for c in (r.get("citations") or []):
            url = c.get("url") or ""
            dom = (c.get("domain") or "").lower()
            if not url or "genrank.com" in dom or "genrank.com" in url or url in seen or not ent_match(c):
                continue
            seen.add(url)
            used_answer.add(x["id"])
            citations.append({
                "url": url, "domain": dom, "title": clean(c.get("title") or dom, 90),
                "model": x["name"], "modelRank": x["rank"],
            })
            break
    if len(citations) < 4:
        order = [t for t in named if t[2]["id"] not in used_answer] + [t for t in named if t[2]["id"] in used_answer]
        for _, _, x in order:
            r = by_model.get(x["id"])
            if not r:
                continue
            added = 0
            for c in (r.get("citations") or []):
                url = c.get("url") or ""
                dom = (c.get("domain") or "").lower()
                if not url or "genrank.com" in dom or "genrank.com" in url or url in seen:
                    continue
                seen.add(url)
                citations.append({
                    "url": url, "domain": dom, "title": clean(c.get("title") or dom, 90),
                    "model": x["name"], "modelRank": x["rank"],
                })
                added += 1
                if added >= 1 or len(citations) >= 5:
                    break
            if len(citations) >= 5:
                break
    return consensus, citations


GROUP_ID = {
    "electronics": "electronics", "home": "home", "fashion": "fashion", "beauty": "beauty",
    "health": "health", "food": "food", "baby": "baby", "pets": "pets", "sports": "sports", "office": "office",
}


def qscore(q, leaf):
    short = leaf[len("products-"):]
    kws = KW.get(leaf, [])
    s = q["slug"]; t = q["text"]
    g = 0
    if re.match(r"^" + re.escape(short) + r"-best-general(-\d+)?$", s): g += 140
    if "best-general" in s: g += 50
    if "overall" in s: g += 110
    if re.search(r"가장 (좋은|맛있는|인기 있는|믿을 만한|편한|잘 만드는|많이 찾는)", t): g += 70
    if re.search(r"가성비 (좋은|가장 좋은|뛰어난)", t): g += 60
    if "브랜드 순위" in t: g += 50
    if s.startswith(short + "-"): g += 25
    hits = sum(1 for k in kws if k.lower() in t.lower() or k.lower() in s.lower())
    g += min(hits, 3) * 8
    w = q.get("weeks_measured") or 0
    sc = (q.get("rank") or {}).get("score") or 0
    return g + w * 5 + sc * 0.6


def cached_qres(slug):
    for pre in ("qres2-", "qres-"):
        p = os.path.join(RAW, f"{pre}{slug}.json")
        if os.path.exists(p):
            try:
                d = json.load(open(p, encoding="utf-8"))
                if not d.get("_not_found"):
                    return d
            except Exception:  # noqa: BLE001
                pass
    return None


def qres_consensus(entity, qres):
    """Consensus + citations for one entity from one question result, or None when not mentioned."""
    models = (qres or {}).get("models") or []
    if not models:
        return None, []
    cs, citations = build_consensus_and_citations(entity, qres)
    return cs, citations


def build():
    by = load_categories()
    qmap = json.load(open(os.path.join(ROOT, "_build", "qmap.json"), encoding="utf-8"))
    old = json.load(open(os.path.join(ROOT, "src", "snapshot.json"), encoding="utf-8"))
    old_entity_slugs = {}
    for it in old["items"].values():
        if it.get("entitySlug"):
            old_entity_slugs[norm(it["entitySlug"])] = it["slug"]
    items = {}
    cat_meta = []
    seen_entity = {}
    week_start = old["meta"]["week_start"]
    method_v = old["meta"]["methodology_version"]
    for leaf in SELECT:
        cat = by[leaf]
        parent = parent_of(leaf)
        group = GROUP_BY_PARENT[parent.split("-")[1]]
        rk = json.load(open(os.path.join(RAW, f"rank-{leaf}.json"), encoding="utf-8"))
        short = leaf[len("products-"):]
        kws = KW.get(leaf, [])
        all_q = [q for q in load_qlist(parent) if q.get("status", "active") == "active"]
        matched = [q for q in all_q if q["slug"].startswith(short + "-") or q["slug"] == short
                   or any(k.lower() in q["text"].lower() or k.lower() in q["slug"].lower() for k in kws)]
        matched.sort(key=lambda q: -qscore(q, leaf))
        primary_slug = qmap.get(leaf)
        # cached question results, primary first
        qpool = []
        for q in matched:
            qr = cached_qres(q["slug"])
            if qr:
                qpool.append((q, qr))
        if not qpool and primary_slug:
            qr = cached_qres(primary_slug)
            qm = next((q for q in all_q if q["slug"] == primary_slug), {"slug": primary_slug, "text": ""})
            if qr:
                qpool.append((qm, qr))
        # ensure primary question is first among qpool when present
        qpool.sort(key=lambda x: (0 if x[0]["slug"] == primary_slug else 1, -qscore(x[0], leaf)))
        qres_by_slug = {q["slug"]: qr for q, qr in qpool}
        rows = rk.get("rankings") or []
        week_start = rk.get("week_start") or week_start
        method_v = rk.get("methodology_version") or method_v
        hist_path = os.path.join(RAW, f"hist-{leaf}.json")
        hist = json.load(open(hist_path, encoding="utf-8")) if os.path.exists(hist_path) else {}
        hist_weeks = [w["week_start"] for w in (hist.get("weeks") or [])][-4:]
        hist_points = {}
        for p in (hist.get("points") or []):
            if p.get("week_start") in hist_weeks:
                hist_points.setdefault(p.get("entity_id"), {})[p["week_start"]] = p
        picked = 0
        for row in rows:
            eslug = row.get("slug") or ""
            nk = norm(eslug)
            if nk in old_entity_slugs:
                continue
            if nk in seen_entity:
                continue
            seen_entity[nk] = leaf
            ent = {"id": row.get("id"), "slug": eslug, "name": row.get("name")}
            best = None  # (mentioned, -meanRank, rank1, order, q, cs, cits)
            for order, (q, qr) in enumerate(qpool):
                cs, cits = build_consensus_and_citations(ent, qr)
                key = (cs["mentioned"], -(cs["meanRank"] if cs["meanRank"] is not None else 999), cs["rank1"], -order)
                if best is None or key > best[0]:
                    best = (key, q, cs, cits, qr)
            if best is not None:
                _, qsel, consensus, citations, qrsel = best
            else:
                qsel = next((q for q in all_q if q["slug"] == primary_slug), None)
                consensus, citations, qrsel = None, [], None
            prev = row.get("previous_rank")
            delta = (prev - row["rank"]) if prev is not None else None
            pts = hist_points.get(row.get("id"), {})
            trend = [{"week": w, "rank": pts[w]["rank"]} for w in hist_weeks if w in pts]
            if len(trend) < 2 and prev is not None and rk.get("previous_week"):
                trend = [{"week": rk["previous_week"], "rank": prev}, {"week": rk.get("week_start"), "rank": row["rank"]}]
            if not trend:
                trend = [{"week": rk.get("week_start"), "rank": row["rank"]}]
            alts = [
                {"name": r["name"], "slug": r["slug"], "rank": r["rank"], "score": round(r.get("score") or 0, 1), "prevRank": r.get("previous_rank")}
                for r in rows if r.get("id") != row.get("id") and r.get("slug") != eslug
            ][:4]
            label = cat["name_ko"]
            qtext = (qsel or {}).get("text")
            blurb = f"{label} 카테고리에서 GenRank.com AI 6곳이 꼽은 {row['rank']}위 제품." + (
                f" “{qtext}” 질문의 합의 순위와 인용 출처를 확인하세요." if qtext else " 합의 순위와 인용 출처를 확인하세요."
            )
            item = {
                "slug": eslug, "entitySlug": eslug, "entityId": row.get("id"),
                "name": row.get("name"), "entityName": row.get("name"), "type": "",
                "group": group, "kind": "product", "query": row.get("name"), "blurb": blurb,
                "aliases": [], "website": "",
                "category": {
                    "key": leaf, "name": label, "level": cat.get("level") or 3,
                    "rank": row["rank"], "total": rk.get("total"), "score": round(row.get("score") or 0, 1),
                    "mentions4w": None, "questions": cat.get("questions"),
                },
                "categoryLabel": label,
                "categories": [{"key": leaf, "name": label, "rank": row["rank"], "total": rk.get("total"), "level": cat.get("level") or 3}],
                "prevRank": prev, "delta": delta, "trend": trend,
                "question": {
                    "slug": (qsel or {}).get("slug"), "text": qtext,
                    "inclusionRate4w": None, "meanRank": None,
                } if qsel else None,
                "consensus": consensus, "citations": citations, "sources": [],
                "alternatives": alts, "coMentions": [], "scoreSummary": None,
                "links": {
                    "genrankEntity": f"https://www.genrank.com/ko-kr/e/{urllib.parse.quote(str(eslug))}",
                    "genrankQuestion": f"https://www.genrank.com/ko-kr/q/{urllib.parse.quote(str((qsel or {}).get('slug')))}" if qsel else None,
                    "genrankCategory": f"https://www.genrank.com/ko-kr/c/{leaf}",
                    "page": f"/check/{eslug}",
                },
                "weekStart": (qrsel or {}).get("week_start") or week_start,
                "methodologyVersion": (qrsel or {}).get("methodology_version") or method_v,
            }
            items[eslug] = item
            picked += 1
        count = sum(1 for it in items.values() if it["category"]["key"] == leaf) + sum(
            1 for it in old["items"].values() if it.get("kind") == "product" and (it.get("category") or {}).get("key") == leaf
        )
        cat_meta.append({"key": leaf, "name": cat["name_ko"], "label": cat["name_ko"].replace(" 및 ", "·").replace(", ", "·"), "group": group, "count": count})
        print(f"{leaf:42s} · new {picked:2d} · total {count:2d} · qpool {len(qpool)}")
    out = {"categories": cat_meta, "items": items}
    json.dump(out, open(os.path.join(ROOT, "_build", "catalog_items.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"\nWrote catalog_items.json · categories {len(cat_meta)} · new items {len(items)} · bytes {os.path.getsize(os.path.join(ROOT, '_build', 'catalog_items.json'))}")


if __name__ == "__main__":
    if "--plan" in sys.argv:
        plan()
    elif "--fetch" in sys.argv:
        fetch()
    elif "--build" in sys.argv:
        build()
    else:
        print(__doc__)
