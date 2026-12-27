// v5.5 — 실측 반전 팩트 (findings) — GenRank.com API v2 스냅샷에서 실시간 계산하는 "놀라운 사실".
//
// 모든 수치는 src/snapshot.json (현재 주) 과 src/prevweek.json (지난주 비교 기준)의 실제 필드에서만 계산합니다.
// 하드코딩 수치 금지 · 없는 값은 만들지 않음 · 모든 사실에 해당 항목의 실제 genrank.com 원문 링크를 붙입니다.
import { buildRadar } from "./radar.js";
import { buildWeekSummary, weekDeltaFor, PREV_WEEK } from "./weekdiff.js";

function pctOf(part, total) { return total > 0 ? Math.round((part / total) * 1000) / 10 : 0; }

function itemLinks(slug, snap) {
  const it = snap && snap.items ? snap.items[slug] : null;
  const l = (it && it.links) || {};
  return {
    slug,
    name: (it && it.name) || slug,
    entity: l.genrankEntity || null,
    question: l.genrankQuestion || null,
    category: l.genrankCategory || null,
  };
}

function factLinks(examples) {
  const out = [];
  const seen = new Set();
  for (const ex of examples || []) {
    const add = (kind, label, url) => {
      if (!url || seen.has(url)) return;
      seen.add(url);
      out.push({ kind, label: `${ex.name} ${label}`, url });
    };
    if (ex.question) add("question", "질문 원문", ex.question);
    if (ex.entity) add("entity", "항목 원문", ex.entity);
    if (ex.category) add("category", "카테고리 원문", ex.category);
  }
  return out;
}

const _memo = new WeakMap();

