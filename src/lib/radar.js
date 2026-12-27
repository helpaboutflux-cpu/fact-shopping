// AI 거품·편향 탐지기 (radar) — GenRank.com API v2 실측 스냅샷만으로 계산하는 순수 모듈.
//
// 원칙: 여기서 나오는 모든 수치는 src/snapshot.json (제품 983개 · 인용 1,449건 · AI 엔진 6곳)의
// 실제 필드에서만 계산합니다. 없는 값·추정치·가짜 수치는 만들지 않으며, 각 카드는 근거 수치와
// GenRank.com 원문 링크를 함께 돌려줍니다(렌더러가 출처: GenRank.com · 2026-52 주 를 붙입니다).
//
// 데이터:
//   • item.consensus = { of, mentioned, rank1, bestRank, meanRank, models:[{id,name,provider,rank,mentioned}] }
//   • item.citations = [{ url, domain, title, model, modelRank }]  (제품별 0~5건)
//   • item.trend     = [{ week, rank, total }]                     (최근 4주 GenRank 카테고리 순위)
//   • item.category  = { key, name, rank, total, score, mentions4w }
import { isBrandEntry, categoriesOf } from "./data.js";

const UGC_RE = /(?:^|\.)(?:blog\.naver\.com|cafe\.naver\.com|tistory\.com|velog\.io|note\.com|reddit\.com|namu\.wiki|a-ha\.io|tilnote\.io|dcinside\.com|theqoo\.net|instagram\.com|threads\.net|brunch\.co\.kr|medium\.com|slrclub\.win|blogspot\.com|wordpress\.com|clien\.net|ppomppu\.co\.kr|ruliweb\.com|todayhumor\.co\.kr|dogdrip\.net|fmkorea\.com|instiz.net)$/i;
const SHOP_RE = /(?:^|\.)(?:product\.shopping\.naver\.com|shopping\.naver\.com|shopping\.google\.com|brand\.naver\.com|smartstore\.naver\.com|coupang\.com|prod\.danawa\.com|danawa\.com|oliveyoung\.co\.kr|musinsa\.com|ohou\.se|glowpick\.com|hwahae\.co\.kr|chicpap\.com|picku\.io|nosearch\.com|gmarket\.co\.kr|auction\.co\.kr|11st\.co\.kr|ssg\.com|emart\.ssg\.com|kurly\.com|costco\.co\.kr|ably\.kr|zigzag\.me|29cm\.co\.kr|wconcept\.co\.kr|ssfshop\.com|lfmall\.co\.kr|hmall\.com|uniqlo\.com|lotteon\.com|wemakeprice\.com|tmon\.co\.kr|interpark\.com|aliexpress\.com|amazon\.com|iherb\.com|kyobobook\.co\.kr|yes24\.com|aladin\.co\.kr|homeplus\.co\.kr|kolonmall\.com)$/i;
const VIDEO_RE = /(?:^|\.)(?:youtube\.com|youtu\.be|tiktok\.com|twitch\.tv)$/i;

export const CITATION_BUCKETS = {
  ugc: { key: "ugc", label: "블로그·커뮤니티", short: "블로그·커뮤니티" },
  shop: { key: "shop", label: "쇼핑·리뷰 플랫폼", short: "쇼핑 플랫폼" },
  video: { key: "video", label: "영상(YouTube 등)", short: "영상" },
  other: { key: "other", label: "그 외(공식몰·언론·전문 매체)", short: "그 외" },
};

/** 인용 도메인 분류 — 도메인 문자열 규칙만 사용(추측 없음). */
export function classifyCitationDomain(domain) {
  const d = String(domain || "").toLowerCase().replace(/^www\./, "");
  if (!d) return CITATION_BUCKETS.other;
  if (UGC_RE.test(d)) return CITATION_BUCKETS.ugc;
  if (SHOP_RE.test(d)) return CITATION_BUCKETS.shop;
  if (VIDEO_RE.test(d)) return CITATION_BUCKETS.video;
  return CITATION_BUCKETS.other;
}

