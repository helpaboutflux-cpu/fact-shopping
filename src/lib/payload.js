// Normalise snapshot items and live GenRank API responses into one badge payload shape.
import { SITE } from "./config.js";
import { norm, cleanQuery, suggestItems, grEntityUrl, grQuestionUrl, grCategoryUrl, isBrandEntry } from "./data.js";

export const CHECKLISTS = {
  shop: ["최종 결제 금액(배송비·쿠폰) 확인", "배송 기간과 반품 조건 확인", "멤버십·구독 혜택은 실제 사용량으로 계산", "판매자·정품 여부 확인", "리뷰는 최근 3개월 위주로 확인"],
  device: ["정확한 모델명·세대 확인", "호환 액세서리와 부품 비용 확인", "가격 변동 이력 확인", "장기 사용 후기·내구성 확인", "보증·AS 기간 확인"],
  beauty: ["피부 타입·성분(향료·알코올) 확인", "용량당 가격 비교", "정품 판매처·유통기한 확인", "사용 후기에서 트러블 사례 확인", "반품·교환 조건 확인"],
  food: ["용량당 가격·원산지 확인", "배송·보관 조건 확인", "당류·카페인 함량 확인", "최근 가격 변동 확인", "매장 재고·영업시간 확인"],
  place: ["영업시간·휴무일 확인", "대중교통·주차 확인", "날씨와 혼잡도 확인", "예약 필요 여부 확인", "가격대·메뉴 확인"],
};

function checklistFor(kind, categoryKey) {
  if (kind === "place") return CHECKLISTS.place;
  if (kind === "platform") return CHECKLISTS.shop;
  if (/^products-(beauty|fashion|health|baby|pets)/.test(categoryKey || "")) return CHECKLISTS.beauty;
  if (/^products-food/.test(categoryKey || "")) return CHECKLISTS.food;
  return CHECKLISTS.device;
}

function guessKind(primary, categories) {
  const keys = (categories || []).map((c) => c.key);
  if (/^(places|activities)/.test(primary.key || "")) return "place";
  if (keys.some((k) => k === "software-ecommerce-shopping" || k === "software-ecommerce" || k === "software-ecommerce-platforms")) return "platform";
  return "product";
}

// 3-second conclusion shown at the top of a verification result (and in the API payload).
export function conclusionFor(p) {
  const cs = (p && p.consensus) || {};
  const cat = (p && p.category) || {};
  const of = cs.of || 6;
  const mentioned = cs.mentioned;
  const meanRank = cs.meanRank;
  if (mentioned === null || mentioned === undefined || !cs.of) {
    return {
      tone: "none", label: "AI 합의 데이터 없음", sub: "직접 확인 필요",
      reason: "이번 조회에서 AI 6곳 답변 데이터를 불러오지 못했어요. 인용 출처와 판매처 정보를 직접 확인하세요.",
      hint: "가격 비교와 판매처 정보를 직접 확인하세요.",
    };
  }
  const meanTxt = meanRank !== null && meanRank !== undefined ? `평균 ${meanRank}위` : "평균 순위 없음";
  const catTxt = cat.rank ? `${cat.name || "카테고리"} ${cat.rank}위/${cat.total}` : "";
  if (mentioned >= 4 && meanRank !== null && meanRank !== undefined && meanRank <= 3.5) {
    return {
      tone: "good", label: "추천 신뢰 높음", sub: "믿고 볼 후보",
      reason: `AI ${of}곳 중 ${mentioned}곳이 답에 넣었어요 · ${meanTxt}${catTxt ? ` · ${catTxt}` : ""}`,
      hint: "최저가와 실구매 후기를 확인한 뒤 바로 구매해도 좋아요.",
    };
  }
  if (mentioned <= 1) {
    return {
      tone: "caution", label: "AI 언급 적음", sub: "광고·후기 주의",
      reason: `AI ${of}곳 중 ${mentioned}곳만 언급했어요${meanRank !== null && meanRank !== undefined ? ` · ${meanTxt}` : ""}${catTxt ? ` · ${catTxt}` : ""}`,
      hint: "광고·후기만 보지 말고 판매처와 대체 1위를 직접 비교하세요.",
    };
  }
  if (mentioned >= 3) {
    return {
      tone: "compare", label: "대체 1위와 비교 추천", sub: "상위 후보와 나란히 비교",
      reason: `AI ${of}곳 중 ${mentioned}곳이 언급했어요 · ${meanTxt}${catTxt ? ` · ${catTxt}` : ""}`,
      hint: "같은 카테고리 대체 1위와 가격·스펙을 나란히 비교해 보세요.",
    };
  }
  return {
    tone: "neutral", label: "언급 보통 — 직접 비교 추천", sub: `AI ${mentioned}곳 언급`,
    reason: `AI ${of}곳 중 ${mentioned}곳이 답에 넣었어요 · ${meanTxt}${catTxt ? ` · ${catTxt}` : ""}`,
    hint: "취향과 가격을 직접 비교한 뒤 결정하세요.",
  };
}

