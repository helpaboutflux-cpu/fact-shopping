#!/usr/bin/env python3
"""Build src/snapshot.json for FactBadge from the GenRank API v2.

Raw responses are cached under _build/raw (git-ignored, no secrets).
GENRANK_API_KEY is read from the environment only.

Usage:
  GENRANK_API_KEY=... python3 scripts/build_snapshot.py [--force] [--only slug1,slug2]
"""
import json
import os
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "_build", "raw")
BASE = "https://www.genrank.com/api/v2"
UA = "FactBadge/1.0 (https://factbadge.helpaboutflux.workers.dev)"
KST = timezone(timedelta(hours=9))

FORCE = "--force" in sys.argv
ONLY = None
if "--only" in sys.argv:
    ONLY = set(sys.argv[sys.argv.index("--only") + 1].split(","))

_last_call = [0.0]


def api(path, name, force=False):
    """GET a GenRank API path with a local raw cache, rate pacing and 429 retry."""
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
    for attempt in range(7):
        wait = 2.5 - (time.time() - _last_call[0])
        if wait > 0:
            time.sleep(wait)
        try:
            req = urllib.request.Request(BASE + path, headers={
                "Authorization": "Bearer " + key,
                "Accept": "application/json",
                "User-Agent": UA,
            })
            _last_call[0] = time.time()
            with urllib.request.urlopen(req, timeout=40) as res:
                data = json.loads(res.read().decode("utf-8"))
                rem = res.headers.get("X-Quota-Remaining")
            with open(dest, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False)
            print(f"  fetched {name} (quota left {rem})", flush=True)
            return data, False
        except urllib.error.HTTPError as e:
            last = e
            if e.code == 429:
                ra = e.headers.get("Retry-After") if e.headers else None
                try:
                    sec = int(ra) + 2
                except Exception:  # noqa: BLE001
                    sec = 25 + 10 * attempt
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


def edition_labels(week_start):
    d = datetime.strptime(week_start, "%Y-%m-%d")
    sat = d + timedelta(days=6)
    iso = sat.isocalendar()
    return f"{iso.year}-{iso.week:02d} 주", f"{iso.year}-{iso.week:02d} 주 · {week_start} 에디션"


def clean(s, n=110):
    s = " ".join(str(s or "").split())
    return s if len(s) <= n else s[: n - 1].rstrip() + "…"


def norm(s):
    s = unicodedata.normalize("NFKC", str(s or "")).lower()
    return "".join(ch for ch in s if ch.isalnum())


