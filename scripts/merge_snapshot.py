#!/usr/bin/env python3
"""Merge legacy hand-curated snapshot items with the collected v3 product catalog into src/snapshot.json."""
import json
import os
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KST = timezone(timedelta(hours=9))

GROUP_ORDER = ["electronics", "home", "fashion", "beauty", "health", "food", "baby", "pets", "sports", "office"]
GROUP_INFO = {
    "electronics": ("전자기기", "스마트폰·노트북·이어폰·가전처럼 사기 전에 모델명을 비교하는 제품."),
    "home": ("홈·리빙", "가구·매트리스·주방가전·청소기·생활용품."),
    "fashion": ("패션", "신발·가방·의류·시계·주얼리."),
    "beauty": ("뷰티", "스킨케어·메이크업·헤어·바디·뷰티 디바이스."),
    "health": ("건강", "영양제·상비약·마사지·건강 측정기기."),
    "food": ("식품·음료", "커피·차·과자·음료·주류·간편식."),
    "baby": ("베이비·키즈", "유모차·기저귀·수유용품·장난감·인형."),
    "pets": ("반려동물", "강아지·고양이 사료·용품·미용·영양제."),
    "sports": ("스포츠·아웃도어", "캠핑·러닝·골프·자전거·낚시 장비."),
    "office": ("문구·사무", "펜·노트·다이어리·미술용품."),
}
# Legacy product items keep their hand-written slugs; map them into the v3 group taxonomy.
def legacy_group(item):
    cat = (item.get("category") or {}).get("key") or ""
    if cat.startswith("products-"):
        g = cat.split("-")[1]
        return g if g in GROUP_ORDER else "electronics"
    return item.get("group") or ""


def main():
    legacy = os.path.join(ROOT, "_build", "legacy_snapshot.json")
    old = json.load(open(legacy if os.path.exists(legacy) else os.path.join(ROOT, "src", "snapshot.json"), encoding="utf-8"))
    cat = json.load(open(os.path.join(ROOT, "_build", "catalog_items.json"), encoding="utf-8"))

    items = {}
    for slug, it in old["items"].items():
        it = dict(it)
        if it.get("kind") == "product":
            it["group"] = legacy_group(it)
            it["categoryLabel"] = (it.get("category") or {}).get("name") or it.get("categoryLabel") or ""
        items[slug] = it
    for slug, it in cat["items"].items():
        if slug not in items:
            items[slug] = it

    products = [it for it in items.values() if it.get("kind") == "product"]
    groups = []
    for g in GROUP_ORDER:
        name, blurb = GROUP_INFO[g]
        gl = [it["slug"] for it in products if it.get("group") == g]
        if gl:
            groups.append({"id": g, "name": name, "blurb": blurb, "items": gl, "count": len(gl)})

    meta = dict(old["meta"])
    meta["built_at"] = datetime.now(KST).isoformat(timespec="seconds")
    meta["groups"] = groups
    meta["categories"] = cat["categories"]
    meta["counts"] = {
        "items": len(items),
        "products": len(products),
        "categories": len(cat["categories"]),
        "groups": len(groups),
        "citations": sum(len(it.get("citations") or []) for it in items.values()),
    }
    meta["og_slugs"] = [slug for slug in old["items"].keys()]
    snap = {"meta": meta, "items": items}
    out = os.path.join(ROOT, "src", "snapshot.json")
    json.dump(snap, open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"Wrote {out} · {os.path.getsize(out)} bytes · items {len(items)} · products {len(products)} · categories {len(cat['categories'])} · groups {len(groups)}")


if __name__ == "__main__":
    main()
