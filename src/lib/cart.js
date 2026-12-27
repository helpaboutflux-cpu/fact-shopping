// 장바구니 팩트 진단기 (cart) — 담아 둔 상품 여러 개를 한 번에 진단하는 순수 계산 모듈.
//
// 원칙: 판정·대체품·절약액은 모두 src/snapshot.json 의 실제 AI 6곳 합의(consensus)와
// 실제로 캐시/조회된 최저가(prices, Serper.dev Google Shopping)만 사용합니다.
// 가격이 확인되지 않은 항목은 금액을 지어내지 않고 "가격 확인 후 계산"으로 표시합니다.
import { getItem, isBrandEntry, realRankItems } from "./data.js";
import { formatWon, priceLinks, priceHistoryStats } from "./price.js";
import { diagnoseEntityRadar } from "./radar.js";

// v5.1: 저장(북마크) + 장바구니 통합 목록 — 최대 20개 (브라우저 localStorage 단일 소스).
export const CART_MAX = 20;
export const CART_STORE_KEY = "factbadge.cart.v1";
export const LEGACY_BOOKMARK_STORE_KEY = "factbadge.v1";

// 예시 목록 — 실제 snapshot.json 항목만(고합의 1위 · 레이더 경고 · 저합의/미언급 · 브랜드 항목 조합).
export const EXAMPLE_CART = [
  "airpods-pro-3",          // 오디오 합의 6/6 · GenRank 1위 · 레이더 신호 없음
  "sony-zv-e10-ii",         // 카메라 · 블로그 인용 3/3(100%) · 글로벌 AI만 추천 (교체 검토)
  "샥즈-오픈런-프로-2",       // 같은 카테고리 · AI 미언급(0/6)
  "galaxy-s26-ultra",       // 스마트폰 합의 6/6 · GenRank 1위
  "갤럭시-z플립8",            // 같은 카테고리 · AI 미언급(0/6)
  "이케아",                  // 순수 브랜드 항목
];

export const CART_VERDICT_LABEL = {
  keep: "유지",
  review: "교체 검토",
  check: "직접 확인 필요",
};

/** ?items=slug1,slug2,... → 최대 10개 slug 배열 (중복 제거 · 안전 디코딩). */
export function parseCartSlugs(raw) {
  let s = String(raw == null ? "" : raw).trim();
  if (!s) return [];
  const out = [];
  const seen = new Set();
  for (const part of s.split(",")) {
    let t = part.trim();
    if (!t) continue;
    try { t = decodeURIComponent(t); } catch { /* keep as-is */ }
    t = t.trim();
    if (!t || seen.has(t)) continue;
    seen.add(t);
    out.push(t);
    if (out.length >= CART_MAX) break;
  }
  return out;
}

export function cartQuery(slugs) {
  return (slugs || []).map((s) => encodeURIComponent(String(s))).join(",");
}

/** 장바구니 SSR/하이드레이션에 필요한 가격 조회 대상 이름 (담은 상품 + 각 대체품). */
export function cartNames(snap, slugs) {
  const names = [];
  const seen = new Set();
  const push = (n) => { if (n && !seen.has(n)) { seen.add(n); names.push(n); } };
  for (const slug of (slugs || []).slice(0, CART_MAX)) {
    const it = getItem(snap, slug);
    if (!it || it.kind !== "product" || isBrandEntry(it)) continue;
    push(it.name);
    const alt = altFor(snap, it);
    if (alt && alt.name) push(alt.name);
  }
  return names;
}

function priceOf(prices, name) {
  const p = prices && name ? prices[name] : null;
  const history = Array.isArray(p && p.history) ? p.history : [];
  if (p && p.configured && p.matched && Number(p.amount) > 0) {
    const links = p.links || priceLinks(name);
    return {
      live: true, amount: Number(p.amount), text: formatWon(p.amount) || p.amountText || "",
      mall: p.mall || "Google Shopping", link: p.link || links.naver, links,
      rating: Number(p.rating) > 0 ? Number(p.rating) : null, ratingCount: Number(p.ratingCount) > 0 ? Number(p.ratingCount) : null,
      error: null,
      // v5.3: 일일 최저가 이력 + N일/N주 최저가 배지 계산값
      history, stats: priceHistoryStats(history, p.amount),
    };
  }
  return {
    live: false, amount: null, text: null, mall: null, link: null,
    links: (p && p.links) || priceLinks(name || ""),
    rating: null, ratingCount: null,
    error: (p && p.error) || null,
    note: p && p.error ? "가격 응답 오류 — 링크로 확인" : "가격 확인 후 계산",
    history, stats: priceHistoryStats(history, null),
  };
}