/** AI 엔진이 국내(Naver)인지 — provider 기준. */
export function isNaverEngine(m) {
  return /naver/i.test(String((m && m.provider) || "")) || /naver/i.test(String((m && m.id) || ""));
}

function round1(n) { return Math.round(Number(n) * 10) / 10; }
function pctOf(part, total) { return total > 0 ? Math.round((part / total) * 1000) / 10 : 0; }

function engineMentionNames(item) {
  const cs = item.consensus || {};
  return (cs.models || []).filter((m) => m && m.mentioned).map((m) => m.name);
}

function trendRanks(item) {
  return (item.trend || []).filter((t) => t && Number(t.rank) > 0).map((t) => ({ week: String(t.week || ""), rank: Number(t.rank), total: Number(t.total) || null }));
}

function citeOf(item) {
  const c = (item.citations || [])[0];
  if (!c || !c.url) return null;
  return { url: c.url, title: String(c.title || c.domain || "").slice(0, 110), domain: String(c.domain || ""), model: c.model || "", modelRank: c.modelRank ?? null };
}

function linksOf(item) {
  const l = item.links || {};
  return { genrankEntity: l.genrankEntity || null, genrankQuestion: l.genrankQuestion || null, genrankCategory: l.genrankCategory || null };
}

function baseItem(item, weekLabel) {
  const cs = item.consensus || {};
  const cat = item.category || {};
  return {
    slug: item.slug, name: item.name,
    mentioned: cs.mentioned ?? 0, of: cs.of || 6, meanRank: cs.meanRank ?? null, rank1: cs.rank1 ?? null,
    categoryKey: cat.key || null, categoryName: cat.name || "", catRank: cat.rank ?? null, catTotal: cat.total ?? null,
    engines: engineMentionNames(item),
    trend: trendRanks(item),
    links: linksOf(item),
    cite: citeOf(item),
    weekLabel,
  };
}

let _radarMemo = new WeakMap();

/**
 * buildRadar(snap) → AI 거품·편향 탐지기 분석 결과 (snapshot 당 1회 계산 후 캐시).
 * cards: [citation, engine, contrast, volatility] — 각 카드에 헤드라인 수치 · 근거 · 항목 목록.
 */
