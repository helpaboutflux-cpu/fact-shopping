// v5.5 — 주간 변동 추적 (지난주 스냅샷 src/prevweek.json ↔ 이번 주 src/snapshot.json 실시간 비교).
//
// 원칙: 하드코딩 수치 0. 두 스냅샷에 모두 있는 항목의 consensus.mentioned(언급 수)와
// category.rank(GenRank 카테고리 순위)를 그대로 비교해 변동만 셉니다.
// 이번 주 새로 들어온 항목은 "이번 주 신규 진입 — 다음 주 비교 기준 저장됨"으로 정직하게 표시합니다.
import prevWeekJson from "../prevweek.json" with { type: "json" };
import { isBrandEntry } from "./brands.js";

export const PREV_WEEK = prevWeekJson;

function cacheFor() { return new WeakMap(); }
const _summaryMemo = cacheFor();

/** 항목 하나의 지난주 대비 변동. prev 항목이 없으면 isNew=true (변동을 지어내지 않음). */
export function weekDeltaFor(snap, prev, slug) {
  const item = snap && snap.items ? snap.items[slug] : null;
  if (!item) return null;
  const cur = {
    mentioned: item.consensus && item.consensus.mentioned !== undefined && item.consensus.mentioned !== null ? Number(item.consensus.mentioned) : null,
    of: (item.consensus && item.consensus.of) || 6,
    rank: item.category && item.category.rank !== undefined && item.category.rank !== null ? Number(item.category.rank) : null,
    total: item.category && item.category.total !== undefined && item.category.total !== null ? Number(item.category.total) : null,
    name: item.name || slug,
    kind: item.kind || "product",
  };
  const p = prev && prev.items ? prev.items[slug] : null;
  const available = !!(prev && prev.items && Object.keys(prev.items).length);
  if (!p) {
    return {
      slug, available, isNew: true, hasPrev: false,
      cur, prev: null,
      mentionedChanged: false, mentionedDelta: null,
      rankChanged: false, rankDelta: null,
      changed: false,
    };
  }
  const pm = p.m !== undefined && p.m !== null ? Number(p.m) : null;
  const pr = p.r !== undefined && p.r !== null ? Number(p.r) : null;
  const mentionedChanged = cur.mentioned !== null && pm !== null && cur.mentioned !== pm;
  const mentionedDelta = mentionedChanged ? cur.mentioned - pm : 0;
  const rankChanged = cur.rank !== null && pr !== null && cur.rank !== pr;
  const rankDelta = rankChanged ? pr - cur.rank : 0; // 양수 = 순위 상승(숫자 감소)
  return {
    slug, available: true, isNew: false, hasPrev: true,
    cur, prev: { mentioned: pm, rank: pr, total: p.t ?? null, name: p.n || slug, kind: p.k || "product" },
    mentionedChanged, mentionedDelta,
    rankChanged, rankDelta,
    changed: mentionedChanged || rankChanged,
  };
}

/** 사람이 읽는 변동 문장 — 실제 값 그대로. */
export function weekDeltaText(d) {
  if (!d) return "";
  if (!d.available) return "다음 주 비교 기준 저장됨";
  if (d.isNew) return "이번 주 신규 진입 — 다음 주 비교 기준으로 저장됨";
  const bits = [];
  const of = d.cur.of || (d.prev && d.prev.of) || 6;
  if (d.mentionedChanged) {
    const diff = d.mentionedDelta;
    bits.push(`AI 합의 ${d.prev.mentioned}/${of} → ${d.cur.mentioned}/${of} (${Math.abs(diff)}곳 ${diff > 0 ? "증가" : "감소"})`);
  } else if (d.cur.mentioned !== null && d.prev.mentioned !== null) {
    bits.push(`AI 합의 ${d.cur.mentioned}/${of} 그대로`);
  }
  if (d.rankChanged) {
    const up = d.rankDelta > 0;
    bits.push(`카테고리 순위 ${d.prev.rank}위 → ${d.cur.rank}위 (${up ? "▲" : "▼"}${Math.abs(d.rankDelta)}계단)`);
  } else if (d.cur.rank !== null && d.prev.rank !== null) {
    bits.push(`카테고리 순위 ${d.cur.rank}위 그대로`);
  }
  return bits.join(" · ");
}