export function snapshotPayload(snap, item, extra = {}) {
  const meta = snap.meta || {};
  const citation = (item.citations && item.citations[0]) || null;
  const out = {
    ok: true, matched: true,
    query: extra.query || item.query || item.name,
    slug: item.slug,
    page: `/check/${item.slug}`,
    kind: item.kind,
    isBrand: isBrandEntry(item),
    group: item.group,
    name: item.name,
    entityName: item.entityName || item.name,
    type: item.type || "",
    website: item.website || "",
    blurb: item.blurb || "",
    entitySlug: item.entitySlug,
    entityId: item.entityId,
    category: item.category,
    categoryLabel: item.categoryLabel || (item.category && item.category.name) || "",
    categories: item.categories || [],
    prevRank: item.prevRank ?? null,
    delta: item.delta ?? null,
    trend: item.trend || [],
    weekStart: item.weekStart || meta.week_start,
    weekLabel: meta.week_label,
    editionLabel: meta.edition_label,
    methodologyVersion: item.methodologyVersion || meta.methodology_version,
    question: item.question || null,
    consensus: item.consensus || null,
    citation,
    citations: item.citations || [],
    sources: item.sources || [],
    alternatives: item.alternatives || [],
    alternativeKind: "category",
    coMentions: item.coMentions || [],
    scoreSummary: item.scoreSummary || null,
    checklist: item.checklist || checklistFor(item.kind, item.category && item.category.key),
    links: item.links,
    source: "GenRank.com",
    sourceLine: "출처: GenRank.com",
    stale: false, simulated: false, cached: false, fallbackReason: null, message: null,
    generatedAt: new Date().toISOString(),
    ...extra,
  };
  out.conclusion = conclusionFor(out);
  return out;
}

export function emptyPayload(snap, rawQuery, extra = {}) {
  const q = cleanQuery(rawQuery);
  const suggestions = suggestItems(snap, q, 4).map((it) => ({ slug: it.slug, name: it.name, page: `/check/${it.slug}`, category: it.category }));
  return {
    ok: true, matched: false,
    query: q,
    name: null,
    suggestions,
    source: "GenRank.com", sourceLine: "출처: GenRank.com",
    message: extra.message || `“${q}”에 해당하는 항목을 GenRank.com 색인에서 찾지 못했어요. 상품명·브랜드명·장소명을 조금 더 짧게 입력해 보세요.`,
    weekStart: snap.meta.week_start, weekLabel: snap.meta.week_label, editionLabel: snap.meta.edition_label,
    methodologyVersion: snap.meta.methodology_version,
    stale: false, simulated: false, cached: false, fallbackReason: null,
    generatedAt: new Date().toISOString(),
    ...extra,
  };
}