function altFor(snap, item) {
  const key = item && item.category && item.category.key;
  if (!key) return null;
  const pool = realRankItems(snap, key, { fallback: false }).items || [];
  const alt = pool.find((it) => it && it.slug !== item.slug && !isBrandEntry(it));
  return alt || null;
}

/**
 * diagnoseCart(snap, slugs, { prices }) → 장바구니 진단 결과.
 * prices: { [상품명]: { configured, matched, amount, mall, link, links, ... } } — 캐시/실조회 최저가.
 */
export function diagnoseCart(snap, slugs, { prices = {} } = {}) {
  const list = (slugs || []).slice(0, CART_MAX);
  const items = list.map((slug) => {
    const item = getItem(snap, slug);
    if (!item) {
      return {
        slug, found: false, name: slug, kind: null, isBrand: false,
        verdict: "check", verdictLabel: CART_VERDICT_LABEL.check,
        reason: `이 항목은 GenRank ${(snap && snap.meta && snap.meta.week_label) || "이번 주"} 스냅샷 목록에서 찾지 못했어요. 주소의 slug를 확인해 주세요.`,
        mentioned: null, of: 6, meanRank: null, categoryName: "", catRank: null, catTotal: null,
        categoryKey: null, links: null, cite: null, alts: null, alt: null,
        price: priceOf(prices, slug), altPrice: null, savings: null, savingsPending: false, savingsNote: "가격 확인 후 계산",
        evidence: [], radar: [],
      };
    }
    const cs = item.consensus || {};
    const cat = item.category || {};
    const mentioned = cs.mentioned ?? 0;
    const of = cs.of || 6;
    const meanRank = cs.meanRank ?? null;
    const base = {
      slug: item.slug, found: true, name: item.name, kind: item.kind, isBrand: isBrandEntry(item),
      mentioned, of, meanRank, rank1: cs.rank1 ?? null,
      categoryKey: cat.key || null, categoryName: cat.name || "", catRank: cat.rank ?? null, catTotal: cat.total ?? null,
      links: item.links || null,
      cite: (item.citations || [])[0] ? { url: item.citations[0].url, domain: item.citations[0].domain, title: String(item.citations[0].title || item.citations[0].domain || "").slice(0, 100) } : null,
      price: priceOf(prices, item.name),
      alt: null, altPrice: null, savings: null, savingsPending: false, savingsNote: "",
      // v5.1: 이 제품에 걸린 레이더(편향·거품) 신호 — 카트 판정 이유 옆에 1줄로 통합 표시.
      radar: item.kind === "product" && !isBrandEntry(item) ? diagnoseEntityRadar(item, snap) : [],
    };
    if (item.kind !== "product") {
      return {
        ...base, verdict: "check", verdictLabel: CART_VERDICT_LABEL.check,
        reason: "제품 항목이 아니어서 장바구니 진단 대상이 아니에요 — 직접 확인해 주세요.",
        evidence: [], alts: null, radar: [],
      };
    }
    if (base.isBrand) {
      return {
        ...base, verdict: "check", verdictLabel: CART_VERDICT_LABEL.check,
        reason: "브랜드 항목은 단일 제품이 아니라 AI 합의·최저가를 매길 수 없어요. 공식몰에서 대표 제품을 직접 확인하세요.",
        evidence: [`단일 제품이 아닌 브랜드 항목 (AI 6곳 중 ${mentioned}곳 언급)`], alts: null, radar: [],
      };
    }
    const alt = altFor(snap, item);
    const altCs = (alt && alt.consensus) || {};
    const altM = altCs.mentioned ?? 0;
    const altMean = altCs.meanRank ?? null;
    const altBetter = !!alt && (altM > mentioned || (altM === mentioned && altMean !== null && (meanRank === null || altMean < meanRank)));
    let verdict, reason;
    if (mentioned >= 5) {
      verdict = "keep";
      reason = `AI ${of}곳 중 ${mentioned}곳이 이 제품을 언급했어요${meanRank !== null ? ` (평균 ${meanRank}위)` : ""} — AI 추천이 가장 많이 겹치는 편이에요.`;
    } else if (alt && altBetter && (mentioned <= 2 || altM - mentioned >= 2)) {
      verdict = "review";
      reason = `같은 카테고리 AI 합의 1순위 ‘${alt.name}’(AI ${altM}/${of}곳)이 이 제품(AI ${mentioned}/${of}곳)보다 AI 합의가 높아요.`;
    } else {
      verdict = "check";
      reason = mentioned === 0
        ? "AI 6곳이 이 제품을 한 번도 언급하지 않았어요 — 같은 카테고리 대체 1위와 가격·후기를 직접 비교하세요."
        : `AI ${of}곳 중 ${mentioned}곳만 언급했어요${meanRank !== null ? ` (평균 ${meanRank}위)` : ""} — 가격·후기를 직접 확인하고 대체 1위와 비교해 보세요.`;
    }
    let altObj = null;
    if (alt) {
      const altCat = alt.category || {};
      altObj = {
        slug: alt.slug, name: alt.name, mentioned: altM, of: altCs.of || 6, meanRank: altMean,
        categoryName: altCat.name || "", catRank: altCat.rank ?? null, catTotal: altCat.total ?? null,
        altBetter, links: alt.links || null,
        price: priceOf(prices, alt.name),
      };
    }
    // 절약 가능 금액 — "교체 검토" 항목에서 현재 제품과 대체품 모두 실제 최저가가 있을 때만 계산.
    let savings = null, savingsPending = false, savingsNote = "";
    if (verdict === "review" && altObj) {
      const curP = base.price, altP = altObj.price;
      if (curP.live && altP.live) {
        const diff = curP.amount - altP.amount;
        if (diff > 0) {
          savings = diff;
          savingsNote = `${curP.text} → ${altP.text} (${altP.mall}) · ${formatWon(diff) || `${diff}원`} 절약`;
        } else {
          savingsNote = `대체 제품 최저가(${altP.text})가 지금 최저가(${curP.text})보다 비싸요 — 절약 없음`;
        }
      } else {
        savingsPending = true;
        savingsNote = "가격 확인 후 계산";
      }
    }
    const evidence = [
      `AI ${of}곳 중 ${mentioned}곳 언급${meanRank !== null ? ` · 평균 ${meanRank}위` : ""}${cs.rank1 ? ` · 1순위 ${cs.rank1}곳` : ""}`,
      base.categoryName ? `${base.categoryName} GenRank ${base.catRank}위/${base.catTotal}` : "",
    ].filter(Boolean);
    return {
      ...base, verdict, verdictLabel: CART_VERDICT_LABEL[verdict], reason,
      alt: altObj, alts: altObj, altPrice: altObj ? altObj.price : null,
      savings, savingsPending, savingsNote, evidence,
    };
  });

  const keep = items.filter((x) => x.verdict === "keep").length;
  const review = items.filter((x) => x.verdict === "review").length;
  const check = items.filter((x) => x.verdict === "check").length;
  const savingsItems = items.filter((x) => typeof x.savings === "number" && x.savings > 0);
  const savingsTotal = savingsItems.reduce((a, x) => a + x.savings, 0);
  const pendingItems = items.filter((x) => x.savingsPending);
  const knownPriceItems = items.filter((x) => x.price && x.price.live).length;
  const savingsState = savingsTotal > 0 ? "known" : (pendingItems.length ? "pending" : "none");
  return {
    slugs: list,
    items,
    summary: {
      total: items.length, keep, review, check,
      savingsTotal: savingsTotal > 0 ? savingsTotal : null,
      savingsTotalText: savingsTotal > 0 ? (formatWon(savingsTotal) || `${savingsTotal}원`) : null,
      savingsItems: savingsItems.length,
      pendingCount: pendingItems.length,
      knownPriceItems,
      savingsState,
    },
  };
}