/** buildFindings(snap, prev=PREV_WEEK) → 실측 반전 팩트 5종 + 요약 문장(모두 실시간 계산). */
export function buildFindings(snap, prev = PREV_WEEK) {
  if (!snap || !snap.items) return null;
  let byPrev = _memo.get(snap);
  if (!byPrev) { byPrev = new Map(); _memo.set(snap, byPrev); }
  if (byPrev.has(prev)) return byPrev.get(prev);

  const radar = buildRadar(snap);
  const wk = buildWeekSummary(snap, prev);
  const week = (snap.meta && snap.meta.week_label) || "";
  const totalReal = radar.totalReal;
  const citeTotal = radar.citeTotal;
  const bc = radar.bucketCounts;
  const ugcPct = pctOf(bc.ugc, citeTotal);

  // ---------- 1) 인용 출처 편중 ----------
  const citeCard = radar.cards.find((c) => c.id === "citation");
  const ugcTop = (citeCard && citeCard.items && citeCard.items[0]) || null;
  const citeExamples = [];
  if (ugcTop) {
    const l = itemLinks(ugcTop.slug, snap);
    citeExamples.push({ ...l, text: `‘${ugcTop.name}’은 인용 ${ugcTop.citeCount}건 중 ${ugcTop.ugcCount}건(${ugcTop.ugcPct}%)이 블로그·커뮤니티 글` });
  }
  const factCitation = {
    id: "citation", anchor: "findings-citation", kicker: "인용 출처 편중",
    value: `${ugcPct}%`,
    valueSub: `블로그·커뮤니티 ${bc.ugc} / 인용 ${citeTotal}건`,
    headline: `AI 6곳이 제품 추천에 인용한 ${citeTotal}건 중 ${bc.ugc}건(${ugcPct}%)이 블로그·커뮤니티 글이에요.`,
    detail: `쇼핑·리뷰 플랫폼 ${bc.shop}건(${pctOf(bc.shop, citeTotal)}%) · 영상 ${bc.video}건(${pctOf(bc.video, citeTotal)}%) · 공식몰·언론 등 ${bc.other}건(${pctOf(bc.other, citeTotal)}%). 인용이 붙은 개별 제품은 ${radar.withCitations}개 / ${totalReal}개뿐입니다.`,
    evidence: ugcTop ? [`대표 사례 — ‘${ugcTop.name}’: 인용 ${ugcTop.citeCount}건 중 ${ugcTop.ugcCount}건(${ugcTop.ugcPct}%) 블로그·커뮤니티`, `AI 6곳 중 ${ugcTop.mentioned}곳 언급${ugcTop.categoryName ? ` · ${ugcTop.categoryName} GenRank ${ugcTop.catRank}위/${ugcTop.catTotal}` : ""}`] : [],
    examples: citeExamples,
    links: factLinks(citeExamples),
  };

  // ---------- 2) 국내 AI vs 글로벌 AI 불일치 ----------
  const engCard = radar.cards.find((c) => c.id === "engine");
  const engItems = (engCard && engCard.items) || [];
  const nvItem = engItems.find((x) => x.kind === "naver-only") || null;
  const glItem = engItems.find((x) => x.kind === "global-only") || null;
  const engExamples = [];
  if (nvItem) engExamples.push({ ...itemLinks(nvItem.slug, snap), text: `‘${nvItem.name}’ — 국내 AI ${nvItem.naverCount}곳만 언급, 글로벌 AI 4곳은 언급 없음` });
  if (glItem) engExamples.push({ ...itemLinks(glItem.slug, snap), text: `‘${glItem.name}’ — 글로벌 AI ${glItem.globalCount}곳만 언급, 국내 AI 2곳은 언급 없음` });
  const ratio = radar.naverOnly > 0 ? Math.round((radar.globalOnly / radar.naverOnly) * 10) / 10 : null;
  const factEngine = {
    id: "engine", anchor: "findings-engine", kicker: "AI 엔진 불일치",
    value: `${radar.naverOnly} : ${radar.globalOnly}`,
    valueSub: `국내 AI만 ${radar.naverOnly}개 · 글로벌 AI만 ${radar.globalOnly}개`,
    headline: `국내 AI(네이버 2곳)만 추천한 제품 ${radar.naverOnly}개 vs 글로벌 AI 4곳만 추천한 제품 ${radar.globalOnly}개${ratio ? ` — ${ratio}배 차이` : ""}.`,
    detail: `양쪽 모두 언급한 제품은 ${radar.both}개뿐, 어느 쪽도 언급하지 않은 제품은 ${radar.neither}개(${pctOf(radar.neither, totalReal)}%)입니다. 같은 ‘AI 추천’이라도 어느 AI에게 묻느냐에 따라 결과가 갈립니다.`,
    evidence: engExamples.map((e) => e.text),
    examples: engExamples,
    links: factLinks(engExamples),
  };

  // ---------- 3) 고순위 vs 저합의 ----------
  const conCard = radar.cards.find((c) => c.id === "contrast");
  const conTop = (conCard && conCard.items && conCard.items[0]) || null;
  const conExamples = [];
  if (conTop) conExamples.push({ ...itemLinks(conTop.slug, snap), text: `‘${conTop.name}’ — ${conTop.categoryName} GenRank ${conTop.catRank}위인데 AI 6곳 중 ${conTop.mentioned}곳만 언급` });
  const factContrast = {
    id: "contrast", anchor: "findings-contrast", kicker: "고순위 vs 저합의",
    value: `${radar.catTop3Low}개`,
    valueSub: `1~3위인데 AI 언급 2곳 이하 · 1위 0/6 언급 ${radar.catTop1Zero}개`,
    headline: `GenRank 카테고리 1~3위 제품 ${radar.catTop3Low}개는 AI 6곳 중 2곳 이하만 언급했어요 — 그중 카테고리 1위인데 0/6 언급이 ${radar.catTop1Zero}개.`,
    detail: `AI 6곳이 모두 꼽은 만장일치 제품은 ${totalReal}개 중 ${radar.unanimous}개(${pctOf(radar.unanimous, totalReal)}%)뿐, 0곳 언급은 ${radar.zero}개(${pctOf(radar.zero, totalReal)}%), 1곳만 언급은 ${radar.single}개입니다.`,
    evidence: conExamples.map((e) => e.text),
    examples: conExamples,
    links: factLinks(conExamples),
  };

  // ---------- 4) 지난주 대비 주간 변동 ----------
  const wkExamples = [];
  const pickWk = (c, dir) => {
    const d = weekDeltaFor(snap, prev, c.slug);
    const l = itemLinks(c.slug, snap);
    const of = (d && d.cur && d.cur.of) || 6;
    const txt = dir === "down"
      ? `‘${c.name}’ AI 합의 ${c.prevM}/${of} → ${c.nowM}/${of} (${Math.abs(c.deltaM)}곳 감소)${c.prevR && c.nowR && c.prevR !== c.nowR ? ` · GenRank ${c.prevR}위 → ${c.nowR}위` : ""}`
      : dir === "up"
        ? `‘${c.name}’ AI 합의 ${c.prevM}/${of} → ${c.nowM}/${of} (+${c.deltaM}곳 증가)`
        : `‘${c.name}’ GenRank 순위 ${c.prevR}위 → ${c.nowR}위`;
    return { ...l, slug: c.slug, name: c.name, text: txt, delta: d };
  };
  if (wk && wk.available) {
    if (wk.topDrops[0]) wkExamples.push(pickWk(wk.topDrops[0], "down"));
    if (wk.topDrops[1]) wkExamples.push(pickWk(wk.topDrops[1], "down"));
    if (wk.topRises[0]) wkExamples.push(pickWk(wk.topRises[0], "up"));
  }
  const dropTexts = wk && wk.available ? wk.topDrops.slice(0, 2).map((c) => { const of = (snap.items[c.slug] && snap.items[c.slug].consensus && snap.items[c.slug].consensus.of) || 6; return `${c.name} ${c.prevM}/${of} → ${c.nowM}/${of} (${Math.abs(c.deltaM)}곳 감소)`; }) : [];
  const riseTexts = wk && wk.available ? wk.topRises.slice(0, 1).map((c) => { const of = (snap.items[c.slug] && snap.items[c.slug].consensus && snap.items[c.slug].consensus.of) || 6; return `${c.name} ${c.prevM}/${of} → ${c.nowM}/${of} (+${c.deltaM}곳 증가)`; }) : [];
  const factWeekly = {
    id: "weekly", anchor: "findings-weekly", kicker: "지난주 대비 주간 변동",
    value: wk && wk.available ? `${wk.consensusChanged}개` : "비교 준비 중",
    valueSub: wk && wk.available ? `${wk.prevLabel} → ${wk.curLabel} · 공통 ${wk.common}개 중 AI 합의 변동` : "다음 주 비교 기준 저장됨",
    headline: wk && wk.available
      ? `지난주(${wk.prevLabel})와 비교 가능한 ${wk.common}개 항목 중 AI 합의(언급 수)가 바뀐 항목은 ${wk.consensusChanged}개, 카테고리 순위가 바뀐 항목은 ${wk.rankChanged}개입니다.`
      : `다음 주(${week}) 에디션부터 지난주 대비 변동을 자동 비교합니다 — 이번 주 기준이 저장됐어요.`,
    detail: wk && wk.available
      ? `대표 하락 — ${dropTexts.join(" · ") || "없음"} / 대표 상승 — ${riseTexts.join(" · ") || "없음"}. 0/6으로 내려간 개별 제품 ${wk.droppedToZero}개 · 이번 주 신규 진입 ${wk.newItems}개 · 목록 이탈 ${wk.goneItems}개(지난주 ${wk.prevTotal}개 → 이번 주 ${wk.curTotal}개).`
      : "",
    evidence: wkExamples.map((e) => e.text),
    examples: wkExamples,
    links: factLinks(wkExamples),
  };

  // ---------- 5) 4주 순위 급변동 ----------
  const volCard = radar.cards.find((c) => c.id === "volatility");
  const volTop = (volCard && volCard.items && volCard.items[0]) || null;
  const volExamples = [];
  if (volTop) volExamples.push({ ...itemLinks(volTop.slug, snap), text: `‘${volTop.name}’ 최근 ${volTop.trend ? volTop.trend.length : 4}주 ${volTop.trendText || ""} (${volTop.change > 0 ? "+" : ""}${volTop.change}계단)` });
  const factVolatility = {
    id: "volatility", anchor: "findings-volatility", kicker: "4주 순위 급변동",
    value: volTop ? `${volTop.change > 0 ? "+" : ""}${volTop.change}계단` : "-",
    valueSub: volTop ? `${volTop.name} · 최근 4주` : "",
    headline: volTop ? `4주 사이 가장 크게 오른 제품은 ${volTop.name} — GenRank 카테고리 순위가 ${volTop.trendText || ""}로 ${volTop.change}계단 올랐습니다.` : "",
    detail: volCard ? volCard.fact : "",
    evidence: volExamples.map((e) => e.text),
    examples: volExamples,
    links: factLinks(volExamples),
  };

  const facts = [factCitation, factEngine, factContrast, factWeekly, factVolatility].filter((f) => f && f.headline);
  // 상단 노출용 TOP 3 — 인용 편중 · 엔진 불일치 · 지난주 대비 변동(재방문 이유)
  const top3 = [factCitation, factEngine, factWeekly];
  const oneLiner = `실측 반전 팩트 — 인용 ${citeTotal}건 중 블로그·커뮤니티 ${ugcPct}% · 국내 AI만 ${radar.naverOnly} vs 글로벌 AI만 ${radar.globalOnly} · 1~3위 저합의 ${radar.catTop3Low}개${wk && wk.available ? ` · 지난주 대비 AI 합의 변동 ${wk.consensusChanged}개` : ""}`;

  const out = { week, weekLabel: week, editionLabel: (snap.meta && snap.meta.edition_label) || "", facts, top3, oneLiner, radar, weekly: wk };
  byPrev.set(prev, out);
  return out;
}
