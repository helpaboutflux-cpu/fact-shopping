// 팩트 점수 (FACT score) — transparent 100-point composite.
//
// Official weights (total 100):
//   • AI 6곳 합의 (50)   : 언급한 AI 수(0~6, 최대 30) + 평균 순위(최대 20) — GenRank 실측
//   • 순위 안정성 (15)   : 최근 4주 순위 변화(+8) + 4주 평균 순위 수준(+7) — GenRank 실측 trend
//   • 가격 경쟁력 (20)   : 같은 카테고리 가격 중앙값 대비 저렴한 정도 — SERPER_API_KEY 필요
//   • 실구매 평가 (15)   : Google Shopping rating(최대 10) × ratingCount 신뢰도(최대 5) — 없으면 /search 리치 스니펫 ratingSummary 사용 — SERPER_API_KEY 필요
//
// Honesty rules:
//   • 측정 불가 항목(키 미연결 가격·평점, 4주 이력 없음)은 점수를 지어내지 않고 `measured:false`로 둔다.
//   • 측정 가능한 항목만으로 100점 환산하고 `provisional(잠정)`으로 표시한다.
//   • AI 0/6 언급 · 순위에 없음 제품은 AI 합의 0/50 (가짜 점수 금지).

import { isBrandEntry } from "./brands.js";

