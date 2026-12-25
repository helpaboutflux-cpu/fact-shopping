#!/usr/bin/env python3
"""Search GenRank entities for candidate FactBadge check items (raw cache in _build/search)."""
import json
import os
import sys
import time
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "_build", "search")
os.makedirs(OUT, exist_ok=True)
BASE = "https://www.genrank.com/api/v2"
UA = "FactBadge/1.0 (https://factbadge.helpaboutflux.workers.dev)"

TERMS = sys.argv[1:] or [
    "쿠팡", "네이버쇼핑", "올리브영", "무신사", "다이소", "스타벅스", "배달의민족", "유니클로", "나이키",
    "에어팟 프로 3", "소니 WH-1000XM6", "갤럭시 S26 울트라", "아이폰 18 프로 맥스", "다이소", "에어프라이어",
    "다이슨", "무선청소기", "커피머신", "베개", "라네즈", "토리든", "에스쁘아", "클렌징폼", "신라면",
    "경량패딩", "뉴발란스", "캐리어", "보조배터리", "샤오미", "성수 카페", "강남 맛집", "제주 카페",
    "제주 여행", "부산 여행", "서울 데이트", "잠실", "한남동", "연남동", "홍대 맛집", "판교 맛집",
    "애플", "삼성전자", "LG전자", "쿠팡", "토스", "컬리", "마켓컬리", "이마트", "홈플러스",
]

key = os.environ.get("GENRANK_API_KEY")
if not key:
    sys.exit("GENRANK_API_KEY is not set")

for term in TERMS:
    dest = os.path.join(OUT, term.replace("/", "_") + ".json")
    if os.path.exists(dest):
        continue
    url = f"{BASE}/entities/search?q={urllib.parse.quote(term)}&language=ko&limit=8"
    req = urllib.request.Request(url, headers={"Authorization": "Bearer " + key, "Accept": "application/json", "User-Agent": UA})
    try:
        with urllib.request.urlopen(req, timeout=40) as r:
            d = json.loads(r.read().decode("utf-8"))
            rem = r.headers.get("X-Quota-Remaining")
    except Exception as e:  # noqa: BLE001
        print(f"FAIL {term}: {e}")
        time.sleep(5)
        continue
    json.dump(d, open(dest, "w", encoding="utf-8"), ensure_ascii=False)
    ents = d.get("entities", [])
    print(f"{term}: " + " | ".join(
        f"{e['name']} [{e['slug']}] {','.join(c['key'] for c in e.get('categories', [])[:2])} q{e.get('score_summary', {}).get('questions')}"
        for e in ents[:4]) + f"  (quota left {rem})", flush=True)
    time.sleep(2.2)