export function buildRadar(snap) {
  if (!snap || !snap.items) return null;
  const hit = _radarMemo.get(snap);
  if (hit) return hit;
  const weekLabel = (snap.meta && snap.meta.week_label) || "";
  const products = Object.values(snap.items).filter((it) => it && it.kind === "product");
  const real = products.filter((it) => !isBrandEntry(it));

  // ---------- 0) 전체 분포 ----------
  const mentionDist = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0 };
  for (const it of real) {
    const m = Math.max(0, Math.min(6, (it.consensus && it.consensus.mentioned) ?? 0));
    mentionDist[m]++;
  }
  const totalReal = real.length;

  // ---------- 1) 인용 출처 편중 ----------
  const bucketCounts = { ugc: 0, shop: 0, video: 0, other: 0 };
  let citeTotal = 0;
  let withCitations = 0;
  for (const it of real) {
    const cs = it.citations || [];
    if (cs.length) withCitations++;
    for (const c of cs) {
      citeTotal++;
      bucketCounts[classifyCitationDomain(c.domain).key]++;
    }
  }
  const citeComposition = Object.keys(bucketCounts).map((k) => ({
    key: k, label: CITATION_BUCKETS[k].label, short: CITATION_BUCKETS[k].short,
    count: bucketCounts[k], pct: pctOf(bucketCounts[k], citeTotal),
  }));

  const ugcCandidates = real
    .filter((it) => (it.citations || []).length >= 2)
    .map((it) => {
      const cs = it.citations || [];
      const ugc = cs.filter((c) => classifyCitationDomain(c.domain).key === "ugc").length;
      const shop = cs.filter((c) => classifyCitationDomain(c.domain).key === "shop").length;
      return { it, total: cs.length, ugc, shop, share: ugc / cs.length };
    })
    .filter((x) => x.ugc >= 1)
    .sort((a, b) => (b.share - a.share) || (b.ugc - a.ugc) || ((b.it.consensus?.mentioned ?? 0) - (a.it.consensus?.mentioned ?? 0)) || String(a.it.slug).localeCompare(String(b.it.slug)));
  const ugcTop = ugcCandidates.slice(0, 8).map((x) => {
    const b = baseItem(x.it, weekLabel);
    const cs = x.it.citations || [];
    const doms = [];
    const seen = new Set();
    for (const c of cs) {
      const d = String(c.domain || "");
      if (!d || seen.has(d)) continue;
      seen.add(d);
      doms.push({ domain: d, bucket: classifyCitationDomain(d).key });
    }
    const ugcCite = cs.find((c) => classifyCitationDomain(c.domain).key === "ugc") || cs[0];
    return {
      ...b,
      citeCount: x.total, ugcCount: x.ugc, shopCount: x.shop, ugcPct: Math.round(x.share * 100),
      domains: doms.slice(0, 5),
      ugcCite: ugcCite ? { url: ugcCite.url, title: String(ugcCite.title || ugcCite.domain || "").slice(0, 100), domain: ugcCite.domain, model: ugcCite.model || "" } : null,
      evidence: [
        `인용 ${x.total}건 중 ${x.ugc}건(${Math.round(x.share * 100)}%)이 블로그·커뮤니티 글`,
        `AI 6곳 가운데 ${b.mentioned}곳 언급${b.meanRank !== null ? ` · 평균 ${b.meanRank}위` : ""}`,
        b.categoryName ? `${b.categoryName} GenRank ${b.catRank}위/${b.catTotal}` : "",
      ].filter(Boolean),
    };
  });

  const citationCard = {
    id: "citation", kicker: "인용 출처 편중", page: "radar-citation",
    title: `AI 6곳이 제품 추천에 인용한 ${citeTotal}건 중 ${bucketCounts.ugc}건(${pctOf(bucketCounts.ugc, citeTotal)}%)이 블로그·커뮤니티 글이에요.`,
    fact: `쇼핑·리뷰 플랫폼 ${bucketCounts.shop}건(${pctOf(bucketCounts.shop, citeTotal)}%) · 영상 ${bucketCounts.video}건(${pctOf(bucketCounts.video, citeTotal)}%) · 그 외 ${bucketCounts.other}건(${pctOf(bucketCounts.other, citeTotal)}%) · 인용이 붙은 개별 제품 ${withCitations}개 / ${totalReal}개`,
    why: "개인 블로그·커뮤니티 글에는 협찬·광고성 후기가 섞일 수 있어요. AI가 추천 상위에 올렸더라도 어떤 글이 근거였는지 원문을 먼저 확인하세요.",
    metric: { label: "블로그·커뮤니티 인용 비중", value: `${pctOf(bucketCounts.ugc, citeTotal)}%`, sub: `${bucketCounts.ugc} / ${citeTotal}건` },
    composition: citeComposition,
    items: ugcTop,
    weekLabel,
  };

  // ---------- 2) AI 엔진 간 의견 불일치 ----------
  const engines = new Map();
  for (const it of real) {
    for (const m of (it.consensus && it.consensus.models) || []) {
      if (!m || !m.name) continue;
      if (!engines.has(m.name)) engines.set(m.name, { name: m.name, provider: m.provider || "", naver: isNaverEngine(m), mentioned: 0, rank1: 0, sole: 0, total: 0 });
      const e = engines.get(m.name);
      e.total++;
      if (m.mentioned) e.mentioned++;
      if (m.mentioned && m.rank === 1) e.rank1++;
    }
  }
  for (const it of real) {
    const cs = it.consensus || {};
    if (cs.mentioned === 1) {
      for (const m of cs.models || []) if (m && m.mentioned && engines.has(m.name)) engines.get(m.name).sole++;
    }
  }
  const engineStats = [...engines.values()].sort((a, b) => b.mentioned - a.mentioned || a.name.localeCompare(b.name));
  let naverOnly = 0, globalOnly = 0, both = 0, neither = 0;
  const naverOnlyItems = [];
  const globalOnlyItems = [];
  for (const it of real) {
    const ms = (it.consensus && it.consensus.models) || [];
    const nv = ms.filter((m) => m && m.mentioned && isNaverEngine(m)).length;
    const gl = ms.filter((m) => m && m.mentioned && !isNaverEngine(m)).length;
    if (nv > 0 && gl === 0) { naverOnly++; naverOnlyItems.push(it); }
    else if (nv === 0 && gl > 0) { globalOnly++; globalOnlyItems.push(it); }
    else if (nv > 0 && gl > 0) both++;
    else neither++;
  }
  const byConsensusThenRank = (a, b) => ((b.consensus?.mentioned ?? 0) - (a.consensus?.mentioned ?? 0)) || ((a.category?.rank ?? 999) - (b.category?.rank ?? 999)) || String(a.slug).localeCompare(String(b.slug));
  naverOnlyItems.sort(byConsensusThenRank);
  globalOnlyItems.sort(byConsensusThenRank);
  const engineItem = (it, kind) => {
    const b = baseItem(it, weekLabel);
    const ms = (it.consensus && it.consensus.models) || [];
    const nvM = ms.filter((m) => m && m.mentioned && isNaverEngine(m)).map((m) => m.name);
    const glM = ms.filter((m) => m && m.mentioned && !isNaverEngine(m)).map((m) => m.name);
    return {
      ...b, kind,
      naverEngines: nvM, globalEngines: glM, naverCount: nvM.length, globalCount: glM.length,
      evidence: [
        `네이버 AI ${nvM.length}곳 언급${nvM.length ? ` (${nvM.join(" · ")})` : ""} · 글로벌 AI 4곳 ${glM.length}곳 언급${glM.length ? ` (${glM.join(" · ")})` : ""}`,
        `AI 6곳 가운데 ${b.mentioned}곳 언급${b.meanRank !== null ? ` · 평균 ${b.meanRank}위` : ""}`,
        b.categoryName ? `${b.categoryName} GenRank ${b.catRank}위/${b.catTotal}` : "",
      ].filter(Boolean),
    };
  };
  const engineItems = [
    ...naverOnlyItems.slice(0, 5).map((it) => engineItem(it, "naver-only")),
    ...globalOnlyItems.slice(0, 3).map((it) => engineItem(it, "global-only")),
  ];
  const engineCard = {
    id: "engine", kicker: "AI 엔진 불일치", page: "radar-engine",
    title: `국내 AI만 추천한 제품 ${naverOnly}개 · 글로벌 AI만 추천한 제품 ${globalOnly}개 — 같은 목록인데 엔진이 갈립니다.`,
    fact: `글로벌 4곳(Claude · Gemini · GPT · Google AI Overviews)과 네이버 2곳(Naver AI Tab · Naver AI Briefing)이 모두 언급한 제품은 ${both}개뿐, 어느 쪽도 언급하지 않은 제품은 ${neither}개(${pctOf(neither, totalReal)}%)입니다.`,
    why: "한국어 쇼핑 검색에서는 네이버 AI의 답이 눈에 잘 띄어요. 내가 본 추천이 국내 AI만의 의견인지, 6곳이 함께 꼽은 결론인지 구분해서 보세요.",
    metric: { label: "국내 AI만 vs 글로벌 AI만", value: `${naverOnly} : ${globalOnly}`, sub: `둘 다 ${both} · 없음 ${neither}` },
    engineStats,
    items: engineItems,
    weekLabel,
  };

  // ---------- 3) 공식 순위 vs AI 합의 반전 ----------
  const contrastItems = real
    .filter((it) => it.category && it.category.rank >= 1 && it.category.rank <= 3 && (it.consensus?.mentioned ?? 0) <= 2)
    .sort((a, b) => (a.category.rank - b.category.rank) || ((a.consensus?.mentioned ?? 0) - (b.consensus?.mentioned ?? 0)) || ((b.category.total ?? 0) - (a.category.total ?? 0)) || String(a.slug).localeCompare(String(b.slug)));
  const catTop1Zero = contrastItems.filter((it) => it.category.rank === 1 && (it.consensus?.mentioned ?? 0) === 0).length;
  const unanimous = mentionDist[6];
  const single = mentionDist[1];
  const zero = mentionDist[0];
  const contrastCard = {
    id: "contrast", kicker: "고순위 vs 저합의", page: "radar-contrast",
    title: `GenRank 카테고리 1~3위 제품 ${contrastItems.length}개는 AI 6곳 중 2곳 이하만 언급했어요.`,
    fact: `그중 카테고리 1위인데 AI 6곳이 한 번도 언급하지 않은 제품이 ${catTop1Zero}개. 반대로 AI 6곳이 모두 언급한 만장일치 제품은 ${totalReal}개 중 ${unanimous}개(${pctOf(unanimous, totalReal)}%)뿐이고, 단 1곳만 언급한 제품은 ${single}개, 0곳은 ${zero}개(${pctOf(zero, totalReal)}%)입니다.`,
    why: "쇼핑몰의 ‘카테고리 1위’ 배지와 AI 추천은 다른 값이에요. 공식 순위가 높아도 AI 6곳이 추천하지 않았을 수 있으니 두 지표를 함께 보세요.",
    metric: { label: "1~3위인데 AI 언급 2곳 이하", value: `${contrastItems.length}개`, sub: `1위 · 0곳 언급 ${catTop1Zero}개` },
    items: contrastItems.slice(0, 8).map((it) => {
      const b = baseItem(it, weekLabel);
      return {
        ...b,
        evidence: [
          `${b.categoryName} GenRank ${b.catRank}위 / ${b.catTotal}개 중`,
          b.mentioned === 0 ? "AI 6곳 모두 언급 없음 (0/6)" : `AI 6곳 가운데 ${b.mentioned}곳만 언급${b.meanRank !== null ? ` · 평균 ${b.meanRank}위` : ""}`,
        ],
        why: b.mentioned === 0 ? "카테고리 1위인데 AI 추천 근거는 찾지 못했어요." : "공식 순위와 AI 합의가 엇갈려요.",
      };
    }),
    weekLabel,
  };

  // ---------- 4) 4주 순위 급변동 ----------
  const vol = real
    .map((it) => {
      const t = trendRanks(it);
      if (t.length < 3) return null;
      const change = t[0].rank - t[t.length - 1].rank;
      return { it, t, change };
    })
    .filter(Boolean);
  const risers = vol.filter((x) => x.change > 0).sort((a, b) => b.change - a.change || String(a.it.slug).localeCompare(String(b.it.slug)));
  const fallers = vol.filter((x) => x.change < 0).sort((a, b) => a.change - b.change || String(a.it.slug).localeCompare(String(b.it.slug)));
  const topRise = risers[0];
  const volItem = (x, dir) => {
    const b = baseItem(x.it, weekLabel);
    return {
      ...b, dir, change: x.change, trendText: x.t.map((t) => `${t.rank}위`).join(" → "),
      evidence: [
        `최근 ${x.t.length}주 ${x.t.map((t) => t.rank).join(" → ")} (${dir === "up" ? "+" : ""}${dir === "up" ? x.change : x.change}계단)`,
        x.it.consensus?.mentioned ? `AI 6곳 가운데 ${b.mentioned}곳 언급${b.meanRank !== null ? ` · 평균 ${b.meanRank}위` : ""}` : "AI 6곳 모두 언급 없음 (0/6)",
        b.categoryName ? `${b.categoryName} GenRank ${b.catRank}위/${b.catTotal}` : "",
      ].filter(Boolean),
    };
  };
  const volItems = [
    ...risers.slice(0, 5).map((x) => volItem(x, "up")),
    ...fallers.slice(0, 2).map((x) => volItem(x, "down")),
  ];
  const volatilityCard = {
    id: "volatility", kicker: "4주 순위 급변동", page: "radar-volatility",
    title: topRise ? `4주 사이 가장 크게 오른 제품은 +${topRise.change}계단 — ${topRise.it.name}` : "4주 순위 변화",
    fact: topRise ? `GenRank 카테고리 순위가 ${topRise.t[0].rank}위 → ${topRise.t[topRise.t.length - 1].rank}위로 ${topRise.change}계단 올랐습니다(최근 ${topRise.t.length}주). 반대로 가장 크게 내려간 제품은 ${fallers[0] ? `${fallers[0].it.name} ${fallers[0].change}계단` : "-"}입니다.` : "",
    why: "한 주 만에 급등한 제품은 신제품·시즌 이슈·질문 변경일 수 있어요. AI 6곳 언급 수(N/6)와 함께 보면 실제 합의인지 잠깐 튄 것인지 가려낼 수 있어요.",
    metric: { label: "최대 상승 폭 (4주)", value: topRise ? `+${topRise.change}계단` : "-", sub: topRise ? topRise.it.name : "" },
    items: volItems,
    weekLabel,
  };

  const radar = {
    weekLabel, editionLabel: (snap.meta && snap.meta.edition_label) || "",
    methodologyVersion: (snap.meta && snap.meta.methodology_version) || "",
    totalProducts: products.length, totalReal, brandExcluded: products.length - real.length,
    mentionDist, citeTotal, withCitations, citeComposition, bucketCounts,
    engineStats, naverOnly, globalOnly, both, neither,
    unanimous, single, zero, catTop3Low: contrastItems.length, catTop1Zero,
    topRiser: topRise ? { slug: topRise.it.slug, name: topRise.it.name, change: topRise.change } : null,
    topFaller: fallers[0] ? { slug: fallers[0].it.slug, name: fallers[0].it.name, change: fallers[0].change } : null,
    categories: categoriesOf(snap).length,
    cards: [citationCard, engineCard, contrastCard, volatilityCard],
  };
  _radarMemo.set(snap, radar);
  return radar;
}

/**
 * 홈 대표 반전 리포트 3건 — 인용 편중 · 엔진 불일치 · 고순위 저합의 카드에서 하루 1개씩 고릅니다
 * (KST 날짜 기준 결정적 회전 — 같은 날에는 항상 같은 3건, 가짜 랜덤·가짜 수치 없음).
 */
export function radarHighlights(snap, { now = Date.now(), limit = 3 } = {}) {
  const radar = buildRadar(snap);
  if (!radar) return [];
  const dayNo = Math.floor((Number(now) + 9 * 3600 * 1000) / 86400000);
  const pick = (card) => {
    if (!card || !card.items.length) return null;
    const item = card.items[dayNo % card.items.length];
    return { cardId: card.id, kicker: card.kicker, cardTitle: card.title, why: card.why, metric: card.metric, item };
  };
  const order = radar.cards.filter((c) => c.id === "citation" || c.id === "engine" || c.id === "contrast");
  const out = [];
  for (const c of order) {
    const h = pick(c);
    if (h) out.push(h);
    if (out.length >= limit) break;
  }
  return out;
}