def main():
    cur = json.load(open(os.path.join(ROOT, "scripts", "curation.json"), encoding="utf-8"))
    runs, _ = api("/runs?language=ko&weeks=3", "runs")
    done = sorted(
        [r for r in runs.get("runs", []) if r.get("language") == "ko" and r.get("status") == "completed"],
        key=lambda r: str(r.get("week_start")), reverse=True,
    )
    latest_run = done[0] if done else {}
    print("runs:", [(r.get("week_start"), r.get("status")) for r in done[:3]])

    items = {}
    cat_rankings = {}
    week_counter = {}
    models_meta = None
    method_versions = {}

    for ci in cur["items"]:
        slug = ci["slug"]
        if ONLY and slug not in ONLY:
            continue
        ent = ci["entity"]
        print(f"\n## {slug} ({ent})", flush=True)
        ov, _ = api(f"/entities/{urllib.parse.quote(ent)}/overview?language=ko", f"overview-{slug}")
        if ov.get("_not_found") or not ov.get("entity"):
            print("  SKIP: entity not found")
            continue
        entity = ov["entity"]
        cats = sorted([c for c in (ov.get("categories") or []) if c.get("rank")], key=lambda c: (c["rank"], -c.get("level", 0)))
        if not cats:
            print("  SKIP: no ranked category")
            continue
        primary = next((c for c in cats if (c.get("level") or 0) >= 2), cats[0])

        # top question + full per-model results (citations + 6-model consensus)
        qs = [q for q in (ov.get("questions") or []) if q.get("slug") and q.get("status", "active") == "active"]
        qs.sort(key=lambda q: (-(q.get("inclusion_rate_4w") or 0), q.get("mean_rank") or 99))
        q = qs[0] if qs else None
        qres = None
        if q:
            qres, _ = api(f"/questions/{urllib.parse.quote(q['slug'])}/results?language=ko", f"qres-{q['slug']}")
            if qres.get("_not_found"):
                qres = None

        consensus = None
        citations = []
        if qres:
            models = qres.get("models") or []
            if models_meta is None:
                models_meta = models
            responses = qres.get("responses") or []
            by_model = {}
            for r in responses:
                by_model.setdefault(r.get("model_id"), r)
            model_rows = []
            for m in models:
                mid = m.get("model_id")
                r = by_model.get(mid)
                rank = None
                if r and r.get("status") == "ok":
                    for e in (r.get("entities") or []):
                        if e.get("id") == entity.get("id") or e.get("slug") == entity.get("slug") or norm(e.get("name")) == norm(entity.get("name")):
                            rank = e.get("rank")
                            break
                model_rows.append({
                    "id": mid, "name": m.get("name") or mid, "provider": m.get("provider") or "",
                    "weight": m.get("weight"), "rank": rank, "mentioned": rank is not None,
                    "status": (r or {}).get("status") or "missing",
                })
            ranks = [x["rank"] for x in model_rows if x["rank"] is not None]
            consensus = {
                "of": len(model_rows),
                "mentioned": len(ranks),
                "rank1": sum(1 for x in ranks if x == 1),
                "bestRank": min(ranks) if ranks else None,
                "meanRank": round(sum(ranks) / len(ranks), 2) if ranks else None,
                "models": model_rows,
            }
            # citations: from answers that actually named the entity, best-ranked answer first.
            # Prefer a citation whose title/URL matches the entity itself (1 per answer), then fill from the same answers.
            ent_tokens = set()
            for t in [entity.get("name")] + list(entity.get("aliases") or []):
                n = norm(t)
                if len(n) >= 3:
                    ent_tokens.add(n)
            # also add 2-3 word prefixes of the entity name so "애플 에어팟 프로 3세대" matches
            parts = [p for p in str(entity.get("name") or "").replace("(", " ").replace(")", " ").split() if p]
            for k in range(1, len(parts)):
                n = norm("".join(parts[:k]))
                if len(n) >= 3:
                    ent_tokens.add(n)

            def ent_match(c):
                hay = norm((c.get("title") or "") + " " + (c.get("url") or ""))
                return any(tok in hay for tok in ent_tokens)

            seen = set()
            named = [(x["rank"], i, x) for i, x in enumerate(model_rows) if x["rank"] is not None]
            named.sort(key=lambda t: (t[0], t[1]))
            used_answer = set()
            # pass 1: one entity-matching citation per named answer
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
            # pass 2: fill with citations from the named answers that did not contribute yet first, then the rest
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
            ws = qres.get("week_start")
            if ws:
                week_counter[ws] = week_counter.get(ws, 0) + 1
            if qres.get("methodology_version"):
                method_versions[qres["methodology_version"]] = method_versions.get(qres["methodology_version"], 0) + 1

        # category ranking for alternatives + previous rank
        ckey = primary["key"]
        if ckey not in cat_rankings:
            rk, _ = api(f"/categories/{ckey}/rankings?language=ko&limit=10", f"rank-{ckey}")
            cat_rankings[ckey] = rk if not rk.get("_not_found") else {}
        rk = cat_rankings[ckey]
        rows = rk.get("rankings") or []
        alternatives = [
            {"name": r["name"], "slug": r["slug"], "rank": r["rank"], "score": round(r.get("score") or 0, 1), "prevRank": r.get("previous_rank")}
            for r in rows if r.get("id") != entity.get("id") and r.get("slug") != entity.get("slug")
        ][:4]
        if not alternatives:
            alternatives = [
                {"name": c["name"], "slug": c["slug"], "rank": i + 1, "answers": c.get("answers"), "prevRank": None}
                for i, c in enumerate((ov.get("co_mentions") or [])[:4])
            ]

        # trend points for primary category
        trend = []
        for t in (ov.get("trend") or []):
            if (t.get("category") or {}).get("key") == ckey:
                trend = t.get("points") or []
                break
        trend = trend[-4:]
        prev_rank = None
        if len(trend) >= 2 and trend[-1].get("week_start") != trend[-2].get("week_start"):
            prev_rank = trend[-2].get("rank")
        # category rankings previous_rank is authoritative for the latest edition
        for r in rows:
            if r.get("id") == entity.get("id") or r.get("slug") == entity.get("slug"):
                if r.get("previous_rank") is not None:
                    prev_rank = r["previous_rank"]
        delta = (prev_rank - primary["rank"]) if prev_rank is not None else None

        sources = [
            {"domain": s["domain"], "answers": s.get("answers"), "questions": s.get("questions")}
            for s in (ov.get("sources") or []) if "genrank.com" not in (s.get("domain") or "")
        ][:6]

        item = {
            "slug": slug,
            "entitySlug": entity.get("slug"),
            "entityId": entity.get("id"),
            "name": ci.get("label") or entity.get("name"),
            "entityName": entity.get("name"),
            "type": entity.get("type") or "",
            "group": ci["group"],
            "kind": ci.get("kind") or "product",
            "query": ci.get("query") or entity.get("name"),
            "blurb": ci.get("blurb") or "",
            "aliases": [a for a in (entity.get("aliases") or []) if a][:14],
            "website": entity.get("website"),
            "category": {
                "key": ckey, "name": primary.get("name_ko"), "level": primary.get("level"),
                "rank": primary["rank"], "total": primary.get("total"), "score": round(primary.get("score") or 0, 1),
                "mentions4w": primary.get("mentions_4w"), "questions": primary.get("questions"),
            },
            "categories": [
                {"key": c["key"], "name": c.get("name_ko"), "rank": c["rank"], "total": c.get("total"), "level": c.get("level")}
                for c in cats[:4]
            ],
            "prevRank": prev_rank,
            "delta": delta,
            "trend": [{"week": p.get("week_start"), "rank": p.get("rank"), "total": p.get("total")} for p in trend],
            "question": {
                "slug": q.get("slug"), "text": q.get("text"),
                "inclusionRate4w": q.get("inclusion_rate_4w"), "meanRank": q.get("mean_rank"),
            } if q else None,
            "consensus": consensus,
            "citations": citations,
            "sources": sources,
            "alternatives": alternatives,
            "coMentions": [
                {"name": c["name"], "slug": c["slug"], "answers": c.get("answers"), "questions": c.get("questions"), "surfaces": c.get("surfaces")}
                for c in (ov.get("co_mentions") or [])[:5]
            ],
            "scoreSummary": {
                "inclusionRate4w": (entity.get("score_summary") or {}).get("inclusion_rate_4w"),
                "mentions4w": (entity.get("score_summary") or {}).get("mentions_4w"),
                "trials4w": (entity.get("score_summary") or {}).get("trials_4w"),
                "questions": (entity.get("score_summary") or {}).get("questions"),
            },
            "checklist": cur["checklists"].get(ci["group"], []),
            "links": {
                "genrankEntity": f"https://www.genrank.com/ko-kr/e/{urllib.parse.quote(str(entity.get('slug')))}",
                "genrankQuestion": f"https://www.genrank.com/ko-kr/q/{urllib.parse.quote(str(q.get('slug')))}" if q else None,
                "genrankCategory": f"https://www.genrank.com/ko-kr/c/{ckey}",
                "page": f"/check/{slug}",
            },
            "weekStart": (qres or {}).get("week_start") or latest_run.get("week_start"),
            "methodologyVersion": (qres or {}).get("methodology_version") or (ov.get("meta") or {}).get("methodology_version"),
        }
        items[slug] = item
        cs = consensus or {}
        print(f"  {item['name']} · {primary.get('name_ko')} {primary['rank']}/{primary.get('total')} · consensus {cs.get('mentioned')}/{cs.get('of')} · cits {len(citations)} · alts {len(alternatives)}")

    week_start = max(week_counter, key=week_counter.get) if week_counter else latest_run.get("week_start")
    prev_week = next((r.get("week_start") for r in done if r.get("week_start") and r.get("week_start") < week_start), None)
    week_label, edition_label = edition_labels(week_start)
    methodology = max(method_versions, key=method_versions.get) if method_versions else "7.2"

    groups = []
    for g in cur["groups"]:
        gs = [i["slug"] for i in cur["items"] if i["group"] == g["id"] and i["slug"] in items]
        groups.append({**g, "items": gs, "count": len(gs)})

    snapshot = {
        "meta": {
            "api_version": "v2",
            "methodology_version": methodology,
            "week_start": week_start,
            "prev_week_start": prev_week,
            "week_label": week_label,
            "edition_label": edition_label,
            "built_at": datetime.now(KST).isoformat(timespec="seconds"),
            "source": "GenRank.com",
            "source_base": "https://www.genrank.com/ko-kr",
            "api_docs": "https://www.genrank.com/api/v2/docs.md",
            "models": [
                {"id": m.get("model_id"), "name": m.get("name"), "provider": m.get("provider"), "weight": m.get("weight")}
                for m in (models_meta or [])
            ],
            "groups": groups,
            "counts": {"items": len(items), "groups": len([g for g in groups if g["count"]]), "citations": sum(len(i["citations"]) for i in items.values())},
        },
        "items": items,
    }
    out = os.path.join(ROOT, "src", "snapshot.json")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    json.dump(snapshot, open(out, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"\nWrote {out} · {os.path.getsize(out)} bytes · items {len(items)} · edition {edition_label} · methodology {methodology}")


if __name__ == "__main__":
    main()