export const FACT_SCORE_VERSION = "1.0";
export const FACT_SCORE_TOTAL = 100;
export const FACT_SCORE_WEIGHTS = { ai: 50, stability: 15, price: 20, rating: 15 };
export const FACT_SCORE_PART_LABELS = { ai: "AI 6곳 합의", stability: "순위 안정성", price: "가격 경쟁력", rating: "실구매 평가" };
export const FACT_SCORE_PART_ORDER = ["ai", "stability", "price", "rating"];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round1 = (v) => Math.round(v * 10) / 10;
function fmt(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "-";
  return String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function median(nums) {
  const a = (nums || []).map(Number).filter((n) => Number.isFinite(n) && n > 0).sort((x, y) => x - y);
  if (!a.length) return null;
  const mid = Math.floor(a.length / 2);
  return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
}

export function factScoreBand(score) {
  if (score === null || score === undefined || !Number.isFinite(Number(score))) return { label: "산출 불가", tone: "none" };
  const s = Number(score);
  if (s >= 80) return { label: "매우 높음", tone: "good" };
  if (s >= 65) return { label: "높음", tone: "good" };
  if (s >= 50) return { label: "보통", tone: "neutral" };
  if (s >= 35) return { label: "낮음", tone: "caution" };
  return { label: "매우 낮음", tone: "caution" };
}

/** 1) AI 6곳 합의 — 50점 (언급 30 + 평균 순위 20). 0/6 언급이면 정확히 0점. */
export function aiConsensusPart(consensus, { unlisted = false } = {}) {
  const max = FACT_SCORE_WEIGHTS.ai;
  if (!consensus || typeof consensus !== "object") {
    return {
      key: "ai", label: FACT_SCORE_PART_LABELS.ai, max, score: 0, measured: true,
      mentioned: 0, of: 6, meanRank: null, rank1: 0, breakdown: { mentions: 0, meanRank: 0 },
      detail: unlisted ? "순위에 없음 — AI 6곳 상위 추천 목록에 없어 0/50" : "AI 6곳 합의 데이터 없음 · 0/50",
      text: `0/${max}`,
    };
  }
  const of = Number(consensus.of) || 6;
  const mentioned = clamp(Math.round(Number(consensus.mentioned) || 0), 0, of);
  const meanRankRaw = consensus.meanRank;
  const meanRank = meanRankRaw !== null && meanRankRaw !== undefined && Number.isFinite(Number(meanRankRaw)) ? Number(meanRankRaw) : null;
  const rank1 = Number(consensus.rank1) || 0;
  if (mentioned === 0) {
    return {
      key: "ai", label: FACT_SCORE_PART_LABELS.ai, max, score: 0, measured: true,
      mentioned: 0, of, meanRank: null, rank1: 0, breakdown: { mentions: 0, meanRank: 0 },
      detail: `AI ${of}곳 중 0곳 언급 · 0/${max}`, text: `0/${max}`,
    };
  }
  const mentionScore = 30 * (mentioned / of);
  const rankScore = meanRank === null ? 0 : 20 * clamp(1 - (meanRank - 1) / 9, 0, 1);
  const score = round1(clamp(mentionScore + rankScore, 0, max));
  const mr = meanRank === null ? "평균 순위 없음" : `평균 ${meanRank}위`;
  return {
    key: "ai", label: FACT_SCORE_PART_LABELS.ai, max, score, measured: true,
    mentioned, of, meanRank, rank1,
    breakdown: { mentions: round1(mentionScore), meanRank: round1(rankScore) },
    detail: `AI ${of}곳 중 ${mentioned}곳 언급 · ${mr}${rank1 ? ` · 1순위 ${rank1}곳` : ""}`,
    text: `${score}/${max}`,
  };
}

/** 2) 순위 안정성 — 15점 (4주 순위 변화 8 + 4주 평균 순위 수준 7). 이력 <2주면 미확인(측정 안 함). */
export function stabilityPart(item) {
  const max = FACT_SCORE_WEIGHTS.stability;
  const trend = ((item && item.trend) || [])
    .filter((t) => t && Number.isFinite(Number(t.rank)) && Number(t.rank) > 0)
    .slice(-4);
  if (trend.length < 2) {
    return {
      key: "stability", label: FACT_SCORE_PART_LABELS.stability, max, score: null, measured: false,
      weeks: trend.length, startRank: trend[0] ? Number(trend[0].rank) : null,
      endRank: trend.length ? Number(trend[trend.length - 1].rank) : null, change: null,
      breakdown: null, detail: "최근 4주 순위 이력 없음 · 미확인", text: `미확인 / ${max}`,
    };
  }
  const start = Number(trend[0].rank);
  const end = Number(trend[trend.length - 1].rank);
  const change = start - end; // + = climbed
  const mean = trend.reduce((s, t) => s + Number(t.rank), 0) / trend.length;
  const changeScore = 8 * clamp((change + 4) / 8, 0, 1);
  const levelScore = 7 * clamp(1 - (mean - 1) / 19, 0, 1);
  const score = round1(clamp(changeScore + levelScore, 0, max));
  const arrow = change > 0 ? `▲${change}` : change < 0 ? `▼${Math.abs(change)}` : "유지";
  return {
    key: "stability", label: FACT_SCORE_PART_LABELS.stability, max, score, measured: true,
    weeks: trend.length, startRank: start, endRank: end, change, meanRank4w: round1(mean),
    breakdown: { change: round1(changeScore), level: round1(levelScore) },
    detail: `최근 ${trend.length}주 ${start}위→${end}위 (${arrow}) · 4주 평균 ${round1(mean)}위`,
    text: `${score}/${max}`,
  };
}

/** 3) 가격 경쟁력 — 20점. 같은 카테고리 가격 중앙값 대비 저렴한 정도(표본 3개 이상). */
export function pricePart(price, categoryAmounts = [], opts = {}) {
  const max = FACT_SCORE_WEIGHTS.price;
  const base = {
    key: "price", label: FACT_SCORE_PART_LABELS.price, max, score: null, measured: false,
    amount: null, median: null, sampleSize: 0, relativePct: null, detail: "", text: `미연결 / ${max}`,
  };
  if (opts.brand) return { ...base, detail: "브랜드 항목 · 단일 최저가 미조회" };
  if (!price || !price.configured) return { ...base, detail: "가격 정보 확인 중" };
  if (!price.matched || !(Number(price.amount) > 0)) return { ...base, detail: "가격 일치 상품 없음" };
  const amount = Number(price.amount);
  const sample = [...new Set((categoryAmounts || []).map(Number).filter((n) => Number.isFinite(n) && n > 0))];
  const med = median(sample);
  // v5.3: 같은 제품의 다른 판매처 가격(offers/alternates). 판매처가 2곳 이상이면 ‘판매처 중앙값 대비 최저가 할인율’을
  // 핵심 기준으로 반영한다 — 보급형·플래그십이 섞인 카테고리의 단일 중앙값 때문에 플래그십이 0점으로 떨어지지 않게.
  const rawOffers = Array.isArray(price.offers) && price.offers.length ? price.offers
    : (Array.isArray(price.alternates) && price.alternates.length ? [{ price: amount, mall: price.mall || "best" }, ...price.alternates] : []);
  const sellerMap = new Map();
  rawOffers.forEach((o) => {
    const m = String((o && o.mall) || "").trim() || "?";
    const v = Number(o && o.price);
    if (Number.isFinite(v) && v > 0 && !sellerMap.has(m)) sellerMap.set(m, v);
  });
  if (!sellerMap.size) sellerMap.set("__best", amount);
  const sellerAmounts = [...sellerMap.values()];
  if (!sellerAmounts.includes(amount)) sellerAmounts.push(amount);
  const sellerMedian = sellerAmounts.length >= 2 ? median(sellerAmounts) : null;
  const sellerDetail = (relS) => {
    const pctS = Math.round(relS * 100);
    const vsS = pctS > 0 ? `다른 판매처 중앙값 ${fmt(sellerMedian)}원 대비 ${pctS}% 저렴` : pctS < 0 ? `다른 판매처 중앙값 ${fmt(sellerMedian)}원보다 ${Math.abs(pctS)}% 비쌈` : `다른 판매처 중앙값 ${fmt(sellerMedian)}원과 같음`;
    return { pctS, vsS };
  };
  if (!med || sample.length < 3) {
    if (sellerMedian) {
      const relS = clamp((sellerMedian - amount) / sellerMedian, -1, 1);
      const score = round1(clamp(10 + relS * 50, 0, max));
      const { pctS, vsS } = sellerDetail(relS);
      return {
        ...base, score, measured: true, amount, median: Math.round(sellerMedian), sellerMedian: Math.round(sellerMedian), sellerCount: sellerAmounts.length,
        sampleSize: sellerAmounts.length, relativePct: pctS, usedSeller: true,
        detail: `${fmt(amount)}원 · ${vsS} (판매처 ${sellerAmounts.length}곳 · 카테고리 가격 표본 부족)`,
        text: `${score}/${max}`,
      };
    }
    return {
      ...base, amount, median: med ? Math.round(med) : null, sampleSize: sample.length,
      detail: `같은 카테고리 가격 표본 부족 (${sample.length}개 · 최소 3개) · ${fmt(amount)}원`,
    };
  }
  const rel = (med - amount) / med; // + = cheaper than median
  const sCat = clamp(10 + rel * 50, 0, max);
  const pct = Math.round(rel * 100);
  const vsCat = pct > 0 ? `카테고리 중앙값 ${fmt(med)}원보다 ${pct}% 저렴` : pct < 0 ? `카테고리 중앙값 ${fmt(med)}원보다 ${Math.abs(pct)}% 비쌈` : `카테고리 중앙값 ${fmt(med)}원과 같음`;
  let score = round1(sCat);
  let relativePct = pct;
  let detail = `${fmt(amount)}원 · ${vsCat} (표본 ${sample.length}개)`;
  let usedSeller = false;
  if (sellerMedian) {
    const relS = clamp((sellerMedian - amount) / sellerMedian, -1, 1);
    const sSell = clamp(10 + relS * 50, 0, max);
    const hi = Math.max(...sample), lo = Math.min(...sample);
    const spread = med > 0 ? (hi - lo) / med : 0; // 카테고리 안 가격 편차(보급형·플래그십 혼재 등)
    let w = spread >= 0.5 ? 0.8 : 0.45; // 편차가 큰 카테고리 → 판매처 비교 비중 ↑
    if (amount > med) w = Math.max(w, 0.75); // 카테고리 중앙값보다 비싼 플래그십도 판매처 내 할인으로 구제
    score = round1(clamp(w * sSell + (1 - w) * sCat, 0, max));
    const { pctS, vsS } = sellerDetail(relS);
    detail = `${fmt(amount)}원 · ${vsS} (판매처 ${sellerAmounts.length}곳) · ${vsCat} (카테고리 표본 ${sample.length}개)`;
    relativePct = pctS;
    usedSeller = true;
  }
  return {
    ...base, score, measured: true, amount, median: Math.round(med), sellerMedian: sellerMedian ? Math.round(sellerMedian) : null,
    sellerCount: sellerAmounts.length, usedSeller, sampleSize: sample.length,
    relativePct, detail, text: `${score}/${max}`,
  };
}

/** 4) 실구매 평가 — 15점 (평점 10 + 리뷰 수 신뢰도 5).
 *  v4.3: Google Shopping rating 이 우선, 비어 있으면 /search 유기 결과 리치 스니펫의 ratingSummary 사용.
 *  둘 다 없으면 점수를 만들지 않고 `별점 없음`(＋ 실사용 후기 N건 · 영상 M건 확인)으로 정직하게 둔다. */
export function ratingPart(price, opts = {}, ratingSummary = null) {
  const max = FACT_SCORE_WEIGHTS.rating;
  const counts = opts && opts.reviewCounts ? opts.reviewCounts : null;
  const rvN = counts && Number(counts.reviews) > 0 ? Math.round(Number(counts.reviews)) : 0;
  const vdN = counts && Number(counts.videos) > 0 ? Math.round(Number(counts.videos)) : 0;
  const rvTxt = (rvN || vdN)
    ? [rvN ? `실사용 후기 ${fmt(rvN)}건` : null, vdN ? `영상 ${fmt(vdN)}건` : null].filter(Boolean).join(" · ") + " 확인"
    : null;
  const base = {
    key: "rating", label: FACT_SCORE_PART_LABELS.rating, max, score: null, measured: false,
    rating: null, ratingCount: null, confidence: null, breakdown: null, detail: "", text: `별점 없음 / ${max}`,
    ratingSource: null, ratingSourceType: null, reviewCounts: { reviews: rvN, videos: vdN }, reviewSummary: rvTxt,
  };
  if (opts.brand) return { ...base, text: `미연결 / ${max}`, detail: "브랜드 항목 · 실구매 평점 미표시" };
  const shopRating = price && price.rating !== null && price.rating !== undefined && Number.isFinite(Number(price.rating)) && Number(price.rating) > 0
    ? Number(price.rating) : null;
  const sum = ratingSummary && ratingSummary.rating !== null && ratingSummary.rating !== undefined && Number.isFinite(Number(ratingSummary.rating)) && Number(ratingSummary.rating) > 0
    ? ratingSummary : null;
  const useSearch = shopRating === null && !!sum;
  const rating = shopRating !== null ? shopRating : (sum ? Number(sum.rating) : null);
  if (rating === null) {
    if (!price || !price.configured) {
      return { ...base, detail: rvTxt ? `실구매 평점 미확인 · ${rvTxt}` : "실구매 평점 미확인" };
    }
    return {
      ...base,
      detail: rvTxt ? `별점 없음 · ${rvTxt}` : "별점 없음 · 평점 정보 없음",
      text: `별점 없음 / ${max}`,
    };
  }
  const rawCount = useSearch ? Number(sum.ratingCount) : Number(price.ratingCount);
  const rc = Number.isFinite(rawCount) && rawCount > 0 ? rawCount : 0;
  const ratingScore = 10 * clamp((rating - 3) / 2, 0, 1);
  const conf = clamp(Math.log10(1 + rc) / Math.log10(1 + 1000), 0, 1);
  const confScore = 5 * conf;
  const score = round1(clamp(ratingScore + confScore, 0, max));
  let detail;
  let ratingSource;
  if (useSearch) {
    const domain = String(sum.domain || "").trim();
    const label = String(sum.label || domain || "검색 결과").trim();
    const methodTxt = sum.method === "snippet" ? "검색 스니펫" : "검색 리치 스니펫";
    detail = `평점 ${rating.toFixed(1)} · 리뷰 ${fmt(rc)}건 · ${label}${domain ? `(${domain})` : ""} ${methodTxt} 기준 (리뷰 신뢰 가중치 ${Math.round(conf * 100)}%)`;
    ratingSource = {
      type: "search", domain: domain || null, label, link: sum.link || null, title: sum.title || null,
      method: sum.method || "rich-snippet", sourceCount: Number(sum.sourceCount) || 1, sources: Array.isArray(sum.sources) ? sum.sources : [],
    };
  } else {
    detail = `평점 ${rating.toFixed(1)} · 리뷰 ${fmt(rc)}건 (리뷰 신뢰 가중치 ${Math.round(conf * 100)}%)`;
    ratingSource = { type: "shopping", domain: null, label: price.mall || "Google Shopping", link: price.link || null, title: price.title || null, method: "google-shopping", sourceCount: 1, sources: [] };
  }
  return {
    ...base, score, measured: true, rating, ratingCount: rc, confidence: round1(conf),
    breakdown: { rating: round1(ratingScore), confidence: round1(confScore) },
    detail, ratingSource, ratingSourceType: useSearch ? "search" : "shopping",
    text: `${score}/${max}`,
  };
}

/** Compose the four parts → 100-point score, converting from measurable parts only when some are missing. */
export function computeFactScore({ item = null, price = null, categoryAmounts = [], unlisted = false, brand = false, ratingSummary = null, reviewCounts = null } = {}) {
  const isBrand = brand || !!(item && isBrandEntry(item));
  const parts = {
    ai: aiConsensusPart(item && item.consensus ? item.consensus : null, { unlisted }),
    stability: stabilityPart(item),
    price: pricePart(isBrand ? null : price, isBrand ? [] : categoryAmounts, { brand: isBrand }),
    rating: ratingPart(isBrand ? null : price, { brand: isBrand, reviewCounts }, isBrand ? null : ratingSummary),
  };
  const ordered = FACT_SCORE_PART_ORDER.map((k) => parts[k]);
  const measured = ordered.filter((p) => p.measured);
  const missing = ordered.filter((p) => !p.measured).map((p) => p.key);
  const measuredMax = measured.reduce((s, p) => s + p.max, 0);
  const raw = round1(measured.reduce((s, p) => s + (Number(p.score) || 0), 0));
  const provisional = measuredMax < FACT_SCORE_TOTAL;
  const score = measuredMax > 0 ? round1(clamp((raw / measuredMax) * FACT_SCORE_TOTAL, 0, FACT_SCORE_TOTAL)) : null;
  const partsTxt = measured.map((p) => `${p.label} ${p.score}/${p.max}`).join(" + ");
  // v4.3: rating 미측정은 `별점 없음`으로 표기(키 미연결일 때만 기존 `평점 미연결` 유지).
  const ratingKeyMissing = !!(parts.rating && /실구매 평점 미확인/.test(String(parts.rating.detail || "")));
  const missConnectLabels = missing.filter((k) => !(k === "rating" && !ratingKeyMissing))
    .map((k) => ({ price: "가격", rating: "평점", stability: "순위 안정성", ai: "AI 합의" }[k] || k));
  const missWords = [];
  if (missConnectLabels.length) missWords.push(`${missConnectLabels.join("·")} 미연결`);
  if (missing.includes("rating") && !ratingKeyMissing) missWords.push("별점 없음");
  const missTxt = missing.length ? missWords.join(" · ") : "4개 항목 모두 측정";
  const basis = measuredMax === 0
    ? "측정 가능한 항목이 없어 점수를 산출하지 않았어요."
    : `${partsTxt} · ${missTxt}${provisional ? ` → 측정 가능 ${measuredMax}점 만점을 100점으로 환산(잠정)` : ""}`;
  const basisShort = measuredMax === 0
    ? "측정 불가"
    : `${partsTxt}${missing.length ? ` · ${missTxt}` : ""}`;
  // 순위에 없음: AI가 한 번도 언급하지 않은 것은 “나쁜 제품”이 아니라 아직 미언급·미수집일 수 있으므로
  // ‘매우 낮음’ 대신 공정한 라벨을 쓴다. (AI 0/50 점수 자체는 그대로 유지)
  const band = unlisted
    ? { label: "AI 미언급 (신제품·미수집 가능)", tone: "none" }
    : factScoreBand(score);
  return {
    version: FACT_SCORE_VERSION, total: FACT_SCORE_TOTAL, weights: { ...FACT_SCORE_WEIGHTS },
    score, raw, measuredMax, provisional,
    missing, parts, band, basis, basisShort,
    aiMentioned: parts.ai.mentioned, aiOf: parts.ai.of,
    unlisted: !!unlisted, brand: isBrand,
  };
}

/** Same-category price amounts gathered from a page's price map. */
export function priceAmountsForCategory(items, prices) {
  const out = [];
  for (const it of items || []) {
    if (!it || it.kind !== "product") continue;
    const p = prices && prices[it.name];
    if (p && p.configured && p.matched && Number(p.amount) > 0) out.push(Number(p.amount));
  }
  return out;
}

/**
 * Fact score for a snapshot item given the page's price map and peer items (for the category median).
 * Peers are filtered to the same category (products only) automatically.
 * v4.3: reviewOpts = { ratingSummary, reviewCounts } lets 실구매 평가 use the /search rich snippet rating
 * when Google Shopping has no rating for this item.
 */
export function factScoreForItem(item, prices = {}, peers = [], reviewOpts = null) {
  if (!item || item.kind !== "product") return null;
  const isBrand = isBrandEntry(item);
  if (isBrand) {
    // 브랜드 항목: 단일 최저가·평점을 조회하지 않으므로 항상 미연결 (AI 합의 + 순위 안정성만으로 잠정 환산).
    return computeFactScore({ item, price: null, categoryAmounts: [], brand: true });
  }
  const sameCat = [item, ...(peers || [])].filter((x) => x && x.kind === "product" && !isBrandEntry(x) && x.category && item.category && x.category.key === item.category.key);
  const seen = new Set();
  const uniq = sameCat.filter((x) => (seen.has(x.name) ? false : (seen.add(x.name), true)));
  const amounts = priceAmountsForCategory(uniq, prices);
  const ratingSummary = reviewOpts && reviewOpts.ratingSummary ? reviewOpts.ratingSummary : null;
  const reviewCounts = reviewOpts && reviewOpts.reviewCounts ? reviewOpts.reviewCounts : null;
  return computeFactScore({ item, price: prices ? prices[item.name] || null : null, categoryAmounts: amounts, ratingSummary, reviewCounts });
}

/** Fact score for a product that is NOT in the GenRank list (AI consensus = 0/50, stability unmeasured). */
export function factScoreForUnlisted(price = null, categoryAmounts = [], reviewOpts = null) {
  const ratingSummary = reviewOpts && reviewOpts.ratingSummary ? reviewOpts.ratingSummary : null;
  const reviewCounts = reviewOpts && reviewOpts.reviewCounts ? reviewOpts.reviewCounts : null;
  return computeFactScore({ item: null, price, categoryAmounts, unlisted: true, ratingSummary, reviewCounts });
}