/**
 * 전체 주간 요약 — 두 스냅샷에 모두 있는 항목(common)의 변동 집계 + 대표 변동 항목.
 * 반환: { available, prevLabel, curLabel, common, consensusChanged, rankChanged, newItems, goneItems,
 *        prevTotal, curTotal, changes:[{slug,name,kind,prev,now,delta,rankPrev,rankNow}], topDrops, topRises }
 */
export function buildWeekSummary(snap, prev = PREV_WEEK) {
  if (!snap || !snap.items) return null;
  let byPrev = _summaryMemo.get(snap);
  if (!byPrev) { byPrev = new Map(); _summaryMemo.set(snap, byPrev); }
  if (byPrev.has(prev)) return byPrev.get(prev);

  const pmap = (prev && prev.items) || {};
  const prevKeys = Object.keys(pmap);
  const curKeys = Object.keys(snap.items);
  let common = 0, consensusChanged = 0, rankChanged = 0, newItems = 0, goneItems = 0, droppedToZero = 0;
  const changes = [];
  for (const slug of curKeys) {
    const it = snap.items[slug];
    if (!it) continue;
    if (!pmap[slug]) { newItems++; continue; }
    common++;
    const d = weekDeltaFor(snap, prev, slug);
    if (d.mentionedChanged) consensusChanged++;
    if (d.rankChanged) rankChanged++;
    const brandish = !(it.kind === "product") || isBrandEntry(it);
    if (!brandish && d.mentionedChanged && d.mentionedDelta < 0 && d.cur.mentioned === 0) droppedToZero++;
    if (d.changed) {
      changes.push({
        slug, name: it.name || slug, kind: it.kind || "product", isBrandEntry: brandish,
        prevM: d.prev.mentioned, nowM: d.cur.mentioned, deltaM: d.mentionedDelta,
        prevR: d.prev.rank, nowR: d.cur.rank, deltaR: d.rankDelta,
        mentionedChanged: d.mentionedChanged, rankChanged: d.rankChanged,
        catRank: (it.category && it.category.rank) || 999,
      });
    }
  }
  for (const slug of prevKeys) if (!snap.items[slug]) goneItems++;

  const productChanged = changes.filter((c) => c.kind === "product" && !c.isBrandEntry);
  // 대표 하락: 지난주 4곳 이상이 언급했고 이번 주에도 언급은 남아 있는 제품 중 감소 폭 → 지난주 언급 수 → 카테고리 순위 순.
  // (5/6 → 0/6 처럼 사라진 항목은 별도 개수 droppedToZero 로 정직하게 함께 셉니다.)
  const drops = productChanged
    .filter((c) => c.mentionedChanged && c.deltaM < 0 && c.prevM >= 4 && c.nowM >= 1)
    .sort((a, b) => a.deltaM - b.deltaM || b.prevM - a.prevM || a.catRank - b.catRank || String(a.slug).localeCompare(String(b.slug)));
  const rises = productChanged
    .filter((c) => c.mentionedChanged && c.deltaM > 0 && c.nowM >= 3 && c.prevM >= 1)
    .sort((a, b) => b.deltaM - a.deltaM || b.nowM - a.nowM || a.catRank - b.catRank || String(a.slug).localeCompare(String(b.slug)));

  const out = {
    available: prevKeys.length > 0,
    prevLabel: (prev && prev.week_label) || "",
    prevWeekStart: (prev && prev.week_start) || "",
    curLabel: (snap.meta && snap.meta.week_label) || "",
    curWeekStart: (snap.meta && snap.meta.week_start) || "",
    prevTotal: prevKeys.length,
    curTotal: curKeys.length,
    common, consensusChanged, rankChanged, newItems, goneItems, droppedToZero,
    changes,
    topDrops: drops.slice(0, 6),
    topRises: rises.slice(0, 6),
  };
  byPrev.set(prev, out);
  return out;
}

/** 내 목록처럼 여러 slug의 변동만 추린다(페이지당 작은 계산). */
export function weekDeltasFor(snap, slugs, prev = PREV_WEEK) {
  return (slugs || []).map((slug) => weekDeltaFor(snap, prev, slug)).filter(Boolean);
}
