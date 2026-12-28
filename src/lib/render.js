// Server-side renderer for 팩트쇼핑 (FACT shopping) — white · warm gray · ink · verified deep green · restrained blue/amber.
import { SITE, NAV, EXT_SITES, KIND_LABEL, QUESTIONS_FAQ, GROUP_LABEL, SORTS, HERO_CHIPS, EXPLORE_CATS, ASSET_V, USER_MOMENT, USER_MOMENT_SHORT, REVISIT_LOOP } from "./config.js";
import { icon, brandIcon } from "./icons.js";
import { illustration, thumbKind, THUMB_KINDS } from "./illustrations.js";
import { esc } from "./util.js";
import {
  deltaText, pct, grEntityUrl, grQuestionUrl, grCategoryUrl, getItem, itemsList, productItems, realProductItems, categoriesOf,
  categoryTabs, checkPath, sortProducts, rankItems, realRankItems, exploreItems, tabById, dailyDuel, mapSearchUrl, relatedChecks,
  unlistedRecommendations, recoBasis, compareByConsensus, isBrandEntry, isBrandName, snapshotIndex, norm,
} from "./data.js";
import { brandLinks } from "./brands.js";
import { fallbackImage, hasFallbackImage, preferWithPhoto } from "./images.js";
import { priceLinks, formatWon, reviewLinks, priceHistoryStats } from "./price.js";
import {
  factScoreForItem, factScoreForUnlisted, priceAmountsForCategory,
  FACT_SCORE_VERSION, FACT_SCORE_WEIGHTS, FACT_SCORE_PART_ORDER, FACT_SCORE_TOTAL,
} from "./score.js";
import { buildRadar, radarHighlights, classifyCitationDomain, diagnoseEntityRadar, entityRadarTag, CITATION_BUCKETS } from "./radar.js";
import { diagnoseCart, EXAMPLE_CART, CART_MAX, cartQuery, parseCartSlugs, CART_VERDICT_LABEL } from "./cart.js";
import { snapshotPayload } from "./payload.js";
import { buildFindings } from "./findings.js";
import { weekDeltaFor, weekDeltaText, buildWeekSummary, PREV_WEEK } from "./weekdiff.js";

export { esc };

const OG_DEFAULT = `${SITE.base}/og/home.png`;
const FEATURED_SLUG = "airpods-pro-3";

function metaDesc(s, n = 158) {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t.length <= n ? t : t.slice(0, n - 1).trim() + "…";
}

// Korean particle picker (받침 유무) — keeps ‘샤오미 18 프로맥스’는 / ‘에어랩’은 / ‘갤럭시 워치 9’는 natural.
// v5.3: 숫자(0·1·3·6·7·8 받침 있음 / 2·4·5·9 없음), 영문(l·m·n·r 만 받침), 끝 닫는 따옴표·괄호는 건너뛴다. ‘은(는)’‘을(를)’ 같은 어색한 병기 금지.
function josaKo(word, kind = "은는") {
  const t = String(word || "").trim().replace(/["'\u2019\u201d\u00bb\]\u3011)]+$/g, "").trim();
  const ch = t[t.length - 1] || "";
  const pair = kind === "을를" ? ["를", "을"] : ["는", "은"];
  if (!ch) return pair[1] + "(" + pair[0] + ")";
  if (/[0-9]/.test(ch)) return "013678".includes(ch) ? pair[1] : pair[0];
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0 ? pair[1] : pair[0];
  if (/[a-z]/i.test(ch)) return "lmnr".includes(ch.toLowerCase()) ? pair[1] : pair[0];
  return pair[0];
}

function topbar(active) {
  const links = NAV.map((n) => `<a href="${n.href}"${n.id === active ? ' class="is-on" aria-current="page"' : ""}>${esc(n.label)}</a>`).join("");
  return `<header class="topbar"><div class="topbar-in">
    <a class="brand" href="/" aria-label="팩트쇼핑 홈"><span class="brand-mark">${brandIcon(20)}</span><span class="brand-name">팩트쇼핑</span></a>
    <div class="topbar-right">
      <nav class="nav" aria-label="주요 메뉴">${links}</nav>
      <a class="topbar-ic topbar-cart topbar-list" href="/cart" data-cart-link data-unified-link aria-label="내 목록 — 저장·장바구니 통합" title="내 목록 — 저장·장바구니 통합"${active === "cart" || active === "saved" ? ' aria-current="page"' : ""}>${icon("cart", "", 20)}<span class="topbar-list-lbl">내 목록</span><span class="topbar-badge" data-cart-count-badge hidden>0</span></a>
      <button class="topbar-ic topbar-theme" type="button" data-theme-toggle aria-label="다크 모드 전환" aria-pressed="false" title="다크 모드"><span class="ic-moon">${icon("moon", "", 19)}</span><span class="ic-sun">${icon("sun", "", 19)}</span></button>
    </div>
  </div></header>`;
}

function miniFooter(snap, extra = "") {
  const m = (snap && snap.meta) || {};
  return `<footer class="footer footer-mini"><div class="v4-shell">
    <p class="footer-src">데이터 출처: <a href="${SITE.grBase}" target="_blank" rel="noopener">GenRank.com</a> · ${esc(m.week_label || "")} · ${esc(m.edition_label || "")} · 방법론 v${esc(m.methodology_version || "")}</p>
    <a class="footer-more" href="/about">팩트쇼핑에 대해 더 알아보기 ${icon("arrowRight", "", 15)}</a>
  </div>${extra || ""}</footer>`;
}

// ---------- v5.0: 공용 GenRank.com 출처 줄 (모든 데이터 카드에 측정 주 + 실제 원문 링크) ----------
function weekOf(snap, p) {
  return (p && p.weekLabel) || (snap && snap.meta && snap.meta.week_label) || "";
}

function gnLinks(item, { kinds = "eq" } = {}) {
  const l = (item && item.links) || {};
  const out = [];
  if (kinds.includes("e") && l.genrankEntity) out.push(`<a href="${esc(l.genrankEntity)}" target="_blank" rel="noopener">GenRank 항목 ${icon("arrowUpRight", "", 12)}</a>`);
  if (kinds.includes("q") && l.genrankQuestion) out.push(`<a href="${esc(l.genrankQuestion)}" target="_blank" rel="noopener">질문 원문 ${icon("arrowUpRight", "", 12)}</a>`);
  if (kinds.includes("c") && l.genrankCategory) out.push(`<a href="${esc(l.genrankCategory)}" target="_blank" rel="noopener">카테고리 원문 ${icon("arrowUpRight", "", 12)}</a>`);
  return out.join("");
}

/** 카드·섹션 공용 출처 줄 — ‘출처: GenRank.com · 2026-52 주’ + 실제 GenRank.com 원문 링크. */
function gnSrc(snap, itemOrLinks, { kinds = "eq", cls = "", week = null } = {}) {
  const item = itemOrLinks && itemOrLinks.links ? itemOrLinks : { links: itemOrLinks || {} };
  const wk = week || weekOf(snap, item);
  const links = gnLinks(item, { kinds });
  return `<p class="gn-src${cls ? " " + cls : ""}" data-gn-src><span class="gn-src-tag">출처: GenRank.com · ${esc(wk)}</span>${links ? `<span class="gn-src-links">${links}</span>` : ""}</p>`;
}

// ================= v5.5: 항목별 GenRank 원문 링크 + 실측 반전 팩트 + 재방문 추적 =================

/** 카드·행 옆 작은 항목별 GenRank 원문 링크 — 홈페이지가 아니라 해당 항목/질문 페이지로 직접 연결합니다. */
function gnItemLinks(item, { cls = "pc-gr", q = true } = {}) {
  const l = (item && item.links) || {};
  const out = [];
  if (l.genrankEntity) out.push(`<a class="${cls}" href="${esc(l.genrankEntity)}" target="_blank" rel="noopener" title="GenRank.com 항목 원문">GenRank 항목 ${icon("arrowUpRight", "", 11)}</a>`);
  if (q && l.genrankQuestion) out.push(`<a class="${cls} pc-gr-q" href="${esc(l.genrankQuestion)}" target="_blank" rel="noopener" title="GenRank.com 질문 원문">질문 원문 ${icon("arrowUpRight", "", 11)}</a>`);
  if (!out.length && l.genrankCategory) out.push(`<a class="${cls}" href="${esc(l.genrankCategory)}" target="_blank" rel="noopener" title="GenRank.com 카테고리 원문">카테고리 원문 ${icon("arrowUpRight", "", 11)}</a>`);
  return out.join("");
}

/** 실측 반전 팩트의 근거 링크 목록 — 특정 항목/질문/카테고리 페이지로 직접 연결. */
function findingLinkList(fact, { cls = "fd-links", max = 6 } = {}) {
  const links = (fact.links || []).slice(0, max).map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener" data-finding-link="${esc(l.kind || "")}">${esc(l.label)} ${icon("arrowUpRight", "", 11)}</a>`).join("");
  return links ? `<span class="${cls}">${links}</span>` : "";
}

/** /explore 상단 슬림 띠 — 실측 반전 팩트 TOP 3 + 항목별 원문 링크(서버 렌더). */
function findingsStripHtml(snap) {
  const f = buildFindings(snap);
  if (!f) return "";
  const rows = f.top3.map((x) => `<li class="fd-strip-item" data-finding="${esc(x.id)}">
      <span class="fd-strip-top"><strong class="fd-strip-v">${esc(x.value)}</strong><span class="fd-strip-k">${esc(x.kicker)}</span></span>
      <span class="fd-strip-h">${esc(x.headline)}</span>
      ${findingLinkList(x, { cls: "fd-links fd-strip-links", max: 2 })}
    </li>`).join("");
  return `<section class="fd-strip" id="findings" data-findings="explore-strip" aria-label="실측 반전 팩트">
    <div class="fd-strip-in">
      <div class="fd-strip-head">
        <p class="fd-strip-eyebrow">실측 반전 팩트 <span>GenRank.com · ${esc(f.week)} 실측</span></p>
        <a class="fd-strip-more" href="/about#findings">전체 ${f.facts.length}개 근거·원문 보기 ${icon("arrowRight", "", 13)}</a>
      </div>
      <ul class="fd-strip-list">${rows}</ul>
    </div>
  </section>`;
}

/** /ranking 상단 한 줄 요약 — 실측 반전 팩트 핵심 수치 + 근거 페이지 링크. */
function findingsOneLinerHtml(snap) {
  const f = buildFindings(snap);
  if (!f) return "";
  const r = f.radar, w = f.weekly;
  const ugcPct = r.citeTotal ? Math.round((r.bucketCounts.ugc / r.citeTotal) * 1000) / 10 : 0;
  const parts = [
    `인용 ${r.citeTotal}건 중 블로그·커뮤니티 <strong>${ugcPct}%</strong>`,
    `국내 AI만 <strong>${r.naverOnly}</strong> vs 글로벌 AI만 <strong>${r.globalOnly}</strong>`,
    `1~3위 저합의 <strong>${r.catTop3Low}개</strong>`,
  ];
  if (w && w.available) parts.push(`지난주 대비 AI 합의 변동 <strong>${w.consensusChanged}개</strong>`);
  return `<p class="rk-findings" data-findings="one-line" aria-label="실측 반전 팩트 요약">
      <span class="rk-findings-tag">실측 반전 팩트</span>
      <span class="rk-findings-txt">${parts.join(" · ")}</span>
      <a class="rk-findings-more" href="/about#findings">근거·원문 보기 ${icon("arrowRight", "", 12)}</a>
    </p>`;
}

/** /about#findings 상세 섹션 — 실측 반전 팩트 5종 + 실제 genrank.com 원문 링크. */
function findingsSectionHtml(snap) {
  const f = buildFindings(snap);
  if (!f) return "";
  const m = snap.meta || {};
  const items = f.facts.map((x) => `<li class="fd-fact" id="${esc(x.anchor)}" data-finding="${esc(x.id)}">
      <div class="fd-fact-val"><strong>${esc(x.value)}</strong><span>${esc(x.valueSub)}</span></div>
      <div class="fd-fact-body">
        <p class="fd-fact-kicker">${esc(x.kicker)}</p>
        <h3>${esc(x.headline)}</h3>
        ${x.detail ? `<p class="fd-fact-detail">${esc(x.detail)}</p>` : ""}
        ${x.evidence && x.evidence.length ? `<ul class="fd-fact-evid">${x.evidence.map((e) => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}
        <p class="fd-fact-src">근거 원문: ${findingLinkList(x, { cls: "fd-links fd-fact-links", max: 6 })} <span>출처: GenRank.com · ${esc(f.week)} · ${esc(m.edition_label || "")} · 방법론 v${esc(m.methodology_version || "")}</span></p>
      </div>
    </li>`).join("");
  return `<section class="sec-tight fd-sec" id="findings" data-findings="about" aria-label="실측 반전 팩트">
      <p class="eyebrow">실측 반전 팩트 · 데이터의 새 쓰임</p>
      <h2>GenRank.com ${esc(f.week)} 실측에서 자동 계산한, 다른 곳에서 알기 어려운 사실 ${f.facts.length}가지</h2>
      <p class="fd-lede">모든 수치는 <code>src/snapshot.json</code>(제품 ${esc(String(m.counts?.products ?? ""))}개 · 항목 ${esc(String(m.counts?.items ?? ""))}개 · 인용 ${esc(String(m.counts?.citations ?? ""))}건)과 지난주 비교 기준에서 렌더링 때마다 실시간 계산합니다. 하드코딩·추정치 없이, 각 사실의 대표 항목은 GenRank.com의 실제 질문·항목·카테고리 원문으로 바로 이어집니다.</p>
      <ol class="fd-facts">${items}</ol>
      <p class="fd-foot">같은 스냅샷을 더 파고든 <a href="/radar">AI 거품·편향 탐지기 전체 리포트</a> · 이번 주 변동 대표 사례: ${f.weekly && f.weekly.available && f.weekly.topDrops[0] ? `<a href="${esc(checkPath(f.weekly.topDrops[0].slug))}#week-trace">${esc(f.weekly.topDrops[0].name)} ${esc(String(f.weekly.topDrops[0].prevM))}/${esc(String((snap.items[f.weekly.topDrops[0].slug].consensus || {}).of || 6))} → ${esc(String(f.weekly.topDrops[0].nowM))}/${esc(String((snap.items[f.weekly.topDrops[0].slug].consensus || {}).of || 6))}</a>` : "다음 주 비교 기준 저장됨"} · <a href="/cart">내 목록 주간 변동 추적</a></p>
    </section>`;
}

/** /check/{slug} — 지난주 대비 주간 변동 추적 + 재방문(목표가 알림) 안내. */
function weekTraceHtml(snap, p) {
  if (!p || !p.slug) return "";
  const d = weekDeltaFor(snap, PREV_WEEK, p.slug);
  if (!d) return "";
  const curLabel = (snap.meta && snap.meta.week_label) || "";
  const prevLabel = (PREV_WEEK && PREV_WEEK.week_label) || "";
  const of = d.cur.of || 6;
  const rows = [];
  if (d.available && !d.isNew) {
    if (d.mentionedChanged) rows.push(`<li data-week-change="consensus" data-week-dir="${d.mentionedDelta > 0 ? "up" : "down"}"><span>AI 합의</span> <strong>${d.prev.mentioned}/${of} → ${d.cur.mentioned}/${of}</strong> <em>(${Math.abs(d.mentionedDelta)}곳 ${d.mentionedDelta > 0 ? "증가" : "감소"})</em></li>`);
    else if (d.cur.mentioned !== null) rows.push(`<li data-week-change="consensus" data-week-dir="same"><span>AI 합의</span> <strong>${d.cur.mentioned}/${of} 그대로</strong> <em>(지난주와 같음)</em></li>`);
    if (d.rankChanged) rows.push(`<li data-week-change="rank" data-week-dir="${d.rankDelta > 0 ? "up" : "down"}"><span>카테고리 순위</span> <strong>${d.prev.rank}위 → ${d.cur.rank}위</strong> <em>(${d.rankDelta > 0 ? "▲" : "▼"}${Math.abs(d.rankDelta)}계단)</em></li>`);
    else if (d.cur.rank !== null) rows.push(`<li data-week-change="rank" data-week-dir="same"><span>카테고리 순위</span> <strong>${d.cur.rank}위 그대로</strong></li>`);
  }
  const summary = weekDeltaText(d);
  const l = p.links || {};
  return `<section class="wk-trace${d.changed ? " is-changed" : ""}" id="week-trace" data-week-trace data-week-prev="${esc(prevLabel)}" data-week-cur="${esc(curLabel)}" data-week-slug="${esc(p.slug)}" data-week-changed="${d.changed ? "1" : "0"}" data-week-is-new="${d.isNew ? "1" : "0"}" aria-label="지난주 대비 주간 AI 합의 변동 추적">
      <div class="wk-trace-head">
        <p class="wk-kicker">주간 변동 추적 · ${esc(prevLabel || "지난주")} → ${esc(curLabel)}</p>
        <h2 class="wk-title">지난주 대비 변동</h2>
      </div>
      ${rows.length ? `<ul class="wk-list">${rows.join("")}</ul>` : `<p class="wk-summary">${esc(summary)}</p>`}
      <p class="wk-revisit">${icon("bell", "", 13)} 다음 주 일요일 새 에디션에서 이 추적이 자동 갱신돼요. 위 가격 박스의 <strong>목표가 알림</strong>을 저장하면 도달 시 브라우저 알림으로 알려 드려요.</p>
      <p class="wk-src">출처: GenRank.com · ${esc(curLabel)}${gnLinks({ links: l }, { kinds: "eqc" }) ? `<span class="wk-links">${gnLinks({ links: l }, { kinds: "eqc" })}</span>` : ""}</p>
    </section>`;
}

/** /cart — 내 목록 항목들의 지난주 대비 변동 요약 + 재방문(목표가 알림) 안내. */
function cartWeekTraceHtml(snap, diag) {
  const curLabel = (snap.meta && snap.meta.week_label) || "";
  const prevLabel = (PREV_WEEK && PREV_WEEK.week_label) || "";
  const found = (diag.items || []).filter((it) => it && it.found && it.slug && !it.isBrand);
  const deltas = found.map((it) => ({ it, d: weekDeltaFor(snap, PREV_WEEK, it.slug) })).filter((x) => x.d && x.d.available && !x.d.isNew);
  const changed = deltas.filter((x) => x.d.changed);
  const rows = changed.slice(0, 4).map(({ it, d }) => {
    const src = getItem(snap, it.slug) || {};
    const l = src.links || {};
    const href = l.genrankQuestion || l.genrankEntity || l.genrankCategory || SITE.grBase;
    return `<li data-week-slug="${esc(it.slug)}"><a href="${esc(checkPath(it.slug))}#week-trace">${esc(it.name)}</a> <strong>${esc(weekDeltaText(d))}</strong> <a class="wk-trace-link" href="${esc(href)}" target="_blank" rel="noopener">${l.genrankQuestion ? "질문 원문" : "GenRank 항목"} ${icon("arrowUpRight", "", 11)}</a></li>`;
  }).join("");
  const sum = deltas.length
    ? (changed.length ? `담긴 ${deltas.length}개 항목 중 <strong>${changed.length}개</strong> 항목의 AI 합의·카테고리 순위가 지난주와 달라졌어요.` : `담긴 ${deltas.length}개 항목은 지난주와 AI 합의·순위가 같아요 — 다음 주 비교 기준이 저장됐어요.`)
    : "이번 주 새로 담긴 항목이에요 — 다음 주 비교 기준으로 저장됐어요.";
  return `<section class="ct-week" id="cart-week-trace" data-cart-week-trace data-week-prev="${esc(prevLabel)}" data-week-cur="${esc(curLabel)}" data-week-changed-count="${changed.length}" aria-label="지난주 대비 주간 변동 추적">
      <div class="ct-week-head">
        <p class="kicker">재방문 추적 · 지난주 대비 변동</p>
        <h2 class="ct-week-h">${esc(prevLabel || "지난주")} → ${esc(curLabel)} 주간 AI 합의 변동</h2>
      </div>
      <p class="ct-week-sum">${sum}</p>
      ${rows ? `<ul class="ct-week-list">${rows}</ul>` : ""}
      <p class="ct-week-note">${icon("bell", "", 13)} 각 항목의 <strong>목표가 알림</strong>을 저장하면 가격이 도달했을 때 이 브라우저에서 알려 드려요. 다음 주 새 에디션 때 이 추적이 자동으로 갱신돼요.</p>
    </section>`;
}

// v5.1: 저장(북마크)과 장바구니를 합친 단일 토글 버튼 — 한 번 누르면 내 목록에 담기/빼기 (localStorage · 로그인 불필요).
function cartAddBtn(it, { cls = "", label = "담기", aria = null } = {}) {
  const cat = it.categoryLabel || (it.category && it.category.name) || "";
  const off = label || "담기";
  return `<button class="cart-add${cls ? " " + cls : ""}" type="button" data-cart-add data-cart-slug="${esc(it.slug)}" data-cart-name="${esc(it.name)}" data-cart-cat="${esc(cat)}" aria-pressed="false" aria-label="${esc(aria || `${it.name} 내 목록에 담기`)}"><span class="cart-add-txt" data-cart-add-txt data-off-label="${esc(off)}" data-on-label="담김">${esc(off)}</span></button>`;
}

// v5.1: 카드용 절제된 레이더 태그 — 실제 신호가 걸린 제품에만 가장 중요한 1개(shortLabel)를, 없으면 아무것도 붙이지 않습니다.
function radarTagHtml(it, { cls = "" } = {}) {
  const sig = entityRadarTag(it);
  if (!sig) return "";
  return `<span class="radar-tag radar-tag-${esc(sig.level)}${cls ? " " + cls : ""}" data-radar-tag="${esc(sig.kind)}" data-radar-level="${esc(sig.level)}" title="${esc(sig.headline)}">${esc(sig.shortLabel)}</span>`;
}

const MALL_BAIT_RE = /특가폰|알뜰폰|싸게|기변|번호이동|요금제|안내/;

// ================= v5.2: 확정 카드 조각 (손그림 레이아웃 고정) =================
// 1:1 사진 · 원형 점수 배지 · 굵은 가격 한 줄 · 작은 담기 아이콘 — 카드 높이와 가격 라인을 칼정렬합니다.

/** 카드용 1:1 사진 — 실측 Google Shopping 사진(또는 정적 폴백 맵) 우선, 없으면 모노그램+일러스트 플레이스홀더. */
function cardPhoto(it, price, { imgCls = "sc-img", phCls = "sc-ph", monoCls = "sc-mono", icCls = "sc-ph-ic", onError = true } = {}) {
  const img = priceImage(price);
  const ch = Array.from(String((it && it.name) || "?").trim())[0] || "?";
  if (img) {
    return `<img class="${imgCls}" src="${esc(img)}" alt="${esc((it && it.name) || "")}" loading="lazy" decoding="async"${onError ? ' referrerpolicy="no-referrer"' : ""} data-fb-mono="${esc(ch)}">`;
  }
  return `<span class="${phCls}" aria-hidden="true"><span class="${monoCls}">${esc(ch)}</span>${icon(GROUP_ICON[(it && it.group) || ""] || "bagCheck", icCls, 26)}</span>`;
}

/** 굵은 가격 한 줄 — 실측 최저가면 ‘220,000원 부터’, 아니면 ‘가격 비교’. (판매처·외 N곳은 상세로 이동) */
function cardPriceLink(it, price, { cls = "pc-price", amountCls = "pc-amount", suffix = " 부터" } = {}) {
  if (it && isBrandEntry(it)) {
    const bLinks = brandLinks(it.name);
    return `<a class="${cls} is-brand" data-slot="price" data-price="brand" data-brand-q="${esc(it.name)}" href="${esc(bLinks.naver)}" target="_blank" rel="noopener" title="브랜드 항목 · 공식몰·대표 제품 검색"><strong class="${amountCls}">대표 제품 보기</strong></a>`;
  }
  const links = price.links || priceLinks(it.name);
  const live = !!(price.configured && price.matched && price.amount);
  if (live) {
    const amount = (formatWon(price.amount) || price.amountText || "").replace(/원$/, "");
    return `<a class="${cls} is-live" data-slot="price" data-price="live" data-price-q="${esc(it.name)}" href="${esc(price.link || links.naver)}" target="_blank" rel="noopener" title="${esc(`${formatWon(price.amount) || ""} · ${price.mall || "Google Shopping"}`)}"><strong class="${amountCls}">${esc(amount)}원${esc(suffix)}</strong></a>`;
  }
  return `<a class="${cls} is-compare" data-slot="price" data-price="compare" data-price-q="${esc(it.name)}" href="${esc(links.naver)}" target="_blank" rel="noopener" title="네이버 쇼핑에서 정확한 상품명으로 최저가 확인"><strong class="${amountCls}">가격 비교</strong></a>`;
}

/** 원형 팩트 점수 배지 — 숫자만 깔끔하게(잠정이면 점선 테두리 + title). */
function scoreBadge(fs, { cls = "pc-score" } = {}) {
  if (!fs || fs.score === null || fs.score === undefined) return `<span class="${cls} is-none" title="팩트 점수 없음">-</span>`;
  return `<span class="${cls}${fs.provisional ? " is-prov" : ""}" data-fact-score-chip data-fact-score-value="${esc(String(fs.score))}" data-fact-provisional="${fs.provisional ? "1" : "0"}" title="${esc(`팩트 점수 ${fs.score}점${fs.provisional ? " · 잠정" : ""} — ${fs.basis || ""}`)}">${esc(String(fs.score))}</span>`;
}

/** 점수 알약 — ‘67.9점’ (+ 잠정). 메인 카드에서 사용. */
function scorePill(fs, { cls = "pc-pill" } = {}) {
  if (!fs || fs.score === null || fs.score === undefined) return `<span class="${cls} is-none">점수 없음</span>`;
  return `<span class="${cls}${fs.provisional ? " is-prov" : ""}" data-fact-score-chip data-fact-score-value="${esc(String(fs.score))}" data-fact-provisional="${fs.provisional ? "1" : "0"}" title="${esc(fs.basis || "")}"><strong>${esc(String(fs.score))}</strong>점${fs.provisional ? `<em class="pc-prov" title="측정 가능한 항목만으로 100점 환산한 잠정 점수">잠정</em>` : ""}</span>`;
}

/** v5.3 마스터 카드 공용 점수 알약 — 시안 B: 진한 에메랄드 솔리드(#057A55) 흰 숫자 / 시안 C: 프로스트 화이트 알약 + 에메랄드 점. */
function mcardScore(fs, { cls = "", dot = false } = {}) {
  if (!fs || fs.score === null || fs.score === undefined) return `<span class="mc-score is-none${cls ? " " + cls : ""}">-</span>`;
  const provTxt = `팩트 점수 ${fs.score}점${fs.provisional ? " · 잠정" : ""} — ${fs.basis || ""}`;
  return `<span class="mc-score${dot ? " mc-score-frost" : ""}${fs.provisional ? " is-prov" : ""}${cls ? " " + cls : ""}" data-fact-score-chip data-fact-score-value="${esc(String(fs.score))}" data-fact-provisional="${fs.provisional ? "1" : "0"}" title="${esc(provTxt)}">${dot ? '<i class="mc-dot" aria-hidden="true"></i>' : ""}${esc(String(fs.score))}</span>`;
}

// ================= v5.3: N일/N주 최저가 자동 배지 + 목표가 하락 알림 (인라인 UI) =================
// 이력은 서버 KV(pricehist:v1)의 실제 일일 최저가 스냅샷만 사용합니다. 이력이 없으면 배지를 그리지 않습니다.

/** 최저가 배지 — “최근 N일(N주) 중 최저가” / “이전 대비 ▼ X원 하락” / “오늘 관측 시작”. */
function priceBadgeHtml(stats, { cls = "" } = {}) {
  if (!stats || !stats.primary || stats.state === "none") return "";
  return `<p class="pl-badge pl-badge-${esc(stats.state)}${cls ? " " + cls : ""}" data-price-badge data-price-badge-state="${esc(stats.state)}" data-price-badge-days="${esc(String(stats.days || 0))}" data-price-badge-span="${esc(String(stats.spanDays || 0))}"><span class="pl-badge-main">${esc(stats.primary)}</span>${stats.secondary ? `<span class="pl-badge-sub">${esc(stats.secondary)}</span>` : ""}</p>`;
}

/** 목표가 알림 인라인 입력 — localStorage(factbadge.targets.v1)에 저장 · 로그인 불필요 · 클릭 시에만 알림 권한 요청. */
function targetBoxHtml({ slug, name = "", price = null, cls = "", id = "" } = {}) {
  if (!slug) return "";
  const amount = Number(price);
  const live = Number.isFinite(amount) && amount > 0;
  const suggest = live ? Math.max(1000, Math.floor((amount * 0.95) / 1000) * 1000) : 240000;
  const ph = `${String(suggest).replace(/\B(?=(\d{3})+(?!\d))/g, ",")}원 이하`;
  return `<div class="tg-box${cls ? " " + cls : ""}"${id ? ` id="${esc(id)}"` : ""} data-target-box data-target-slug="${esc(slug)}" data-target-name="${esc(name)}" data-target-price="${live ? esc(String(Math.round(amount))) : ""}">
      <div class="tg-head"><label class="tg-lbl" for="tg-${esc(slug)}">${icon("bell", "", 15)}목표가 알림</label><span class="tg-hint">이 브라우저에만 저장 · 로그인 불필요</span></div>
      <div class="tg-row">
        <input class="tg-input" id="tg-${esc(slug)}" type="text" inputmode="numeric" autocomplete="off" placeholder="예: ${esc(ph)}" data-target-input aria-label="${esc(name || slug)} 목표가">
        <button class="tg-save" type="button" data-target-save>저장</button>
        <button class="tg-clear" type="button" data-target-clear hidden>해제</button>
      </div>
      <p class="tg-status" data-target-status role="status" hidden></p>
      <button class="tg-notify" type="button" data-target-notify hidden>브라우저 알림 받기</button>
    </div>`;
}

/** 작은 담기(북마크) 아이콘 버튼 — 카드 모서리용. data-cart-add 규약 유지. */
function cartAddIconBtn(it, { cls = "", aria = null } = {}) {
  const cat = it.categoryLabel || (it.category && it.category.name) || "";
  return `<button class="cart-add cart-add-ic${cls ? " " + cls : ""}" type="button" data-cart-add data-cart-slug="${esc(it.slug)}" data-cart-name="${esc(it.name)}" data-cart-cat="${esc(cat)}" aria-pressed="false" aria-label="${esc(aria || `${it.name} 내 목록에 담기`)}" title="내 목록에 담기"><span class="cart-add-txt sr-only" data-cart-add-txt data-off-label="담기" data-on-label="담김">담기</span>${icon("bookmarkCheck", "", 16)}</button>`;
}

/** 레이더 신호 절제 표기 — 과한 알약 대신 작은 앰버 점 + 초단문(카드 높이를 흔들지 않음). */
function radarDotHtml(it) {
  const sig = entityRadarTag(it);
  if (!sig) return "";
  return `<span class="pc-radar" data-radar-tag="${esc(sig.kind)}" data-radar-level="${esc(sig.level)}" title="${esc(sig.headline)}"><i aria-hidden="true"></i>${esc(sig.shortLabel)}</span>`;
}

/** v5.2 세로형 미니 카드 — /explore 6열 · /explore 인기 순위 4 · /ranking 2·3위. */
function miniCard(it, prices, { ctx = "explore", rank = null, peers = [], snap = null, reveal = true, tag = "article" } = {}) {
  const price = priceEntry(prices, it.name);
  const img = priceImage(price);
  const fs = ctx === "ranking" ? factScoreForItem(it, prices, peers) : factScoreForItem(it, prices, peers && peers.length ? peers : undefined);
  const cs = it.consensus || {};
  const of = cs.of || 6, mentioned = cs.mentioned ?? 0;
  const href = checkPath(it.slug);
  const cat = it.category || {};
  const attrs = [
    `class="${ctx === "explore" ? "shop-card pcard-mini" : ctx === "rank4" ? "rk-card pcard-mini" : "podium-card pcard-mini podium-mini"}"`,
    `data-item="${esc(it.slug)}"`, `data-kind="${esc(it.kind || "product")}"`, `data-cat="${esc(cat.key || "")}"`,
    `data-thumb="${img ? "live" : "placeholder"}"`, `data-fb-reveal`,
  ];
  if (ctx === "rank4") { attrs.push(`data-rank-item="${esc(it.slug)}"`, `data-rank="${esc(String(rank ?? 1))}"`); }
  if (ctx === "ranking" && rank) attrs.push(`data-podium-rank="${esc(String(rank))}"`, `data-podium-mini="1"`);
  const corner = ctx === "explore"
    ? cartAddIconBtn(it, { cls: "pc-corner mc-c-add" })
    : ctx === "ranking"
      ? `<span class="pc-rank mc-c-rank" title="AI 6곳 합의 ${rank}위 · GenRank ${esc(String(cat.rank ?? "-"))}위/${esc(String(cat.total ?? "-"))}"><strong>${esc(String(rank))}</strong>위</span>`
      : `<span class="pc-rank mc-c-rank" title="AI 6곳 합의 ${rank}위"><strong>${esc(String(rank))}</strong>위</span>`;
  const gr = it.links && it.links.genrankEntity ? `<a class="pc-gr" href="${esc(it.links.genrankEntity)}" target="_blank" rel="noopener" title="GenRank.com 항목 원문">GenRank ${icon("arrowUpRight", "", 11)}</a>${it.links.genrankQuestion ? `<a class="pc-gr pc-gr-q" href="${esc(it.links.genrankQuestion)}" target="_blank" rel="noopener" title="GenRank.com 질문 원문">질문 ${icon("arrowUpRight", "", 11)}</a>` : ""}` : "";
  const rankLabel = (ctx === "ranking" || ctx === "rank4") && it.category && it.category.rank ? `GenRank ${esc(String(it.category.rank))}위` : "";
  const brandNoImg = isBrandEntry(it) && !img;
  const photoHtml = brandNoImg
    ? `<span class="pc-ph pc-ph-brand" aria-hidden="true">${icon("storefront", "pc-ph-ic", 26)}</span>`
    : cardPhoto(it, price, { imgCls: "sc-img pc-img", phCls: "sc-ph", monoCls: "sc-mono", icCls: "sc-ph-ic" });
  // v5.3 마스터 카드 C — 풀블리드 갤러리: 상단 스튜디오 포토 프레임(둥근 모서리 풀블리드) + 좌상단 북마크/순위 + 우상단 프로스트 점수 알약 · 하단 흰 도크(이름·가격)
  return `<${tag} ${attrs.join(" ")} data-mcard="c">
    <div class="pc-media mc-c-media">
      <a class="pc-thumb" href="${esc(href)}" aria-label="${esc(it.name)} 검증 결과 보기" tabindex="-1">${photoHtml}</a>
      ${corner}
      ${mcardScore(fs, { cls: "pc-score mc-c-score", dot: true })}
    </div>
    <div class="pc-body mc-c-dock">
      <h3 class="sc-name pc-name"><a href="${esc(href)}">${esc(it.name)}</a></h3>
      ${cardPriceLink(it, price, { cls: "sc-price pc-price", amountCls: "sc-amount pc-amount" })}
      <p class="sc-meta pc-meta"><span class="pc-ai">AI ${mentioned}/${of}</span>${radarDotHtml(it)}${rankLabel ? `<span class="pc-grrank">${rankLabel}</span>` : ""}${gr}</p>
    </div>
  </${tag}>`;
}

/** v5.2 메인 가로형 카드 — /ranking 1위 포디움 · /explore 이번 주 추천. 좌: 이름·점수 알약·가격·담기 / 우: 1:1 사진. */
function mainCardBody({ it, price, fs, kicker = "", sub = "", href = null, imgCls = "ex-reco-img", extraFoot = "" }) {
  const hrefUse = href || checkPath(it.slug);
  return `<div class="pc-main-copy">
      ${kicker ? `<p class="pc-main-kicker">${kicker}</p>` : ""}
      ${sub ? `<p class="pc-main-sub">${sub}</p>` : ""}
      <h3 class="pc-main-name"><a href="${esc(hrefUse)}" data-reco-name>${esc(it.name)}</a></h3>
      <p class="pc-main-meta">${scorePill(fs, { cls: "pc-pill" })}</p>
      <p class="pc-main-price" data-reco-price>${cardPriceLink(it, price, { cls: "pc-price pc-main-price-a", amountCls: "pc-amount" })}</p>
      <div class="pc-main-acts">${cartAddIconBtn(it, { cls: "pc-main-add" })}<a class="pc-main-more" href="${esc(hrefUse)}">상세 보기 ${icon("arrowRight", "", 13)}</a></div>
      ${extraFoot}
    </div>
    <a class="pc-main-media" href="${esc(hrefUse)}" aria-label="${esc(it.name)} 검증 결과 보기" tabindex="-1">${cardPhoto(it, price, { imgCls: imgCls, phCls: "pc-ph", monoCls: "pc-mono", icCls: "pc-ph-ic" })}</a>`;
}

function footer(snap, extra = "") {
  const m = snap.meta;
  return `<footer class="footer"><div class="wrap footer-in">
    <div class="footer-brand">
      <a class="brand brand-sm" href="/"><span class="brand-mark">${brandIcon(18)}</span><span class="brand-name">팩트쇼핑</span><span class="brand-en">FACT shopping</span></a>
      <p>광고가 아니라 AI 6곳의 합의와 인용 출처로 고르는 제품 검증. 최저가는 연결된 경우에만 표시합니다.</p>
    </div>
    <div class="footer-cols">
      <div><p class="f-h">둘러보기</p><a href="/">팩트쇼핑 홈</a><a href="/verify">제품 검증</a><a href="/explore">둘러보기</a><a href="/ranking">순위</a></div>
      <div><p class="f-h">도구 · 데이터</p><a href="/extension">크롬 확장 프로그램</a><a href="/about">데이터·방법론</a><a href="/sitemap.xml">사이트맵</a><p class="f-plain">출처: <a href="${SITE.grBase}" target="_blank" rel="noopener">GenRank.com</a></p><p class="f-plain">${esc(m.edition_label)}</p><p class="f-plain">방법론 v${esc(m.methodology_version)} · API ${esc(m.api_version)}</p></div>
    </div>
    <p class="footer-note">팩트쇼핑은 GenRank.com의 공식 앱이 아닌 별도 도구입니다. 모든 순위·인용은 GenRank.com API v2 실측값을 출처와 함께 인용합니다. 최저가·판매처·상품 이미지는 Serper.dev Google Shopping이 설정된 경우에만 표시하며(72시간 캐시), 설정되지 않았거나 결과가 없으면 숫자를 지어내지 않고 ‘가격 비교’ 링크만 보여 줍니다. 개인 기록(체크리스트)은 이 브라우저에만 저장됩니다.</p>
  </div>${extra || ""}</footer>`;
}

function layout({ snap, title, description, canonical, ogImage, ogType = "website", active, body, jsonLd = null, bodyClass = "", compactFooter = false, footerExtra = "" }) {
  const ld = jsonLd ? `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(/</g, "\\u003c")}</script>` : "";
  return `<!doctype html>
<html lang="ko" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(metaDesc(description))}">
<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="${esc(ogType)}">
<meta property="og:site_name" content="팩트쇼핑 (FACT shopping)">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(metaDesc(description))}">
<meta property="og:url" content="${esc(canonical)}">
<meta property="og:image" content="${esc(ogImage)}">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(metaDesc(description))}">
<meta name="twitter:image" content="${esc(ogImage)}">
<meta name="theme-color" content="#047857">
<script>try{document.documentElement.setAttribute("data-theme",localStorage.getItem("factbadge.theme")==="dark"?"dark":"light")}catch(e){}</script>
<script>try{var d=document.documentElement;if("IntersectionObserver" in window&&!(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches)){d.classList.add("fb-anim");setTimeout(function(){if(!window.__fbAnimReady)d.classList.remove("fb-anim")},2600)}}catch(e){}</script>
<link rel="icon" href="/favicon.svg?v=${ASSET_V}" type="image/svg+xml">
<link rel="preload" href="/vendor/fonts/PretendardVariable.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/styles.css?v=${ASSET_V}">
${ld}
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ""}>
<a class="skip" href="#main">본문으로 건너뛰기</a>
${topbar(active)}
<main id="main">${body}</main>
${compactFooter ? miniFooter(snap, footerExtra) : footer(snap, footerExtra)}
<script src="/app.js?v=${ASSET_V}" defer></script>
</body>
</html>`;
}

// v4.2: client hydration manifest (pending price/review names) — read by app.js.
// v5.0: also renders the status line that app.js fills when a slow price/review lookup takes > 1.5s.
export function hydrateScript(hydrate) {
  if (!hydrate) return "";
  const price = Array.isArray(hydrate.price) ? hydrate.price.filter(Boolean) : [];
  const reviews = Array.isArray(hydrate.reviews) ? hydrate.reviews.filter(Boolean) : [];
  if (!price.length && !reviews.length) return "";
  const json = JSON.stringify({ p: hydrate.page || "", price, reviews, v: 1 }).replace(/</g, "\\u003c");
  return `<p class="hydrate-status" data-hydrate-status role="status" aria-live="polite" hidden></p><script type="application/json" id="fb-hydrate">${json}</script>`;
}

// ---------- shared pieces ----------

export function searchForm(snap, { value = "", id = "q", placeholder = "제품명 · 스토어/유튜브/블로그 링크", button = "검증하기", quick = true } = {}) {
  const base = ["galaxy-s26-ultra", "airpods-pro-3", "torriden-serum", "shin-ramyun"];
  const extras = rankItems(snap, "all").items.filter((it) => !base.includes(it.slug)).slice(0, 2).map((it) => it.slug);
  const popular = [...base, ...extras].map((s) => getItem(snap, s)).filter((it) => it && it.kind === "product");
  const chips = popular.map((it) => `<a class="chip" href="${esc(checkPath(it.slug))}">${esc(it.name)}</a>`).join("");
  return `<form class="search" action="/check" method="get" role="search" data-search-form>
    <label class="sr-only" for="${id}">${esc(placeholder)}</label>
    <span class="search-ic">${icon("search", "", 19)}</span>
    <input id="${id}" name="q" type="search" inputmode="search" autocomplete="off" enterkeyhint="search" placeholder="${esc(placeholder)}" value="${esc(value)}" required maxlength="400">
    <button class="btn btn-ok" type="submit">${esc(button)}</button>
  </form>
  ${quick ? `<div class="quick" aria-label="많이 찾는 제품"><span class="quick-label">많이 찾는 제품</span>${chips}</div>` : ""}`;
}

export const BANNER_DISMISS_KEY = "factbadge.dismissed-week.v1";

export function banner(freshness, simQuery = "") {
  if (!freshness) return "";
  if (!freshness.stale && !freshness.newer) return "";
  const isWarn = freshness.stale;
  const ico = isWarn ? icon("alert", "", 17) : icon("info", "", 17);
  const clear = freshness.simulated && simQuery ? ` <a class="banner-link" href="?">시뮬레이션 끄기</a>` : "";
  // v5.3: 배너 우측 × 닫기 — 해당 완료 주차를 localStorage에 기억해 새 주차가 오기 전엔 다시 안 뜨게 합니다.
  const weekKey = String(freshness.week || (freshness.newer ? freshness.week : "") || "");
  const close = `<button class="banner-x" type="button" data-banner-dismiss aria-label="안내 배너 닫기" title="이 주차 안내 다시 보지 않기">${icon("close", "", 15)}</button>`;
  return `<div class="wrap banner-wrap" data-banner-wrap data-banner-week="${esc(weekKey)}"><div class="banner ${isWarn ? "banner-warn" : "banner-info"}" role="status" data-fallback-banner data-banner-week="${esc(weekKey)}">${ico}<span class="banner-txt">${esc(freshness.message || "")}${clear}</span>${close}</div></div><script>try{var w=document.currentScript.previousElementSibling;if(w&&w.getAttribute("data-banner-week")&&localStorage.getItem("${BANNER_DISMISS_KEY}")===w.getAttribute("data-banner-week"))w.hidden=true;}catch(e){}</script>`;
}

// Price / info slots -------------------------------------------------------

function priceEntry(prices, name) {
  // v5.2: 캐시(KV/Cache API)가 비어 있어도 정적 사진 폴백 맵(src/images-fallback.json)의 상품 사진을 붙여 줍니다.
  let e = prices && prices[name];
  if (!e) e = { configured: false, matched: false, query: name, links: priceLinks(name) };
  if (!e.image) {
    const fb = fallbackImage(name);
    if (fb) e = { ...e, image: fb, imageFallback: true };
  }
  return e;
}

function priceErrorLabel(p) {
  const e = String(p.error || "");
  if (e === "timeout") return "가격 응답 지연 · 링크로 대체";
  if (e === "network") return "가격 서비스 연결 실패 · 링크로 대체";
  if (e === "HTTP 429") return "가격 요청 한도 초과 · 링크로 대체";
  if (/^HTTP 5/.test(e)) return "가격 서비스 오류 · 링크로 대체";
  if (/^HTTP (401|403)/.test(e)) return "가격 인증 오류 · 링크로 대체";
  if (e === "parse") return "가격 응답 해석 실패 · 링크로 대체";
  return "가격 조회 실패 · 링크로 대체";
}

function priceMetaLine(p) {
  const bits = [];
  if (p.rating) bits.push(`평점 ${Number(p.rating).toFixed(1)}${p.ratingCount ? ` (리뷰 ${Number(p.ratingCount).toLocaleString("ko-KR")})` : ""}`);
  if (p.delivery) bits.push(String(p.delivery));
  return bits.length ? `<span class="ps-rating">${esc(bits.join(" · "))}</span>` : "";
}

export function priceSlot(price, { size = "" } = {}) {
  const p = price || {};
  const links = p.links || priceLinks(p.query || "");
  if (p.configured && p.matched && p.amount) {
    const amount = formatWon(p.amount) || p.amountText || "";
    const alts = (p.alternates || []).filter((a) => a && a.mall && a.price).slice(0, 3);
    const sub = alts.length
      ? `${p.mall || "Google Shopping"} · 다른 판매처 ${alts.length}곳`
      : `${p.mall || "Google Shopping"}`;
    const altLine = alts.length
      ? `<span class="ps-alt ps-alts">${alts.map((a) => `<a href="${esc(a.link || links.naver)}" target="_blank" rel="noopener" title="${esc(a.title || a.mall)} ${esc(a.priceText || formatWon(a.price) || "")}">${esc(a.mall)} ${esc(a.priceText || formatWon(a.price) || "")}</a>`).join(" · ")}</span>`
      : `<span class="ps-alt"><a href="${esc(links.naver)}" target="_blank" rel="noopener">네이버 쇼핑</a> · <a href="${esc(links.danawa)}" target="_blank" rel="noopener">다나와</a></span>`;
    return `<div class="price-slot price-live ${size}" data-slot="price" data-price="live" data-price-amount="${esc(p.amount)}">
      <a class="ps-link" href="${esc(p.link || links.naver)}" target="_blank" rel="noopener">
        <span class="ps-head"><span class="ps-kicker">${icon("tag", "", 12)} 최저가</span>${icon("arrowUpRight", "", 13)}</span>
        <strong class="ps-amount">${esc(amount)}</strong>
        <span class="ps-mall">${esc(sub)}</span>
        ${priceMetaLine(p)}
      </a>
      ${altLine}
    </div>`;
  }
  const noteLine = p.error ? `<span class="ps-note">${esc(priceErrorLabel(p))}</span>` : "";
  return `<div class="price-slot price-compare ${size}" data-slot="price" data-price="compare" data-price-q="${esc(p.query || "")}"${p.error ? ` data-price-error="${esc(p.error)}"` : ""}>
    <a class="ps-link" href="${esc(links.naver)}" target="_blank" rel="noopener" title="네이버 쇼핑에서 정확한 상품명으로 최저가 확인">
      <span class="ps-head"><span class="ps-kicker">${icon("tag", "", 12)} 가격</span>${icon("arrowUpRight", "", 13)}</span>
      <strong class="ps-amount">가격 비교</strong>
    </a>
    <span class="ps-alt"><a href="${esc(links.naver)}" target="_blank" rel="noopener">네이버 쇼핑</a> · <a href="${esc(links.danawa)}" target="_blank" rel="noopener">다나와</a></span>
    ${noteLine}
  </div>`;
}

// ---------- 팩트 점수 (100점 만점) ----------

function factScoreBlock(fs) {
  if (!fs || fs.score === null || fs.score === undefined) return "";
  const prov = !!fs.provisional;
  const parts = FACT_SCORE_PART_ORDER.map((k) => {
    const p = fs.parts[k];
    const pctW = p.measured && p.max ? Math.round((Number(p.score) / p.max) * 100) : 0;
    return `<li class="fs-part${p.measured ? "" : " is-off"}" data-fs-part="${k}" data-fs-score="${p.score === null || p.score === undefined ? "" : esc(String(p.score))}" data-fs-max="${p.max}" data-fs-measured="${p.measured ? "1" : "0"}">
      <span class="fs-part-head"><span class="fs-part-label">${esc(p.label)}</span><span class="fs-part-val">${p.measured ? `${esc(String(p.score))}<small>/${p.max}</small>` : `미측정<small>/${p.max}</small>`}</span></span>
      <span class="fs-bar" aria-hidden="true"><i style="width:${pctW}%"></i></span>
      <span class="fs-part-detail">${esc(p.detail)}</span>
    </li>`;
  }).join("");
  return `<div class="fact-score" data-fact-score data-fact-score-value="${esc(String(fs.score))}" data-fact-provisional="${prov ? "1" : "0"}" data-fact-measured-max="${fs.measuredMax}" data-fact-version="${esc(fs.version)}" aria-label="팩트 점수 ${esc(String(fs.score))}점">
    <div class="fs-head">
      <p class="kicker">팩트 점수 <span class="fs-ver">v${esc(fs.version)}</span></p>
      <p class="fs-total"><strong class="fs-score">${esc(String(fs.score))}</strong><span class="fs-of">/${FACT_SCORE_TOTAL}</span>${prov ? `<span class="fs-prov" title="측정 가능한 항목만으로 100점 환산한 잠정 점수">잠정</span>` : ""}<span class="fs-band">${esc(fs.band.label)}</span></p>
      <p class="fs-basis">${esc(fs.basis)}</p>
    </div>
    <ul class="fs-parts">${parts}</ul>
  </div>`;
}

function factScoreChip(fs, opts = {}) {
  if (!fs || fs.score === null || fs.score === undefined) return "";
  const compact = !!opts.compact;
  return `<span class="fs-chip${fs.provisional ? " is-prov" : ""}" data-fact-score-chip data-fact-score-value="${esc(String(fs.score))}" data-fact-provisional="${fs.provisional ? "1" : "0"}" title="${esc(fs.basis)}">${compact ? "팩트" : "팩트 점수"} <strong>${esc(String(fs.score))}</strong>${compact ? "" : (fs.provisional ? " 잠정" : "")}</span>`;
}

function nonPriceSlot(it) {
  if (it.kind === "place") {
    return `<a class="info-slot" href="${esc(mapSearchUrl(it.name))}" target="_blank" rel="noopener" data-slot="map">${icon("mapPin", "", 14)}<span>지도에서 보기</span>${icon("arrowUpRight", "", 12)}</a>`;
  }
  if (it.kind === "platform") {
    const web = it.website ? String(it.website).replace(/^https?:\/\//, "") : "";
    const href = web ? `https://${web}` : `https://search.naver.com/search.naver?query=${encodeURIComponent(it.name)}`;
    return `<a class="info-slot" href="${esc(href)}" target="_blank" rel="noopener" data-slot="site">${icon("store", "", 14)}<span>서비스 보기</span>${icon("arrowUpRight", "", 12)}</a>`;
  }
  return `<a class="info-slot" href="https://search.naver.com/search.naver?query=${encodeURIComponent(it.name)}" target="_blank" rel="noopener" data-slot="search">${icon("search", "", 14)}<span>네이버에서 보기</span>${icon("arrowUpRight", "", 12)}</a>`;
}

// v4.2: pure brand entries (이케아 · 나이키 · 한샘 …) are not a single product — never show a single “lowest price”.
// Instead: an honest brand slot linking to official-mall / representative-product searches.
export function brandSlot(name, { size = "" } = {}) {
  const nm = String(name || "").trim();
  const links = brandLinks(nm);
  return `<div class="price-slot price-brand ${size}" data-slot="price" data-price="brand" data-brand-q="${esc(nm)}">
    <a class="ps-link" href="${esc(links.naver)}" target="_blank" rel="noopener" title="네이버 쇼핑에서 ${esc(nm)} 공식몰·대표 제품 찾기">
      <span class="ps-head"><span class="ps-kicker">${icon("tag", "", 12)} 브랜드</span>${icon("arrowUpRight", "", 13)}</span>
      <strong class="ps-amount">대표 제품 보기</strong>
      <span class="ps-mall">공식몰 · 네이버 쇼핑</span>
    </a>
    <span class="ps-alt"><a href="${esc(links.naver)}" target="_blank" rel="noopener">네이버 쇼핑</a> · <a href="${esc(links.danawa)}" target="_blank" rel="noopener">다나와</a></span>
  </div>`;
}

export function slotFor(item, prices, { size = "" } = {}) {
  if (!item) return "";
  if (item.kind === "product") {
    if (isBrandEntry(item)) return brandSlot(item.name, { size });
    return priceSlot(priceEntry(prices, item.name), { size });
  }
  return nonPriceSlot(item);
}

function consensusPill(it) {
  const cs = it.consensus || {};
  const of = cs.of || 6;
  const m = cs.mentioned ?? 0;
  const mean = cs.meanRank !== null && cs.meanRank !== undefined ? ` · 평균 ${cs.meanRank}위` : "";
  const dots = Array.from({ length: of }, (_, i) => `<i${i < m ? ' class="on"' : ""}></i>`).join("");
  return `<span class="cons-pill"><span class="cons-dots" aria-hidden="true">${dots}</span><span class="cons-txt">AI ${of}곳 중 ${m}곳 언급${mean}</span></span>`;
}

function itemCard(it, prices, { rank, snap = null } = {}) {
  const rtag = radarTagHtml(it);
  return `<article class="item-card" data-item="${esc(it.slug)}" data-kind="${esc(it.kind)}">
    <div class="ic-top">
      ${rank ? `<span class="ic-rank">${rank}위</span>` : ""}
      <span class="ic-cat">${esc(KIND_LABEL[it.kind] || "제품")} · ${esc(it.category?.name || "")}</span>
    </div>
    <h3 class="ic-name"><a class="ic-link" href="${esc(checkPath(it.slug))}">${esc(it.name)}</a></h3>
    ${rtag ? `<div class="ic-tag-row">${rtag}</div>` : ""}
    <div class="ic-cons">${consensusPill(it)}</div>
    <div class="ic-foot">
      ${slotFor(it, prices, { size: "ps-sm" })}
      <a class="ic-go" href="${esc(checkPath(it.slug))}" aria-label="${esc(it.name)} 검증 결과 보기">검증 ${icon("arrowRight", "", 13)}</a>
    </div>
    ${snap ? gnSrc(snap, it, { kinds: "eqc", cls: "gn-src-sm" }) : ""}
  </article>`;
}

function widgetRankList(items, prices) {
  return `<ol class="wrank">${items.map((it, i) => {
    const cs = it.consensus || {};
    return `<li class="wrank-row" data-item="${esc(it.slug)}">
      <span class="wrank-n">${i + 1}</span>
      <div class="wrank-body">
        <a class="wrank-name" href="${esc(checkPath(it.slug))}">${esc(it.name)}</a>
        <span class="wrank-cons">AI ${cs.of || 6}곳 가운데 ${cs.mentioned ?? 0}곳 언급 · 평균 ${cs.meanRank ?? "-"}위</span>
      </div>
      ${slotFor(it, prices, { size: "ps-xs" })}
    </li>`;
  }).join("")}</ol>`;
}

function widgetExplore(it, prices) {
  if (!it) return "";
  return `<article class="wexplore" data-item="${esc(it.slug)}">
    <div class="wexplore-top"><span class="wexplore-rank">${icon("trophy", "", 13)} 1위</span><span class="ic-cat">${esc(it.category?.name || "")}</span></div>
    <h3 class="wexplore-name"><a href="${esc(checkPath(it.slug))}">${esc(it.name)}</a></h3>
    <div class="ic-cons">${consensusPill(it)}</div>
    <div class="wexplore-foot">${slotFor(it, prices, { size: "ps-sm" })}<a class="ic-go" href="${esc(checkPath(it.slug))}">검증 ${icon("arrowRight", "", 13)}</a></div>
  </article>`;
}

/** v5.3: /verify 오늘의 비교 — 도전/맞대결 알약 · AI 언급 줄 · 판매처/리뷰 목록 없이 팩트 점수와 최저가만. */
function duelHtml(duel, prices, snap = null) {
  const { a, b } = duel;
  const catKey = (a.category && a.category.key) || "all";
  const peers = snap ? rankItems(snap, catKey).items : [a, b];
  const side = (it) => {
    const fs = factScoreForItem(it, prices, peers);
    const sc = scoreShown(fs);
    const price = priceEntry(prices, it.name);
    const live = !!(price.configured && price.matched && price.amount);
    const links = price.links || priceLinks(it.name);
    let priceHtml;
    if (isBrandEntry(it)) {
      priceHtml = `<a class="duel-price is-compare" data-slot="price" data-price="brand" href="${esc(brandLinks(it.name).naver)}" target="_blank" rel="noopener">대표 제품 보기</a>`;
    } else if (live) {
      priceHtml = `<a class="duel-price is-live" data-slot="price" data-price="live" data-price-q="${esc(it.name)}" data-price-amount="${esc(String(price.amount))}" href="${esc(price.link || links.naver)}" target="_blank" rel="noopener" title="${esc(`${formatWon(price.amount) || ""} · ${price.mall || "Google Shopping"}`)}"><strong>${esc(formatWon(price.amount) || price.amountText || "")}</strong></a>`;
    } else {
      priceHtml = `<a class="duel-price is-compare" data-slot="price" data-price="compare" data-price-q="${esc(it.name)}" href="${esc(links.naver)}" target="_blank" rel="noopener">가격 비교</a>`;
    }
    return `<div class="duel-side" data-duel-side="${esc(it.slug)}">
      <a class="duel-name" href="${esc(checkPath(it.slug))}">${esc(it.name)}</a>
      <span class="duel-meta">${esc(it.category?.name || "")}${it.category?.rank ? ` · ${it.category.rank}위` : ""}</span>
      <span class="duel-cons duel-fs" data-fact-score-chip data-fact-score-value="${sc.exact === null ? "" : esc(String(sc.exact))}" data-fact-provisional="${fs && fs.provisional ? "1" : "0"}">팩트 점수 <strong>${sc.text === null ? "-" : esc(sc.text)}</strong>점</span>
      <span class="duel-slot">${priceHtml}</span>
    </div>`;
  };
  return `<div class="duel" data-duel="${esc(a.slug)}-${esc(b.slug)}">
    ${side(a)}
    <span class="duel-vs" aria-hidden="true">VS</span>
    ${side(b)}
  </div>${snap ? gnSrc(snap, a, { kinds: "eqc", cls: "gn-src-sm" }) + gnSrc(snap, b, { kinds: "eqc", cls: "gn-src-sm" }) : ""}`;
}

function rankRow(it, prices, rank, peers = [], snap = null) {
  const cs = it.consensus || {};
  const cat = it.category || {};
  const fs = factScoreForItem(it, prices, peers);
  const sig = entityRadarTag(it);
  // v5.3: 레이더 태그는 메타 줄 안쪽에 작게(순위 숫자·점수 알약과 절대 겹치지 않음). 출처 줄은 제거.
  const radarInline = sig
    ? `<span class="pc-radar rr-radar-inline" data-radar-tag="${esc(sig.kind)}" data-radar-level="${esc(sig.level)}" title="${esc(sig.headline)}"><i aria-hidden="true"></i>${esc(sig.shortLabel)}</span>`
    : "";
  const price = priceEntry(prices, it.name);
  const brandNoImg = isBrandEntry(it) && !priceImage(price);
  const href = checkPath(it.slug);
  const mediaHtml = brandNoImg
    ? `<span class="rr-media mc-b-media rr-brand-tile" aria-hidden="true">${icon("storefront", "", 24)}</span>`
    : `<a class="rr-media mc-b-media" href="${esc(href)}" tabindex="-1" aria-hidden="true">${cardPhoto(it, price, { imgCls: "rr-img", phCls: "pc-ph", monoCls: "pc-mono", icCls: "pc-ph-ic" })}</a>`;
  // v5.3 마스터 카드 B — /ranking 4위 이하: 순위 배지 + 좌측(이름·메타·에메랄드 점수·큰 가격·북마크) / 우측 40% 썸네일
  return `<li class="rank-row mc-b" data-item="${esc(it.slug)}" data-mcard="b" data-thumb="${priceImage(price) ? "live" : (brandNoImg ? "brand" : "placeholder")}">
    <span class="rr-rank" title="AI 6곳 합의 순위"><span class="rr-rank-n">${rank}</span><span class="rr-rank-l">AI 합의</span></span>
    <div class="rr-body mc-b-copy">
      <a class="rr-name" href="${esc(href)}">${esc(it.name)}</a>
      <span class="rr-meta"><strong class="rr-ai">AI 합의 ${rank}위</strong> · AI ${cs.of || 6}곳 중 ${cs.mentioned ?? 0}곳 언급${cs.meanRank !== null && cs.meanRank !== undefined ? ` · 평균 ${cs.meanRank}위` : ""}${cat.rank ? ` · GenRank ${esc(cat.name || "카테고리")} ${esc(String(cat.rank))}위/${esc(String(cat.total ?? "-"))}` : ""}${radarInline}</span>
      <span class="rr-row"><span class="rr-score" data-rr-score>${mcardScore(fs, { cls: "mc-b-score" })}</span><span class="rr-price mc-b-price">${cardPriceLink(it, price, { cls: "pc-price mc-price", amountCls: "pc-amount" })}</span></span>
      <span class="rr-src">${gnItemLinks(it, { cls: "pc-gr rr-gr" })}</span>
      <span class="rr-acts">${cartAddIconBtn(it, { cls: "mc-b-add rr-add" })}</span>
    </div>
    ${mediaHtml}
  </li>`;
}

// v5.2: /ranking 시상대 — 1위는 항상 가장 높고 큰 가로형 메인 카드(좌: 이름·점수·가격·담기 / 우: 1:1 사진),
// 2·3위는 세로형 미니 카드. 그리드 2행 배치(1위가 두 행을 차지)로 어떤 내용 길이에서도 1위가 제일 높습니다.
function podiumHtml(items, prices, snap = null) {
  const top = items.slice(0, 3);
  const rest = items.slice(3);
  const order = [top[1], top[0], top[2]].filter(Boolean); // DOM order: 2위 · 1위 · 3위
  const cards = order.map((it) => {
    const rank = top.indexOf(it) + 1;
    if (rank !== 1) {
      // miniCard 가 ctx=ranking 에서 data-podium-rank·data-podium-mini 를 이미 붙입니다.
      return miniCard(it, prices, { ctx: "ranking", rank, peers: items, snap, tag: "li" });
    }
    const price = priceEntry(prices, it.name);
    const fs = factScoreForItem(it, prices, items);
    const cat = it.category || {};
    const brandNoImg = isBrandEntry(it) && !priceImage(price);
    const mediaHtml = brandNoImg
      ? `<span class="podium-main-media podium-brand-tile mc-b-media pc-main-media" aria-hidden="true">${icon("storefront", "", 34)}</span>`
      : `<a class="podium-main-media mc-b-media pc-main-media" href="${esc(checkPath(it.slug))}" aria-label="${esc(it.name)} 검증 결과 보기" tabindex="-1">${cardPhoto(it, price, { imgCls: "podium-img", phCls: "pc-ph", monoCls: "pc-mono", icCls: "pc-ph-ic" })}</a>`;
    // v5.3 마스터 카드 B — /ranking 1위 포디움: 좌측 이름·에메랄드 점수 알약·큰 가격·북마크(·레이더 태그) / 우측 40% 썸네일
    return `<li class="podium-card podium-1 h52-main-card pcard-main mc-b-widget" data-podium-rank="1" data-mcard="b" data-item="${esc(it.slug)}" data-thumb="${priceImage(price) ? "live" : (brandNoImg ? "brand" : "placeholder")}" data-fb-reveal>
      <div class="podium-main pc-main mc-b-grid">
        <div class="pc-main-copy mc-b-copy">
          <p class="podium-kicker"><span class="podium-badge" title="AI 6곳 합의 순위">AI 합의 1위</span><span class="podium-gr" title="GenRank 원본 카테고리 순위">GenRank ${esc(String(cat.rank ?? "-"))}위${cat.total ? `/${esc(String(cat.total))}` : ""}</span>${cat.name ? `<span class="podium-cat">${esc(cat.name)}</span>` : ""}</p>
          <h3 class="podium-name pc-main-name"><a href="${esc(checkPath(it.slug))}">${esc(it.name)}</a></h3>
          <p class="podium-main-meta">${mcardScore(fs, { cls: "mc-b-score" })}</p>
          <p class="podium-price mc-b-price">${cardPriceLink(it, price, { cls: "pc-price mc-price", amountCls: "pc-amount" })}</p>
          <p class="podium-src">${gnItemLinks(it, { cls: "pc-gr podium-gr-link" })}</p>
          <div class="podium-acts">${cartAddIconBtn(it, { cls: "mc-b-add pc-main-add" })}${radarTagHtml(it, { cls: "podium-radar" })}<a class="podium-go" href="${esc(checkPath(it.slug))}">검증 결과 보기 ${icon("arrowRight", "", 13)}</a></div>
        </div>
        ${mediaHtml}
      </div>
    </li>`;
  }).join("");
  const restRows = rest.map((it, i) => rankRow(it, prices, top.length + i + 1, items, snap)).join("");
  return `<ol class="podium" aria-label="상위 3위 시상대">${cards}</ol>${restRows ? `<div class="rank-rest"><h3 class="rank-rest-h">4위 이하 · AI 6곳 합의 순위</h3><ol class="rank-list">${restRows}</ol></div>` : ""}`;
}

// ---------- verdict pieces ----------

function deltaEl(delta) {
  const d = deltaText(delta);
  const ico = d.cls === "up" ? icon("up", "", 14) : d.cls === "down" ? icon("down", "", 14) : icon("minus", "", 14);
  const text = d.cls === "flat" && d.text === "신규" ? "이번 주 신규" : d.text.replace(/^[▲▼]\s*/, "");
  return `<span class="delta delta-${d.cls}">${ico}${esc(text)}</span>`;
}

function modelRows(consensus) {
  if (!consensus || !Array.isArray(consensus.models) || !consensus.models.length) return "";
  const rows = consensus.models.map((m) => {
    const none = m.rank === null || m.rank === undefined;
    return `<li class="model-row${none ? " is-none" : ""}"><span class="m-name">${esc(m.name)}<em>${esc(m.provider || "")}</em></span><span class="m-rank">${none ? "언급 없음" : m.rank === 1 ? "1위" : `${m.rank}위`}</span></li>`;
  }).join("");
  return `<ul class="models" aria-label="AI 6곳별 순위">${rows}</ul>`;
}

function citationLine(p) {
  const c = p.citation;
  if (c) {
    return `<p class="kicker">인용 출처 1줄</p>
      <a class="cite-main" href="${esc(c.url)}" target="_blank" rel="noopener"><span class="cite-domain">${esc(c.domain)}</span><span class="cite-title">${esc(c.title && c.title !== c.domain ? c.title : "AI 답변이 인용한 페이지")}</span>${icon("external", "", 15)}</a>
      <p class="cite-sub">${esc(c.model || "AI")} 답변${c.modelRank ? `의 ${c.modelRank}위 항목` : ""}이 이 페이지를 근거로 인용했어요.</p>`;
  }
  if (p.sources && p.sources.length) {
    const s = p.sources[0];
    return `<p class="kicker">인용 출처 1줄</p>
      <a class="cite-main" href="https://${esc(s.domain)}" target="_blank" rel="noopener"><span class="cite-domain">${esc(s.domain)}</span><span class="cite-title">AI 답변 ${s.answers || 0}건이 인용한 도메인 ${icon("external", "", 15)}</span></a>
      <p class="cite-sub">답변별 인용 URL이 이번 호출에 포함되지 않아 인용 도메인으로 표시했어요.</p>`;
  }
  return `<p class="kicker">인용 출처 1줄</p><p class="cite-empty">이 항목이 상위에 오른 답변에서 인용 URL을 찾지 못했어요.</p>`;
}

function citationsMore(p) {
  const rest = (p.citations || []).slice(1);
  if (!rest.length) return "";
  const rows = rest.map((c) => `<li><a href="${esc(c.url)}" target="_blank" rel="noopener"><span class="cite-domain">${esc(c.domain)}</span><span class="cite-title">${esc(c.title || c.domain)}</span>${icon("external", "", 14)}</a><span class="cite-by">${esc(c.model || "")}${c.modelRank ? ` · ${c.modelRank}위` : ""}</span></li>`).join("");
  return `<details class="more"><summary>인용 출처 더 보기 <span>${(p.citations || []).length}건</span></summary><ul class="cite-list">${rows}</ul></details>`;
}

function sourcesLine(p) {
  if (!p.sources || !p.sources.length) return "";
  const chips = p.sources.map((s) => `<span class="src-chip"><span>${esc(s.domain)}</span><em>${s.answers || 0}건</em></span>`).join("");
  return `<div class="sources"><p class="kicker">AI 답변들이 많이 인용한 도메인</p><div class="src-chips">${chips}</div></div>`;
}

function sourceLine(p) {
  const links = [];
  if (p.links?.genrankEntity) links.push(`<a href="${esc(p.links.genrankEntity)}" target="_blank" rel="noopener">GenRank 항목 ${icon("arrowUpRight", "", 13)}</a>`);
  if (p.links?.genrankQuestion) links.push(`<a href="${esc(p.links.genrankQuestion)}" target="_blank" rel="noopener">질문 원문 ${icon("arrowUpRight", "", 13)}</a>`);
  if (p.links?.genrankCategory) links.push(`<a href="${esc(p.links.genrankCategory)}" target="_blank" rel="noopener">카테고리 원문 ${icon("arrowUpRight", "", 13)}</a>`);
  const wk = p.weekLabel || "";
  return `<div class="source-line"><div class="source-left"><span class="src-badge">출처: GenRank.com${wk ? ` · ${esc(wk)}` : ""}</span><span class="src-meta">${esc(p.editionLabel || "")}${p.methodologyVersion ? ` · 방법론 v${esc(p.methodologyVersion)}` : ""}${p.stale ? " · 폴백 스냅샷" : ""}</span></div><div class="source-links">${links.join("")}</div></div>`;
}

export function verdictCard(p) {
  const c = p.category || {};
  const cs = p.consensus;
  const q = p.question;
  const qMeta = q ? `<p class="verdict-q"><span class="q-ic">${icon("quote", "", 18)}</span><span class="q-text">“${esc(q.text)}”</span><span class="q-meta">최근 4주 답변${q.inclusionRate4w !== null && q.inclusionRate4w !== undefined ? ` · 포함률 ${pct(q.inclusionRate4w)}%` : ""}${q.meanRank ? ` · 평균 ${q.meanRank}위` : ""}</span></p>` : "";
  const consensusBlock = cs ? `
      <div class="verdict-consensus">
        <p class="kicker">AI 6곳 합의</p>
        <p class="consensus-line"><strong>${cs.mentioned}곳</strong>이 답에 넣음${cs.meanRank ? ` <span>· 평균 ${cs.meanRank}위</span>` : ""}${cs.rank1 !== null && cs.rank1 !== undefined && cs.rank1 > 0 ? ` <span>· 1순위 ${cs.rank1}곳</span>` : ""}</p>
        ${modelRows(cs)}
      </div>` : `<div class="verdict-consensus"><p class="kicker">AI 6곳 합의</p><p class="consensus-line consensus-empty">이번 호출에서 6곳 답변 데이터를 불러오지 못했어요.</p></div>`;
  return `<article class="verdict" data-result data-fb-reveal>
    <div class="verdict-top">
      <div class="verdict-rank">
        <p class="kicker">GenRank 카테고리 순위 · ${esc(c.name || "")}</p>
        <p class="rank-line"><span class="rank-num">${esc(c.rank)}</span><span class="rank-of"><strong>위</strong> / ${esc(c.total)}개 중</span></p>
        <p class="rank-delta">${deltaEl(p.delta)}${p.prevRank !== null && p.prevRank !== undefined ? `<span class="prev">지난주 ${esc(p.prevRank)}위</span>` : ""}</p>
        ${p.trend && p.trend.length >= 2 ? `<p class="rank-trend">최근 4주 ${p.trend.map((x) => `${esc(x.rank)}위`).join(" → ")}</p>` : ""}
      </div>
      ${consensusBlock}
    </div>
    ${qMeta}
    <div class="cite-block">${citationLine(p)}${citationsMore(p)}</div>
    ${sourcesLine(p)}
    ${sourceLine(p)}
  </article>`;
}

// ---------- v4.6: SVG line/area chart (real GenRank rank history · observed price trend) ----------
let _pdpChartSeq = 0;

// Smooth cubic path through [x, y] points (Catmull-Rom → Bézier). 2 points → straight line.
function pdpSmoothPath(pts) {
  if (!pts || !pts.length) return "";
  if (pts.length === 1) return `M ${pts[0][0]} ${pts[0][1]}`;
  if (pts.length === 2) return `M ${pts[0][0]} ${pts[0][1]} L ${pts[1][0]} ${pts[1][1]}`;
  let d = `M ${pts[0][0]} ${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${p2[0]} ${p2[1]}`;
  }
  return d;
}

// Crisp editorial line/area graph. Geometry lives in a stretched SVG (vector-effect keeps the stroke
// crisp); dots and axis labels are HTML so they never distort on mobile. Honesty: one real point only →
// flat baseline marker + "관측 시작 · 추후 누적 시 추이 표시" note (never invented history).
function pdpLineChart({ points = [], kind = "rank", ariaLabel = "", note = "", baselineNote = "", emptyText = "" } = {}) {
  const list = (points || [])
    .map((q) => ({ x: q && q.x != null ? String(q.x) : "", y: Number(q && q.y), yText: q && q.yText ? String(q.yText) : "" }))
    .filter((q) => Number.isFinite(q.y));
  if (!list.length) {
    return `<div class="pdp-chart is-empty" data-pdp-chart="${esc(kind)}"><p class="pdp-chart-empty">${esc(emptyText || "표시할 추이 데이터가 아직 없어요.")}</p></div>`;
  }
  _pdpChartSeq += 1;
  const gid = `pdpArea${_pdpChartSeq}`;
  const VB_W = 600, VB_H = 200, TOP = 18, BOTTOM = 182;
  const ys = list.map((q) => q.y);
  const lo = Math.min(...ys), hi = Math.max(...ys);
  const flat = lo === hi;
  const fmtY = (v) => (kind === "price" ? (formatWon(v) || String(v)) : `${v}위`);
  let coords = [];
  let isBaseline = false;
  if (list.length === 1) {
    isBaseline = true;
    const y0 = (TOP + BOTTOM) / 2;
    coords = [{ x: 14, y: y0 }, { x: VB_W - 12, y: y0 }];
  } else if (flat) {
    const y0 = (TOP + BOTTOM) / 2;
    coords = list.map((q, i) => ({ x: Number((16 + (i * (VB_W - 32)) / (list.length - 1)).toFixed(1)), y: y0 }));
  } else {
    const span = hi - lo || 1;
    coords = list.map((q, i) => {
      const x = 16 + (i * (VB_W - 32)) / (list.length - 1);
      const ratio = kind === "rank" ? (q.y - lo) / span : (hi - q.y) / span;
      const y = TOP + ratio * (BOTTOM - TOP);
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
    });
  }
  const lineD = pdpSmoothPath(coords.map((c) => [c.x, c.y]));
  const first = coords[0], last = coords[coords.length - 1];
  const areaD = isBaseline ? "" : `${lineD} L ${last.x} ${BOTTOM} L ${first.x} ${BOTTOM} Z`;
  const dots = coords.map((c, i) => {
    const isNow = i === coords.length - 1;
    const meta = list[Math.min(i, list.length - 1)];
    return `<span class="pdp-dot${isNow ? " is-now" : ""}" style="left:${((c.x / VB_W) * 100).toFixed(2)}%;top:${((c.y / VB_H) * 100).toFixed(2)}%;--i:${i}"${meta && meta.yText ? ` title="${esc(meta.yText)}"` : ""}></span>`;
  }).join("");
  const yTop = kind === "price" ? fmtY(hi) : fmtY(lo);
  const yBottom = kind === "price" ? fmtY(lo) : fmtY(hi);
  const xLabels = (isBaseline ? [list[0].x] : list.map((q) => q.x)).map((l) => `<span>${esc(l)}</span>`).join("");
  const midY = (TOP + BOTTOM) / 2;
  const grid = `<line class="pdp-grid" x1="0" x2="${VB_W}" y1="${TOP}" y2="${TOP}"/><line class="pdp-grid" x1="0" x2="${VB_W}" y1="${midY}" y2="${midY}"/><line class="pdp-grid pdp-grid-base" x1="0" x2="${VB_W}" y1="${BOTTOM}" y2="${BOTTOM}"/>`;
  const footNote = isBaseline ? baselineNote : note;
  return `<div class="pdp-chart${isBaseline ? " is-baseline" : ""}" data-pdp-chart="${esc(kind)}" data-pdp-chart-points="${isBaseline ? 1 : list.length}" role="img" aria-label="${esc(ariaLabel || "")}">
    <div class="pdp-chart-frame">
      <div class="pdp-chart-y" aria-hidden="true"><span>${esc(yTop)}</span><span>${esc(yBottom)}</span></div>
      <div class="pdp-chart-canvas">
        <svg class="pdp-chart-svg" viewBox="0 0 ${VB_W} ${VB_H}" preserveAspectRatio="none" focusable="false" aria-hidden="true">
          <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop class="pdp-chart-stop-a" offset="0"/><stop class="pdp-chart-stop-b" offset="1"/></linearGradient></defs>
          ${grid}
          ${areaD ? `<path class="pdp-chart-area" d="${areaD}" fill="url(#${gid})"/>` : ""}
          <path class="pdp-chart-line${isBaseline ? " is-baseline" : ""}" d="${lineD}"/>
        </svg>
        ${dots}
      </div>
    </div>
    <div class="pdp-chart-x" aria-hidden="true">${xLabels}</div>
    ${footNote ? `<p class="pdp-chart-note">${icon(isBaseline ? "clock" : "chart", "", 14)}<span>${esc(footNote)}</span></p>` : ""}
  </div>`;
}

function trendPanel(p) {
  const t = (p.trend || []).filter((x) => x && Number.isFinite(Number(x.rank)) && Number(x.rank) > 0).slice(-4);
  if (t.length < 2) return "";
  const points = t.map((x) => ({ x: String(x.week || "").slice(5).replace("-", "."), y: Number(x.rank), yText: `${x.rank}위` }));
  const ranks = t.map((x) => Number(x.rank));
  const span = t.length >= 4 ? "최근 4주" : t.length === 3 ? "최근 3주" : "지난 에디션";
  const first = ranks[0], last = ranks[ranks.length - 1];
  const moveTxt = last < first ? `최근 ${t.length}주 ${first}위 → ${last}위로 올라왔어요` : last > first ? `최근 ${t.length}주 ${first}위 → ${last}위로 내려왔어요` : `최근 ${t.length}주 ${first}위를 유지하고 있어요`;
  return `<section class="panel panel-trend pdp-rank-trend" id="pdp-rank-trend" aria-label="최근 순위 변화" data-pdp-rank-trend data-fb-reveal>
    <div class="pdp-sub-head">
      <h3>${esc(p.category?.name || "")} 순위 변화</h3>
      <span class="pdp-sub-meta">${esc(span)} · 전체 ${esc(String(p.category?.total ?? ""))}개 중</span>
    </div>
    ${pdpLineChart({ points, kind: "rank", ariaLabel: `최근 ${ranks.length}주 순위 추이 ${ranks.join(" → ")}위`, note: `주간 에디션마다 다시 측정된 GenRank 카테고리 순위예요. ${moveTxt}.` })}
  </section>`;
}

// ---------- check page: conclusion + todo card ----------

function findAltItem(snap, a) {
  return itemsList(snap).find((x) => x.entitySlug === a.slug || x.entityName === a.name || x.name === a.name) || null;
}

function altHref(snap, a) {
  const it = findAltItem(snap, a);
  if (it) return { href: checkPath(it.slug), internal: true, item: it };
  return { href: grEntityUrl(a.slug), internal: false, item: null };
}

// ================= v5.6: 결과 → 다음 행동 3단계 인라인 바 (data-next-actions) =================
/**
 * /check/{slug} · /verify 결과 영역에서 바로 이어지는 3단계 다음 행동:
 *   ① 최저가 바로 가기(실측 판매처 링크, 없으면 가격 검색 안내)
 *   ② 대체 1위와 바로 비교(/check/{alt} 원클릭)
 *   ③ 내 목록에 담고 목표가 알림 걸기(/cart#cart-week-trace + 목표가 도달 알림)
 * 첫 HTML SSR에 그대로 포함되며, 가격 하이드레이션(조각 교체) 때도 같은 빌더로 다시 그립니다.
 */
function nextActionsHtml({ snap, p, item = null, prices = {}, context = "check" }) {
  const it = item || p || {};
  const name = it.name || p.name || "";
  const slug = it.slug || p.slug || "";
  const kind = it.kind || p.kind || "product";
  const catName = it.categoryLabel || (it.category && it.category.name) || "";
  const brand = !!(p.isBrand || it.isBrand || isBrandName(name));
  const price = priceEntry(prices, name);
  const links = (price && price.links) || priceLinks(name);
  const live = !!(price.configured && price.matched && price.amount);
  const hasTarget = kind === "product" && !brand && !!slug;

  // ① 최저가 바로 가기 — 실측 판매처 링크가 있으면 그곳으로, 없으면 검색(가격 비교) 안내로 정직하게
  let priceHref = links.naver;
  let priceTitle = "최저가 바로 가기";
  let priceSub = "";
  let priceExt = true;
  if (kind === "place") {
    priceHref = mapSearchUrl(name);
    priceTitle = "위치 · 후기 확인";
    priceSub = "네이버 지도에서 위치와 최근 후기를 확인하세요";
  } else if (kind === "platform" || brand) {
    const web = it.website ? String(it.website).replace(/^https?:\/\//, "") : "";
    priceHref = web ? `https://${web}` : brandLinks(name).naver;
    priceTitle = "공식몰 · 대표 제품 확인";
    priceSub = kind === "platform" ? "공식 사이트와 최근 후기를 확인하세요" : "브랜드 항목 — 네이버 쇼핑에서 대표 제품 최저가 확인";
  } else if (live) {
    priceHref = price.link || links.naver;
    priceSub = `${formatWon(price.amount) || price.amountText || ""} · ${price.mall || "Google Shopping"} 실측 최저가`;
  } else {
    priceSub = "실측 최저가 없음 — 네이버 쇼핑에서 가격 확인 · 대체 1위는 2번에서 비교";
  }

  // ② 대체 1위와 바로 비교 — 같은 카테고리 1순위 제품의 /check/{alt}로 원클릭 연결
  const alt = (it.alternatives || p.alternatives || [])[0] || null;
  let compareHref = "/ranking";
  let compareSub = "AI 6곳 합의 순위에서 대체 후보를 비교하세요";
  let compareInternal = true;
  if (alt) {
    const a = altHref(snap, alt);
    compareHref = a.href;
    compareInternal = a.internal;
    compareSub = `대체 1위 ${alt.name}${alt.rank ? ` · GenRank ${alt.rank}위` : ""} 검증 결과로 바로 이동`;
  } else if (it.category && it.category.key) {
    compareHref = `/ranking?cat=${encodeURIComponent(it.category.key)}`;
    compareSub = "같은 카테고리 AI 6곳 합의 순위에서 대체 1위를 비교하세요";
  }

  // ③ 내 목록에 담고 목표가 알림 걸기 — /check 제품은 가격 박스의 목표가 입력(#ck-target)으로
  const targetHref = hasTarget ? (context === "check" ? "#ck-target" : `${checkPath(slug)}#ck-target`) : "/cart#cart-week-trace";
  const cartBtn = slug ? cartAddBtn({ slug, name, categoryLabel: catName }, { cls: "na-cart", label: "내 목록에 담기" }) : "";
  return `<section class="next-actions" data-next-actions data-next-context="${esc(context)}" data-next-slug="${esc(slug)}" data-next-has-target="${hasTarget ? "1" : "0"}" data-frag="next-actions" aria-label="다음 행동 3단계">
    <div class="na-head">
      <p class="na-kicker">다음 행동 3단계</p>
      <h2 class="na-title"><strong>${esc(name)}</strong> 결과를 봤다면, 여기서 바로 이어가세요.</h2>
    </div>
    <ol class="na-steps">
      <li class="na-step na-step-price" data-next-step="1" data-next-action="price">
        <span class="na-num" aria-hidden="true">1</span>
        <a class="na-link" href="${esc(priceHref)}"${priceExt ? ' target="_blank" rel="noopener"' : ""} data-next-price>
          <span class="na-copy"><strong class="na-t">${esc(priceTitle)}</strong><span class="na-sub">${esc(priceSub)}</span></span>
          <span class="na-go" aria-hidden="true">${icon(priceExt ? "arrowUpRight" : "arrowRight", "", 16)}</span>
        </a>
      </li>
      <li class="na-step na-step-compare" data-next-step="2" data-next-action="compare">
        <span class="na-num" aria-hidden="true">2</span>
        <a class="na-link" href="${esc(compareHref)}"${compareInternal ? "" : ' target="_blank" rel="noopener"'} data-next-compare>
          <span class="na-copy"><strong class="na-t">대체 1위와 바로 비교</strong><span class="na-sub">${esc(compareSub)}</span></span>
          <span class="na-go" aria-hidden="true">${icon(compareInternal ? "arrowRight" : "arrowUpRight", "", 16)}</span>
        </a>
      </li>
      <li class="na-step na-step-save" data-next-step="3" data-next-action="save">
        <span class="na-num" aria-hidden="true">3</span>
        <div class="na-copy">
          <strong class="na-t">내 목록에 담고 목표가 알림 걸기</strong>
          <span class="na-sub">담아 두면 목표가에 닿을 때 브라우저 알림으로 알려 드리고, 지난주 대비 주간 AI 합의 변동도 다시 보여 드려요.</span>
          <span class="na-acts">${cartBtn}${hasTarget ? `<a class="na-chip" href="${esc(targetHref)}" data-next-target>${icon("bell", "", 13)}목표가 도달 알림</a>` : ""}<a class="na-chip" href="/cart#cart-week-trace" data-next-cart>${icon("clock", "", 13)}내 목록 · 주간 변동 추적${icon("arrowRight", "", 12)}</a></span>
        </div>
      </li>
    </ol>
  </section>`;
}

function todoFor(p, prices) {
  const price = priceEntry(prices, p.name);
  if (p.kind === "place") {
    return {
      label: "지도 · 후기 확인", href: mapSearchUrl(p.name), note: "네이버 지도에서 위치와 최근 후기를 확인하세요.",
      slot: nonPriceSlot({ kind: "place", name: p.name }), slotLabel: "위치",
    };
  }
  if (p.kind === "platform" || p.kind === "brand") {
    const web = p.website ? String(p.website).replace(/^https?:\/\//, "") : "";
    const href = web ? `https://${web}` : `https://search.naver.com/search.naver?query=${encodeURIComponent(p.name)}`;
    return {
      label: p.kind === "platform" ? "서비스 · 후기 확인" : "매장 · 후기 확인", href,
      note: "공식 사이트와 최근 후기를 확인하세요.",
      slot: nonPriceSlot({ kind: p.kind, name: p.name, website: web }), slotLabel: "정보",
    };
  }
  const live = !!(price.configured && price.matched && price.amount);
  const altN = (price.alternates || []).length;
  const note = live
    ? `최저가 ${formatWon(price.amount)} · ${price.mall || "Google Shopping"}${altN ? ` 외 판매처 ${altN}곳` : (price.offers && price.offers.length > 1 ? ` 외 ${price.offers.length - 1}곳` : "")}`
    : "가격 비교 링크로 이동해요 · 가격 숫자는 Serper.dev Google Shopping 최저가가 연결될 때만 표시합니다.";
  return {
    label: "최저가 · 실구매 후기 확인",
    href: live ? (price.link || price.links.naver) : price.links.naver,
    note, slot: priceSlot(price, { size: "ps-lg" }), slotLabel: "최저가",
  };
}

const TONE_ICON = { good: "shieldCheck", compare: "compare", caution: "alert", neutral: "info", none: "info" };

function conclusionCard(p, prices, fs = null) {
  const c = p.conclusion || { tone: "none", label: "AI 합의 데이터 없음", sub: "직접 확인 필요", reason: "", hint: "" };
  const todo = todoFor(p, prices);
  const liveIcon = TONE_ICON[c.tone] || "info";
  return `<section class="conclusion tone-${esc(c.tone)}" data-conclusion data-tone="${esc(c.tone)}" aria-label="3초 결론과 바로 할 일" data-fb-reveal>
    <div class="conclusion-top">
      <div class="conclusion-main">
        <p class="kicker">3초 결론</p>
        <p class="conclusion-badge"><span class="cb-ic">${icon(liveIcon, "", 20)}</span><strong class="cb-label">${esc(c.label)}</strong><span class="cb-sub">${esc(c.sub || "")}</span></p>
        <p class="conclusion-reason">${esc(c.reason || "")}</p>
        ${c.hint ? `<p class="conclusion-hint">${esc(c.hint)}</p>` : ""}
      </div>
      <div class="conclusion-price">
        <p class="kicker">${esc(todo.slotLabel)}</p>
        ${todo.slot}
        <p class="conclusion-note">${esc(todo.note)}</p>
      </div>
    </div>
    ${factScoreBlock(fs)}
    <div class="todo-row" aria-label="바로 할 일">
      <a class="todo-btn todo-compare" href="#alts" data-todo="compare"><span class="todo-n">1</span><span class="todo-t">대체 1위와 비교</span>${icon("compare", "", 17)}</a>
      <a class="todo-btn todo-price" href="${esc(todo.href)}" target="_blank" rel="noopener" data-todo="price"><span class="todo-n">2</span><span class="todo-t">${esc(todo.label)}</span>${icon("arrowUpRight", "", 17)}</a>
      <a class="todo-btn todo-check" href="#checklist" data-todo="check"><span class="todo-n">3</span><span class="todo-t">구매 전 체크 저장</span>${icon("bookmarkCheck", "", 17)}</a>
    </div>
  </section>`;
}

function altSlot(snap, p, a, prices) {
  const it = findAltItem(snap, a);
  if (it) return slotFor(it, prices, { size: "ps-sm" });
  if (p.kind === "product") {
    if (isBrandName(a.name)) return brandSlot(a.name, { size: "ps-sm" });
    return priceSlot(priceEntry(prices, a.name), { size: "ps-sm" });
  }
  if (p.kind === "place") return nonPriceSlot({ kind: "place", name: a.name });
  if (p.kind === "platform") return nonPriceSlot({ kind: "platform", name: a.name });
  return nonPriceSlot({ kind: "brand", name: a.name });
}

function altsListHtml(snap, p, prices) {
  const catKey = (p.category && p.category.key) || "all";
  const peersAll = catKey ? rankItems(snap, catKey).items : [];
  return (p.alternatives || []).slice(0, 4).map((a, i) => {
    const { href, internal } = altHref(snap, a);
    const it = findAltItem(snap, a);
    const metaBits = [];
    if (a.score !== null && a.score !== undefined) metaBits.push(`GenRank 점수 ${a.score}`);
    if (a.prevRank !== null && a.prevRank !== undefined) metaBits.push(`지난주 ${a.prevRank}위`);
    if (a.answers) metaBits.push(`${a.answers}개 답변에서 함께 언급`);
    const tag = internal ? "판독 카드" : "GenRank";
    const isBrand = isBrandName(a.name) || (it && isBrandEntry(it));
    const price = it ? priceEntry(prices, it.name) : null;
    const fs = it && it.kind === "product" && !isBrand ? factScoreForItem(it, prices, peersAll.length ? peersAll : [it]) : null;
    const img = price ? priceImage(price) : null;
    const mediaHtml = img
      ? cardPhoto(it, price, { imgCls: "alt-img", phCls: "pc-ph", monoCls: "pc-mono", icCls: "pc-ph-ic" })
      : `<span class="pc-ph pc-ph-brand" aria-hidden="true">${icon("storefront", "pc-ph-ic", 26)}</span>`;
    const priceHtml = it
      ? cardPriceLink(it, price, { cls: "pc-price mc-price", amountCls: "pc-amount" })
      : (isBrand ? `<a class="pc-price is-compare" href="${esc(brandLinks(a.name).naver)}" target="_blank" rel="noopener"><strong class="pc-amount">대표 제품 보기</strong></a>` : altSlot(snap, p, a, prices));
    const linkHtml = `<a class="alt-link" href="${esc(href)}"${internal ? "" : ' target="_blank" rel="noopener"'}>${tag} ${icon(internal ? "arrowRight" : "arrowUpRight", "", 14)}</a>`;
    // v5.3 마스터 카드 B — /check 대체 1위 비교: 좌측 이름·에메랄드 점수·큰 가격·북마크 / 우측 40% 썸네일
    return `<li class="alt-row mc-b" data-alt="${esc(a.slug || a.name)}" data-mcard="b" data-thumb="${img ? "live" : "placeholder"}">
      <span class="alt-rank">${esc(a.rank ?? i + 1)}</span>
      <div class="alt-body mc-b-copy">
        <p class="alt-name"><a href="${esc(href)}"${internal ? "" : ' target="_blank" rel="noopener"'}>${esc(a.name)}</a></p>
        ${fs ? `<span class="alt-score">${mcardScore(fs, { cls: "mc-b-score" })}</span>` : ""}
        <p class="alt-meta">${esc(metaBits.join(" · "))}</p>
        <p class="alt-price mc-b-price">${priceHtml}</p>
        <span class="alt-acts">${it && it.kind === "product" && !isBrand ? cartAddIconBtn(it, { cls: "mc-b-add" }) : ""}${linkHtml}</span>
      </div>
      <span class="alt-side mc-b-media">${mediaHtml}</span>
    </li>`;
  }).join("");
}

function actionSections(snap, p, prices) {
  const checklist = p.checklist || [];
  const ckKey = p.slug || p.query;
  const alts = altsListHtml(snap, p, prices);
  const checks = checklist.map((c, i) => `<li><label class="check"><input type="checkbox" data-check-index="${i}" data-check-key="${esc(ckKey)}"><span class="box" aria-hidden="true">${icon("check", "", 14)}</span><span class="check-text">${esc(c)}</span></label></li>`).join("");
  return `<section class="sec-next" id="next" data-fb-reveal>
    <div class="sec-head"><p class="eyebrow">결과 뒤에 이어서</p><h2>대체 1위를 비교하고, 사기 전에 체크하세요.</h2></div>
    <div class="action-grid">
      <div class="panel panel-alts" id="alts">
        <h3>대체 1위 비교 <span class="h-note">${p.alternativeKind === "category" ? "같은 카테고리 상위 후보" : "함께 언급된 대안"}</span></h3>
        <ol class="alts" data-frag="alts">${alts || `<li class="alt-empty">대안 후보를 찾지 못했어요.</li>`}</ol>
      </div>
      <div class="panel panel-check" id="checklist">
        <h3>구매 전 체크리스트 <span class="h-note" data-check-progress>0 / ${checklist.length}</span></h3>
        <ul class="checks" data-checklist data-key="${esc(ckKey)}" data-total="${checklist.length}">${checks}</ul>
        <p class="h-note">체크 상태는 이 브라우저(localStorage)에만 저장되고 서버로 보내지 않습니다.</p>
      </div>
    </div>
    <div class="action-row">
      <button class="btn btn-ink" type="button" data-share data-share-title="${esc(p.name)}">${icon("link", "", 17)} 공유 링크 복사</button>
      <a class="btn btn-ghost" href="${esc(p.links?.genrankEntity || SITE.grBase)}" target="_blank" rel="noopener">${icon("external", "", 16)} GenRank 원문 확인</a>
      <a class="btn btn-ghost" href="${SITE.zip}" download>${icon("puzzle", "", 16)} 크롬 확장 내려받기</a>
    </div>
  </section>`;
}

// ---------- extension simulator (kept on /extension) ----------

function simPopover(p) {
  const cs = p.consensus || {};
  const alt = (p.alternatives || [])[0];
  const c = p.citation;
  const cite = c
    ? `<a class="fb-pop-cite" href="${esc(c.url)}" target="_blank" rel="noopener"><span class="fb-pop-lbl">인용</span><span class="fb-pop-domain">${esc(c.domain)}</span><span class="fb-pop-title">${esc(c.title || c.domain)}</span></a>`
    : `<p class="fb-pop-cite"><span class="fb-pop-lbl">인용</span><span class="fb-pop-domain">${esc((p.sources || [])[0]?.domain || "GenRank.com")}</span></p>`;
  return `<div class="fb-pop" hidden role="dialog" aria-label="${esc(p.name)} 판독 요약">
      <div class="fb-pop-head"><span class="fb-pop-mark">${brandIcon(15)}</span><strong>${esc(p.category.name)} ${esc(p.category.rank)}위</strong><span class="fb-pop-of">/ ${esc(p.category.total)}</span></div>
      <p class="fb-pop-cons">AI ${cs.of || 6}곳 중 <strong>${cs.mentioned ?? 0}곳</strong>이 답에 넣음${cs.meanRank ? ` · 평균 ${cs.meanRank}위` : ""}</p>
      ${p.citation ? `<a class="fb-pop-cite" href="${esc(p.citation.url)}" target="_blank" rel="noopener"><span class="fb-pop-lbl">인용</span><span class="fb-pop-domain">${esc(p.citation.domain)}</span>${p.citation.title && p.citation.title !== p.citation.domain ? `<span class="fb-pop-title">${esc(p.citation.title)}</span>` : ""}</a>` : cite}
      ${alt ? `<p class="fb-pop-alt"><span class="fb-pop-lbl">대체</span> ${esc(alt.name)}${alt.rank ? ` <em>${esc(alt.rank)}위</em>` : ""}</p>` : ""}
      <div class="fb-pop-foot"><span class="fb-pop-src">출처: GenRank.com · ${esc(p.weekLabel || "")}</span><a href="${esc(p.page)}">판독 카드 ${icon("arrowRight", "", 13)}</a><a href="${esc(p.links?.genrankEntity || SITE.grBase)}" target="_blank" rel="noopener">GenRank ${icon("arrowUpRight", "", 12)}</a></div>
    </div>`;
}

function simBadge(p, key) {
  const label = p.category ? `AI 합의 ${p.category.rank}위 · 출처 보기` : "출처 보기";
  return `<button class="fb-badge" type="button" data-badge-key="${key}" aria-expanded="false" aria-label="${esc(p.name)} 판독 배지: ${esc(label)}"><span class="fb-badge-ic">${brandIcon(13)}</span><span class="fb-badge-txt">${esc(label)}</span></button>`;
}

function simulator(snap, { id = "simulator" } = {}) {
  const prod = getItem(snap, "airpods-pro-3");
  const beauty = getItem(snap, "galaxy-s26-ultra");
  const place = getItem(snap, "seongsu-cafe-street");
  if (!prod || !beauty || !place) return "";
  const make = (name, item, cls, extra) => {
    const p = { ...item, page: checkPath(item.slug), weekLabel: snap.meta.week_label, alternatives: item.alternatives, citation: item.citations[0], consensus: item.consensus, category: item.category, sources: item.sources, links: item.links };
    return `${extra}
    <div class="mock ${cls}">
      <div class="mock-bar"><span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><span class="mock-url">${esc(cls === "mock-map" ? "map.kakao.com/place · 지도 앱 예시 화면" : cls === "mock-naver" ? "shopping.naver.com · 네이버 쇼핑 예시 화면" : "coupang.com · 쿠팡 예시 화면")}</span></div>
      ${cls === "mock-map" ? `<div class="mock-map-body"><div class="mock-map-canvas" aria-hidden="true"><span class="mock-road r1"></span><span class="mock-road r2"></span><span class="mock-pin">${icon("mapPin", "", 26)}</span><span class="mock-map-lbl">지도 영역 예시</span></div>
        <div class="mock-info"><p class="mock-kicker">장소 · ${esc(item.category.name)}</p><h3 class="mock-title">${esc(item.name)} ${simBadge(p, name)}</h3><p class="mock-meta">주소·영업시간은 지도 앱에서 확인</p><p class="mock-adline"><span class="ad-tag">광고</span> 협찬 장소보다 먼저 보는 6곳 합의</p></div></div>`
      : `<div class="mock-ad"><span class="ad-tag">광고</span> 오늘의 추천 상품 · 광고 영역</div>
        <div class="mock-body"><div class="mock-thumb" aria-hidden="true">${cls === "mock-naver" ? icon("spark", "", 44) : icon("cart", "", 44)}<span>상품 이미지 예시</span></div>
        <div class="mock-info"><p class="mock-kicker">${cls === "mock-naver" ? "브랜드 · 무료배송" : "로켓배송 · 무료배송"}</p><h3 class="mock-title">${esc(item.name)} ${simBadge(p, name)}</h3><p class="mock-meta">가격·재고·리뷰는 판매처에서 확인</p><div class="mock-cta"><span class="mock-btn">장바구니</span><span class="mock-btn mock-btn-ghost">바로구매</span></div></div></div>`}
      ${simPopover(p)}
    </div>`;
  };
  return `<div class="sim" data-sim id="${id}">
    <div class="sim-tabs" role="tablist" aria-label="확장 배지 시뮬레이터 화면 선택">
      <button class="sim-tab is-on" type="button" role="tab" aria-selected="true" data-sim-tab="coupang">쿠팡 상품</button>
      <button class="sim-tab" type="button" role="tab" aria-selected="false" data-sim-tab="naver">네이버 쇼핑</button>
      <button class="sim-tab" type="button" role="tab" aria-selected="false" data-sim-tab="map">지도 장소</button>
    </div>
    <div class="sim-stage">
      <div class="sim-pane" data-sim-pane="coupang">${make("coupang", prod, "mock-coupang", "")}</div>
      <div class="sim-pane" data-sim-pane="naver" hidden>${make("naver", beauty, "mock-naver", "")}</div>
      <div class="sim-pane" data-sim-pane="map" hidden>${make("map", place, "mock-map", "")}</div>
    </div>
    <p class="sim-note">${icon("info", "", 15)}<span>실제 확장 프로그램은 이 배지를 쿠팡·네이버 쇼핑의 <strong>상품명 옆</strong>, 네이버 지도·카카오맵의 <strong>장소명 옆</strong>에 조용히 붙입니다. 배지를 누르면 인용 출처 1줄과 대체 1위가 열립니다. 위 가격·주소 자리는 시뮬레이터용 예시이고, 순위·인용은 실제 GenRank.com ${esc(snap.meta.week_label)} 데이터입니다.</span></p>
  </div>`;
}

// ---------- v5.2: 홈 — 사용자 확정 손그림 레이아웃 (앞으로 바꾸지 마) ----------
// 상단 히어로(제목 카테고리 칩 · 검색 바 · 검증/탐색/장바구니 모드) + 벤토 그리드(맞춰보세요 · 추천 / 순위 · 인기 급상승 · 내 목록)
// + 카드 편집(표시·순서, localStorage) + 접힌 심사용/SEO 본문(인기 요약 · 카테고리 1위 · 점수 기준 · FAQ · GenRank 원문 링크).

function kstDateStr(now = Date.now()) {
  return new Date(now + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

function v4Thumb(it, price, size = 40) {
  const live = !!(price && price.image);
  if (live) {
    return `<span class="v4-thumb is-live" data-thumb="live"><img src="${esc(price.image)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"></span>`;
  }
  const kind = thumbKind(it);
  return `<span class="v4-thumb" data-thumb="svg" data-thumb-kind="${esc(kind)}" aria-hidden="true">${illustration(kind, size)}</span>`;
}

function scoreShown(fs) {
  if (!fs || fs.score === null || fs.score === undefined) return { exact: null, text: null };
  const exact = Number(fs.score);
  return { exact, text: Number.isInteger(exact) ? String(exact) : exact.toFixed(1) };
}

function v4HeroChip(first) {
  return `<button class="v4-chip h52-chip" type="button" data-hero-chip aria-label="카테고리 바꾸기"><span class="v4-chip-ic" data-hero-chip-ic>${illustration(first.thumb, 22)}</span><span class="v4-chip-txt" data-hero-chip-txt>${esc(first.label)}</span></button>`;
}

// 모드 토글 — 홈: 검증·탐색·장바구니(3알약 · v5.3 구분선|·카트 아이콘 제거) / /verify: 제품·장바구니(2알약)
function v4ModeSwitch(active = "verify", tabs = null) {
  const list = tabs || [
    { id: "verify", label: "검증", icon: "check" },
    { id: "search", label: "탐색", icon: "" },
    { id: "cart", label: "장바구니", icon: "" },
  ];
  const btns = list.map((t) => `<button type="button" class="v4-mode-btn${active === t.id ? " is-on" : ""}" role="tab" aria-selected="${active === t.id ? "true" : "false"}" data-mode-tab="${esc(t.id)}">${t.icon ? icon(t.icon, "", 15) : ""}<span>${esc(t.label)}</span></button>`).join("");
  return `<div class="v4-mode h52-modes" role="tablist" aria-label="검색 모드" data-mode-switch data-fb-reveal>${btns}</div>`;
}

function v4SearchForm() {
  return `<form class="v4-search h52-search" action="/check" method="get" role="search" data-search-form data-v4-search-form data-fb-reveal>
    <label class="sr-only" for="q">제품명 · 스토어/유튜브/블로그 링크</label>
    <input id="q" name="q" type="search" inputmode="search" autocomplete="off" enterkeyhint="search" placeholder="제품명 · 스토어/유튜브/블로그 링크" maxlength="400" required>
    <button class="h52-go" type="submit" aria-label="검증하기">${icon("arrowRight", "", 20)}</button>
  </form>
  <p class="v4-hint h52-hint" data-v4-hint>제품명 또는 스토어 · 유튜브 · 블로그 링크를 붙여넣으세요</p>`;
}

// ---------- /check 와 같은 점수 기준 (추천 · 내 목록 · 상세 공용) ----------
/** /check 상세가 쓰는 표본(대체 후보 + 함께 비교하는 제품 4개) — 추천/내 목록 카드도 같은 표본·같은 식으로 점수를 냅니다. */
export function checkScorePeers(snap, p) {
  const related = relatedChecks(snap, p, 4);
  const altItems = (p && p.alternatives ? p.alternatives : []).map((a) => findAltItem(snap, a)).filter(Boolean);
  return [...altItems, ...related];
}

export function checkFactScore({ snap, p, prices = {}, reviews = null }) {
  const reviewOpts = reviews ? { ratingSummary: reviewRatingSummary(reviews), reviewCounts: reviewCountsOf(reviews) } : null;
  return factScoreForItem(p, prices, checkScorePeers(snap, p), reviewOpts);
}

/** 추천 제품 선택 — 사진 있는 개별 제품 우선(브랜드 제외). cat+exclude → 최근 찾아본 관련 추천. */
export function pickRecoItem(snap, { cat = null, exclude = null, prices = {} } = {}) {
  const hasImg = (it) => !!(priceImage(priceEntry(prices, it.name)));
  const pickFrom = (list) => {
    const pool = (list || []).filter((x) => x && x.kind === "product" && !isBrandEntry(x) && x.slug !== exclude);
    if (!pool.length) return null;
    return pool.find(hasImg) || pool[0];
  };
  if (cat) {
    const rk = realRankItems(snap, cat, { fallback: true });
    const pick = pickFrom(rk.items);
    if (pick) return { it: pick, key: cat, label: (pick.category && pick.category.name) || "" };
  }
  for (const c of HERO_CHIPS) {
    const rk = realRankItems(snap, c.key, { fallback: false });
    const pick = pickFrom(rk.items);
    if (pick) return { it: pick, key: c.key, label: c.label };
  }
  const top = pickFrom(realRankItems(snap, "all").items);
  if (!top) return null;
  return { it: top, key: (top.category && top.category.key) || "all", label: (top.category && top.category.name) || "전체" };
}

/** 인기 급상승 — 실제 4주 순위 상승폭(delta)이 가장 큰 개별 제품(사진 있는 제품 우선). */
export function risingPick(snap) {
  const pool = realRankItems(snap, "all").items.filter((it) => it && it.kind === "product" && !isBrandEntry(it) && Number(it.delta) > 0);
  pool.sort((a, b) => (Number(b.delta) - Number(a.delta)) || ((a.category && a.category.rank) || 999) - ((b.category && b.category.rank) || 999));
  if (!pool.length) return null;
  const withImg = pool.find((it) => hasFallbackImage(it.name));
  const it = withImg || pool[0];
  return { it, delta: Number(it.delta) || 0 };
}

/** 오늘의 비교(맞춰보세요) — 사진이 있는 개별 제품 쌍 우선(오늘의 회전에서 최대 14일 앞까지 탐색). */
export function homeDuelPick(snap, now = Date.now()) {
  let first = null;
  for (let i = 0; i < 14; i++) {
    const d = dailyDuel(snap, now + i * 86400000);
    if (!d || !d.a || !d.b) continue;
    if (!first) first = d;
    if (hasFallbackImage(d.a.name) && hasFallbackImage(d.b.name)) return d;
  }
  return first || dailyDuel(snap, now);
}

/** 맞춰보세요(오늘의 비교) — 좌우 2분할 VS 카드: 사진 + 제품명, 클릭하면 팩트 점수·AI 합의·승자 공개. */
function h52Duel(duel, snap, prices, now) {
  const catKey = (duel.a.category && duel.a.category.key) || "all";
  const peers = rankItems(snap, catKey).items;
  const sides = [duel.a, duel.b].map((it) => ({ it, fs: factScoreForItem(it, prices, peers) }));
  const exact = sides.map((s) => (s.fs && typeof s.fs.score === "number" ? s.fs.score : null));
  const hasScores = exact.every((v) => v !== null);
  let winIdx = -1;
  if (hasScores && exact[0] !== exact[1]) winIdx = exact[0] > exact[1] ? 0 : 1;
  const sideHtml = (s, idx) => {
    const it = s.it;
    const sc = scoreShown(s.fs);
    const cs = it.consensus || {};
    const of = cs.of || 6;
    const mentioned = cs.mentioned ?? 0;
    const meanTxt = cs.meanRank !== null && cs.meanRank !== undefined ? `평균 ${cs.meanRank}위` : "";
    const price = priceEntry(prices, it.name);
    return `<button class="dc-side h52-dc-side" type="button" data-duel-pick="${esc(it.slug)}" data-price-q="${esc(it.name)}" data-score="${sc.exact === null ? "" : esc(String(sc.exact))}" data-shown="${sc.text === null ? "" : esc(sc.text)}" aria-pressed="false" aria-label="${esc(`${it.name} 선택`)}">
      <span class="h52-dc-media">${cardPhoto(it, price, { imgCls: "h52-dc-img", phCls: "pc-ph", monoCls: "pc-mono", icCls: "pc-ph-ic" })}</span>
      <span class="h52-dc-name">${esc(it.name)}</span>
      <span class="h52-dc-reveal" aria-hidden="true">
        <span class="dc-score" data-dc-score title="팩트 점수"><span class="dc-q" aria-hidden="true">?</span><strong class="dc-n" data-dc-n>${sc.text === null ? "-" : esc(sc.text)}</strong><span class="dc-u">점</span></span>
        <span class="dc-cons" data-dc-cons><span class="dc-cons-l">AI ${mentioned}/${of} 언급${meanTxt ? ` · ${meanTxt}` : ""}</span></span>
        <span class="dc-flags"><span class="dc-flag dc-picked" data-dc-picked>${icon("check", "", 12)}<span>내 선택</span></span>${idx === winIdx ? `<span class="dc-flag dc-win" data-dc-win>${icon("trophy", "", 12)}<span>승리</span></span>` : ""}</span>
      </span>
    </button>`;
  };
  return `<div class="duel-cmp h52-duel-cmp" data-duel-box data-duel="${esc(duel.a.slug)}-${esc(duel.b.slug)}" data-duel-date="${esc(kstDateStr(now))}" data-duel-win="${winIdx === -1 ? "" : esc([duel.a.slug, duel.b.slug][winIdx])}">
    ${sideHtml(sides[0], 0)}
    <span class="h52-dc-vs" aria-hidden="true">VS</span>
    ${sideHtml(sides[1], 1)}
  </div>`;
}

function homeDuelWidget(duel, snap, prices, now) {
  return `<article class="h52-card h52-duel" data-widget="duel" data-frag="duel" data-card="duel" data-fb-reveal>
    <div class="h52-card-head"><h2 class="h52-card-title">맞춰보세요.</h2><span class="h52-card-sub">뭐가 더 괜찮을까요?</span></div>
    ${h52Duel(duel, snap, prices, now)}
    <p class="vw-hint h52-hint-row" data-dc-hint>하나를 고르면 점수와 AI 합의가 공개돼요</p>
    <p class="h52-duel-src">${gnItemLinks(duel.a, { cls: "pc-gr h52-duel-gr" })}${duel.b ? gnItemLinks(duel.b, { cls: "pc-gr h52-duel-gr" }) : ""}</p>
  </article>`;
}

/** 추천 카드 — 홈(세로형) · /explore 이번 주 추천(가로형 메인 카드). 점수는 /check 와 같은 기준(checkFactScore). */
export function exploreRecoHtml({ snap, item, fs, prices, recents = null }) {
  const price = priceEntry(prices, item.name);
  const img = priceImage(price);
  const cs = item.consensus || {};
  const of = cs.of || 6, mentioned = cs.mentioned ?? 0;
  const cat = item.category || {};
  const catKey = recents && recents.cat ? recents.cat : (cat.key || "all");
  const catName = (recents && recents.catName) || cat.name || "";
  const href = checkPath(item.slug);
  const isRecent = !!(recents && recents.slug);
  const preTxt = isRecent ? `최근 찾아본 ${recents.name || ""}` : "지금 많이 찾는";
  const postTxt = isRecent ? "관련 제품" : "1위 제품";
  const shownMall = price.configured && price.matched && price.mall && !MALL_BAIT_RE.test(String(price.mall)) ? price.mall : null;
  const metaBits = [shownMall, `AI ${of}곳 중 ${mentioned}곳 언급`].filter(Boolean).join(" · ");
  const mode = isRecent ? "recent" : "popular";
  // 헤더(이번 주 추천 / 지금 많이 찾는 …)는 section 의 ex-reco-head·ex-reco-sub 한 곳에서만 그립니다(중복 금지).
  const body = mainCardBody({
    it: item, price, fs, href,
    imgCls: "ex-reco-img",
    extraFoot: `<p class="pc-main-meta2 ex-reco-inforow"><span class="ex-reco-meta" data-reco-meta>${esc(metaBits)}</span></p>`,
  });
  return `<section class="ex-reco h52-main-card" id="explore-reco" data-widget="reco" data-reco-view="explore" data-frag="ex-reco" data-reco-mode="${mode}" data-reco-slug="${esc(item.slug)}" data-reco-cat="${esc(catKey)}" data-reco-name="${esc(item.name)}" data-reco-prov="${fs && fs.provisional ? "1" : "0"}" data-fb-reveal>
    <div class="ex-reco-head">
      <p class="ex-reco-kicker">이번 주 추천</p>
      <a class="ex-reco-arrow" href="${esc(href)}" data-reco-arrow aria-label="추천 제품 보기">${icon("arrowRight", "", 16)}</a>
    </div>
    <p class="ex-reco-sub">
      <span data-reco-pre>${esc(preTxt)}</span>
      <a class="ex-reco-catlink" href="/ranking?cat=${encodeURIComponent(catKey)}" data-reco-pill>${esc(isRecent ? (recents.name || "") : catName)}</a>
      <span data-reco-post>${esc(postTxt)}</span>
    </p>
    <div class="ex-reco-card pc-main">${body}</div>
    <p class="ex-reco-foot"><span>AI 6곳 합의 순위 ${fs && fs.provisional ? "· 잠정 점수" : ""}</span><span aria-hidden="true">·</span>${gnSrc(snap, item, { kinds: "eqc", cls: "gn-src-sm" })}</p>
  </section>`;
}

function exploreReco(snap, prices, reviews = null, recents = null) {
  const pickRes = pickRecoItem(snap, { cat: recents && recents.cat ? recents.cat : null, exclude: recents && recents.slug ? recents.slug : null, prices });
  if (!pickRes) return "";
  const p = snapshotPayload(snap, pickRes.it, { query: pickRes.it.query });
  const fs = checkFactScore({ snap, p, prices, reviews });
  return exploreRecoHtml({ snap, item: p, fs, prices, recents: recents && recents.slug ? recents : null });
}

/** 홈 추천 카드(오른쪽 좁은 벤토) — v5.3: 제품명 + 점수 알약 우측 + 최저가 + 1:1 사진. (상단 2줄 소개·하단 출처 블록 제거) */
export function homeRecoCard(snap, prices = {}, reviews = null, recents = null) {
  const pickRes = pickRecoItem(snap, { cat: recents && recents.cat ? recents.cat : null, exclude: recents && recents.slug ? recents.slug : null, prices });
  if (!pickRes) return "";
  const p = snapshotPayload(snap, pickRes.it, { query: pickRes.it.query });
  const fs = checkFactScore({ snap, p, prices, reviews });
  const it = pickRes.it;
  const price = priceEntry(prices, it.name);
  const href = checkPath(it.slug);
  const cat = it.category || {};
  const isRecent = !!(recents && recents.slug);
  const catKey = isRecent ? recents.cat : pickRes.key;
  // v5.3 마스터 카드 B — 가로 스플릿: 좌측 이름 → 에메랄드 솔리드 점수 알약 → 큰 가격 → 북마크 / 우측 40% 스튜디오 썸네일
  return `<article class="h52-card h52-reco h52-main-mini mc-b-widget" data-widget="reco" data-reco-view="home" data-frag="reco" data-card="reco" data-reco-mode="${isRecent ? "recent" : "popular"}" data-reco-slug="${esc(it.slug)}" data-reco-cat="${esc(catKey)}" data-reco-name="${esc(it.name)}" data-reco-prov="${fs && fs.provisional ? "1" : "0"}" data-fb-reveal>
    <div class="h52-card-head">
      <h2 class="h52-card-title">추천</h2>
      <a class="h52-card-arrow" href="/explore" data-reco-arrow aria-label="추천 더 보기">${icon("chevronRight", "", 18)}</a>
    </div>
    <div class="h52-reco-card pc-main-mini-card mc-b" data-reco-card>
      <span class="h52-reco-copy mc-b-copy">
        <a class="h52-reco-name pc-main-name" href="${esc(href)}" data-reco-name>${esc(it.name)}</a>
        <span class="h52-reco-score">${mcardScore(fs, { cls: "mc-b-score" })}</span>
        <span class="h52-reco-price mc-b-price" data-reco-price>${cardPriceLink(it, price, { cls: "pc-price mc-price", amountCls: "pc-amount" })}</span>
        <span class="h52-reco-src">${gnItemLinks(it, { cls: "pc-gr h52-reco-gr" })}</span>
        <span class="h52-reco-add">${cartAddIconBtn(it, { cls: "mc-b-add" })}</span>
      </span>
      <a class="h52-reco-media mc-b-media pc-main-media" href="${esc(href)}" tabindex="-1" aria-hidden="true" data-reco-thumb>${cardPhoto(it, price, { imgCls: "h52-reco-img", phCls: "pc-ph", monoCls: "pc-mono", icCls: "pc-ph-ic" })}</a>
    </div>
  </article>`;
}

/** 홈 순위 카드(가운데 좁은 벤토) — 카테고리 셀렉트 + 1위 가로형 + 2·3위 미니 2분할. */
export function homeRankCard(snap, prices = {}, cat = "all") {
  const tabs = categoryTabs(snap);
  const cur = tabs.find((t) => t.id === cat) || tabs[0];
  const { items } = realRankItems(snap, cur.id, { fallback: true });
  const top3 = preferWithPhoto(items, (n) => !!priceImage(priceEntry(prices, n))).slice(0, 3);
  if (!top3.length) return "";
  const opts = tabs.map((t) => `<option value="${esc(t.id)}"${t.id === cur.id ? " selected" : ""}>${esc(t.label)}</option>`).join("");
  const [first, second, third] = top3;
  const firstPrice = priceEntry(prices, first.name);
  const fs1 = factScoreForItem(first, prices, top3);
  const fs2 = second ? factScoreForItem(second, prices, top3) : null;
  const fs3 = third ? factScoreForItem(third, prices, top3) : null;
  const mini = (it, fs, rank) => {
    const price = priceEntry(prices, it.name);
    return `<a class="h52-rank-mini" href="${esc(checkPath(it.slug))}" data-rank-mini="${rank}">
      <span class="h52-rank-mini-top"><span class="h52-rank-n" title="AI 6곳 합의 순위">${rank}위</span>${scorePill(fs, { cls: "pc-pill pc-pill-sm" })}</span>
      <span class="h52-rank-mini-name">${esc(it.name)}</span>
      <span class="h52-rank-mini-price">${(price.configured && price.matched && price.amount) ? esc((formatWon(price.amount) || "").replace(/원$/, "") + "원 부터") : "가격 비교"}</span>
    </a>`;
  };
  return `<article class="h52-card h52-rank" data-frag="home-rank" data-card="rank" data-rank-cat="${esc(cur.id)}" data-fb-reveal>
    <div class="h52-card-head">
      <h2 class="h52-card-title">순위</h2>
      <form class="h52-rank-form" method="get" action="/ranking" data-home-rank-form>
        <label class="sr-only" for="h52-rank-cat">카테고리 선택</label>
        <select id="h52-rank-cat" name="cat" class="h52-rank-select" data-home-rank-select>${opts}</select>
        <span class="h52-rank-caret" aria-hidden="true">${icon("chevronDown", "", 14)}</span>
      </form>
      <a class="h52-card-arrow" href="/ranking?cat=${encodeURIComponent(cur.id)}" aria-label="순위 전체 보기">${icon("chevronRight", "", 18)}</a>
    </div>
    <a class="h52-rank-first pc-rank-first" href="${esc(checkPath(first.slug))}" data-rank-top="1">
      <span class="h52-rank-first-copy">
        <span class="h52-rank-n h52-rank-n1" title="AI 6곳 합의 1위">1위</span>
        <span class="h52-rank-first-name pc-main-name">${esc(first.name)}</span>
        <span class="h52-rank-first-score">${scorePill(fs1, { cls: "pc-pill pc-pill-sm" })}</span>
        <span class="h52-rank-first-price">${(firstPrice.configured && firstPrice.matched && firstPrice.amount) ? esc((formatWon(firstPrice.amount) || "").replace(/원$/, "") + "원 부터") : "가격 비교"}</span>
      </span>
      <span class="h52-rank-first-media">${cardPhoto(first, firstPrice, { imgCls: "h52-rank-img", phCls: "pc-ph", monoCls: "pc-mono", icCls: "pc-ph-ic" })}</span>
    </a>
    <div class="h52-rank-row">
      ${second ? mini(second, fs2, 2) : ""}
      ${third ? mini(third, fs3, 3) : ""}
    </div>
    <p class="h52-rank-src">${gnItemLinks(first, { cls: "pc-gr h52-rank-gr" })}${second ? gnItemLinks(second, { cls: "pc-gr h52-rank-gr", q: false }) : ""}${third ? gnItemLinks(third, { cls: "pc-gr h52-rank-gr", q: false }) : ""}</p>
  </article>`;
}

/** 홈 인기 급상승 카드 — v5.3 마스터 카드 B(가로 스플릿): 좌측 이름·상승 알약+에메랄드 점수·큰 가격·메타·북마크 / 우측 40% 썸네일. */
export function homeRisingCard(snap, prices = {}) {
  const pick = risingPick(snap);
  if (!pick) return "";
  const it = pick.it;
  const cs = it.consensus || {};
  const price = priceEntry(prices, it.name);
  const fs = factScoreForItem(it, prices, rankItems(snap, (it.category && it.category.key) || "all").items);
  return `<article class="h52-card h52-rising mc-b-widget" data-frag="home-rising" data-card="rising" data-rising-slug="${esc(it.slug)}" data-fb-reveal>
    <div class="h52-card-head">
      <h2 class="h52-card-title">인기 급상승</h2>
      <a class="h52-card-arrow" href="/explore?sort=trending#catalog" aria-label="급상승 제품 보기">${icon("chevronRight", "", 18)}</a>
    </div>
    <div class="h52-rising-body mc-b">
      <span class="h52-rising-copy mc-b-copy">
        <a class="h52-rising-name" href="${esc(checkPath(it.slug))}">${esc(it.name)}</a>
        <span class="h52-rising-badges"><span class="h52-rising-pill">${icon("up", "", 13)}<strong>${esc(String(pick.delta))}위 상승</strong></span>${mcardScore(fs, { cls: "mc-b-score" })}</span>
        <span class="h52-rising-price mc-b-price">${cardPriceLink(it, price, { cls: "pc-price mc-price", amountCls: "pc-amount" })}</span>
        <span class="h52-rising-meta">AI ${cs.of || 6}곳 중 ${cs.mentioned ?? 0}곳 언급${it.category && it.category.rank ? ` · GenRank ${esc(String(it.category.rank))}위` : ""}</span>
        <span class="h52-rising-src">${gnItemLinks(it, { cls: "pc-gr h52-rising-gr" })}</span>
        <span class="h52-rising-add">${cartAddIconBtn(it, { cls: "mc-b-add" })}</span>
      </span>
      <a class="h52-rising-media mc-b-media" href="${esc(checkPath(it.slug))}" tabindex="-1" aria-hidden="true">${cardPhoto(it, price, { imgCls: "h52-rising-img", phCls: "pc-ph", monoCls: "pc-mono", icCls: "pc-ph-ic" })}</a>
    </div>
  </article>`;
}

/** 홈 내 목록 카드 — v5.3: 담긴 첫 제품(사진·이름·원형 점수 배지·N일/N주 최저가 배지·가격·목표가 도달 1줄). JS가 첫 항목으로 갱신. */
export function homeListCardHtml({ snap, item, fs, prices = {}, count = 1 }) {
  const it = item;
  const price = priceEntry(prices, it.name);
  const hist = Array.isArray(price && price.history) ? price.history : [];
  const live = !!(price && price.configured && price.matched && price.amount);
  const stats = live ? priceHistoryStats(hist, price.amount) : priceHistoryStats([], null);
  const statusState = live ? (stats.state === "history" ? "recent-low" : "observing") : "pending";
  const status = live ? (stats.state === "history" ? stats.primary : "오늘 관측 시작") : "가격 확인 후 계산";
  const statusSub = live && stats.state === "history" ? stats.secondary : "";
  const img = priceImage(price);
  const href = checkPath(it.slug);
  // v5.3 마스터 카드 B — 좌측 이름·에메랄드 점수 알약·최저가 배지·큰 가격·북마크(빼기)/ 우측 썸네일
  return `<div class="h52-list-item mc-b" data-home-list data-home-list-item data-item="${esc(it.slug)}" data-list-slug="${esc(it.slug)}" data-list-price="${live ? esc(String(Math.round(Number(price.amount)))) : ""}" data-thumb="${img ? "live" : "placeholder"}">
    <div class="h52-list-info mc-b-copy">
      <a class="h52-list-name" href="${esc(href)}">${esc(it.name)}</a>
      <p class="h52-list-top">${mcardScore(fs, { cls: "h52-list-score mc-b-score" })}<span class="h52-status-pill" data-price-status="${statusState}"${live ? ` data-price-badge data-price-badge-state="${esc(stats.state)}"` : ""}>${esc(status)}</span></p>
      <p class="h52-list-price mc-b-price">${cardPriceLink(it, price, { cls: "pc-price mc-price", amountCls: "pc-amount" })}</p>
      ${statusSub ? `<p class="h52-list-hist" data-list-hist>${esc(statusSub)}</p>` : ""}
      <p class="h52-list-acts"><button class="h52-list-x" type="button" data-home-remove="${esc(it.slug)}" aria-label="${esc(it.name)} 내 목록에서 빼기">${icon("trash", "", 13)}</button><a class="h52-list-more" href="/cart">${count > 1 ? `외 ${esc(String(count - 1))}개 · 전체 진단 →` : "내 목록 진단 →"}</a></p>
      <p class="h52-list-target" data-list-target hidden></p>
    </div>
    <a class="h52-list-thumb mc-b-media" href="${esc(href)}" tabindex="-1" aria-hidden="true">${cardPhoto(it, price, { imgCls: "h52-list-img", phCls: "pc-ph", monoCls: "pc-mono", icCls: "pc-ph-ic" })}</a>
  </div>`;
}

export function homeMyListCard(snap, prices = {}) {
  return `<article class="h52-card h52-mylist" data-card="mylist" id="my-lists" data-home-unified data-unified-list data-fb-reveal>
    <div class="h52-card-head">
      <h2 class="h52-card-title">내 목록</h2>
      <span class="h52-card-sub"><strong data-cart-count>0</strong>개 담김</span>
      <a class="h52-card-arrow" href="/cart" aria-label="내 목록 열기">${icon("chevronRight", "", 18)}</a>
    </div>
    <div class="h52-list-host" data-home-list-host></div>
    <div class="h52-list-empty" data-home-empty>
      <p class="h52-list-empty-t">아직 담긴 상품이 없어요.</p>
      <p class="h52-list-empty-s">장바구니 캡처를 올리거나 마음에 드는 상품을 담아 보세요.</p>
      <div class="h52-list-empty-acts">
        <button class="btn btn-ghost btn-sm" type="button" data-cart-open-scan>${icon("image", "", 15)} 장바구니 캡처</button>
        <a class="btn btn-ghost btn-sm" href="/explore">상품 담기 ${icon("arrowRight", "", 13)}</a>
      </div>
    </div>
  </article>`;
}

/** 카드 편집 — 표시/숨김·순서(맨 앞으로) 토글. localStorage factbadge.home.layout.v1. */
function homeCardEditPanel() {
  const cards = [
    ["duel", "맞춰보세요 (오늘의 비교)"], ["reco", "추천"], ["rank", "순위"], ["rising", "인기 급상승"], ["mylist", "내 목록"],
  ];
  const rows = cards.map(([id, label], i) => `<li class="h52-edit-row" data-edit-row="${id}">
      <label class="h52-edit-check"><input type="checkbox" data-bento-toggle="${id}" checked><span>${esc(label)}</span></label>
      <span class="h52-edit-pos"><button type="button" class="h52-edit-btn" data-bento-move="up" data-bento-card="${id}" aria-label="${esc(label)} 앞으로">↑</button><button type="button" class="h52-edit-btn" data-bento-move="down" data-bento-card="${id}" aria-label="${esc(label)} 뒤로">↓</button></span>
    </li>`).join("");
  return `<div class="h52-edit" data-bento-edit-panel hidden>
    <p class="h52-edit-h">카드 편집 <span>표시할 카드와 순서를 바꿀 수 있어요 · 이 브라우저에만 저장</span></p>
    <ul class="h52-edit-list">${rows}</ul>
    <button type="button" class="btn btn-ghost btn-sm" data-bento-reset>기본 배치로 되돌리기</button>
  </div>`;
}

// ---------- pages ----------

// 홈 SEO — 인기 검증 제품 요약 (서버 렌더 실데이터).
function homePopularSummary(snap, prices = {}) {
  const items = realRankItems(snap, "all").items.slice(0, 8);
  if (!items.length) return "";
  const rows = items.map((it, i) => {
    const fs = factScoreForItem(it, prices, items);
    const sc = scoreShown(fs);
    const cs = it.consensus || {};
    const cat = it.category || {};
    return `<li class="hv-pop-row" data-item="${esc(it.slug)}">
      <span class="hv-pop-n">${i + 1}</span>
      <div class="hv-pop-body">
        <a class="hv-pop-name" href="${esc(checkPath(it.slug))}">${esc(it.name)}</a>
        <p class="hv-pop-meta">${esc(cat.name || "")} · GenRank ${esc(String(cat.rank ?? "-"))}위/${esc(String(cat.total ?? "-"))} · AI ${cs.of || 6}곳 가운데 ${cs.mentioned ?? 0}곳 언급${cs.meanRank !== null && cs.meanRank !== undefined ? ` · 평균 ${cs.meanRank}위` : ""}</p>
        ${radarTagHtml(it, { cls: "hv-pop-radar" })}
        ${gnSrc(snap, it, { kinds: "eqc", cls: "gn-src-xs" })}
      </div>
      <span class="hv-pop-score">${factScoreChip(fs)}</span>
      ${slotFor(it, prices, { size: "ps-sm" })}
    </li>`;
  }).join("");
  return `<section class="hv-sec hv-pop-sec" id="popular-verified" aria-label="인기 검증 제품">
    <div class="v4-shell hv-wrap">
      <div class="hv-sec-head">
        <p class="hv-eyebrow">인기 검증 제품 요약</p>
        <h2 class="hv-sec-title">지금 가장 많이 검증된 제품 8개</h2>
        <p class="hv-sec-sub">GenRank.com ${esc(snap.meta.week_label)} AI 6곳 합의(언급 수 → 평균 순위 → 카테고리 순위) 기준 상위 8개입니다. 팩트 점수는 측정 가능한 항목만으로 계산하며, 측정할 수 없는 항목은 숫자를 만들지 않습니다.</p>
      </div>
      <ol class="hv-pop-list">${rows}</ol>
    </div>
  </section>`;
}

// 홈 SEO — 카테고리별 AI 1위 표 (실데이터 · GenRank.com 원문 링크 + 측정 주).
function homeCategoryTable(snap, prices = {}) {
  const cats = categoriesOf(snap).slice().sort((a, b) => (b.count || 0) - (a.count || 0) || String(a.key).localeCompare(String(b.key)));
  const rows = [];
  for (const c of cats) {
    if (rows.length >= 16) break;
    const pool = realRankItems(snap, c.key, { fallback: false }).items;
    const top = pool[0];
    if (!top) continue;
    const fs = factScoreForItem(top, prices, pool);
    const sc = scoreShown(fs);
    const cs = top.consensus || {};
    const l = top.links || {};
    rows.push(`<tr data-item="${esc(top.slug)}"><th scope="row">${esc(c.label || c.name)}</th><td><a href="${esc(checkPath(top.slug))}">${esc(top.name)}</a></td><td>AI ${cs.of || 6}곳 가운데 ${cs.mentioned ?? 0}곳 언급${cs.meanRank !== null && cs.meanRank !== undefined ? ` · 평균 ${cs.meanRank}위` : ""}</td><td><strong>${sc.text === null ? "-" : esc(sc.text)}</strong>점</td><td class="hv-cat-src">${l.genrankCategory ? `<a href="${esc(l.genrankCategory)}" target="_blank" rel="noopener">카테고리 원문</a>` : ""}${l.genrankEntity ? ` · <a href="${esc(l.genrankEntity)}" target="_blank" rel="noopener">항목 원문</a>` : ""}<span>출처: GenRank.com · ${esc(snap.meta.week_label)}</span></td></tr>`);
  }
  if (!rows.length) return "";
  return `<section class="hv-sec hv-cat-sec" id="category-ai-top" aria-label="카테고리별 AI 1위">
    <div class="v4-shell hv-wrap">
      <div class="hv-sec-head">
        <p class="hv-eyebrow">카테고리별 AI 1위</p>
        <h2 class="hv-sec-title">${esc(String(snap.meta.counts?.categories || cats.length))}개 쇼핑 카테고리의 AI 6곳 합의 1위</h2>
        <p class="hv-sec-sub">제품이 많은 상위 16개 카테고리에서 AI 6곳이 가장 많이 언급한 개별 제품(브랜드 항목 제외)을 정리했습니다. 셀 오른쪽의 원문 링크로 GenRank.com의 실제 순위·측정 주를 직접 확인할 수 있어요.</p>
      </div>
      <div class="table-wrap"><table class="tbl hv-cat-table"><caption>출처: GenRank.com · ${esc(snap.meta.week_label)} · ${esc(snap.meta.edition_label)} · 방법론 v${esc(snap.meta.methodology_version)}</caption>
        <thead><tr><th>카테고리</th><th>AI 1위 제품</th><th>AI 6곳 합의</th><th>팩트 점수</th><th>GenRank 원문 · 출처</th></tr></thead>
        <tbody>${rows.join("")}</tbody></table></div>
    </div>
  </section>`;
}

// 홈 SEO — 팩트 점수 산출 기준 요약.
function homeScoreGuide() {
  const W = FACT_SCORE_WEIGHTS;
  const rows = [
    ["AI 6곳 합의", W.ai, "언급한 AI 수(0~6 → 최대 30점) + 평균 순위(최대 20점). AI 0/6 언급이면 정확히 0점.", "GenRank.com 실측"],
    ["순위 안정성", W.stability, "최근 4주 순위 변화(최대 8점) + 4주 평균 순위 수준(최대 7점). 이력 2주 미만이면 채점하지 않음.", "GenRank.com 4주 추이"],
    ["가격 경쟁력", W.price, "같은 카테고리 실제 최저가 중앙값 대비 저렴한 비율(0~20점). 표본 3개 미만이면 채점하지 않음.", "Serper.dev Google Shopping 최저가"],
    ["실구매 평가", W.rating, "평점(최대 10점) + 리뷰 수 신뢰 가중치(최대 5점). 별점이 없으면 ‘별점 없음’으로 표시.", "Google Shopping rating · 검색 리치 스니펫"],
  ].map(([name, w, how, src]) => `<tr><th scope="row">${esc(name)}</th><td><strong>${w}점</strong></td><td>${esc(how)}</td><td>${esc(src)}</td></tr>`).join("");
  return `<section class="hv-sec hv-score-sec" id="fact-score-guide" aria-label="팩트 점수 산출 기준">
    <div class="v4-shell hv-wrap">
      <div class="hv-sec-head">
        <p class="hv-eyebrow">팩트 점수 산출 기준</p>
        <h2 class="hv-sec-title">100점은 거품 없이 네 가지 항목으로만 계산해요</h2>
        <p class="hv-sec-sub">측정할 수 없는 항목은 숫자를 만들지 않고, 측정 가능한 항목만으로 100점 환산해 ‘잠정’ 배지와 산출 근거를 함께 표시합니다.</p>
      </div>
      <div class="table-wrap"><table class="tbl hv-score-table"><thead><tr><th>항목</th><th>배점</th><th>산정 기준</th><th>데이터 출처</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="hv-src-foot">밴드: 80점 이상 매우 높음 · 65점 이상 높음 · 50점 이상 보통 · 35점 이상 낮음 · 그 미만 매우 낮음. 전체 산정식은 <a href="/about#fact-score">소개 페이지</a>에서 공개합니다.</p>
    </div>
  </section>`;
}

// 홈 SEO — 자주 묻는 질문 (본문 + FAQPage JSON-LD 공용).
function homeFaqList(snap) {
  const m = snap.meta || {};
  const modelNames = (m.models || []).map((x) => x.name).filter(Boolean).join(" · ");
  return [
    { q: "팩트쇼핑은 어떤 서비스인가요?", a: `광고가 아니라 AI 6곳(${modelNames || "AI 6곳"})의 합의와 인용 출처로 제품을 검증하는 서비스입니다. 제품명이나 스토어 링크를 넣으면 3초 결론, AI 6곳 합의 순위, 인용 출처 1줄, 최저가 비교, 실구매 별점을 한 화면에 보여 줍니다.` },
    { q: "AI 6곳 합의는 어떤 데이터인가요?", a: `GenRank.com API v2가 매주 측정하는 한국어 색인 AI 6곳의 답변에서 이 제품을 언급한 AI 수(0~6곳), 평균 순위, 1순위 횟수를 계산합니다. 측정 주(${m.week_label || ""})와 개별 제품·질문·카테고리 원문 링크를 모든 카드에 표시합니다.` },
    { q: "팩트 점수 100점은 어떻게 계산하나요?", a: `AI 6곳 합의 ${FACT_SCORE_WEIGHTS.ai}점 + 순위 안정성 ${FACT_SCORE_WEIGHTS.stability}점 + 가격 경쟁력 ${FACT_SCORE_WEIGHTS.price}점 + 실구매 평가 ${FACT_SCORE_WEIGHTS.rating}점입니다. 측정할 수 없는 항목은 숫자를 만들지 않고, 측정 가능한 항목만으로 100점 환산해 잠정으로 표시합니다.` },
    { q: "최저가와 별점은 어디서 가져오나요?", a: "Serper.dev Google Shopping에서 실제 최저가·판매처·상품 사진·평점을 조회합니다(72시간 캐시). 별점이 비어 있으면 상품명 그대로의 Google 검색 유기 결과 중 해당 제품과 일치하는 쇼핑몰·상품 페이지의 리치 스니펫 별점만 사용하고, 둘 다 없으면 ‘별점 없음’으로 표시합니다. 가짜 가격·가짜 별점은 만들지 않습니다." },
    { q: "AI 거품·편향 탐지기(/radar)는 무엇을 보여 주나요?", a: `같은 스냅샷(${m.week_label || ""})에서 인용 출처 편중(블로그·커뮤니티 비중), 국내 AI와 글로벌 AI의 의견 불일치, 카테고리 1~3위인데 AI 언급이 적은 제품, 4주 순위 급변동을 자동 계산해 근거 수치와 원문 링크로 보여 줍니다. 개별 제품 상세(/check/{slug})에도 그 제품에 걸린 신호를 ‘이 제품의 편향·거품 진단’(#radar-check) 블록으로 통합해 보여 줍니다.` },
    { q: "내 목록·장바구니 팩트 진단(/cart)은 어떻게 쓰나요?", a: `저장한 제품과 장바구니를 하나의 ‘내 목록’으로 합쳤습니다. 카드와 상세의 ‘담기’ 버튼으로 최대 ${CART_MAX}개 상품을 담으면, 한 번에 유지 / 교체 검토 / 직접 확인 필요로 진단하고 같은 카테고리 AI 합의가 더 높은 대체품·절약 가능 금액·개별 제품의 편향·거품 신호 1줄을 함께 보여 줍니다. 가격이 확인되지 않은 항목은 금액을 지어내지 않고 ‘가격 확인 후 계산’으로 표시합니다.` },
    { q: "저장한 제품과 장바구니는 어디에 저장되나요?", a: "계정·로그인 없이 이 브라우저의 localStorage(factbadge.cart.v1)에만 저장됩니다. 업데이트 전 저장(북마크) 항목(factbadge.v1.bookmarks)은 자동으로 읽어 중복 없이 내 목록에 합칩니다. 서버로 보내지 않으며, 진단 결과는 ?items=주소로 공유할 수 있습니다." },
  ];
}

function homeFaqSection(snap) {
  const faq = homeFaqList(snap);
  const rows = faq.map((f) => `<details class="faq hv-faq"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("");
  return `<section class="hv-sec hv-faq-sec" id="faq" aria-label="자주 묻는 질문">
    <div class="v4-shell hv-wrap">
      <div class="hv-sec-head">
        <p class="hv-eyebrow">자주 묻는 질문</p>
        <h2 class="hv-sec-title">처음 오셨다면 먼저 확인하세요</h2>
      </div>
      <div class="faqs">${rows}</div>
    </div>
  </section>`;
}

// ================= v5.2: 장바구니 검증(cart scan) 공용 UI — 홈·/verify·/cart =================
// 선형 영수증/장바구니 일러스트(드롭존용) — 이모지 없이 선 아이콘.
const CART_RECEIPT_SVG = `<svg class="cs-receipt-svg" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="30" y="22" width="44" height="58" rx="6"/><path d="M38 34h28M38 44h28M38 54h18"/><path d="M82 42h12a6 6 0 0 1 6 6v44a6 6 0 0 1-6 6H58a6 6 0 0 1-6-6V86"/><path d="M64 70h24M64 80h16"/><circle cx="88" cy="70" r="0.6" fill="currentColor"/></svg>`;

/** v5.5: 홈 푸터 SEO 블록 안 실측 반전 팩트 한 줄(홈 벤토 레이아웃은 건드리지 않음). */
function homeFindingsLine(snap) {
  const f = buildFindings(snap);
  if (!f) return "";
  const r = f.radar, w = f.weekly;
  const ugcPct = r.citeTotal ? Math.round((r.bucketCounts.ugc / r.citeTotal) * 1000) / 10 : 0;
  return `<p class="h52-findings-line" data-home-findings data-findings="home-line">실측 반전 팩트 — 인용 ${r.citeTotal}건 중 블로그·커뮤니티 <strong>${ugcPct}%</strong> · 국내 AI만 <strong>${r.naverOnly}</strong> vs 글로벌 AI만 <strong>${r.globalOnly}</strong> · 1~3위 저합의 <strong>${r.catTop3Low}개</strong>${w && w.available ? ` · 지난주 대비 AI 합의 변동 <strong>${w.consensusChanged}개</strong>` : ""} · <a href="/about#findings">근거·원문 ${f.facts.length}가지 보기</a></p>`;
}

function cartScannerHtml({ variant = "home" } = {}) {
  const idp = `cs-${variant}`;
  const isVerify = variant === "verify";
  return `<section class="cs-scan cs-scan-${variant}${isVerify ? " cs-scan-drop" : ""}" data-cart-scan data-cs-variant="${esc(variant)}" aria-label="장바구니 검증">
    ${isVerify ? "" : `<div class="cs-head">
      <p class="cs-kicker">${icon("cart", "", 14)}<span>장바구니 검증</span></p>
      <h2 class="cs-title">쿠팡·네이버 장바구니 캡처를 올리면 한 번에 팩트 진단해요.</h2>
      <p class="cs-sub">캡처 이미지를 끌어다 놓거나 붙여넣기(<kbd>Ctrl</kbd>+<kbd>V</kbd>) 하면 상품명을 읽어 확인 목록을 만들어 드려요. 확인·수정 후 <strong>한 번에 팩트 진단</strong>을 누르면 <a href="/cart">내 목록</a>에서 AI 6곳 합의로 유지·교체 검토를 판정합니다.</p>
    </div>`}
    <div class="cs-drop-zone">
      <button type="button" class="cs-guide-link" data-cs-guide aria-expanded="false" aria-controls="${idp}-guide">이미지 가이드 ${icon("arrowRight", "", 14)}</button>
      <p class="cs-guide" id="${idp}-guide" data-cs-guide-box hidden>쿠팡·네이버 쇼핑의 <strong>장바구니</strong> 화면에서 상품명과 가격이 함께 보이게 캡처해 주세요. 상품이 여러 개면 담긴 목록 전체가 한 화면에 들어오는 캡처가 좋아요. 상품명만 읽고 이미지·키는 저장하지 않아요.</p>
      <div class="cs-drop" data-cs-drop role="button" tabindex="0" aria-label="장바구니 캡처 이미지 올리기">
        <span class="cs-drop-ic" aria-hidden="true">${isVerify ? CART_RECEIPT_SVG : icon("image", "", 26)}</span>
        <span class="cs-drop-main"><strong>${isVerify ? "장바구니 이미지를 붙여넣거나 선택" : "장바구니 캡처 올리기"}</strong><span>드래그 · 파일 선택 · Ctrl+V 붙여넣기 (PNG · JPG · WEBP)</span></span>
        <input class="cs-file" type="file" accept="image/png,image/jpeg,image/webp" data-cs-file hidden>
      </div>
      ${isVerify ? `<button type="button" class="cs-go-round" data-cs-go-round aria-label="장바구니 이미지 분석 시작" disabled>${icon("arrowRight", "", 22)}</button>` : ""}
    </div>
    <p class="cs-status" data-cs-status role="status" aria-live="polite" hidden></p>
    <details class="cs-textbox" data-cs-textbox>
      <summary>${isVerify ? "텍스트·링크로 직접 붙여넣기" : "캡처가 없을 때 — 상품명·쿠팡/네이버 링크를 여러 줄로 붙여넣기"}</summary>
      <label class="sr-only" for="${idp}-text">상품명 또는 링크 여러 줄</label>
      <textarea id="${idp}-text" class="cs-textarea" data-cs-text rows="4" placeholder="한 줄에 하나씩 입력하세요&#10;애플 에어팟 프로 3&#10;https://www.coupang.com/vp/products/...&#10;다이슨 에어랩"></textarea>
      <button class="btn btn-ghost btn-sm" type="button" data-cs-text-go>줄 목록 확인하기</button>
    </details>
    <div class="cs-review" data-cs-review hidden>
      <p class="cs-review-h" data-cs-review-h>이 상품 0개로 진단할까요?</p>
      <ul class="cs-list" data-cs-list></ul>
      <div class="cs-add-row">
        <label class="sr-only" for="${idp}-add">상품명 직접 추가</label>
        <input id="${idp}-add" class="cs-add-input" data-cs-add-input type="text" placeholder="상품명 직접 추가" maxlength="120">
        <button class="btn btn-ghost btn-sm" type="button" data-cs-add-btn>추가</button>
      </div>
      <div class="cs-review-acts">
        <button class="btn btn-ok" type="button" data-cs-go>한 번에 팩트 진단 ${icon("arrowRight", "", 15)}</button>
        <button class="btn btn-ghost btn-sm" type="button" data-cs-reset>초기화</button>
      </div>
      <p class="cs-note">체크를 해제하거나 상품명을 고치고 직접 추가할 수 있어요. 이미지와 OCR 키는 저장하거나 로그에 남기지 않습니다.</p>
    </div>
  </section>`;
}

// /verify "이번 주 최고의 제품" 카드 — 1위 가로형(사진 있는 제품 우선) + 2·3위 미니 카드.
export function vfTopProducts(snap, prices) {
  const items = realRankItems(snap, "all").items;
  const top3 = preferWithPhoto(items, (n) => !!priceImage(priceEntry(prices, n))).slice(0, 3);
  return top3;
}

function vfTopCard(snap, prices, top3) {
  const first = top3[0];
  if (!first) return "";
  const price = priceEntry(prices, first.name);
  const fs = factScoreForItem(first, prices, top3);
  const ratingLive = price.configured && price.matched && price.rating && Number(price.rating) > 0;
  const ratingTxt = `★ ${esc(Number(price.rating).toFixed(1))}${price.ratingCount ? ` · 리뷰 ${esc(Number(price.ratingCount).toLocaleString("ko-KR"))}` : ""}`;
  const mini = (it, rank) => {
    const p = priceEntry(prices, it.name);
    const f = factScoreForItem(it, prices, top3);
    return `<a class="vf-mini mc-b" href="${esc(checkPath(it.slug))}" data-vf-rank="${rank}" data-mcard="b" data-thumb="${priceImage(p) ? "live" : "placeholder"}">
      <span class="vf-mini-copy mc-b-copy">
        <span class="vf-mini-top"><span class="vf-mini-n">${rank}위</span></span>
        <span class="vf-mini-name">${esc(it.name)}</span>
        <span class="vf-mini-row">${mcardScore(f, { cls: "mc-b-score" })}<span class="vf-mini-price">${(p.configured && p.matched && p.amount) ? esc((formatWon(p.amount) || "").replace(/원$/, "") + "원 부터") : "가격 비교"}</span></span>
      </span>
      <span class="vf-mini-media mc-b-media">${cardPhoto(it, p, { imgCls: "vf-mini-img", phCls: "pc-ph", monoCls: "pc-mono", icCls: "pc-ph-ic" })}</span>
    </a>`;
  };
  // v5.3 마스터 카드 B — /verify 이번 주 1위 대표 카드 (별점은 점수 알약 아래 · AI 언급 줄·출처 줄 제거)
  return `<section class="vf-top h52-card" data-frag="vf-top" aria-label="이번 주 1위">
    <div class="h52-card-head">
      <h2 class="h52-card-title">이번 주 1위</h2>
      <span class="vf-info" title="AI 6곳 합의(언급 수 → 평균 순위 → GenRank 카테고리 순위) 기준 이번 주 상위 3개 개별 제품이에요." aria-hidden="true">${icon("info", "", 15)}</span>
      <a class="h52-card-arrow" href="/ranking" aria-label="순위 전체 보기">${icon("chevronRight", "", 18)}</a>
    </div>
    <div class="vf-top-grid">
      <div class="vf-first pc-main mc-b" data-vf-rank="1" data-mcard="b" data-item="${esc(first.slug)}" data-thumb="${priceImage(price) ? "live" : "placeholder"}">
        <div class="pc-main-copy mc-b-copy vf-first-copy">
          <p class="vf-first-kicker">1위 <span class="vf-first-gr">GenRank ${esc(String(first.category?.rank ?? "-"))}위</span></p>
          <h3 class="pc-main-name vf-first-name"><a href="${esc(checkPath(first.slug))}">${esc(first.name)}</a></h3>
          <p class="vf-first-meta">${mcardScore(fs, { cls: "mc-b-score" })}</p>
          ${ratingLive ? `<p class="vf-first-rating"><span class="vf-rating" title="Google Shopping 실측 별점">${ratingTxt}</span></p>` : ""}
          <p class="vf-first-price mc-b-price">${cardPriceLink(first, price, { cls: "pc-price mc-price", amountCls: "pc-amount" })}</p>
          <div class="vf-first-acts">${cartAddIconBtn(first, { cls: "mc-b-add" })}<a class="podium-go" href="${esc(checkPath(first.slug))}">검증 결과 보기 ${icon("arrowRight", "", 13)}</a></div>
        </div>
        <a class="vf-first-media mc-b-media pc-main-media" href="${esc(checkPath(first.slug))}" aria-label="${esc(first.name)} 검증 결과 보기" tabindex="-1">${cardPhoto(first, price, { imgCls: "vf-first-img", phCls: "pc-ph", monoCls: "pc-mono", icCls: "pc-ph-ic" })}</a>
      </div>
      <div class="vf-side">
        ${top3[1] ? mini(top3[1], 2) : ""}
        ${top3[2] ? mini(top3[2], 3) : ""}
      </div>
    </div>
    <p class="vf-top-src">${gnItemLinks(first, { cls: "pc-gr vf-gr" })}${top3[1] ? gnItemLinks(top3[1], { cls: "pc-gr vf-gr", q: false }) : ""}${top3[2] ? gnItemLinks(top3[2], { cls: "pc-gr vf-gr", q: false }) : ""}</p>
  </section>`;
}

function vfPromoCard(snap) {
  return `<aside class="vf-promo h52-card" data-frag="vf-promo" aria-label="팩트쇼핑에서 쇼핑하기">
    <div class="h52-card-head">
      <h2 class="h52-card-title">팩트쇼핑에서 쇼핑하기</h2>
      <a class="h52-card-arrow" href="/explore" aria-label="둘러보기">${icon("chevronRight", "", 18)}</a>
    </div>
    <p class="vf-promo-copy">가격 비교,<br>최고의 제품을 바로 찾아보세요.</p>
    <div class="vf-promo-flow" aria-hidden="true"><span>가격 비교</span><i>→</i><span>팩트 점수</span><i>→</i><span>대체 1위</span></div>
    <div class="vf-promo-pills" aria-hidden="true">
      <span class="vf-promo-pill vf-pill-1">4주간 1위</span>
      <span class="vf-promo-pill vf-pill-2">AI 6곳 합의</span>
      <span class="vf-promo-pill vf-pill-3">하락세 입니다</span>
      <span class="vf-promo-pill vf-pill-4">최근 4주간 최저가예요</span>
      <span class="vf-promo-pill vf-pill-5">블로그 인용 체크</span>
      <span class="vf-promo-pill vf-pill-6">1클릭 교체</span>
    </div>
  </aside>`;
}

export function renderHome({ snap, freshness, simQuery = "", prices = {}, reviews = null, now = Date.now(), hydrate = null }) {
  const chips = HERO_CHIPS;
  const m = snap.meta || {};
  const duel = homeDuelPick(snap, now);
  const hero = `<section class="h52-hero">
    <div class="h52-shell">
      <h1 class="h52-title" data-fb-reveal>이 ${v4HeroChip(chips[0])} 정말 괜찮은 제품일까요?</h1>
      <p class="h52-moment" data-user-moment>${esc(USER_MOMENT)} — 결제 전 3초 검증</p>
      <div class="h52-mode-wrap" data-mode-wrap data-mode="verify">
        ${v4SearchForm()}
        ${v4ModeSwitch("verify")}
        <div class="h52-scan-host" data-cart-scan-host hidden>${cartScannerHtml({ variant: "home" })}</div>
      </div>
    </div>
  </section>`;
  const cards = [
    ["duel", homeDuelWidget(duel, snap, prices, now)],
    ["reco", homeRecoCard(snap, prices, reviews)],
    ["rank", homeRankCard(snap, prices, "all")],
    ["rising", homeRisingCard(snap, prices)],
    ["mylist", homeMyListCard(snap, prices)],
  ].filter(([, html]) => html);
  // v5.3: 히어로 알약 아이콘 동기화 — 항목마다 같은 순환 제품에 맞는 선형 SVG를 데이터에 함께 실어 보냅니다.
  const data = `<script type="application/json" id="v4-chip-data">${JSON.stringify(chips.map((c) => ({ l: c.label, t: c.thumb, i: illustration(c.thumb, 22) }))).replace(/</g, "\\u003c")}</script>`;
  const body = `${hero}
  ${banner(freshness, simQuery)}
  <section class="h52-bento" aria-label="팩트쇼핑 추천 벤토">
    <div class="h52-shell">
      <div class="h52-grid" data-bento-grid data-home-bento data-fb-stagger>
        ${cards.map(([id, html]) => html).join("")}
      </div>
      <div class="h52-bento-foot">
        <button type="button" class="h52-pill-btn" data-bento-edit aria-expanded="false" aria-controls="h52-edit-panel">${icon("list", "", 15)}<span>카드 편집</span></button>
        <a class="h52-about" href="/about">팩트쇼핑 알아보기</a>
      </div>
      ${homeCardEditPanel()}
    </div>
  </section>
  ${data}${hydrateScript(hydrate)}`;
  // v5.3: 홈 카드 아래 SEO/안내 블록은 공통 <footer> 내부로 이동합니다(벤토·버튼 아래는 깨끗하게).
  const footerExtra = `<section class="h52-seo" aria-label="팩트쇼핑 데이터 출처와 기준">
    <div class="h52-shell">
      <p class="h52-seo-line">팩트쇼핑(FACT shopping)은 <a href="${SITE.grBase}" target="_blank" rel="noopener">GenRank.com</a>과 별개로 운영하는 독립 제품 검증 도구이며, 모든 순위·인용은 <strong>출처: GenRank.com · ${esc(m.week_label || "")}</strong> 실측값을 원문 링크와 함께 인용합니다. <a href="/about">데이터·방법론 전체 보기</a> · <a href="/radar">AI 거품·편향 탐지기</a> · <a href="/cart">장바구니 팩트 진단</a></p>
      ${homeFindingsLine(snap)}
      <details class="h52-seo-fold" data-home-seo-fold>
        <summary>팩트쇼핑 자세히 보기 — 인기 제품 8개 · 카테고리별 AI 1위 · 100점 산정 기준 · 자주 묻는 질문</summary>
        <div class="h52-seo-body">
          ${homePopularSummary(snap, prices)}
          ${homeCategoryTable(snap, prices)}
          ${homeScoreGuide()}
          ${homeFaqSection(snap)}
        </div>
      </details>
    </div>
  </section>`;
  const faq = homeFaqList(snap);
  const jsonLd = [
    {
      "@context": "https://schema.org", "@type": "WebApplication", name: "팩트쇼핑 (FACT shopping)", url: SITE.base, applicationCategory: "ShoppingApplication",
      operatingSystem: "Web", description: SITE.description,
      offers: { "@type": "Offer", price: "0", priceCurrency: "KRW" },
      publisher: { "@type": "Organization", name: "FACT shopping" },
    },
    {
      "@context": "https://schema.org", "@type": "FAQPage",
      mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    },
  ];
  return layout({
    snap,
    title: "팩트쇼핑 — 정말로 괜찮은 제품일까요? 결제 직전 3초 제품 검증 · AI 6곳 합의 순위 · 인용 출처 · 최저가 비교",
    description: `${USER_MOMENT_SHORT}. AI 6곳 합의 순위·인용 출처 1줄·최저가 비교와 ${REVISIT_LOOP}. 출처: GenRank.com · ${m.week_label || ""}.`,
    canonical: `${SITE.base}/`, ogImage: `${SITE.base}/og/home.png`, active: "home", body, jsonLd, bodyClass: "page-home page-home-v53", footerExtra,
  });
}

// v5.1: /saved 는 Worker가 /cart 로 301 리다이렉트합니다(기존 북마크·SEO 호환).
export function renderSaved({ snap, freshness, simQuery = "", items = "", prices = {}, hydrate = null }) {
  return renderCart({ snap, freshness, simQuery, items, prices, hydrate });
}

export function renderVerify({ snap, freshness, simQuery = "", prices = {}, now = Date.now(), hydrate = null }) {
  const m = snap.meta;
  const duel = dailyDuel(snap, now);
  const top5 = realRankItems(snap, "all").items.slice(0, 5);
  const top3 = vfTopProducts(snap, prices);
  const verifyTabs = [{ id: "verify", label: "제품" }, { id: "cart", label: "장바구니" }];
  const modeProduct = `<div class="vf-pane vf-pane-product" data-vf-pane="product">
      <header class="vf-head">
        <h1 class="vf-title" data-fb-reveal>정말 <span class="vf-u">최고의</span> 제품일까요?</h1>
        <p class="vf-moment" data-user-moment>${esc(USER_MOMENT_SHORT)} — 스토어 링크·유튜브·블로그 주소를 그대로 붙여넣어 3초 만에 확인하세요.</p>
        <form class="vf-search h52-search" action="/check" method="get" role="search" data-search-form data-v4-search-form data-fb-reveal>
          <label class="sr-only" for="q">제품명 · 스토어/유튜브/블로그 링크</label>
          <input id="q" name="q" type="search" inputmode="search" autocomplete="off" enterkeyhint="search" placeholder="제품명 · 스토어/유튜브/블로그 링크" value="" maxlength="400" required>
          <button type="button" class="vf-paste" data-vf-paste-url title="유튜브·블로그·스토어 주소를 붙여넣어요">URL 붙여넣기</button>
          <button class="h52-go vf-go" type="submit" aria-label="검증하기">${icon("arrowRight", "", 20)}</button>
        </form>
        <p class="v4-hint h52-hint" data-v4-hint hidden></p>
        ${v4ModeSwitch("verify", verifyTabs)}
      </header>
      <div class="vf-cards">
        ${vfTopCard(snap, prices, top3)}
        ${vfPromoCard(snap)}
      </div>
      ${top3[0] ? nextActionsHtml({ snap, p: top3[0], item: top3[0], prices, context: "verify" }) : ""}
    </div>`;
  const modeCart = `<div class="vf-pane vf-pane-cart" data-vf-pane="cart" hidden>
      <header class="vf-head">
        <h1 class="vf-title" data-fb-reveal>정말 <span class="vf-u">최고의</span> 제품만 선택했을까요?</h1>
      </header>
      ${cartScannerHtml({ variant: "verify" })}
      <div class="vf-cart-modes">${v4ModeSwitch("cart", verifyTabs)}</div>
    </div>`;
  const body = `<div class="vf-shell" data-verify-page>
    ${banner(freshness, simQuery)}
    <div class="vf-mode-wrap" data-mode-wrap data-mode="verify" data-vf-switch>
      ${modeProduct}
      ${modeCart}
    </div>
    <section class="verify-sec" id="today-compare">
      <h2 class="vf-duel-h">오늘의 비교 — ${esc(duel.a.name)} vs ${esc(duel.b.name)}</h2>
      <div class="duel-wrap" data-frag="verify-duel">${duelHtml(duel, prices, snap)}</div>
    </section>
  </div>`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "WebPage", name: "제품 검증 — 팩트쇼핑", description: "스토어 링크나 제품명으로 AI 6곳 합의 순위·인용 출처·최저가를 확인하는 제품 검증 페이지.", url: `${SITE.base}/verify`,
    isPartOf: { "@type": "WebSite", name: "팩트쇼핑 (FACT shopping)", url: SITE.base },
  };
  return layout({
    snap,
    title: "제품 검증 — 정말로 괜찮은 제품일까요? | 팩트쇼핑",
    description: `${USER_MOMENT_SHORT}. 스토어 링크·제품명·유튜브·네이버 블로그 주소를 넣으면 AI 6곳 합의 순위·인용 출처 1줄·최저가 비교와 3초 결론, 바로 할 일 3가지를 한 화면에 보여 줍니다. 출처: GenRank.com · ${m.week_label}.`,
    canonical: `${SITE.base}/verify`, ogImage: `${SITE.base}/og/verify.png`, active: "verify", body: body + hydrateScript(hydrate), jsonLd, bodyClass: "page-verify page-verify-v52",
  });
}

const GROUP_ICON = {
  electronics: "bolt", home: "storefront", fashion: "store", beauty: "spark", health: "shieldCheck",
  food: "cart", baby: "store", pets: "compass", sports: "trophy", office: "list",
};

// v4.5: any real Google Shopping thumbnail (matched price, or photo-only exact-product match).
// Shared by the /explore catalog cards and the “이번 주 추천” showcase only — /check keeps v4Thumb rules.
function priceImage(price) {
  // v5.2: configured 여부와 무관하게 사진이 있으면 보여 줍니다(정적 사진 폴백 맵 포함).
  return price && price.image ? price.image : null;
}

// v4.8: a Google Shopping thumbnail can fail later (expired URL, hotlink block). Each photo carries its
// monogram letter in `data-fb-mono`; app.js swaps a broken <img> for the honest monogram placeholder
// (keeps the SSR payload slim — no hidden duplicate markup per card).
function shopThumb(it, price) {
  const img = priceImage(price);
  const ch = Array.from(String(it.name || "?").trim())[0] || "?";
  if (img) {
    return `<img class="sc-img" src="${esc(img)}" alt="${esc(it.name)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-fb-mono="${esc(ch)}">`;
  }
  return `<span class="sc-ph" aria-hidden="true"><span class="sc-mono">${esc(ch)}</span>${icon(GROUP_ICON[it.group] || "bagCheck", "sc-ph-ic", 26)}</span>`;
}

function shopPriceBlock(it, price) {
  const links = price.links || priceLinks(it.name);
  const live = !!(price.configured && price.matched && price.amount);
  if (live) {
    const amount = formatWon(price.amount) || price.amountText || "";
    const alts = (price.alternates || []).filter((a) => a && a.mall && a.price).length;
    return `<a class="sc-price is-live" data-slot="price" data-price="live" data-price-q="${esc(it.name)}" href="${esc(price.link || links.naver)}" target="_blank" rel="noopener">
      <strong class="sc-amount">${esc(amount)}</strong><span class="sc-mall">${esc(price.mall || "Google Shopping")}</span>${alts ? `<span class="sc-alts">외 ${alts}곳</span>` : ""}
    </a>`;
  }
  return `<a class="sc-price is-compare" data-slot="price" data-price="compare" data-price-q="${esc(it.name)}" href="${esc(links.naver)}" target="_blank" rel="noopener" title="네이버 쇼핑에서 정확한 상품명으로 최저가 확인">
    <strong class="sc-amount">가격 비교</strong><span class="sc-mall">네이버 쇼핑</span>
  </a>`;
}

function shopMeta(it, price) {
  const bits = [];
  if (price.rating) bits.push(`★ ${Number(price.rating).toFixed(1)}${price.ratingCount ? ` · 리뷰 ${Number(price.ratingCount).toLocaleString("ko-KR")}` : ""}`);
  else if (price.imageOnly && price.imageSource && price.imageSource.mall) bits.push(`사진 ${price.imageSource.mall}`);
  const cs = it.consensus || {};
  bits.push(`AI ${cs.mentioned ?? 0}/${cs.of || 6} 언급`);
  return `<p class="sc-meta">${esc(bits.join(" · "))}</p>`;
}

// v5.2: /explore 6열 미니 카드 — 4요소(1:1 사진 · 제품명 · 최저가/점수 · 작은 메타 1줄)만 남긴 쇼핑몰 카드.
// 번호(07)·카테고리·판매처·외 N곳·풀폭 담기 버튼·카드별 출처 2줄 블록은 상세(/check)와 섹션 상단 표기로 이동했습니다.
function shopCard(it, prices, peers = [], index = null, snap = null) {
  return miniCard(it, prices, { ctx: "explore", peers: peers || [], snap, tag: "article" });
}

// ---------- v4 explore (hand-drawn sketch 2026-12-26) ----------

// v4.2: explore 인기 순위 TOP 4 — REAL individual products only (pure brand entries excluded);
// if a category has none, fall back to its full list so the grid never goes blank (brand slots are honest).
function exploreTop4Items(snap, tab) {
  const realProducts = realProductItems(snap);
  let pool = tab.id === "all" ? realProducts : realProducts.filter((it) => (tab.isGroup ? it.group === tab.group : it.category && it.category.key === tab.id));
  if (!pool.length) {
    const allProducts = productItems(snap);
    pool = tab.id === "all" ? allProducts : allProducts.filter((it) => (tab.isGroup ? it.group === tab.group : it.category && it.category.key === tab.id));
  }
  const top4 = [];
  for (const it of pool) {
    let i = top4.length;
    top4.push(it);
    while (i > 0 && compareByConsensus(top4[i - 1], top4[i]) > 0) { const t = top4[i - 1]; top4[i - 1] = top4[i]; top4[i] = t; i--; }
    if (top4.length > 4) top4.pop();
  }
  return top4;
}

function exploreTop4Html(snap, tab, prices) {
  const top4 = exploreTop4Items(snap, tab);
  return top4.map((it, i) => miniCard(it, prices, { ctx: "rank4", rank: i + 1, peers: top4, snap, tag: "li" })).join("");
}

function explodeEmptyNote(query, tab) {
  return query ? `‘${esc(query)}’와 일치하는 제품을 찾지 못했어요. 다른 검색어로 찾아보거나 전체 제품을 둘러보세요.` : "이 카테고리의 제품이 아직 없어요.";
}

/** v5.5: 현재 탭·목록의 실제 GenRank 카테고리 원문 링크 — 홈이 아니라 해당 카테고리 페이지로 연결. */
function tabCategoryLinks(snap, tab, items) {
  const out = [];
  const seen = new Set();
  const push = (url, name) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    out.push(`<a href="${esc(url)}" target="_blank" rel="noopener" data-gn-cat-link="${esc(name || "category")}">${esc(name || "카테고리")} 원문 ${icon("arrowUpRight", "", 11)}</a>`);
  };
  if (tab && tab.id && tab.id !== "all" && !tab.isGroup) {
    const sample = (items || []).find((it) => it && it.links && it.links.genrankCategory);
    if (sample) push(sample.links.genrankCategory, tab.name || (sample.category && sample.category.name));
    else push(grCategoryUrl(tab.id), tab.name);
  } else {
    for (const it of items || []) {
      if (it && it.links && it.links.genrankCategory) push(it.links.genrankCategory, (it.category && it.category.name) || "카테고리");
      if (out.length >= 2) break;
    }
  }
  return out.join("");
}

export function renderExplore({ snap, freshness, simQuery = "", prices = {}, reviews = null, cat = "all", sort = "popular", page = 1, q = "", hydrate = null }) {
  const m = snap.meta;
  const { tab, sort: sortObj, sortId, items, total, page: curPage, pages, pageSize, q: query } = exploreItems(snap, cat, sort, page, q);
  const tabs = categoryTabs(snap);
  const allProducts = productItems(snap);
  // v4.2: 인기 순위·캐러셀은 실제 개별 제품만 (순수 브랜드명 항목 제외).
  const realProducts = realProductItems(snap);
  // Filter first, then sort only the (small) candidate set — keeps /explore inside the Workers CPU budget.
  const unanimous = sortProducts(realProducts.filter((it) => it.consensus && it.consensus.of === 6 && it.consensus.mentioned === 6), "consensus").slice(0, 3);
  const rising = sortProducts(realProducts.filter((it) => (it.delta || 0) > 0), "trending").slice(0, 3);

  // Editorial banner carousel — slide 1: 2027 new-year; 2: real unanimous (warm coral); 3: real rising (royal blue).
  // Deliberately NOT locked to green: deep navy · royal blue · warm coral palettes (no fake discounts / prices).
  const slide1 = `<article class="ex-slide ex-slide-newyear" data-slide="0" aria-label="기획전 1: 새해는 새로운 마음으로">
    <div class="ex-sl-copy">
      <p class="ex-sl-kicker">2027 새해 준비</p>
      <h2 class="ex-sl-title">새해는<br>새로운 마음으로.</h2>
      <p class="ex-sl-lede">광고가 아니라 AI 6곳의 합의로 고른 새해 쇼핑 셀렉션.</p>
      <a class="ex-sl-btn" href="/explore?cat=all&amp;sort=popular#catalog">제품 둘러보기 ${icon("arrowRight", "", 14)}</a>
    </div>
    <div class="ex-sl-art" aria-hidden="true">
      <span class="ex-2027">2027</span>
    </div>
  </article>`;
  const slide2 = `<article class="ex-slide ex-slide-coral" data-slide="1" aria-label="기획전 2: 이주의 만장일치">
    <div class="ex-sl-copy">
      <p class="ex-sl-kicker">이주의 만장일치</p>
      <h2 class="ex-sl-title">AI 6곳이 모두 꼽은<br>만장일치 1위</h2>
      <a class="ex-sl-btn" href="${unanimous[0] ? esc(checkPath(unanimous[0].slug)) : "/ranking"}">${unanimous[0] ? `${esc(unanimous[0].name)} 보기` : "순위 보기"} ${icon("arrowRight", "", 14)}</a>
    </div>
    <ol class="ex-sl-list">${unanimous.map((it, i) => `<li data-slide-item="${esc(it.slug)}"><span class="ex-sl-n">${String(i + 1).padStart(2, "0")}</span><div><a href="${esc(checkPath(it.slug))}">${esc(it.name)}</a><span>${esc(it.categoryLabel || (it.category && it.category.name) || "")} · AI 6/6</span></div></li>`).join("")}</ol>
  </article>`;
  const slide3 = `<article class="ex-slide ex-slide-royal" data-slide="2" aria-label="기획전 3: 급상승 주목">
    <div class="ex-sl-copy">
      <p class="ex-sl-kicker">급상승 주목</p>
      <h2 class="ex-sl-title">지난주보다 순위가<br>오른 제품</h2>
      <a class="ex-sl-btn" href="/explore?cat=all&amp;sort=trending#catalog">급상승 제품 보기 ${icon("arrowRight", "", 14)}</a>
    </div>
    <ol class="ex-sl-list">${rising.length ? rising.map((it, i) => `<li data-slide-item="${esc(it.slug)}"><span class="ex-sl-n">${String(i + 1).padStart(2, "0")}</span><div><a href="${esc(checkPath(it.slug))}">${esc(it.name)}</a><span>${esc(it.categoryLabel || (it.category && it.category.name) || "")} · ▲ ${esc(it.delta)}계단</span></div></li>`).join("") : `<li class="ex-sl-empty">이번 주 상승 폭이 큰 제품을 모으고 있어요.</li>`}</ol>
  </article>`;
  const slides = [slide1, slide2, slide3];
  const carousel = `<section class="ex-carousel" data-carousel aria-roledescription="carousel" aria-label="기획전 배너" data-fb-reveal>
    <div class="ex-track" data-carousel-track tabindex="0">${slides.join("")}</div>
    <div class="ex-car-bar">
      <div class="banner-dots" aria-hidden="true">${slides.map((_, i) => `<button type="button" class="banner-dot${i === 0 ? " is-on" : ""}" data-carousel-dot="${i}" tabindex="-1"></button>`).join("")}</div>
      <span class="banner-ind" data-carousel-indicator aria-live="polite">1 / ${slides.length}</span>
      <div class="banner-btns">
        <button class="banner-arrow" type="button" data-carousel-prev aria-label="이전 배너"><span class="flip-x">${icon("arrowRight", "", 15)}</span></button>
        <button class="banner-arrow" type="button" data-carousel-next aria-label="다음 배너">${icon("arrowRight", "", 15)}</button>
        <button class="banner-pause" type="button" data-carousel-pause aria-pressed="false">일시정지</button>
      </div>
    </div>
  </section>`;

  const catRow = EXPLORE_CATS.map((c) => {
    const on = tab.id === c.cat;
    return `<a class="ex-cat${on ? " is-on" : ""}" href="/explore?cat=${encodeURIComponent(c.cat)}#rank" data-ex-cat="${esc(c.cat)}"${on ? ' aria-current="page"' : ""}><span class="ex-cat-ic tone-${esc(c.tone)}">${illustration(c.thumb, 27)}</span><span class="ex-cat-lbl">${esc(c.label)}</span></a>`;
  }).join("");

  // Top 4 of the current tab (shared builder with /api/fragments hydration).
  const rankCards = exploreTop4Html(snap, tab, prices);
  const rankOptions = [
    tab.isGroup ? `<option value="${esc(tab.id)}" selected>${esc(tab.name)}</option>` : "",
    `<option value="all"${tab.id === "all" ? " selected" : ""}>전체</option>`,
    ...tabs.slice(1).map((t) => `<option value="${esc(t.id)}"${t.id === tab.id ? " selected" : ""}>${esc(t.label)}</option>`),
  ].join("");

  const qs = (id, sId, p) => `/explore?cat=${encodeURIComponent(id)}&amp;sort=${encodeURIComponent(sId)}${p && p > 1 ? `&amp;page=${p}` : ""}${query ? `&amp;q=${encodeURIComponent(query)}` : ""}#catalog`;
  const chips = tabs.map((t) => `<a class="cat-chip${t.id === tab.id ? " is-on" : ""}" href="${qs(t.id, sortId, 1)}"${t.id === tab.id ? ' aria-current="page"' : ""}>${esc(t.label)}<span class="cc-n">${esc(t.count)}</span></a>`).join("");
  const start = (curPage - 1) * pageSize;
  const cards = items.map((it, i) => shopCard(it, prices, items, start + i + 1, snap)).join("");
  const range = total ? `${start + 1}–${start + items.length} / 전체 ${total}개` : "0개";
  const pager = pages > 1 ? `<nav class="pager" aria-label="상품 페이지">
    ${curPage > 1 ? `<a class="btn btn-ghost btn-sm" href="${qs(tab.id, sortId, curPage - 1)}" data-page="prev">이전</a>` : `<span class="pager-ghost">이전</span>`}
    <span class="pager-pos" data-page-pos>${curPage} / ${pages}</span>
    ${curPage < pages ? `<a class="btn btn-ok btn-sm" href="${qs(tab.id, sortId, curPage + 1)}" data-load-more data-page="next">더 보기 ${icon("chevronDown", "", 14)}</a>` : `<span class="pager-end">마지막 페이지</span>`}
  </nav>` : "";

  const catalogHead = query ? `‘${query}’ 검색 결과` : (tab.id === "all" ? "전체 쇼핑 제품" : tab.name);
  const emptyNote = query ? `‘${esc(query)}’와 일치하는 제품을 찾지 못했어요. 다른 검색어로 찾아보거나 전체 제품을 둘러보세요.` : "이 카테고리의 제품이 아직 없어요.";
  const hydrateHtml = hydrateScript(hydrate);
  const tabCatLinks = tabCategoryLinks(snap, tab, items);
  const body = `<div class="ex-shell">
    ${banner(freshness, simQuery)}
    <header class="ex-head" data-fb-reveal>
      <div class="ex-head-copy">
        <p class="ex-eyebrow"><span class="ex-eyebrow-rule" aria-hidden="true"></span>이번 주 셀렉션<span class="ex-eyebrow-sep" aria-hidden="true">·</span><span>출처: <a href="${SITE.grBase}" target="_blank" rel="noopener">GenRank.com</a> · ${esc(m.week_label || m.edition_label)} 실측${tabCatLinks ? ` · ${tabCatLinks}` : ""}</span></p>
        <h1 class="ex-title">환영해요. 같이 새해를 준비해 볼까요?</h1>
        <p class="ex-lede">AI 6곳 합의 순위와 인용 출처, 실제 최저가를 한 화면에서 비교하는 쇼핑 카탈로그입니다. ${esc(catalogHead)} ${esc(total)}개 제품을 AI 언급 수와 평균 순위, GenRank 카테고리 순위 기준으로 정렬해 보여 드려요.</p>
      </div>
      <form class="ex-search" action="/explore" method="get" role="search" data-explore-search>
        <label class="sr-only" for="ex-q">둘러보기 검색</label>
        <span class="ex-search-ic" aria-hidden="true">${icon("search", "", 17)}</span>
        <input id="ex-q" name="q" type="search" placeholder="검색" value="${esc(query)}" autocomplete="off" maxlength="120">
      </form>
    </header>
    ${findingsStripHtml(snap)}
    <section class="ex-top">
      ${carousel}
      ${exploreReco(snap, prices, reviews)}
    </section>
    <section class="ex-cats" aria-label="카테고리" data-fb-reveal>
      <div class="ex-cats-head"><h2>카테고리</h2><a class="ex-all" href="#catalog">모두 보기 ${icon("chevronRight", "", 15)}</a></div>
      <div class="ex-cat-row">${catRow}</div>
    </section>
    <section class="ex-rank" id="rank" aria-label="인기 순위" data-fb-reveal>
      <div class="ex-rank-head">
        <h2>인기 순위</h2>
        <p class="ex-src-once">AI 6곳 합의 순위 · 출처: <a href="${SITE.grBase}" target="_blank" rel="noopener">GenRank.com</a> · ${esc(m.week_label || m.edition_label)}${tabCatLinks ? ` · ${tabCatLinks}` : ""}</p>
        <form class="ex-rank-form" method="get" action="/explore" data-rank-form>
          <label class="sr-only" for="ex-rank-cat">카테고리 선택</label>
          <select id="ex-rank-cat" name="cat" class="ex-pill-select" data-rank-select aria-label="카테고리 선택">${rankOptions}</select>
          <span class="ex-pill-caret" aria-hidden="true">${icon("chevronDown", "", 14)}</span>
        </form>
        <a class="ex-all" href="/ranking">모두 보기 ${icon("chevronRight", "", 15)}</a>
      </div>
      <ol class="ex-rank-grid" data-rank-grid data-frag="ex-rank" data-fb-stagger>${rankCards || `<li class="ex-rank-empty">이 카테고리의 순위가 아직 없어요.</li>`}</ol>
    </section>
    <section class="explore-catalog" id="catalog" aria-label="쇼핑 상품" data-fb-reveal>
      <div class="cat-head">
        <div class="cat-head-copy"><p class="eyebrow">상품 둘러보기 · ${esc(sortObj.label)} · 출처: <a href="${SITE.grBase}" target="_blank" rel="noopener">GenRank.com</a> · ${esc(m.week_label || m.edition_label)}${tabCatLinks ? ` · ${tabCatLinks}` : ""}</p><h2>${esc(catalogHead)} <span class="cat-count" data-total-count>${esc(total)}개</span></h2></div>
        <form class="sort-form" method="get" action="/explore" data-sort-form>
          <input type="hidden" name="cat" value="${esc(tab.id)}">${query ? `<input type="hidden" name="q" value="${esc(query)}">` : ""}
          <label class="sr-only" for="sort">정렬</label>
          <span class="sort-wrap"><select id="sort" name="sort" data-sort-select aria-label="정렬 방식">${SORTS.map((s) => `<option value="${s.id}"${s.id === sortId ? " selected" : ""}>${esc(s.label)}</option>`).join("")}</select><span class="sort-caret" aria-hidden="true">${icon("chevronDown", "", 14)}</span></span>
          <button class="btn btn-ghost btn-sm" type="submit">적용</button>
        </form>
      </div>
      <nav class="cat-chips" aria-label="쇼핑 카테고리">${chips}</nav>
      <p class="result-range" data-result-range>${esc(range)}</p>
      <div class="shop-grid" data-shop-grid data-frag="shop-grid" data-fb-stagger>${cards || `<p class="empty-note">${emptyNote}</p>`}</div>
      ${pager}
    </section>
    <p class="h-note">모든 순위·합의 지표는 <strong>출처: GenRank.com · ${esc(m.week_label || "")} · ${esc(m.edition_label)}</strong> 실측값입니다. 카드의 원형 점수는 팩트 점수(100점), 가격은 Serper.dev Google Shopping 실측 최저가가 연결된 경우에만 ‘○○○원 부터’로 표시하고 미연결 시 ‘가격 비교’로 동작합니다. 카드 안 ‘GenRank ↗’·‘질문 ↗’ 링크와 위 반전 팩트의 원문 링크로 GenRank.com의 해당 항목·질문·카테고리 페이지를 바로 확인할 수 있어요.</p>
    ${v4ChipData()}
  </div>
  ${hydrateHtml}`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "CollectionPage", name: "둘러보기 — 팩트쇼핑", url: `${SITE.base}/explore`,
    isPartOf: { "@type": "WebSite", name: "팩트쇼핑 (FACT shopping)", url: SITE.base },
    mainEntity: { "@type": "ItemList", itemListElement: items.slice(0, 10).map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, url: `${SITE.base}${checkPath(it.slug)}` })) },
  };
  return layout({
    snap,
    title: query ? `‘${query}’ 검색 결과 — 둘러보기 | 팩트쇼핑` : `둘러보기 — ${catalogHead} | 팩트쇼핑`,
    description: query
      ? `‘${query}’ 검색 결과 ${total}개. AI 6곳 합의 순위와 인용 출처, 가격 비교로 제품을 찾아봅니다. 출처: GenRank.com · ${m.week_label}.`
      : `${catalogHead} ${total}개 제품 — AI 6곳 합의 순위와 인용 출처, 최저가 비교. ${tab.id === "all" ? "102개 쇼핑 카테고리 탐색·정렬." : `${tab.name} 카테고리 GenRank ${m.edition_label} 실측.`} 출처: GenRank.com · ${m.week_label}.`,
    canonical: `${SITE.base}/explore${tab.id === "all" ? "" : `?cat=${encodeURIComponent(tab.id)}`}`, ogImage: `${SITE.base}/og/explore.png`, active: "explore", body, jsonLd, bodyClass: "page-explore page-explore-v4",
  });
}

export function renderRanking({ snap, freshness, simQuery = "", prices = {}, cat = "all", hydrate = null }) {
  const m = snap.meta;
  const { tab, items, total } = rankItems(snap, cat);
  const tabs = categoryTabs(snap);
  const opts = tabs.map((t) => `<option value="${esc(t.id)}"${t.id === tab.id ? " selected" : ""}>${esc(t.label)}</option>`).join("");
  // v5.3: 선택된 카테고리 글자 길이에 맞춰 드롭다운 폭을 슬림하게 (불필요한 가로 공백 제거).
  const selWidth = Math.min(14, Math.max(4.4, String(tab.label || "전체").length + 2.5)).toFixed(1);
  const body = `<div class="wrap page-wrap rk52 page-ranking-v53">
    ${banner(freshness, simQuery)}
    <header class="page-head rk52-head" data-fb-reveal>
      <h1 class="rk52-title">이 주의 <label class="rk52-cat-pill"><span class="sr-only">카테고리 선택</span><select class="rk52-select" data-ranking-cat aria-label="순위 카테고리 선택" style="width:${selWidth}em">${opts}</select><span class="rk52-caret" aria-hidden="true">${icon("chevronDown", "", 16)}</span></label> 순위 알아보기</h1>
      <p class="rank-count" data-rank-count>상위 ${esc(items.length)}개 표시 · 전체 ${esc(total)}개 · ${esc(tabs.length - 1)}개 쇼핑 카테고리</p>
    </header>
    ${findingsOneLinerHtml(snap)}
    <section class="podium-sec" data-frag="podium" aria-label="${esc(tab.title)} 시상대">
      ${podiumHtml(items, prices, snap)}
    </section>
  </div>${hydrateScript(hydrate)}`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "ItemList", name: tab.title, url: `${SITE.base}/ranking${tab.id === "all" ? "" : `?cat=${encodeURIComponent(tab.id)}`}`,
    itemListElement: items.slice(0, 10).map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, url: `${SITE.base}${checkPath(it.slug)}` })),
  };
  return layout({
    snap,
    title: `${tab.title} — AI 6곳 합의 순위 | 팩트쇼핑`,
    description: `${tab.title}: GenRank.com ${m.week_label} AI 6곳 합의 순위·인용 출처·가격 비교. 상위 ${items.length}개/전체 ${total}개 · 지난주 대비 AI 합의 변동 · 출처: GenRank.com · ${m.week_label}.`,
    canonical: `${SITE.base}/ranking${tab.id === "all" ? "" : `?cat=${encodeURIComponent(tab.id)}`}`, ogImage: `${SITE.base}/og/ranking.png`, active: "ranking", body, jsonLd, bodyClass: "page-ranking page-ranking-v52",
  });
}

// "순위에 없음" screen: the product is not in the GenRank snapshot. Never jump to another brand —
// show the exact-query price/review slots and the same category's real AI 6/6 top 1-3 instead.
function unlistedVerdictHtml(snap, p, prices, reviews = null) {
  const m = snap.meta;
  const q = p.query || "";
  const total = Number((m.counts && m.counts.products) || 0);
  const price = priceEntry(prices, q);
  const rec = unlistedRecommendations(snap, q, 3);
  const liveAmount = !!(price.configured && price.matched && price.amount);
  const reviewOpts = reviews ? { ratingSummary: reviewRatingSummary(reviews), reviewCounts: reviewCountsOf(reviews) } : null;
  const fsUnlisted = factScoreForUnlisted(liveAmount ? price : null, priceAmountsForCategory(rec.items || [], prices), reviewOpts);
  const raw = fsUnlisted.score === null || fsUnlisted.score === undefined ? 0 : Number(fsUnlisted.score);
  const pctVal = Math.max(0, Math.min(100, raw)) / 100;
  return `<section class="conclusion tone-none pdp-ul-verdict" data-unlisted-verdict data-frag="ul-verdict" aria-label="순위에 없음 판정" data-fb-reveal>
      <div class="pdp-ul-score">
        <span class="pdp-gauge" role="img" aria-label="팩트 점수 ${esc(String(raw))}점 / 100점">
          <svg class="pdp-gauge-svg" viewBox="0 0 100 100" focusable="false" aria-hidden="true"><circle class="pdp-gauge-track" cx="50" cy="50" r="44"></circle><circle class="pdp-gauge-fill" cx="50" cy="50" r="44" style="--p:${pctVal.toFixed(3)}"></circle></svg>
          <span class="pdp-gauge-num" data-fb-count><span class="ck-score"><strong class="ck-score-n">${esc(String(raw))}</strong><span class="ck-score-of">/100</span></span></span>
        </span>
        <div class="pdp-ul-score-copy">
          <p class="kicker">판정</p>
          <p class="conclusion-badge"><span class="cb-ic">${icon("alert", "", 20)}</span><strong class="cb-label">순위에 없음</strong><span class="cb-sub">AI 6곳 상위 추천 목록에 없거나 아직 미수집된 제품</span></p>
          <p class="conclusion-reason">GenRank.com ${esc(m.edition_label)} 기준 ${esc(total)}개 쇼핑 제품 목록에서 ‘${esc(q)}’${josaKo(q, "을를")} 찾지 못했어요. 다른 브랜드 제품으로 대신 연결하지 않습니다.</p>
        </div>
      </div>
      ${factScoreBlock(fsUnlisted)}
    </section>`;
}

function unlistedReviewsHtml(snap, p, prices, reviews) {
  const q = p.query || "";
  const price = priceEntry(prices, q);
  const rev = reviewLinks(q);
  const liveAmount = !!(price.configured && price.matched && price.amount);
  const liveRating = liveAmount && !!price.rating;
  const revLive = !!(reviews && reviews.configured && (((reviews.reviews || []).length) || ((reviews.videos || []).length)));
  const ratingBlock = ratingLineHtml(price, reviews, { liveRating }) || ratingNoneHtml(reviews);
  const sumTxt = reviewCountsText(reviews);
  const reviewRows = revLive
    ? `<ul class="ul-revs" data-reviews-live data-review-count="${esc((reviews.reviews || []).length)}">
        ${(reviews.reviews || []).map((r) => `<li class="ul-rev" data-review-item>
          <a class="ul-rev-title" href="${esc(r.link)}" target="_blank" rel="noopener">${esc(r.title)} ${icon("arrowUpRight", "", 12)}</a>
          <span class="ul-rev-meta">${esc(r.kind || "웹")} · ${esc(r.domain || "")}${r.date ? ` · ${esc(r.date)}` : ""}</span>
          ${r.snippet ? `<p class="ul-rev-snip">${esc(r.snippet)}</p>` : ""}
        </li>`).join("")}
      </ul>
      ${(reviews.videos || []).length ? `<p class="kicker">실사용 리뷰 영상</p><ul class="ul-vids" data-videos-live data-video-count="${esc(reviews.videos.length)}">
        ${(reviews.videos || []).map((v) => `<li class="ul-vid" data-video-item>
          <a class="ul-rev-title" href="${esc(v.link)}" target="_blank" rel="noopener">${esc(v.title)} ${icon("arrowUpRight", "", 12)}</a>
          <span class="ul-rev-meta">${esc(v.channel || v.source || "YouTube")}${v.length ? ` · ${esc(v.length)}` : ""}${v.date ? ` · ${esc(v.date)}` : ""}</span>
        </li>`).join("")}
      </ul>` : ""}`
    : "";
  const reviewNote = reviews && reviews.error
    ? `<p class="ul-rating-note">리뷰 서비스가 지금 응답하지 않아요(${esc(String(reviews.error))}). 아래 직링크로 대신 확인해 주세요.</p>`
    : (reviews && reviews.configured && !revLive ? `<p class="ul-rating-note">Serper.dev에서 리뷰·영상을 찾지 못했어요. 아래 직링크로 확인해 주세요.</p>` : "");
  const linksBlock = `<div class="ul-links" ${revLive ? "data-review-more" : "data-review-links"}>
        <a class="btn btn-ghost" href="${esc(rev.naverBlog)}" target="_blank" rel="noopener" data-review-link="naver-blog">${icon("quote", "", 15)} 네이버 블로그 후기 ${icon("arrowUpRight", "", 13)}</a>
        <a class="btn btn-ghost" href="${esc(rev.youtube)}" target="_blank" rel="noopener" data-review-link="youtube">${icon("search", "", 15)} 유튜브 실사용 리뷰 ${icon("arrowUpRight", "", 13)}</a>
        <a class="btn btn-ghost" href="${esc(rev.danawa)}" target="_blank" rel="noopener" data-review-link="danawa">${icon("list", "", 15)} 다나와 상품의견 ${icon("arrowUpRight", "", 13)}</a>
      </div>`;
  return `<section class="sec-tight" data-unlisted-reviews data-frag="ul-reviews" data-fb-reveal>
      <div class="sec-head"><p class="eyebrow">리뷰 · 평가</p><h2>‘${esc(q)}’ 리뷰와 평가</h2></div>
      <div class="panel">
        ${ratingBlock}${sumTxt ? `<p class="ul-rating-note" data-review-summary>${esc(sumTxt)}</p>` : ""}${reviewNote}${reviewRows}${linksBlock}
        <p class="h-note">Serper.dev Google Shopping 응답에 <code>rating</code>·<code>ratingCount</code>가 있으면 실제 평점·리뷰 수·판매처를 표시하고, 비어 있으면 상품명 그대로의 Google 검색(<code>/search</code>) 유기 결과 중 해당 제품과 일치하는 쇼핑몰·상품 페이지의 리치 스니펫 <code>rating</code>·<code>ratingCount</code>를 사용합니다. 둘 다 없으면 ‘별점 없음’으로 표시하며 가짜 별점·가짜 리뷰는 만들지 않습니다. 실사용 후기·영상은 <code>/api/reviews</code>(Serper.dev <code>/search</code>·<code>/videos</code>, 72시간 캐시, <code>/images</code> 미사용)가 연결되면 제목·출처·링크만 보여 주고, 키 연결 전이거나 결과가 없으면 입력한 검색어 그대로 여는 외부 후기 바로가기만 안내합니다.</p>
      </div>
    </section>`;
}

function unlistedPriceHtml(snap, p, prices) {
  const q = p.query || "";
  const price = priceEntry(prices, q);
  const links = price.links || priceLinks(q);
  const coupang = links.coupang || `https://www.coupang.com/np/search?q=${encodeURIComponent(q)}`;
  return `<section class="sec-tight" data-unlisted-price data-frag="ul-price" data-fb-reveal>
      <div class="sec-head"><p class="eyebrow">최저가 · 가격 비교</p><h2>‘${esc(q)}’ 가격 비교</h2></div>
      <div class="panel">
        <div class="ul-price-row">${priceSlot(price, { size: "ps-lg" })}</div>
        <div class="ul-links" data-unlisted-price-links>
          <a class="btn btn-ghost" href="${esc(links.naver)}" target="_blank" rel="noopener" data-price-link="naver">네이버 쇼핑에서 보기 ${icon("arrowUpRight", "", 13)}</a>
          <a class="btn btn-ghost" href="${esc(links.danawa)}" target="_blank" rel="noopener" data-price-link="danawa">다나와에서 보기 ${icon("arrowUpRight", "", 13)}</a>
          <a class="btn btn-ghost" href="${esc(coupang)}" target="_blank" rel="noopener" data-price-link="coupang">쿠팡에서 보기 ${icon("arrowUpRight", "", 13)}</a>
        </div>
        <p class="h-note">검색어 ‘${esc(q)}’ 그대로 조회합니다. 실시간 최저가 정보가 확인되면 이 슬롯이 실제 최저가·판매처·평점으로 바뀝니다.</p>
      </div>
    </section>`;
}

function unlistedCategoryHtml(snap, p, prices) {
  const m = snap.meta;
  const q = p.query || "";
  const rec = unlistedRecommendations(snap, q, 3);
  const topCards = rec.items.map((it, i) => `<li class="alt-row ul-top" data-unlisted-top="${esc(it.slug)}">
      <span class="alt-rank">${i + 1}위</span>
      <div class="alt-body"><a class="alt-name ul-name" href="${esc(checkPath(it.slug))}">${esc(it.name)}</a><p class="alt-meta">${esc(it.category?.name || "")} · ${consensusPill(it)}</p></div>
      <div class="alt-side">${slotFor(it, prices, { size: "ps-sm" })}<a class="alt-link" href="${esc(checkPath(it.slug))}">검증 ${icon("arrowRight", "", 14)}</a></div>
    </li>`).join("");
  const catTitle = rec.category ? `${esc(rec.category.name)} · AI 6곳 합의 1~3위` : "비슷한 제품";
  return `<section class="sec-tight" data-unlisted-category="${esc(rec.category ? rec.category.key : "")}" data-frag="ul-category" data-fb-reveal>
      <div class="sec-head"><p class="eyebrow">같은 카테고리 추천</p><h2>${catTitle}</h2></div>
      <p class="h-note">‘${esc(q)}’의 순위가 아니라, 같은 카테고리에서 GenRank.com ${esc(m.edition_label)} AI 6곳이 합의한 상위 제품입니다. 비교 참고용으로 보여 드려요.</p>
      <div class="panel"><ol class="alts ul-tops">${topCards || `<li class="alt-empty">이 카테고리의 추천을 찾지 못했어요.</li>`}</ol></div>
      <div class="cta-row">${rec.category ? `<a class="btn btn-ghost" href="/ranking?cat=${encodeURIComponent(rec.category.key)}">${esc(rec.category.name)} 순위 전체 보기 ${icon("arrowRight", "", 14)}</a>` : ""}<a class="btn btn-ghost" href="/explore">둘러보기</a></div>
    </section>`;
}

function unlistedSubject(snap, p, prices, reviews = null) {
  const m = snap.meta;
  const q = p.query || "";
  const crumbTail = `<span class="pdp-crumb-sep" aria-hidden="true">${icon("chevronRight", "", 12)}</span><a href="/explore">둘러보기</a><span class="pdp-crumb-sep" aria-hidden="true">${icon("chevronRight", "", 12)}</span>`;
  if (!q) {
    return `<header class="ck-top">
      <a class="ck-back" href="/verify" aria-label="제품 검증으로 돌아가기" data-ck-back>${icon("chevronLeft", "", 22)}</a>
      <nav class="pdp-crumb" aria-label="breadcrumb"><a href="/">홈</a>${crumbTail}<span class="pdp-crumb-now" aria-current="page">검색 결과</span></nav>
    </header>
    <header class="page-head"><p class="eyebrow">검증 결과 없음</p><h1>검색어가 비어 있어요.</h1><p class="lede">${esc(p.message || "상품명·브랜드명·장소명을 입력해 주세요.")}</p></header>
    <div class="empty-box"><p class="kicker">직접 다시 검색</p>${searchForm(snap, { id: "q2", value: "", quick: false, placeholder: "제품명 · 스토어/유튜브/블로그 링크" })}</div>`;
  }
  const total = Number((m.counts && m.counts.products) || 0);
  return `<header class="ck-top">
      <a class="ck-back" href="/verify" aria-label="제품 검증으로 돌아가기" data-ck-back>${icon("chevronLeft", "", 22)}</a>
      <nav class="pdp-crumb" aria-label="breadcrumb"><a href="/">홈</a>${crumbTail}<span class="pdp-crumb-now" aria-current="page">${esc(q)}</span></nav>
    </header>
    <header class="page-head page-head-unlisted pdp-ul-head" data-fb-reveal>
      <p class="pdp-eyebrow"><span class="kind-tag kind-unlisted" data-verdict="unlisted">순위에 없음</span><span class="pdp-eyebrow-sep" aria-hidden="true">·</span><span class="pdp-status is-unlisted" data-pdp-status="AI 미언급">AI 미언급</span><span class="pdp-eyebrow-sep" aria-hidden="true">·</span><span>GenRank ${esc(m.edition_label)} 기준 ${esc(total)}개 제품 목록</span></p>
      <h1 class="ck-title">‘${esc(q)}’${josaKo(q, "은는")} 아직 GenRank ${esc(total)}개 검증 목록에 없는 제품이에요.</h1>
      <p class="lede"><strong>순위에 없음</strong> — AI 6곳 상위 추천 목록에 없거나 아직 미수집된 제품입니다. 비슷한 이름의 다른 브랜드 제품으로 보내지 않고 여기서 멈췄어요.</p>
    </header>
    ${unlistedVerdictHtml(snap, p, prices, reviews)}

    ${unlistedPriceHtml(snap, p, prices)}

    ${unlistedReviewsHtml(snap, p, prices, reviews)}

    ${unlistedCategoryHtml(snap, p, prices)}

    <div class="empty-box">
      <p class="kicker">직접 다시 검색</p>${searchForm(snap, { id: "q2", value: "", quick: false, placeholder: "제품명 · 스토어/유튜브/블로그 링크" })}
    </div>`;
}

// ---------- v5.3: 미등재(순위에 없음)도 정규 제품 상세와 같은 2단 에디토리얼 레이아웃 ----------
// 좌측 1:1 사진(실측 이미지 있으면 contain 표시 + 공유, 없으면 모노그램) · 우상단 배지·이름 · 우중간 점수 게이지·정직 결론 · 우하단 최저가 박스·목표가 알림
function unlistedPayload(p) {
  const q = String(p.query || "").trim();
  return { ...p, name: q, isBrand: false, slug: "q-" + (norm(q) || "query"), query: q };
}
function unlistedScoreOf(snap, p, prices, reviews = null) {
  const q = p.query || "";
  const price = priceEntry(prices, q);
  const rec = unlistedRecommendations(snap, q, 3);
  const liveAmount = !!(price.configured && price.matched && price.amount);
  const reviewOpts = reviews ? { ratingSummary: reviewRatingSummary(reviews), reviewCounts: reviewCountsOf(reviews) } : null;
  return factScoreForUnlisted(liveAmount ? price : null, priceAmountsForCategory(rec.items || [], prices), reviewOpts);
}
function unlistedHeroHtml(snap, p, prices, reviews = null) {
  const q = p.query || "";
  const total = Number((snap.meta.counts && snap.meta.counts.products) || 0);
  const pr = priceEntry(prices, q);
  const live = !!(pr.configured && pr.matched && pr.amount);
  return `<section class="ck-hero pdp-ul-hero" data-ck-hero data-frag="ck-hero" data-pdp-score-state="unlisted">
      <div class="pdp-score-row">
        <span class="pdp-gauge" role="img" aria-label="팩트 점수 미측정 — AI 미언급">
          <svg class="pdp-gauge-svg" viewBox="0 0 100 100" focusable="false" aria-hidden="true"><circle class="pdp-gauge-track" cx="50" cy="50" r="44"></circle><circle class="pdp-gauge-fill" cx="50" cy="50" r="44" style="--p:0"></circle></svg>
          <span class="pdp-gauge-num" data-fb-count><span class="ck-score"><strong class="ck-score-n">—</strong><span class="ck-score-of">/100</span></span></span>
        </span>
        <div class="pdp-score-copy">
          <p class="pdp-score-kicker"><span class="pdp-score-lbl">팩트 점수</span><span class="pdp-status is-unlisted" data-pdp-status="AI 미언급">미측정</span></p>
          <p class="pdp-score-band">AI 미언급 · 순위에 없음</p>
          <p class="pdp-score-basis">GenRank.com ${esc(snap.meta.edition_label)} 기준 ${esc(String(total))}개 쇼핑 제품 목록에 없어 점수를 만들지 않았어요. 없는 숫자는 지어내지 않습니다${live ? " — 최저가·평점은 아래에 실제 값으로 표시해요." : "."}</p>
        </div>
      </div>
      <p class="ck-verdict" data-ck-verdict>‘${esc(q)}’${josaKo(q, "은는")} 아직 GenRank AI 추천 목록에 없어요. 비슷한 다른 제품으로 대신 연결하지 않았습니다.</p>
    </section>`;
}
function unlistedDetailV4({ snap, p, prices, reviews = null, source = null }) {
  const m = snap.meta;
  const q = p.query || "";
  const total = Number((m.counts && m.counts.products) || 0);
  const up = unlistedPayload(p);
  const price = priceEntry(prices, q);
  const fs = unlistedScoreOf(snap, p, prices, reviews);
  return `<div class="ck-wrap pdp-wrap pdp-ul-wrap">
    <header class="ck-top">
      <a class="ck-back" href="/verify" data-ck-back data-ck-back-fallback="/verify" aria-label="뒤로 가기">${icon("chevronLeft", "", 22)}</a>
      <nav class="pdp-crumb" aria-label="breadcrumb"><a href="/">홈</a><span class="pdp-crumb-sep" aria-hidden="true">${icon("chevronRight", "", 12)}</span><a href="/explore">둘러보기</a><span class="pdp-crumb-sep" aria-hidden="true">${icon("chevronRight", "", 12)}</span><span class="pdp-crumb-now" aria-current="page">${esc(q)}</span></nav>
    </header>
    ${source ? `<div class="ck-src-row">${linkSourceBadge(source)}</div>` : ""}
    <div class="pdp-hero" data-fb-reveal>
      ${pdpMedia(up, price, p.category || {}, "-")}
      <div class="pdp-info">
        <p class="pdp-eyebrow"><span class="kind-tag kind-unlisted" data-verdict="unlisted">순위에 없음</span><span class="pdp-eyebrow-sep" aria-hidden="true">·</span><span class="pdp-status is-unlisted" data-pdp-status="AI 미언급">AI 미언급</span><span class="pdp-eyebrow-sep" aria-hidden="true">·</span><span>GenRank ${esc(m.edition_label)} 기준 ${esc(String(total))}개 제품 목록</span></p>
        <h1 class="ck-title">${esc(q)}</h1>
        <div class="pdp-meta-row">
          <span class="pdp-meta-item">${icon("shieldCheck", "", 14)} AI 6곳 상위 추천 목록에 아직 없음</span>
          <span class="pdp-meta-item">${esc(m.edition_label)}</span>
        </div>
        ${unlistedHeroHtml(snap, p, prices, reviews)}
        ${ckPriceBar(up, prices, reviews)}
        <div class="pdp-cart-row" data-pdp-cart-row><a class="pdp-cart-link" href="/verify">다른 제품 검증하기 ${icon("arrowRight", "", 13)}</a><a class="pdp-cart-link" href="/explore">둘러보기 ${icon("arrowRight", "", 13)}</a></div>
      </div>
    </div>
    ${ckAnalyzeFragment({ p: up, fs, prices, reviews, snap })}
    <div class="pdp-detail">
      <details class="ck-detail pdp-score-details" id="score-detail" data-fb-reveal>
        <summary>팩트 점수 100점 산정 내역 보기</summary>
        ${factScoreFragment(fs)}
        <p class="h-note">팩트 점수 산정 방식 전체는 <a href="/about#fact-score">소개 페이지</a>에서 공개합니다.</p>
      </details>
      ${unlistedReviewsHtml(snap, p, prices, reviews)}
      ${unlistedCategoryHtml(snap, p, prices)}
      <div class="empty-box pdp-ul-again">
        <p class="kicker">직접 다시 검색</p>${searchForm(snap, { id: "q2", value: "", quick: false, placeholder: "제품명 · 스토어/유튜브/블로그 링크" })}
      </div>
    </div>
  </div>`;
}

// ---------- v4 check detail page (hand-drawn sketch 2026-12-26) ----------

// v5.2: 순위 안정성 미니 그래프 — 선은 가로로 늘어난 SVG(비왜곡 stroke)지만 점은 HTML 원(border-radius:50%)이라
// 카드 폭과 무관하게 절대 납작해지지 않습니다. 상하 여백 · 점선 가이드 2줄 · 시작/끝 주차와 순위 라벨 포함.
function sparkSvg(ranks, weeks = []) {
  const n = (ranks || []).length;
  if (n < 2) return "";
  const lo = Math.min(...ranks), hi = Math.max(...ranks);
  const span = Math.max(1, hi - lo);
  const PADX = 5, PADY = 20;
  const xs = ranks.map((_, i) => PADX + (i * (100 - PADX * 2)) / (n - 1));
  const ys = ranks.map((r) => PADY + ((r - lo) / span) * (100 - PADY * 2));
  const VBW = 120, VBH = 48;
  const pts = xs.map((x, i) => [Number(((x / 100) * VBW).toFixed(1)), Number(((ys[i] / 100) * VBH).toFixed(1))]);
  const d = pdpSmoothPath(pts);
  const area = `${d} L ${pts[pts.length - 1][0]} ${(VBH - 2).toFixed(1)} L ${pts[0][0]} ${(VBH - 2).toFixed(1)} Z`;
  const dots = xs.map((x, i) => `<i class="ck-spark-dot${i === n - 1 ? " is-now" : ""}" style="left:${x.toFixed(2)}%;top:${ys[i].toFixed(2)}%;--i:${i}" title="${esc(`${weeks[i] ? String(weeks[i]).slice(5).replace("-", "/") : i + 1} · ${ranks[i]}위`)}"></i>`).join("");
  const guides = [PADY, 50, 100 - PADY].map((y) => `<line class="ck-spark-guide" x1="0" x2="${VBW}" y1="${((y / 100) * VBH).toFixed(1)}" y2="${((y / 100) * VBH).toFixed(1)}"/>`).join("");
  const label = (w) => (w ? String(w).slice(5).replace("-", "/") : "");
  return `<div class="ck-spark-wrap" role="img" aria-label="최근 ${n}주 순위 추이 ${ranks.join(" → ")}위">
    <div class="ck-spark-canvas">
      <svg class="ck-spark" viewBox="0 0 ${VBW} ${VBH}" preserveAspectRatio="none" focusable="false" aria-hidden="true">
        <g class="ck-spark-guides">${guides}</g>
        <path class="ck-spark-area" d="${area}"/>
        <path class="ck-spark-line" d="${d}"/>
      </svg>
      ${dots}
    </div>
    <div class="ck-spark-axis"><span class="ck-spark-w">${esc(label(weeks[0]))}</span><span class="ck-spark-rk">${ranks[0]}위 → ${ranks[n - 1]}위</span><span class="ck-spark-w">${esc(label(weeks[n - 1]))}</span></div>
  </div>`;
}

function stabilityInfo(p) {
  const tr = (p.trend || []).filter((x) => x && Number.isFinite(Number(x.rank)) && Number(x.rank) > 0).slice(-4);
  const ranks = tr.map((x) => Number(x.rank));
  const n = ranks.length;
  if (n < 2) return { status: "이력 없음", summary: "최근 4주 순위 이력이 아직 없어요.", ranks, svg: "" };
  const first = ranks[0], last = ranks[n - 1], best = Math.min(...ranks), worst = Math.max(...ranks);
  const mean = Math.round((ranks.reduce((a, b) => a + b, 0) / n) * 10) / 10;
  const range = worst - best;
  const status = range <= 1 ? "매우 안정적" : "변동 있음";
  let summary;
  if (range === 0) summary = `최근 ${n}주 내내 ${first}위를 지켰어요.`;
  else if (last < first) summary = `최근 ${n}주 ${first}위 → ${last}위로 올랐어요 · 평균 ${mean}위`;
  else if (last > first) summary = `최근 ${n}주 ${first}위 → ${last}위로 내려왔어요 · 평균 ${mean}위`;
  else summary = `최근 ${n}주 ${best}~${worst}위 · 평균 ${mean}위`;
  return { status, summary, ranks, svg: sparkSvg(ranks, tr.map((x) => x.week)) };
}

function aiRankLine(p) {
  const cs = p.consensus || {};
  const of = cs.of || 6, m = cs.mentioned ?? 0, r1 = cs.rank1 ?? 0;
  const meanTxt = cs.meanRank !== null && cs.meanRank !== undefined ? `평균 ${cs.meanRank}위` : "";
  if (!m) return `아직 AI ${of}곳 중 어디에서도 언급되지 않았어요.`;
  if (m === of) return `모든 AI에서 언급됐어요.${r1 ? ` 1위를 ${r1}번 했어요.` : (meanTxt ? ` ${meanTxt}로 꼽혔어요.` : "")}`;
  return `AI ${of}곳 중 ${m}곳이 언급했어요.${meanTxt ? ` ${meanTxt}${r1 ? ` · 1위 ${r1}번` : ""}.` : ""}`;
}

// The comment beside the huge XX /100 IS the 3-second conclusion (no separate box).
function verdictComment(p, fs) {
  const cs = p.consensus || {};
  const of = cs.of || 6, m = cs.mentioned ?? 0, r1 = cs.rank1 ?? 0;
  const mean = cs.meanRank;
  const cat = p.category || {};
  const s = Number(fs.score);
  // v4.2: pure brand entries (이케아 · 한샘 · 나이키 …) — never call a brand a “good product”.
  const brand = !!(p.isBrand || (fs && fs.brand));
  const obj = brand ? "브랜드" : "제품";
  let head;
  if (m === 0) head = brand ? "AI 6곳이 이 브랜드를 거의 언급하지 않았어요." : "AI 6곳이 이 제품을 거의 언급하지 않았어요.";
  else if (brand) head = "자주 추천되는 브랜드예요.";
  else if (s >= 80) head = "좋은 제품이에요.";
  else if (s >= 65) head = "괜찮은 제품이에요.";
  else if (s >= 50) head = "무난한 제품이에요.";
  else if (s >= 35) head = "AI 추천 비중이 높은 편은 아니에요.";
  else head = "AI 합의 점수가 낮은 편이에요.";
  let aiTxt = "";
  if (m > 0) {
    aiTxt = m === of
      ? `AI ${of}곳 모두가 이 ${obj}${brand ? "를" : "을"} 언급했고${mean !== null && mean !== undefined ? ` 평균 ${mean}위` : ""}${r1 ? `, 1위로 꼽은 AI도 ${r1}곳이에요.` : "이에요."}`
      : `AI ${of}곳 중 ${m}곳이 이 ${obj}${brand ? "를" : "을"} 언급했고${mean !== null && mean !== undefined ? ` 평균 ${mean}위` : ""}${r1 ? `, 1위로 꼽은 AI는 ${r1}곳이에요.` : "이에요."}`;
  }
  const tr = (p.trend || []).filter((x) => x && Number.isFinite(Number(x.rank)) && Number(x.rank) > 0).slice(-4).map((x) => Number(x.rank));
  let trendTxt = "";
  if (tr.length >= 2) {
    const first = tr[0], last = tr[tr.length - 1];
    if (tr.every((r) => r === first)) trendTxt = first === 1 ? `최근 ${tr.length}주 연속 1위를 지켰어요.` : `최근 ${tr.length}주 내내 ${first}위를 지켰어요.`;
    else if (last < first) trendTxt = `최근 ${tr.length}주 ${first}위 → ${last}위로 올라왔어요.`;
    else if (last > first) trendTxt = `최근 ${tr.length}주 ${first}위 → ${last}위로 내려왔어요.`;
    else trendTxt = `최근 ${tr.length}주 ${first}위를 유지하고 있어요.`;
  }
  const catTxt = cat.rank ? `${cat.name} GenRank ${cat.rank}위.` : "";
  const checkTxt = brand
    ? "공식몰에서 대표 제품과 최저가를 확인하고, 같은 카테고리의 개별 제품과도 비교해 보세요."
    : (m === 0 || s < 50)
      ? "구매 전에 최저가와 실사용 후기를 꼭 확인하고, 대체 1위 제품과 비교해 보세요."
      : "구매 전에 최저가를 확인하고, 실사용 후기와 대체 1위 제품도 함께 비교해 보세요.";
  // 잠정 환산 문구는 실제로 측정된 항목에 맞춰 동적으로 분기한다 — 가격이 연결돼 있는데 "가격이 연결되기 전"이라고 말하지 않는다.
  let provTxt = "";
  if (fs.provisional) {
    const parts = fs.parts || {};
    const priceOn = !!(parts.price && parts.price.measured);
    const ratingOn = !!(parts.rating && parts.rating.measured);
    if (brand) provTxt = "브랜드 항목은 단일 최저가·실구매 평점을 조회하지 않아, AI 합의와 순위 안정성만으로 100점 환산한 잠정 점수예요.";
    else if (priceOn && !ratingOn) provTxt = "실구매 평점이 연결되기 전이라 측정 가능한 항목만으로 100점 환산한 잠정 점수예요.";
    else if (!priceOn && ratingOn) provTxt = "최저가 데이터가 연결되기 전이라 측정 가능한 항목만으로 100점 환산한 잠정 점수예요.";
    else if (!priceOn && !ratingOn) provTxt = "가격·평점 데이터가 연결되기 전이라 측정 가능한 항목만으로 100점 환산한 잠정 점수예요.";
    else {
      const miss = FACT_SCORE_PART_ORDER.filter((k) => k !== "price" && k !== "rating" && !(parts[k] && parts[k].measured))
        .map((k) => ({ stability: "순위 안정성", ai: "AI 합의" }[k] || k));
      provTxt = miss.length
        ? `${miss.join("·")} 데이터가 충분하지 않아 측정 가능한 항목만으로 100점 환산한 잠정 점수예요.`
        : "일부 항목이 아직 측정되지 않아 측정 가능한 항목만으로 100점 환산한 잠정 점수예요.";
    }
  }
  return [head, aiTxt, catTxt, trendTxt, checkTxt, provTxt].filter(Boolean).join(" ");
}

function ckPriceBar(p, prices = {}, reviews = null) {
  // v4.2: brand entries → honest brand buy box (no single-product lowest price, no Serper lookup).
  if (p.isBrand || isBrandName(p.name)) {
    const bLinks = brandLinks(p.name);
    return `<section class="ck-price" data-ck-price data-frag="ck-price" data-slot="price" data-price="brand" data-brand-q="${esc(p.name)}">
    <div class="pdp-buy-head">
      <span class="pdp-buy-lbl">${icon("store", "", 15)}브랜드</span>
      <button class="ck-info" type="button" data-ck-info aria-expanded="false" aria-controls="ck-info-pop" aria-label="브랜드 항목 안내">${icon("info", "", 18)}</button>
    </div>
    <p class="ck-price-val">브랜드 항목 — 공식몰 · 대표 제품</p>
    <p class="pdp-buy-meta">단일 제품이 아니라 공식몰과 대표 제품을 안내합니다.</p>
    <div class="pdp-buy-actions">
      <a class="ck-go" href="${esc(bLinks.naver)}" target="_blank" rel="noopener">대표 제품 보기 ${icon("chevronRight", "", 16)}</a>
    </div>
    <p class="ck-price-src"><a href="${esc(bLinks.naver)}" target="_blank" rel="noopener">네이버 쇼핑</a> · <a href="${esc(bLinks.danawa)}" target="_blank" rel="noopener">다나와</a>에서 브랜드 검색</p>
    <p class="ck-info-pop" id="ck-info-pop" data-ck-info-pop hidden>${esc(`브랜드 항목은 단일 제품이 아니어서 최저가를 조회하지 않아요. ‘${p.name}’ 공식몰이나 대표 제품을 네이버 쇼핑·다나와에서 검색해 보세요.`)}</p>
  </section>`;
  }
  const price = priceEntry(prices, p.name);
  const links = price.links || priceLinks(p.name);
  const live = !!(price.configured && price.matched && price.amount);
  const amountRaw = live ? (formatWon(price.amount) || price.amountText || "") : "";
  const amount = amountRaw ? amountRaw.replace(/원$/, " 원") : "";
  const goHref = live ? (price.link || links.naver) : links.naver;
  const liveRating = !!(live && price.rating && Number(price.rating) > 0);
  const rs = reviewRatingSummary(reviews);
  let rateHtml = "";
  if (liveRating) {
    rateHtml = `<p class="pdp-buy-rate" data-pdp-rate="shopping"><span class="pdp-star" aria-hidden="true">★</span><strong>${esc(Number(price.rating).toFixed(1))}</strong>${price.ratingCount ? `<span>리뷰 ${esc(Number(price.ratingCount).toLocaleString("ko-KR"))}건</span>` : ""}<em>${esc(price.mall || "Google Shopping")} 기준</em></p>`;
  } else if (live && rs) {
    rateHtml = `<p class="pdp-buy-rate" data-pdp-rate="search"><span class="pdp-star" aria-hidden="true">★</span><strong>${esc(Number(rs.rating).toFixed(1))}</strong>${rs.ratingCount ? `<span>리뷰 ${esc(Number(rs.ratingCount).toLocaleString("ko-KR"))}건</span>` : ""}<em>${esc(rs.label || rs.domain || "")}${rs.domain ? `(${esc(rs.domain)})` : ""} 리치 스니펫 기준</em></p>`;
  }
  const delivery = live && price.delivery ? `<span class="pdp-buy-delivery">${esc(price.delivery)}</span>` : "";
  const alts = live ? (price.alternates || []).filter((a) => a && a.mall && a.price).length : 0;
  const infoTxt = live
    ? "Serper.dev Google Shopping에서 받은 실제 최저가·판매처예요(72시간 캐시). 구매 전 판매처와 옵션을 한 번 더 확인하세요."
    : price.configured
      ? "이 제품은 일치하는 최저가를 찾지 못했어요. 가짜 가격은 표시하지 않고 네이버 쇼핑·다나와 바로가기만 보여 드려요."
      : "가짜 가격은 표시하지 않아요. 최저가 정보가 확인되면 실제 최저가·판매처가 여기에 표시되고, 지금은 네이버 쇼핑·다나와에서 바로 확인할 수 있어요.";
  return `<section class="ck-price" data-ck-price data-frag="ck-price" data-slot="price" data-price="${live ? "live" : "compare"}" data-price-q="${esc(p.name)}">
    <div class="pdp-buy-head">
      <span class="pdp-buy-lbl">${icon("tag", "", 15)}최저가</span>
      ${delivery}
      <button class="ck-info" type="button" data-ck-info aria-expanded="false" aria-controls="ck-info-pop" aria-label="가격 안내">${icon("info", "", 18)}</button>
    </div>
    <div class="pdp-buy-main">
      <p class="ck-price-val">${live ? esc(amount) : "가격 비교"}</p>
      ${rateHtml}
    </div>
    ${live ? priceBadgeHtml(priceHistoryStats(Array.isArray(price.history) ? price.history : [], price.amount), { cls: "ck-low-badge" }) : ""}
    <div class="pdp-buy-actions">
      <a class="ck-go" href="${esc(goHref)}" target="_blank" rel="noopener">${live ? "최저가 바로가기" : "가격 비교 바로가기"} ${icon("chevronRight", "", 16)}</a>
      ${live ? `<p class="pdp-buy-seller"><strong>${esc(price.mall || "Google Shopping")}</strong>${alts ? `<span> · 다른 판매처 ${alts}곳</span>` : ""}</p>` : ""}
    </div>
    <p class="ck-price-src">${live ? `${esc(price.mall || "Google Shopping")} · ` : ""}<a href="${esc(links.naver)}" target="_blank" rel="noopener">네이버 쇼핑</a> · <a href="${esc(links.danawa)}" target="_blank" rel="noopener">다나와</a>에서 비교</p>
    ${targetBoxHtml({ slug: p.slug || "", name: p.name, price: live ? price.amount : null, cls: "ck-target", id: "ck-target" })}
    <p class="ck-info-pop" id="ck-info-pop" data-ck-info-pop hidden>${esc(infoTxt)}</p>
  </section>`;
}

function ckPanel(key, title, body) {
  // v4.7: inner clip wrapper lets CSS grid-template-rows animate the accordion expand/collapse.
  return `<section class="ck-panel" id="ck-panel-${esc(key)}" data-ck-panel="${esc(key)}" hidden>
    <div class="ck-panel-clip"><div class="ck-panel-in">
    <div class="ck-panel-head"><h3>${esc(title)}</h3><button type="button" class="ck-panel-close" data-ck-panel-close aria-label="닫기">${icon("close", "", 18)}</button></div>
    ${body}
    </div></div>
  </section>`;
}

function ckPanelAi(p) {
  const cs = p.consensus || {};
  const of = cs.of || 6, m = cs.mentioned ?? 0;
  const lead = `AI ${of}곳 중 ${m}곳 언급${cs.meanRank !== null && cs.meanRank !== undefined ? ` · 평균 ${cs.meanRank}위` : ""}${cs.rank1 ? ` · 1순위 ${cs.rank1}곳` : ""}`;
  return `<div class="ck-panel-body">
    <p class="ck-panel-lead">${esc(lead)}</p>
    ${modelRows(cs) || `<p class="ck-panel-note">모델별 순위 데이터가 없어요.</p>`}
    <p class="h-note">GenRank.com이 매주 측정한 한국어 색인 AI 6곳의 답변을 기준으로 한 모델별 순위입니다. ‘언급 없음’은 그 AI의 이번 답변에 들어가지 않았다는 뜻이에요.</p>
  </div>`;
}

function ckPanelGenrank(p) {
  const cat = p.category || {};
  const q = p.question;
  const links = p.links || {};
  const rows = [];
  rows.push(`<li><span>카테고리</span><strong>${esc(cat.name || "-")} · ${esc(String(cat.rank ?? "-"))}위 / ${esc(String(cat.total ?? "-"))}개 중</strong></li>`);
  if (cat.score !== undefined && cat.score !== null) rows.push(`<li><span>GenRank 점수</span><strong>${esc(String(cat.score))}</strong></li>`);
  if (cat.mentions4w !== undefined && cat.mentions4w !== null) rows.push(`<li><span>최근 4주 언급</span><strong>${esc(String(cat.mentions4w))}회</strong></li>`);
  if (q && q.text) {
    rows.push(`<li><span>대표 질문</span><strong>“${esc(q.text)}”</strong></li>`);
    if (q.inclusionRate4w !== null && q.inclusionRate4w !== undefined) rows.push(`<li><span>질문 포함률(최근 4주)</span><strong>${pct(q.inclusionRate4w)}%</strong></li>`);
    if (q.meanRank) rows.push(`<li><span>질문 평균 순위</span><strong>${esc(String(q.meanRank))}위</strong></li>`);
  } else {
    rows.push(`<li><span>대표 질문</span><strong>이번 스냅샷에 질문 원문이 없어요.</strong></li>`);
  }
  const qLink = q && q.slug ? grQuestionUrl(q.slug) : links.genrankQuestion;
  const linkHtml = [
    qLink ? { href: qLink, label: "질문 원문" } : null,
    links.genrankCategory ? { href: links.genrankCategory, label: "카테고리 원문" } : null,
    links.genrankEntity ? { href: links.genrankEntity, label: "GenRank 항목" } : null,
  ].filter(Boolean).map((l) => `<a href="${esc(l.href)}" target="_blank" rel="noopener">${esc(l.label)} ${icon("arrowUpRight", "", 12)}</a>`).join("");
  return `<div class="ck-panel-body"><ul class="ck-kv">${rows.join("")}</ul>${linkHtml ? `<div class="ck-links">${linkHtml}</div>` : ""}</div>`;
}

function ckPanelStability(p, fs) {
  const tr = p.trend || [];
  const stab = fs.parts.stability;
  const items = tr.map((t) => `<li><span class="ck-trend-w">${esc(String(t.week || "").slice(5).replace("-", "."))}</span><strong>${esc(String(t.rank))}위</strong><em>${t.total ? `/ ${esc(String(t.total))}개` : ""}</em></li>`).join("");
  return `<div class="ck-panel-body">
    <p class="ck-panel-lead">${esc(stab.detail)}</p>
    ${items ? `<ol class="ck-trend">${items}</ol>` : `<p class="ck-panel-note">최근 4주 순위 이력이 없어 안정성은 채점하지 않았어요(미확인 / ${stab.max}점).</p>`}
    <p class="h-note">주간 에디션마다 다시 측정되는 GenRank 카테고리 순위입니다. 4주 이력이 2주 미만이면 채점하지 않습니다.</p>
  </div>`;
}

function ckPanelPrice(p, fs, prices) {
  const part = fs.parts.price;
  // v4.2: brand entry — single-product lowest price is never looked up or shown.
  if (p.isBrand || isBrandName(p.name) || fs.brand) {
    const bLinks = brandLinks(p.name);
    return `<div class="ck-panel-body">
      <p class="ck-panel-lead">${esc(part.detail)}</p>
      <p class="ck-panel-note">브랜드 항목은 단일 제품이 아니어서 단일 최저가를 조회하지 않아요. ‘${esc(p.name)}’ 공식몰이나 대표 제품을 네이버 쇼핑·다나와에서 검색해 보세요.</p>
      <div class="ck-links">
        <a href="${esc(bLinks.naver)}" target="_blank" rel="noopener" data-brand-link="naver">네이버 쇼핑에서 브랜드 보기 ${icon("arrowUpRight", "", 12)}</a>
        <a href="${esc(bLinks.danawa)}" target="_blank" rel="noopener" data-brand-link="danawa">다나와에서 브랜드 보기 ${icon("arrowUpRight", "", 12)}</a>
        <a href="${esc(bLinks.coupang)}" target="_blank" rel="noopener" data-brand-link="coupang">쿠팡에서 보기 ${icon("arrowUpRight", "", 12)}</a>
      </div>
    </div>`;
  }
  const price = priceEntry(prices, p.name);
  const links = price.links || priceLinks(p.name);
  const live = !!(price.configured && price.matched && price.amount);
  if (live) {
    const alts = (price.alternates || []).filter((a) => a && a.mall && a.price).slice(0, 3);
    const altHtml = alts.length
      ? `<p class="kicker">대체 판매처</p><ul class="ck-kv">${alts.map((a) => `<li><span>${esc(a.mall)}</span><strong><a href="${esc(a.link || links.naver)}" target="_blank" rel="noopener">${esc(a.priceText || formatWon(a.price) || "")} ${icon("arrowUpRight", "", 12)}</a></strong></li>`).join("")}</ul>`
      : "";
    return `<div class="ck-panel-body">
      <p class="ck-panel-lead">${esc(part.detail)}</p>
      <ul class="ck-kv"><li><span>최저가</span><strong>${esc(formatWon(price.amount) || price.amountText || "")} · ${esc(price.mall || "Google Shopping")}</strong></li>${price.median ? `<li><span>카테고리 중앙값</span><strong>${esc(formatWon(price.median) || String(price.median))}</strong></li>` : ""}${price.sampleSize ? `<li><span>가격 표본</span><strong>${esc(String(price.sampleSize))}개</strong></li>` : ""}</ul>
      ${altHtml}
      <div class="ck-links"><a href="${esc(price.link || links.naver)}" target="_blank" rel="noopener">최저가 상품 보기 ${icon("arrowUpRight", "", 12)}</a><a href="${esc(links.naver)}" target="_blank" rel="noopener">네이버 쇼핑 ${icon("arrowUpRight", "", 12)}</a><a href="${esc(links.danawa)}" target="_blank" rel="noopener">다나와 ${icon("arrowUpRight", "", 12)}</a></div>
      <p class="h-note">Serper.dev Google Shopping 실측 응답(72시간 캐시)입니다. 구매 전 판매처와 옵션을 한 번 더 확인하세요.</p>
    </div>`;
  }
  const coupang = links.coupang || `https://www.coupang.com/np/search?q=${encodeURIComponent(p.name)}`;
  const keyOff = /가격 정보 확인 중|실구매 평점 미확인/.test(String(part.detail || ""));
  const priceNote = keyOff
    ? `가격 경쟁력은 같은 카테고리 실제 최저가 표본이 3개 이상 있어야 채점해요. 지금은 가격 정보를 확인 중이라 점수를 만들지 않았어요(미연결 / ${part.max}점). 최저가가 확인되면 카테고리 중앙값 대비 저렴한 정도와 대체 판매처가 여기에 표시됩니다.`
    : `가격 경쟁력은 같은 카테고리 실제 최저가 표본이 3개 이상이고 이 제품의 최저가가 일치해야 채점해요. 이 제품은 지금 채점하지 못했어요(${esc(part.detail)} · 미측정 / ${part.max}점). 최저가가 확인되면 카테고리 중앙값 대비 저렴한 정도와 대체 판매처가 여기에 표시됩니다.`;
  return `<div class="ck-panel-body">
    <p class="ck-panel-lead">${esc(part.detail)}</p>
    <p class="ck-panel-note">${priceNote}</p>
    <div class="ck-links">
      <a href="${esc(links.naver)}" target="_blank" rel="noopener" data-price-link="naver">네이버 쇼핑 최저가 ${icon("arrowUpRight", "", 12)}</a>
      <a href="${esc(links.danawa)}" target="_blank" rel="noopener" data-price-link="danawa">다나와 최저가 ${icon("arrowUpRight", "", 12)}</a>
      <a href="${esc(coupang)}" target="_blank" rel="noopener" data-price-link="coupang">쿠팡에서 보기 ${icon("arrowUpRight", "", 12)}</a>
    </div>
  </div>`;
}

// ---------- v4.3: 실구매 평가 별점 스니펫 연동 헬퍼 ----------

/** ratingSummary from /api/reviews (store-page rich snippet rating); null when unusable. */
function reviewRatingSummary(reviews) {
  const rs = reviews && reviews.ratingSummary;
  if (!rs) return null;
  const r = Number(rs.rating);
  if (!Number.isFinite(r) || r <= 0) return null;
  return rs;
}

function reviewCountsOf(reviews) {
  const c = reviews && reviews.counts;
  if (!c) return null;
  const rv = Number(c.reviews) || 0;
  const vd = Number(c.videos) || 0;
  if (!rv && !vd) return null;
  return { reviews: rv, videos: vd };
}

/** "실사용 후기 6건 · 영상 4건 확인" — only when /api/reviews actually returned items. */
function reviewCountsText(reviews) {
  const c = reviewCountsOf(reviews);
  if (!c) return null;
  return [c.reviews ? `실사용 후기 ${c.reviews}건` : null, c.videos ? `영상 ${c.videos}건` : null].filter(Boolean).join(" · ") + " 확인";
}

function ratingMissingCardText(fr, reviews) {
  const sum = reviewCountsText(reviews);
  if (sum) return `별점 없음 · ${sum} (${fr.max}점)`;
  return `별점 없음 — 실측 별점이 있는 쇼핑몰·상품 페이지를 찾지 못했어요. (${fr.max}점)`;
}

/** The single big rating line (shopping rating 우선, 없으면 /search rich snippet rating). */
function ratingLineHtml(price, reviews, { liveRating = false } = {}) {
  const rs = reviewRatingSummary(reviews);
  if (liveRating) {
    return `<p class="ul-rating" data-review-live data-review-rating="${esc(price.rating)}" data-rating-source="google-shopping"><strong>평점 ${esc(Number(price.rating).toFixed(1))}</strong>${price.ratingCount ? ` · 리뷰 ${esc(Number(price.ratingCount).toLocaleString("ko-KR"))}건` : ""}<span>${esc(price.mall || "판매처")} 기준 · Serper.dev Google Shopping 실측 응답${price.delivery ? ` · ${esc(price.delivery)}` : ""}</span></p>`;
  }
  if (rs) {
    const label = String(rs.label || rs.domain || "검색 결과");
    const domain = String(rs.domain || "");
    const methodTxt = rs.method === "snippet" ? "검색 스니펫" : "검색 리치 스니펫";
    const others = Array.isArray(rs.sources) ? rs.sources.filter((s) => s && s.domain !== domain) : [];
    const otherTxt = others.length
      ? `<span class="ul-rating-src" data-rating-other>다른 출처: ${esc(others.slice(0, 2).map((s) => `${s.label || s.domain}(${s.domain}) ${Number(s.rating).toFixed(1)}${s.ratingCount ? ` · 리뷰 ${Number(s.ratingCount).toLocaleString("ko-KR")}건` : ""}`).join(" / "))}</span>`
      : "";
    return `<p class="ul-rating" data-review-live data-review-rating="${esc(rs.rating)}" data-rating-source="${esc(domain)}" data-rating-method="${esc(rs.method || "rich-snippet")}"><strong>평점 ${esc(Number(rs.rating).toFixed(1))}</strong>${rs.ratingCount ? ` · 리뷰 ${esc(Number(rs.ratingCount).toLocaleString("ko-KR"))}건` : ""}<span>${esc(label)}${domain ? `(${esc(domain)})` : ""} · Google ${methodTxt} 실측 기준</span>${otherTxt}</p>`;
  }
  return null;
}

function ratingNoneHtml(reviews) {
  const sum = reviewCountsText(reviews);
  return `<p class="ul-rating-note" data-rating-none>별점 없음 — 실측 별점이 있는 쇼핑몰·상품 페이지를 찾지 못했어요. 가짜 별점·가짜 리뷰는 만들지 않아요.${sum ? ` ${esc(sum)}.` : ""} 아래 직링크와 실사용 후기에서 확인하세요.</p>`;
}

function ckPanelRating(p, fs, prices, reviews) {
  const rv = reviews || {};
  const links = rv.links || reviewLinks(p.name);
  const part = fs.parts.rating;
  // v4.2: brand entry — no single-product rating / review lookup.
  if (p.isBrand || isBrandName(p.name) || fs.brand) {
    return `<div class="ck-panel-body">
    <p class="ck-panel-lead">${esc(part.detail)}</p>
    <p class="ul-rating-note">브랜드 항목은 단일 제품이 아니어서 실구매 평점·리뷰를 조회하지 않아요. 아래 직링크에서 ‘${esc(p.name)}’ 실제 후기를 확인하세요.</p>
    <div class="ul-links" data-review-links>
      <a class="btn btn-ghost" href="${esc(links.naverBlog)}" target="_blank" rel="noopener" data-review-link="naver-blog">${icon("quote", "", 15)} 네이버 블로그 후기 ${icon("arrowUpRight", "", 13)}</a>
      <a class="btn btn-ghost" href="${esc(links.youtube)}" target="_blank" rel="noopener" data-review-link="youtube">${icon("search", "", 15)} 유튜브 실사용 리뷰 ${icon("arrowUpRight", "", 13)}</a>
      <a class="btn btn-ghost" href="${esc(links.danawa)}" target="_blank" rel="noopener" data-review-link="danawa">${icon("list", "", 15)} 다나와 상품의견 ${icon("arrowUpRight", "", 13)}</a>
    </div>
  </div>`;
  }
  const price = priceEntry(prices, p.name);
  const liveRating = !!(price.configured && price.matched && price.amount && price.rating);
  const revLive = !!(rv.configured && (((rv.reviews || []).length) || ((rv.videos || []).length)));
  const ratingBlock = ratingLineHtml(price, reviews, { liveRating }) || ratingNoneHtml(reviews);
  const sumTxt = reviewCountsText(reviews);
  const rows = revLive
    ? `<ul class="ul-revs" data-reviews-live data-review-count="${esc((rv.reviews || []).length)}">
        ${(rv.reviews || []).map((r) => `<li class="ul-rev" data-review-item><a class="ul-rev-title" href="${esc(r.link)}" target="_blank" rel="noopener">${esc(r.title)} ${icon("arrowUpRight", "", 12)}</a><span class="ul-rev-meta">${esc(r.kind || "웹")} · ${esc(r.domain || "")}${r.date ? ` · ${esc(r.date)}` : ""}</span>${r.snippet ? `<p class="ul-rev-snip">${esc(r.snippet)}</p>` : ""}</li>`).join("")}
      </ul>
      ${(rv.videos || []).length ? `<p class="kicker">실사용 리뷰 영상</p><ul class="ul-vids" data-videos-live data-video-count="${esc(rv.videos.length)}">
        ${(rv.videos || []).map((v) => `<li class="ul-vid" data-video-item><a class="ul-rev-title" href="${esc(v.link)}" target="_blank" rel="noopener">${esc(v.title)} ${icon("arrowUpRight", "", 12)}</a><span class="ul-rev-meta">${esc(v.channel || v.source || "YouTube")}${v.length ? ` · ${esc(v.length)}` : ""}${v.date ? ` · ${esc(v.date)}` : ""}</span></li>`).join("")}
      </ul>` : ""}`
    : "";
  const note = rv.error
    ? `<p class="ul-rating-note">리뷰 서비스가 지금 응답하지 않아요(${esc(String(rv.error))}). 아래 직링크로 대신 확인해 주세요.</p>`
    : (rv.configured && !revLive ? `<p class="ul-rating-note">Serper.dev에서 리뷰·영상을 찾지 못했어요. 아래 직링크로 확인해 주세요.</p>` : "");
  return `<div class="ck-panel-body" data-ck-rating-panel>
    <p class="ck-panel-lead" data-ck-rating-lead>${esc(part.detail)}</p>
    ${ratingBlock}
    ${sumTxt ? `<p class="ul-rating-note" data-review-summary>${esc(sumTxt)}</p>` : ""}
    ${note}
    ${rows}
    <div class="ul-links" data-review-links>
      <a class="btn btn-ghost" href="${esc(links.naverBlog)}" target="_blank" rel="noopener" data-review-link="naver-blog">${icon("quote", "", 15)} 네이버 블로그 후기 ${icon("arrowUpRight", "", 13)}</a>
      <a class="btn btn-ghost" href="${esc(links.youtube)}" target="_blank" rel="noopener" data-review-link="youtube">${icon("search", "", 15)} 유튜브 실사용 리뷰 ${icon("arrowUpRight", "", 13)}</a>
      <a class="btn btn-ghost" href="${esc(links.danawa)}" target="_blank" rel="noopener" data-review-link="danawa">${icon("list", "", 15)} 다나와 상품의견 ${icon("arrowUpRight", "", 13)}</a>
    </div>
  </div>`;
}

function ckPanelCitation(p) {
  const cits = (p.citations && p.citations.length) ? p.citations : (p.citation ? [p.citation] : []);
  const rows = cits.filter((c) => c && c.url).map((c) => `<li><a href="${esc(c.url)}" target="_blank" rel="noopener"><span class="cite-domain">${esc(c.domain)}</span><span class="cite-title">${esc(c.title || c.domain)}</span>${icon("external", "", 14)}</a><span class="cite-by">${esc(c.model || "")}${c.modelRank ? ` · ${c.modelRank}위` : ""}</span></li>`).join("");
  const extra = (p.sources || []).length
    ? `<div class="sources"><p class="kicker">AI 답변들이 많이 인용한 도메인</p><div class="src-chips">${p.sources.map((s) => `<span class="src-chip"><span>${esc(s.domain)}</span><em>${s.answers || 0}건</em></span>`).join("")}</div></div>`
    : "";
  return `<div class="ck-panel-body">
    ${rows ? `<ul class="cite-list">${rows}</ul>` : `<p class="ck-panel-note">인용 URL을 찾지 못했어요.</p>`}
    ${extra}
    ${sourceLine(p)}
  </div>`;
}

function ckAnalysis({ p, fs, prices, reviews, snap = null }) {
  const cs = p.consensus || {};
  const of = cs.of || 6, m = cs.mentioned ?? 0;
  const fill = Math.round((m / Math.max(1, of)) * 100);
  const cat = p.category || {};
  const q = p.question && p.question.text ? p.question.text : "";
  const quote = q ? `“${q}”` : (p.citation && p.citation.title ? `“${p.citation.title}”` : `${cat.name || ""} 대표 제품`);
  const stab = stabilityInfo(p);
  const fp = fs.parts.price, fr = fs.parts.rating;
  const cits = (p.citations || []).filter((c) => c && c.url);
  const hasCite = !!((p.citation && p.citation.url) || cits.length);
  const citeDomain = (p.citation && p.citation.domain) || (cits[0] && cits[0].domain) || ((p.sources || [])[0] && p.sources[0].domain) || "";
  const chev = `<span class="ck-chev" aria-hidden="true">${icon("chevronDown", "", 16)}</span>`;
  const cards = [];
  cards.push(`<button type="button" class="ck-card" data-fb-reveal data-ck-card="ai" aria-expanded="false" aria-controls="ck-panel-ai">
      <span class="ck-card-head"><span class="ck-card-h">AI의 순위</span>${chev}</span>
      <span class="ck-bar" aria-hidden="true"><i style="width:${fill}%"></i></span>
      <span class="ck-card-t">${esc(aiRankLine(p))}</span>
      <span class="ck-card-more">AI 6곳 모델별 답변 · 질문 보기</span>
    </button>`);
  cards.push(`<button type="button" class="ck-card" data-fb-reveal data-ck-card="genrank" aria-expanded="false" aria-controls="ck-panel-genrank">
      <span class="ck-card-head"><span class="ck-card-h">GenRank.com 순위</span>${chev}</span>
      <span class="ck-rank"><strong>${esc(String(cat.rank ?? "-"))}</strong><span>위</span>${cat.total ? `<em>/${esc(String(cat.total))}</em>` : ""}</span>
      <span class="ck-quote">${esc(quote)}</span>
      <span class="ck-card-more">GenRank 원본 카테고리 순위 · 질문·링크 보기</span>
    </button>`);
  cards.push(`<button type="button" class="ck-card" data-fb-reveal data-ck-card="stability" data-ck-stability="${esc(stab.status)}" aria-expanded="false" aria-controls="ck-panel-stability">
      <span class="ck-card-head"><span class="ck-card-h">순위 안정성</span>${chev}</span>
      ${stab.svg || `<span class="ck-card-na">이력 없음</span>`}
      <span class="ck-stab-st">${esc(stab.status)}</span>
      <span class="ck-card-t">${esc(stab.summary)}</span>
      <span class="ck-card-more">최근 4주 순위 그래프 보기</span>
    </button>`);
  cards.push(`<button type="button" class="ck-card" data-fb-reveal data-ck-card="price" aria-expanded="false" aria-controls="ck-panel-price">
      <span class="ck-card-head"><span class="ck-card-h">가격 경쟁력</span>${chev}</span>
      <span class="ck-rank${fp.measured ? "" : " is-off"}"><strong>${fp.measured ? esc(String(fp.score)) : "미연결"}</strong>${fp.measured ? `<span>/${esc(String(fp.max))}점</span>` : ""}</span>
      <span class="ck-card-t">${esc(fp.measured ? fp.detail : (fs.brand ? `브랜드 항목은 단일 최저가를 조회하지 않아요. (${fp.max}점)` : `같은 카테고리 실제 최저가 표본이 3개 이상일 때 채점해요. (${fp.max}점)`))}</span>
      <span class="ck-card-more">판매처별 가격 · 최저가 흐름 보기</span>
    </button>`);
  cards.push(`<button type="button" class="ck-card" data-fb-reveal data-ck-card="rating" data-ck-rating-state="${fr.measured ? "rated" : (fs.brand ? "brand" : "none")}"${fr.ratingSourceType ? ` data-ck-rating-source="${esc(fr.ratingSourceType)}"` : ""}${fr.ratingSource && fr.ratingSource.domain ? ` data-ck-rating-domain="${esc(fr.ratingSource.domain)}"` : ""} aria-expanded="false" aria-controls="ck-panel-rating">
      <span class="ck-card-head"><span class="ck-card-h">실구매 평가</span>${chev}</span>
      <span class="ck-rank${fr.measured ? "" : " is-off"}"><strong>${fr.measured ? esc(Number(fr.rating).toFixed(1)) : (fs.brand ? "미연결" : "별점 없음")}</strong>${fr.measured ? `<span>점</span>` : ""}</span>
      <span class="ck-card-t">${esc(fr.measured ? fr.detail : (fs.brand ? `브랜드 항목은 실구매 평점을 표시하지 않아요. (${fr.max}점)` : ratingMissingCardText(fr, reviews)))}</span>
      <span class="ck-card-more">실사용 후기 · 리뷰 영상 보기</span>
    </button>`);
  if (hasCite) {
    cards.push(`<button type="button" class="ck-card" data-fb-reveal data-ck-card="citation" aria-expanded="false" aria-controls="ck-panel-citation">
        <span class="ck-card-head"><span class="ck-card-h">인용 출처</span>${chev}</span>
        <span class="ck-domain">${esc(citeDomain)}</span>
        <span class="ck-card-t">${esc(p.citation && p.citation.model ? `${p.citation.model} 답변이 인용한 페이지예요.` : "AI 답변이 근거로 인용한 페이지예요.")}</span>
        <span class="ck-card-more">인용 원문 링크 · 많이 인용한 도메인 보기</span>
      </button>`);
  }
  // v5.2: 아래에 길게 중복으로 깔려 있던 상세 섹션을 각 카드의 패널 안으로 통합했습니다.
  const qMeta = q ? `<div class="ck-panel-q"><p class="kicker">대표 AI 질문</p><p class="verdict-q"><span class="q-ic">${icon("quote", "", 18)}</span><span class="q-text">“${esc(q)}”</span><span class="q-meta">최근 4주 답변${p.question.inclusionRate4w !== null && p.question.inclusionRate4w !== undefined ? ` · 포함률 ${pct(p.question.inclusionRate4w)}%` : ""}${p.question.meanRank ? ` · 평균 ${p.question.meanRank}위` : ""}</span></p></div>` : "";
  const rankBlock = `<div class="ck-panel-rank"><div class="verdict-rank"><p class="kicker">GenRank 카테고리 순위 · ${esc(cat.name || "")}</p><p class="rank-line"><span class="rank-num">${esc(cat.rank)}</span><span class="rank-of"><strong>위</strong> / ${esc(cat.total)}개 중</span></p><p class="rank-delta">${deltaEl(p.delta)}${p.prevRank !== null && p.prevRank !== undefined ? `<span class="prev">지난주 ${esc(p.prevRank)}위</span>` : ""}</p>${p.trend && p.trend.length >= 2 ? `<p class="rank-trend">최근 4주 ${p.trend.map((x) => `${esc(x.rank)}위`).join(" → ")}</p>` : ""}</div></div>`;
  const panels = [
    ckPanel("ai", "AI의 순위 — AI 6곳 모델별 순위", ckPanelAi(p) + (qMeta ? qMeta : ""), snap),
    ckPanel("genrank", "GenRank.com 순위 — 질문·카테고리", rankBlock + ckPanelGenrank(p), snap),
    ckPanel("stability", "순위 안정성 — 최근 4주 추세", ckPanelStability(p, fs) + (trendPanel(p) || ""), snap),
    ckPanel("price", "가격 경쟁력 — 카테고리 가격 비교", ckPanelPrice(p, fs, prices) + pdpSellersSection(p, prices) + pdpPriceTrendSection(p, prices), snap),
    ckPanel("rating", "실구매 평가 — 평점·리뷰·후기", ckPanelRating(p, fs, prices, reviews) + pdpReviewsSection(p, prices, reviews), snap),
  ];
  if (hasCite) panels.push(ckPanel("citation", "인용 출처 — 실제 인용 URL", ckPanelCitation(p) + pdpCitationsSection(p), snap));
  return { cards: cards.join(""), panels: panels.join("") };
}

function ckHeroHtml(factScore, p) {
  const brand = !!(p.isBrand || isBrandName(p.name) || (factScore && factScore.brand));
  const prov = !!(factScore && factScore.provisional);
  const statusLabel = brand ? "브랜드" : (prov ? "잠정" : "확정");
  const statusKey = brand ? "brand" : (prov ? "prov" : "final");
  const scoreStr = factScore.score === null || factScore.score === undefined ? "-" : String(factScore.score);
  const num = scoreStr === "-" ? null : Number(scoreStr);
  const pctVal = num === null || !Number.isFinite(num) ? 0 : Math.max(0, Math.min(100, num)) / 100;
  const bandLabel = factScore.band && factScore.band.label ? factScore.band.label : "";
  const basis = factScore.basisShort || factScore.basis || "";
  return `<section class="ck-hero" data-ck-hero data-frag="ck-hero" data-pdp-score-state="${statusKey}">
      <div class="pdp-score-row">
        <span class="pdp-gauge" role="img" aria-label="팩트 점수 ${esc(scoreStr)}점 / 100점">
          <svg class="pdp-gauge-svg" viewBox="0 0 100 100" focusable="false" aria-hidden="true"><circle class="pdp-gauge-track" cx="50" cy="50" r="44"></circle><circle class="pdp-gauge-fill" cx="50" cy="50" r="44" style="--p:${pctVal.toFixed(3)}"></circle></svg>
          <span class="pdp-gauge-num" data-fb-count><span class="ck-score"><strong class="ck-score-n">${esc(scoreStr)}</strong><span class="ck-score-of">/100</span></span></span>
        </span>
        <div class="pdp-score-copy">
          <p class="pdp-score-kicker"><span class="pdp-score-lbl">팩트 점수</span><span class="pdp-status is-${statusKey}${prov && !brand ? " ck-prov" : ""}" data-pdp-status="${esc(statusLabel)}"${brand ? " data-ck-brand-badge" : ""}${prov ? ` title="측정 가능한 항목만으로 100점 환산한 잠정 점수"` : ""}>${esc(statusLabel)}</span>${prov && brand ? `<span class="pdp-prov-note">잠정 환산</span>` : ""}</p>
          <p class="pdp-score-band">${esc(bandLabel)}${factScore.version ? ` · 점수 v${esc(factScore.version)}` : ""}</p>
          <p class="pdp-score-basis">${esc(basis)}</p>
        </div>
      </div>
      <p class="ck-verdict" data-ck-verdict>${esc(verdictComment(p, factScore))}</p>
    </section>`;
}

function pdpMedia(p, price, cat, scoreStr) {
  const brand = !!(p.isBrand || isBrandName(p.name));
  const img = !brand ? priceImage(price) : null;
  const live = !!img;
  const ch = Array.from(String(p.name || "?").trim())[0] || "?";
  const srcNote = live
    ? `상품 사진 · Google Shopping${price.imageSource && price.imageSource.mall ? ` · ${price.imageSource.mall}` : ""}`
    : brand ? "브랜드 항목 · 단일 제품 사진 없음" : "상품 사진 없음 · 일치하는 상품 사진을 찾지 못했어요";
  return `<div class="pdp-media" data-frag="ck-media">
    <figure class="pdp-photo${live ? " is-live" : " is-empty"}" data-pdp-photo="${live ? "live" : "placeholder"}">
      ${live
        ? `<img class="pdp-photo-img" src="${esc(img)}" alt="${esc(p.name)} 상품 사진" decoding="async" referrerpolicy="no-referrer" fetchpriority="high" data-fb-mono="${esc(ch)}">`
        : `<span class="pdp-mono" aria-hidden="true">${esc(ch)}</span><span class="pdp-ph-ic" aria-hidden="true">${icon(GROUP_ICON[p.group] || "bagCheck", "", 44)}</span>`}
    </figure>
    <div class="pdp-media-bar">
      <p class="pdp-media-src">${esc(srcNote)}</p>
      <button class="pdp-share" type="button" data-share data-share-title="${esc(p.name)}" aria-label="공유 링크 복사">${icon("link", "", 15)}<span>공유</span></button>
    </div>
  </div>`;
}

// 판매처 최저가 비교 — real Serper Google Shopping offers only; honest external search links otherwise.
function pdpSellersSection(p, prices) {
  if (p.isBrand || isBrandName(p.name)) {
    const bLinks = brandLinks(p.name);
    return `<section class="pdp-sec pdp-sec-sellers" id="pdp-sellers" data-pdp-sellers="brand" data-frag="ck-sellers" data-fb-reveal>
      <div class="pdp-sec-head"><p class="eyebrow">판매처 최저가 비교</p><h2>‘${esc(p.name)}’ 공식몰과 대표 제품</h2></div>
      <div class="pdp-panel">
        <p class="pdp-panel-note">브랜드 항목은 단일 제품이 아니어서 최저가를 조회하지 않아요. 공식몰이나 대표 제품을 검색해 보세요.</p>
        <div class="pdp-link-row">
          <a class="btn btn-ghost" href="${esc(bLinks.naver)}" target="_blank" rel="noopener">네이버 쇼핑에서 브랜드 보기 ${icon("arrowUpRight", "", 13)}</a>
          <a class="btn btn-ghost" href="${esc(bLinks.danawa)}" target="_blank" rel="noopener">다나와에서 브랜드 보기 ${icon("arrowUpRight", "", 13)}</a>
          <a class="btn btn-ghost" href="${esc(bLinks.coupang)}" target="_blank" rel="noopener">쿠팡에서 브랜드 보기 ${icon("arrowUpRight", "", 13)}</a>
        </div>
      </div>
    </section>`;
  }
  const price = priceEntry(prices, p.name);
  const link = price.links || priceLinks(p.name);
  const live = !!(price.configured && price.matched && price.amount);
  const coupang = link.coupang || `https://www.coupang.com/np/search?q=${encodeURIComponent(p.name)}`;
  if (!live) {
    const note = price.configured
      ? "이 제품은 일치하는 최저가를 찾지 못했어요. 가격 숫자를 지어내지 않고, 정확한 상품명으로 바로 검색할 수 있는 링크만 안내합니다."
      : "최저가 정보가 확인되면 판매처별 실제 최저가가 여기에 표시됩니다. 지금은 정확한 상품명으로 바로 검색하세요.";
    return `<section class="pdp-sec pdp-sec-sellers" id="pdp-sellers" data-pdp-sellers="compare" data-frag="ck-sellers" data-fb-reveal>
      <div class="pdp-sec-head"><p class="eyebrow">판매처 최저가 비교</p><h2>판매처별 가격</h2></div>
      <div class="pdp-panel">
        <p class="pdp-panel-note">${esc(note)}</p>
        <div class="pdp-link-row">
          <a class="btn btn-ghost" href="${esc(link.naver)}" target="_blank" rel="noopener" data-price-link="naver">네이버 쇼핑 최저가 ${icon("arrowUpRight", "", 13)}</a>
          <a class="btn btn-ghost" href="${esc(link.danawa)}" target="_blank" rel="noopener" data-price-link="danawa">다나와 최저가 ${icon("arrowUpRight", "", 13)}</a>
          <a class="btn btn-ghost" href="${esc(coupang)}" target="_blank" rel="noopener" data-price-link="coupang">쿠팡에서 보기 ${icon("arrowUpRight", "", 13)}</a>
        </div>
      </div>
    </section>`;
  }
  const offers = [];
  const seenMall = new Set();
  const push = (o) => {
    if (!o || !o.mall || !(Number(o.price) > 0)) return;
    const k = String(o.mall).trim().toLowerCase();
    if (seenMall.has(k)) return;
    seenMall.add(k);
    offers.push(o);
  };
  push({ mall: price.mall, price: price.amount, priceText: price.amountText, link: price.link, rating: price.rating, ratingCount: price.ratingCount, title: price.title, delivery: price.delivery });
  for (const o of price.alternates || []) push(o);
  for (const o of price.offers || []) push(o);
  const rows = offers.slice(0, 4).map((o, i) => `<li class="pdp-seller${i === 0 ? " is-best" : ""}">
      <span class="pdp-seller-rank">${String(i + 1).padStart(2, "0")}</span>
      <span class="pdp-seller-body">
        <span class="pdp-seller-mall">${esc(o.mall)}${i === 0 ? `<em class="pdp-seller-best">최저가</em>` : ""}</span>
        ${o.title ? `<span class="pdp-seller-title">${esc(o.title)}</span>` : ""}
        ${o.rating && Number(o.rating) > 0 ? `<span class="pdp-seller-rate">★ ${esc(Number(o.rating).toFixed(1))}${o.ratingCount ? ` · 리뷰 ${esc(Number(o.ratingCount).toLocaleString("ko-KR"))}건` : ""}</span>` : ""}
      </span>
      <span class="pdp-seller-side"><strong>${esc(formatWon(o.price) || o.priceText || "")}</strong><a href="${esc(o.link || price.link || link.naver)}" target="_blank" rel="noopener">보기 ${icon("arrowUpRight", "", 12)}</a></span>
    </li>`).join("");
  return `<section class="pdp-sec pdp-sec-sellers" id="pdp-sellers" data-pdp-sellers="live" data-frag="ck-sellers">
    <div class="pdp-sec-head"><p class="eyebrow">판매처 최저가 비교</p><h2>판매처별 가격</h2></div>
    <div class="pdp-panel">
      <ol class="pdp-seller-list">${rows}</ol>
      <div class="pdp-link-row">
        <a class="btn btn-ghost" href="${esc(link.naver)}" target="_blank" rel="noopener">네이버 쇼핑에서 더 비교 ${icon("arrowUpRight", "", 13)}</a>
        <a class="btn btn-ghost" href="${esc(link.danawa)}" target="_blank" rel="noopener">다나와에서 더 비교 ${icon("arrowUpRight", "", 13)}</a>
      </div>
      <p class="h-note">Serper.dev Google Shopping 실측 응답(72시간 캐시)입니다. 구매 전 판매처와 옵션을 한 번 더 확인하세요.</p>
    </div>
  </section>`;
}

// 가격 변동 추이 — line/area graph from real recorded snapshots only; one snapshot → honest baseline.
// v4.8: `price.history` is accumulated daily in KV (1 snapshot per KST day, max 60).
//   2+ snapshots → real curve + 최저~최고 범위 + 변동폭(▼/▲) · 1 snapshot → honest baseline · 0 → empty.
function pdpPriceTrendSection(p, prices) {
  if (p.isBrand || isBrandName(p.name)) return "";
  const price = priceEntry(prices, p.name);
  const live = !!(price.configured && price.matched && price.amount);
  const rawHist = Array.isArray(price.history) ? price.history : [];
  const hist = rawHist
    .map((h) => {
      const rawDate = String(h && (h.date || h.at || "")).slice(0, 10);
      const y = Number(h && (h.price ?? h.amount));
      const store = h && h.store ? String(h.store) : (h && h.mall ? String(h.mall) : "");
      return { date: rawDate, x: rawDate.slice(5).replace("-", "."), y, store };
    })
    .filter((h) => /^\d{4}-\d{2}-\d{2}$/.test(h.date) && Number.isFinite(h.y) && h.y > 0)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  if (hist.length >= 2) {
    const pts = hist.slice(-7);
    const first = pts[0], last = pts[pts.length - 1];
    const lo = Math.min(...pts.map((h) => h.y)), hi = Math.max(...pts.map((h) => h.y));
    const diff = last.y - first.y;
    const pct = first.y > 0 ? Math.round((Math.abs(diff) / first.y) * 1000) / 10 : 0;
    const dir = diff < 0 ? "down" : diff > 0 ? "up" : "flat";
    const diffTxt = diff === 0 ? "변동 없음" : `${diff < 0 ? "▼" : "▲"} ${formatWon(Math.abs(diff))}${pct ? ` (${pct}%)` : ""}`;
    const rangeTxt = diff < 0 ? `첫 기록보다 ${formatWon(Math.abs(diff))} 내렸어요` : diff > 0 ? `첫 기록보다 ${formatWon(diff)} 올랐어요` : "첫 기록과 같은 가격이에요";
    const chartPts = pts.map((h) => ({ x: h.x, y: h.y, yText: `${h.date} · ${formatWon(h.y) || `${Math.round(h.y)}원`}${h.store ? ` · ${h.store}` : ""}` }));
    return `<section class="pdp-sec pdp-sec-price-trend" id="pdp-price-trend" data-pdp-price-trend="history" data-frag="ck-price-trend" data-fb-reveal>
      <div class="pdp-sec-head"><p class="eyebrow">가격 변동 추이</p><h2>최저가 흐름</h2></div>
      <div class="pdp-panel">
        <div class="pdp-price-facts" data-price-history-facts data-price-change="${dir}">
          <div class="pdp-price-fact"><span class="pdp-price-fact-k">최근 변동</span><strong class="pdp-price-fact-v is-${dir}">${esc(diffTxt)}</strong></div>
          <div class="pdp-price-fact"><span class="pdp-price-fact-k">최저 ~ 최고</span><strong class="pdp-price-fact-v">${esc(formatWon(lo) || "")} ~ ${esc(formatWon(hi) || "")}</strong></div>
          <div class="pdp-price-fact"><span class="pdp-price-fact-k">관측 기록</span><strong class="pdp-price-fact-v">${pts.length}회 · ${esc(first.x)} ~ ${esc(last.x)}</strong></div>
        </div>
        ${pdpLineChart({ points: chartPts, kind: "price", ariaLabel: `최저가 추이 ${pts.map((h) => h.y).join(" → ")}원, ${diffTxt}`, note: `하루 1회(KST) 자동 기록된 실제 최저가 ${pts.length}건을 이어 그린 그래프예요. ${rangeTxt}.` })}
      </div>
    </section>`;
  }
  if (hist.length >= 1 || live) {
    const last = hist.length ? hist[hist.length - 1] : null;
    const by = Number(last ? last.y : price.amount);
    const amount = formatWon(by) || price.amountText || "";
    const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(5, 10).replace("-", ".");
    return `<section class="pdp-sec pdp-sec-price-trend" id="pdp-price-trend" data-pdp-price-trend="baseline" data-frag="ck-price-trend" data-fb-reveal>
      <div class="pdp-sec-head"><p class="eyebrow">가격 변동 추이</p><h2>최저가 흐름</h2></div>
      <div class="pdp-panel">${pdpLineChart({ points: [{ x: last ? last.x : today, y: by, yText: `${amount} · ${last && !live ? "마지막 기록" : "지금"}` }], kind: "price", ariaLabel: `관측 시작 · 현재 최저가 ${amount}`, baselineNote: "관측 시작 · 추후 누적 시 추이 표시" })}</div>
    </section>`;
  }
  return `<section class="pdp-sec pdp-sec-price-trend" id="pdp-price-trend" data-pdp-price-trend="none" data-frag="ck-price-trend" data-fb-reveal>
    <div class="pdp-sec-head"><p class="eyebrow">가격 변동 추이</p><h2>최저가 흐름</h2></div>
    <div class="pdp-panel"><p class="pdp-chart-empty">최저가가 확인되면 이곳에 실제 관측된 가격 추이가 그래프로 표시됩니다.</p></div>
  </section>`;
}

// 실사용 후기 · 영상 링크 — visible PDP section (the score card panel keeps its full list too).
function pdpReviewsSection(p, prices, reviews) {
  const rv = reviews || {};
  const links = rv.links || reviewLinks(p.name);
  const linkRow = `<div class="pdp-link-row">
      <a class="btn btn-ghost" href="${esc(links.naverBlog)}" target="_blank" rel="noopener">${icon("quote", "", 15)} 네이버 블로그 후기 ${icon("arrowUpRight", "", 13)}</a>
      <a class="btn btn-ghost" href="${esc(links.youtube)}" target="_blank" rel="noopener">${icon("search", "", 15)} 유튜브 실사용 리뷰 ${icon("arrowUpRight", "", 13)}</a>
      <a class="btn btn-ghost" href="${esc(links.danawa)}" target="_blank" rel="noopener">${icon("list", "", 15)} 다나와 상품의견 ${icon("arrowUpRight", "", 13)}</a>
    </div>`;
  if (p.isBrand || isBrandName(p.name)) {
    return `<section class="pdp-sec pdp-sec-reviews" id="pdp-reviews" data-pdp-reviews="brand" data-frag="ck-reviews" data-fb-reveal>
      <div class="pdp-sec-head"><p class="eyebrow">실사용 후기 · 영상</p><h2>‘${esc(p.name)}’ 후기와 영상</h2></div>
      <div class="pdp-panel">
        <p class="pdp-panel-note">브랜드 항목은 단일 제품이 아니어서 실구매 평점·리뷰를 조회하지 않아요. 아래에서 실제 후기를 찾아보세요.</p>
        ${linkRow}
      </div>
    </section>`;
  }
  const price = priceEntry(prices, p.name);
  const liveRating = !!(price.configured && price.matched && price.amount && price.rating && Number(price.rating) > 0);
  const rs = reviewRatingSummary(reviews);
  const revLive = !!(rv.configured && (((rv.reviews || []).length) || ((rv.videos || []).length)));
  const sumTxt = reviewCountsText(reviews);
  let ratingHtml;
  if (liveRating) {
    ratingHtml = `<p class="pdp-rev-rating" data-pdp-reviews-rating="google-shopping"><span class="pdp-star" aria-hidden="true">★</span><strong>${esc(Number(price.rating).toFixed(1))}</strong>${price.ratingCount ? `<span>리뷰 ${esc(Number(price.ratingCount).toLocaleString("ko-KR"))}건</span>` : ""}<em>${esc(price.mall || "Google Shopping")} 기준 · Serper.dev Google Shopping 실측${price.delivery ? ` · ${esc(price.delivery)}` : ""}</em></p>`;
  } else if (rs) {
    const label = String(rs.label || rs.domain || "검색 결과");
    const domain = String(rs.domain || "");
    ratingHtml = `<p class="pdp-rev-rating" data-pdp-reviews-rating="search"><span class="pdp-star" aria-hidden="true">★</span><strong>${esc(Number(rs.rating).toFixed(1))}</strong>${rs.ratingCount ? `<span>리뷰 ${esc(Number(rs.ratingCount).toLocaleString("ko-KR"))}건</span>` : ""}<em>${esc(label)}${domain ? `(${esc(domain)})` : ""} · Google ${rs.method === "snippet" ? "검색 스니펫" : "리치 스니펫"} 실측 기준</em></p>`;
  } else {
    ratingHtml = `<p class="pdp-rev-note" data-pdp-reviews-none>별점 없음 — 실측 별점이 있는 쇼핑몰·상품 페이지를 찾지 못했어요. 가짜 별점·가짜 리뷰는 만들지 않아요.${sumTxt ? ` ${esc(sumTxt)}.` : ""}</p>`;
  }
  const note = rv.error
    ? `<p class="pdp-rev-note">리뷰 서비스가 지금 응답하지 않아요(${esc(String(rv.error))}). 아래 직링크로 대신 확인해 주세요.</p>`
    : (rv.configured && !revLive ? `<p class="pdp-rev-note">Serper.dev에서 리뷰·영상을 찾지 못했어요. 아래 직링크로 확인해 주세요.</p>` : "");
  const rows = revLive
    ? `<ul class="pdp-rev-list" data-pdp-review-list>
        ${(rv.reviews || []).slice(0, 4).map((r) => `<li class="pdp-rev-item"><a class="pdp-rev-title" href="${esc(r.link)}" target="_blank" rel="noopener">${esc(r.title)} ${icon("arrowUpRight", "", 13)}</a><span class="pdp-rev-meta">${esc(r.kind || "웹")} · ${esc(r.domain || "")}${r.date ? ` · ${esc(r.date)}` : ""}</span>${r.snippet ? `<p class="pdp-rev-snip">${esc(r.snippet)}</p>` : ""}</li>`).join("")}
      </ul>
      ${(rv.videos || []).length ? `<div class="pdp-vid-block"><p class="pdp-sub-kicker">${icon("search", "", 14)} 실사용 리뷰 영상</p><ul class="pdp-vid-list" data-pdp-video-list>
        ${(rv.videos || []).slice(0, 3).map((v) => `<li class="pdp-vid-item"><a class="pdp-rev-title" href="${esc(v.link)}" target="_blank" rel="noopener">${esc(v.title)} ${icon("arrowUpRight", "", 13)}</a><span class="pdp-rev-meta">${esc(v.channel || v.source || "YouTube")}${v.length ? ` · ${esc(v.length)}` : ""}${v.date ? ` · ${esc(v.date)}` : ""}</span></li>`).join("")}
      </ul></div>` : ""}`
    : "";
  return `<section class="pdp-sec pdp-sec-reviews" id="pdp-reviews" data-pdp-reviews="${revLive ? "live" : "links"}" data-frag="ck-reviews" data-fb-reveal>
    <div class="pdp-sec-head"><p class="eyebrow">실사용 후기 · 영상</p><h2>실사용 후기와 영상</h2></div>
    <div class="pdp-panel">
      ${ratingHtml}
      ${sumTxt ? `<p class="pdp-rev-sum" data-pdp-review-summary>${esc(sumTxt)}</p>` : ""}
      ${note}
      ${rows}
      ${linkRow}
    </div>
  </section>`;
}

// 인용 출처 — real GenRank citation URLs only.
function pdpCitationsSection(p) {
  const cits = ((p.citations && p.citations.length) ? p.citations : (p.citation ? [p.citation] : [])).filter((c) => c && c.url);
  const sources = p.sources || [];
  if (!cits.length && !sources.length) return "";
  const rows = cits.map((c, i) => `<li class="pdp-cite-item">
      <span class="pdp-cite-n" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>
      <a class="pdp-cite-link" href="${esc(c.url)}" target="_blank" rel="noopener"><span class="pdp-cite-domain">${esc(c.domain)}</span><span class="pdp-cite-title">${esc(c.title || c.domain)}</span>${icon("external", "", 14)}</a>
      <span class="pdp-cite-by">${esc(c.model || "")}${c.modelRank ? ` · ${c.modelRank}위` : ""}</span>
    </li>`).join("");
  const extra = sources.length
    ? `<div class="sources"><p class="kicker">AI 답변들이 많이 인용한 도메인</p><div class="src-chips">${sources.map((s) => `<span class="src-chip"><span>${esc(s.domain)}</span><em>${s.answers || 0}건</em></span>`).join("")}</div></div>`
    : "";
  return `<section class="pdp-sec pdp-sec-citations" id="pdp-citations" data-pdp-citations data-fb-reveal>
    <div class="pdp-sec-head"><p class="eyebrow">인용 출처</p><h2>AI 답변이 근거로 인용한 페이지</h2></div>
    <div class="pdp-panel">
      ${rows ? `<ol class="pdp-cite-list">${rows}</ol>` : `<p class="pdp-panel-note">인용 URL을 찾지 못했어요.</p>`}
      ${extra}
    </div>
  </section>`;
}

function ckCmpCardsHtml({ snap, p, prices }) {
  const cat = p.category || {};
  const peersAll = cat.key ? rankItems(snap, cat.key).items : [];
  const cmp = peersAll.filter((it) => it.slug !== p.slug).slice(0, 3);
  const extra = relatedChecks(snap, p, 3).filter((it) => it.kind === "product" && !cmp.some((c) => c.slug === it.slug));
  const cmpItems = [...cmp, ...extra].slice(0, 3);
  return cmpItems.map((it) => {
    const price = priceEntry(prices, it.name);
    const live = !!priceImage(price);
    const fs = factScoreForItem(it, prices, peersAll);
    const sc = scoreShown(fs);
    const catName = it.categoryLabel || (it.category && it.category.name) || "";
    const href = checkPath(it.slug);
    return `<article class="cmp-card" data-compare-item="${esc(it.slug)}" data-thumb="${live ? "live" : "placeholder"}" data-fb-reveal>
      <div class="sc-media">
        <a class="sc-thumb" href="${esc(href)}" aria-label="${esc(it.name)} 검증 결과 보기" tabindex="-1">${shopThumb(it, price)}</a>
      </div>
      <div class="sc-body">
        <div class="sc-top"><span class="sc-cat">${esc(catName)}</span><span class="fs-chip${fs.provisional ? " is-prov" : ""}" title="${esc(fs.basis || "")}">팩트 <strong>${sc.text === null ? "-" : esc(sc.text)}</strong></span></div>
        <h3 class="sc-name"><a href="${esc(href)}">${esc(it.name)}</a></h3>
        <div class="sc-foot">${shopPriceBlock(it, price)}</div>
        ${shopMeta(it, price)}
      </div>
    </article>`;
  }).join("") || `<p class="empty-note">비교할 다른 제품이 아직 없어요.</p>`;
}

function ckCmpGridFragment({ snap, p, prices }) {
  return `<div class="ck-cmp-grid" data-frag="ck-cmp" data-fb-stagger>${ckCmpCardsHtml({ snap, p, prices })}</div>`;
}

function ckAnalyzeFragment({ p, fs, prices, reviews, snap = null }) {
  const analysis = ckAnalysis({ p, fs, prices, reviews, snap });
  return `<section class="ck-analyze" data-frag="ck-analyze" data-fb-reveal>
      <div class="ck-sec-head"><h2>점수 분석</h2><span class="ck-sec-sub">카드를 누르면 근거와 상세가 이어서 펼쳐져요</span><a class="ck-more" href="#score-detail">자세히 알아보기 ${icon("chevronRight", "", 14)}</a></div>
      <div class="ck-cards" data-ck-cards data-fb-stagger>${analysis.cards}</div>
      <div class="ck-panels" data-ck-panels hidden>${analysis.panels}</div>
    </section>`;
}

function factScoreFragment(factScore) {
  return `<div class="fact-score-frag" data-frag="factscore">${factScoreBlock(factScore)}</div>`;
}

// ---------- v5.1: 제품 상세에 통합된 AI 편향·거품 진단 (#radar-check) ----------
function pdpRadarCheckHtml(p, snap) {
  const week = p.weekLabel || (snap && snap.meta && snap.meta.week_label) || "";
  const brand = !!(p.isBrand || isBrandName(p.name));
  const kicker = `<p class="pdp-radar-kicker">AI 거품·편향 진단</p><h2 class="pdp-radar-title" id="radar-check-title">이 제품의 편향·거품 진단</h2>`;
  if (brand) {
    return `<section class="pdp-radar is-brand" id="radar-check" data-radar-check="brand" data-radar-count="0" data-fb-reveal aria-labelledby="radar-check-title">
      <div class="pdp-radar-head">${kicker}</div>
      <p class="pdp-radar-clean"><span>브랜드 항목은 단일 제품이 아니어서 AI 거품·편향 진단 대상에서 제외돼요.</span></p>
    </section>`;
  }
  const signals = diagnoseEntityRadar(p, snap);
  const cs = p.consensus || null;
  const of = (cs && cs.of) || 6;
  const mentioned = cs && cs.mentioned !== null && cs.mentioned !== undefined ? Number(cs.mentioned) : null;
  if (!signals.length) {
    const limited = !cs || mentioned === null || mentioned === 0;
    const citeCount = Array.isArray(p.citations) ? p.citations.length : 0;
    const detail = limited
      ? (!cs || mentioned === null
        ? "AI 6곳 합의 데이터가 부족해 편향 여부를 단정하기 어려워요."
        : `AI ${of}곳 모두 이 제품을 언급하지 않았어요(0/${of}) — 데이터가 적어 편향 여부를 단정하기 어려워요${citeCount ? "" : " · 인용 URL 없음"}.`)
      : "AI 합의와 인용 출처가 고른 편이에요";
    return `<section class="pdp-radar is-${limited ? "limited" : "clean"}" id="radar-check" data-radar-check="${limited ? "limited" : "clean"}" data-radar-count="0" data-fb-reveal aria-labelledby="radar-check-title">
      <div class="pdp-radar-head">${kicker}</div>
      <p class="pdp-radar-clean"><span class="pdp-radar-ok" aria-hidden="true">${icon("shieldCheck", "", 15)}</span><strong>${limited ? "데이터가 적어 편향 여부를 단정하기 어려워요" : "특이 편향 신호 없음"}</strong><span> · ${esc(detail)}</span></p>
      <p class="pdp-radar-foot">출처: GenRank.com · ${esc(week)} 실측 기준으로 자동 진단했어요.</p>
    </section>`;
  }
  const items = signals.map((s) => `<li class="pdp-radar-item is-${esc(s.level)}" data-radar-kind="${esc(s.kind)}" data-radar-level="${esc(s.level)}">
      <div class="pdp-radar-item-head">
        <span class="pdp-radar-tag">${esc(s.shortLabel)}</span>
        <p class="pdp-radar-headline">${esc(s.headline)}</p>
      </div>
      <p class="pdp-radar-detail">${esc(s.detail)}</p>
      <ul class="pdp-radar-evid">${(s.evidence || []).map((e) => `<li>${esc(e)}</li>`).join("")}</ul>
      <p class="pdp-radar-src">${s.sourceUrl ? `근거 원문: <a href="${esc(s.sourceUrl)}" target="_blank" rel="noopener">GenRank.com에서 보기 ${icon("arrowUpRight", "", 12)}</a> · ` : ""}출처: GenRank.com · ${esc(week)}</p>
    </li>`).join("");
  return `<section class="pdp-radar is-flagged" id="radar-check" data-radar-check="flagged" data-radar-count="${signals.length}" data-fb-reveal aria-labelledby="radar-check-title">
    <div class="pdp-radar-head">
      ${kicker}
      <p class="pdp-radar-lede">GenRank.com ${esc(week)} 실측에서 이 제품에 걸린 신호 ${signals.length}개를 근거와 함께 보여 드려요. 구매 전에 꼭 확인하세요.</p>
    </div>
    <ul class="pdp-radar-list">${items}</ul>
    <p class="pdp-radar-foot">출처: GenRank.com · ${esc(week)} 실측 기준으로 자동 진단했어요. 구매 전에 근거와 원문을 꼭 확인하세요.</p>
  </section>`;
}

function productDetailV4({ snap, p, factScore, prices, reviews, source = null }) {
  const cat = p.category || {};
  const brand = !!(p.isBrand || isBrandName(p.name));
  const price = priceEntry(prices, p.name);
  const cs = p.consensus || {};
  const of = cs.of || 6, mentioned = cs.mentioned ?? 0;
  const scoreStr = factScore.score === null || factScore.score === undefined ? "-" : String(factScore.score);
  const catHref = cat.key ? `/explore?cat=${encodeURIComponent(cat.key)}` : "/explore";
  const eyebrowBits = [cat.name || null, cat.rank ? `GenRank ${cat.rank}위 / ${cat.total}` : null].filter(Boolean);
  return `<div class="ck-wrap pdp-wrap">
    <header class="ck-top">
      <a class="ck-back" href="/verify" data-ck-back data-ck-back-fallback="/verify" aria-label="뒤로 가기">${icon("chevronLeft", "", 22)}</a>
      <nav class="pdp-crumb" aria-label="breadcrumb">
        <a href="/">홈</a><span class="pdp-crumb-sep" aria-hidden="true">${icon("chevronRight", "", 12)}</span><a href="/explore">둘러보기</a><span class="pdp-crumb-sep" aria-hidden="true">${icon("chevronRight", "", 12)}</span>${cat.name ? `<a href="${esc(catHref)}">${esc(cat.name)}</a><span class="pdp-crumb-sep" aria-hidden="true">${icon("chevronRight", "", 12)}</span>` : ""}<span class="pdp-crumb-now" aria-current="page">${esc(p.name)}</span>
      </nav>
    </header>
    ${source ? `<div class="ck-src-row">${linkSourceBadge(source)}</div>` : ""}
    <div hidden data-recent-product data-slug="${esc(p.slug)}" data-name="${esc(p.name)}" data-cat="${esc(cat.key || "")}" data-cat-name="${esc(cat.name || "")}"></div>
    <div class="pdp-hero" data-fb-reveal>
      ${pdpMedia(p, price, cat, scoreStr)}
      <div class="pdp-info">
        <p class="pdp-eyebrow">${icon("trophy", "", 13)}<span>${esc(eyebrowBits.join(" · ") || (brand ? "브랜드 항목" : "제품"))}</span></p>
        <h1 class="ck-title">${esc(p.name)}</h1>
        <div class="pdp-meta-row">
          <span class="pdp-meta-item">${icon("shieldCheck", "", 14)} AI ${of}곳 중 ${mentioned}곳 언급 · AI 합의 순위</span>
          ${p.editionLabel ? `<span class="pdp-meta-item">${esc(p.editionLabel)}</span>` : ""}
        </div>
        <div class="pdp-gn-row">${gnSrc(snap, p, { kinds: "eqc", cls: "pdp-gn-src" })}</div>
        ${ckHeroHtml(factScore, p)}
        ${ckPriceBar(p, prices, reviews)}
        <div class="pdp-cart-row" data-pdp-cart-row>${cartAddBtn({ slug: p.slug, name: p.name, category: p.category }, { cls: "cart-add-pdp", label: "내 목록에 담기" })}<a class="pdp-cart-link" href="/cart">내 목록 · 팩트 진단 ${icon("arrowRight", "", 13)}</a></div>
        ${weekTraceHtml(snap, p)}
        ${pdpRadarCheckHtml(p, snap)}
      </div>
    </div>
    ${nextActionsHtml({ snap, p, prices, context: "check" })}
    ${ckAnalyzeFragment({ p, fs: factScore, prices, reviews, snap })}
    <div class="pdp-detail">
      <details class="ck-detail pdp-score-details" id="score-detail" data-fb-reveal>
        <summary>팩트 점수 100점 산정 내역 보기</summary>
        ${factScoreFragment(factScore)}
        <p class="h-note">팩트 점수 산정 방식 전체는 <a href="/about#fact-score">소개 페이지</a>에서 공개합니다.</p>
      </details>
      ${actionSections(snap, p, prices)}
    </div>
  </div>`;
}

export function renderCheck({ snap, payload: p, freshness, simQuery = "", canonical, prices = {}, reviews = null, hydrate = null, source = null }) {
  const related = relatedChecks(snap, p, 4);
  const scorePeers = p.matched ? checkScorePeers(snap, p) : [];
  const reviewOpts = reviews ? { ratingSummary: reviewRatingSummary(reviews), reviewCounts: reviewCountsOf(reviews) } : null;
  const factScore = p.matched ? factScoreForItem(p, prices, scorePeers, reviewOpts) : null;
  const queryText = String(p.query || "").trim();
  const title = p.matched
    ? `${p.name} — ${p.category.name} AI 6곳 합의 ${p.category.rank}위 | 팩트쇼핑`
    : queryText ? `‘${queryText}’ — 순위에 없음 | 팩트쇼핑` : `검색어가 비어 있어요 | 팩트쇼핑`;
  const cs = p.consensus || {};
  const totalProducts = Number((snap.meta.counts && snap.meta.counts.products) || 0);
  const description = p.matched
    ? `${p.name}: AI ${cs.of || 6}곳 중 ${cs.mentioned ?? 0}곳이 답에 넣은 ${p.category.name} ${p.category.rank}위/${p.category.total}. 인용 출처 ${(p.citation && p.citation.domain) || (p.sources[0] && p.sources[0].domain) || "GenRank.com"} · 지난주 대비 주간 변동 추적 · 최저가 비교 · 출처: GenRank.com ${p.editionLabel || ""}.`
    : queryText
      ? `‘${queryText}’${josaKo(queryText, "은는")} 아직 GenRank ${totalProducts}개 검증 목록에 없는 제품이에요. 순위에 없음 — AI 6곳 상위 추천 목록에 없거나 아직 미수집된 제품입니다. 정확한 검색어 그대로의 가격 비교·리뷰 바로가기와 같은 카테고리 AI 6곳 합의 1~3위를 보여 드립니다.`
      : "상품명·브랜드명·장소명을 입력해 GenRank AI 6곳 합의 순위와 최저가를 확인하세요.";
  const hasOg = !!(p.slug && Array.isArray(snap.meta.og_slugs) && snap.meta.og_slugs.includes(p.slug));
  const og = hasOg ? `${SITE.base}/og/check-${p.slug}.png` : `${SITE.base}/og/check.png`;
  const bmScore = factScore && factScore.score !== null && factScore.score !== undefined ? String(factScore.score) : "";
  const canBookmark = p.matched && p.kind === "product" && !!p.slug;
  const isProductV4 = !!(p.matched && p.kind === "product" && factScore && p.slug);
  let body;
  if (isProductV4) {
    body = `<div class="ck-shell">
    ${banner(freshness, simQuery)}
    ${productDetailV4({ snap, p, factScore, prices, reviews, source })}
  </div>`;
  } else {
    const subject = p.matched ? `<p class="crumb"><a href="/">홈</a>${icon("arrowRight", "", 12)}<a href="/verify">제품 검증</a>${icon("arrowRight", "", 12)}<span>${esc(p.name)}</span></p>
    <header class="page-head page-head-product">
      <div class="ph-row">
        <div class="ph-main">
          <p class="eyebrow"><span><span class="kind-tag">${esc(KIND_LABEL[p.kind] || "제품")}</span> · ${esc(p.category.name)} · ${esc(p.editionLabel || "")}</span></p>
          <h1>${esc(p.name)}</h1>
        </div>
        ${canBookmark ? cartAddBtn({ slug: p.slug, name: p.name, category: p.category }, { cls: "cart-add-sm", label: "내 목록에 담기" }) : ""}
      </div>
      <p class="lede">${esc(p.blurb || `${esc(p.category.name)} 카테고리에서 GenRank.com이 매주 측정한 AI 6곳의 합의 순위와 인용 출처입니다.`)}</p>
      ${canBookmark ? `<div hidden data-recent-product data-slug="${esc(p.slug)}" data-name="${esc(p.name)}" data-cat="${esc(p.category.key || "")}" data-cat-name="${esc(p.category.name || "")}"></div>` : ""}
    </header>
    ${conclusionCard(p, prices, factScore)}
    ${nextActionsHtml({ snap, p, prices, context: "check" })}
    <h2 class="result-h2">AI 6곳 합의 순위</h2>
    ${verdictCard(p)}` : unlistedSubject(snap, p, prices, reviews);
    if (!p.matched) {
      body = `<div class="ck-shell pdp-ul-shell">
    ${banner(freshness, simQuery)}
    ${queryText ? unlistedDetailV4({ snap, p, prices, reviews, source }) : `${source ? `<div class="ck-src-row">${linkSourceBadge(source)}</div>` : ""}${subject}`}
  </div>`;
    } else {
      body = `<div class="wrap page-wrap">
    ${banner(freshness, simQuery)}
    ${source ? `<div class="ck-src-row">${linkSourceBadge(source)}</div>` : ""}
    ${subject}
    ${trendPanel(p)}
    ${actionSections(snap, p, prices)}
  </div>
  <section class="band sec-related" data-fb-reveal><div class="wrap">
    <div class="sec-head"><p class="eyebrow">다른 제품</p><h2>함께 비교하면 좋은 항목</h2></div>
    <div class="item-grid item-grid-4" data-frag="related">${related.map((it) => itemCard(it, prices, { snap })).join("")}</div>
    <div class="related-cta"><a class="btn btn-ghost" href="/verify">다른 제품 검증하기</a><a class="btn btn-ghost" href="/explore">둘러보기</a><a class="btn btn-ghost" href="/ranking">순위 보기</a></div>
  </div></section>`;
    }
  }
  body += hydrateScript(hydrate);
  const jsonLd = {
    "@context": "https://schema.org", "@type": "WebPage", name: title, description, url: canonical,
    isPartOf: { "@type": "WebSite", name: "팩트쇼핑 (FACT shopping)", url: SITE.base },
    about: p.matched ? { "@type": "Thing", name: p.name, description: `${p.category.name} GenRank 순위 ${p.category.rank}위 / ${p.category.total}` } : undefined,
    publisher: { "@type": "Organization", name: "FACT shopping" },
  };
  return layout({ snap, title, description, canonical, ogImage: og, ogType: "article", active: p.matched ? "verify" : "", body, jsonLd, bodyClass: "page-check page-check-v46" });
}

// ================= v5.0: AI 거품·편향 탐지기 (/radar) =================

function radarItemHtml(snap, cardId, it) {
  const cat = it.categoryName ? `${it.categoryName}${it.catRank ? ` · GenRank ${it.catRank}위/${it.catTotal}` : ""}` : "";
  const evid = (it.evidence || []).map((e) => `<li>${esc(e)}</li>`).join("");
  let extra = "";
  if (cardId === "citation") {
    const doms = (it.domains || []).map((d) => `<span class="rd-dom rd-dom-${esc(d.bucket)}">${esc(d.domain)}</span>`).join("");
    const uc = it.ugcCite ? `<a class="rd-cite-link" href="${esc(it.ugcCite.url)}" target="_blank" rel="noopener"><span class="rd-cite-dom">${esc(it.ugcCite.domain)}</span><span>${esc(it.ugcCite.title || "인용 원문")}</span>${icon("external", "", 13)}</a>` : "";
    extra = `<p class="rd-metric-line">인용 ${esc(String(it.citeCount))}건 중 블로그·커뮤니티 ${esc(String(it.ugcCount))}건 (${esc(String(it.ugcPct))}%)</p><div class="rd-doms">${doms}</div>${uc}`;
  } else if (cardId === "engine") {
    const kind = it.kind === "naver-only" ? "국내 AI만 언급" : "글로벌 AI만 언급";
    extra = `<p class="rd-engine-split"><span class="rd-eng-tag ${esc(it.kind)}">${esc(kind)}</span><span>국내 AI ${esc(String(it.naverCount))}/2곳</span><span>글로벌 AI ${esc(String(it.globalCount))}/4곳</span></p><p class="rd-engine-names">${esc([...(it.naverEngines || []), ...(it.globalEngines || [])].join(" · "))}</p>`;
  } else if (cardId === "volatility") {
    extra = `<p class="rd-trend-line"><span class="rd-change ${it.dir === "up" ? "is-up" : "is-down"}">${it.dir === "up" ? "+" : ""}${esc(String(it.change))}계단</span><span>${esc(it.trendText || "")}</span></p>`;
  } else if (cardId === "contrast") {
    extra = `<p class="rd-contrast-badge">GenRank ${esc(String(it.catRank))}위 / ${esc(String(it.catTotal))}개 중 · AI ${esc(String(it.mentioned))}/${esc(String(it.of))}곳 언급${it.why ? ` · ${esc(it.why)}` : ""}</p>`;
  }
  const detailHref = `${checkPath(it.slug)}#radar-check`;
  return `<li class="rd-item" data-item="${esc(it.slug)}" data-radar-item="${esc(cardId)}">
    <div class="rd-item-head">
      <a class="rd-item-name" href="${esc(detailHref)}">${esc(it.name)}</a>
      <span class="rd-item-cat">${esc(cat)}</span>
    </div>
    <ul class="rd-evid">${evid}</ul>
    ${extra}
    <div class="rd-item-acts">
      <a class="btn btn-ghost btn-sm" href="${esc(detailHref)}">상세 검증 ${icon("arrowRight", "", 13)}</a>
      ${cartAddBtn(it, { cls: "cart-add-sm" })}
    </div>
    ${gnSrc(snap, it, { kinds: "eqc", cls: "gn-src-sm" })}
  </li>`;
}

function radarCompositionHtml(card) {
  const rows = (card.composition || []).map((b) => `<li class="rd-comp-row" data-bucket="${esc(b.key)}"><span class="rd-comp-l">${esc(b.label)}</span><span class="rd-comp-bar" aria-hidden="true"><i style="width:${b.pct}%"></i></span><span class="rd-comp-v"><strong>${esc(String(b.pct))}%</strong> · ${esc(String(b.count))}건</span></li>`).join("");
  return `<ul class="rd-comp" aria-label="인용 출처 구성">${rows}</ul>`;
}

function radarEngineTableHtml(radar, card) {
  const total = radar.totalReal || 1;
  const rows = (card.engineStats || []).map((e) => `<tr><th scope="row">${esc(e.name)}<span class="rd-eng-prov">${esc(e.provider)}${e.naver ? " · 국내" : " · 글로벌"}</span></th><td>${esc(String(e.mentioned))}개 (${Math.round((e.mentioned / total) * 100)}%)</td><td>${esc(String(e.rank1))}회</td><td>${esc(String(e.sole))}개</td></tr>`).join("");
  return `<div class="table-wrap"><table class="tbl rd-eng-table"><caption>AI 엔진 6곳별 집계 — 개별 제품 ${esc(String(radar.totalReal))}개 · 출처: GenRank.com · ${esc(radar.weekLabel)}</caption><thead><tr><th>엔진</th><th>언급한 제품</th><th>1위로 꼽은 횟수</th><th>단독 언급</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

export function renderRadar({ snap, freshness, simQuery = "" }) {
  const radar = buildRadar(snap);
  const m = snap.meta;
  const week = radar.weekLabel;
  const ugcPct = radar.citeTotal ? Math.round((radar.bucketCounts.ugc / radar.citeTotal) * 1000) / 10 : 0;
  const stats = [
    { k: "개별 제품", v: radar.totalReal, sub: `브랜드 항목 ${radar.brandExcluded}개 제외` },
    { k: "인용 URL", v: radar.citeTotal, sub: `인용이 붙은 제품 ${radar.withCitations}개` },
    { k: "블로그·커뮤니티 인용", v: `${ugcPct}%`, sub: `${radar.bucketCounts.ugc} / ${radar.citeTotal}건` },
    { k: "국내 AI만 추천", v: radar.naverOnly, sub: `글로벌 AI만 ${radar.globalOnly}개` },
    { k: "AI 6곳 만장일치", v: radar.unanimous, sub: `${radar.totalReal}개 중 ${Math.round((radar.unanimous / Math.max(1, radar.totalReal)) * 1000) / 10}%` },
    { k: "AI 미언급 (0/6)", v: radar.zero, sub: `${Math.round((radar.zero / Math.max(1, radar.totalReal)) * 1000) / 10}%` },
  ].map((s) => `<li class="rd-stat"><span class="rd-stat-k">${esc(s.k)}</span><strong class="rd-stat-v">${esc(String(s.v))}</strong><span class="rd-stat-sub">${esc(s.sub)}</span></li>`).join("");
  const cards = radar.cards.map((card) => {
    const topItem = card.items[0] || null;
    const extra = card.id === "citation" ? radarCompositionHtml(card) : card.id === "engine" ? radarEngineTableHtml(radar, card) : "";
    const items = card.items.map((it) => radarItemHtml(snap, card.id, it)).join("");
    return `<section class="rd-card" id="radar-${esc(card.id)}" data-radar-section="${esc(card.id)}" data-fb-reveal>
      <div class="rd-card-head">
        <p class="rd-kicker">${esc(card.kicker)}</p>
        <h2 class="rd-title">${esc(card.title)}</h2>
        <p class="rd-fact">${esc(card.fact)}</p>
        <div class="rd-metric"><span class="rd-metric-k">${esc(card.metric.label)}</span><strong class="rd-metric-v">${esc(card.metric.value)}</strong><span class="rd-metric-sub">${esc(card.metric.sub)}</span></div>
      </div>
      ${extra}
      <ol class="rd-items">${items}</ol>
      <p class="rd-why">${icon("info", "", 15)}<span><strong>왜 주목해야 하나</strong> — ${esc(card.why)}</span></p>
      <p class="rd-src">출처: <a href="${SITE.grBase}" target="_blank" rel="noopener">GenRank.com</a> · ${esc(week)}${topItem && topItem.links && topItem.links.genrankQuestion ? ` · <a href="${esc(topItem.links.genrankQuestion)}" target="_blank" rel="noopener">질문 원문</a>` : ""}${topItem && topItem.links && topItem.links.genrankCategory ? ` · <a href="${esc(topItem.links.genrankCategory)}" target="_blank" rel="noopener">카테고리 원문</a>` : ""}</p>
    </section>`;
  }).join("");
  const modelNames = (m.models || []).map((x) => x.name).filter(Boolean).join(" · ");
  const body = `<div class="rd-shell">
    ${banner(freshness, simQuery)}
    <header class="rd-head" data-fb-reveal>
      <p class="rd-eyebrow"><span class="rd-eyebrow-rule" aria-hidden="true"></span>AI 거품·편향 탐지기<span class="rd-sep" aria-hidden="true">·</span><span>출처: <a href="${SITE.grBase}" target="_blank" rel="noopener">GenRank.com</a> · ${esc(m.edition_label)}</span></p>
      <h1 class="rd-h1">AI가 추천한 이유를, 데이터로 뜯어봤어요.</h1>
      <p class="rd-lede">GenRank.com API v2가 매주 측정한 <strong>개별 제품 ${esc(String(radar.totalReal))}개 · 인용 URL ${esc(String(radar.citeTotal))}건 · AI 엔진 6곳</strong>의 실제 응답에서 자동 계산한 반전 사실입니다. 이 서비스가 아니면 발견하기 어려운 인용 출처 편중, 국내·글로벌 AI 의견 불일치, 고순위·저합의 제품, 4주 순위 급변동을 근거 수치와 원문 링크로 공개합니다.</p>
      <p class="rd-integrated-note" data-radar-integrated>${icon("info", "", 15)}<span>개별 제품 상세 화면에도 같은 진단이 통합돼 있어요 — 아래 제품을 누르면 <a href="/check/sony-zv-e10-ii#radar-check">제품 상세의 진단(#radar-check)</a>으로 바로 이동합니다.</span></p>
    </header>
    <ul class="rd-stats" aria-label="탐지기 요약 통계">${stats}</ul>
    <nav class="rd-toc" aria-label="탐지기 목차">${radar.cards.map((c) => `<a href="#radar-${esc(c.id)}">${esc(c.kicker)}</a>`).join("")}</nav>
    ${cards}
    <section class="rd-method" id="radar-method" data-fb-reveal>
      <h2 class="rd-title">이 수치는 어떻게 계산했나</h2>
      <ul class="rd-method-list">
        <li><strong>데이터</strong>: src/snapshot.json — GenRank.com API v2 실측 (${esc(m.edition_label)} · 방법론 v${esc(m.methodology_version)}). 쇼핑 카테고리 ${esc(String(radar.categories))}개 · 제품 ${esc(String(radar.totalProducts))}개 중 순수 브랜드 항목 ${esc(String(radar.brandExcluded))}개를 제외한 <strong>개별 제품 ${esc(String(radar.totalReal))}개</strong>, 인용 URL ${esc(String(radar.citeTotal))}건, AI 엔진 6곳(${esc(modelNames)}).</li>
        <li><strong>인용 출처 분류</strong>: 인용 도메인 문자열 규칙만 사용합니다. 블로그·커뮤니티(blog.naver.com · tistory.com · reddit.com · namu.wiki · dcinside.com 등) / 쇼핑·리뷰 플랫폼(product.shopping.naver.com · coupang.com · glowpick.com · hwahae.co.kr 등) / 영상(youtube.com 등) / 그 외(공식몰·언론·전문 매체). 규칙에 없는 도메인은 ‘그 외’로 들어갑니다.</li>
        <li><strong>AI 엔진 구분</strong>: 국내 = Naver AI Tab · Naver AI Briefing, 글로벌 = Claude Haiku 5.5 · Gemini 3.5 Flash-Lite · GPT-6 Luna · Google AI Overviews. 제품의 consensus.models에서 각 엔진이 이 제품을 언급했는지만 셀니다.</li>
        <li><strong>고순위·저합의</strong>: item.category.rank가 1~3위인데 item.consensus.mentioned가 2곳 이하인 개별 제품을 셉니다.</li>
        <li><strong>4주 순위 급변동</strong>: item.trend의 최근 4주 값에서 첫 주 순위 − 마지막 주 순위입니다. 카테고리 전체 개수가 주마다 달라질 수 있어 참고 지표로만 보세요.</li>
        <li><strong>한계</strong>: 인용 도메인 분류는 자동 규칙이라 일부 도메인이 ‘그 외’로 묶일 수 있고, 인용 글이 협찬·광고 글인지 자체를 판별하지는 않습니다 — 어떤 글이 근거였는지 보여 줄 뿐입니다. 가격·별점에 대한 결론은 실제 최저가 데이터가 있는 곳에서만 표시합니다.</li>
      </ul>
      <p class="rd-src">출처: <a href="${SITE.grBase}" target="_blank" rel="noopener">GenRank.com</a> · ${esc(week)} · 모든 수치는 스냅샷에서 동일하게 재계산할 수 있습니다.</p>
    </section>
    <p class="rd-cta"><a class="btn btn-ok" href="${esc(checkPath(((getItem(snap, FEATURED_SLUG) && getItem(snap, FEATURED_SLUG).kind === "product" ? getItem(snap, FEATURED_SLUG) : realRankItems(snap, "all").items[0]) || { slug: "" }).slug))}">대표 제품 검증 결과 보기 ${icon("arrowRight", "", 14)}</a><a class="btn btn-ghost" href="/cart">장바구니 팩트 진단 ${icon("arrowRight", "", 14)}</a><a class="btn btn-ghost" href="/explore">둘러보기</a></p>
  </div>`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "WebPage", name: "AI 거품·편향 탐지기 — 팩트쇼핑", url: `${SITE.base}/radar`,
    description: `GenRank.com ${week} 실측 스냅샷에서 인용 출처 편중(블로그·커뮤니티 ${ugcPct}%), 국내·글로벌 AI 의견 불일치, 고순위·저합의 제품, 4주 순위 급변동을 자동 계산한 리포트.`,
    isPartOf: { "@type": "WebSite", name: "팩트쇼핑 (FACT shopping)", url: SITE.base },
    publisher: { "@type": "Organization", name: "FACT shopping" },
  };
  return layout({
    snap,
    title: "AI 거품·편향 탐지기 — 인용 편중 · AI 엔진 불일치 · 순위 반전 리포트 | 팩트쇼핑",
    description: `GenRank.com ${week} 실측에서 AI 추천 인용 ${radar.citeTotal}건 중 블로그·커뮤니티 ${ugcPct}%, 국내 AI만 추천 ${radar.naverOnly}개 · 글로벌 AI만 ${radar.globalOnly}개, 카테고리 1~3위인데 AI 언급 2곳 이하 ${radar.catTop3Low}개, 4주 최대 +${radar.topRiser ? radar.topRiser.change : 0}계단을 자동 계산했습니다. 출처: GenRank.com · ${week}.`,
    canonical: `${SITE.base}/radar`, ogImage: `${SITE.base}/og/radar.png`, active: "radar", body, jsonLd, bodyClass: "page-radar",
  });
}

// ================= v5.0: 장바구니 팩트 진단기 (/cart) =================

function cartPriceHtml(p) {
  if (p && p.live) {
    return `<a class="ct-price is-live" href="${esc(p.link || (p.links && p.links.naver) || "#")}" target="_blank" rel="noopener"><strong>${esc(p.text)}</strong><span> · ${esc(p.mall)}</span>${icon("arrowUpRight", "", 12)}</a>`;
  }
  const links = (p && p.links) || priceLinks("");
  return `<span class="ct-price is-pending">${esc((p && p.note) || "가격 확인 후 계산")}</span><span class="ct-price-links"><a href="${esc(links.naver)}" target="_blank" rel="noopener">네이버 쇼핑</a> · <a href="${esc(links.danawa)}" target="_blank" rel="noopener">다나와</a></span>`;
}

function cartItemHtml(snap, it) {
  if (!it.found) {
    return `<li class="ct-item is-missing" data-cart-item="${esc(it.slug)}" data-verdict="check">
      <div class="ct-item-top"><span class="ct-verdict is-check">${esc(it.verdictLabel)}</span><span class="ct-cat">목록에 없는 slug</span></div>
      <h3 class="ct-name">${esc(it.name)}</h3>
      <p class="ct-reason">${esc(it.reason)}</p>
      <div class="ct-acts"><button class="ct-remove" type="button" data-cart-remove="${esc(it.slug)}">${icon("trash", "", 14)} 내 목록에서 빼기</button></div>
    </li>`;
  }
  const item = getItem(snap, it.slug);
  const alt = it.alt;
  const radar = Array.isArray(it.radar) ? it.radar : [];
  const radarTop = radar[0] || null;
  const radarHtml = radarTop
    ? `<p class="ct-radar is-${esc(radarTop.level)}" data-ct-radar="${esc(radarTop.kind)}" data-ct-radar-count="${radar.length}"><span class="ct-radar-k">편향·거품 진단</span><strong class="ct-radar-tag">${esc(radarTop.shortLabel)}${radar.length > 1 ? ` 외 ${radar.length - 1}개` : ""}</strong><span class="ct-radar-txt">— ${esc(radarTop.headline)}</span><a class="ct-radar-link" href="${esc(checkPath(it.slug))}#radar-check">근거 보기 ${icon("arrowRight", "", 11)}</a></p>`
    : "";
  const altHtml = alt
    ? `<div class="ct-alt">
        <p class="kicker">같은 카테고리 AI 합의 1순위</p>
        <a class="ct-alt-name" href="${esc(checkPath(alt.slug))}">${esc(alt.name)}</a>
        <p class="ct-alt-meta">AI ${alt.of}곳 중 ${alt.mentioned}곳 언급${alt.meanRank !== null ? ` · 평균 ${alt.meanRank}위` : ""}${alt.catRank ? ` · GenRank ${alt.catRank}위/${alt.catTotal}` : ""}</p>
        <p class="ct-alt-price">${cartPriceHtml(alt.price)}</p>
        ${it.verdict === "review" ? `<button class="btn btn-ok btn-sm" type="button" data-cart-replace data-cart-old="${esc(it.slug)}" data-cart-alt="${esc(alt.slug)}" data-cart-alt-name="${esc(alt.name)}">1클릭 교체 ${icon("compare", "", 14)}</button>` : `<a class="btn btn-ghost btn-sm" href="${esc(checkPath(alt.slug))}">대체 1위 비교 ${icon("arrowRight", "", 13)}</a>`}
      </div>`
    : `<div class="ct-alt is-none"><p class="kicker">대체 후보</p><p class="ct-alt-meta">같은 카테고리에 비교할 다른 개별 제품이 없어요.</p></div>`;
  const saveLine = it.savings ? `<p class="ct-save is-known">${icon("tag", "", 14)}<strong>절약 가능 ${esc(it.savingsNote)}</strong></p>` : (it.savingsNote ? `<p class="ct-save">${icon("tag", "", 14)}<span>${esc(it.savingsNote)}</span></p>` : "");
  return `<li class="ct-item" data-cart-item="${esc(it.slug)}" data-verdict="${esc(it.verdict)}">
    <div class="ct-item-top">
      <span class="ct-verdict is-${esc(it.verdict)}">${esc(it.verdictLabel)}</span>
      <span class="ct-cat">${esc(it.categoryName)}${it.catRank ? ` · GenRank ${esc(String(it.catRank))}위/${esc(String(it.catTotal))}` : ""}</span>
    </div>
    <h3 class="ct-name"><a href="${esc(checkPath(it.slug))}">${esc(it.name)}</a></h3>
    <p class="ct-reason">${esc(it.reason)}</p>
    ${radarHtml}
    <ul class="ct-evid">${(it.evidence || []).map((e) => `<li>${esc(e)}</li>`).join("")}</ul>
    <div class="ct-grid">
      <div class="ct-now"><p class="kicker">${it.isBrand ? "브랜드 항목" : "지금 담은 상품"}</p><p class="ct-now-price">${cartPriceHtml(it.price)}</p>${it.price && it.price.live && it.price.stats && it.price.stats.state !== "none" ? priceBadgeHtml(it.price.stats, { cls: "ct-low-badge" }) : ""}</div>
      ${altHtml}
    </div>
    ${saveLine}
    ${it.isBrand ? "" : targetBoxHtml({ slug: it.slug, name: it.name, price: it.price && it.price.live ? it.price.amount : null, cls: "ct-target" })}
    <div class="ct-acts">
      <a class="btn btn-ghost btn-sm" href="${esc(checkPath(it.slug))}">상세 검증 ${icon("arrowRight", "", 13)}</a>
      <button class="ct-remove" type="button" data-cart-remove="${esc(it.slug)}">${icon("trash", "", 14)} 빼기</button>
    </div>
    ${item ? gnSrc(snap, item, { kinds: "eqc", cls: "gn-src-sm" }) : ""}
  </li>`;
}

function cartDiagnosisHtml({ snap, diag, isExample = false }) {
  const s = diag.summary;
  const savingsKnown = s.savingsState === "known";
  const bigTxt = savingsKnown ? `${s.savingsTotalText}` : "가격 확인 후 계산";
  const subTxt = savingsKnown
    ? `실측 최저가가 모두 확인된 교체 검토 ${s.savingsItems}개 항목만 합산 · 가격 미확인 ${s.pendingCount}개는 제외`
    : (s.savingsState === "pending" ? `가격이 확인되지 않은 교체 검토 항목 ${s.pendingCount}개 — 최저가가 조회되면 이 자리에 절약 가능 금액이 계산됩니다. 가짜 금액은 표시하지 않아요.` : "지금은 절약 가능 금액이 계산된 교체 검토 항목이 없어요.");
  const items = diag.items.map((it) => cartItemHtml(snap, it)).join("");
  return `<div class="ct-diagnosis" data-frag="cart-diagnosis" data-cart-example-view="${isExample ? "1" : "0"}" data-cart-total="${s.total}" data-cart-review="${s.review}">
    ${cartWeekTraceHtml(snap, diag)}
    <section class="ct-summary" aria-label="진단 요약">
      <div class="ct-sum-main">
        <p class="ct-sum-k">${savingsKnown ? "절약 가능 금액" : "절약 가능 금액"}</p>
        <p class="ct-sum-v${savingsKnown ? " is-known" : ""}">${esc(bigTxt)}</p>
        <p class="ct-sum-sub">${esc(subTxt)}</p>
      </div>
      <ul class="ct-sum-counts">
        <li class="is-keep"><span>유지</span><strong>${s.keep}</strong></li>
        <li class="is-review"><span>교체 검토</span><strong>${s.review}</strong></li>
        <li class="is-check"><span>직접 확인 필요</span><strong>${s.check}</strong></li>
      </ul>
      <p class="ct-sum-note">판정 기준: AI 6곳 중 5곳 이상 언급 → 유지 · 같은 카테고리 AI 합의 1순위가 더 높으면 → 교체 검토 · 그 밖에는 직접 확인 필요. 각 항목에 편향·거품 신호가 걸리면 판정 이유 옆에 1줄로 함께 표시합니다. 현재 최저가가 확인된 상품 ${s.knownPriceItems}개.</p>
    </section>
    <ol class="ct-items">${items}</ol>
  </div>`;
}

// v5.3: /cart 첫 카드 — ‘내 장바구니 불러오기’ 업로드 카드 (시안 C와 같은 카드 비율 · 기존 [data-cart-scan] OCR 파이프라인 재사용)
function cartUploadCardHtml() {
  return `<article class="ct-up mc-c-card" data-cart-scan data-cs-variant="cart" data-cart-upload-card aria-label="내 장바구니 불러오기">
    <div class="ct-up-top">
      <h2 class="ct-up-title">내 장바구니 불러오기</h2>
      <span class="ct-up-ic" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="10" y="8" width="18" height="24" rx="3"/><path d="M15 15h8M15 20h8M15 25h5"/><path d="M32 17h4a3 3 0 0 1 3 3v16a3 3 0 0 1-3 3H24a3 3 0 0 1-3-3v-4"/><path d="M26 28h9M26 33h6"/></svg></span>
    </div>
    <div class="ct-up-div" aria-hidden="true"></div>
    <div class="ct-up-bot">
      <div class="ct-up-drop" data-cs-drop role="button" tabindex="0" aria-label="장바구니 캡처 이미지 업로드">
        <span class="ct-up-drop-ic" aria-hidden="true">${icon("image", "", 17)}</span>
        <span class="ct-up-drop-txt"><strong>이미지를 업로드하거나<br>파일을 선택</strong><em>드래그 · 클릭 · Ctrl+V</em></span>
        <input class="cs-file" type="file" accept="image/png,image/jpeg,image/webp" data-cs-file hidden>
      </div>
      <button class="ct-up-guide" type="button" data-cs-guide aria-expanded="false" aria-controls="cs-cart-guide">가이드</button>
    </div>
    <p class="ct-up-guide-box" id="cs-cart-guide" data-cs-guide-box hidden>쿠팡·네이버 쇼핑 장바구니 화면을 상품명과 가격이 함께 보이게 캡처해 주세요. 이미지는 저장하지 않아요.</p>
    <p class="cs-status ct-up-status" data-cs-status role="status" aria-live="polite" hidden></p>
    <div class="cs-review ct-up-review" data-cs-review hidden>
      <p class="cs-review-h" data-cs-review-h>이 상품 0개로 진단할까요?</p>
      <ul class="cs-list" data-cs-list></ul>
      <div class="cs-add-row">
        <label class="sr-only" for="cs-cart-add">상품명 직접 추가</label>
        <input id="cs-cart-add" class="cs-add-input" data-cs-add-input type="text" placeholder="상품명 직접 추가" maxlength="120">
        <button class="btn btn-ghost btn-sm" type="button" data-cs-add-btn>추가</button>
      </div>
      <div class="cs-review-acts">
        <button class="btn btn-ok btn-sm" type="button" data-cs-go>내 목록에 추가</button>
        <button class="btn btn-ghost btn-sm" type="button" data-cs-reset>초기화</button>
      </div>
    </div>
    <details class="cs-textbox ct-up-text"><summary>텍스트·링크로 직접 붙여넣기</summary>
      <label class="sr-only" for="cs-cart-text">상품명 여러 줄</label>
      <textarea id="cs-cart-text" class="cs-textarea" data-cs-text rows="3" placeholder="한 줄에 하나씩 상품명을 붙여넣어 주세요"></textarea>
      <button class="btn btn-ghost btn-sm" type="button" data-cs-text-go>줄 목록 확인하기</button>
    </details>
  </article>`;
}

// v5.3: /cart 그리드 제품 카드 — 확정 마스터 카드 C (상단 72% 풀블리드 사진 · 좌상단 북마크/빼기 · 우상단 프로스트 점수 · 하단 28% 이름+가격)
function cartGridCardHtml(snap, slug, prices = {}, { isExample = false } = {}) {
  const item = getItem(snap, slug);
  if (!item) {
    return `<article class="ct-pcard mc-c-card is-missing" data-cart-card data-cart-slug="${esc(slug)}" data-mcard="c" data-cart-card-name="${esc(slug)}">
      <div class="ct-pcard-media mc-c-media"><span class="pc-ph pc-ph-brand" aria-hidden="true">${icon("bagCheck", "pc-ph-ic", 26)}</span></div>
      <div class="ct-pcard-dock mc-c-dock"><h3 class="ct-pcard-name">${esc(slug)}</h3><p class="ct-pcard-sub">검증 목록에서 찾지 못했어요</p></div>
    </article>`;
  }
  const price = priceEntry(prices, item.name);
  const p = snapshotPayload(snap, item, { query: item.query });
  const isBrand = !!(item.isBrand || isBrandEntry(item));
  const fs = isBrand ? null : checkFactScore({ snap, p, prices });
  const img = !isBrand ? priceImage(price) : null;
  const href = checkPath(item.slug);
  const photo = img
    ? `<img class="ct-pcard-img" src="${esc(img)}" alt="${esc(item.name)} 상품 사진" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-fb-mono="${esc(Array.from(item.name)[0] || "?")}">`
    : `<span class="pc-ph pc-ph-brand" aria-hidden="true">${icon(isBrand ? "storefront" : "bagCheck", "pc-ph-ic", 34)}</span>`;
  const priceInner = isBrand
    ? `<a class="ct-pcard-link is-brand" href="${esc(brandLinks(item.name).naver)}" target="_blank" rel="noopener"><strong>대표 제품 보기</strong></a>`
    : cardPriceLink(item, price, { cls: "pc-price mc-price", amountCls: "pc-amount" });
  return `<article class="ct-pcard mc-c-card" data-cart-card data-cart-slug="${esc(slug)}" data-mcard="c" data-thumb="${img ? "live" : "placeholder"}" data-cart-card-name="${esc(item.name)}">
    <div class="ct-pcard-media mc-c-media">
      <a class="ct-pcard-thumb" href="${esc(href)}" tabindex="-1" aria-hidden="true">${photo}</a>
      ${isExample
        ? cartAddIconBtn(item, { cls: "ct-pcard-x mc-c-add" })
        : `<button class="ct-pcard-x cart-add-ic mc-c-add" type="button" data-cart-remove="${esc(item.slug)}" aria-label="${esc(item.name)} 내 목록에서 빼기" title="내 목록에서 빼기">${icon("bookmarkCheck", "", 16)}</button>`}
      ${fs && fs.score !== null && fs.score !== undefined ? mcardScore(fs, { cls: "ct-pcard-score mc-c-score", dot: true }) : ""}
    </div>
    <div class="ct-pcard-dock mc-c-dock">
      <h3 class="ct-pcard-name"><a href="${esc(href)}">${esc(item.name)}</a></h3>
      <p class="ct-pcard-price mc-c-price">${priceInner}</p>
    </div>
  </article>`;
}

function cartGridHtml(snap, slugs, prices = {}, isExample = false) {
  return `<div class="ct-grid-v53" data-cart-grid data-frag="cart-grid">
      ${cartUploadCardHtml()}
      ${(slugs || []).map((s) => cartGridCardHtml(snap, s, prices, { isExample })).join("")}
    </div>`;
}

export function renderCart({ snap, freshness, simQuery = "", items = "", prices = {}, hydrate = null }) {
  const m = snap.meta;
  const parsed = parseCartSlugs(items);
  const isExample = parsed.length === 0;
  const slugs = isExample ? EXAMPLE_CART.slice() : parsed;
  const diag = diagnoseCart(snap, slugs, { prices });
  const exNames = EXAMPLE_CART.map((s) => (getItem(snap, s) || {}).name).filter(Boolean);
  const exEntries = EXAMPLE_CART.map((s) => { const it = getItem(snap, s); return { slug: s, name: (it && it.name) || s, cat: (it && it.category && it.category.name) || "" }; });
  const shareQuery = cartQuery(slugs);
  const shareUrl = `${SITE.base}/cart?items=${shareQuery}`;
  const body = `<div class="ct-shell" data-unified-list="1">
    ${banner(freshness, simQuery)}
    <header class="ct-head-v53" data-fb-reveal>
      <div class="ct-head-main">
        <h1 class="ct-h1">내 목록</h1>
        <p class="ct-sub">저장한 제품과 장바구니를 하나의 목록으로 합쳤어요 · 최대 ${CART_MAX}개 · 로그인 불필요 · 이 브라우저에만 저장</p>
        <p class="ct-moment" data-user-moment>${esc(USER_MOMENT_SHORT)} — 담아 둔 내 목록을 지난주 AI 합의 변동과 목표가 도달 알림으로 다시 확인하세요.</p>
      </div>
      <label class="ct-search" for="ct-search-input"><span class="ct-search-ic" aria-hidden="true">${icon("search", "", 16)}</span><span class="sr-only">내 목록에서 찾기</span><input id="ct-search-input" class="ct-search-input" type="search" placeholder="찾기" autocomplete="off" data-cart-filter></label>
    </header>
    ${cartGridHtml(snap, slugs, prices, isExample)}
    <p class="ct-filter-empty" data-cart-filter-empty hidden>찾는 상품이 없어요 — 다른 이름으로 검색해 보세요.</p>
    <section class="ct-diag-sec" id="ct-diagnosis" aria-label="일괄 팩트 진단">
      <div class="ct-diag-head">
        <h2 class="ct-diag-h">일괄 팩트 진단 <span class="ct-diag-sub">유지 · 교체 검토 · 직접 확인 필요 · 목표가 알림 · 1클릭 교체</span></h2>
        <div class="ct-controls" data-cart-controls>
          <button class="btn btn-ok btn-sm" type="button" data-cart-example data-cart-slugs="${esc(cartQuery(EXAMPLE_CART))}" data-cart-entries="${esc(JSON.stringify(exEntries))}">예시 목록 불러오기</button>
          ${isExample ? "" : `<button class="btn btn-ghost btn-sm" type="button" data-cart-share>진단 결과 링크 복사</button><button class="btn btn-ghost btn-sm" type="button" data-cart-clear>내 목록 비우기</button>`}
          <a class="btn btn-ghost btn-sm" href="/explore">상품 더 담으러 가기 ${icon("arrowRight", "", 13)}</a>
          <span class="ct-count">담긴 상품 <strong data-cart-count>${diag.summary.total}</strong> / ${CART_MAX}</span>
        </div>
      </div>
      ${isExample
        ? `<p class="ct-example-note">지금은 <strong>예시 목록 미리보기</strong>예요 — ${esc(exNames.join(" · "))} (모두 실제 스냅샷 항목). ‘예시 목록 불러오기’를 누르면 이 브라우저 내 목록에 담겨요.</p>`
        : `<p class="ct-example-note">공유 주소: <code class="ct-share-url">${esc(shareUrl)}</code></p>`}
      ${cartDiagnosisHtml({ snap, diag, isExample })}
    </section>
    ${hydrateScript(hydrate)}
  </div>`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "WebPage", name: "내 목록 — 저장·장바구니 통합 팩트 진단 — 팩트쇼핑", url: isExample ? `${SITE.base}/cart` : shareUrl,
    description: `저장한 제품과 장바구니를 합친 내 목록(최대 ${CART_MAX}개)을 AI 6곳 합의로 진단하고 같은 카테고리 대체품·절약 가능 금액·편향 신호를 계산합니다. 출처: GenRank.com · ${m.week_label}.`,
    isPartOf: { "@type": "WebSite", name: "팩트쇼핑 (FACT shopping)", url: SITE.base },
  };
  return layout({
    snap,
    title: isExample ? "내 목록 — 저장·장바구니 한 번에 팩트 진단 | 팩트쇼핑" : `내 목록 — ${diag.summary.total}개 상품 유지·교체 검토 팩트 진단 | 팩트쇼핑`,
    description: `${USER_MOMENT_SHORT}. 저장한 제품과 장바구니를 하나로 합친 내 목록을 AI 6곳 합의로 유지·교체 검토·직접 확인 필요로 진단하고, 지난주 대비 주간 AI 합의 변동·목표가 도달 알림·대체품·절약 가능 금액을 계산합니다. 가격 미확인 항목은 ‘가격 확인 후 계산’. 출처: GenRank.com · ${m.week_label}.`,
    canonical: isExample ? `${SITE.base}/cart` : shareUrl, ogImage: `${SITE.base}/og/cart.png`, active: "cart", body, jsonLd, bodyClass: "page-cart",
  });
}

const URL_FAIL_REASON = {
  blocked: "쇼핑몰이 자동 조회를 막았어요(봇 차단·보안 확인).",
  login: "쇼핑몰이 로그인·보안 확인을 요구해 상품명을 읽지 못했어요.",
  "rate-limited": "쇼핑몰이 요청을 일시적으로 제한했어요(429).",
  http: "쇼핑몰이 오류로 응답했어요.",
  timeout: "쇼핑몰 응답이 4초 안에 오지 않았어요.",
  "no-title": "페이지에서 상품명(제목)을 찾지 못했어요.",
  "content-type": "링크가 상품 페이지(HTML)가 아니에요.",
  host: "이 쇼핑몰은 자동으로 상품명을 읽을 수 없어요.",
  network: "쇼핑몰에 연결하지 못했어요.",
  unsupported: "이 링크에서는 자동으로 읽을 수 있는 주소를 찾지 못했어요.",
};

// v5.4: 유튜브 · 네이버 블로그 링크 실패 사유 (링크 서비스가 있을 때만 사용)
const LINK_FAIL_REASON = {
  blocked: "사이트가 자동 조회를 막았어요(봇 차단·보안 확인).",
  login: "로그인·보안 확인을 요구해 제목을 읽지 못했어요.",
  "rate-limited": "요청이 일시적으로 제한됐어요(429).",
  http: "사이트가 오류로 응답했어요.",
  timeout: "응답이 제한 시간 안에 오지 않았어요.",
  "not-found": "해당 영상·포스팅을 찾을 수 없어요(삭제·비공개일 수 있어요).",
  "no-title": "제목을 찾지 못했어요.",
  "content-type": "페이지 형식이 달라 제목을 읽지 못했어요.",
  network: "사이트에 연결하지 못했어요.",
  redirect: "안전하지 않은 주소로 넘어가 중단했어요.",
  invalid: "링크 주소가 올바르지 않아요.",
  unsupported: "이 링크에서는 영상·포스팅 주소를 찾지 못했어요.",
  host: "자동으로 제목을 읽을 수 있는 링크가 아니에요.",
};

export function renderUrlUnreadable({ snap, freshness, simQuery = "", inputUrl = "", host = "", reason = "blocked", service = null }) {
  const isBlog = service === "blog";
  const isYt = service === "youtube";
  const headline = isBlog ? "블로그 제목을 자동으로 읽지 못했어요." : isYt ? "유튜브 영상 정보를 읽지 못했어요." : "링크에서 상품명을 읽지 못했어요.";
  const ledeStrong = isBlog ? "블로그 제목을 자동으로 읽지 못했어요 — 제품명을 직접 입력해 주세요." : isYt ? "유튜브 영상 정보를 읽지 못했어요 — 제품명을 직접 입력해 주세요." : "링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요.";
  const why = service ? (LINK_FAIL_REASON[reason] || "링크에서 제목을 읽지 못했어요.") : (URL_FAIL_REASON[reason] || "링크에서 상품명을 읽지 못했어요.");
  const eyebrow = isBlog ? "링크 확인 · 네이버 블로그" : isYt ? "링크 확인 · 유튜브" : "링크 확인 · 상품명을 읽지 못했어요";
  const body = `<div class="wrap page-wrap">
    ${banner(freshness, simQuery)}
    <p class="crumb"><a href="/">홈</a>${icon("arrowRight", "", 12)}<a href="/verify">제품 검증</a>${icon("arrowRight", "", 12)}<span>링크 확인</span></p>
    <header class="page-head">
      <p class="eyebrow">${esc(eyebrow)}</p>
      <h1>${esc(headline)}</h1>
      <p class="lede"><strong>${esc(ledeStrong)}</strong> ${esc(why)} 엉뚱한 상품으로 연결하지 않도록 여기서 멈췄어요.</p>
    </header>
    <div class="url-fail-box" data-url-unreadable data-host="${esc(host)}" data-reason="${esc(reason)}"${service ? ` data-link-service="${esc(service)}"` : ""}>
      <p class="kicker">붙여넣은 링크</p>
      <p class="url-fail-url">${esc(inputUrl)}</p>
      <p class="url-fail-host">${esc(host || "알 수 없는 주소")} · ${esc(why)}</p>
      <p class="kicker">상품명을 직접 입력해 검증</p>
      ${searchForm(snap, { id: "q-direct", quick: false, placeholder: "상품명 직접 입력 (예: 갤럭시 S26 울트라)", button: "직접 검증" })}
    </div>
    <div class="cta-row" style="margin-top:18px">
      <a class="btn btn-ghost" href="/explore">인기 제품 둘러보기 ${icon("arrowRight", "", 14)}</a>
      <a class="btn btn-ghost" href="/ranking">이주의 순위 보기 ${icon("arrowRight", "", 14)}</a>
    </div>
    <p class="h-note">스마트스토어의 판매자 아이디나 쿠팡 상품 번호처럼 주소에 있는 숫자·영문 조각을 상품명으로 추측하지 않습니다. 상품명을 입력하면 AI 6곳 합의 순위와 인용 출처, 가격 비교를 바로 보여 드려요.</p>
  </div>`;
  return layout({
    snap,
    title: `${headline} — 제품명을 직접 입력해 주세요 | 팩트쇼핑`,
    description: service ? `${isBlog ? "네이버 블로그" : "유튜브"} 링크에서 제목을 읽지 못했습니다. 엉뚱한 상품으로 보내지 않고 제품명 직접 입력을 안내합니다.` : "붙여넣은 스토어 링크에서 상품명을 읽지 못했습니다. 엉뚱한 상품으로 보내지 않고 상품명 직접 입력을 안내합니다.",
    canonical: `${SITE.base}/verify`, ogImage: `${SITE.base}/og/check.png`, active: "verify", body, bodyClass: "page-check page-url-fail",
  });
}

// ================= v5.4: 링크 출처 배지 + 후보 선택 페이지 (유튜브 · 네이버 블로그) =================

export const LINK_SOURCE_LABEL = { youtube: "유튜브 영상에서 확인", blog: "네이버 블로그에서 확인" };

/** /check 결과 상단의 작은 출처 배지 — 유튜브·네이버 블로그 원문 링크. source 는 서버에서 검증된 값만 받습니다. */
export function linkSourceBadge(source) {
  if (!source || !source.url) return "";
  const service = source.service === "youtube" ? "youtube" : source.service === "blog" ? "blog" : null;
  if (!service) return "";
  // 렌더러에서도 한 번 더 링크 형식을 확인합니다(https + 허용 호스트만 — javascript: 등 차단).
  const url = String(source.url || "");
  const urlOk = service === "youtube"
    ? /^https:\/\/(?:(?:www|m)\.)?youtube\.com\/watch\?v=[A-Za-z0-9_-]{11}$/.test(url) || /^https:\/\/youtu\.be\/[A-Za-z0-9_-]{11}$/.test(url)
    : /^https:\/\/(?:m\.)?blog\.naver\.com\/[A-Za-z0-9_.-]{2,40}\/\d{3,20}$/.test(url) || /^https:\/\/blog\.me\/[A-Za-z0-9_.-]{2,40}\/\d{3,20}$/.test(url);
  if (!urlOk) return "";
  const label = LINK_SOURCE_LABEL[service];
  const title = String(source.title || "").replace(/\s+/g, " ").trim().slice(0, 110);
  const ico = service === "youtube" ? icon("play", "", 12) : icon("link", "", 12);
  return `<a class="ck-src ck-src-${service}" href="${esc(url)}" target="_blank" rel="noopener" data-link-source="${service}" aria-label="${esc(label)}${title ? ` — ${esc(title)}` : ""} (원문 링크)"><span class="ck-src-badge">${ico}</span><span class="ck-src-txt"><strong class="ck-src-label">${esc(label)}</strong>${title ? `<span class="ck-src-title">${esc(title)}</span>` : ""}</span>${icon("external", "ck-src-ext", 13)}</a>`;
}

/** 여러 제품이 제목에 걸렸을 때의 짧은 선택 목록 — 가짜 매칭 대신 사용자가 직접 고릅니다. */
export function renderLinkChoices({ snap, freshness, simQuery = "", link }) {
  const service = link && link.service === "blog" ? "blog" : "youtube";
  const isBlog = service === "blog";
  const eyebrow = isBlog ? "네이버 블로그에서 제품 찾기" : "유튜브 영상에서 제품 찾기";
  const h1 = isBlog ? "블로그에서 찾은 제품 후보" : "영상에서 찾은 제품 후보";
  const title = String((link && link.title) || "").trim();
  const cleaned = String((link && link.cleanedTitle) || "").trim();
  const cands = (link && link.candidates) || [];
  const qp = new URLSearchParams({ from: service, src: link.url });
  if (title) qp.set("st", title.slice(0, 110));
  const items = cands.map((c, i) => {
    const it = getItem(snap, c.slug) || {};
    const cs = it.consensus || {};
    const cat = (it.category && it.category.name) || c.category || "";
    const rank = it.category && it.category.rank ? `GenRank ${it.category.rank}위/${it.category.total}` : "";
    const agree = cs.mentioned != null ? `AI ${cs.mentioned}/${cs.of || 6}곳 언급` : "";
    const meta = [cat, agree, rank].filter(Boolean).join(" · ") || "제품 상세 보기";
    const href = `/check/${encodeURIComponent(c.slug)}?${qp.toString()}`;
    return `<li class="lk-item" data-link-choice="${esc(c.slug)}"><a class="lk-link" href="${esc(href)}"><span class="lk-num" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span><span class="lk-body"><strong class="lk-name">${esc(c.name)}</strong><span class="lk-meta">${esc(meta)}</span></span><span class="lk-go" aria-hidden="true">${icon("arrowRight", "", 18)}</span></a></li>`;
  }).join("");
  const thumb = link && link.thumbnailUrl ? `<img class="lk-quote-thumb" src="${esc(link.thumbnailUrl)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : "";
  const body = `<div class="wrap page-wrap lk-wrap">
    ${banner(freshness, simQuery)}
    <p class="crumb"><a href="/">홈</a>${icon("arrowRight", "", 12)}<a href="/verify">제품 검증</a>${icon("arrowRight", "", 12)}<span>링크에서 찾기</span></p>
    <header class="lk-head">
      <p class="eyebrow">${esc(eyebrow)}</p>
      <h1 class="lk-h1">${esc(h1)} ${cands.length}개</h1>
      <p class="lk-lede">링크 제목에서 제품명을 정리해 찾은 후보입니다. 확인할 제품을 고르면 AI 6곳 합의 순위 · 인용 출처 · 최저가를 보여 드려요.</p>
      <div class="ck-src-row">${linkSourceBadge({ service, url: link.url, title })}</div>
      <div class="lk-quote">${thumb}<div class="lk-quote-txt"><span class="lk-quote-k">${isBlog ? "포스팅 제목" : "영상 제목"}${link.channel ? ` · ${esc(link.channel)}` : ""}</span><strong class="lk-quote-title">${esc(title)}</strong>${cleaned && cleaned !== title ? `<span class="lk-quote-clean">정리한 검색어: ${esc(cleaned)}</span>` : ""}</div></div>
    </header>
    <ol class="lk-list" aria-label="제품 후보" data-link-choices>${items}</ol>
    <div class="empty-box lk-again">
      <p class="kicker">찾는 제품이 없나요?</p>
      <p class="lk-again-note">후보가 찾는 제품이 아니면 정리된 검색어나 제품명을 직접 입력해 검증하세요.</p>
      ${searchForm(snap, { id: "q-link", value: cleaned || "", quick: false })}
    </div>
    <p class="lk-back"><a class="btn btn-ghost" href="/verify">다른 링크 · 제품명으로 검증하기 ${icon("arrowRight", "", 14)}</a></p>
  </div>`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "WebPage", name: `${h1} — 팩트쇼핑`, url: `${SITE.base}/verify`,
    isPartOf: { "@type": "WebSite", name: "팩트쇼핑 (FACT shopping)", url: SITE.base }, publisher: { "@type": "Organization", name: "FACT shopping" },
  };
  return layout({
    snap,
    title: `${h1} ${cands.length}개 — ${isBlog ? "네이버 블로그" : "유튜브"} 링크에서 제품 찾기 | 팩트쇼핑`,
    description: `${isBlog ? "네이버 블로그" : "유튜브 영상"} 제목에서 제품 후보 ${cands.length}개를 찾았습니다. 제품을 고르면 AI 6곳 합의 순위·인용 출처·최저가를 보여 드립니다.`,
    canonical: `${SITE.base}/verify`, ogImage: `${SITE.base}/og/verify.png`, active: "verify", body, jsonLd, bodyClass: "page-verify page-link-choices",
  });
}

export function renderExtension({ snap, freshness, simQuery = "" }) {
  const steps = [
    ["1", "zip 내려받기", `아래 버튼으로 <code>${esc(SITE.zipName)}</code>을 내려받습니다.`],
    ["2", "압축 풀기", "파일 관리자에서 압축을 풀면 <code>factbadge-extension-v1.0.0</code> 폴더가 생깁니다. 폴더째로 있어야 합니다."],
    ["3", "확장 프로그램 화면 열기", "크롬·엣지·웨일 주소창에 <code>chrome://extensions</code> 입력(엣지는 <code>edge://extensions</code>)."],
    ["4", "개발자 모드 켜기", "화면 오른쪽 위 ‘개발자 모드’ 스위치를 켭니다."],
    ["5", "압축해제된 확장 로드", "‘압축해제된 확장 프로그램을 로드’를 눌러 압축을 푼 <code>factbadge-extension-v1.0.0</code> 폴더를 고릅니다."],
  ].map(([n, t, d]) => `<li class="ins-step"><span class="ins-n">${n}</span><div><h3>${t}</h3><p>${d}</p></div></li>`).join("");
  const sites = EXT_SITES.map((s) => `<tr><td><strong>${esc(s.name)}</strong></td><td><code>${esc(s.host)}</code></td><td>${esc(s.where)}</td></tr>`).join("");
  const faq = QUESTIONS_FAQ.map((f) => `<details class="faq"><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join("");
  const body = `<div class="wrap page-wrap">
    ${banner(freshness, simQuery)}
    <header class="page-head page-head-ext">
      <p class="eyebrow">크롬 확장 프로그램 · Manifest V3 · v${esc(SITE.extVersion)}</p>
      <h1>광고 옆에 붙는 <span class="h1-mark">팩트쇼핑 배지</span>.</h1>
      <p class="lede">쿠팡·네이버 쇼핑에서 상품을 볼 때, 네이버 지도·카카오맵에서 장소를 찾을 때 — 상품명·장소명 옆에 <strong>AI 6곳 합의 순위 · 출처 보기</strong> 배지가 조용히 붙습니다. 누르면 인용 출처 1줄과 대체 1위가 열립니다.</p>
      <div class="cta-row">
        <a class="btn btn-ok btn-lg" href="${SITE.zip}" download>${icon("download", "", 18)} 크롬 확장 프로그램 내려받기 <span class="btn-sub">${esc(SITE.zipName)}</span></a>
        <a class="btn btn-ghost btn-lg" href="#sim">배지 미리보기 ${icon("arrowRight", "", 15)}</a>
      </div>
      <p class="h-note">Chrome · Edge · Whale 등 Chromium 기반 브라우저에서 동작합니다. GenRank API 키는 확장 프로그램에 들어 있지 않고 팩트쇼핑 Worker에만 있습니다.</p>
    </header>

    <section class="sec-tight" id="sim">
      <div class="sec-head"><p class="eyebrow">배지 미리보기</p><h2>상품명·장소명 옆에 이렇게 붙습니다</h2></div>
      ${simulator(snap, { id: "sim-ext" })}
    </section>

    <section class="sec-tight" id="install">
      <div class="sec-head"><p class="eyebrow">설치 방법</p><h2>5단계, 1분이면 끝납니다</h2></div>
      <ol class="ins-steps">${steps}</ol>
      <div class="callout">${icon("info", "", 17)}<p>크롬 웹 스토어에 올리지 않은 <strong>압축해제(개발자) 설치</strong> 방식이라, 처음 설치나 업데이트 때 위 5단계만 한 번 하면 됩니다. 설치 후 쿠팡 상품 페이지를 새로고침하면 상품명 옆에 배지가 나타납니다.</p></div>
    </section>

    <section class="sec-tight" id="where">
      <div class="sec-head"><p class="eyebrow">동작하는 곳</p><h2>어디에 붙나요</h2></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>사이트</th><th>호스트</th><th>붙는 위치</th></tr></thead><tbody>${sites}</tbody></table></div>
      <p class="h-note">그 외 사이트에서는 동작하지 않습니다. 확장 아이콘을 눌러 열리는 팝업에서는 현재 탭의 상품·장소 이름으로 바로 판독하거나 직접 검색할 수 있습니다.</p>
    </section>

    <section class="sec-tight" id="popup">
      <div class="sec-head"><p class="eyebrow">팝업</p><h2>툴바 아이콘을 누르면</h2></div>
      <div class="grid-2">
        <div class="panel"><h3>현재 탭 빠른 판독</h3><p>지금 보고 있는 쿠팡·네이버 쇼핑·지도 페이지의 제목에서 상품·장소 이름을 뽑아 자동으로 판독합니다. 결과에는 카테고리 순위, 6곳 언급 수, 인용 출처 1줄, 대체 1위, GenRank 원문 링크가 나옵니다.</p></div>
        <div class="panel"><h3>직접 검색</h3><p>지원 사이트가 아닐 때도 팝업 입력창에 상품·브랜드·장소 이름을 넣으면 같은 결과 카드를 보여 줍니다. 모든 카드에 <strong>출처: GenRank.com</strong>과 측정 주가 함께 표시됩니다.</p></div>
      </div>
    </section>

    <section class="sec-tight" id="privacy">
      <div class="sec-head"><p class="eyebrow">권한과 개인정보</p><h2>무엇을 읽고, 무엇을 보내나</h2></div>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>권한</th><th>이유</th></tr></thead><tbody>
        <tr><td><code>activeTab</code></td><td>팝업을 열었을 때 현재 탭의 제목·주소에서 상품·장소 이름만 읽습니다.</td></tr>
        <tr><td><code>storage</code></td><td>같은 페이지에서 5분 안에 같은 이름을 다시 묻지 않도록 마지막 판독만 이 브라우저에 잠시 저장합니다.</td></tr>
        <tr><td><code>factbadge.helpaboutflux.workers.dev</code></td><td>상품·장소 이름 한 줄을 <code>/api/badge</code>로 보내 판독 결과를 받습니다. GenRank API 키는 Worker에만 있습니다.</td></tr>
        <tr><td>쿠팡·네이버 쇼핑·네이버 지도·카카오맵 호스트</td><td>해당 페이지의 상품명·장소명 옆에 배지를 붙입니다.</td></tr>
      </tbody></table></div>
      <p class="h-note">방문 기록 수집·광고·계정 없음. 읽은 이름과 판독 결과 외의 정보는 보내지 않습니다.</p>
    </section>

    <section class="sec-tight" id="faq">
      <div class="sec-head"><p class="eyebrow">자주 묻는 질문</p><h2>설치 전에 확인하세요</h2></div>
      <div class="faqs">${faq}</div>
    </section>

    <section class="sec-tight" id="files">
      <div class="sec-head"><p class="eyebrow">구성 파일 · v${esc(SITE.extVersion)}</p><h2>확장 프로그램 안에는 무엇이 들어 있나</h2></div>
      <div class="file-list"><code>manifest.json</code><code>content.js</code><code>popup.html</code><code>popup.js</code><code>icons/icon16.png · 32 · 48 · 128</code></div>
      <p class="h-note">모든 호출은 팩트쇼핑 Worker의 <code>/api/badge?q=이름</code> 하나로만 나갑니다. 시크릿·API 키 노출 0건.</p>
    </section>
  </div>`;
  const jsonLd = {
    "@context": "https://schema.org", "@type": "SoftwareApplication", name: "팩트쇼핑 크롬 확장 프로그램", operatingSystem: "Chrome, Edge, Whale (Manifest V3)",
    applicationCategory: "BrowserApplication", softwareVersion: SITE.extVersion, downloadUrl: `${SITE.base}${SITE.zip}`,
    offers: { "@type": "Offer", price: "0", priceCurrency: "KRW" }, description: "쿠팡·네이버 쇼핑·네이버 지도·카카오맵에서 상품명·장소명 옆에 AI 6곳 합의 순위와 인용 출처를 띄우는 확장 프로그램.",
  };
  return layout({
    snap,
    title: "크롬 확장 프로그램 — 광고 옆 AI 6곳 합의 순위 배지 | 팩트쇼핑",
    description: "쿠팡·네이버 쇼핑·네이버 지도·카카오맵에서 상품명·장소명 옆에 AI 6곳 합의 순위와 인용 출처 1줄을 띄우는 크롬 확장 프로그램(MV3). zip 내려받기와 5단계 설치 안내.",
    canonical: `${SITE.base}/extension`, ogImage: `${SITE.base}/og/extension.png`, active: "extension", body, jsonLd,
  });
}

export function renderAbout({ snap, freshness, simQuery = "" }) {
  const m = snap.meta;
  const W = FACT_SCORE_WEIGHTS;
  const models = (m.models || []).map((x) => `<li><strong>${esc(x.name)}</strong><span>${esc(x.provider)}</span></li>`).join("");
  const body = `<div class="wrap page-wrap">
    ${banner(freshness, simQuery)}
    <header class="page-head">
      <p class="eyebrow">소개 · 데이터 · 방법론</p>
      <h1>광고 대신, <span class="h1-mark">AI 6곳의 합의</span>와 <span class="h1-mark">인용 출처</span>.</h1>
      <p class="lede">팩트쇼핑(FACT shopping)은 쇼핑 탐색 흐름 한가운데에 GenRank.com의 실측 AI 추천 데이터를 가져다 놓는 제품 검증 서비스입니다. 제품명이나 스토어 링크를 넣으면 3초 결론, AI 6곳 합의 순위, 인용 출처 1줄, 대체 1위, 구매 전 체크리스트, 그리고 연결된 경우 최저가까지 한 화면에 보여 줍니다.</p>
    </header>

    <section class="sec-tight ab-moment" id="who-when" data-user-moment>
      <h2>누가, 언제 여나 — 구체적인 사용 순간</h2>
      <ul class="bullets">
        <li><strong>누가</strong>: ${esc(USER_MOMENT)}.</li>
        <li><strong>언제</strong>: 쿠팡·네이버 쇼핑에서 <strong>결제 버튼을 누르기 직전</strong> 상품 링크를 복사해 붙여넣을 때, 또는 <strong>유튜브·네이버 블로그 리뷰를 본 직후</strong> “이거 사도 되나?” 싶을 때 3초 만에 엽니다.</li>
        <li><strong>왜 다시 오나</strong>: ${esc(REVISIT_LOOP)}. 내 목록(/cart)과 제품 상세(/check/{slug})에서 <strong>목표가 알림</strong>을 저장하면 가격이 도달했을 때 이 브라우저에서 알리고, 매주 일요일 새 에디션 때 <strong>지난주 대비 AI 합의 변동(예: 6/6 → 4/6)</strong>을 자동으로 갱신해 보여 드립니다. 로그인 없이 이 브라우저에만 저장합니다.</li>
      </ul>
    </section>

    ${findingsSectionHtml(snap)}

    <section class="sec-tight">
      <h2>무엇을 보여 주나</h2>
      <div class="grid-2">
        <div class="panel"><h3>3초 결론 + 바로 할 일</h3><p>결과 맨 위에 ‘추천 신뢰 높음(믿고 볼 후보)’, ‘대체 1위와 비교 추천’, ‘AI 언급 적음 — 광고·후기 주의’ 같은 결론 배지와 ① 대체 1위와 비교 ② 최저가 · 실구매 후기 확인 ③ 구매 전 체크 저장 버튼을 배치합니다.</p></div>
        <div class="panel"><h3>AI 6곳 합의</h3><p>GenRank.com이 매주 측정하는 한국어 색인 AI 6곳의 답변을 문항별로 봅니다. 이 항목을 답에 넣은 AI가 몇 곳인지, 평균 순위가 몇 위인지, 1순위로 꼽은 곳이 몇 곳인지 보여 줍니다.</p></div>
        <div class="panel"><h3>인용 출처 1줄</h3><p>이 항목을 상위에 꼽은 AI 답변이 실제로 참조한 페이지 URL·제목·도메인을 보여 줍니다. 답변이 참조한 도메인 통계와 ‘더 보기’도 함께 표시합니다.</p></div>
        <div class="panel"><h3>가격 슬롯 · 최저가</h3><p>Serper.dev Google Shopping이 연결되면 ‘최저가 ○○,○○○원 · 판매처’와 대체 판매처·평점·상품 이미지를 검증 결과·둘러보기·순위 시상대·오늘의 대결·대체 추천 카드에 모두 표시합니다. 연결되지 않거나 응답이 느린 경우에도 숫자를 지어내지 않고 ‘가격 비교 ↗’(네이버 쇼핑·다나와 검색)만 보여 줍니다.</p></div>
        <div class="panel"><h3>홈 v4 — 오늘의 비교 · 추천 · 순위</h3><p>홈은 상단 바(홈·검증·둘러보기·순위 + 저장함·다크 모드), <code>이 [카테고리] 정말 괜찮은 제품일까요?</code> 히어로, <code>검증 | 검색</code> 모드 전환, 둥근 알약 검색창으로 구성됩니다. <strong>오늘의 비교</strong>는 실제 오늘의 두 제품 중 하나를 고르면 두 제품의 팩트 점수·AI 6곳 합의를 공개하고 승자를 강조합니다(선택은 당일 브라우저에만 저장). <strong>추천</strong>은 최근 찾아본 제품과 같은 카테고리 상위 제품을, 기록이 없으면 ‘지금 많이 찾는’ 1위 제품을 정직하게 보여 줍니다. <strong>순위</strong>는 이주의 인기 제품 1·2·3위 요약입니다.</p></div>
      </div>
    </section>

    <section class="sec-tight" id="fact-score">
      <h2>팩트 점수 (100점 만점) — 공식 산정 방식</h2>
      <p class="h-note">팩트 점수 v${esc(FACT_SCORE_VERSION)}은 네 가지 항목을 합산한 100점 만점 종합 점수입니다. 측정할 수 없는 항목은 숫자를 만들지 않고, 측정 가능한 항목만으로 100점 환산해 <strong>잠정</strong> 배지와 산출 근거를 함께 표시합니다.</p>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>항목</th><th>배점</th><th>산정식</th><th>데이터 출처</th></tr></thead><tbody>
        <tr><td>AI 6곳 합의</td><td><strong>${W.ai}점</strong></td><td>언급한 AI 수(0~6) × 30/6 (최대 30) + 평균 순위 점수 20 × (1 − (평균 순위 − 1)/9) (최대 20). AI 0/6 언급이면 정확히 0점.</td><td>GenRank.com API v2 실측 (언급 수·평균 순위)</td></tr>
        <tr><td>순위 안정성</td><td><strong>${W.stability}점</strong></td><td>최근 4주 순위 변화 8 × (변화 + 4)/8 (최대 8, 4계단 상승 이상 만점) + 4주 평균 순위 수준 7 × (1 − (평균 − 1)/19) (최대 7). 4주 이력이 2주 미만이면 채점하지 않고 ‘미확인’.</td><td>GenRank.com API v2 4주 추이(trend)</td></tr>
        <tr><td>가격 경쟁력</td><td><strong>${W.price}점</strong></td><td>같은 카테고리 가격 중앙값 대비 저렴한 비율 rel = (중앙값 − 최저가) / 중앙값 → 10 + rel×50, 0~20으로 제한. 같은 카테고리 가격 표본이 3개 미만이면 채점하지 않음.</td><td>Serper.dev Google Shopping 최저가 (가격 정보 연결 후)</td></tr>
        <tr><td>실구매 평가</td><td><strong>${W.rating}점</strong></td><td>평점 10 × (rating − 3)/2 (0~10, 3.0 미만은 0·5.0 만점) + 리뷰 수 신뢰 가중치 5 × log10(1+ratingCount)/log10(1001). Google Shopping <code>rating</code>이 비어 있으면 상품명 그대로의 Google 검색(<code>/search</code>) 유기 결과 중 해당 제품과 일치하는 쇼핑몰·상품 페이지의 리치 스니펫 <code>rating</code>·<code>ratingCount</code> 사용. 둘 다 없으면 채점하지 않고 ‘별점 없음’ 표시.</td><td>Serper.dev Google Shopping rating·ratingCount → 없으면 Google 검색 리치 스니펫(<code>/search</code> organic)</td></tr>
      </tbody></table></div>
      <ul class="bullets">
        <li><strong>실구매 평가 별점 출처</strong>: ① Google Shopping 응답의 <code>rating</code>·<code>ratingCount</code>가 우선, ② 비어 있으면 상품명 그대로의 Google 검색(<code>/search</code>) 유기 결과에서 제목이 이 제품과 일치하는 쇼핑몰·상품 페이지(쿠팡·다나와·스마트스토어·공식몰 등)의 리치 스니펫 <code>rating</code>·<code>ratingCount</code>를 사용합니다. 목록·검색 페이지, 블로그·카페·커뮤니티·위키, 액세서리·중고·다른 모델은 제외하며, 둘 다 없으면 점수를 만들지 않고 ‘별점 없음’으로 표시합니다.</li>
        <li><strong>잠정 환산</strong>: 가격·평점 정보가 아직 연결되지 않았거나 가격·평점·4주 이력이 없으면 없는 숫자를 지어내지 않고, 측정 가능한 항목(예: AI 합의 50 + 순위 안정성 15 = 65점)만으로 100점 환산해 <strong>잠정</strong>으로 표시합니다. 예: AI 6곳 중 6곳 · 47.4/50 + 안정성 11.8/15 · 가격·평점 미연결 → 측정 가능 65점 만점 기준 91.1점(잠정).</li>
        <li><strong>AI 0/6 · 순위에 없음</strong>: AI 6곳이 한 번도 언급하지 않았거나 GenRank 983개 목록에 없는 제품은 AI 합의 <strong>0/50</strong>으로 처리합니다. 가짜 점수는 만들지 않습니다.</li>
        <li><strong>밴드</strong>: 80점 이상 ‘매우 높음’ · 65점 이상 ‘높음’ · 50점 이상 ‘보통’ · 35점 이상 ‘낮음’ · 그 미만 ‘매우 낮음’. 단, 순위에 없는 제품(AI 0/50)은 나쁜 제품으로 단정하지 않고 ‘매우 낮음’ 대신 ‘AI 미언급 (신제품·미수집 가능)’으로 표시합니다.</li>
        <li><strong>표시 위치</strong>: 검증 결과의 3초 결론 카드, <code>/ranking</code> 시상대·목록, <code>/explore</code> 상품 카드, <code>순위에 없음</code> 화면, 홈 <code>오늘의 비교</code>·<code>추천</code>·<code>순위</code> 위젯. 점수는 <code>data-fact-score-value</code>·<code>data-fact-provisional</code> 속성으로도 노출됩니다.</li>
      </ul>
    </section>

    <section class="sec-tight">
      <h2>스토어 링크는 이렇게 처리합니다</h2>
      <ul class="bullets">
        <li>추적·제휴 파라미터(<code>NaPm</code>, <code>ct</code>, <code>nl-au</code>, <code>utm_*</code>, <code>n_*</code> 등)를 지웁니다.</li>
        <li>스마트스토어 <code>smartstore.naver.com/{seller}/products/{id}</code>, 브랜드스토어 <code>brand.naver.com/{seller}/products/{id}</code>, <code>coupang.com/vp/products/{id}</code> 같은 상품 링크에서 <strong>판매자 슬러그·상품 번호를 상품명으로 사용하지 않습니다</strong>.</li>
        <li>허용된 쇼핑몰 호스트에 한해 4초 타임아웃으로 페이지의 <code>og:title</code>/<code>&lt;title&gt;</code>을 읽어 실제 상품명을 추출합니다. 그 밖의 호스트는 가져오지 않습니다.</li>
        <li>봇 차단·429·타임아웃 등으로 상품명을 읽지 못하면 <strong>엉뚱한 상품으로 리다이렉트하지 않고</strong> “링크에서 상품명을 읽지 못했어요 — 상품명을 직접 입력해 주세요” 화면을 보여 줍니다.</li>
        <li>스냅샷 매칭은 엄격 기준(정확한 이름·별칭, 길이를 제한한 포함 관계, 모든 핵심 토큰 일치)만 통과시키며, ‘케이스·필름·중고’ 같은 수식어가 붙은 질의는 본품으로 매핑하지 않습니다.</li>
      </ul>
    </section>

    <section class="sec-tight">
      <h2>최저가 연동 · Serper.dev Google Shopping</h2>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>항목</th><th>내용</th></tr></thead><tbody>
        <tr><td>엔드포인트</td><td><code>GET /api/price?q=상품명</code> → Worker가 <code>POST https://google.serper.dev/shopping</code> 조회 (<code>gl=kr</code> · <code>hl=ko</code> · <code>num=10</code>)</td></tr>
        <tr><td>시크릿</td><td>최저가 검색 API 키는 Cloudflare Worker 시크릿으로만 보관 — 클라이언트 JS·크롬 확장에는 시크릿 0건</td></tr>
        <tr><td>캐시</td><td><strong>72시간</strong> Cache API(<code>caches.default</code>, <code>max-age=259200</code>) + 보조 KV 저장소(무료 네임스페이스) — 같은 상품명은 72시간 동안 다시 호출하지 않아 무료 2,500회를 아낍니다. 미설정·인증 오류·429·5xx·타임아웃 응답은 장기 캐시하지 않습니다.</td></tr>
        <tr><td>응답 필드</td><td>최저가(<code>amount</code>·<code>amountText</code>) · 판매처(<code>mall</code>) · 대표 이미지(<code>image</code>) · 평점·리뷰 수(<code>rating</code>·<code>ratingCount</code>) · 배송(<code>delivery</code>) · 대체 판매처 최대 3곳(<code>alternates</code>) · 대체 링크(<code>fallbackLinks</code>)</td></tr>
        <tr><td>표시 형식</td><td>연결 시 <code>최저가 ○○,○○○원 · 판매처</code> + 대체 판매처 / 미연결·미일치 시 <code>가격 비교 ↗</code> (네이버 쇼핑 · 다나와)</td></tr>
        <tr><td>타임아웃 · 오류</td><td>6초 타임아웃 · 401/403/429/5xx/네트워크 오류 시 화면을 멈추지 않고 정직한 폴백(<code>가격 비교 ↗</code>)과 안내 문구를 표시합니다.</td></tr>
        <tr><td>정직성 규칙</td><td>가짜 가격·임의 숫자·가짜 이미지 0건. 케이스·필름·거치대·중고·리퍼 상품은 최저가 후보에서 제외하고, 상품명 토큰 60% 이상이 실제 제목에 있는 상품만 사용합니다. 원화(₩·원)가 아닌 가격은 환율로 추정하지 않고 제외합니다.</td></tr>
      </tbody></table></div>
      <p class="h-note">최저가 검색 API 키는 Worker 시크릿으로만 설정하며, 코드 수정 없이 모든 가격 슬롯이 즉시 최저가로 바뀝니다. 네이버 쇼핑 검색 Open API는 2026-07-31 완전 종료돼 대체 API가 없으며, 팩트쇼핑은 Serper.dev Google Shopping을 사용합니다.</p>
    </section>

    <section class="sec-tight">
      <h2>AI 6곳 패널</h2>
      <ul class="model-list">${models}</ul>
      <p class="h-note">GenRank.com이 이번 주 에디션(${esc(m.edition_label)})에 측정한 모델입니다. 방법론 v${esc(m.methodology_version)} · API ${esc(m.api_version)}.</p>
    </section>

    <section class="sec-tight">
      <h2>사용한 GenRank.com API v2 경로</h2>
      <div class="table-wrap"><table class="tbl"><thead><tr><th>용도</th><th>엔드포인트</th><th>쓰는 곳</th></tr></thead><tbody>
        <tr><td>완료 주차·신선도 확인</td><td><code>GET /runs?language=ko&amp;weeks=2</code></td><td>Worker 1시간 캐시 · 화면 상단 안내</td></tr>
        <tr><td>쇼핑 제품 카테고리 목록</td><td><code>GET /categories?language=ko&amp;limit=1000</code></td><td>스냅샷 카탈로그 구축(${esc(m.categories?.length || 0)}개 쇼핑 카테고리 · ${esc(m.counts?.products || 0)}개 제품)</td></tr>
        <tr><td>카테고리 순위(제품·가격대)</td><td><code>GET /categories/{key}/rankings?language=ko&amp;limit=10</code></td><td>순위·대체 1위·지난주 순위</td></tr>
        <tr><td>카테고리 질문 목록</td><td><code>GET /categories/{key}/questions?language=ko</code></td><td>제품별 대표 AI 질문 선택</td></tr>
        <tr><td>카테고리 4주 추이</td><td><code>GET /categories/{key}/history?language=ko&amp;weeks=4&amp;top=10</code></td><td>최근 4주 순위 변화</td></tr>
        <tr><td>이름 → 항목 찾기</td><td><code>GET /entities/search?q=…&amp;language=ko</code></td><td><code>/api/badge</code> 실시간 판독</td></tr>
        <tr><td>항목 요약(카테고리 순위·질문·함께 언급·인용 도메인·4주 추이)</td><td><code>GET /entities/{id}/overview?language=ko</code></td><td><code>/api/badge</code> 실시간 판독</td></tr>
        <tr><td>질문별 AI 6곳 답변·순위·인용 URL</td><td><code>GET /questions/{slug}/results?language=ko</code></td><td>합의 계산·인용 출처 1줄</td></tr>
        <tr><td>카테고리 상위 후보(대체 1위)</td><td><code>GET /categories/{key}/rankings?language=ko&amp;limit=10</code></td><td>스냅샷 빌드(판독 카드)</td></tr>
      </tbody></table></div>
      <p class="h-note">API 키는 Cloudflare Worker 시크릿에만 저장합니다. 웹 페이지·크롬 확장·공개 저장소 어디에도 키가 없습니다.</p>
    </section>

    <section class="sec-tight">
      <h2>캐시·신선도·폴백</h2>
      <ul class="bullets">
        <li>같은 이름의 판독은 5분 동안 Cache API에서 바로 돌려주고, 이후에는 GenRank의 강한 <code>ETag</code>로 <code>If-None-Match</code> 재검증합니다(304면 본문 0).</li>
        <li><code>/api/badge</code> 응답도 자체 <code>ETag</code>를 가져 조건부 요청에 304로 답합니다.</li>
        <li>GenRank가 429(요청 한도)·503·네트워크 오류를 반환하면 직전 정상 응답, 없으면 빌드 시점 스냅샷(${esc(m.edition_label)})으로 같은 화면을 그리고 상단에 폴백 안내를 띄웁니다.</li>
        <li><code>?sim=error</code>를 붙이면 API를 호출하지 않고 같은 폴백 안내를 재현합니다. 페이지·<code>/api/badge</code> 모두 지원.</li>
      </ul>
    </section>

    <section class="sec-tight">
      <h2>합의 지표 계산</h2>
      <ul class="bullets">
        <li><strong>언급 수</strong>: AI 6곳의 답변 중 이 항목을 상위에 올린 곳의 수.</li>
        <li><strong>평균 순위</strong>: 언급한 AI들의 항목 순위 평균. <strong>1순위</strong>: 이 항목을 1위로 꼽은 AI 수.</li>
        <li><strong>GenRank 카테고리 순위</strong>: GenRank.com이 카테고리 안에서 산출한 주간 순위와 점수(공식 순위는 GenRank.com 원문 참고).</li>
        <li><strong>순위 탭 정렬</strong>: 언급 수 → 평균 순위 → GenRank 카테고리 순위 → 점수 순으로 정렬한 스냅샷 실측값입니다.</li>
      </ul>
    </section>

    <section class="sec-tight">
      <h2>개인정보</h2>
      <ul class="bullets">
        <li>계정·로그인 없음. 개인 기록은 브라우저의 <code>localStorage</code>에만 저장됩니다: <code>factbadge.cart.v1</code>(저장·장바구니를 통합한 내 목록 최대 20개 — 기존 <code>factbadge.v1.bookmarks</code>는 자동 병합), <code>factbadge.v1</code>(구매 전 체크리스트), <code>factbadge.recents</code>(최근 찾아본 제품 — 홈 추천 위젯용), <code>factbadge.duel.v1</code>(오늘의 비교 선택, 당일 한정), <code>factbadge.theme</code>(라이트/다크 모드). 모두 서버로 보내지 않습니다.</li>
        <li>크롬 확장은 지원 사이트의 상품명·장소명 한 줄만 팩트쇼핑 Worker로 보냅니다. 방문 기록·쿠키는 보내지 않습니다.</li>
        <li>GenRank.com 공식 앱이 아닌 별도 도구이며, 모든 판독 카드·배지에 <strong>출처: GenRank.com</strong>을 표시합니다.</li>
      </ul>
    </section>

    <section class="sec-tight">
      <div class="cta-row">
        <a class="btn btn-ok" href="${SITE.zip}" download>${icon("download", "", 17)} 크롬 확장 프로그램 내려받기</a>
        <a class="btn btn-ghost" href="/extension">설치 안내</a>
        <a class="btn btn-ghost" href="${SITE.grApiPage}" target="_blank" rel="noopener">GenRank 데이터 API ${icon("arrowUpRight", "", 14)}</a>
      </div>
    </section>
  </div>`;
  const aboutJsonLd = {
    "@context": "https://schema.org", "@type": "AboutPage", name: "소개 — 데이터·방법론·가격 연동 | 팩트쇼핑",
    url: `${SITE.base}/about`, description: `${USER_MOMENT_SHORT}. 팩트쇼핑이 GenRank.com API v2의 AI 6곳 합의 순위·인용 출처를 어떻게 읽고, 실측 반전 팩트와 주간 변동을 어떻게 계산하는지 설명합니다.`,
    isPartOf: { "@type": "WebSite", name: "팩트쇼핑 (FACT shopping)", url: SITE.base },
    publisher: { "@type": "Organization", name: "FACT shopping" },
  };
  return layout({
    snap,
    title: "소개 — 데이터·방법론·실측 반전 팩트·가격 연동 | 팩트쇼핑",
    description: `${USER_MOMENT_SHORT}. 팩트쇼핑이 GenRank.com API v2의 AI 6곳 합의 순위·인용 출처로 실측 반전 팩트와 지난주 대비 주간 변동을 계산하고, 스토어 링크를 안전하게 처리하며, Serper.dev Google Shopping 최저가를 정직하게 표시하는지 설명합니다.`,
    canonical: `${SITE.base}/about`, ogImage: `${SITE.base}/og/about.png`, active: "about", body, jsonLd: aboutJsonLd,
  });
}

export function renderNotFound(snap) {
  const body = `<div class="wrap page-wrap"><header class="page-head"><p class="eyebrow">404</p><h1>이 페이지를 찾지 못했어요.</h1><p class="lede">주소를 다시 확인하거나 홈에서 제품·브랜드·장소를 검색해 보세요.</p><div class="cta-row"><a class="btn btn-ok" href="/">홈으로</a><a class="btn btn-ghost" href="/verify">제품 검증</a><a class="btn btn-ghost" href="/explore">둘러보기</a></div></header></div>`;
  return layout({ snap, title: "페이지를 찾지 못했어요 | 팩트쇼핑", description: "요청한 페이지를 찾지 못했습니다.", canonical: `${SITE.base}/`, ogImage: OG_DEFAULT, active: "", body });
}

export function renderRobots() {
  return `User-agent: *\nAllow: /\n\nSitemap: ${SITE.base}/sitemap.xml\n`;
}

export function renderSitemap(snap) {
  const urls = [
    { loc: `${SITE.base}/`, p: "1.0", f: "weekly" },
    { loc: `${SITE.base}/verify`, p: "0.9", f: "weekly" },
    { loc: `${SITE.base}/explore`, p: "0.9", f: "weekly" },
    { loc: `${SITE.base}/ranking`, p: "0.9", f: "weekly" },
    { loc: `${SITE.base}/radar`, p: "0.9", f: "weekly" },
    { loc: `${SITE.base}/cart`, p: "0.8", f: "weekly" },
    { loc: `${SITE.base}/extension`, p: "0.7", f: "weekly" },
    { loc: `${SITE.base}/about`, p: "0.6", f: "monthly" },
    ...itemsList(snap).map((it) => ({ loc: `${SITE.base}${checkPath(it.slug)}`, p: "0.8", f: "weekly" })),
  ];
  const rows = urls.map((u) => `  <url><loc>${u.loc}</loc><lastmod>${snap.meta.week_start}</lastmod><changefreq>${u.f}</changefreq><priority>${u.p}</priority></url>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows}\n</urlset>\n`;
}

// ================= v4.2 — client hydration fragments =================
// When SSR renders with cache-hit prices only, the client fetches missing prices/reviews via
// /api/price · /api/reviews (which caches them) and then asks /api/fragments for the
// price/review-dependent DOM pieces. Every fragment is produced by the very same builders as
// the full page, so design and behaviour are identical to a cache-warm SSR.

function v4ChipData() {
  return `<script type="application/json" id="v4-chip-data">${JSON.stringify(HERO_CHIPS.map((c) => ({ l: c.label, t: c.thumb, i: illustration(c.thumb, 22) }))).replace(/</g, "\\u003c")}</script>`;
}

export function renderFragments({ snap, kind, params = {}, payload: p = null, prices = {}, reviews = null, now = Date.now() }) {
  const fragments = {};
  const attrs = {};
  if (kind === "home") {
    const duel = homeDuelPick(snap, now);
    fragments.duel = homeDuelWidget(duel, snap, prices, now);
    fragments.reco = homeRecoCard(snap, prices, reviews);
    fragments["home-rank"] = homeRankCard(snap, prices, params.cat || "all");
    fragments["home-rising"] = homeRisingCard(snap, prices);
  } else if (kind === "verify") {
    const duel = dailyDuel(snap, now);
    const top5 = realRankItems(snap, "all").items.slice(0, 5);
    fragments["verify-duel"] = `<div class="duel-wrap" data-frag="verify-duel">${duelHtml(duel, prices, snap)}</div>`;
    fragments["verify-popular"] = `<ol class="rank-list" data-frag="verify-popular">${top5.map((it, i) => rankRow(it, prices, i + 1, [], snap)).join("")}</ol>`;
    const vfTop3 = vfTopProducts(snap, prices);
    fragments["vf-top"] = vfTopCard(snap, prices, vfTop3);
    if (vfTop3[0]) fragments["next-actions"] = nextActionsHtml({ snap, p: vfTop3[0], item: vfTop3[0], prices, context: "verify" });
  } else if (kind === "explore") {
    const { cat = "all", sort = "popular", page = 1, q = "" } = params;
    const ex = exploreItems(snap, cat, sort, page, q);
    const { tab, items, q: query } = ex;
    const startIdx = (Number(ex.page) - 1) * ex.pageSize;
    const cards = items.map((it, i) => shopCard(it, prices, items, startIdx + i + 1, snap)).join("");
    const rankCards = exploreTop4Html(snap, tab, prices);
    fragments["ex-reco"] = exploreReco(snap, prices, reviews);
    fragments["ex-rank"] = `<ol class="ex-rank-grid" data-rank-grid data-frag="ex-rank" data-fb-stagger>${rankCards || `<li class="ex-rank-empty">이 카테고리의 순위가 아직 없어요.</li>`}</ol>`;
    fragments["shop-grid"] = `<div class="shop-grid" data-shop-grid data-frag="shop-grid" data-fb-stagger>${cards || `<p class="empty-note">${explodeEmptyNote(query, tab)}</p>`}</div>`;
  } else if (kind === "ranking") {
    const { cat = "all" } = params;
    const { tab, items } = rankItems(snap, cat);
    fragments.podium = `<section class="podium-sec" data-frag="podium" aria-label="${esc(tab.title)} 시상대">${podiumHtml(items, prices, snap)}</section>`;
  } else if (kind === "check-product" && p) {
    const fs = checkFactScore({ snap, p, prices, reviews });
    fragments["ck-hero"] = ckHeroHtml(fs, p);
    fragments["ck-media"] = pdpMedia(p, priceEntry(prices, p.name), p.category || {}, fs && fs.score !== null && fs.score !== undefined ? String(fs.score) : "");
    fragments["ck-price"] = ckPriceBar(p, prices, reviews);
    fragments["next-actions"] = nextActionsHtml({ snap, p, prices, context: "check" });
    fragments["ck-analyze"] = ckAnalyzeFragment({ p, fs, prices, reviews, snap });
    fragments["ck-sellers"] = pdpSellersSection(p, prices);
    fragments["ck-price-trend"] = pdpPriceTrendSection(p, prices);
    fragments["ck-reviews"] = pdpReviewsSection(p, prices, reviews);
    fragments["ck-cmp"] = ckCmpGridFragment({ snap, p, prices });
    fragments.factscore = factScoreFragment(fs);
    fragments.alts = `<ol class="alts" data-frag="alts">${altsListHtml(snap, p, prices) || `<li class="alt-empty">대안 후보를 찾지 못했어요.</li>`}</ol>`;
    attrs.bookmarkScore = fs && fs.score !== null && fs.score !== undefined ? String(fs.score) : "";
  } else if (kind === "check-other" && p) {
    if (p.matched) {
      const related = relatedChecks(snap, p, 4);
      fragments.related = `<div class="item-grid item-grid-4" data-frag="related">${related.map((it) => itemCard(it, prices, { snap })).join("")}</div>`;
      fragments["next-actions"] = nextActionsHtml({ snap, p, prices, context: "check" });
      fragments.alts = `<ol class="alts" data-frag="alts">${altsListHtml(snap, p, prices) || `<li class="alt-empty">대안 후보를 찾지 못했어요.</li>`}</ol>`;
    } else {
      const up = unlistedPayload(p);
      const fsU = unlistedScoreOf(snap, p, prices, reviews);
      fragments["ck-hero"] = unlistedHeroHtml(snap, p, prices, reviews);
      fragments["ck-media"] = pdpMedia(up, priceEntry(prices, p.query || ""), p.category || {}, "-");
      fragments["ck-price"] = ckPriceBar(up, prices, reviews);
      fragments["ck-analyze"] = ckAnalyzeFragment({ p: up, fs: fsU, prices, reviews, snap });
      fragments["factscore"] = factScoreFragment(fsU);
      fragments["ul-reviews"] = unlistedReviewsHtml(snap, p, prices, reviews);
      fragments["ul-category"] = unlistedCategoryHtml(snap, p, prices);
    }
  } else if (kind === "cart") {
    const parsed = parseCartSlugs(params.items || "");
    const isExample = parsed.length === 0;
    const slugs = isExample ? EXAMPLE_CART.slice() : parsed;
    const diag = diagnoseCart(snap, slugs, { prices });
    fragments["cart-diagnosis"] = cartDiagnosisHtml({ snap, diag, isExample });
    fragments["cart-grid"] = cartGridHtml(snap, slugs, prices, isExample);
  }
  return { ok: true, kind, fragments, attrs };
}