// ---- live payload (overview + question results fetched by the Worker) ----
export function livePayload({ query, overview, qres, extra = {} }) {
  const entity = overview.entity || {};
  const cats = (overview.categories || []).filter((c) => c && c.rank).sort((a, b) => (a.rank - b.rank) || ((b.level || 0) - (a.level || 0)));
  if (!cats.length) return null;
  const primary = cats.find((c) => (c.level || 0) >= 2) || cats[0];
  const kind = guessKind(primary, cats);

  const qs = (overview.questions || []).filter((q) => q && q.slug && (q.status || "active") === "active")
    .sort((a, b) => (b.inclusion_rate_4w || 0) - (a.inclusion_rate_4w || 0) || (a.mean_rank || 99) - (b.mean_rank || 99));
  const q = (qres && qres.question) || qs[0] || null;

  let consensus = null;
  let citations = [];
  if (qres && Array.isArray(qres.models) && qres.models.length) {
    const responses = qres.responses || [];
    const byModel = new Map();
    for (const r of responses) if (!byModel.has(r.model_id)) byModel.set(r.model_id, r);
    const nName = norm(entity.name);
    const modelRows = qres.models.map((m) => {
      const r = byModel.get(m.model_id);
      let rank = null;
      if (r && r.status === "ok") {
        for (const e of (r.entities || [])) {
          if (e.id === entity.id || e.slug === entity.slug || norm(e.name) === nName) { rank = e.rank; break; }
        }
      }
      return {
        id: m.model_id, name: m.name || m.model_id, provider: m.provider || "", weight: m.weight,
        rank, mentioned: rank !== null && rank !== undefined, status: (r && r.status) || "missing",
      };
    });
    const ranks = modelRows.filter((x) => x.rank !== null && x.rank !== undefined).map((x) => x.rank);
    consensus = {
      of: modelRows.length, mentioned: ranks.length,
      rank1: ranks.filter((x) => x === 1).length,
      bestRank: ranks.length ? Math.min(...ranks) : null,
      meanRank: ranks.length ? Math.round((ranks.reduce((a, b) => a + b, 0) / ranks.length) * 100) / 100 : null,
      models: modelRows,
    };
    // citation selection (entity-matching first, then other named answers)
    const aliasTokens = new Set();
    for (const t of [entity.name, ...(entity.aliases || [])]) {
      const n = norm(t); if (n.length >= 3) aliasTokens.add(n);
    }
    const parts = String(entity.name || "").split(/\s+/).filter(Boolean);
    for (let k = 1; k < parts.length; k++) { const n = norm(parts.slice(0, k).join("")); if (n.length >= 3) aliasTokens.add(n); }
    const matchesEntity = (c) => {
      const hay = norm((c.title || "") + " " + (c.url || ""));
      for (const t of aliasTokens) if (hay.includes(t)) return true;
      return false;
    };
    const named = modelRows.map((x, i) => ({ x, i })).filter(({ x }) => x.mentioned).sort((a, b) => (a.x.rank - b.x.rank) || (a.i - b.i));
    const seen = new Set();
    const usedAnswer = new Set();
    const pushCit = (c, x) => {
      const url = c.url || ""; const dom = String(c.domain || "").toLowerCase();
      if (!url || dom.includes("genrank.com") || url.includes("genrank.com") || seen.has(url)) return false;
      seen.add(url);
      citations.push({ url, domain: dom, title: String(c.title || dom).slice(0, 90), model: x.name, modelRank: x.rank });
      return true;
    };
    for (const { x } of named) {
      const r = byModel.get(x.id); if (!r) continue;
      for (const c of (r.citations || [])) {
        if (matchesEntity(c)) { if (pushCit(c, x)) usedAnswer.add(x.id); break; }
      }
    }
    if (citations.length < 4) {
      const order = [...named.filter(({ x }) => !usedAnswer.has(x.id)), ...named.filter(({ x }) => usedAnswer.has(x.id))];
      for (const { x } of order) {
        const r = byModel.get(x.id); if (!r) continue;
        for (const c of (r.citations || [])) { if (pushCit(c, x)) break; }
        if (citations.length >= 5) break;
      }
    }
  } else if (q && Array.isArray(q.models)) {
    // fallback when the question-results call failed: only the official 6 models are counted
    const official = new Set((qres && qres.models ? qres.models : []).map((m) => m.model_id));
    const rows = q.models.filter((m) => !official.size || official.has(m.model_id)).map((m) => ({
      id: m.model_id, name: m.model_id, provider: "", rank: m.mentions ? (m.mean_rank || null) : null,
      mentioned: !!m.mentions, status: "ok",
    }));
    if (rows.length) {
      const ranks = rows.filter((x) => x.mentioned && x.rank).map((x) => x.rank);
      consensus = {
        of: rows.length, mentioned: ranks.length, rank1: null,
        bestRank: ranks.length ? Math.min(...ranks) : null,
        meanRank: ranks.length ? Math.round((ranks.reduce((a, b) => a + b, 0) / ranks.length) * 100) / 100 : null,
        models: rows,
      };
    }
  }

  const rows = (extra.rankingRows || []);
  const alternatives = rows.filter((r) => r.id !== entity.id && r.slug !== entity.slug).slice(0, 4)
    .map((r) => ({ name: r.name, slug: r.slug, rank: r.rank, score: Math.round((r.score || 0) * 10) / 10, prevRank: r.previous_rank ?? null }));
  const coMentions = (overview.co_mentions || []).slice(0, 5).map((c) => ({ name: c.name, slug: c.slug, answers: c.answers, questions: c.questions, surfaces: c.surfaces }));
  if (!alternatives.length) {
    for (const c of coMentions.slice(0, 4)) alternatives.push({ name: c.name, slug: c.slug, rank: null, score: null, prevRank: null, answers: c.answers });
  }

  const trend = [];
  for (const t of (overview.trend || [])) {
    if ((t.category || {}).key === primary.key) { for (const p of (t.points || []).slice(-4)) trend.push({ week: p.week_start, rank: p.rank, total: p.total }); break; }
  }
  let prevRank = null;
  if (trend.length >= 2 && trend[trend.length - 1].week !== trend[trend.length - 2].week) prevRank = trend[trend.length - 2].rank;
  const selfRow = rows.find((r) => r.id === entity.id || r.slug === entity.slug);
  if (selfRow && selfRow.previous_rank !== null && selfRow.previous_rank !== undefined) prevRank = selfRow.previous_rank;
  const delta = prevRank !== null && prevRank !== undefined ? prevRank - primary.rank : null;

  const meta = extra.meta || {};
  const pageQuery = extra.query || entity.name;
  const payload = {
    ok: true, matched: true,
    query: extra.query || entity.name,
    slug: null,
    page: `/check?q=${encodeURIComponent(pageQuery)}`,
    kind,
    group: null,
    name: entity.name,
    entityName: entity.name,
    type: entity.type || "",
    website: entity.website || "",
    blurb: "",
    entitySlug: entity.slug,
    entityId: entity.id,
    category: { key: primary.key, name: primary.name_ko, level: primary.level, rank: primary.rank, total: primary.total, score: Math.round((primary.score || 0) * 10) / 10, mentions4w: primary.mentions_4w, questions: primary.questions },
    categories: cats.slice(0, 4).map((c) => ({ key: c.key, name: c.name_ko, rank: c.rank, total: c.total, level: c.level })),
    prevRank,
    delta,
    trend,
    weekStart: (qres && qres.week_start) || meta.week_start,
    weekLabel: meta.week_label,
    editionLabel: meta.edition_label,
    methodologyVersion: (qres && qres.methodology_version) || meta.methodology_version,
    question: q ? { slug: q.slug, text: q.text, inclusionRate4w: q.inclusion_rate_4w, meanRank: q.mean_rank } : null,
    consensus,
    citation: citations[0] || null,
    citations,
    sources: (overview.sources || []).filter((s) => !String(s.domain || "").includes("genrank.com")).slice(0, 6)
      .map((s) => ({ domain: s.domain, answers: s.answers, questions: s.questions })),
    alternatives,
    alternativeKind: rows.length ? "category" : "comention",
    coMentions,
    scoreSummary: {
      inclusionRate4w: (entity.score_summary || {}).inclusion_rate_4w,
      mentions4w: (entity.score_summary || {}).mentions_4w,
      trials4w: (entity.score_summary || {}).trials_4w,
      questions: (entity.score_summary || {}).questions,
    },
    checklist: checklistFor(kind, primary.key),
    links: {
      page: `/check?q=${encodeURIComponent(pageQuery)}`,
      genrankEntity: grEntityUrl(entity.slug),
      genrankQuestion: q ? grQuestionUrl(q.slug) : null,
      genrankCategory: grCategoryUrl(primary.key),
    },
    source: "GenRank.com", sourceLine: "출처: GenRank.com",
    stale: false, simulated: false, cached: false, fallbackReason: null, message: null,
    generatedAt: new Date().toISOString(),
    ...extra.flags,
  };
  payload.conclusion = conclusionFor(payload);
  return payload;
}

export { SITE };
